import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { Scale, Trash2 } from "lucide-react";
import { db, type BodyLog } from "@/data/db.ts";
import { softDelete, stamp } from "@/data/repo.ts";
import { bmiView } from "@/core/bmi.ts";
import { fmtDayShort, fmtDayYear, weekStart } from "@/core/date.ts";
import { fmtG } from "@/core/text.ts";
import { errorToast, today, toast, useSettings } from "@/app/store.ts";
import { Button, Card, Empty, IconButton, Notice, NumberField, PageHeader, Segmented, TextField } from "@/ui/kit.tsx";
import { AXIS, ChartCard, GRID, TipBox } from "@/ui/charts.tsx";
import { go, useRoute } from "@/app/router.ts";

const fmtPercentile = (p: number) => (p < 0.1 ? "<0,1" : p > 99.9 ? ">99,9" : p.toLocaleString("tr-TR", { maximumFractionDigits: p < 1 || p > 99 ? 1 : 0 }));

export default function BodyPage() {
  const fromGoals = useRoute().query.get("hedefler") === "1";
  const s = useSettings();
  const logs = useLiveQuery(async () => (await db().body.orderBy("date").toArray()).filter((b) => !b.deletedAt), []);
  const [date, setDate] = useState(today());
  const [w, setW] = useState<number | null>(null);
  const [waist, setWaist] = useState<number | null>(null);
  const [view, setView] = useState<"daily" | "weekly">("daily");

  const weights = (logs ?? []).filter((l) => l.weightKg != null);
  const first = weights[0]?.weightKg ?? null;
  const latest = weights.at(-1) ?? null;
  const data = useMemo(() => {
    if (!first) return [];
    if (view === "daily") return weights.map((l) => ({ label: fmtDayShort(l.date), change: Math.round((l.weightKg! - first) * 10) / 10, kg: l.weightKg }));
    const by = new Map<string, number[]>();
    for (const l of weights) by.set(weekStart(l.date), [...(by.get(weekStart(l.date)) ?? []), l.weightKg!]);
    return [...by].map(([wk, arr]) => {
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      return { label: `${fmtDayShort(wk)} haftası`, change: Math.round((avg - first) * 10) / 10, kg: avg };
    });
  }, [weights, first, view]);
  const bmi = bmiView(latest?.weightKg ?? null, s.heightCm, s.birthYear, new Date(), s.birthMonth, s.sex);

  const save = async () => {
    if (w == null && waist == null) return;
    try {
      await db().body.add(stamp({ date, weightKg: w, waistCm: waist }) as BodyLog);
      toast({ text: "Ölçü kaydedildi." });
      setW(null);
      setWaist(null);
      if (fromGoals && w != null) go("/ayarlar", { replace: true });
    } catch (e) {
      errorToast(e);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Vücut" big backTo={fromGoals ? "/ayarlar" : undefined} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="text-[16px] font-bold">Ölçü ekle</h2>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Kilo" unit="kg" value={w} onChange={setW} min={2} max={400} />
              <NumberField label="Bel (isteğe bağlı)" unit="cm" value={waist} onChange={setWaist} min={20} max={300} />
            </div>
            <TextField label="Tarih" value={date} onChange={(v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && setDate(v)} hint="YYYY-AA-GG" />
            <Button variant="primary" disabled={w == null && waist == null} onClick={save}>
              Kaydet
            </Button>
          </Card>
          {s.showBmi && (
            <Card className="flex flex-col gap-2 p-4 sm:p-5" aria-label="Vücut kitle indeksi">
              <h2 className="text-[16px] font-bold">Vücut kitle indeksi</h2>
              {bmi.kind === "hidden" && <p className="text-[13px] text-ink-3">{bmi.reason}</p>}
              {bmi.kind !== "hidden" && (
                <div className="flex items-baseline gap-1">
                  <span className="num text-[36px] font-light leading-none">{fmtG(bmi.bmi)}</span>
                  <span className="text-[13px] font-semibold text-ink-3">kg/m²</span>
                </div>
              )}
              {bmi.kind === "adult" && <p className="text-[13.5px] text-ink-2">{bmi.label}</p>}
              {bmi.kind === "adult" && bmi.elderly && <Notice>65 yaş ve üzerinde VKİ'nin yorumu farklı olabilir; değerlendirme için sağlık profesyoneline danışın.</Notice>}
              {bmi.kind === "youth" && bmi.z != null && (
                <dl className="grid grid-cols-2 gap-2 text-[13px]">
                  <div className="rounded-[var(--radius-inner)] bg-surface-2 p-3">
                    <dt className="text-ink-3">Yaşa göre persentil</dt>
                    <dd className="num text-[20px] font-semibold">{fmtPercentile(bmi.percentile!)}</dd>
                  </div>
                  <div className="rounded-[var(--radius-inner)] bg-surface-2 p-3">
                    <dt className="text-ink-3">z-skoru</dt>
                    <dd className="num text-[20px] font-semibold">{bmi.z.toLocaleString("tr-TR", { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: "exceptZero" })}</dd>
                  </div>
                </dl>
              )}
              {bmi.kind === "youth" && bmi.label && <p className="text-[13.5px] text-ink-2">{bmi.label}</p>}
              {bmi.kind === "youth" && bmi.reason && <p className="text-[13px] text-ink-3">{bmi.reason}</p>}
              {bmi.kind === "youth" && (
                <Notice>
                  5–19 yaşta yetişkin sınıflaması kullanılmaz; değer DSÖ 2007 yaşa ve cinsiyete göre VKİ referansıyla hesaplanır{bmi.approxAge ? " (doğum ayı girilmediği için yaş yaklaşık alındı)" : ""}. Değerlendirme için çocuk doktoruna danışın.
                </Notice>
              )}
              <p className="text-[12px] leading-4 text-ink-3">VKİ kas kütlesini ve vücut yapısını ayırt etmez; tek başına sağlık göstergesi değildir. Bu kartı Ayarlar'dan gizleyebilirsiniz.</p>
            </Card>
          )}
        </div>
        <div className="flex flex-col gap-4">
          {weights.length >= 2 ? (
            <>
              <Segmented label="Görünüm" size="sm" value={view} onChange={setView} options={[{ value: "daily", label: "Her ölçüm" }, { value: "weekly", label: "Haftalık ortalama" }]} />
              <ChartCard title="Kilo değişimi" sub={`İlk kayda göre (${fmtDayYear(weights[0].date)}, ${fmtG(first)} kg)`} table={{ head: ["Tarih", "kg", "Değişim"], rows: data.map((d) => [d.label, fmtG(d.kg), `${d.change > 0 ? "+" : ""}${fmtG(d.change)}`]) }}>
                <LineChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis {...AXIS} width={44} tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${String(v).replace(".", ",")}`} />
                  <ReferenceLine y={0} stroke="var(--ink-3)" strokeDasharray="3 3" />
                  <Tooltip content={<TipBox unit="kg" />} />
                  <Line type="monotone" connectNulls dataKey="change" name="Değişim" stroke="var(--carbs)" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: "var(--carbs)" }} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--surface)" }} />
                </LineChart>
              </ChartCard>
            </>
          ) : (
            <Card>
              <Empty icon={<Scale className="size-6" />} title={weights.length ? "Bir ölçüm daha gerekiyor" : "Henüz ölçüm yok"}>
                Değişim grafiği için en az iki kilo kaydı gerekir. Grafik hedef çizgisi göstermez, yalnızca değişimi gösterir.
              </Empty>
            </Card>
          )}
          {logs && logs.length > 0 && (
            <Card className="p-4 sm:p-5">
              <h2 className="mb-2 text-[15px] font-bold">Kayıtlar</h2>
              <ul className="divide-y divide-line">
                {[...logs].reverse().slice(0, 30).map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2 text-[13.5px]">
                    <span className="flex-1">{fmtDayYear(l.date)}</span>
                    <span className="num font-semibold">{l.weightKg != null ? `${fmtG(l.weightKg)} kg` : ""}</span>
                    <span className="num w-20 text-right text-ink-3">{l.waistCm != null ? `${fmtG(l.waistCm)} cm` : ""}</span>
                    <IconButton
                      label={`${fmtDayYear(l.date)} kaydını sil`}
                      className="size-9"
                      onClick={async () => {
                        const undo = await softDelete("body", l.id);
                        toast({ text: "Ölçü silindi.", undo });
                      }}
                    >
                      <Trash2 className="size-4" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
