// Kullanıcı verisi üzerindeki tüm yazma işlemleri. Her işlem tek bir Dexie işlemi (transaction)
// içindedir: yarım kalan yazma olmaz.
import type { Table } from "dexie";
import { computeEntry, quantityToBase, sumNutrients, totalsToNutrients, recipePer100, type Quantity } from "@/core/nutrition/calc.ts";
import { emptyNutrients, type Food, type Nutrients } from "@/core/nutrition/types.ts";
import { db, newId, nowIso, TRASH_TABLES, type Entry, type FoodSnapshot, type MealType, type Recipe, type RecipeIngredient, type TrashTable, type UserFood, type Versioned } from "./db.ts";
import { packToFood, type PackFood } from "./pack.ts";
import { getRefFood } from "./refstore.ts";

export class StaleWriteError extends Error {
  constructor() {
    super("Bu kayıt başka bir sekmede ya da pencerede değiştirildi. Güncel hâli gösteriliyor; değişikliğinizi yeniden yapın.");
    this.name = "StaleWriteError";
  }
}

export const TRASH_DAYS = 30;

type AnyTable = Table<Versioned & Record<string, unknown>, string>;
const table = (name: TrashTable) => db()[name] as unknown as AnyTable;

export function stamp<T extends object>(data: T): T & Versioned {
  const t = nowIso();
  return { id: newId(), ...data, createdAt: t, updatedAt: t, rev: 1, deletedAt: null } as T & Versioned;
}

/** İyimser kilitli güncelleme: kayıt okunduğundan beri değiştiyse StaleWriteError */
export async function updateVersioned<T extends Versioned>(name: TrashTable, id: string, expectedRev: number, patch: Partial<T>): Promise<T> {
  const t = table(name);
  return db().transaction("rw", t, async () => {
    const cur = (await t.get(id)) as T | undefined;
    if (!cur) throw new Error("Kayıt bulunamadı.");
    if (cur.rev !== expectedRev) throw new StaleWriteError();
    const next = { ...cur, ...patch, id, rev: cur.rev + 1, updatedAt: nowIso() } as T;
    await t.put(next as never);
    return next;
  });
}

/** Silinenlere taşır; dönen işlev "Geri al"dır */
export async function softDelete(name: TrashTable, id: string): Promise<() => Promise<void>> {
  const t = table(name);
  await db().transaction("rw", t, async () => {
    const cur = await t.get(id);
    if (!cur) return;
    await t.put({ ...cur, deletedAt: nowIso(), rev: cur.rev + 1, updatedAt: nowIso() });
  });
  return () => restoreDeleted(name, id);
}

export async function restoreDeleted(name: TrashTable, id: string) {
  const t = table(name);
  await db().transaction("rw", t, async () => {
    const cur = await t.get(id);
    if (!cur) return;
    await t.put({ ...cur, deletedAt: null, rev: cur.rev + 1, updatedAt: nowIso() });
  });
}

/** 30 günden eski silinenleri kalıcı temizler */
export async function purgeTrash(now = Date.now()): Promise<number> {
  const limit = now - TRASH_DAYS * 86400_000;
  let n = 0;
  await db().transaction("rw", TRASH_TABLES.map((x) => db()[x]), async () => {
    for (const name of TRASH_TABLES) {
      const t = table(name);
      const old = await t.filter((r) => !!r.deletedAt && Date.parse(r.deletedAt) < limit).primaryKeys();
      await t.bulkDelete(old);
      n += old.length;
    }
  });
  return n;
}

export interface TrashItem {
  table: TrashTable;
  id: string;
  deletedAt: string;
  title: string;
  detail: string;
}

export async function listTrash(): Promise<TrashItem[]> {
  const out: TrashItem[] = [];
  for (const name of TRASH_TABLES) {
    const rows = await table(name).filter((r) => !!r.deletedAt).toArray();
    for (const r of rows) out.push({ table: name, id: r.id, deletedAt: r.deletedAt!, ...trashLabel(name, r as never) });
  }
  return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

function trashLabel(name: TrashTable, r: Record<string, unknown>): { title: string; detail: string } {
  switch (name) {
    case "entries": {
      const e = r as unknown as Entry;
      return { title: e.snapshot.nameTr, detail: `Günlük kaydı · ${e.date}` };
    }
    case "userFoods":
      return { title: (r as unknown as UserFood).food.nameTr, detail: "Besinlerim" };
    case "recipes":
      return { title: String(r.name), detail: "Tarif" };
    case "water":
      return { title: `${r.ml} ml su`, detail: String(r.date) };
    case "activities":
      return { title: String(r.name), detail: `Aktivite · ${r.date}` };
    case "templates":
      return { title: String(r.name), detail: "Antrenman şablonu" };
    case "exercises":
      return { title: String(r.name), detail: "Özel egzersiz" };
    case "body":
      return { title: r.weightKg != null ? `${r.weightKg} kg` : `${r.waistCm} cm bel`, detail: `Vücut ölçüsü · ${r.date}` };
  }
}

// ------------------------------------------------------------------ besinler

export const snapshotOf = (f: Food): FoodSnapshot => ({
  nameTr: f.nameTr,
  ...(f.barcode ? { barcode: f.barcode } : {}),
  ...(f.nameEn ? { nameEn: f.nameEn } : {}),
  ...(f.wikiTitle ? { wikiTitle: f.wikiTitle } : {}),
  ...(f.photoUrl ? { photoUrl: f.photoUrl } : {}),
  brand: f.brand,
  basis: f.basis,
  state: f.state,
  per100: f.per100,
  servings: f.servings,
  packageSize: f.packageSize,
  source: f.source,
  confidence: f.confidence,
  recipe: f.recipe,
  energyCalculated: f.energyCalculated,
});

export const snapshotToFood = (id: string, s: FoodSnapshot): Food => ({
  id,
  nameTr: s.nameTr,
  brand: s.brand,
  basis: s.basis,
  state: s.state,
  per100: s.per100,
  carbsConvention: "available",
  servings: s.servings,
  packageSize: s.packageSize,
  source: s.source,
  confidence: s.confidence,
  checks: { atwaterDeviationPct: null, issues: [] },
  recipe: s.recipe,
  energyCalculated: s.energyCalculated,
});

export function recipeToFood(r: Recipe): Food {
  const totals = totalsToNutrients(sumNutrients(r.ingredients.map((i) => i.nutrients)));
  const rawWeight = r.ingredients.reduce((s, i) => s + (i.amountBase ?? 0), 0);
  const servings: Food["servings"] = [];
  if (r.cookedWeight != null) servings.push({ label: `1 porsiyon (tarifin 1/${r.servings}'i)`, amount: r.cookedWeight / r.servings });
  else servings.push({ label: `1 porsiyon (tarifin 1/${r.servings}'i)`, amount: 1 });
  const worst = r.ingredients.reduce<Food["confidence"]>((w, i) => (rank(i.snapshot.confidence) > rank(w) ? i.snapshot.confidence : w), "verified_label");
  return {
    id: `recipe:${r.id}`,
    nameTr: r.name,
    state: "cooked",
    basis: "g",
    per100: r.cookedWeight != null ? recipePer100(totals, r.cookedWeight) : emptyNutrients(),
    carbsConvention: "available",
    servings,
    source: { kind: "recipe", ref: r.id, retrievedAt: r.updatedAt, license: "Kendi tarifiniz" },
    confidence: r.ingredients.length ? worst : "user_estimate",
    checks: { atwaterDeviationPct: null, issues: [] },
    recipe: { totals, rawWeight, cookedWeight: r.cookedWeight, servings: r.servings },
  };
}

const rank = (c: Food["confidence"]) => ({ verified_label: 0, reference_db: 1, community: 2, user_estimate: 3 })[c];

/** Kimliğe göre besin: kullanıcı besini, tarif ya da referans paket kaydı */
export async function getFood(id: string): Promise<Food | null> {
  if (id.startsWith("user:")) {
    const u = await db().userFoods.get(id);
    return u && !u.deletedAt ? u.food : null;
  }
  if (id.startsWith("recipe:")) {
    const r = await db().recipes.get(id.slice(7));
    return r && !r.deletedAt ? recipeToFood(r) : null;
  }
  if (id.startsWith("off-live:")) {
    const ref = await db().refFoods.get(id);
    return ref ? packToFood("off-live", "", ref.lm ?? "", ref as PackFood) : null;
  }
  return getRefFood(id);
}

export async function saveUserFood(food: Omit<Food, "id"> & { id?: string }, prev?: UserFood): Promise<UserFood> {
  if (prev) {
    return updateVersioned<UserFood>("userFoods", prev.id, prev.rev, { food: { ...food, id: prev.id } as Food });
  }
  const id = food.id?.startsWith("user:") ? food.id : `user:${newId()}`;
  const row = { ...stamp({ food: { ...food, id } as Food, favorite: false, useCount: 0 }), id };
  await db().userFoods.add(row);
  return row;
}

/** Bu barkod için kullanıcının kendi etiketi (her zaman öncelikli) */
export async function userFoodByBarcode(code: string): Promise<UserFood | null> {
  const rows = await db().userFoods.where("food.barcode").equals(code).toArray();
  return rows.filter((r) => !r.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

// ------------------------------------------------------------------ günlük

export interface AddEntryInput {
  date: string;
  meal: MealType;
  slot?: number;
  food: Food;
  quantity: Quantity;
}

export async function addEntry(input: AddEntryInput): Promise<Entry> {
  const nutrients = computeEntry(input.food, input.quantity);
  const amountBase = input.food.recipe && input.food.recipe.cookedWeight == null ? null : quantityToBase(input.food, input.quantity);
  const entry = stamp({
    date: input.date,
    meal: input.meal,
    slot: input.slot ?? 1,
    foodId: input.food.id,
    quantity: input.quantity,
    amountBase,
    snapshot: snapshotOf(input.food),
    nutrients,
  }) as Entry;
  await db().transaction("rw", db().entries, db().userFoods, async () => {
    await db().entries.add(entry);
    if (input.food.id.startsWith("user:")) {
      const u = await db().userFoods.get(input.food.id);
      if (u) await db().userFoods.put({ ...u, lastUsedAt: nowIso(), useCount: (u.useCount ?? 0) + 1 });
    }
  });
  return entry;
}

/** Miktar düzenleme: kayıttaki kopya değerlerle yeniden hesaplanır (kaynak değişse bile) */
export async function updateEntryQuantity(e: Entry, quantity: Quantity, meal?: MealType): Promise<Entry> {
  const food = snapshotToFood(e.foodId, e.snapshot);
  const nutrients = computeEntry(food, quantity);
  const amountBase = food.recipe && food.recipe.cookedWeight == null ? null : quantityToBase(food, quantity);
  return updateVersioned<Entry>("entries", e.id, e.rev, { quantity, nutrients, amountBase, meal: meal ?? e.meal });
}

/** Kaynaktaki yeni değerle kaydı günceller (kullanıcı onayıyla) */
export async function refreshEntryFromSource(e: Entry): Promise<Entry | null> {
  const food = await getFood(e.foodId);
  if (!food) return null;
  const nutrients = computeEntry(food, e.quantity);
  return updateVersioned<Entry>("entries", e.id, e.rev, { snapshot: snapshotOf(food), nutrients, sourceChanged: false });
}

export async function entriesOn(date: string): Promise<Entry[]> {
  return (await db().entries.where("date").equals(date).toArray()).filter((e) => !e.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** "Dünü kopyala": seçilen günün kayıtları yeni kimliklerle hedef güne kopyalanır */
export async function copyDay(from: string, to: string, meal?: MealType): Promise<number> {
  const src = (await entriesOn(from)).filter((e) => !meal || e.meal === meal);
  const rows = src.map((e) => {
    const { id: _id, createdAt: _c, updatedAt: _u, rev: _r, deletedAt: _d, ...rest } = e;
    return stamp({ ...rest, date: to }) as Entry;
  });
  await db().entries.bulkAdd(rows);
  return rows.length;
}

/** Son kullanılan besin kimlikleri (günlükten türetilir) */
export async function recentFoodIds(limit = 30): Promise<string[]> {
  const rows = await db().entries.orderBy("updatedAt").reverse().limit(400).toArray();
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.deletedAt) continue;
    seen.add(r.foodId);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

/** Sık kullanılanlar: son 90 günde en çok eklenen besinler */
export async function frequentFoodIds(limit = 20, now = Date.now()): Promise<string[]> {
  const since = new Date(now - 90 * 86400_000).toISOString().slice(0, 10);
  const rows = await db().entries.where("date").aboveOrEqual(since).toArray();
  const count = new Map<string, number>();
  for (const r of rows) if (!r.deletedAt) count.set(r.foodId, (count.get(r.foodId) ?? 0) + 1);
  return [...count].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

export async function favoriteIds(): Promise<string[]> {
  return ((await db().settings.get("favorites"))?.value as string[]) ?? [];
}

export async function toggleFavorite(id: string): Promise<boolean> {
  return db().transaction("rw", db().settings, async () => {
    const cur = ((await db().settings.get("favorites"))?.value as string[]) ?? [];
    const on = !cur.includes(id);
    await db().settings.put({ key: "favorites", value: on ? [id, ...cur] : cur.filter((x) => x !== id) });
    return on;
  });
}

// ------------------------------------------------------------------ tarifler

export function ingredientFrom(food: Food, quantity: Quantity): RecipeIngredient {
  return {
    foodId: food.id,
    snapshot: snapshotOf(food),
    quantity,
    amountBase: food.recipe && food.recipe.cookedWeight == null ? null : quantityToBase(food, quantity),
    nutrients: computeEntry(food, quantity),
  };
}

export async function saveRecipe(data: Pick<Recipe, "name" | "ingredients" | "cookedWeight" | "servings" | "note">, prev?: Recipe): Promise<Recipe> {
  if (prev) return updateVersioned<Recipe>("recipes", prev.id, prev.rev, data);
  const r = stamp(data) as Recipe;
  await db().recipes.add(r);
  return r;
}

// ------------------------------------------------------------------ su

export async function addWater(date: string, ml: number) {
  const row = stamp({ date, ml });
  await db().water.add(row as never);
  return row;
}

export async function waterOn(date: string): Promise<number> {
  return (await db().water.where("date").equals(date).toArray()).filter((w) => !w.deletedAt).reduce((s, w) => s + w.ml, 0);
}

/** Su kartındaki "−": o günün son su kaydını Silinenler'e taşır */
export async function removeLastWater(date: string): Promise<(() => Promise<void>) | null> {
  const rows = (await db().water.where("date").equals(date).toArray()).filter((w) => !w.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!rows[0]) return null;
  return softDelete("water", rows[0].id);
}

export const dayTotals = (entries: Entry[]) => sumNutrients(entries.map((e) => e.nutrients));
export const noNutrients = (): Nutrients => emptyNutrients();
