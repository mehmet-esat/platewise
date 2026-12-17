import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, Droplet, Minus, Plus, Dumbbell, Copy, Sunrise, Sun, Moon, Cookie, AlertCircle, ShieldCheck, CalendarDays } from "lucide-react";
import { db, MEAL_LABELS, type Entry, type MealType } from "@/data/db.ts";
import { addWater, copyDay, dayTotals, removeLastWater } from "@/data/repo.ts";
import { addDays, diffDays, fmtDayLong, fmtWeekday, parseDay, relDay, weekStart } from "@/core/date.ts";
import { fmtG, fmtInt, fmtKcal } from "@/core/text.ts";
import type { NutrientKey } from "@/core/nutrition/types.ts";
import { go, href, useRoute } from "@/app/router.ts";
import { errorToast, today, toast, useSettings, useUi } from "@/app/store.ts";
import { Button, Card, cx, EnergyArc, IconButton, NumberField, Ring, Sheet, SectionTitle } from "@/ui/kit.tsx";
import { Logo } from "@/app/Shell.tsx";

export const MACROS: { key: NutrientKey; label: string; short: string; color: string; kcalPerG: number }[] = [
  { key: "protein", label: "Protein", short: "P", color: "var(--protein)", kcalPerG: 4 },
  { key: "carbs", label: "Karbonhidrat", short: "K", color: "var(--carbs)", kcalPerG: 4 },
  { key: "fat", label: "Yağ", short: "Y", color: "var(--fat)", kcalPerG: 9 },
  { key: "fiber", label: "Lif", short: "L", color: "var(--fiber)", kcalPerG: 2 },
];

const MEAL_ICON: Record<MealType, typeof Sun> = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie };
const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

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
  const kcal = totals.kcal.value;
  const energyParts = MACROS.map((m) => ({ key: m.key, label: m.label, color: m.color, value: (totals[m.key].value ?? 0) * m.kcalPerG }));
  const energySum = energyParts.reduce((s, p) => s + p.value, 0);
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
  const refs: Record<string, number | null> = { protein: settings.refProtein, carbs: settings.refCarbs, fat: settings.refFat, fiber: settings.refFiber };

  if (!entries) return null;

  return (
    <div className="lg:pt-4">
      <header className="flex items-center gap-2 pt-[max(env(safe-area-inset-top),14px)] pb-2">
        <div className="lg:hidden">
          <Logo size={32} />
        </div>
        <div className="min-w-0 flex-1 lg:ml-0 ml-1">
          <h1 className="text-[26px] font-extrabold leading-8 tracking-tight">{relDay(day, today())}</h1>
          <p className="text-[13px] text-ink-3">{isToday ? fmtDayLong(day) : diffDays(day, today()) < 0 ? `${-diffDays(day, today())} gün önce` : "İleri bir tarih"}</p>
        </div>
        {!isToday && (
          <Button size="sm" variant="soft" onClick={() => setDay(today())}>
            Bugüne dön
          </Button>
        )}
        <IconButton label="Takvimi aç" onClick={() => go("/gecmis")}>
          <CalendarDays className="size-5" />
        </IconButton>
      </header>

      <DayStrip day={day} onPick={setDay} />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,0.8fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="rise px-5 pb-5 pt-4">
            <div className="flex flex-col items-center">
              <EnergyArc parts={energyParts}>
                <div className="flex flex-col items-center">
                  <span className="text-[12px] font-semibold text-ink-3">Alınan enerji</span>
                  <span className="num text-[64px] font-light leading-[1.05] tracking-[-0.03em] text-ink" data-testid="day-kcal">
                    {fmtKcal(kcal ?? 0)}
                  </span>
                  <span className="text-[13px] font-semibold text-ink-2">kcal{settings.refKcal ? ` / ${fmtInt(settings.refKcal)}` : ""}</span>
                </div>
              </EnergyArc>
              {totals.kcal.missing > 0 && <p className="-mt-1 text-center text-[12px] text-warn">{totals.kcal.missing} kayıtta enerji değeri yok; toplam eksik.</p>}
            </div>
            <ul className="mt-2 grid grid-cols-4 gap-2" aria-label="Makrolar">
              {MACROS.map((m) => {
                const v = totals[m.key].value;
                const ref = refs[m.key];
                const share = energySum > 0 ? ((v ?? 0) * m.kcalPerG) / energySum : 0;
                const ringVal = ref ? (v ?? 0) / ref : share;
                return (
                  <li key={m.key} className="flex flex-col items-center gap-1.5 text-center">
                    <Ring value={ringVal} color={m.color} size={58} stroke={6} label={`${m.label} ${fmtG(v ?? 0)} gram`}>
                      <span className="num text-[14px] font-bold">{fmtG(v ?? 0)}</span>
                    </Ring>
                    <div className="leading-4">
                      <div className="flex items-center justify-center gap-1 text-[12.5px] font-semibold text-ink">
                        <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
                        {m.label === "Karbonhidrat" ? "Karb." : m.label}
                      </div>
                      <div className="num text-[11.5px] text-ink-3">{ref ? `/ ${fmtInt(ref)} g` : energySum > 0 ? `enerjinin %${Math.round(share * 100)}'i` : "g"}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {missing.length > 0 && entries.length > 0 && (
              <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-surface-2 px-3 py-2 text-[12px] leading-4 text-ink-2">
                <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
                {missing.map((m) => `${totals[m.key].missing} kayıtta ${m.label.toLowerCase()}`).join(", ")} değeri yok; bu toplamlar eksik olabilir.
              </p>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-4 xl:hidden">
            <WaterCard ml={water ?? 0} glass={settings.glassMl} refMl={settings.refWaterMl} day={day} onCustom={() => setWaterSheet(true)} />
            <ActivityCard minutes={actMin} count={(acts ?? []).length} day={day} />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {entries.length === 0 && (
            <Card className="rise flex flex-col items-center gap-3 px-5 py-6 text-center">
              <p className="text-[15px] font-semibold">{isToday ? "Bugün için henüz kayıt yok" : "Bu gün için kayıt yok"}</p>
              <p className="max-w-xs text-[13px] text-ink-3">Yediklerinizi arayarak, barkod okutarak ya da hızlı kcal girerek ekleyebilirsiniz.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => go(`/ekle?gun=${day}`)}>
                  <Plus className="size-4" /> Besin ekle
                </Button>
                {!!yesterdayCount && (
                  <Button
                    variant="soft"
                    onClick={async () => {
                      try {
                        const n = await copyDay(addDays(day, -1), day);
                        toast({ text: `Önceki günden ${n} kayıt kopyalandı.` });
                      } catch (e) {
                        errorToast(e);
                      }
                    }}
                  >
                    <Copy className="size-4" /> Önceki günü kopyala
                  </Button>
                )}
              </div>
            </Card>
          )}
          {MEAL_ORDER.map((meal) => (
            <MealCard key={meal} meal={meal} day={day} entries={entries.filter((e) => e.meal === meal)} />
          ))}
        </div>

        <div className="hidden flex-col gap-4 xl:flex">
          <WaterCard ml={water ?? 0} glass={settings.glassMl} refMl={settings.refWaterMl} day={day} onCustom={() => setWaterSheet(true)} />
          <ActivityCard minutes={actMin} count={(acts ?? []).length} day={day} />
          {trust != null && <TrustCard pct={trust} />}
        </div>
      </div>
      {trust != null && (
        <div className="mt-4 xl:hidden">
          <TrustCard pct={trust} />
        </div>
      )}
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
    <div className="flex items-center gap-1">
      <IconButton label="Önceki hafta" onClick={() => onPick(addDays(day, -7))} className="-ml-2 shrink-0">
        <ChevronLeft className="size-5" />
      </IconButton>
      <div className="grid flex-1 grid-cols-7 gap-1" role="group" aria-label="Hafta">
        {days.map((d) => {
          const sel = d === day;
          const future = diffDays(d, t) > 0;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(d)}
              aria-pressed={sel}
              className={cx("flex h-[62px] flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors", sel ? "bg-primary text-primary-ink shadow-[var(--shadow-lift)]" : "hover:bg-surface/70")}
            >
              <span className="sr-only">{fmtDayLong(d)}</span>
              <span aria-hidden className={cx("text-[11px] font-semibold capitalize", sel ? "opacity-80" : "text-ink-3")}>{fmtWeekday(d).replace(".", "")}</span>
              <span aria-hidden className={cx("num text-[17px] font-bold", future && !sel && "font-medium text-ink-3")}>{parseDay(d).getDate()}</span>
              <span className={cx("size-1 rounded-full", hasData?.has(d) ? (sel ? "bg-primary-ink" : "bg-accent") : "bg-transparent", d === t && !sel && !hasData?.has(d) && "bg-ink-3")} aria-hidden />
            </button>
          );
        })}
      </div>
      <IconButton label="Sonraki hafta" onClick={() => onPick(addDays(day, 7))} className="-mr-2 shrink-0">
        <ChevronRight className="size-5" />
      </IconButton>
    </div>
  );
}

function MealCard({ meal, day, entries }: { meal: MealType; day: string; entries: Entry[] }) {
  const Icon = MEAL_ICON[meal];
  const slots = meal === "snack" ? [...new Set(entries.map((e) => e.slot))].sort((a, b) => a - b) : [1];
  const groups = meal === "snack" && slots.length ? slots.map((s) => ({ slot: s, list: entries.filter((e) => e.slot === s) })) : [{ slot: 1, list: entries }];
  const nextSlot = meal === "snack" ? (slots.at(-1) ?? 0) + 1 : 1;
  return (
    <>
      {groups.map((g, gi) => {
        const total = dayTotals(g.list);
        const title = meal === "snack" && slots.length > 1 ? `${MEAL_LABELS[meal]} ${gi + 1}` : MEAL_LABELS[meal];
        return (
          <Card key={g.slot} className="rise overflow-hidden" aria-label={title}>
            <div className="flex items-center gap-3 px-4 pb-2 pt-3.5">
              <div className="grid size-10 place-items-center rounded-full bg-surface-2 text-ink-2">
                <Icon className="size-[19px]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-bold">{title}</h2>
                <p className="num text-[12.5px] text-ink-3">
                  {g.list.length ? `${fmtKcal(total.kcal.value)} kcal · P ${fmtG(total.protein.value)} · K ${fmtG(total.carbs.value)} · Y ${fmtG(total.fat.value)}` : "Kayıt yok"}
                </p>
              </div>
              <a href={href(`/ekle?gun=${day}&ogun=${meal}&slot=${g.slot}`)} aria-label={`${title} için besin ekle`} className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-ink transition active:scale-95">
                <Plus className="size-5" />
              </a>
            </div>
            {g.list.length > 0 && (
              <ul className="px-2 pb-2">
                {g.list.map((e) => (
                  <li key={e.id}>
                    <a href={href(`/kayit/${e.id}`)} className="flex items-center gap-3 rounded-2xl px-2.5 py-2.5 hover:bg-surface-2">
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
                      <div className="num text-right text-[15px] font-semibold">
                        {fmtKcal(e.nutrients.kcal)}
                        <span className="ml-0.5 text-[11.5px] font-medium text-ink-3">kcal</span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
      {meal === "snack" && entries.length > 0 && (
        <a href={href(`/ekle?gun=${day}&ogun=snack&slot=${nextSlot}`)} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-dashed border-line text-[13.5px] font-semibold text-ink-2 hover:bg-surface/60">
          <Plus className="size-4" aria-hidden /> Yeni ara öğün
        </a>
      )}
    </>
  );
}

function WaterCard({ ml, glass, refMl, day, onCustom }: { ml: number; glass: number; refMl: number | null; day: string; onCustom: () => void }) {
  const glasses = ml / glass;
  const cups = Math.max(8, Math.ceil(glasses));
  return (
    <Card className="flex flex-col p-4" aria-label="Su">
      <div className="flex items-center gap-2">
        <Droplet className="size-[18px] text-water-ink" aria-hidden />
        <h2 className="text-[14.5px] font-bold">Su</h2>
        <button type="button" onClick={onCustom} className="ml-auto rounded-full px-2 py-1 text-[12px] font-semibold text-accent-ink hover:bg-accent-soft">
          Miktar gir
        </button>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-[30px] font-light leading-none" data-testid="water-ml">
          {fmtInt(ml)}
        </span>
        <span className="text-[13px] font-semibold text-ink-3">ml{refMl ? ` / ${fmtInt(refMl)}` : ""}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" aria-hidden>
        {Array.from({ length: Math.min(cups, 16) }, (_, i) => (
          <span key={i} className="h-5 w-3.5 overflow-hidden rounded-b-[5px] rounded-t-[2px] bg-water-soft">
            <span className="block w-full bg-water transition-[height] duration-500" style={{ height: `${Math.max(0, Math.min(1, glasses - i)) * 100}%`, marginTop: `${(1 - Math.max(0, Math.min(1, glasses - i))) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <IconButton
          label={`${glass} ml çıkar`}
          className="size-10 bg-surface-2"
          disabled={ml <= 0}
          onClick={async () => {
            const undo = await removeLastWater(day);
            if (undo) toast({ text: "Son su kaydı silindi.", undo });
          }}
        >
          <Minus className="size-4" />
        </IconButton>
        <Button variant="soft" className="flex-1 !bg-water-soft !text-water-ink" onClick={() => addWater(day, glass).catch(errorToast)}>
          <Plus className="size-4" /> {glass} ml
        </Button>
      </div>
    </Card>
  );
}

function ActivityCard({ minutes, count, day }: { minutes: number; count: number; day: string }) {
  return (
    <Card className="flex flex-col p-4" aria-label="Aktivite">
      <div className="flex items-center gap-2">
        <Dumbbell className="size-[18px] text-accent" aria-hidden />
        <h2 className="text-[14.5px] font-bold">Aktivite</h2>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-[30px] font-light leading-none">{fmtInt(minutes)}</span>
        <span className="text-[13px] font-semibold text-ink-3">dk</span>
      </div>
      <p className="mt-1 text-[12px] leading-4 text-ink-3">{count ? `${count} kayıt. Kaloriden düşülmez.` : "Kayıt yok. Kaloriden düşülmez."}</p>
      <Button variant="outline" size="sm" className="mt-auto self-start" onClick={() => go(`/aktivite/yeni?gun=${day}`)}>
        <Plus className="size-4" /> Aktivite ekle
      </Button>
    </Card>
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

export { SectionTitle };
