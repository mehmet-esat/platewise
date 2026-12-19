import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, ScanBarcode, Zap, Copy, History, Star, Repeat, PenLine, ChefHat, X } from "lucide-react";
import { db, MEAL_LABELS, type Entry, type MealType } from "@/data/db.ts";
import { addEntry, copyDay, favoriteIds } from "@/data/repo.ts";
import { searchFoods, buildIndex, type SearchHit } from "@/data/search.ts";
import { photoKey } from "@/data/photos.ts";
import { FoodPhoto } from "@/ui/FoodArt.tsx";
import { addDays } from "@/core/date.ts";
import { fmtKcal } from "@/core/text.ts";
import { emptyNutrients, type Food } from "@/core/nutrition/types.ts";
import { back, go, href, useRoute } from "@/app/router.ts";
import { errorToast, today, toast } from "@/app/store.ts";
import { Button, Card, cx, Empty, IconButton, NumberField, PageHeader, Sheet, SourceBadge, Spinner, StateBadge, TextField, Notice } from "@/ui/kit.tsx";
import { defaultMeal, MealPicker } from "@/ui/food.tsx";

export function addContext(q: URLSearchParams) {
  const day = q.get("gun") ?? today();
  const meal = (q.get("ogun") as MealType) ?? defaultMeal();
  const slot = Number(q.get("slot") ?? 1) || 1;
  const target = q.get("hedef"); // "tarif" ise tarif malzemesi seçiliyor
  return { day, meal, slot, target, qs: q.toString() };
}

interface RecentItem {
  foodId: string;
  name: string;
  brand?: string;
  kcal100: number | null;
  basis: string;
  dataset: string;
  state: Entry["snapshot"]["state"];
}

function datasetOf(id: string) {
  if (id.startsWith("user:")) return "user";
  if (id.startsWith("recipe:")) return "recipe";
  return id.split(":")[0];
}

async function recentItems(limit = 25): Promise<{ recent: RecentItem[]; frequent: RecentItem[]; favorites: RecentItem[] }> {
  const rows = await db().entries.orderBy("updatedAt").reverse().limit(600).toArray();
  const latest = new Map<string, Entry>();
  const count = new Map<string, number>();
  const since = addDays(today(), -90);
  for (const r of rows) {
    if (r.deletedAt || r.foodId.startsWith("quick:")) continue;
    if (!latest.has(r.foodId)) latest.set(r.foodId, r);
    if (r.date >= since) count.set(r.foodId, (count.get(r.foodId) ?? 0) + 1);
  }
  const toItem = (e: Entry): RecentItem => ({ foodId: e.foodId, name: e.snapshot.nameTr, brand: e.snapshot.brand, kcal100: e.snapshot.per100.kcal, basis: e.snapshot.basis, dataset: datasetOf(e.foodId), state: e.snapshot.state });
  const recent = [...latest.values()].slice(0, limit).map(toItem);
  const frequent = [...count].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => toItem(latest.get(id)!));
  const favIds = await favoriteIds();
  const favorites = favIds.map((id) => latest.get(id)).filter(Boolean).map((e) => toItem(e!));
  return { recent, frequent, favorites };
}

export function AddPage() {
  const route = useRoute();
  const ctx = addContext(route.query);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [meal, setMeal] = useState<MealType>(ctx.meal);
  const [quick, setQuick] = useState(route.query.get("hizli") === "1");
  const lists = useLiveQuery(() => recentItems(), []);
  const userFoods = useLiveQuery(async () => (await db().userFoods.toArray()).filter((u) => !u.deletedAt).sort((a, b) => (b.lastUsedAt ?? b.updatedAt).localeCompare(a.lastUsedAt ?? a.updatedAt)).slice(0, 8), []);
  const yesterdayCount = useLiveQuery(async () => (await db().entries.where("date").equals(addDays(ctx.day, -1)).toArray()).filter((e) => !e.deletedAt && e.meal === meal).length, [ctx.day, meal]);
  const inputRef = useRef<HTMLInputElement>(null);
  const isRecipe = ctx.target === "tarif";

  useEffect(() => {
    buildIndex().catch((e) => setIndexError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    setLoading(true);
    let active = true;
    const t = setTimeout(() => {
      searchFoods(q)
        .then((h) => { if (active) setHits(h); })
        .catch((e) => { if (active) setIndexError(e instanceof Error ? e.message : String(e)); })
        .finally(() => { if (active) setLoading(false); });
    }, 140);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query]);

  const foodHref = (id: string) => {
    const p = new URLSearchParams(ctx.qs);
    p.set("ogun", meal);
    return href(`/besin/${encodeURIComponent(id)}?${p}`);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={isRecipe ? "Malzeme ekle" : "Besin ekle"} sub={isRecipe ? "Tarif için çiğ ağırlıkla" : `${ctx.day === today() ? "Bugün" : ctx.day} · ${MEAL_LABELS[meal]}`} backTo="/" />
      {!isRecipe && (
        <div className="mb-3">
          <MealPicker value={meal} onChange={setMeal} />
        </div>
      )}
      <div className="sticky top-0 z-10 -mx-4 bg-bg/95 px-4 pb-3 pt-1 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex h-13 items-center gap-2 rounded-full bg-surface px-4 shadow-[var(--shadow)] focus-within:ring-2 focus-within:ring-accent">
          <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
          <label htmlFor="food-search" className="sr-only">
            Besin ara
          </label>
          <input ref={inputRef} id="food-search" type="text" inputMode="search" role="searchbox" autoFocus autoComplete="off" enterKeyHint="search" placeholder="Besin, marka ya da barkod ara" className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && (
            <IconButton label="Aramayı temizle" className="-mr-2 size-9" onClick={() => (setQuery(""), inputRef.current?.focus())}>
              <X className="size-4" />
            </IconButton>
          )}
        </div>
      </div>

      {indexError && (
        <Notice tone="error" title="Besin veritabanı yüklenemedi">
          {indexError} Kendi besinleriniz ve son kullanılanlar yine de aşağıda.
        </Notice>
      )}

      {hits == null && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <QuickAction icon={ScanBarcode} label="Barkod tara" onClick={() => go(`/barkod?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(ctx.qs)), ogun: meal })}`)} />
            {!isRecipe && <QuickAction icon={Zap} label="Hızlı kcal" onClick={() => setQuick(true)} />}
            <QuickAction icon={PenLine} label="Etiketten gir" onClick={() => go(`/etiket/yeni?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(ctx.qs)), ogun: meal })}`)} />
            {!isRecipe && (
              <QuickAction
                icon={Copy}
                label="Dünkü öğünü kopyala"
                disabled={!yesterdayCount}
                onClick={async () => {
                  try {
                    const n = await copyDay(addDays(ctx.day, -1), ctx.day, meal);
                    toast({ text: `Önceki günün ${MEAL_LABELS[meal].toLowerCase()} kayıtları kopyalandı (${n}).` });
                    go("/", { replace: true });
                  } catch (e) {
                    errorToast(e);
                  }
                }}
              />
            )}
            {isRecipe || <QuickAction icon={ChefHat} label="Tariflerim" onClick={() => go("/tarifler")} />}
          </div>
          {lists && lists.favorites.length > 0 && <FoodList title="Favoriler" icon={Star} items={lists.favorites} hrefOf={foodHref} />}
          {lists && lists.frequent.length > 0 && <FoodList title="Sık kullanılanlar" icon={Repeat} items={lists.frequent} hrefOf={foodHref} />}
          {userFoods && userFoods.length > 0 && (
            <FoodList title="Besinlerim" icon={PenLine} items={userFoods.map((u) => ({ foodId: u.id, name: u.food.nameTr, brand: u.food.brand, kcal100: u.food.per100.kcal, basis: u.food.basis, dataset: "user", state: u.food.state }))} hrefOf={foodHref} />
          )}
          {lists && lists.recent.length > 0 && <FoodList title="Son kullanılanlar" icon={History} items={lists.recent} hrefOf={foodHref} />}
          {lists && lists.recent.length === 0 && (!userFoods || userFoods.length === 0) && (
            <Empty icon={<Search className="size-6" />} title="Aramaya başlayın">
              Türkçe yazın: "tavuk göğsü", "yoğurt", "elma". Yerel veritabanında USDA referans besinleri ve Türkiye'de satılan paketli ürünler var; internet gerekmez.
            </Empty>
          )}
        </>
      )}

      {hits != null && (
        <section aria-label="Arama sonuçları" aria-busy={loading}>
          {loading && hits.length === 0 && <Spinner label="Aranıyor" />}
          {!loading && hits.length === 0 && (
            <Empty icon={<Search className="size-6" />} title="Sonuç yok" action={<Button onClick={() => go(`/etiket/yeni?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(ctx.qs)), ogun: meal, ad: query })}`)}>Etiketten kendim gireyim</Button>}>
              Farklı bir kelime deneyin ya da paketin üzerindeki etiketi girin.
            </Empty>
          )}
          <ul className="flex flex-col gap-1.5">
            {hits.map((h) => (
              <li key={h.id}>
                <a href={foodHref(h.id)} className="card flex items-center gap-3 py-3 pl-3 pr-4 transition active:scale-[0.99]">
                  <FoodPhoto className="thumb" name={h.name} photo={photoKey({ dataset: h.dataset, ref: h.id.slice(h.id.indexOf(":") + 1), nameEn: h.alt, wikiTitle: h.wk, photoUrl: h.ph, fromPack: true })} />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[14.5px] font-semibold leading-5 text-ink">{h.name}</div>
                    {(h.brand || (h.alt && h.dataset.startsWith("usda"))) && <div className="truncate text-[12px] text-ink-3">{h.brand || h.alt}</div>}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <StateBadge state={h.state} />
                      <SourceBadge dataset={h.dataset} />
                    </div>
                  </div>
                  <div className="num shrink-0 text-right">
                    <div className="text-[15px] font-semibold">{h.kcal == null ? "—" : fmtKcal(h.kcal)}</div>
                    <div className="text-[11px] text-ink-3">kcal/100 {h.basis}</div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
          {hits.length > 0 && <p className="px-2 py-4 text-center text-[12px] text-ink-3">Aradığınız yoksa barkod okutun ya da etiketi kendiniz girin.</p>}
        </section>
      )}
      <QuickKcalSheet open={quick} onClose={() => setQuick(false)} day={ctx.day} meal={meal} slot={ctx.slot} />
    </div>
  );
}

function QuickAction({ icon: Icon, label, onClick, disabled }: { icon: typeof Zap; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="card flex h-[76px] flex-col items-start justify-between p-3 text-left text-[13px] font-semibold text-ink transition active:scale-[0.98] disabled:opacity-45">
      <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-accent-ink">
        <Icon className="size-4" aria-hidden />
      </span>
      {label}
    </button>
  );
}

function FoodList({ title, icon: Icon, items, hrefOf }: { title: string; icon: typeof Zap; items: RecentItem[]; hrefOf: (id: string) => string }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[14px] font-bold text-ink">
        <Icon className="size-4 text-ink-3" aria-hidden /> {title}
      </h2>
      <Card as="div" className="overflow-hidden">
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.foodId}>
              <a href={hrefOf(i.foodId)} className={cx("flex items-center gap-3 px-4 py-3 hover:bg-surface-2")}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-medium">{i.name}</div>
                  <div className="truncate text-[12px] text-ink-3">{i.brand ?? (i.dataset === "user" ? "Besinlerim" : i.dataset === "recipe" ? "Tarif" : "")}</div>
                </div>
                <div className="num text-right text-[13.5px] font-semibold">
                  {i.kcal100 == null ? "—" : fmtKcal(i.kcal100)}
                  <div className="text-[11px] font-normal text-ink-3">kcal/100 {i.basis}</div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function QuickKcalSheet({ open, onClose, day, meal, slot }: { open: boolean; onClose: () => void; day: string; meal: MealType; slot: number }) {
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState<number | null>(null);
  const [p, setP] = useState<number | null>(null);
  const [c, setC] = useState<number | null>(null);
  const [f, setF] = useState<number | null>(null);
  const food = useMemo<Food | null>(() => {
    if (kcal == null) return null;
    const per100 = { ...emptyNutrients(), kcal, protein: p, carbs: c, fat: f };
    return {
      id: `quick:${crypto.randomUUID()}`,
      nameTr: name.trim() || "Hızlı giriş",
      state: "prepared",
      basis: "g",
      per100,
      carbsConvention: "available",
      servings: [{ label: "hızlı giriş", amount: 100 }],
      source: { kind: "custom", ref: "quick", retrievedAt: new Date().toISOString(), license: "Kendi tahmininiz" },
      confidence: "user_estimate",
      checks: { atwaterDeviationPct: null, issues: [] },
    };
  }, [name, kcal, p, c, f]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hızlı kcal"
      footer={
        <Button
          variant="primary"
          className="w-full"
          disabled={!food}
          onClick={async () => {
            try {
              await addEntry({ date: day, meal, slot, food: food!, quantity: { mode: "serving", servingIndex: 0, count: 1 } });
              toast({ text: `${food!.nameTr} eklendi (${fmtKcal(kcal)} kcal).` });
              setName("");
              setKcal(null);
              setP(null);
              setC(null);
              setF(null);
              onClose();
              back("/");
            } catch (e) {
              errorToast(e);
            }
          }}
        >
          {MEAL_LABELS[meal]} öğününe ekle
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-ink-3">Tahmini değer olarak kaydedilir. Restoran yemeği gibi tartamadığınız şeyler için.</p>
        <TextField label="Ne yediniz? (isteğe bağlı)" value={name} onChange={setName} placeholder="Örn. iş yerinde öğle yemeği" maxLength={80} />
        <NumberField label="Enerji" unit="kcal" size="lg" value={kcal} onChange={setKcal} min={0} max={10000} autoFocus required />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Protein" unit="g" value={p} onChange={setP} max={1000} />
          <NumberField label="Karb." unit="g" value={c} onChange={setC} max={1000} />
          <NumberField label="Yağ" unit="g" value={f} onChange={setF} max={1000} />
        </div>
      </div>
    </Sheet>
  );
}
