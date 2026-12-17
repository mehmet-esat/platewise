import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChefHat, Plus, Trash2, Copy } from "lucide-react";
import { db, type Recipe } from "@/data/db.ts";
import { recipeToFood, saveRecipe, softDelete, StaleWriteError } from "@/data/repo.ts";
import { refreshUserDocs } from "@/data/search.ts";
import { clearDraft, loadDraft, saveDraft, type RecipeDraft } from "@/data/draft.ts";
import { sumNutrients, totalsToNutrients, recipePer100, perServing } from "@/core/nutrition/calc.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { back, go, href } from "@/app/router.ts";
import { errorToast, today, toast } from "@/app/store.ts";
import { Button, Card, Empty, IconButton, Notice, NumberField, PageHeader, TextField } from "@/ui/kit.tsx";
import { amountText } from "./Today.tsx";

export function RecipesPage() {
  const recipes = useLiveQuery(async () => (await db().recipes.toArray()).filter((r) => !r.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), []);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Tariflerim"
        big
        actions={
          <Button variant="primary" size="sm" onClick={() => (clearDraft(), go("/tarif/yeni"))}>
            <Plus className="size-4" /> Yeni tarif
          </Button>
        }
      />
      {recipes && recipes.length === 0 && (
        <Card>
          <Empty icon={<ChefHat className="size-6" />} title="Henüz tarif yok" action={<Button onClick={() => (clearDraft(), go("/tarif/yeni"))}>İlk tarifi oluştur</Button>}>
            Malzemeleri çiğ ağırlıklarıyla girin, pişince tencereyi tartın: porsiyonunuzun değeri doğru hesaplanır.
          </Empty>
        </Card>
      )}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {recipes?.map((r) => {
          const f = recipeToFood(r);
          const ps = perServing(f.recipe!.totals, r.servings);
          return (
            <li key={r.id}>
              <a href={href(`/besin/${encodeURIComponent(f.id)}?gun=${today()}`)} className="card flex flex-col gap-1 p-4">
                <div className="text-[15px] font-semibold">{r.name}</div>
                <div className="num text-[12.5px] text-ink-3">
                  {r.ingredients.length} malzeme · {r.servings} porsiyon · porsiyonu {fmtKcal(ps.kcal)} kcal
                </div>
                {r.cookedWeight == null && <div className="text-[12px] text-warn">Pişmiş ağırlık yok: yalnızca porsiyonla eklenir</div>}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const fromRecipe = (r: Recipe): RecipeDraft => ({ recipeId: r.id, baseRev: r.rev, name: r.name, ingredients: r.ingredients, cookedWeight: r.cookedWeight, servings: r.servings, note: r.note ?? "" });

export function RecipeEditPage({ id }: { id?: string }) {
  const isNew = !id || id === "yeni";
  const existing = useLiveQuery(() => (isNew ? undefined : db().recipes.get(id!)), [id]);
  const [d, setD] = useState<RecipeDraft | null>(null);

  useEffect(() => {
    if (d) return;
    const stored = loadDraft();
    if (stored && (stored.recipeId ?? "yeni") === (isNew ? "yeni" : id)) return setD(stored);
    if (isNew) return setD({ recipeId: null, baseRev: null, name: "", ingredients: [], cookedWeight: null, servings: 1, note: "" });
    if (existing) setD(fromRecipe(existing));
  }, [d, existing, id, isNew]);

  useEffect(() => {
    if (d) saveDraft(d);
  }, [d]);

  const calc = useMemo(() => {
    if (!d) return null;
    const totals = totalsToNutrients(sumNutrients(d.ingredients.map((i) => i.nutrients)));
    const raw = d.ingredients.reduce((s, i) => s + (i.amountBase ?? 0), 0);
    const missing = sumNutrients(d.ingredients.map((i) => i.nutrients)).kcal.missing;
    return { totals, raw, missing, per100: d.cookedWeight ? recipePer100(totals, d.cookedWeight) : null, ps: perServing(totals, d.servings || 1) };
  }, [d]);

  if (!d || !calc) return null;
  const valid = d.name.trim() && d.ingredients.length > 0 && d.servings > 0;

  const save = async () => {
    try {
      const data = { name: d.name.trim(), ingredients: d.ingredients, cookedWeight: d.cookedWeight, servings: d.servings, note: d.note.trim() || undefined };
      const prev = d.recipeId && existing && existing.id === d.recipeId ? existing : undefined;
      if (prev && d.baseRev !== prev.rev) throw new StaleWriteError();
      const r = await saveRecipe(data, prev);
      clearDraft();
      await refreshUserDocs();
      toast({ text: "Tarif kaydedildi." });
      go(`/tarifler`, { replace: true });
      return r;
    } catch (e) {
      errorToast(e);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={isNew ? "Yeni tarif" : "Tarifi düzenle"} backTo="/tarifler" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <TextField label="Tarif adı" value={d.name} onChange={(v) => setD({ ...d, name: v })} placeholder="Örn. Mercimek çorbası" maxLength={80} required />
          </Card>
          <Card className="flex flex-col gap-2 p-4 sm:p-5">
            <div className="flex items-center">
              <h2 className="flex-1 text-[16px] font-bold">Malzemeler (çiğ ağırlık)</h2>
              <Button size="sm" variant="soft" onClick={() => (saveDraft(d), go("/ekle?hedef=tarif"))}>
                <Plus className="size-4" /> Malzeme ekle
              </Button>
            </div>
            {d.ingredients.length === 0 && <p className="py-4 text-center text-[13px] text-ink-3">Malzemeleri arayarak ya da barkodla ekleyin.</p>}
            <ul className="divide-y divide-line">
              {d.ingredients.map((ing, i) => (
                <li key={i} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium">{ing.snapshot.nameTr}</div>
                    <div className="num text-[12px] text-ink-3">{amountText({ quantity: ing.quantity, amountBase: ing.amountBase, snapshot: ing.snapshot, foodId: ing.foodId } as never)}</div>
                  </div>
                  <span className="num text-[13.5px] font-semibold">{fmtKcal(ing.nutrients.kcal)} kcal</span>
                  <IconButton label={`${ing.snapshot.nameTr} malzemesini kaldır`} onClick={() => setD({ ...d, ingredients: d.ingredients.filter((_, j) => j !== i) })}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Porsiyon sayısı" value={d.servings} onChange={(v) => v && setD({ ...d, servings: v })} min={0.5} max={100} />
              <NumberField label="Pişmiş toplam ağırlık" unit="g" value={d.cookedWeight} onChange={(v) => setD({ ...d, cookedWeight: v })} min={1} max={50000} />
            </div>
            <p className="text-[12.5px] leading-5 text-ink-3">Pişince tencerenin içindekini tartın (kabın darasını düşün). Girilirse gramla da ekleyebilirsiniz; girilmezse yalnızca porsiyonla eklenir. Su kaybı tahmin edilmez.</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-[var(--radius-inner)] bg-surface-2 p-3.5 text-[13.5px]">
              <dt className="text-ink-3">Çiğ malzeme toplamı</dt>
              <dd className="num text-right">{fmtG(calc.raw)} g</dd>
              <dt className="text-ink-3">Tarifin tamamı</dt>
              <dd className="num text-right font-semibold">{fmtKcal(calc.totals.kcal)} kcal</dd>
              <dt className="text-ink-3">Bir porsiyon</dt>
              <dd className="num text-right font-semibold">
                {fmtKcal(calc.ps.kcal)} kcal · P {fmtG(calc.ps.protein)} · K {fmtG(calc.ps.carbs)} · Y {fmtG(calc.ps.fat)}
              </dd>
              {calc.per100 && (
                <>
                  <dt className="text-ink-3">Pişmiş 100 g</dt>
                  <dd className="num text-right">{fmtKcal(calc.per100.kcal)} kcal</dd>
                </>
              )}
            </dl>
            {calc.missing > 0 && <Notice tone="warn">{calc.missing} malzemede enerji değeri yok; toplam eksik.</Notice>}
          </Card>
          <Card className="p-4 sm:p-5">
            <TextField label="Not (isteğe bağlı)" value={d.note} onChange={(v) => setD({ ...d, note: v })} maxLength={300} />
          </Card>
          <div className="flex flex-wrap gap-2">
            {existing && (
              <>
                <Button
                  variant="danger"
                  onClick={async () => {
                    const undo = await softDelete("recipes", existing.id);
                    clearDraft();
                    await refreshUserDocs();
                    toast({ text: "Tarif silindi.", undo: async () => (await undo(), await refreshUserDocs()) });
                    back("/tarifler");
                  }}
                >
                  <Trash2 className="size-4" /> Sil
                </Button>
                <Button variant="outline" onClick={() => setD({ ...d, recipeId: null, baseRev: null, name: `${d.name} (kopya)` })}>
                  <Copy className="size-4" /> Kopyala
                </Button>
              </>
            )}
            <Button variant="primary" size="lg" className="flex-1" disabled={!valid} onClick={save}>
              Tarifi kaydet
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
