import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, Droplet, Minus, Plus, Dumbbell, Copy, Sunrise, Sun, Moon, Cookie, AlertCircle, ShieldCheck, CalendarDays, TrendingUp, Wheat, UserRound, Ellipsis } from "lucide-react";
import { db, type Entry, type MealType } from "@/data/db.ts";
import { addWater, copyDay, dayTotals, removeLastWater } from "@/data/repo.ts";
import { addDays, diffDays, fmtDayYear, fmtDayLong, fmtWeekday, parseDay, relDay, weekStart } from "@/core/date.ts";
import { fmtG, fmtInt, fmtKcal } from "@/core/text.ts";
import { addPath, groupMeals, known, MacroPanel, mealPath, type MealGroup } from "@/ui/MealSummary.tsx";
import { go, href, useRoute } from "@/app/router.ts";
import { errorToast, today, toast, useSettings, useUi } from "@/app/store.ts";
import { Button, Card, cx, IconButton, NumberField, Sheet } from "@/ui/kit.tsx";
import { useDailyReference } from "@/app/useDailyReference.ts";

const MACROS = [
  { key: "protein", label: "Protein" }, { key: "carbs", label: "Karb." },
  { key: "fat", label: "Yağ" }, { key: "fiber", label: "Lif" },
] as const;

const TABS = [
  { key: "meals", label: "Öğünler" }, { key: "activity", label: "Aktivite" }, { key: "water", label: "Su" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const MEAL_ICON: Record<MealType, typeof Sun> = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie };

export function useDayEntries(day: string) {
  return useLiveQuery(async () => (await db().entries.where("date").equals(day).toArray()).filter((e) => !e.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [day]);
}

export function amountText(e: Entry): string {
  const q = e.quantity;
  if (e.foodId.startsWith("quick:")) return "Hızlı giriş · tahmini";
  if (q.mode === "serving") {
    const s = e.snapshot.servings[q.servingIndex];
    const label = s?.label ?? "porsiyon";
    const base = e.amountBase != null ? ` · ${fmtG(e.amountBase)} ${e.snapshot.basis}` : "";
    return `${q.count === 1 ? "" : `${fmtG(q.count)} × `}${label}${base}`;
  }
  if (q.mode === "package") return `${fmtG(q.count)} paket · ${fmtG(e.amountBase)} ${e.snapshot.basis}`;
  return `${fmtG(q.amount)} ${q.unit}`;
}

export function TodayPage() {
  const day = useUi((s) => s.day);
  const setDay = useUi((s) => s.setDay);
  const route = useRoute();
  const settings = useSettings();
  const entries = useDayEntries(day);
  const water = useLiveQuery(async () => (await db().water.where("date").equals(day).toArray()).filter((w) => !w.deletedAt).reduce((s, w) => s + w.ml, 0), [day]);
  const acts = useLiveQuery(async () => (await db().activities.where("date").equals(day).toArray()).filter((a) => !a.deletedAt), [day]);
  const yesterdayCount = useLiveQuery(async () => (await db().entries.where("date").equals(addDays(day, -1)).toArray()).filter((e) => !e.deletedAt).length, [day]);
  const [waterSheet, setWaterSheetRaw] = useState(route.query.get("su") === "1");
  const setWaterSheet = (v: boolean) => {
    setWaterSheetRaw(v);
    if (!v && route.query.get("su")) go("/", { replace: true });
  };

  const totals = useMemo(() => dayTotals(entries ?? []), [entries]);
  const { estimate } = useDailyReference(settings);
  const [slide, setSlide] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [tab, setTab] = useState<TabKey>(route.query.get("su") === "1" ? "water" : "meals");
  const trust = useMemo(() => {
    const list = entries ?? [];
    const total = list.reduce((s, e) => s + (e.nutrients.kcal ?? 0), 0);
    if (total <= 0) return null;
    const solid = list.filter((e) => e.snapshot.confidence === "verified_label" || e.snapshot.confidence === "reference_db").reduce((s, e) => s + (e.nutrients.kcal ?? 0), 0);
    return Math.round((solid / total) * 100);
  }, [entries]);
  const missing = MACROS.filter((m) => totals[m.key].missing > 0);
  const actMin = (acts ?? []).reduce((s, a) => s + (a.durationMin ?? 0), 0);
  const isToday = day === today();
  const auto = !!settings.activityLevel;
  const reference = isToday ? (auto ? estimate?.kcal : settings.refKcal) : null;
  const refs = auto ? estimate : {
    protein: settings.refProtein, carbs: settings.refCarbs, fat: settings.refFat, fiber: settings.refFiber,
  };
  const slides = [
    { title: "Alınan enerji", amount: known(totals.kcal), unit: "kcal", ref: reference },
    { title: "İçilen su", amount: water ?? 0, unit: "ml", ref: settings.refWaterMl },
    { title: "Aktivite süresi", amount: actMin, unit: "dk", ref: null },
  ];
  const shown = slides[slide];

  const activeDays = useLiveQuery(async () => {
    const rows = await db().entries.where("date").between(addDays(day, -27), day, true, true).toArray();
    return new Set(rows.filter((e) => !e.deletedAt).map((e) => e.date)).size;
  }, [day]);
  // Kayıtlar okunurken üst alan hemen çizilir; yalnızca öğün listesi beklenir.
  const loading = !entries;
  const groups = groupMeals(entries ?? []);
  const logged = groups.filter((g) => g.list.length);
  const last = groups.at(-1)!;
  return (
    <div className="journal">
      <section className="hero" aria-label="Gün özeti">
        <div className="ripples" aria-hidden><span /><span /><span /><span /><span /></div>
        <header className="hero-bar">
          <a className="hero-icon round" aria-label="Günlük hedefler ve ayarlar" href={href("/ayarlar")}><UserRound size={20} aria-hidden /></a>
          <h1>{isToday ? "Bugün" : relDay(day, today())}</h1>
          <button className="hero-icon" aria-label="Takvimi aç" onClick={() => go("/gecmis")}><CalendarDays size={20} aria-hidden /></button>
        </header>
        <DayStrip day={day} onPick={setDay} />
        <div className="figure-row">
          <button type="button" className="figure-nav" aria-label="Önceki özeti göster" onClick={() => { setDir("back"); setSlide((slide + slides.length - 1) % slides.length); }}>
            <ChevronLeft size={22} aria-hidden />
          </button>
          <div className="figure" key={slide} data-dir={dir}>
            <div className="figure-value">
              <strong className="num" data-testid={slide === 0 ? "day-kcal" : undefined}><Tween value={shown.amount} /></strong>
              <span className="figure-unit">{shown.unit}</span>
            </div>
            <span className="figure-label">{shown.title}</span>
            {!!shown.ref && (
              <span className="figure-meter" title={`Referansın %${Math.round(((shown.amount ?? 0) / shown.ref) * 100)}’i`}>
                <span style={{ width: `${Math.min(1, (shown.amount ?? 0) / shown.ref) * 100}%` }} />
              </span>
            )}
          </div>
          <button type="button" className="figure-nav" aria-label="Sonraki özeti göster" onClick={() => { setDir("next"); setSlide((slide + 1) % slides.length); }}>
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
        <a href={href(slide === 2 ? "/aktivite" : "/ayarlar")} className="goal-link" data-over={(slide === 0 && !!reference && (known(totals.kcal) ?? 0) > reference) || undefined}>
          {slide === 2 ? "Aktivite kayıtları" : slide === 1
            ? settings.refWaterMl ? `İçme suyu · ${fmtInt(settings.refWaterMl)} ml` : "İçme suyu ayarları"
            : reference ? goalText(reference, known(totals.kcal) ?? 0, auto) : isToday ? "Günlük hedefleri ayarla" : "Günlük hedefler"}
          <ChevronRight size={15} aria-hidden />
        </a>
        <MacroPanel totals={totals} refs={isToday ? refs : undefined} />
        <div className="dots" aria-hidden>{slides.map((s, i) => <span key={s.title} data-on={i === slide || undefined} />)}</div>
      </section>
      <section className="day-log" aria-label="Günlük">
        <div className="log-head">
          <div>
            <h2>{isToday ? "Günlük kayıt" : fmtDayLong(day)}</h2>
            <p className="num text-[13px] text-ink-3">{fmtDayYear(day)} · {logged.length} öğün · Lif {fmtG(known(totals.fiber))} g{isToday && refs?.fiber ? ` / ${fmtG(refs.fiber)} g` : ""}</p>
          </div>
          {!isToday && <Button variant="soft" size="sm" onClick={() => setDay(today())}>Bugüne dön</Button>}
        </div>
        <div className="tabs" role="tablist" aria-label="Günlük bölümleri">
          <span className="tab-thumb" aria-hidden style={{ transform: `translateX(${TABS.findIndex((x) => x.key === tab) * 100}%)` }} />
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`panel-${t.key}`} tabIndex={tab === t.key ? 0 : -1}
              onClick={() => setTab(t.key)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                const i = TABS.findIndex((x) => x.key === tab);
                const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length].key;
                setTab(next);
                document.getElementById(`tab-${next}`)?.focus();
              }}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="tab-panel" key={tab} role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "meals" && !loading && (
            <>
              {totals.kcal.missing > 0 && <p className="text-xs text-warn">{totals.kcal.missing} kayıtta enerji bilgisi eksik.</p>}
              {missing.length > 0 && <p className="flex gap-1.5 text-xs text-ink-2"><AlertCircle size={15} className="shrink-0" />Eksik değerler · {missing.map((m) => `${m.label} (${totals[m.key].missing})`).join(", ")}</p>}
              {groups.map((g, i) => <MealCard key={g.meal + g.slot} group={g} day={day} index={i} />)}
              {last.meal === "snack" && last.list.length > 0 && (
                <a href={href(addPath(day, { ...last, slot: last.slot + 1 }))} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-dashed border-line text-[13.5px] font-semibold text-ink-2 hover:bg-surface">
                  <Plus className="size-4" aria-hidden /> Yeni ara öğün
                </a>
              )}
              {entries!.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button variant="primary" onClick={() => go(`/ekle?gun=${day}`)}><Wheat size={16} /> Besin ekle</Button>
                  {!!yesterdayCount && (
                    <Button variant="soft" onClick={async () => {
                      try {
                        const n = await copyDay(addDays(day, -1), day);
                        toast({ text: `Önceki günden ${n} kayıt kopyalandı.` });
                      } catch (e) { errorToast(e); }
                    }}><Copy size={16} /> Önceki günü kopyala</Button>
                  )}
                </div>
              )}
              {trust != null && <TrustCard pct={trust} />}
            </>
          )}
          {tab === "activity" && <ActivityCard minutes={actMin} count={(acts ?? []).length} day={day} />}
          {tab === "water" && <WaterCard ml={water ?? 0} glass={settings.glassMl} refMl={settings.refWaterMl} day={day} onCustom={() => setWaterSheet(true)} />}
        </div>
        <a href={href("/ilerleme")} className="progress-link">
          <span className="meal-icon"><TrendingUp size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">İlerleme</span>
            <span className="block text-[12.5px] text-ink-3">{activeDays == null ? "Kayıtlar yükleniyor…" : `Son 4 haftada ${activeDays} gün kayıt`}</span>
          </span>
          <ChevronRight size={18} className="text-ink-3" aria-hidden />
        </a>
      </section>
      <WaterSheet open={waterSheet} onClose={() => setWaterSheet(false)} day={day} />
    </div>
  );
}

function TrustCard({ pct }: { pct: number }) {
  return (
    <Card className="flex items-start gap-3 p-4">
      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
        <ShieldCheck className="size-5" aria-hidden />
      </div>
      <div className="text-[13px] leading-5">
        <div className="font-semibold text-ink">Veri güveni</div>
        <p className="text-ink-2">
          Bu günün kalorilerinin <strong className="num text-ink">%{pct}</strong>'i etiket ya da referans veritabanı değerlerinden geliyor; kalanı topluluk verisi ya da tahmin.
        </p>
      </div>
    </Card>
  );
}

function DayStrip({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const start = weekStart(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const t = today();
  const hasData = useLiveQuery(async () => {
    const rows = await db().entries.where("date").between(days[0], days[6], true, true).toArray();
    return new Set(rows.filter((r) => !r.deletedAt).map((r) => r.date));
  }, [start]);
  return (
    <div className="week flex items-center gap-0.5">
      <button type="button" className="figure-nav -ml-3 shrink-0" aria-label="Önceki hafta" title="Önceki hafta" onClick={() => onPick(addDays(day, -7))}>
        <ChevronLeft className="size-[18px]" aria-hidden />
      </button>
      <div className="week-days grid flex-1 grid-cols-7 gap-1" key={start} role="group" aria-label="Hafta">
        <span className="day-thumb" aria-hidden style={{ transform: `translateX(calc(${diffDays(day, start)} * (100% + 4px)))` }} />
        {days.map((d) => {
          const sel = d === day;
          const future = diffDays(d, t) > 0;
          return (
            <button key={d} type="button" onClick={() => onPick(d)} aria-pressed={sel}
              className={cx("relative flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px] transition-colors", sel && "selected", future && !sel && "future")}>
              <span className="sr-only">{fmtDayLong(d)}</span>
              <span aria-hidden className="weekday capitalize">{fmtWeekday(d).replace(".", "")}</span>
              <span aria-hidden className="num">{parseDay(d).getDate()}</span>
              <span className={cx("size-1 rounded-full", hasData?.has(d) ? "bg-white" : d === t ? "bg-white/45" : "bg-transparent")} aria-hidden />
            </button>
          );
        })}
      </div>
      <button type="button" className="figure-nav -mr-3 shrink-0" aria-label="Sonraki hafta" title="Sonraki hafta" onClick={() => onPick(addDays(day, 7))}>
        <ChevronRight className="size-[18px]" aria-hidden />
      </button>
    </div>
  );
}

function MealCard({ group: g, day, index }: { group: MealGroup; day: string; index: number }) {
  const { meal, title } = g;
  const Icon = MEAL_ICON[meal];
  const total = dayTotals(g.list);
  const add = (
    <a href={href(addPath(day, g))} aria-label={`${title} için besin ekle`} className="meal-add">
      <Plus className="size-5" aria-hidden />
    </a>
  );
  if (!g.list.length)
    return (
      <section className="meal-card empty" aria-label={title} style={{ "--i": index } as CSSProperties}>
        <div className="meal-top">
          <span className="meal-icon"><Icon className="size-[19px]" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h3>{title}</h3>
            <p>Kayıt yok</p>
          </div>
          {add}
        </div>
      </section>
    );
  return (
    <section className="meal-card" aria-label={title} style={{ "--i": index } as CSSProperties}>
      <div className="meal-top">
        <div className="min-w-0 flex-1">
          <h3>{title}</h3>
          <p className="num">{fmtKcal(known(total.kcal))} kcal</p>
        </div>
        <a href={href(mealPath(day, g))} className="meal-more" aria-label={`${title} ayrıntıları`} title="Öğün ayrıntıları">
          <Ellipsis className="size-5" aria-hidden />
        </a>
      </div>
      <ul className="meal-items">
        {g.list.map((e) => (
          <li key={e.id}>
            <a href={href(`/kayit/${e.id}`)}>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-medium text-ink">
                  {e.snapshot.nameTr}
                  {e.snapshot.brand && <span className="text-ink-3"> · {e.snapshot.brand}</span>}
                </div>
                <div className="num truncate text-[12.5px] text-ink-3">
                  {amountText(e)}
                  {e.sourceChanged && <span className="ml-1.5 rounded-full bg-warn-soft px-1.5 py-px text-[11px] font-semibold text-warn">kaynakta yeni değer</span>}
                </div>
              </div>
              <div className="num text-right text-[14.5px] font-semibold">
                {fmtKcal(e.nutrients.kcal)}
                <span className="ml-0.5 text-[11.5px] font-medium text-ink-3">kcal</span>
              </div>
            </a>
          </li>
        ))}
      </ul>
      <div className="meal-foot">
        <div className="chips num">
          <span className="chip">P {fmtG(known(total.protein))} g</span>
          <span className="chip">K {fmtG(known(total.carbs))} g</span>
          <span className="chip">Y {fmtG(known(total.fat))} g</span>
        </div>
        {add}
      </div>
    </section>
  );
}

function WaterCard({ ml, glass, refMl, day, onCustom }: { ml: number; glass: number; refMl: number | null; day: string; onCustom: () => void }) {
  const glasses = ml / glass;
  const cups = Math.max(8, Math.ceil(glasses));
  return (
    <section className="stat-card flex flex-col" aria-label="Su">
      <div className="flex items-center gap-2.5">
        <span className="meal-icon !bg-water-soft !text-water-ink"><Droplet className="size-[19px]" aria-hidden /></span>
        <h3 className="text-[16.5px] font-semibold tracking-tight">Su</h3>
        <button type="button" onClick={onCustom} className="ml-auto rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent-ink hover:bg-accent-soft">
          Miktar gir
        </button>
      </div>
      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="num big" data-testid="water-ml">{fmtInt(ml)}</span>
        <span className="text-[14px] font-medium text-ink-3">ml{refMl ? ` / ${fmtInt(refMl)}` : ""}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
        {Array.from({ length: Math.min(cups, 16) }, (_, i) => {
          const f = Math.max(0, Math.min(1, glasses - i));
          return (
            <span key={i} className="flex h-7 w-5 flex-col justify-end overflow-hidden rounded-b-[7px] rounded-t-[3px] bg-water-soft">
              <span className="block w-full bg-water transition-[height] duration-500" style={{ height: `${f * 100}%` }} />
            </span>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <IconButton
          label={`${glass} ml çıkar`}
          className="size-11 bg-surface shadow-[var(--shadow)]"
          disabled={ml <= 0}
          onClick={async () => {
            const undo = await removeLastWater(day);
            if (undo) toast({ text: "Son su kaydı silindi.", undo });
          }}
        >
          <Minus className="size-4" />
        </IconButton>
        <Button variant="primary" className="flex-1" onClick={() => addWater(day, glass).catch(errorToast)}>
          <Plus className="size-4" /> {glass} ml
        </Button>
      </div>
    </section>
  );
}

function ActivityCard({ minutes, count, day }: { minutes: number; count: number; day: string }) {
  return (
    <section className="stat-card flex flex-col" aria-label="Aktivite">
      <div className="flex items-center gap-2.5">
        <span className="meal-icon"><Dumbbell className="size-[19px]" aria-hidden /></span>
        <h3 className="text-[16.5px] font-semibold tracking-tight">Aktivite</h3>
        <a href={href("/aktivite")} className="ml-auto rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent-ink hover:bg-accent-soft">Kayıtlar</a>
      </div>
      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="num big">{fmtInt(minutes)}</span>
        <span className="text-[14px] font-medium text-ink-3">dk</span>
      </div>
      <p className="mt-2 text-[13px] leading-5 text-ink-3">{count ? `${count} kayıt. Kaloriden düşülmez.` : "Kayıt yok. Kaloriden düşülmez."}</p>
      <Button variant="primary" className="mt-4" onClick={() => go(`/aktivite/yeni?gun=${day}`)}>
        <Plus className="size-4" /> Aktivite ekle
      </Button>
    </section>
  );
}

function WaterSheet({ open, onClose, day }: { open: boolean; onClose: () => void; day: string }) {
  const [ml, setMl] = useState<number | null>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Su ekle"
      footer={
        <Button
          variant="primary"
          className="w-full"
          disabled={!ml}
          onClick={async () => {
            await addWater(day, ml!).catch(errorToast);
            toast({ text: `${ml} ml su eklendi.` });
            setMl(null);
            onClose();
          }}
        >
          Ekle
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2 pb-3">
        {[100, 200, 250, 330, 500, 750].map((v) => (
          <Button key={v} size="sm" variant={ml === v ? "primary" : "outline"} onClick={() => setMl(v)}>
            {v} ml
          </Button>
        ))}
      </div>
      <NumberField label="Miktar" unit="ml" value={ml} onChange={setMl} min={1} max={5000} />
    </Sheet>
  );
}

const reduceMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sayı değişince eski değerden yenisine kısa bir geçişle sayar. Ekran okuyucu yalnızca son değeri okur. */
function Tween({ value, ms = 700 }: { value: number | null; ms?: number }) {
  const [shown, setShown] = useState(value == null || reduceMotion() ? value : 0);
  const from = useRef(shown ?? 0);
  useEffect(() => {
    if (value == null || reduceMotion()) { setShown(value); from.current = value ?? 0; return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = a + (value - a) * (1 - Math.pow(1 - k, 3));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return (
    <>
      <span aria-hidden>{fmtKcal(shown)}</span>
      <span className="sr-only">{fmtKcal(value)}</span>
    </>
  );
}

/** "Hedef 1.590 kcal · 1.120 kaldı" ya da aşıldıysa "240 fazla" */
function goalText(goal: number, eaten: number, auto: boolean) {
  const left = Math.round(goal - eaten);
  const head = `${auto ? "Hedef" : "Günlük referans"} ${fmtInt(goal)} kcal`;
  if (eaten <= 0) return head;
  return `${head} · ${left >= 0 ? `${fmtInt(left)} kaldı` : `${fmtInt(-left)} fazla`}`;
}
