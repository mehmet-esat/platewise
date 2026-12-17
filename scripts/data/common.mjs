// Veri paketleri için ortak yardımcılar: sıkı paket biçimi, SHA-256, manifest ve değişiklik raporu.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const OUT_DIR = join(ROOT, "public", "data");
export const REPORT_DIR = join(ROOT, "docs", "data-reports");

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Değer dizisinin sırası: kcal, protein, karbonhidrat (lif hariç), yağ, lif, şeker, doymuş yağ, tuz */
export const PACK_KEYS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "satFat", "salt"];

const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
export const packValues = (n) => PACK_KEYS.map((k) => r3(n[k]));

/** Paket dosyasını yazar, manifest kaydını döner. */
export function writePackage(meta, foods) {
  mkdirSync(OUT_DIR, { recursive: true });
  const file = `${meta.dataset}.json`;
  const body = JSON.stringify({ format: 1, dataset: meta.dataset, version: meta.sourceVersion, retrievedAt: meta.retrievedAt, foods });
  const buf = Buffer.from(body, "utf8");
  writeFileSync(join(OUT_DIR, file), buf);
  return { ...meta, file, bytes: buf.length, sha256: sha256(buf), count: foods.length };
}

export function readManifest() {
  const p = join(OUT_DIR, "manifest.json");
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : { format: 1, packages: [] };
}

export function writeManifest(entries) {
  const m = readManifest();
  for (const e of entries) {
    const i = m.packages.findIndex((p) => p.dataset === e.dataset);
    if (i >= 0) m.packages[i] = e;
    else m.packages.push(e);
  }
  m.generatedAt = new Date().toISOString();
  m.packages.sort((a, b) => a.dataset.localeCompare(b.dataset));
  writeFileSync(join(OUT_DIR, "manifest.json"), JSON.stringify(m, null, 2));
  return m;
}

export function readPreviousFoods(dataset) {
  const p = join(OUT_DIR, `${dataset}.json`);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")).foods;
  } catch {
    return null;
  }
}

/** Eski ve yeni paket arasında eklenen / kaldırılan / değeri değişen kayıtlar. */
export function diffFoods(prev, next) {
  if (!prev) return null;
  const a = new Map(prev.map((f) => [f.i, f]));
  const b = new Map(next.map((f) => [f.i, f]));
  const added = [...b.keys()].filter((k) => !a.has(k));
  const removed = [...a.keys()].filter((k) => !b.has(k));
  const changed = [];
  for (const [k, f] of b) {
    const o = a.get(k);
    if (o && JSON.stringify(o.v) !== JSON.stringify(f.v)) changed.push({ id: k, name: f.n ?? f.e, before: o.v, after: f.v });
  }
  return { added, removed, changed };
}

export function writeChangeReport(dataset, version, diff) {
  mkdirSync(REPORT_DIR, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const lines = [`# ${dataset} değişiklik raporu (${date})`, "", `Kaynak sürümü: ${version}`, ""];
  if (!diff) {
    lines.push("İlk paket: karşılaştırılacak önceki sürüm yok.");
  } else {
    lines.push(`- Eklenen: ${diff.added.length}`, `- Kaldırılan: ${diff.removed.length}`, `- Değeri değişen: ${diff.changed.length}`, "");
    if (diff.changed.length) {
      lines.push("| Kayıt | Önce (kcal, P, K, Y, Lif, Şeker, DY, Tuz) | Sonra |", "|---|---|---|");
      for (const c of diff.changed.slice(0, 200)) lines.push(`| ${c.name} (${c.id}) | ${c.before.join(", ")} | ${c.after.join(", ")} |`);
      if (diff.changed.length > 200) lines.push(`| … ${diff.changed.length - 200} kayıt daha | | |`);
    }
  }
  const p = join(REPORT_DIR, `${dataset}-${date}.md`);
  writeFileSync(p, lines.join("\n") + "\n");
  return p;
}
