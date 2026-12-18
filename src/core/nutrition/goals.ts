// Kilo hedefli günlük plan: klasik diyet uygulamalarının yöntemi.
// Bazal metabolizma: Mifflin-St Jeor (1990), https://pubmed.ncbi.nlm.nih.gov/2305711/
// Hareket çarpanları: 1,2 / 1,375 / 1,55 / 1,725 (yaygın kullanılan PAL katsayıları).
// 1 kg vücut ağırlığı ≈ 7700 kcal varsayımıyla haftalık hız günlük açığa çevrilir.
// İdeal kilo: VKİ 22 (sağlıklı aralığın ortası); sağlıklı aralık DSÖ VKİ 18,5–24,9.
// Su: EFSA 2010 toplam su yeterli alımı (erkek 2,5 L, kadın 2,0 L), yaklaşık %80'i içeceklerden.

export const ACTIVITY_LEVELS = {
  inactive: { label: "Hareketsiz", hint: "Masa başı iş, egzersiz yok ya da çok az", factor: 1.2 },
  low: { label: "Az hareketli", hint: "Haftada 1–3 gün hafif egzersiz veya yürüyüş", factor: 1.375 },
  active: { label: "Orta hareketli", hint: "Haftada 3–5 gün egzersiz", factor: 1.55 },
  very: { label: "Çok hareketli", hint: "Haftada 6–7 gün yoğun antrenman ya da ağır iş", factor: 1.725 },
} as const;
export type ActivityLevel = keyof typeof ACTIVITY_LEVELS;

export const GOALS = {
  lose: "Kilo vermek",
  maintain: "Kilomu korumak",
  gain: "Kilo almak",
} as const;
export type Goal = keyof typeof GOALS;

/** Haftalık hız seçenekleri (kg/hafta) */
export const PACES: Record<Exclude<Goal, "maintain">, readonly number[]> = {
  lose: [0.25, 0.5, 0.75, 1],
  gain: [0.25, 0.5],
};

export const KCAL_PER_KG = 7700;
/** Gözetimsiz diyette önerilen en düşük günlük enerji */
export const MIN_KCAL = { female: 1200, male: 1500 } as const;

export interface PlanInput {
  sex: "female" | "male" | null;
  birthYear: number | null;
  birthMonth: number | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel | null;
  goal: Goal | null;
  targetWeightKg: number | null;
  paceKg: number | null;
}

export interface Plan {
  age: number;
  bmr: number;
  tdee: number;
  kcal: number;
  /** Hedefin gerektirdiği açık alt sınırla kısıtlandıysa true */
  clamped: boolean;
  /** Günlük açık (−) ya da fazla (+), kcal */
  delta: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  waterMl: number;
  bmi: number;
  idealKg: number;
  healthyKg: [number, number];
  /** Hedef kiloya tahmini hafta sayısı; korumada ya da hedef yoksa null */
  weeks: number | null;
  goal: Goal;
}

export function ageOn(birthYear: number, birthMonth: number | null, day: Date) {
  return day.getFullYear() - birthYear + (day.getMonth() + 1 - (birthMonth ?? 7)) / 12;
}

export const bmiOf = (kg: number, cm: number) => kg / (cm / 100) ** 2;

/** Boy için sağlıklı kilo aralığı ve ideal kilo (VKİ 22) */
export function weightRange(cm: number) {
  const m2 = (cm / 100) ** 2;
  return { idealKg: Math.round(22 * m2 * 10) / 10, healthyKg: [Math.round(18.5 * m2 * 10) / 10, Math.round(24.9 * m2 * 10) / 10] as [number, number] };
}

export function bmiClass(bmi: number) {
  if (bmi < 18.5) return { key: "under", label: "Zayıf" } as const;
  if (bmi < 25) return { key: "normal", label: "Normal" } as const;
  if (bmi < 30) return { key: "over", label: "Fazla kilolu" } as const;
  return { key: "obese", label: "Obez" } as const;
}

const round = (v: number, to: number) => Math.round(v / to) * to;

export function dailyPlan(p: PlanInput, day: Date): Plan | null {
  const { sex, birthYear, heightCm: cm, weightKg: kg, activityLevel } = p;
  if (sex !== "male" && sex !== "female") return null;
  if (!birthYear || !Number.isInteger(birthYear) || !cm || !Number.isFinite(cm) || cm < 120 || cm > 250) return null;
  if (!kg || !Number.isFinite(kg) || kg < 30 || kg > 350) return null;
  if (!activityLevel || !Object.hasOwn(ACTIVITY_LEVELS, activityLevel)) return null;
  const age = ageOn(birthYear, p.birthMonth, day);
  // Mifflin-St Jeor yetişkinlerde doğrulanmıştır.
  if (!(age >= 18 && age < 100)) return null;

  const bmr = 10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161);
  const tdee = bmr * ACTIVITY_LEVELS[activityLevel].factor;

  let goal: Goal = p.goal && Object.hasOwn(GOALS, p.goal) ? p.goal : "maintain";
  const target = p.targetWeightKg && Number.isFinite(p.targetWeightKg) ? p.targetWeightKg : null;
  // Hedef kilo şimdiki kiloya eşitse ya da yön tutmuyorsa koruma planı uygulanır.
  if (target != null && ((goal === "lose" && target >= kg) || (goal === "gain" && target <= kg))) goal = "maintain";
  const paces = goal === "maintain" ? [] : PACES[goal];
  const pace = goal === "maintain" ? 0 : paces.includes(p.paceKg ?? -1) ? p.paceKg! : paces[1];
  const wanted = (goal === "lose" ? -1 : 1) * pace * KCAL_PER_KG / 7;
  const floor = MIN_KCAL[sex];
  let kcal = tdee + (goal === "maintain" ? 0 : wanted);
  let clamped = false;
  if (kcal < floor) {
    kcal = floor;
    clamped = true;
  }
  kcal = round(kcal, 10);
  const delta = Math.round(kcal - tdee);

  // Protein, fazla kiloda sağlıklı aralığın üst ucundaki kiloya göre hesaplanır.
  const { idealKg, healthyKg } = weightRange(cm);
  const proteinKg = Math.min(kg, healthyKg[1]);
  const protein = Math.round(proteinKg * (goal === "maintain" ? 1.4 : 1.8));
  const fat = Math.round(kcal * (goal === "lose" ? 0.27 : 0.3) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.round(kcal / 1000 * 14);
  const waterMl = sex === "male" ? 2000 : 1600;

  // Süre gerçek günlük açıktan hesaplanır: alt sınır açığı küçülttüyse hedef daha geç gelir.
  const toward = goal === "lose" ? -delta : goal === "gain" ? delta : 0;
  const weeks = target != null && toward > 0 ? Math.ceil(Math.abs(kg - target) * KCAL_PER_KG / (toward * 7)) : null;

  return {
    age, bmr: Math.round(bmr), tdee: Math.round(tdee), kcal, clamped, delta,
    protein, carbs, fat, fiber, waterMl,
    bmi: bmiOf(kg, cm), idealKg, healthyKg, weeks, goal,
  };
}
