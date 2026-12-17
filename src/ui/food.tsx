// Besin ayrıntısı ve kayıt düzenleme ekranlarının ortak parçaları.
import { useMemo } from "react";
import { computeEntry, quantityToBase, type Quantity } from "@/core/nutrition/calc.ts";
import { NUTRIENT_KEYS, NUTRIENT_LABELS, type Food, type Nutrients } from "@/core/nutrition/types.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { MEAL_LABELS, type MealType } from "@/data/db.ts";
import { NumberField, Segmented, cx } from "./kit.tsx";

export type QtyMode = "base" | "serving" | "package";

export interface QtyState {
  mode: QtyMode;
  amount: number | null;
  servingIndex: number;
  count: number | null;
}

export function initialQty(food: Food, prev?: Quantity): QtyState {
  if (prev) {
    if (prev.mode === "base") return { mode: "base", amount: prev.amount, servingIndex: 0, count: 1 };
    if (prev.mode === "serving") return { mode: "serving", amount: null, servingIndex: prev.servingIndex, count: prev.count };
    return { mode: "package", amount: null, servingIndex: 0, count: prev.count };
  }
  if (food.recipe && food.recipe.cookedWeight == null) return { mode: "serving", amount: null, servingIndex: 0, count: 1 };
  // Paketli üründe porsiyon, referans besinde (USDA) gram ile başlanır
  if (food.servings.length && food.source.kind !== "usda") return { mode: "serving", amount: 100, servingIndex: 0, count: 1 };
  return { mode: "base", amount: 100, servingIndex: 0, count: 1 };
}

export function toQuantity(food: Food, s: QtyState): Quantity | null {
  if (s.mode === "base") return s.amount != null && s.amount > 0 ? { mode: "base", amount: s.amount, unit: food.basis } : null;
  if (s.mode === "serving") return s.count != null && s.count > 0 ? { mode: "serving", servingIndex: s.servingIndex, count: s.count } : null;
  return s.count != null && s.count > 0 ? { mode: "package", count: s.count } : null;
}

export function useComputed(food: Food | null, q: Quantity | null): { nutrients: Nutrients | null; base: number | null; error: string | null } {
  return useMemo(() => {
    if (!food || !q) return { nutrients: null, base: null, error: null };
    try {
      const nutrients = computeEntry(food, q);
      const base = food.recipe && food.recipe.cookedWeight == null ? null : quantityToBase(food, q);
      return { nutrients, base, error: null };
    } catch (e) {
      return { nutrients: null, base: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [food, q]);
}

export function QuantityEditor({ food, value, onChange }: { food: Food; value: QtyState; onChange: (s: QtyState) => void }) {
  const servingOnly = !!food.recipe && food.recipe.cookedWeight == null;
  const opts: { value: QtyMode; label: string }[] = [];
  if (!servingOnly) opts.push({ value: "base", label: food.basis === "ml" ? "Mililitre" : "Gram" });
  if (food.servings.length) opts.push({ value: "serving", label: "Porsiyon" });
  if (food.packageSize && !servingOnly) opts.push({ value: "package", label: "Paket" });
  return (
    <div className="flex flex-col gap-3">
      {opts.length > 1 && <Segmented label="Miktar türü" value={value.mode} onChange={(m) => onChange({ ...value, mode: m })} options={opts} />}
      {value.mode === "base" && (
        <>
          <NumberField label="Miktar" size="lg" unit={food.basis} value={value.amount} onChange={(a) => onChange({ ...value, amount: a })} min={0} max={10000} autoFocus />
          <div className="flex flex-wrap gap-1.5">
            {[50, 100, 150, 200, 250].map((v) => (
              <button key={v} type="button" onClick={() => onChange({ ...value, amount: v })} className={cx("h-8 rounded-full px-3 text-[12.5px] font-semibold", value.amount === v ? "bg-primary text-primary-ink" : "bg-surface-2 text-ink-2")}>
                {v} {food.basis}
              </button>
            ))}
          </div>
        </>
      )}
      {value.mode === "serving" && (
        <>
          {food.servings.length > 1 && (
            <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Porsiyon">
              {food.servings.map((s, i) => (
                <button key={i} type="button" role="radio" aria-checked={value.servingIndex === i} onClick={() => onChange({ ...value, servingIndex: i })} className={cx("flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-inner)] border px-3.5 py-2 text-left text-[14px]", value.servingIndex === i ? "border-accent bg-accent-soft" : "border-line")}>
                  <span className="font-medium">{s.label}</span>
                  {!servingOnly && <span className="num shrink-0 text-ink-3">{fmtG(s.amount)} {food.basis}</span>}
                </button>
              ))}
            </div>
          )}
          {food.servings.length === 1 && (
            <p className="text-[13.5px] text-ink-2">
              {food.servings[0].label}
              {!servingOnly && <span className="num text-ink-3"> · {fmtG(food.servings[0].amount)} {food.basis}</span>}
            </p>
          )}
          <NumberField label="Adet" size="lg" value={value.count} onChange={(c) => onChange({ ...value, count: c })} min={0} max={100} hint="Yarım porsiyon için 0,5 yazabilirsiniz." />
        </>
      )}
      {value.mode === "package" && food.packageSize && (
        <NumberField label={`Paket (1 paket = ${fmtG(food.packageSize.amount)} ${food.packageSize.unit})`} size="lg" value={value.count} onChange={(c) => onChange({ ...value, count: c })} min={0} max={50} />
      )}
    </div>
  );
}

export function MacroSummary({ n, base, basis }: { n: Nutrients | null; base: number | null; basis: string }) {
  const items = [
    { k: "protein", label: "Protein", color: "var(--protein)" },
    { k: "carbs", label: "Karb.", color: "var(--carbs)" },
    { k: "fat", label: "Yağ", color: "var(--fat)" },
    { k: "fiber", label: "Lif", color: "var(--fiber)" },
  ] as const;
  return (
    <div className="rounded-[var(--radius-inner)] bg-surface-2 p-4">
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-1">
          <span className="num text-[40px] font-light leading-none tracking-tight" data-testid="calc-kcal">
            {n ? fmtKcal(n.kcal) : "—"}
          </span>
          <span className="text-[13px] font-semibold text-ink-3">kcal</span>
        </div>
        {base != null && (
          <span className="num text-[13px] text-ink-3">
            {fmtG(base)} {basis}
          </span>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2">
        {items.map((it) => (
          <div key={it.k}>
            <dt className="flex items-center gap-1 text-[11.5px] font-semibold text-ink-3">
              <span className="size-2 rounded-full" style={{ background: it.color }} aria-hidden />
              {it.label}
            </dt>
            <dd className="num text-[16px] font-semibold">
              {n ? fmtG(n[it.k]) : "—"}
              {n && n[it.k] != null && <span className="text-[11.5px] font-medium text-ink-3"> g</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function NutrientTable({ per100, amount, basis }: { per100: Nutrients; amount: Nutrients | null; basis: string }) {
  return (
    <table className="w-full text-[13.5px]">
      <caption className="sr-only">Besin değerleri</caption>
      <thead>
        <tr className="text-left text-[12px] text-ink-3">
          <th className="py-1.5 font-semibold">Besin öğesi</th>
          <th className="py-1.5 text-right font-semibold">100 {basis}</th>
          {amount && <th className="py-1.5 text-right font-semibold">Bu miktar</th>}
        </tr>
      </thead>
      <tbody>
        {NUTRIENT_KEYS.map((k) => (
          <tr key={k} className="border-t border-line">
            <td className={cx("py-2", (k === "sugar" || k === "satFat") && "pl-3 text-ink-2")}>{k === "sugar" ? "şeker" : k === "satFat" ? "doymuş yağ" : NUTRIENT_LABELS[k]}</td>
            <td className="num py-2 text-right">{per100[k] == null ? <span className="text-ink-3">değer yok</span> : k === "kcal" ? `${fmtKcal(per100[k])} kcal` : `${fmtG(per100[k])} g`}</td>
            {amount && <td className="num py-2 text-right font-semibold">{amount[k] == null ? <span className="font-normal text-ink-3">—</span> : k === "kcal" ? `${fmtKcal(amount[k])} kcal` : `${fmtG(amount[k])} g`}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function defaultMeal(d = new Date()): MealType {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 15.5) return "lunch";
  if (h >= 18 && h < 22.5) return "dinner";
  return "snack";
}

export function MealPicker({ value, onChange }: { value: MealType; onChange: (m: MealType) => void }) {
  return <Segmented label="Öğün" size="sm" value={value} onChange={onChange} options={(Object.keys(MEAL_LABELS) as MealType[]).map((m) => ({ value: m, label: MEAL_LABELS[m] }))} />;
}
