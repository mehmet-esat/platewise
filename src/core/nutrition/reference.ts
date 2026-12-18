// Health Canada, DRI Energy 2023. Her sütun ayrı bir regresyon katsayısıdır.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
export const ACTIVITY = {
  inactive: "Hareketsiz",
  low: "Az hareketli",
  active: "Hareketli",
  very: "Çok hareketli",
} as const;
export type ActivityLevel = keyof typeof ACTIVITY;
type Sex = "male" | "female";
type Equation = [constant: number, years: number, cm: number, kg: number];

const equations: Record<"youth" | "adult", Record<Sex, Record<ActivityLevel, Equation>>> = {
  youth: {
    male: {
      inactive: [-447.51, 3.68, 13.01, 13.15],
      low: [19.12, 3.68, 8.62, 20.28],
      active: [-388.19, 3.68, 12.66, 20.46],
      very: [-671.75, 3.68, 15.38, 23.25],
    },
    female: {
      inactive: [55.59, -22.25, 8.43, 17.07],
      low: [-297.54, -22.25, 12.77, 14.73],
      active: [-189.55, -22.25, 11.74, 18.34],
      very: [-709.59, -22.25, 18.22, 14.25],
    },
  },
  adult: {
    male: {
      inactive: [753.07, -10.83, 6.50, 14.10],
      low: [581.47, -10.83, 8.30, 14.94],
      active: [1004.82, -10.83, 6.52, 15.91],
      very: [-517.88, -10.83, 15.61, 19.11],
    },
    female: {
      inactive: [584.90, -7.01, 5.72, 11.71],
      low: [575.77, -7.01, 6.60, 12.14],
      active: [710.25, -7.01, 6.54, 12.34],
      very: [511.83, -7.01, 9.07, 12.56],
    },
  },
};

interface Profile {
  birthYear: number | null;
  birthMonth: number | null;
  heightCm: number | null;
  sex: Sex | null;
  activityLevel: ActivityLevel | null;
}

export function dailyReference(profile: Profile, kg: number | null, day: Date) {
  const { birthYear, birthMonth, heightCm, sex, activityLevel } = profile;
  if (!birthYear || !birthMonth || !Number.isInteger(birthYear) || !Number.isInteger(birthMonth)
      || birthMonth < 1 || birthMonth > 12 || !Number.isFinite(day.getTime())) return null;
  const age = day.getFullYear() - birthYear + (day.getMonth() + 1 - birthMonth) / 12;
  if (age < 5 || age >= 120 || !heightCm || !Number.isFinite(heightCm) || heightCm < 50 || heightCm > 250
      || !kg || !Number.isFinite(kg) || kg < 2 || kg > 400 || (sex !== "male" && sex !== "female")
      || typeof activityLevel !== "string" || !Object.hasOwn(ACTIVITY, activityLevel)) return null;

  const youth = age < 19;
  const [base, y, h, w] = equations[youth ? "youth" : "adult"][sex][activityLevel];
  const growth = age < 9 ? 15 : age < 14 ? (sex === "male" ? 25 : 30) : youth ? 20 : 0;
  const energy = base + y * age + h * heightCm + w * kg + growth;
  if (energy <= 0) return null;

  // DRI Tablo 1 (AI) ve Tablo 2 (AMDR). Aralık uçları ayrı ayrı toplanmaz.
  const male = sex === "male";
  const fiber = age < 9 ? 25 : age < 14 ? (male ? 31 : 26) : youth ? (male ? 38 : 26)
    : age < 51 ? (male ? 38 : 25) : (male ? 30 : 21);
  const totalWaterL = age < 9 ? 1.7 : age < 14 ? (male ? 2.4 : 2.1) : youth ? (male ? 3.3 : 2.3) : (male ? 3.7 : 2.7);
  const grams = (lo: number, hi: number, factor: number) =>
    [Math.round(energy * lo / 100 / factor), Math.round(energy * hi / 100 / factor)] as const;
  return {
    kcal: Math.round(energy), age, growth, fiber, totalWaterL,
    protein: grams(10, youth ? 30 : 35, 4),
    carbs: grams(45, 65, 4),
    fat: grams(youth ? 25 : 20, 35, 9),
  };
}
