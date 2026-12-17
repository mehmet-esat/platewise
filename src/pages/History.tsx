import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "@/data/db.ts";
import { dayTotals } from "@/data/repo.ts";
import { addDays, fmtDayLong, fmtMonthYear, parseDay, toDay } from "@/core/date.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { go } from "@/app/router.ts";
import { today, useUi } from "@/app/store.ts";
import { Button, Card, IconButton, PageHeader, cx } from "@/ui/kit.tsx";
import { amountText } from "./Today.tsx";

const WD = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function HistoryPage() {
  const setDay = useUi((s) => s.setDay);
  const [month, setMonth] = useState(() => {
    const d = parseDay(useUi.getState().day);
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const [sel, setSel] = useState<string>(useUi.getState().day);
  const first = toDay(month);
  const last = toDay(new Date(month.getFullYear(), month.getMonth() + 1, 0, 12));
  const data = useLiveQuery(async () => {
    const rows = (await db().entries.where("date").between(first, last, true, true).toArray()).filter((e) => !e.deletedAt);
    const by = new Map<string, number>();
    for (const r of rows) by.set(r.date, (by.get(r.date) ?? 0) + (r.nutrients.kcal ?? 0));
    return by;
  }, [first, last]);
  const selEntries = useLiveQuery(async () => (await db().entries.where("date").equals(sel).toArray()).filter((e) => !e.deletedAt), [sel]);
  const cells = useMemo(() => {
    const lead = (month.getDay() + 6) % 7;
    const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  }, [month, first]);
  const t = today();
  const totals = dayTotals(selEntries ?? []);
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12));
  const max = Math.max(1, ...(data ? [...data.values()] : [1]));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Geçmiş" big />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card className="p-4">
          <div className="mb-2 flex items-center">
            <IconButton label="Önceki ay" onClick={() => shift(-1)}>
              <ChevronLeft className="size-5" />
            </IconButton>
            <h2 className="flex-1 text-center text-[16px] font-bold capitalize">{fmtMonthYear(month)}</h2>
            <IconButton label="Sonraki ay" onClick={() => shift(1)}>
              <ChevronRight className="size-5" />
            </IconButton>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label="Takvim">
            {WD.map((w) => (
              <div key={w} className="pb-1 text-[11.5px] font-semibold text-ink-3" role="columnheader">
                {w}
              </div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const k = data?.get(d);
              const isSel = d === sel;
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  aria-selected={isSel}
                  aria-label={`${fmtDayLong(d)}${k ? `, ${fmtKcal(k)} kcal` : ", kayıt yok"}`}
                  onClick={() => setSel(d)}
                  className={cx("relative flex aspect-square flex-col items-center justify-center rounded-xl text-[14px] font-semibold transition-colors", isSel ? "bg-primary text-primary-ink" : "hover:bg-surface-2", d === t && !isSel && "ring-2 ring-accent ring-inset")}
                >
                  <span className="num">{parseDay(d).getDate()}</span>
                  {k != null && <span className={cx("mt-0.5 h-1 rounded-full", isSel ? "bg-primary-ink" : "bg-accent")} style={{ width: `${8 + (k / max) * 14}px` }} aria-hidden />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[12px] text-ink-3">Çizginin uzunluğu o günün enerjisini bu aydaki en yüksek güne göre gösterir.</p>
        </Card>
        <Card className="flex flex-col p-4">
          <h2 className="text-[16px] font-bold">{fmtDayLong(sel)}</h2>
          <p className="num text-[13px] text-ink-3">{selEntries?.length ? `${fmtKcal(totals.kcal.value)} kcal · P ${fmtG(totals.protein.value)} g · K ${fmtG(totals.carbs.value)} g · Y ${fmtG(totals.fat.value)} g` : "Kayıt yok"}</p>
          <ul className="my-3 flex flex-col divide-y divide-line">
            {(selEntries ?? []).slice(0, 12).map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-2 text-[13.5px]">
                <span className="min-w-0 flex-1 truncate">{e.snapshot.nameTr}</span>
                <span className="num shrink-0 text-ink-3">{amountText(e)}</span>
                <span className="num w-16 shrink-0 text-right font-semibold">{fmtKcal(e.nutrients.kcal)}</span>
              </li>
            ))}
          </ul>
          {(selEntries?.length ?? 0) > 12 && <p className="text-[12px] text-ink-3">ve {selEntries!.length - 12} kayıt daha</p>}
          <Button
            variant="primary"
            className="mt-auto"
            onClick={() => {
              setDay(sel);
              go("/");
            }}
          >
            Bu günü aç
          </Button>
        </Card>
      </div>
    </div>
  );
}
