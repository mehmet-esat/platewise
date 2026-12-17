import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2, RefreshCw } from "lucide-react";
import { db, MEAL_LABELS, type MealType } from "@/data/db.ts";
import { getFood, refreshEntryFromSource, snapshotToFood, softDelete, StaleWriteError, updateEntryQuantity } from "@/data/repo.ts";
import { fmtDayLong } from "@/core/date.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { NUTRIENT_KEYS, NUTRIENT_LABELS } from "@/core/nutrition/types.ts";
import { back, go } from "@/app/router.ts";
import { errorToast, toast } from "@/app/store.ts";
import { Button, Card, Notice, PageHeader, Spinner } from "@/ui/kit.tsx";
import { MacroSummary, MealPicker, NutrientTable, QuantityEditor, initialQty, toQuantity, useComputed, type QtyState } from "@/ui/food.tsx";
import { SourceCard } from "./Food.tsx";

export function EntryPage({ id }: { id?: string }) {
  const entry = useLiveQuery(() => (id ? db().entries.get(id) : undefined), [id]);
  const food = useMemo(() => (entry ? snapshotToFood(entry.foodId, entry.snapshot) : null), [entry]);
  const [qty, setQty] = useState<QtyState | null>(null);
  const [meal, setMeal] = useState<MealType>("breakfast");
  const [fresh, setFresh] = useState<Awaited<ReturnType<typeof getFood>>>(null);
  useEffect(() => {
    if (entry && food && !qty) {
      setQty(initialQty(food, entry.quantity));
      setMeal(entry.meal);
    }
  }, [entry, food, qty]);
  useEffect(() => {
    if (entry?.sourceChanged) getFood(entry.foodId).then(setFresh).catch(() => setFresh(null));
  }, [entry?.sourceChanged, entry?.foodId]);
  const quantity = food && qty ? toQuantity(food, qty) : null;
  const { nutrients, base, error } = useComputed(food, quantity);

  if (entry === undefined && id) return <Spinner />;
  if (!entry || !food || entry.deletedAt)
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Kayıt" backTo="/" />
        <Notice tone="warn" title="Kayıt bulunamadı">
          Silinmiş olabilir. Silinen kayıtlar 30 gün boyunca Yedekleme → Silinenler bölümünden geri alınabilir.
        </Notice>
      </div>
    );

  const save = async () => {
    if (!quantity) return;
    try {
      await updateEntryQuantity(entry, quantity, meal);
      toast({ text: "Kayıt güncellendi." });
      back("/");
    } catch (e) {
      if (e instanceof StaleWriteError) setQty(null);
      errorToast(e);
    }
  };

  const del = async () => {
    try {
      const undo = await softDelete("entries", entry.id);
      toast({ text: `${entry.snapshot.nameTr} silindi.`, undo });
      back("/");
    } catch (e) {
      errorToast(e);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={entry.snapshot.nameTr} sub={`${fmtDayLong(entry.date)} · ${MEAL_LABELS[entry.meal]}`} backTo="/" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {entry.sourceChanged && (
            <Notice tone="warn" title="Kaynakta yeni değer var">
              Bu kayıt eklendiği andaki değerlerle saklanıyor. Veri paketi güncellendi ve kaynaktaki değerler değişti.
              {fresh && (
                <span className="mt-1 block">
                  Eklendiğinde 100 {food.basis}: {fmtKcal(entry.snapshot.per100.kcal)} kcal · şimdi: {fmtKcal(fresh.per100.kcal)} kcal.
                </span>
              )}
              <span className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!fresh}
                  onClick={async () => {
                    try {
                      await refreshEntryFromSource(entry);
                      setQty(null);
                      toast({ text: "Kayıt kaynaktaki yeni değerlerle güncellendi." });
                    } catch (e) {
                      errorToast(e);
                    }
                  }}
                >
                  <RefreshCw className="size-4" /> Yeni değeri uygula
                </Button>
                <Button size="sm" variant="ghost" onClick={() => db().entries.update(entry.id, { sourceChanged: false })}>
                  Eski değerle kalsın
                </Button>
              </span>
            </Notice>
          )}
          <Card className="flex flex-col gap-4 p-4 sm:p-5">
            {entry.foodId.startsWith("quick:") ? (
              <p className="text-[13.5px] text-ink-2">Hızlı giriş: {fmtKcal(entry.nutrients.kcal)} kcal (tahmini). Değiştirmek için silip yeniden ekleyin.</p>
            ) : (
              qty && <QuantityEditor food={food} value={qty} onChange={setQty} />
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <MacroSummary n={nutrients} base={base} basis={food.basis} />
            <MealPicker value={meal} onChange={setMeal} />
            <div className="flex gap-2">
              <Button variant="danger" onClick={del}>
                <Trash2 className="size-4" /> Sil
              </Button>
              <Button variant="primary" className="flex-1" disabled={!quantity || !!error} onClick={save}>
                Kaydet
              </Button>
            </div>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-2 text-[15px] font-bold">Besin değerleri</h2>
            <NutrientTable per100={food.per100} amount={nutrients} basis={food.basis} />
          </Card>
          <SourceCard food={food} />
          {!entry.foodId.startsWith("quick:") && (
            <Button variant="outline" className="self-start" onClick={() => go(`/besin/${encodeURIComponent(entry.foodId)}?gun=${entry.date}&ogun=${entry.meal}`)}>
              Aynı besini yeniden ekle
            </Button>
          )}
        </div>
      </div>
      <span className="sr-only">{NUTRIENT_KEYS.map((k) => `${NUTRIENT_LABELS[k]} ${fmtG(entry.nutrients[k])}`).join(", ")}</span>
    </div>
  );
}
