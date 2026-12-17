// Ortak arayüz bileşenleri. Tüm ekranlar bunlardan kurulur (plan §4.4).
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronLeft, X, Check, Undo2, AlertTriangle, Info, BadgeCheck, FlaskConical, Users, PencilLine } from "lucide-react";
import { back } from "@/app/router.ts";
import { useUi } from "@/app/store.ts";
import { CONFIDENCE_LABELS, CONFIDENCE_NOTES, type Confidence, type FoodState, STATE_LABELS } from "@/core/nutrition/types.ts";
import { parseDecimal } from "@/core/text.ts";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "li" } & Record<string, unknown>) {
  return (
    <As className={cx("card", className)} {...rest}>
      {children}
    </As>
  );
}

type BtnVariant = "primary" | "soft" | "ghost" | "danger" | "outline";
export function Button({ variant = "soft", size = "md", className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[transform,background-color,opacity] active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none select-none",
        size === "sm" && "h-9 px-3.5 text-[13px]",
        size === "md" && "h-11 px-5 text-sm",
        size === "lg" && "h-13 px-6 text-[15px]",
        variant === "primary" && "bg-primary text-primary-ink hover:opacity-90",
        variant === "soft" && "bg-accent-soft text-accent-ink hover:brightness-[0.97]",
        variant === "ghost" && "text-ink-2 hover:bg-surface-2",
        variant === "outline" && "border border-line text-ink hover:bg-surface-2",
        variant === "danger" && "bg-danger-soft text-danger hover:brightness-[0.97]",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx("grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2 active:scale-95 transition", className)} {...rest}>
      {children}
    </button>
  );
}

export function PageHeader({ title, sub, backTo, actions, big }: { title: string; sub?: ReactNode; backTo?: string; actions?: ReactNode; big?: boolean }) {
  return (
    <header className="flex items-center gap-2 pt-[max(env(safe-area-inset-top),12px)] pb-3">
      {backTo !== undefined && (
        <IconButton label="Geri" onClick={() => back(backTo)} className="-ml-2">
          <ChevronLeft className="size-6" />
        </IconButton>
      )}
      <div className="min-w-0 flex-1">
        <h1 className={cx("font-bold tracking-tight text-ink", big ? "truncate text-[28px] leading-9" : "line-clamp-2 text-xl leading-7")}>{title}</h1>
        {sub && <div className="text-[13px] text-ink-3 truncate">{sub}</div>}
      </div>
      {actions}
    </header>
  );
}

/** Halka: değer/oran 0–1. Etiket ve değer her zaman yazıyla da verilir (renk tek başına anlam taşımaz). */
export function Ring({ value, color, size = 64, stroke = 7, children, label }: { value: number | null; color: string; size?: number; stroke?: number; children?: ReactNode; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth={stroke} />
        {v > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.001, v * c - (v < 1 ? 0 : 0))} ${c}`}
            style={{ transition: "stroke-dasharray 700ms cubic-bezier(.2,.8,.2,1)" }}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Enerji dağılımı yayı: P/K/Y/Lif bölümleri, aralarında 2 px boşluk */
export function EnergyArc({ parts, size = 232, stroke = 14, children }: { parts: { key: string; value: number; color: string; label: string }[]; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const sweep = 0.75; // 270°
  const c = 2 * Math.PI * r;
  const arcLen = c * sweep;
  const total = parts.reduce((s, p) => s + p.value, 0);
  const gap = total > 0 ? 3 : 0;
  let offset = 0;
  const desc = total > 0 ? parts.map((p) => `${p.label} %${Math.round((p.value / total) * 100)}`).join(", ") : "Henüz enerji kaydı yok";
  return (
    <div className="relative" style={{ width: size, height: size * 0.86 }}>
      <svg width={size} height={size} className="absolute left-0 top-0" style={{ transform: "rotate(135deg)" }} role="img" aria-label={`Enerjinin dağılımı: ${desc}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth={stroke} strokeDasharray={`${arcLen} ${c}`} strokeLinecap="round" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.value / total) * arcLen;
            const seg = Math.max(0, len - gap);
            const el = seg > 0.5 && (
              <circle
                key={p.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth={stroke}
                strokeDasharray={`${seg} ${c}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                style={{ transition: "stroke-dasharray 800ms cubic-bezier(.2,.8,.2,1), stroke-dashoffset 800ms cubic-bezier(.2,.8,.2,1)" }}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 grid place-items-center pb-2">{children}</div>
    </div>
  );
}

const SOURCE_TEXT: Record<string, string> = {
  "usda-foundation": "USDA",
  "usda-srlegacy": "USDA SR",
  "usda-fndds": "USDA yemek",
  "off-tr": "Open Food Facts",
  "off-live": "Open Food Facts",
  user: "Besinlerim",
  recipe: "Tarif",
};

export function SourceBadge({ dataset }: { dataset: string }) {
  return <span className="inline-flex h-6 items-center rounded-full bg-surface-2 px-2.5 text-[11.5px] font-semibold text-ink-2 whitespace-nowrap">{SOURCE_TEXT[dataset] ?? dataset}</span>;
}

export function StateBadge({ state }: { state: FoodState }) {
  const tone = state === "raw" ? "bg-ok-soft text-ok" : state === "cooked" ? "bg-warn-soft text-warn" : "bg-surface-2 text-ink-2";
  return <span className={cx("inline-flex h-6 items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap", tone)}>{STATE_LABELS[state]}</span>;
}

const CONF_ICON: Record<Confidence, typeof BadgeCheck> = { verified_label: BadgeCheck, reference_db: FlaskConical, community: Users, user_estimate: PencilLine };

export function ConfidenceBadge({ c }: { c: Confidence }) {
  const Icon = CONF_ICON[c];
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-2">
      <Icon className="size-3.5" aria-hidden /> {CONFIDENCE_LABELS[c]}
    </span>
  );
}

export function ConfidenceCard({ c, extra, action }: { c: Confidence; extra?: ReactNode; action?: ReactNode }) {
  const Icon = CONF_ICON[c];
  const tone = c === "verified_label" ? "bg-ok-soft text-ok" : c === "reference_db" ? "bg-accent-soft text-accent-ink" : c === "community" ? "bg-warn-soft text-warn" : "bg-surface-2 text-ink-2";
  return (
    <div className="flex gap-3 rounded-[var(--radius-inner)] bg-surface-2 p-3.5">
      <div className={cx("grid size-10 shrink-0 place-items-center rounded-full", tone)}>
        <Icon className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 text-[13px] leading-5">
        <div className="font-semibold text-ink">{CONFIDENCE_LABELS[c]}</div>
        <p className="text-ink-2">{CONFIDENCE_NOTES[c]}</p>
        {extra}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

export function Notice({ tone = "info", children, title, live = false }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode; title?: string; live?: boolean }) {
  const Icon = tone === "warn" || tone === "error" ? AlertTriangle : tone === "ok" ? Check : Info;
  const cls = tone === "warn" ? "bg-warn-soft text-warn" : tone === "error" ? "bg-danger-soft text-danger" : tone === "ok" ? "bg-ok-soft text-ok" : "bg-accent-soft text-accent-ink";
  return (
    <div className={cx("flex gap-2.5 rounded-[var(--radius-inner)] p-3 text-[13px] leading-5", cls)} role={tone === "error" || live ? "alert" : undefined}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <div className="font-semibold">{title}</div>}
        <div className="text-ink-2 [&_strong]:text-ink">{children}</div>
      </div>
    </div>
  );
}

/** Türkçe ondalık virgülü kabul eden sayı alanı */
export function NumberField({ label, value, onChange, unit, min = 0, max, step, placeholder, hint, id, autoFocus, required, error, size = "md" }: { label: string; value: number | null; onChange: (v: number | null) => void; unit?: string; min?: number; max?: number; step?: number; placeholder?: string; hint?: ReactNode; id?: string; autoFocus?: boolean; required?: boolean; error?: string | null; size?: "md" | "lg" }) {
  const auto = useId();
  const fid = id ?? auto;
  const [text, setText] = useState(value == null ? "" : String(value).replace(".", ","));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value == null ? "" : String(value).replace(".", ","));
    }
  }, [value]);
  const parsed = text.trim() === "" ? null : parseDecimal(text);
  const invalid = text.trim() !== "" && (parsed == null || parsed < min || (max != null && parsed > max));
  return (
    <div>
      <label htmlFor={fid} className="mb-1.5 block text-[13px] font-semibold text-ink-2">
        {label}
        {required && <span className="sr-only"> (zorunlu)</span>}
      </label>
      <div className={cx("flex items-center rounded-[var(--radius-inner)] border bg-surface px-3.5 focus-within:border-accent", invalid || error ? "border-danger" : "border-line", size === "lg" ? "h-14" : "h-12")}>
        <input
          id={fid}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          className={cx("num min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3", size === "lg" ? "text-2xl font-semibold" : "text-base")}
          value={text}
          placeholder={placeholder}
          aria-invalid={invalid || !!error}
          aria-describedby={hint || invalid || error ? `${fid}-hint` : undefined}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.,-]/g, "");
            setText(t);
            const p = t.trim() === "" ? null : parseDecimal(t);
            const ok = p == null ? t.trim() === "" : p >= min && (max == null || p <= max);
            last.current = ok ? p : last.current;
            if (ok) onChange(p);
          }}
          step={step}
        />
        {unit && <span className="ml-2 text-sm font-medium text-ink-3">{unit}</span>}
      </div>
      {(hint || invalid || error) && (
        <div id={`${fid}-hint`} className={cx("mt-1 text-[12px]", invalid || error ? "text-danger" : "text-ink-3")}>
          {error ?? (invalid ? (max != null ? `${min}–${max} arasında bir sayı girin.` : `${min} ya da daha büyük bir sayı girin.`) : hint)}
        </div>
      )}
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, hint, autoFocus, required, inputMode, maxLength }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: ReactNode; autoFocus?: boolean; required?: boolean; inputMode?: "text" | "numeric" | "search"; maxLength?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-ink-2">
        {label}
        {required && <span className="sr-only"> (zorunlu)</span>}
      </label>
      <input id={id} className="h-12 w-full rounded-[var(--radius-inner)] border border-line bg-surface px-3.5 text-base outline-none placeholder:text-ink-3 focus:border-accent" value={value} placeholder={placeholder} autoFocus={autoFocus} inputMode={inputMode} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      {hint && <div className="mt-1 text-[12px] text-ink-3">{hint}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; size?: "sm" | "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("flex-1 whitespace-nowrap rounded-full font-semibold transition-colors", size === "sm" ? "h-8 px-2 text-[12.5px]" : "h-10 px-2.5 text-[13.5px]", value === o.value ? "bg-surface text-ink shadow-[var(--shadow)]" : "text-ink-3 hover:text-ink-2")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="text-[14.5px] font-medium text-ink">
          {label}
        </label>
        {hint && <div className="text-[12.5px] leading-5 text-ink-3">{hint}</div>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-surface-3")}>
        <span className={cx("absolute left-0 top-0.5 size-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

/** Alt sayfa (mobil) / iletişim kutusu (masaüstü). Yerleşik <dialog>: odak tuzağı ve Esc tarayıcıdan gelir. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className={cx(
        "m-0 mt-auto w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-[rgba(20,15,28,0.45)] backdrop:backdrop-blur-[2px] sm:m-auto",
        wide ? "sm:max-w-2xl" : "sm:max-w-lg",
      )}
    >
      {open && (
        <div className="flex max-h-[88dvh] flex-col rounded-t-[28px] bg-surface shadow-[var(--shadow-lift)] sm:rounded-[28px]">
          <div className="flex items-center gap-2 px-5 pt-4 pb-2">
            <h2 className="min-w-0 flex-1 text-lg font-bold">{title}</h2>
            <IconButton label="Kapat" onClick={onClose} className="-mr-2">
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
          {footer && <div className="safe-bottom border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={cx("pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-[14px] shadow-[var(--shadow-lift)]", t.tone === "error" ? "bg-danger text-white" : "bg-primary text-primary-ink")}>
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.undo && (
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 font-semibold underline-offset-2 hover:underline"
              onClick={async () => {
                dismiss(t.id);
                await t.undo!();
              }}
            >
              <Undo2 className="size-4" aria-hidden /> Geri al
            </button>
          )}
          <button type="button" aria-label="Bildirimi kapat" className="grid size-8 place-items-center rounded-full opacity-70 hover:opacity-100" onClick={() => dismiss(t.id)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid size-14 place-items-center rounded-full bg-accent-soft text-accent-ink">{icon}</div>
      <div className="text-[15px] font-semibold text-ink">{title}</div>
      {children && <p className="mt-1 max-w-xs text-[13.5px] leading-5 text-ink-3">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between px-1">
      <h2 className="text-[15px] font-bold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Spinner({ label = "Yükleniyor" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-[13px] text-ink-3" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden />
      {label}
    </div>
  );
}
