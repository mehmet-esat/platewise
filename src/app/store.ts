// Uygulama durumu: seçili gün, bildirimler (10 sn "Geri al") ve ayarlar.
import { create } from "zustand";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/data/db.ts";
import { localDay } from "@/data/backup.ts";
import { ACTIVITY_LEVELS, GOALS, type ActivityLevel, type Goal } from "@/core/nutrition/goals.ts";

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
export type Palette = "mavi" | "zumrut" | "mor" | "mercan" | "grafit";
/** Renk temaları; örnek renk açık moddaki vurgu rengidir (yalnızca seçim düğmesinde gösterilir). */
export const PALETTES: { id: Palette; label: string; swatch: string }[] = [
  { id: "mavi", label: "Mavi", swatch: "#2d5bff" },
  { id: "zumrut", label: "Zümrüt", swatch: "#0f8a63" },
  { id: "mor", label: "Mor", swatch: "#7b4fe0" },
  { id: "mercan", label: "Mercan", swatch: "#d2552f" },
  { id: "grafit", label: "Grafit", swatch: "#4a5160" },
];
const isPalette = (v: unknown): v is Palette => PALETTES.some((p) => p.id === v);
export type Sex = "female" | "male" | null;

export interface Settings {
  theme: ThemePref;
  palette: Palette;
  birthYear: number | null;
  birthMonth: number | null;
  heightCm: number | null;
  sex: Sex;
  glassMl: number;
  activityLevel: ActivityLevel | null;
  /** Kilo hedefi; null ise plan koruma olarak hesaplanır */
  goal: Goal | null;
  targetWeightKg: number | null;
  /** Haftalık hız, kg */
  paceKg: number | null;
  /** Elle girilmiş referanslar otomatik hesaptan bağımsız saklanır. */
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
  palette: "mavi",
  birthYear: null,
  birthMonth: null,
  heightCm: null,
  sex: null,
  glassMl: 200,
  activityLevel: null,
  goal: null,
  targetWeightKg: null,
  paceKg: null,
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
  for (const { key, value } of rows) {
    if (!Object.hasOwn(DEFAULT_SETTINGS, key)) continue;
    if (key.startsWith("ref") && (typeof value !== "number" || !Number.isFinite(value) || value <= 0)) continue;
    if (key === "activityLevel" && (typeof value !== "string" || !Object.hasOwn(ACTIVITY_LEVELS, value))) continue;
    if (key === "palette" && !isPalette(value)) continue;
    if (key === "goal" && (typeof value !== "string" || !Object.hasOwn(GOALS, value))) continue;
    if ((key === "targetWeightKg" || key === "paceKg") && (typeof value !== "number" || !Number.isFinite(value) || value <= 0)) continue;
    out[key] = value;
  }
  return out as unknown as Settings;
}

export function useSettings(): Settings {
  return useLiveQuery(loadSettings, [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db().settings.put({ key, value });
  if (key === "theme") applyTheme(value as ThemePref);
  if (key === "palette") applyPalette(value as Palette);
}

/** Giriş (profil ve hedef) bir kez tamamlanır; bayrak bu cihazda tutulur. */
const ONBOARD_KEY = "platewise-onboarded";
export function isOnboarded() {
  try {
    return localStorage.getItem(ONBOARD_KEY) === "1";
  } catch {
    return true;
  }
}
export function setOnboarded() {
  try {
    localStorage.setItem(ONBOARD_KEY, "1");
  } catch {
    /* özel modda localStorage olmayabilir */
  }
}

export function applyTheme(pref: ThemePref) {
  try {
    localStorage.setItem("tabak-theme", pref);
  } catch {
    /* özel modda localStorage olmayabilir */
  }
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  syncThemeColor();
}

export function applyPalette(p: Palette) {
  const id = isPalette(p) ? p : "mavi";
  try {
    localStorage.setItem("tabak-palette", id);
  } catch {
    /* özel modda localStorage olmayabilir */
  }
  document.documentElement.dataset.palette = id;
  syncThemeColor();
}

/** Tarayıcı çubuğu rengi sayfa zeminiyle aynı olsun. Zemin oklch ile tanımlı; tuval üzerinden hex'e çevrilir. */
function syncThemeColor() {
  try {
    const bg = getComputedStyle(document.body).backgroundColor;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const hex = "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", hex));
  } catch {
    /* renk okunamazsa çubuk varsayılan renkte kalır */
  }
}
