// Hazır Türkçe egzersiz listesi. MET değerleri: Compendium of Physical Activities (2024, yetişkin), yaklaşık.
// MET tahmini yalnızca Ayarlar'da açılırsa gösterilir ve hiçbir zaman yediklerden düşülmez.
import type { ActivityKind } from "@/data/db.ts";

export interface ExerciseDef {
  id: string;
  name: string;
  kind: ActivityKind;
  met?: number;
  /** Mesafe girilebilir mi */
  distance?: boolean;
}

export const EXERCISES: ExerciseDef[] = [
  { id: "walk", name: "Yürüyüş (normal tempo)", kind: "cardio", met: 3.5, distance: true },
  { id: "walk-brisk", name: "Tempolu yürüyüş", kind: "cardio", met: 4.3, distance: true },
  { id: "hike", name: "Doğa yürüyüşü", kind: "cardio", met: 6.0, distance: true },
  { id: "run-8", name: "Koşu (yaklaşık 8 km/sa)", kind: "cardio", met: 8.3, distance: true },
  { id: "run-10", name: "Koşu (yaklaşık 10 km/sa)", kind: "cardio", met: 9.8, distance: true },
  { id: "run-12", name: "Koşu (yaklaşık 12 km/sa)", kind: "cardio", met: 11.0, distance: true },
  { id: "bike", name: "Bisiklet (orta tempo)", kind: "cardio", met: 6.8, distance: true },
  { id: "bike-stationary", name: "Sabit bisiklet (orta)", kind: "cardio", met: 6.8 },
  { id: "elliptical", name: "Eliptik bisiklet", kind: "cardio", met: 5.0 },
  { id: "rower", name: "Kürek makinesi (orta)", kind: "cardio", met: 7.0, distance: true },
  { id: "stairs", name: "Merdiven makinesi", kind: "cardio", met: 8.8 },
  { id: "swim", name: "Yüzme (serbest, orta)", kind: "cardio", met: 5.8, distance: true },
  { id: "jump-rope", name: "İp atlama", kind: "cardio", met: 11.8 },
  { id: "hiit", name: "HIIT / devre antrenmanı", kind: "cardio", met: 8.0 },
  { id: "football", name: "Futbol", kind: "other", met: 7.0 },
  { id: "basketball", name: "Basketbol", kind: "other", met: 6.5 },
  { id: "volleyball", name: "Voleybol", kind: "other", met: 4.0 },
  { id: "tennis", name: "Tenis", kind: "other", met: 7.3 },
  { id: "dance", name: "Dans", kind: "other", met: 5.0 },
  { id: "yoga", name: "Yoga", kind: "other", met: 2.5 },
  { id: "pilates", name: "Pilates", kind: "other", met: 3.0 },
  { id: "stretch", name: "Esneme", kind: "other", met: 2.3 },
  { id: "strength-session", name: "Ağırlık antrenmanı", kind: "strength", met: 3.5 },
  { id: "bodyweight-session", name: "Vücut ağırlığıyla antrenman", kind: "strength", met: 3.8 },
];

/** Ağırlık antrenmanında set girilen hareketler */
export const LIFTS: { id: string; name: string }[] = [
  { id: "squat", name: "Squat (çömelme)" },
  { id: "bench", name: "Bench press" },
  { id: "deadlift", name: "Deadlift" },
  { id: "ohp", name: "Omuz press" },
  { id: "row", name: "Barbell row (eğilerek çekiş)" },
  { id: "pullup", name: "Barfiks" },
  { id: "pushup", name: "Şınav" },
  { id: "dips", name: "Dips" },
  { id: "latpull", name: "Lat pulldown" },
  { id: "cablerow", name: "Kablo row" },
  { id: "legpress", name: "Leg press" },
  { id: "lunge", name: "Lunge (hamle)" },
  { id: "rdl", name: "Romanian deadlift" },
  { id: "hipthrust", name: "Hip thrust" },
  { id: "legcurl", name: "Leg curl" },
  { id: "legext", name: "Leg extension" },
  { id: "calf", name: "Baldır kaldırma" },
  { id: "curl", name: "Biceps curl" },
  { id: "triceps", name: "Triceps pushdown" },
  { id: "lateral", name: "Yana açış (lateral raise)" },
  { id: "facepull", name: "Face pull" },
  { id: "plank", name: "Plank" },
  { id: "crunch", name: "Mekik" },
];

/** MET × kilo × saat. Eksik veri varsa tahmin yapılmaz (null). */
export function metKcal(met: number | undefined | null, weightKg: number | null | undefined, minutes: number | null | undefined): number | null {
  if (!met || !weightKg || !minutes || minutes <= 0 || weightKg <= 0) return null;
  return met * weightKg * (minutes / 60);
}

/** Antrenman hacmi: Σ tekrar × ağırlık (ağırlığı girilmeyen setler hacme katılmaz) */
export function volumeKg(sets: { reps: number; weightKg: number | null }[]): number {
  return sets.reduce((s, x) => s + (x.weightKg ? x.reps * x.weightKg : 0), 0);
}
