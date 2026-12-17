// Uygulama durumu: seçili gün, bildirimler (10 sn "Geri al") ve ayarlar.
import { create } from "zustand";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/data/db.ts";
import { localDay } from "@/data/backup.ts";

export const today = () => localDay(new Date());

export interface Toast {
  id: number;
  text: string;
  undo?: () => Promise<void> | void;
  tone?: "info" | "error";
}

interface UiState {
  day: string;
  setDay: (d: string) => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">, ms?: number) => void;
  dismiss: (id: number) => void;
}

let seq = 0;
export const useUi = create<UiState>((set, get) => ({
  day: today(),
  setDay: (day) => set({ day }),
  toasts: [],
  toast: (t, ms = t.undo ? 10_000 : 4_000) => {
    const id = ++seq;
    set({ toasts: [...get().toasts.slice(-2), { ...t, id }] });
    setTimeout(() => get().dismiss(id), ms);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
}));

export const toast = (t: Omit<Toast, "id">, ms?: number) => useUi.getState().toast(t, ms);
export const errorToast = (e: unknown) => toast({ text: e instanceof Error ? e.message : String(e), tone: "error" }, 7000);

// ------------------------------------------------------------------ ayarlar

export type ThemePref = "system" | "light" | "dark";
export type Sex = "female" | "male" | null;

export interface Settings {
  theme: ThemePref;
  birthYear: number | null;
  birthMonth: number | null;
  heightCm: number | null;
  sex: Sex;
  glassMl: number;
  /** Kullanıcının kendi yazdığı günlük referans değerleri (uygulama öneri yapmaz) */
  refKcal: number | null;
  refProtein: number | null;
  refCarbs: number | null;
  refFat: number | null;
  refFiber: number | null;
  refWaterMl: number | null;
  showBmi: boolean;
  metEstimate: boolean;
  /** Otomatik yedek klasörü seçildiyse adı */
  backupFolderName: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  birthYear: null,
  birthMonth: null,
  heightCm: null,
  sex: null,
  glassMl: 200,
  refKcal: null,
  refProtein: null,
  refCarbs: null,
  refFat: null,
  refFiber: null,
  refWaterMl: null,
  showBmi: true,
  metEstimate: false,
  backupFolderName: null,
};

export async function loadSettings(): Promise<Settings> {
  const rows = await db().settings.toArray();
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as unknown as Settings;
}

export function useSettings(): Settings {
  return useLiveQuery(loadSettings, [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db().settings.put({ key, value });
  if (key === "theme") applyTheme(value as ThemePref);
}

export function applyTheme(pref: ThemePref) {
  try {
    localStorage.setItem("tabak-theme", pref);
  } catch {
    /* özel modda localStorage olmayabilir */
  }
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#140F1C" : "#F1EEFA"));
}
