import { fmtG } from "@/core/text.ts";
import type { Totals, TotalValue } from "@/core/nutrition/calc.ts";
import { MEAL_LABELS, type Entry, type MealType } from "@/data/db.ts";

export const known = (v: TotalValue) => v.count > 0 && v.missing === v.count ? null : v.value;
export const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export function groupMeals(entries: Entry[]) {
  return MEAL_ORDER.flatMap((meal) => {
    const records = entries.filter((e) => e.meal === meal);
    const slots = meal === "snack" ? [...new Set(records.map((e) => e.slot))].sort((a, b) => a - b) : [];
    return (slots.length ? slots : [1]).map((slot, index) => ({
      meal, slot,
      title: slots.length > 1 ? `${MEAL_LABELS[meal]} ${index + 1}` : MEAL_LABELS[meal],
      list: slots.length ? records.filter((e) => e.slot === slot) : records,
    }));
  });
}

export type MealGroup = ReturnType<typeof groupMeals>[number];
export const mealPath = (day: string, g: MealGroup) => `/ogun/${g.meal}?gun=${day}&slot=${g.slot}`;
export const addPath = (day: string, g: MealGroup) => `/ekle?gun=${day}&ogun=${g.meal}&slot=${g.slot}`;

const macros = [
  { key: "protein", label: "Protein", factor: 4 },
  { key: "carbs", label: "Karbonhidrat", factor: 4 },
  { key: "fat", label: "Yağ", factor: 9 },
] as const;
type References = Record<typeof macros[number]["key"], number | readonly [number, number] | null>;

export function MacroPanel({ totals, refs }: { totals: Totals; refs?: References | null }) {
  // Çubuklar üç makronun kendi arasındaki enerji dağılımını gösterir.
  // Eksik veride oran çıkarmak diğer makroları olduğundan fazla gösterir.
  const complete = macros.every(({ key }) => !totals[key].missing);
  const energy = macros.reduce((sum, { key, factor }) => sum + totals[key].value * factor, 0);
  return (
    <ul className="macro-panel frost" aria-label="Makrolar">
      {macros.map(({ key, label, factor }) => {
        const total = totals[key];
        const ref = refs?.[key];
        const share = complete && energy > 0 ? total.value * factor / energy * 100 : 0;
        return (
          <li key={key}>
            <span>{label}</span>
            <strong>{fmtG(known(total))} g</strong>
            {!!ref && <small>{typeof ref === "number" ? fmtG(ref) : ref.join("–")} g</small>}
            <div className="macro-meter" title={complete && energy ? `Makro enerjisinin %${Math.round(share)}’i` : undefined}>
              <div style={{ width: `${share}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Öğün detayında üç uzun sütun: dolgu yüksekliği makronun enerji payıdır. */
export function MacroColumns({ totals }: { totals: Totals }) {
  const complete = macros.every(({ key }) => !totals[key].missing);
  const energy = macros.reduce((sum, { key, factor }) => sum + totals[key].value * factor, 0);
  return (
    <ul className="macro-columns" aria-label="Makrolar">
      {macros.map(({ key, label, factor }) => {
        const share = complete && energy > 0 ? (totals[key].value * factor) / energy * 100 : null;
        return (
          <li key={key}>
            <span className="fill" style={{ height: `${share == null ? 0 : Math.max(6, share)}%` }} aria-hidden />
            <span className="name">{label}</span>
            <span>
              <strong className="num">{fmtG(known(totals[key]))} g</strong>
              <small className="num">{share == null ? "pay: eksik veri" : `enerjinin %${Math.round(share)}’i`}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
