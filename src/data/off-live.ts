// Open Food Facts tek ürün sorgusu (yalnızca okuma, hesap gerekmez).
// Sınır: dakikada 15 ürün sorgusu (OFF kullanım koşulları). Sonuç yerelde önbelleğe alınır.
import { atwaterKcal, kcalFromKj } from "@/core/nutrition/calc.ts";
import { parseServing, validatePer100 } from "@/core/nutrition/validate.ts";
import type { Food } from "@/core/nutrition/types.ts";
import { db } from "./db.ts";
import { packToFood, PACK_KEYS, type PackFood } from "./pack.ts";

export const OFF_LIMIT_PER_MIN = 15;
const stamps: number[] = [];

export class OffRateLimitError extends Error {
  constructor(public waitSec: number) {
    super(`Open Food Facts dakikada ${OFF_LIMIT_PER_MIN} sorguya izin veriyor. ${waitSec} saniye sonra yeniden deneyin.`);
  }
}

export class OffOfflineError extends Error {
  constructor() {
    super("İnternet bağlantısı yok. Barkod yerel veride bulunamadı; etiketi elle girebilirsiniz.");
  }
}

/** Kayan pencere: son 60 sn'deki istek sayısı */
export function takeSlot(now = Date.now()): number {
  while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
  if (stamps.length >= OFF_LIMIT_PER_MIN) return Math.ceil((60_000 - (now - stamps[0])) / 1000);
  stamps.push(now);
  return 0;
}

const FIELDS = "code,product_name,product_name_tr,brands,nutriments,nutrition_data_per,serving_size,product_quantity,product_quantity_unit,quantity,last_modified_t,image_nutrition_url,image_nutrition_small_url,image_front_small_url,categories_tags";

interface OffProduct {
  code: string;
  product_name?: string;
  product_name_tr?: string;
  brands?: string;
  nutriments?: Record<string, number | string>;
  nutrition_data_per?: string;
  serving_size?: string;
  product_quantity?: number | string;
  product_quantity_unit?: string;
  quantity?: string;
  last_modified_t?: number;
  image_nutrition_url?: string;
  image_front_small_url?: string;
  categories_tags?: string[];
}

export type OffResult = { status: "found"; food: Food; pack: PackFood } | { status: "not_found" } | { status: "invalid"; reasons: string[]; name: string };

export function offToPack(p: OffProduct, now = Date.now()): { pack: PackFood | null; reasons: string[] } {
  const n = p.nutriments ?? {};
  const num = (k: string) => {
    const v = n[`${k}_100g`];
    const x = typeof v === "string" ? Number(v) : v;
    return typeof x === "number" && Number.isFinite(x) ? x : null;
  };
  let kcal = num("energy-kcal");
  let eb: string | undefined;
  if (kcal == null && num("energy-kj") != null) {
    kcal = kcalFromKj(num("energy-kj")!);
    eb = "kJ → kcal (÷4,184)";
  }
  const sodium = num("sodium");
  const per100 = { kcal, protein: num("proteins"), carbs: num("carbohydrates"), fat: num("fat"), fiber: num("fiber"), sugar: num("sugars"), satFat: num("saturated-fat"), salt: num("salt") ?? (sodium == null ? null : sodium * 2.5) };
  const alcohol = num("alcohol") ?? 0;
  const v = validatePer100(per100, alcohol);
  if (!v.ok) return { pack: null, reasons: v.errors };
  const issues: string[] = [...v.flags];
  let ec: 1 | undefined;
  if (per100.kcal == null) {
    const a = atwaterKcal(per100, alcohol);
    if (a == null) return { pack: null, reasons: ["Enerji yok ve makrolardan hesaplanamıyor."] };
    per100.kcal = a;
    ec = 1;
  }
  if (p.nutrition_data_per === "serving") issues.push("off_serving_based");
  if (p.last_modified_t && now - p.last_modified_t * 1000 > 24 * 30.44 * 86400_000) issues.push("off_old");
  const unit = String(p.product_quantity_unit ?? "").toLowerCase();
  const basis = ["ml", "cl", "l", "dl"].includes(unit) || /\d\s*(ml|cl|lt|l)\b/i.test(p.quantity ?? "") ? "ml" : "g";
  const sv = parseServing(p.serving_size);
  const pq = Number(p.product_quantity);
  const pack: PackFood = {
    i: p.code,
    n: (p.product_name_tr || p.product_name || "").trim() || `Ürün ${p.code}`,
    b: p.brands?.split(",")[0]?.trim() || undefined,
    bc: p.code,
    st: "packaged",
    ba: basis,
    v: PACK_KEYS.map((k) => per100[k]),
    sv: sv && sv.unit === basis ? [[sv.label, sv.amount]] : undefined,
    pk: pq > 0 && pq <= 20000 && ((basis === "ml" && ["ml", "cl", "l", "dl"].includes(unit)) || (basis === "g" && ["g", "kg"].includes(unit))) ? pq : undefined,
    lm: p.last_modified_t ? new Date(p.last_modified_t * 1000).toISOString().slice(0, 10) : undefined,
    img: p.image_nutrition_url,
    // Ön yüz fotoğrafı aynı yanıtta gelir; "-" fotoğrafın sorulduğunu ve olmadığını belirtir (ikinci istek atılmaz).
    fi: /\/front_([a-z]{2,3}\.\d+)\.\d+\.jpg$/.exec(p.image_front_small_url ?? "")?.[1] ?? "-",
    eb,
    ec,
    al: alcohol || undefined,
    x: issues.length ? issues : undefined,
  };
  return { pack, reasons: [] };
}

export async function fetchOffProduct(code: string, fetcher: typeof fetch = fetch): Promise<OffResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new OffOfflineError();
  const wait = takeSlot();
  if (wait > 0) throw new OffRateLimitError(wait);
  let r: Response;
  try {
    r = await fetcher(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { headers: { Accept: "application/json" } });
  } catch {
    throw new OffOfflineError();
  }
  if (r.status === 404) return { status: "not_found" };
  if (r.status === 429) throw new OffRateLimitError(60);
  if (!r.ok) throw new Error(`Open Food Facts yanıt vermedi (HTTP ${r.status}).`);
  const body = (await r.json()) as { status?: number; product?: OffProduct };
  if (!body.product || body.status === 0) return { status: "not_found" };
  const { pack, reasons } = offToPack({ ...body.product, code });
  if (!pack) return { status: "invalid", reasons, name: body.product.product_name ?? code };
  const fetchedAt = new Date().toISOString();
  await db().refFoods.put({ ...pack, id: `off-live:${code}`, dataset: "off-live" });
  await db().meta.put({ key: `off-live:${code}`, value: fetchedAt });
  return { status: "found", pack, food: packToFood("off-live", fetchedAt.slice(0, 10), fetchedAt, pack) };
}

export async function cachedOffProduct(code: string): Promise<Food | null> {
  const row = await db().refFoods.get(`off-live:${code}`);
  if (!row) return null;
  const at = ((await db().meta.get(`off-live:${code}`))?.value as string) ?? "";
  return packToFood("off-live", at.slice(0, 10), at, row);
}
