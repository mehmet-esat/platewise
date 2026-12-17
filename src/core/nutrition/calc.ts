// Hesap motoru (plan §2.2). Saklanan değerler yuvarlanmaz; yuvarlama yalnızca gösterimde yapılır.
import { NUTRIENT_KEYS, emptyNutrients, type Basis, type Food, type Nutrients, type NutrientKey } from "./types.ts";

export class UnitMismatchError extends Error {
  constructor(foodBasis: Basis, given: Basis) {
    super(
      foodBasis === "g"
        ? `Bu besinin değerleri 100 g başına; mililitre ile girilemez (yoğunluk bilinmeden ml→g dönüşümü yapılmaz). Verilen birim: ${given}`
        : `Bu besinin değerleri 100 ml başına; gram ile girilemez (yoğunluk bilinmeden g→ml dönüşümü yapılmaz). Verilen birim: ${given}`,
    );
    this.name = "UnitMismatchError";
  }
}

export class InvalidQuantityError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "InvalidQuantityError";
  }
}

/** Kullanıcının girdiği miktar */
export type Quantity =
  | { mode: "base"; amount: number; unit: Basis }
  | { mode: "serving"; servingIndex: number; count: number }
  | { mode: "package"; count: number };

const finite = (n: number) => Number.isFinite(n) && n >= 0;

/** Değerleri miktara ölçekler: per100 × miktar / 100. Eksik değer eksik kalır. */
export function scale(per100: Nutrients, amount: number): Nutrients {
  if (!finite(amount)) throw new InvalidQuantityError("Miktar sıfır ya da pozitif bir sayı olmalı.");
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k];
    out[k] = v == null ? null : (v * amount) / 100;
  }
  return out;
}

/** Miktarı besinin kendi birimine (g ya da ml) çevirir. Porsiyonla giriş: porsiyon × adet. */
export function quantityToBase(food: Food, q: Quantity): number {
  switch (q.mode) {
    case "base":
      if (q.unit !== food.basis) throw new UnitMismatchError(food.basis, q.unit);
      if (!finite(q.amount)) throw new InvalidQuantityError("Miktar sıfır ya da pozitif bir sayı olmalı.");
      return q.amount;
    case "serving": {
      const s = food.servings[q.servingIndex];
      if (!s) throw new InvalidQuantityError("Seçilen porsiyon bulunamadı.");
      if (!finite(q.count)) throw new InvalidQuantityError("Adet sıfır ya da pozitif bir sayı olmalı.");
      return s.amount * q.count;
    }
    case "package":
      if (!food.packageSize) throw new InvalidQuantityError("Bu besin için paket boyutu girilmemiş.");
      if (food.packageSize.unit !== food.basis) throw new UnitMismatchError(food.basis, food.packageSize.unit);
      if (!finite(q.count)) throw new InvalidQuantityError("Adet sıfır ya da pozitif bir sayı olmalı.");
      return food.packageSize.amount * q.count;
  }
}

/** Bir kaydın besin değerleri. Pişmiş ağırlığı olmayan tarifte yalnızca porsiyonla giriş yapılır. */
export function computeEntry(food: Food, q: Quantity): Nutrients {
  const r = food.recipe;
  if (r && r.cookedWeight == null) {
    if (q.mode !== "serving") {
      throw new InvalidQuantityError("Bu tarif için pişmiş ağırlık girilmemiş; yalnızca porsiyonla eklenebilir.");
    }
    if (!finite(q.count)) throw new InvalidQuantityError("Adet sıfır ya da pozitif bir sayı olmalı.");
    const out = emptyNutrients();
    for (const k of NUTRIENT_KEYS) {
      const v = r.totals[k];
      out[k] = v == null ? null : (v / r.servings) * q.count;
    }
    return out;
  }
  return scale(food.per100, quantityToBase(food, q));
}

/** Toplamdaki bir besin öğesi: bilinen değerlerin toplamı + değeri eksik kayıt sayısı */
export interface TotalValue {
  value: number;
  missing: number;
  count: number;
}
export type Totals = Record<NutrientKey, TotalValue>;

/** Günlük toplam: ham (yuvarlanmamış) değerlerin toplamı, eksikler ayrıca sayılır. */
export function sumNutrients(list: Nutrients[]): Totals {
  const t = {} as Totals;
  for (const k of NUTRIENT_KEYS) t[k] = { value: 0, missing: 0, count: list.length };
  for (const n of list) {
    for (const k of NUTRIENT_KEYS) {
      const v = n[k];
      if (v == null) t[k].missing += 1;
      else t[k].value += v;
    }
  }
  return t;
}

/** Toplamı tek bir besin değeri nesnesine çevirir (eksik varsa yine de bilinen toplam). */
export function totalsToNutrients(t: Totals): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) out[k] = t[k].count === t[k].missing ? null : t[k].value;
  return out;
}

export const kcalFromKj = (kj: number) => kj / 4.184;

/** AB katsayıları (1169/2011 Ek XIV): protein 4, karbonhidrat 4, yağ 9, lif 2, alkol 7, poliol 2,4 */
export function atwaterKcal(n: Pick<Nutrients, "protein" | "carbs" | "fat" | "fiber">, alcohol = 0): number | null {
  if (n.protein == null || n.carbs == null || n.fat == null) return null;
  return 4 * n.protein + 4 * n.carbs + 9 * n.fat + 2 * (n.fiber ?? 0) + 7 * alcohol;
}

/** Kaynaktaki kcal ile Atwater hesabı arasındaki sapma (%). Bilgi amaçlıdır; değer değiştirilmez. */
export function atwaterDeviationPct(n: Nutrients, alcohol = 0): number | null {
  const a = atwaterKcal(n, alcohol);
  if (a == null || n.kcal == null) return null;
  if (n.kcal === 0 && a === 0) return 0;
  const base = Math.max(n.kcal, a);
  return (Math.abs(n.kcal - a) / base) * 100;
}

/** Sapma %15'i ve 10 kcal'i aşarsa tutarsız sayılır (çok düşük enerjili besinlerde yüzde yanıltıcı olur). */
export function isAtwaterInconsistent(n: Nutrients, alcohol = 0): boolean {
  const a = atwaterKcal(n, alcohol);
  const d = atwaterDeviationPct(n, alcohol);
  if (a == null || d == null || n.kcal == null) return false;
  return d > 15 && Math.abs(n.kcal - a) > 10;
}

/** USDA "Carbohydrate, by difference" lifi içerir; AB/TR tanımına çevirir. Lif yoksa çevrilemez (null). */
export function availableCarbsFromTotal(total: number | null, fiber: number | null): number | null {
  if (total == null) return null;
  if (total === 0) return 0;
  if (fiber == null) return null;
  return Math.max(0, total - fiber);
}

/** Tuz = sodyum × 2,5 (AB 1169/2011 Ek I). Sodyum mg cinsinden verilir, tuz g döner. */
export const saltFromSodiumMg = (mg: number) => (mg * 2.5) / 1000;

/** Tarif: malzemelerin toplamı; pişmiş ağırlık varsa pişmiş 100 g başına değer. */
export function recipePer100(totals: Nutrients, cookedWeight: number | null): Nutrients {
  if (cookedWeight == null) return emptyNutrients();
  if (!(cookedWeight > 0)) throw new InvalidQuantityError("Pişmiş ağırlık sıfırdan büyük olmalı.");
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = totals[k];
    out[k] = v == null ? null : (v / cookedWeight) * 100;
  }
  return out;
}

/** Porsiyon başına değerler (tarifin 1/n'i). */
export function perServing(totals: Nutrients, servings: number): Nutrients {
  if (!(servings > 0)) throw new InvalidQuantityError("Porsiyon sayısı sıfırdan büyük olmalı.");
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = totals[k];
    out[k] = v == null ? null : v / servings;
  }
  return out;
}

/** Bir porsiyon tabanlı etiketi 100 g/ml'ye çevirir (etiket girişinde). */
export function servingTo100(perServingValues: Nutrients, servingAmount: number): Nutrients {
  if (!(servingAmount > 0)) throw new InvalidQuantityError("Porsiyon miktarı sıfırdan büyük olmalı.");
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = perServingValues[k];
    out[k] = v == null ? null : (v / servingAmount) * 100;
  }
  return out;
}
