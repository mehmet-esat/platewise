// Uygulamayla gelen referans paketleri (public/data). Service worker önbelleğinden okunur; bellekte tutulur.
// Paket sürümü değişince günlükteki ilgili kayıtlar "kaynakta yeni değer var" diye işaretlenir.
import type { Food } from "@/core/nutrition/types.ts";
import { db } from "./db.ts";
import { packToFood, unpackValues, type Manifest, type ManifestEntry, type PackFile, type PackFood } from "./pack.ts";

const base = () => (typeof location !== "undefined" ? new URL("data/", document.baseURI).href : "/data/");

let manifestPromise: Promise<Manifest> | null = null;
const packs = new Map<string, Promise<PackFile>>();
const index = new Map<string, Map<string, PackFood>>();
const barcodeIndex = new Map<string, { dataset: string; food: PackFood }>();

export function loadManifest(): Promise<Manifest> {
  manifestPromise ??= fetch(base() + "manifest.json", { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(`Veri paketleri listesi okunamadı (HTTP ${r.status}).`);
    return r.json() as Promise<Manifest>;
  });
  manifestPromise.catch(() => (manifestPromise = null));
  return manifestPromise;
}

export function loadPack(entry: ManifestEntry): Promise<PackFile> {
  let p = packs.get(entry.dataset);
  if (!p) {
    p = fetch(base() + entry.file).then(async (r) => {
      if (!r.ok) throw new Error(`${entry.title} yüklenemedi (HTTP ${r.status}).`);
      const pack = (await r.json()) as PackFile;
      const m = new Map<string, PackFood>();
      for (const f of pack.foods) {
        m.set(f.i, f);
        if (f.bc) barcodeIndex.set(f.bc, { dataset: entry.dataset, food: f });
      }
      index.set(entry.dataset, m);
      return pack;
    });
    p.catch(() => packs.delete(entry.dataset));
    packs.set(entry.dataset, p);
  }
  return p;
}

export async function loadAllPacks(): Promise<{ manifest: Manifest; packs: PackFile[] }> {
  const manifest = await loadManifest();
  const list = await Promise.all(manifest.packages.map(loadPack));
  return { manifest, packs: list };
}

export function splitRefId(id: string): { dataset: string; ref: string } | null {
  const i = id.indexOf(":");
  if (i < 0) return null;
  return { dataset: id.slice(0, i), ref: id.slice(i + 1) };
}

export async function getRefFood(id: string): Promise<Food | null> {
  const s = splitRefId(id);
  if (!s) return null;
  const manifest = await loadManifest();
  const entry = manifest.packages.find((p) => p.dataset === s.dataset);
  if (!entry) return null;
  await loadPack(entry);
  const f = index.get(s.dataset)?.get(s.ref);
  return f ? packToFood(entry.dataset, entry.sourceVersion, entry.retrievedAt, f) : null;
}

/** Paketli OFF ürünlerinde barkod araması (yerel, çevrimdışı) */
export async function refFoodByBarcode(code: string): Promise<Food | null> {
  const manifest = await loadManifest();
  const off = manifest.packages.find((p) => p.dataset === "off-tr");
  if (off) await loadPack(off);
  const hit = barcodeIndex.get(code);
  if (!hit) return null;
  const entry = manifest.packages.find((p) => p.dataset === hit.dataset)!;
  return packToFood(entry.dataset, entry.sourceVersion, entry.retrievedAt, hit.food);
}

/**
 * Paket sürümleri değiştiyse günlükteki kayıtların kopyalarını yeni değerlerle karşılaştırır ve
 * fark olanları işaretler. Kayıtların kendisi değiştirilmez; kullanıcı onaylarsa güncellenir.
 */
export async function checkDatasetUpdates(): Promise<{ changedDatasets: string[]; flagged: number }> {
  const manifest = await loadManifest();
  const stored = ((await db().meta.get("datasets"))?.value as Record<string, { version: string; retrievedAt: string; sha256: string }>) ?? {};
  const changed = manifest.packages.filter((p) => stored[p.dataset] && stored[p.dataset].sha256 !== p.sha256);
  let flagged = 0;
  for (const entry of changed) {
    await loadPack(entry);
    const m = index.get(entry.dataset)!;
    const rows = await db().entries.filter((e) => !e.deletedAt && e.foodId.startsWith(entry.dataset + ":")).toArray();
    for (const e of rows) {
      const f = m.get(e.foodId.slice(entry.dataset.length + 1));
      const next = f ? unpackValues(f.v) : null;
      if (next && JSON.stringify(next) !== JSON.stringify(e.snapshot.per100)) {
        await db().entries.update(e.id, { sourceChanged: true });
        flagged++;
      }
    }
  }
  const next: typeof stored = {};
  for (const p of manifest.packages) next[p.dataset] = { version: p.sourceVersion, retrievedAt: p.retrievedAt, sha256: p.sha256 };
  await db().meta.put({ key: "datasets", value: next });
  return { changedDatasets: changed.map((c) => c.dataset), flagged };
}

export const _test = { reset: () => (manifestPromise = null, packs.clear(), index.clear(), barcodeIndex.clear()) };
