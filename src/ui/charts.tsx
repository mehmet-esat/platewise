// Grafik ortak parçaları (Recharts). Tek eksen, ince işaretler, sessiz ızgara, her grafikte üzerine gelince ipucu.
import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { fmtG } from "@/core/text.ts";

export const AXIS = { stroke: "var(--ink-3)", fontSize: 11, tickLine: false, axisLine: false } as const;
export const GRID = { stroke: "var(--line)", strokeDasharray: "0", vertical: false } as const;

export function ChartCard({ title, sub, children, legend, height = 220, table }: { title: string; sub?: string; children: ReactNode; legend?: { label: string; color: string }[]; height?: number; table?: { head: string[]; rows: (string | number)[][] } }) {
  return (
    <figure className="card m-0 p-4 sm:p-5">
      <figcaption className="mb-2">
        <div className="text-[15px] font-bold text-ink">{title}</div>
        {sub && <div className="text-[12.5px] text-ink-3">{sub}</div>}
      </figcaption>
      {legend && legend.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-3 text-[12px] font-semibold text-ink-2">
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} aria-hidden />
              {l.label}
            </li>
          ))}
        </ul>
      )}
      <div style={{ height }} aria-hidden={!!table}>
        <ResponsiveContainer width="100%" height="100%">
          {children as never}
        </ResponsiveContainer>
      </div>
      {table && (
        <details className="mt-2 text-[12.5px]">
          <summary className="cursor-pointer font-semibold text-accent-ink">Tablo olarak göster</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-ink-3">
                  {table.head.map((h) => (
                    <th key={h} className="py-1 pr-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    {r.map((c, j) => (
                      <td key={j} className="num py-1 pr-2">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  );
}

export function TipBox({ active, payload, label, unit, labelFmt }: { active?: boolean; payload?: { name: string; value: number | null; color: string; dataKey: string }[]; label?: string; unit: string; labelFmt?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-surface px-3 py-2 text-[12.5px] shadow-[var(--shadow-lift)]">
      <div className="mb-1 font-semibold text-ink">{labelFmt && label ? labelFmt(label) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
          <span className="flex-1">{p.name}</span>
          <span className="num font-semibold text-ink">{p.value == null ? "—" : `${fmtG(p.value)} ${unit}`}</span>
        </div>
      ))}
    </div>
  );
}
