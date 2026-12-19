import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, Star, PenLine, BadgeCheck, ExternalLink, RefreshCw, Image as ImageIcon } from "lucide-react";
import { db, MEAL_LABELS, type MealType } from "@/data/db.ts";
import { addEntry, favoriteIds, getFood, ingredientFrom, snapshotToFood, toggleFavorite } from "@/data/repo.ts";
import { addIngredientToDraft, loadDraft } from "@/data/draft.ts";
import { fetchOffProduct } from "@/data/off-live.ts";
import { ISSUE_TEXT, type IssueCode } from "@/core/nutrition/validate.ts";
import { NUTRIENT_KEYS, NUTRIENT_LABELS, STATE_LABELS, type Food, type Nutrients } from "@/core/nutrition/types.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { fmtDayYear } from "@/core/date.ts";
import { back, go, useRoute } from "@/app/router.ts";
import { FoodPhoto, photoCredit } from "@/ui/FoodArt.tsx";
import { photoKey } from "@/data/photos.ts";
import { errorToast, toast } from "@/app/store.ts";
import { Button, Card, ConfidenceCard, Notice, PageHeader, SourceBadge, Spinner, Sheet, cx } from "@/ui/kit.tsx";
import { MacroSummary, MealPicker, NutrientTable, QuantityEditor, initialQty, toQuantity, useComputed, type QtyState } from "@/ui/food.tsx";
import { addContext } from "./Add.tsx";

export function useFood(id: string | undefined) {
  const [state, setState] = useState<{ food: Food | null; loading: boolean; error: string | null }>({ food: null, loading: true, error: null });
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setState({ food: null, loading: true, error: null });
    (async () => {
      const f = await getFood(id);
      if (f) return f;
      // Kaynakta artık yoksa son kaydın kopyasından gösterilir
      const last = await db().entries.where("foodId").equals(id).last();
      return last ? snapshotToFood(id, last.snapshot) : null;
    })()
      .then((food) => alive && setState({ food, loading: false, error: null }))
      .catch((e) => alive && setState({ food: null, loading: false, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [id]);
  return state;
}

export function FoodPage({ id: rawId }: { id?: string }) {
  const id = rawId ? decodeURIComponent(rawId) : undefined;
  const route = useRoute();
  const ctx = addContext(route.query);
  const { food, loading, error } = useFood(id);
  const [meal, setMeal] = useState<MealType>(ctx.meal);
  const [qty, setQty] = useState<QtyState | null>(null);
  const favs = useLiveQuery(favoriteIds, []);
  const isRecipeTarget = ctx.target === "tarif";
  useEffect(() => {
    if (food) setQty(initialQty(food));
  }, [food]);
  const quantity = food && qty ? toQuantity(food, qty) : null;
  const { nutrients, base, error: qErr } = useComputed(food, quantity);

  if (loading) return <Spinner />;
  if (error || !food)
    return (
      <div className="mx-auto max-w-2xl px-4">
        <PageHeader title="Besin" backTo="/ekle" />
        <Notice tone="error" title="Besin bulunamadı">
          {error ?? "Bu besin artık veritabanında yok."}
        </Notice>
      </div>
    );

  const fav = favs?.includes(food.id) ?? false;
  const dataset = food.source.dataset ?? (food.id.startsWith("user:") ? "user" : food.id.startsWith("recipe:") ? "recipe" : "custom");
  const photo = photoKey({ dataset, ref: food.source.ref, barcode: food.barcode, nameEn: food.nameEn, wikiTitle: food.wikiTitle, photoUrl: food.photoUrl, photoChecked: food.photoChecked, fromPack: true });
  const isUser = food.id.startsWith("user:");
  const isOff = food.source.kind === "off";

  const add = async () => {
    if (!quantity) return;
    try {
      if (isRecipeTarget) {
        if (food.recipe) throw new Error("Bir tarif başka bir tarifin malzemesi olamaz; malzemelerini ayrı ayrı ekleyin.");
        const d = addIngredientToDraft(ingredientFrom(food, quantity));
        toast({ text: `${food.nameTr} tarife eklendi.` });
        go(`/tarif/${d.recipeId ?? "yeni"}`, { replace: true });
        return;
      }
      await addEntry({ date: ctx.day, meal, slot: meal === ctx.meal ? ctx.slot : 1, food, quantity });
      toast({ text: `${food.nameTr} · ${fmtKcal(nutrients?.kcal)} kcal ${MEAL_LABELS[meal].toLowerCase()} öğününe eklendi.` });
      go("/", { replace: true });
    } catch (e) {
      errorToast(e);
    }
  };

  return (
    <article className="meal-detail food-detail">
      <div className="meal-cover">
        <FoodPhoto large name={food.nameTr} photo={photo} />
        <header className="cover-bar">
          <button aria-label="Geri" title="Geri" onClick={() => back("/ekle")}><ChevronLeft size={24} aria-hidden /></button>
          <span className="text-[17px] font-semibold tracking-tight">Besin değerleri</span>
          <button aria-label={fav ? "Favorilerden çıkar" : "Favorilere ekle"} title={fav ? "Favorilerden çıkar" : "Favorilere ekle"} onClick={() => toggleFavorite(food.id).then((on) => toast({ text: on ? "Favorilere eklendi." : "Favorilerden çıkarıldı." }))}>
            <Star size={20} className={cx(fav && "fill-current text-[#ffd76a]")} aria-hidden />
          </button>
        </header>
        <div className="meal-caption">
          <span className="tag">{STATE_LABELS[food.state]}</span>
          <h1 className="text-[clamp(24px,7vw,32px)] font-semibold leading-[1.12] tracking-[-0.035em] [overflow-wrap:anywhere]">{food.nameTr}</h1>
          <p className="amount num">{fmtKcal(food.per100.kcal)}<small>kcal / 100 {food.basis}</small></p>
          {photoCredit(photo) && <p className="credit">{photoCredit(photo)}</p>}
        </div>
      </div>
      <div className="meal-body">
      {(food.brand ?? (food.nameEn && food.nameEn !== food.nameTr ? food.nameEn : null)) && (
        <p className="mb-2 text-[13.5px] text-ink-3">{food.brand ?? food.nameEn}</p>
      )}
      <div className="mb-4 flex flex-wrap gap-1.5">
        <SourceBadge dataset={dataset} />
        {food.energyCalculated && <span className="inline-flex h-6 items-center rounded-full bg-warn-soft px-2.5 text-[11.5px] font-semibold text-warn">enerji hesaplanmış</span>}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4 p-4 sm:p-5">
            {qty && <QuantityEditor food={food} value={qty} onChange={setQty} />}
            {qErr && <Notice tone="error">{qErr}</Notice>}
            <MacroSummary n={nutrients} base={base} basis={food.basis} />
            {!isRecipeTarget && <MealPicker value={meal} onChange={setMeal} />}
            <Button variant="primary" size="lg" className="w-full" disabled={!quantity || !!qErr} onClick={add}>
              {isRecipeTarget ? "Tarife ekle" : `${MEAL_LABELS[meal]} öğününe ekle`}
            </Button>
          </Card>
          <SourceCard food={food} />
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-2 text-[15px] font-bold">Besin değerleri</h2>
            <NutrientTable per100={food.per100} amount={nutrients} basis={food.basis} />
            {food.carbsTotalRaw != null && food.carbsTotalRaw !== food.per100.carbs && (
              <p className="mt-2 text-[12px] leading-4 text-ink-3">
                Karbonhidrat Türkiye/AB etiketindeki gibi lif hariç gösterilir. Kaynaktaki lif dahil değer: {fmtG(food.carbsTotalRaw)} g / 100 {food.basis}.
              </p>
            )}
          </Card>
          {food.ingredients && (
            <Card className="p-4 text-[13.5px] text-ink-2">
              <h2 className="mb-1 text-[15px] font-bold text-ink">Standart tarif</h2>
              <p className="mb-2 text-[12.5px] leading-5 text-ink-3">Bir tencere/tepsi için malzemeler. Pişmiş ağırlık yaklaşık {fmtG(food.cookedWeight ?? 0)} g; değerler USDA çiğ malzeme verilerinden hesaplandı. Kendi tarifin farklıysa değerler değişir.</p>
              <ul className="divide-y divide-line">
                {food.ingredients.map((i) => (
                  <li key={i.name} className="flex justify-between gap-3 py-1.5"><span>{i.name}</span><span className="num shrink-0 font-semibold text-ink">{fmtG(i.grams)} g</span></li>
                ))}
              </ul>
            </Card>
          )}
          {food.recipe && (
            <Card className="p-4 text-[13.5px] text-ink-2">
              <h2 className="mb-1 text-[15px] font-bold text-ink">Tarif</h2>
              <p>
                Çiğ malzeme toplamı {fmtG(food.recipe.rawWeight)} g, {food.recipe.servings} porsiyon.{" "}
                {food.recipe.cookedWeight ? `Pişmiş ağırlık ${fmtG(food.recipe.cookedWeight)} g.` : "Pişmiş ağırlık girilmediği için yalnızca porsiyonla eklenebilir."}
              </p>
              <Button size="sm" className="mt-2" onClick={() => go(`/tarif/${food.source.ref}`)}>
                Tarifi düzenle
              </Button>
            </Card>
          )}
          <div className="flex flex-wrap gap-2">
            {isUser ? (
              <Button variant="outline" onClick={() => go(`/etiket/${encodeURIComponent(food.id)}`)}>
                <PenLine className="size-4" /> Düzenle
              </Button>
            ) : (
              !food.recipe && (
                <Button variant="outline" onClick={() => go(`/etiket/yeni?${new URLSearchParams({ kaynak: food.id, ...Object.fromEntries(new URLSearchParams(ctx.qs)) })}`)}>
                  <BadgeCheck className="size-4" /> {isOff ? "Etiketle doğrula" : "Kendi besinim olarak kaydet"}
                </Button>
              )
            )}
          </div>
          {isOff && <OffLiveCheck food={food} />}
        </div>
      </div>
      </div>
    </article>
  );
}

export function SourceCard({ food }: { food: Food }) {
  const [img, setImg] = useState(false);
  const issues = (food.checks.issues ?? []).filter((i): i is IssueCode => i in ISSUE_TEXT && i !== "srlegacy" && i !== "fndds");
  const s = food.source;
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="text-[15px] font-bold">Kaynak ve güven</h2>
      <ConfidenceCard c={food.confidence} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        <dt className="text-ink-3">Kaynak</dt>
        <dd className="text-ink">
          {s.kind === "usda" ? "USDA FoodData Central" : s.kind === "off" ? "Open Food Facts" : s.kind === "recipe" ? "Kendi tarifiniz" : s.kind === "label_user" ? "Kendi girdiğiniz etiket" : s.kind === "turkomp_user" ? "TürKomp (elle girildi)" : "Kendi girdiğiniz"}
          {s.dataset?.startsWith("usda") && ` · ${s.dataset === "usda-foundation" ? "Foundation Foods" : s.dataset === "usda-srlegacy" ? "SR Legacy" : "FNDDS"}`}
        </dd>
        {s.note && (
          <>
            <dt className="text-ink-3">Not</dt>
            <dd>{s.note}</dd>
          </>
        )}
        <dt className="text-ink-3">Durum</dt>
        <dd>{STATE_LABELS[food.state]}</dd>
        <dt className="text-ink-3">Değer bazı</dt>
        <dd>100 {food.basis} başına</dd>
        {s.lastModified && (
          <>
            <dt className="text-ink-3">{s.kind === "off" ? "Son güncelleme" : "Yayın tarihi"}</dt>
            <dd>{fmtDayYear(s.lastModified.slice(0, 10))}</dd>
          </>
        )}
        {s.datasetVersion && (
          <>
            <dt className="text-ink-3">Paket sürümü</dt>
            <dd>{s.datasetVersion}</dd>
          </>
        )}
        {s.energyBasis && (
          <>
            <dt className="text-ink-3">Enerji</dt>
            <dd>{s.energyBasis}</dd>
          </>
        )}
        {food.barcode && (
          <>
            <dt className="text-ink-3">Barkod</dt>
            <dd className="num">{food.barcode}</dd>
          </>
        )}
        <dt className="text-ink-3">Lisans</dt>
        <dd>{s.license}</dd>
      </dl>
      {issues.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {issues.map((i) => (
            <li key={i}>
              <Notice tone="warn">{ISSUE_TEXT[i]}</Notice>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {s.url && (
          <a href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3.5 text-[13px] font-semibold text-ink-2">
            <ExternalLink className="size-4" aria-hidden /> Kaynakta aç
          </a>
        )}
        {food.labelImageUrl && (
          <Button size="sm" variant="ghost" onClick={() => setImg(true)}>
            <ImageIcon className="size-4" /> Etiket fotoğrafı
          </Button>
        )}
      </div>
      {food.labelImageUrl && (
        <Sheet open={img} onClose={() => setImg(false)} title="Etiket fotoğrafı (Open Food Facts)">
          <img src={food.labelImageUrl} alt={`${food.nameTr} besin değerleri etiketi`} className="mx-auto max-h-[60dvh] rounded-xl" loading="lazy" referrerPolicy="no-referrer" />
          <p className="mt-2 text-[12px] text-ink-3">Fotoğraf Open Food Facts katkıcılarına aittir (CC BY-SA). İnternet bağlantısı gerekir.</p>
        </Sheet>
      )}
    </Card>
  );
}

function OffLiveCheck({ food }: { food: Food }) {
  const [state, setState] = useState<{ loading: boolean; rows: { key: string; a: number | null; b: number | null }[] | null; msg: string | null }>({ loading: false, rows: null, msg: null });
  const code = food.barcode ?? food.source.ref;
  const run = async () => {
    setState({ loading: true, rows: null, msg: null });
    try {
      const r = await fetchOffProduct(code);
      if (r.status !== "found") {
        setState({ loading: false, rows: null, msg: r.status === "not_found" ? "Ürün Open Food Facts'te artık bulunamıyor." : `Güncel kayıt doğrulamadan geçmedi: ${r.reasons.join(" ")}` });
        return;
      }
      const live = r.food.per100;
      const rows = NUTRIENT_KEYS.map((k) => ({ key: k, a: food.per100[k], b: live[k] })).filter((x) => !same(x.a, x.b));
      setState({ loading: false, rows, msg: rows.length ? null : "Yerel veri Open Food Facts'teki güncel kayıtla aynı." });
    } catch (e) {
      setState({ loading: false, rows: null, msg: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <Card className="p-4 text-[13px]">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-bold">Güncel mi?</h2>
        <Button size="sm" onClick={run} disabled={state.loading}>
          <RefreshCw className={cx("size-4", state.loading && "animate-spin")} /> Open Food Facts'te kontrol et
        </Button>
      </div>
      <p className="mt-1 text-ink-3">Tek ürün sorgusu yapılır; hesap gerekmez. Dakikada en çok 15 sorgu.</p>
      {state.msg && <p className="mt-2 text-ink-2">{state.msg}</p>}
      {state.rows && state.rows.length > 0 && (
        <table className="mt-2 w-full">
          <caption className="mb-1 text-left text-ink-2">Farklı olan değerler (100 {food.basis} başına)</caption>
          <thead>
            <tr className="text-left text-[12px] text-ink-3">
              <th className="py-1">Öğe</th>
              <th className="py-1 text-right">Yerel paket</th>
              <th className="py-1 text-right">Güncel OFF</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="py-1.5">{NUTRIENT_LABELS[r.key as keyof Nutrients]}</td>
                <td className="num py-1.5 text-right">{r.a == null ? "—" : fmtG(r.a)}</td>
                <td className="num py-1.5 text-right font-semibold">{r.b == null ? "—" : fmtG(r.b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {state.rows && state.rows.length > 0 && (
        <Button size="sm" variant="soft" className="mt-2" onClick={() => go(`/besin/${encodeURIComponent(`off-live:${code}`)}`, { replace: true })}>
          Güncel kaydı kullan
        </Button>
      )}
    </Card>
  );
}

const same = (a: number | null, b: number | null) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.05);
export { loadDraft };
