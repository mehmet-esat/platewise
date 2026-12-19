// Yerel veritabanı (IndexedDB + Dexie). Kullanıcı verisi ile uygulamayla gelen referans verisi ayrı
// tablolardadır: referans paketleri güncellenirken kullanıcının etiketleri, tarifleri ve günlüğü
// hiçbir zaman üzerine yazılmaz.
import Dexie, { type EntityTable } from "dexie";
import type { Food, FoodState, Nutrients } from "@/core/nutrition/types.ts";
import type { Quantity } from "@/core/nutrition/calc.ts";
import type { PackFood } from "./pack.ts";

export const SCHEMA_VERSION = 1;
export const DB_NAME = "tabak";

/** Silinebilir/düzenlenebilir her kullanıcı kaydında bulunan alanlar */
export interface Versioned {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** İyimser kilit: her yazmada bir artar; eski sekme eski sürümün üzerine yazamaz */
  rev: number;
  /** Silinenler: 30 gün sonra kalıcı temizlenir */
  deletedAt?: string | null;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Kahvaltı",
  lunch: "Öğle",
  dinner: "Akşam",
  snack: "Ara öğün",
};

/** Kayıt eklendiği andaki besin değerlerinin kopyası (veritabanı güncellense de geçmiş değişmez) */
export interface FoodSnapshot {
  nameTr: string;
  brand?: string;
  basis: Food["basis"];
  state: FoodState;
  per100: Nutrients;
  servings: Food["servings"];
  packageSize?: Food["packageSize"];
  source: Food["source"];
  confidence: Food["confidence"];
  recipe?: Food["recipe"];
  energyCalculated?: boolean;
  /** Fotoğraf bulmak için (eski kayıtlarda yok) */
  barcode?: string;
  nameEn?: string;
  wikiTitle?: string;
  photoUrl?: string;
}

export interface Entry extends Versioned {
  date: string; // YYYY-MM-DD
  meal: MealType;
  /** Ara öğünler birden çok olabilir: 1, 2, 3… */
  slot: number;
  foodId: string;
  quantity: Quantity;
  /** Besinin kendi biriminde miktar (g ya da ml); tarif porsiyonunda null */
  amountBase: number | null;
  snapshot: FoodSnapshot;
  nutrients: Nutrients;
  /** Kaynakta yeni değer var (paket güncellemesinden sonra işaretlenir) */
  sourceChanged?: boolean;
}

export interface UserFood extends Versioned {
  food: Food;
  favorite?: boolean;
  lastUsedAt?: string;
  useCount?: number;
  /** Etiket fotoğrafı (yalnızca yerelde) */
  labelPhoto?: Blob | null;
}

export interface RecipeIngredient {
  foodId: string;
  snapshot: FoodSnapshot;
  quantity: Quantity;
  amountBase: number | null;
  nutrients: Nutrients;
}

export interface Recipe extends Versioned {
  name: string;
  ingredients: RecipeIngredient[];
  cookedWeight: number | null;
  servings: number;
  note?: string;
}

export interface WaterLog extends Versioned {
  date: string;
  ml: number;
}

export type ActivityKind = "cardio" | "strength" | "other";

export interface StrengthSet {
  reps: number;
  weightKg: number | null;
  restSec?: number | null;
}

export interface StrengthExercise {
  exerciseId: string;
  name: string;
  sets: StrengthSet[];
  note?: string;
}

export interface Activity extends Versioned {
  date: string;
  kind: ActivityKind;
  /** Hazır listeden ya da özel egzersizden */
  exerciseId: string;
  name: string;
  durationMin: number | null;
  distanceKm?: number | null;
  avgHr?: number | null;
  /** Cihazın gösterdiği kcal (isteğe bağlı, kullanıcı girer) */
  deviceKcal?: number | null;
  /** MET tahmini (Ayarlar'da açılırsa); beslenmeden düşülmez */
  metKcal?: number | null;
  exercises?: StrengthExercise[];
  note?: string;
}

export interface WorkoutTemplate extends Versioned {
  name: string;
  exercises: { exerciseId: string; name: string; sets: number; reps: number; weightKg: number | null }[];
}

export interface CustomExercise extends Versioned {
  name: string;
  kind: ActivityKind;
  met?: number | null;
}

export interface BodyLog extends Versioned {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
}

export interface Setting {
  key: string;
  value: unknown;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface RefFood extends PackFood {
  /** dataset:i */
  id: string;
  dataset: string;
}

export class TabakDB extends Dexie {
  entries!: EntityTable<Entry, "id">;
  userFoods!: EntityTable<UserFood, "id">;
  recipes!: EntityTable<Recipe, "id">;
  water!: EntityTable<WaterLog, "id">;
  activities!: EntityTable<Activity, "id">;
  templates!: EntityTable<WorkoutTemplate, "id">;
  exercises!: EntityTable<CustomExercise, "id">;
  body!: EntityTable<BodyLog, "id">;
  settings!: EntityTable<Setting, "key">;
  meta!: EntityTable<MetaRow, "key">;
  refFoods!: EntityTable<RefFood, "id">;

  constructor(name = DB_NAME) {
    super(name);
    this.version(SCHEMA_VERSION).stores({
      entries: "&id, date, [date+meal], foodId, updatedAt, deletedAt",
      userFoods: "&id, food.barcode, lastUsedAt, updatedAt, deletedAt",
      recipes: "&id, updatedAt, deletedAt",
      water: "&id, date, deletedAt",
      activities: "&id, date, kind, updatedAt, deletedAt",
      templates: "&id, deletedAt",
      exercises: "&id, deletedAt",
      body: "&id, date, deletedAt",
      settings: "&key",
      meta: "&key",
      refFoods: "&id, dataset, bc",
    });
  }
}

/** Yedeklenen kullanıcı tabloları (referans paketleri yedeğe girmez; uygulamayla yeniden gelir) */
export const USER_TABLES = ["entries", "userFoods", "recipes", "water", "activities", "templates", "exercises", "body", "settings"] as const;
export type UserTable = (typeof USER_TABLES)[number];

/** Silinen kayıtları barındıran ve "Silinenler"de gösterilen tablolar */
export const TRASH_TABLES = ["entries", "userFoods", "recipes", "water", "activities", "templates", "exercises", "body"] as const;
export type TrashTable = (typeof TRASH_TABLES)[number];

let instance: TabakDB | null = null;
export function db(): TabakDB {
  if (!instance) instance = new TabakDB();
  return instance;
}
/** Testler ve geri yükleme sonrası için */
export function setDb(d: TabakDB | null) {
  instance = d;
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
