// CSV dışa aktarma: UTF-8 BOM (Excel Türkçe karakterleri doğru açsın), noktalı virgül ayırıcı, ondalık virgül.
import { db, MEAL_LABELS } from "./db.ts";
import { sumNutrients } from "@/core/nutrition/calc.ts";
import { CONFIDENCE_LABELS } from "@/core/nutrition/types.ts";

const BOM = "﻿";
const num = (v: number | null | undefined, d = 1) => (v == null ? "" : (Math.round(v * 10 ** d) / 10 ** d).toString().replace(".", ","));
export const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) => BOM + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";

export async function exportCsv(kind: "entries" | "daily" | "activities" | "body"): Promise<[string, string]> {
  const date = new Date().toISOString().slice(0, 10);
  if (kind === "entries") {
    const rows = (await db().entries.orderBy("date").toArray()).filter((e) => !e.deletedAt);
    return [
      `platewise-kayitlar-${date}.csv`,
      toCsv([
        ["Tarih", "Öğün", "Besin", "Marka", "Miktar", "Birim", "Enerji (kcal)", "Protein (g)", "Karbonhidrat (g)", "Yağ (g)", "Lif (g)", "Şeker (g)", "Doymuş yağ (g)", "Tuz (g)", "Güven", "Kaynak"],
        ...rows.map((e) => [e.date, MEAL_LABELS[e.meal], e.snapshot.nameTr, e.snapshot.brand ?? "", num(e.amountBase), e.snapshot.basis, num(e.nutrients.kcal, 0), num(e.nutrients.protein), num(e.nutrients.carbs), num(e.nutrients.fat), num(e.nutrients.fiber), num(e.nutrients.sugar), num(e.nutrients.satFat), num(e.nutrients.salt, 2), CONFIDENCE_LABELS[e.snapshot.confidence], e.snapshot.source.dataset ?? e.snapshot.source.kind]),
      ]),
    ];
  }
  if (kind === "daily") {
    const rows = (await db().entries.orderBy("date").toArray()).filter((e) => !e.deletedAt);
    const water = (await db().water.toArray()).filter((w) => !w.deletedAt);
    const days = [...new Set([...rows.map((r) => r.date), ...water.map((w) => w.date)])].sort();
    return [
      `platewise-gunluk-${date}.csv`,
      toCsv([
        ["Tarih", "Kayıt sayısı", "Enerji (kcal)", "Protein (g)", "Karbonhidrat (g)", "Yağ (g)", "Lif (g)", "Su (ml)", "Eksik enerji değeri olan kayıt"],
        ...days.map((d) => {
          const list = rows.filter((r) => r.date === d);
          const t = sumNutrients(list.map((r) => r.nutrients));
          return [d, list.length, num(t.kcal.value, 0), num(t.protein.value), num(t.carbs.value), num(t.fat.value), num(t.fiber.value), water.filter((w) => w.date === d).reduce((s, w) => s + w.ml, 0), t.kcal.missing];
        }),
      ]),
    ];
  }
  if (kind === "activities") {
    const rows = (await db().activities.orderBy("date").toArray()).filter((a) => !a.deletedAt);
    return [
      `platewise-aktiviteler-${date}.csv`,
      toCsv([
        ["Tarih", "Tür", "Aktivite", "Süre (dk)", "Mesafe (km)", "Ort. nabız", "Cihaz kcal", "Set sayısı", "Hacim (kg)", "Not"],
        ...rows.map((a) => {
          const sets = (a.exercises ?? []).flatMap((x) => x.sets);
          const vol = sets.reduce((s, x) => s + x.reps * (x.weightKg ?? 0), 0);
          return [a.date, a.kind === "cardio" ? "Kardiyo" : a.kind === "strength" ? "Ağırlık" : "Diğer", a.name, num(a.durationMin, 0), num(a.distanceKm, 2), a.avgHr ?? "", num(a.deviceKcal, 0), sets.length || "", vol ? num(vol, 0) : "", a.note ?? ""];
        }),
      ]),
    ];
  }
  const rows = (await db().body.orderBy("date").toArray()).filter((b) => !b.deletedAt);
  return [`platewise-vucut-${date}.csv`, toCsv([["Tarih", "Kilo (kg)", "Bel (cm)"], ...rows.map((b) => [b.date, num(b.weightKg), num(b.waistCm)])])];
}
