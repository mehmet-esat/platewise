import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { db } from "@/data/db.ts";
import { sumNutrients } from "@/core/nutrition/calc.ts";
import { volumeKg } from "@/core/exercises.ts";
import { addDays, fmtDayShort, parseDay, toDay } from "@/core/date.ts";
import { fmtG, fmtInt, fmtKcal } from "@/core/text.ts";
import { today } from "@/app/store.ts";
import { Card, PageHeader, Segmented } from "@/ui/kit.tsx";
import { AXIS, ChartCard, GRID, TipBox } from "@/ui/charts.tsx";

type Period = "month" | "year";
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

interface Bucket {
  key: string;
  label: string;
  days: number;
  loggedDays: number;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  water: number | null;
  minutes: number;
  volume: number;
}

export default function ProgressPage() {
  const [tab, setTab] = useState<"food" | "exercise">("food");
  const [period, setPeriod] = useState<Period>("month");
  const t = today();
  const from = period === "month" ? addDays(t, -29) : toDay(new Date(parseDay(t).getFullYear(), parseDay(t).getMonth() - 11, 1, 12));
  const raw = useLiveQuery(async () => {
    const [entries, water, acts] = await Promise.all([db().entries.where("date").aboveOrEqual(from).toArray(), db().water.where("date").aboveOrEqual(from).toArray(), db().activities.where("date").aboveOrEqual(from).toArray()]);
    return { entries: entries.filter((e) => !e.deletedAt), water: water.filter((w) => !w.deletedAt), acts: acts.filter((a) => !a.deletedAt) };
  }, [from]);

  const buckets = useMemo<Bucket[]>(() => {
    if (!raw) return [];
    const keys: { key: string; label: string; days: string[] }[] = [];
    if (period === "month") {
      for (let i = 0; i < 30; i++) {
        const d = addDays(from, i);
        keys.push({ key: d, label: fmtDayShort(d), days: [d] });
      }
    } else {
      const start = parseDay(t);
      for (let i = 11; i >= 0; i--) {
        const m = new Date(start.getFullYear(), start.getMonth() - i, 1, 12);
        const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        const prefix = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
        keys.push({ key: prefix, label: `${MONTHS[m.getMonth()]} ${String(m.getFullYear()).slice(2)}`, days: Array.from({ length: n }, (_, j) => `${prefix}-${String(j + 1).padStart(2, "0")}`) });
      }
    }
    return keys.map((k) => {
      const set = new Set(k.days);
      const es = raw.entries.filter((e) => set.has(e.date));
      const logged = new Set(es.map((e) => e.date));
      const tot = sumNutrients(es.map((e) => e.nutrients));
      const n = logged.size;
      const avg = (v: number | null) => (n === 0 || v == null ? null : v / n);
      const ws = raw.water.filter((w) => set.has(w.date));
      const wDays = new Set(ws.map((w) => w.date)).size;
      const as = raw.acts.filter((a) => set.has(a.date));
      return {
        key: k.key,
        label: k.label,
        days: k.days.length,
        loggedDays: n,
        kcal: avg(tot.kcal.value),
        protein: avg(tot.protein.value),
        carbs: avg(tot.carbs.value),
        fat: avg(tot.fat.value),
        fiber: avg(tot.fiber.value),
        water: wDays ? ws.reduce((s, w) => s + w.ml, 0) / wDays : null,
        minutes: as.reduce((s, a) => s + (a.durationMin ?? 0), 0),
        volume: as.reduce((s, a) => s + volumeKg((a.exercises ?? []).flatMap((e) => e.sets)), 0),
      };
    });
  }, [raw, period, from, t]);

  const summary = useMemo(() => {
    if (!raw) return null;
    const days = new Set(raw.entries.map((e) => e.date));
    const tot = sumNutrients(raw.entries.map((e) => e.nutrients));
    let streak = 0;
    for (let d = t; days.has(d); d = addDays(d, -1)) streak++;
    const total = period === "month" ? 30 : buckets.reduce((s, b) => s + b.days, 0);
    return { logged: days.size, total, avgKcal: days.size ? (tot.kcal.value ?? 0) / days.size : null, streak, minutes: raw.acts.reduce((s, a) => s + (a.durationMin ?? 0), 0), sessions: raw.acts.length };
  }, [raw, buckets, period, t]);

  const tick = period === "month" ? Math.ceil(buckets.length / 6) - 1 : 1;
  const per = period === "month" ? "günlük" : "aylık ortalama (kayıtlı günlerde)";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="İlerleme" big />
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <Segmented label="Konu" value={tab} onChange={setTab} options={[{ value: "food", label: "Beslenme" }, { value: "exercise", label: "Egzersiz" }]} />
        <Segmented label="Dönem" value={period} onChange={setPeriod} options={[{ value: "month", label: "Son 30 gün" }, { value: "year", label: "Son 12 ay" }]} />
      </div>
      {summary && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(tab === "food"
            ? [
                { v: summary.avgKcal == null ? "—" : fmtKcal(summary.avgKcal), u: "kcal", l: "Kayıtlı günlerde ortalama" },
                { v: fmtInt(summary.logged), u: `/ ${summary.total} gün`, l: "Kayıt tutulan gün" },
                { v: fmtInt(summary.streak), u: "gün", l: "Kesintisiz kayıt (bugüne kadar)" },
                { v: fmtInt(raw?.entries.length ?? 0), u: "kayıt", l: "Toplam besin kaydı" },
              ]
            : [
                { v: fmtInt(summary.minutes), u: "dk", l: "Toplam süre" },
                { v: fmtInt(summary.sessions), u: "kayıt", l: "Aktivite" },
                { v: fmtInt(Math.round(buckets.reduce((s, b) => s + b.volume, 0))), u: "kg", l: "Toplam antrenman hacmi" },
                { v: fmtInt(Math.round(summary.minutes / Math.max(1, period === "month" ? 30 / 7 : 52))), u: "dk", l: "Haftalık ortalama süre" },
              ]
          ).map((x) => (
            <Card key={x.l} className="p-4">
              <div className="flex items-baseline gap-1">
                <span className="num text-[26px] font-light leading-none">{x.v}</span>
                <span className="text-[12px] font-semibold text-ink-3">{x.u}</span>
              </div>
              <div className="mt-1 text-[12px] leading-4 text-ink-3">{x.l}</div>
            </Card>
          ))}
        </div>
      )}
      {tab === "food" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Enerji" sub={`kcal, ${per}`} table={{ head: ["Dönem", "kcal"], rows: buckets.filter((b) => b.kcal != null).map((b) => [b.label, fmtKcal(b.kcal)]) }}>
            <BarChart accessibilityLayer={false} data={buckets} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap={period === "month" ? 2 : 6}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} interval={tick} />
              <YAxis {...AXIS} width={44} />
              <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<TipBox unit="kcal" />} />
              <Bar dataKey="kcal" name="Enerji" fill="var(--carbs)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <ChartCard
            title="Makrolar"
            sub={`gram, ${per}`}
            legend={[
              { label: "Protein", color: "var(--protein)" },
              { label: "Karbonhidrat", color: "var(--carbs)" },
              { label: "Yağ", color: "var(--fat)" },
              { label: "Lif", color: "var(--fiber)" },
            ]}
            table={{ head: ["Dönem", "Protein", "Karb.", "Yağ", "Lif"], rows: buckets.filter((b) => b.kcal != null).map((b) => [b.label, fmtG(b.protein), fmtG(b.carbs), fmtG(b.fat), fmtG(b.fiber)]) }}
          >
            <LineChart accessibilityLayer={false} data={buckets} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} interval={tick} />
              <YAxis {...AXIS} width={44} />
              <Tooltip content={<TipBox unit="g" />} />
              {(["protein", "carbs", "fat", "fiber"] as const).map((k) => (
                <Line key={k} type="monotone" dataKey={k} name={k === "protein" ? "Protein" : k === "carbs" ? "Karbonhidrat" : k === "fat" ? "Yağ" : "Lif"} stroke={`var(--${k})`} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} connectNulls={false} />
              ))}
            </LineChart>
          </ChartCard>
          <ChartCard title="Su" sub={`ml, ${period === "month" ? "günlük" : "aylık ortalama (kayıtlı günlerde)"}`} table={{ head: ["Dönem", "ml"], rows: buckets.filter((b) => b.water != null).map((b) => [b.label, fmtInt(Math.round(b.water!))]) }}>
            <BarChart accessibilityLayer={false} data={buckets} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap={period === "month" ? 2 : 6}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} interval={tick} />
              <YAxis {...AXIS} width={44} />
              <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<TipBox unit="ml" />} />
              <Bar dataKey="water" name="Su" fill="var(--water)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <Card className="p-4 text-[13px] leading-5 text-ink-2 sm:p-5">
            <h2 className="mb-1 text-[15px] font-bold text-ink">Nasıl hesaplanıyor?</h2>
            Ortalamalar yalnızca kayıt tuttuğunuz günler üzerinden alınır; kayıt olmayan günler 0 sayılmaz. Değeri eksik kayıtlar toplama katılmaz. Grafiklerde hedef çizgisi yoktur.
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Egzersiz süresi" sub={`dakika, ${period === "month" ? "günlük" : "aylık toplam"}`} table={{ head: ["Dönem", "dk"], rows: buckets.filter((b) => b.minutes > 0).map((b) => [b.label, fmtInt(b.minutes)]) }}>
            <BarChart accessibilityLayer={false} data={buckets} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap={period === "month" ? 2 : 6}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} interval={tick} />
              <YAxis {...AXIS} width={44} />
              <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<TipBox unit="dk" />} />
              <Bar dataKey="minutes" name="Süre" fill="var(--carbs)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <ChartCard title="Antrenman hacmi" sub={`kg (tekrar × ağırlık), ${period === "month" ? "günlük" : "aylık toplam"}`} table={{ head: ["Dönem", "kg"], rows: buckets.filter((b) => b.volume > 0).map((b) => [b.label, fmtInt(Math.round(b.volume))]) }}>
            <BarChart accessibilityLayer={false} data={buckets} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap={period === "month" ? 2 : 6}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} interval={tick} />
              <YAxis {...AXIS} width={52} />
              <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<TipBox unit="kg" />} />
              <Bar dataKey="volume" name="Hacim" fill="var(--fat)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
        </div>
      )}
    </div>
  );
}
