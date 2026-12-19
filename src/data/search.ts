// Çevrimdışı besin arama (MiniSearch). Türkçe karakterler katlanır: "sut" yazınca "süt" bulunur.
import MiniSearch from "minisearch";
import { foldTr, stemTr } from "@/core/text.ts";
import type { Basis, Confidence, FoodState } from "@/core/nutrition/types.ts";
import { db } from "./db.ts";
import { loadAllPacks } from "./refstore.ts";
import { packPhoto } from "./pack.ts";

export interface SearchDoc {
  id: string;
  name: string;
  alt: string;
  brand: string;
  kw: string;
  kcal: number | null;
  basis: Basis;
  state: FoodState;
  confidence: Confidence;
  dataset: string;
  /** 0 = kendi besinim/tarifim, 1 = Foundation ve Türk mutfağı, 2 = SR Legacy, 3 = FNDDS, 4 = Open Food Facts */
  tier: number;
  translated: boolean;
  popularQuery?: string[];
  /** Fotoğraf için Vikipedi madde adı (eski Türk mutfağı paketi) */
  wk?: string;
  /** Paketten gelen fotoğraf adresi */
  ph?: string;
}

const TIER: Record<string, number> = { "tr-yemek": 1, "usda-foundation": 1, "usda-srlegacy": 2, "usda-fndds": 3, "off-tr": 4, "off-live": 4 };
const CONF: Record<string, Confidence> = { "tr-yemek": "reference_db", "usda-foundation": "reference_db", "usda-srlegacy": "reference_db", "usda-fndds": "reference_db", "off-tr": "community", "off-live": "community" };

const STOP = new Set(["ve", "ile", "veya", "or", "and", "with", "the", "of"]);
export const processTerm = (t: string) => {
  const f = foldTr(t);
  return f.length < 2 || STOP.has(f) ? null : stemTr(f);
};

let ms: MiniSearch<SearchDoc> | null = null;
let building: Promise<MiniSearch<SearchDoc>> | null = null;
const docs = new Map<string, SearchDoc>();

function newIndex() {
  return new MiniSearch<SearchDoc>({
    fields: ["name", "alt", "brand", "kw"],
    storeFields: ["id"],
    processTerm,
    searchOptions: { boost: { name: 3, brand: 2, alt: 1, kw: 1 }, prefix: true, fuzzy: (term) => (term.length > 4 ? 0.2 : false), combineWith: "AND" },
  });
}

async function userDocs(): Promise<SearchDoc[]> {
  const foods = (await db().userFoods.toArray()).filter((f) => !f.deletedAt);
  const recipes = (await db().recipes.toArray()).filter((r) => !r.deletedAt);
  return [
    ...foods.map((u) => ({ id: u.id, name: u.food.nameTr, alt: u.food.nameEn ?? "", brand: u.food.brand ?? "", kw: u.food.barcode ?? "", kcal: u.food.per100.kcal, basis: u.food.basis, state: u.food.state, confidence: u.food.confidence, dataset: "user", tier: 0, translated: true })),
    ...recipes.map((r) => ({ id: `recipe:${r.id}`, name: r.name, alt: "tarif", brand: "", kw: "tarif yemek", kcal: null, basis: "g" as Basis, state: "cooked" as FoodState, confidence: "user_estimate" as Confidence, dataset: "recipe", tier: 0, translated: true })),
  ];
}

export function buildIndex(): Promise<MiniSearch<SearchDoc>> {
  if (ms) return Promise.resolve(ms);
  building ??= (async () => {
    const { packs } = await loadAllPacks();
    const idx = newIndex();
    const all: SearchDoc[] = [];
    for (const p of packs) {
      for (const f of p.foods) {
        all.push({
          id: `${p.dataset}:${f.i}`,
          name: f.n ?? f.e ?? f.i,
          alt: f.n ? (f.e ?? "") : "",
          brand: f.b ?? "",
          kw: [f.w, f.bc, f.pop].filter(Boolean).join(" "),
          popularQuery: f.pop ? foldTr(f.pop).split("|") : undefined,
          wk: f.wk,
          ph: packPhoto(f),
          kcal: f.v[0] ?? null,
          basis: f.ba,
          state: f.st,
          confidence: CONF[p.dataset] ?? "community",
          dataset: p.dataset,
          tier: TIER[p.dataset] ?? 5,
          translated: !!f.n || p.dataset.startsWith("off"),
        });
      }
    }
    all.push(...(await userDocs()));
    for (const d of all) docs.set(d.id, d);
    await idx.addAllAsync(all, { chunkSize: 2000 });
    ms = idx;
    return idx;
  })();
  building.catch(() => (building = null));
  return building;
}

/** Kullanıcı besini ya da tarifi eklenince/silinince dizini günceller */
export async function refreshUserDocs() {
  if (!ms) return;
  for (const [id, d] of docs) if (d.tier === 0 && ms.has(id)) ms.discard(id), docs.delete(id);
  const list = await userDocs();
  for (const d of list) docs.set(d.id, d);
  ms.addAll(list);
}

export interface SearchHit extends SearchDoc {
  score: number;
}

export async function searchFoods(query: string, limit = 60): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const idx = await buildIndex();
  const res = idx.search(q, {
    boostDocument: (id) => {
      const d = docs.get(String(id));
      if (!d) return 1;
      const tierBoost = [3, 1.6, 1.35, 1.1, 1.2][d.tier] ?? 1;
      return tierBoost * (d.translated ? 1 : 0.55) * (d.kcal == null ? 0.3 : 1);
    },
  });
  let hits = res;
  if (hits.length === 0) hits = idx.search(q, { combineWith: "OR" });
  // Tam eşleşmeleri adayları kesmeden önce ayır. Kısa marka adları temel besini
  // ilk üç sonuçtan çıkarabilse bile limit=1 ile tam liste aynı kaydı döndürür.
  const folded = foldTr(q);
  const personal: SearchHit[] = [];
  const basic: SearchHit[] = [];
  const rest: SearchHit[] = [];
  for (const hit of hits) {
    const doc = docs.get(String(hit.id))!;
    if (doc.tier === 0 && foldTr(doc.name.trim()) === folded) personal.push({ ...doc, score: hit.score });
    else if (doc.popularQuery?.includes(folded)) basic.push({ ...doc, score: hit.score });
    else if (rest.length < limit * 3) rest.push({ ...doc, score: hit.score });
  }
  return [...personal, ...basic, ...rerank(q, rest)].slice(0, limit);
}

/** Sorguda geçmeyen özel çeşit sözcükleri (filizlenmiş, yapışkan…) ve fazladan niteleyiciler sonucu geri iter. */
const VARIANT = new Set(["filizlenmis", "yapiskan", "bebek", "mama", "kurutulmus", "dondurulmus", "konserve", "toz", "liyofilize", "sprouted", "glutinous", "baby", "dehydrated"].map((w) => processTerm(w)!));
const words = (t: string) => t.split(/[\s,;()/]+/).map(processTerm).filter((w): w is string => !!w);
export function rerank<T extends { name: string; score: number; tier: number }>(query: string, hits: T[]): T[] {
  const qw = words(query);
  return hits
    .map((h) => {
      if (h.tier === 0) return h;
      const nw = words(h.name);
      const extra = nw.filter((w) => !qw.includes(w));
      const variants = extra.filter((w) => VARIANT.has(w)).length;
      const head = nw[0] != null && nw[0] === qw[0] ? 1.5 : 1; // "Süt, tam yağlı" > "Sütaş çikolatalı süt"
      return { ...h, score: (h.score * head * Math.pow(0.5, variants)) / (1 + 0.05 * extra.length) };
    })
    .sort((a, b) => b.score - a.score);
}

export const docById = (id: string) => docs.get(id) ?? null;
export const _test = { reset: () => ((ms = null), (building = null), docs.clear()) };
