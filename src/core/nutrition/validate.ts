// Veri doğrulama (plan §2.4). Geçemeyen kayıt reddedilir ya da işaretlenir; asla "düzeltilmez".
import { atwaterDeviationPct, atwaterKcal, isAtwaterInconsistent } from "./calc.ts";
import type { Basis, Nutrients } from "./types.ts";

/** Kayıtla birlikte saklanan ve kullanıcıya gösterilen işaretler */
export type IssueCode =
  | "energy_calculated"
  | "atwater"
  | "sugar_gt_carbs"
  | "satfat_gt_fat"
  | "no_fiber_carbs"
  | "off_serving_based"
  | "off_old"
  | "srlegacy"
  | "fndds";

export const ISSUE_TEXT: Record<IssueCode, string> = {
  energy_calculated: "Enerji kaynakta yok; makrolardan hesaplandı.",
  atwater: "Değerler birbiriyle tutarsız olabilir: enerji, makrolardan hesaplanandan %15'ten fazla farklı.",
  sugar_gt_carbs: "Şeker, karbonhidrattan fazla görünüyor.",
  satfat_gt_fat: "Doymuş yağ, toplam yağdan fazla görünüyor.",
  no_fiber_carbs: "Kaynakta lif değeri yok; lif dahil karbonhidrat, lif hariç tanıma çevrilemedi.",
  off_serving_based: "Etiket porsiyon başına girilmiş; 100 g/ml değerleri Open Food Facts tarafından hesaplanmış.",
  off_old: "Ürün 24 aydan uzun süredir güncellenmemiş; etiket değişmiş olabilir, paketle karşılaştırın.",
  srlegacy: "2018 tarihli, artık güncellenmeyen referans veri.",
  fndds: "ABD tarifine göre hazırlanmış yemek verisi.",
};

export interface ValidationResult {
  ok: boolean;
  /** Reddetme nedenleri (kayıt kullanılmaz) */
  errors: string[];
  /** İşaretler (kayıt kullanılır, kullanıcıya gösterilir) */
  flags: IssueCode[];
  atwaterDeviationPct: number | null;
}

const MASS_KEYS = ["protein", "carbs", "fat", "fiber", "sugar", "satFat", "salt"] as const;
const LABEL: Record<string, string> = {
  protein: "Protein",
  carbs: "Karbonhidrat",
  fat: "Yağ",
  fiber: "Lif",
  sugar: "Şeker",
  satFat: "Doymuş yağ",
  salt: "Tuz",
};

/** 100 g/ml başına değerleri doğrular. */
export function validatePer100(n: Nutrients, alcohol = 0): ValidationResult {
  const errors: string[] = [];
  const flags: IssueCode[] = [];
  const any = Object.values(n).some((v) => v != null);
  if (!any) errors.push("Hiçbir besin değeri yok.");
  for (const k of MASS_KEYS) {
    const v = n[k];
    if (v == null) continue;
    if (!Number.isFinite(v) || v < 0 || v > 100) errors.push(`${LABEL[k]} 0–100 g aralığı dışında (${v}).`);
  }
  // Saf yağ 100 g'da 900 kcal'dir; USDA yağa özel 9,02 katsayısı kullandığı için 902 kcal yazar.
  // Sınırın amacı birim hatasını (kJ'nin kcal yazılması) yakalamak: 905'e kadar kabul edilir.
  if (n.kcal != null && (!Number.isFinite(n.kcal) || n.kcal < 0 || n.kcal > 905)) {
    errors.push(`Enerji 0–900 kcal aralığı dışında (${n.kcal}).`);
  }
  const sum = (n.protein ?? 0) + (n.carbs ?? 0) + (n.fat ?? 0) + (n.fiber ?? 0);
  if (sum > 102) errors.push(`Protein + karbonhidrat + yağ + lif 100 g'ı aşıyor (${Math.round(sum * 10) / 10} g).`);
  if (n.sugar != null && n.carbs != null && n.sugar > n.carbs + 0.5) flags.push("sugar_gt_carbs");
  if (n.satFat != null && n.fat != null && n.satFat > n.fat + 0.5) flags.push("satfat_gt_fat");
  if (n.kcal == null && atwaterKcal(n, alcohol) != null) flags.push("energy_calculated");
  if (isAtwaterInconsistent(n, alcohol)) flags.push("atwater");
  return { ok: errors.length === 0, errors, flags, atwaterDeviationPct: atwaterDeviationPct(n, alcohol) };
}

export interface ParsedServing {
  label: string;
  amount: number;
  unit: Basis;
}

const UNIT: Record<string, { unit: Basis; factor: number }> = {
  g: { unit: "g", factor: 1 },
  gr: { unit: "g", factor: 1 },
  gram: { unit: "g", factor: 1 },
  kg: { unit: "g", factor: 1000 },
  mg: { unit: "g", factor: 0.001 },
  ml: { unit: "ml", factor: 1 },
  cl: { unit: "ml", factor: 10 },
  dl: { unit: "ml", factor: 100 },
  l: { unit: "ml", factor: 1000 },
  lt: { unit: "ml", factor: 1000 },
  litre: { unit: "ml", factor: 1000 },
};

/**
 * Porsiyon dizesini ayrıştırır: "30 g", "1 dilim (25 g)", "250 ml", "1 kutu (330 ml)", "2 x 15 g".
 * Ölçü birimi bulunamazsa null döner (tahmin yapılmaz).
 */
export function parseServing(text: string | null | undefined): ParsedServing | null {
  if (!text) return null;
  const s = text.trim().replace(/,/g, ".");
  const paren = s.match(/^(.*?)\(\s*([\d.]+)\s*([a-zA-Z]+)\s*\)\s*$/);
  if (paren) {
    const u = UNIT[paren[3].toLowerCase()];
    const amount = Number(paren[2]);
    if (u && amount > 0) {
      const label = paren[1].trim() || `${amount} ${paren[3]}`;
      return { label, amount: amount * u.factor, unit: u.unit };
    }
  }
  const mul = s.match(/^([\d.]+)\s*[x×]\s*([\d.]+)\s*([a-zA-Z]+)$/);
  if (mul) {
    const u = UNIT[mul[3].toLowerCase()];
    const amount = Number(mul[1]) * Number(mul[2]);
    if (u && amount > 0) return { label: s, amount: amount * u.factor, unit: u.unit };
  }
  const plain = s.match(/^([\d.]+)\s*([a-zA-Z]+)\.?$/);
  if (plain) {
    const u = UNIT[plain[2].toLowerCase()];
    const amount = Number(plain[1]);
    if (u && amount > 0) return { label: s, amount: amount * u.factor, unit: u.unit };
  }
  return null;
}
