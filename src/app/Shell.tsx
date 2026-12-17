import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Dumbbell, Home, LineChart, Menu, Plus, ScanBarcode, Search, Settings, Droplet, Zap, ChefHat, Scale, DatabaseBackup, X } from "lucide-react";
import { go, href, useRoute } from "./router.ts";
import { cx } from "@/ui/kit.tsx";
import { useUi } from "./store.ts";

const NAV = [
  { path: "/", label: "Bugün", icon: Home },
  { path: "/gecmis", label: "Geçmiş", icon: CalendarDays },
  { path: "/aktivite", label: "Aktivite", icon: Dumbbell },
  { path: "/ilerleme", label: "İlerleme", icon: LineChart },
  { path: "/tarifler", label: "Tariflerim", icon: ChefHat },
  { path: "/vucut", label: "Vücut", icon: Scale },
  { path: "/yedek", label: "Yedekleme", icon: DatabaseBackup },
  { path: "/ayarlar", label: "Ayarlar", icon: Settings },
];

const isActive = (cur: string, p: string) => (p === "/" ? cur === "/" : cur === p || cur.startsWith(p + "/"));

export function Shell({ children }: { children: ReactNode }) {
  const { path } = useRoute();
  const [fab, setFab] = useState(false);
  const hideNav = path.startsWith("/besin/") || path.startsWith("/ekle") || path.startsWith("/etiket") || path.startsWith("/tarif/") || path.startsWith("/barkod");
  useEffect(() => setFab(false), [path]);
  return (
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-ink">
        İçeriğe geç
      </a>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 px-4 py-6 lg:flex" aria-label="Ana menü">
        <a href={href("/")} className="mb-6 flex items-center gap-2.5 px-3">
          <Logo />
          <span className="text-xl font-extrabold tracking-tight">Tabak</span>
        </a>
        <button type="button" onClick={() => go("/ekle")} className="mb-4 flex h-12 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-ink shadow-[var(--shadow-lift)] transition active:scale-[0.98]">
          <Plus className="size-5" /> Besin ekle
        </button>
        <nav className="flex flex-col gap-0.5">
          {NAV.map((n) => (
            <a key={n.path} href={href(n.path)} aria-current={isActive(path, n.path) ? "page" : undefined} className={cx("flex h-11 items-center gap-3 rounded-full px-4 text-[14.5px] font-semibold transition-colors", isActive(path, n.path) ? "bg-surface text-ink shadow-[var(--shadow)]" : "text-ink-2 hover:bg-surface/60")}>
              <n.icon className="size-[18px]" aria-hidden /> {n.label}
            </a>
          ))}
        </nav>
        <p className="mt-auto px-3 text-[11.5px] leading-4 text-ink-3">Veriler yalnızca bu cihazda saklanır.</p>
      </aside>
      <main id="main" className={cx("mx-auto w-full min-w-0 max-w-[1180px] flex-1 px-4 sm:px-6 lg:px-8", hideNav ? "pb-10" : "pb-32 lg:pb-12")}>
        {children}
      </main>
      {!hideNav && <BottomNav path={path} fab={fab} setFab={setFab} />}
    </div>
  );
}

function BottomNav({ path, fab, setFab }: { path: string; fab: boolean; setFab: (v: boolean) => void }) {
  const menuRef = useRef<HTMLDivElement>(null);
  const day = useUi((s) => s.day);
  useEffect(() => {
    if (!fab) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setFab(false);
    window.addEventListener("keydown", k);
    menuRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [fab, setFab]);
  const items = [
    { to: `/ekle?gun=${day}`, label: "Besin ara", icon: Search },
    { to: `/barkod?gun=${day}`, label: "Barkod tara", icon: ScanBarcode },
    { to: `/ekle?gun=${day}&hizli=1`, label: "Hızlı kcal", icon: Zap },
    { to: `/?su=1`, label: "Su ekle", icon: Droplet },
    { to: `/aktivite/yeni?gun=${day}`, label: "Aktivite", icon: Dumbbell },
  ];
  const tab = (p: string, label: string, Icon: typeof Home) => (
    <a href={href(p)} aria-current={isActive(path, p) ? "page" : undefined} className={cx("flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", isActive(path, p) ? "text-ink" : "text-ink-3")}>
      <Icon className="size-[22px]" aria-hidden strokeWidth={isActive(path, p) ? 2.4 : 2} />
      {label}
    </a>
  );
  return (
    <>
      {fab && <button type="button" aria-label="Menüyü kapat" className="fixed inset-0 z-30 bg-[rgba(20,15,28,0.35)] backdrop-blur-[1px] lg:hidden" onClick={() => setFab(false)} />}
      {fab && (
        <div ref={menuRef} role="menu" aria-label="Ekle" className="fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-40 mx-auto flex w-[min(92vw,360px)] flex-col gap-1.5 lg:hidden">
          {items.map((it, i) => (
            <a key={it.to} role="menuitem" href={href(it.to)} onClick={() => setFab(false)} className="flex h-13 items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-[15px] font-semibold text-ink shadow-[var(--shadow-lift)] animate-[fabIn_220ms_cubic-bezier(.2,.8,.2,1)_both]" style={{ animationDelay: `${(items.length - i) * 25}ms` }}>
              <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent-ink">
                <it.icon className="size-[18px]" aria-hidden />
              </span>
              {it.label}
            </a>
          ))}
        </div>
      )}
      <nav aria-label="Alt menü" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-center px-2">
          {tab("/", "Bugün", Home)}
          {tab("/gecmis", "Geçmiş", CalendarDays)}
          <div className="flex flex-1 justify-center">
            <button type="button" aria-label={fab ? "Ekle menüsünü kapat" : "Ekle"} aria-expanded={fab} aria-haspopup="menu" onClick={() => setFab(!fab)} className="-mt-7 grid size-[60px] place-items-center rounded-full bg-primary text-primary-ink shadow-[var(--shadow-lift)] transition-transform active:scale-95">
              {fab ? <X className="size-7" /> : <Plus className="size-7" />}
            </button>
          </div>
          {tab("/aktivite", "Aktivite", Dumbbell)}
          {tab("/menu", "Menü", Menu)}
        </div>
      </nav>
    </>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="15" fill="var(--primary)" />
      <circle cx="16" cy="16" r="10" fill="none" stroke="var(--primary-ink)" strokeWidth="2.2" opacity="0.9" />
      <path d="M16 6 A10 10 0 0 1 25.5 19" fill="none" stroke="var(--fat)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24.7 21 A10 10 0 0 1 12 25.2" fill="none" stroke="var(--protein)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export const MENU_ITEMS = NAV.slice(3);
