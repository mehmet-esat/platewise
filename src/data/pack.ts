// Uygulamayla gelen veri paketlerinin sıkı biçimi ve ortak besin modeline açılması.
import type { Basis, Confidence, Food, FoodState, Nutrients } from "@/core/nutrition/types.ts";
import { isAtwaterInconsistent, atwaterDeviationPct } from "@/core/nutrition/calc.ts";

export interface PackFood {
  i: string;
  n: string | null;
  e?: string;
  b?: string;
  bc?: string;
  c?: string;
  st: FoodState;
  ba: Basis;
  v: (number | null)[];
  ct?: number;
  sv?: [string, number][];
  pk?: number;
  x?: string[];
  eb?: string;
  ec?: 1;
  w?: string;
  /** Bu kaydı öne çıkaran Türkçe sorgu(lar), "|" ile ayrılır. */
  pop?: string;
  /** Standart tarif: [malzeme, g] */
  rc?: [string, number][];
  /** Tarifin pişmiş ağırlığı (g) */
  ry?: number;
  /** Fotoğraf için Türkçe Vikipedi madde adı (eski paketler) */
  wk?: string;
  /** Sabitlenmiş Wikimedia Commons fotoğraf dosyası (Türk mutfağı) */
  im?: string;
  /** OFF ön yüz fotoğrafı: dil ve sürüm, ör. "tr.14" → front_tr.14 */
  fi?: string;
  /** Tarif notu ("şekersiz", "iç malzemeler hariç") */
  nt?: string;
  /** Tarifte kullanılan USDA kayıtları */
  src?: string[];
  lm?: string;
  img?: string;
  al?: number;
}

export interface PackFile {
  format: 1;
  dataset: string;
  version: string;
  retrievedAt: string;
  foods: PackFood[];
}

export interface ManifestEntry {
  dataset: string;
  title: string;
  sourceVersion: string;
  sourceUrl: string;
  retrievedAt: string;
  count: number;
  rejected: number;
  flagged: number;
  translated: number | null;
  note: string | null;
  changeReport: string;
  changes: { added: number; removed: number; changed: number } | null;
  license: string;
  licenseUrl: string;
  attribution: string;
  publisher: string;
  file: string;
  bytes: number;
  sha256: string;
}

export interface Manifest {
  format: 1;
  generatedAt: string;
  packages: ManifestEntry[];
}

export const PACK_KEYS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "satFat", "salt"] as const;

export function unpackValues(v: (number | null)[]): Nutrients {
  const out = {} as Nutrients;
  PACK_KEYS.forEach((k, i) => (out[k] = v[i] ?? null));
  return out;
}

const DATASET_INFO: Record<string, { kind: Food["source"]["kind"]; confidence: Confidence; license: string; note?: string; url: (id: string) => string | undefined }> = {
  "tr-yemek": { kind: "recipe", confidence: "reference_db", license: "Malzemeler CC0 1.0 — USDA FoodData Central", note: "Standart ev tarifinden hesaplandı; tarife göre ±%20–30 değişebilir", url: () => undefined },
  "usda-foundation": { kind: "usda", confidence: "reference_db", license: "CC0 1.0 — USDA FoodData Central", url: (id) => `https://fdc.nal.usda.gov/food-details/${id}/nutrients` },
  "usda-srlegacy": { kind: "usda", confidence: "reference_db", license: "CC0 1.0 — USDA FoodData Central", note: "2018, güncellenmeyen referans", url: (id) => `https://fdc.nal.usda.gov/food-details/${id}/nutrients` },
  "usda-fndds": { kind: "usda", confidence: "reference_db", license: "CC0 1.0 — USDA FoodData Central", note: "ABD tarifine göre", url: (id) => `https://fdc.nal.usda.gov/food-details/${id}/nutrients` },
  "off-tr": { kind: "off", confidence: "community", license: "ODbL 1.0 — Open Food Facts katkıcıları", url: (id) => `https://world.openfoodfacts.org/product/${id}` },
  "off-live": { kind: "off", confidence: "community", license: "ODbL 1.0 — Open Food Facts katkıcıları", note: "Open Food Facts'ten canlı sorgulandı", url: (id) => `https://world.openfoodfacts.org/product/${id}` },
};

function offImagePath(code: string) {
  if (code.length <= 8) return code;
  const c = code.padStart(13, "0");
  return `${c.slice(0, 3)}/${c.slice(3, 6)}/${c.slice(6, 9)}/${c.slice(9)}`;
}

/** Paket kaydının fotoğraf adresi (küçük boy). Adres derleme sırasında bulunduğu için çalışırken arama yapılmaz. */
export function packPhoto(p: Pick<PackFood, "i" | "bc" | "im" | "fi">): string | undefined {
  if (p.im) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.im)}?width=330`;
  const code = p.bc ?? p.i;
  if (p.fi && p.fi !== "-" && /^\d{8,14}$/.test(code)) return `https://images.openfoodfacts.org/images/products/${offImagePath(code)}/front_${p.fi}.200.jpg`;
  return undefined;
}

export const refId = (dataset: string, i: string) => `${dataset}:${i}`;

export function packToFood(dataset: string, version: string, retrievedAt: string, p: PackFood): Food {
  const info = DATASET_INFO[dataset];
  const per100 = unpackValues(p.v);
  const issues = [...(p.x ?? [])];
  return {
    id: refId(dataset, p.i),
    nameTr: p.n ?? p.e ?? p.i,
    nameEn: p.e,
    brand: p.b,
    barcode: p.bc,
    category: p.c,
    state: p.st,
    basis: p.ba,
    per100,
    carbsConvention: "available",
    carbsTotalRaw: p.ct ?? null,
    servings: (p.sv ?? []).map(([label, amount]) => ({ label, amount })),
    packageSize: p.pk ? { amount: p.pk, unit: p.ba } : undefined,
    source: {
      kind: info?.kind ?? "custom",
      ref: p.i,
      dataset,
      datasetVersion: version,
      retrievedAt,
      lastModified: p.lm,
      url: info?.url(p.i),
      license: info?.license ?? "",
      note: [info?.note, p.nt].filter(Boolean).join(" · ") || undefined,
      energyBasis: p.eb,
    },
    confidence: info?.confidence ?? "community",
    checks: {
      atwaterDeviationPct: atwaterDeviationPct(per100, p.al ?? 0),
      issues: isAtwaterInconsistent(per100, p.al ?? 0) && !issues.includes("atwater") ? [...issues, "atwater"] : issues,
    },
    energyCalculated: p.ec === 1,
    labelImageUrl: p.img,
    ingredients: p.rc?.map(([name, grams]) => ({ name, grams })),
    cookedWeight: p.ry,
    wikiTitle: p.wk,
    photoUrl: packPhoto(p),
    photoChecked: p.fi !== undefined || undefined,
  };
}
