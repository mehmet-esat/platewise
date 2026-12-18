import { TabakDB, setDb, db } from "@/data/db.ts";
import { SafetyDB, setSafetyDb, safetyDb, sha256Hex } from "@/data/safety.ts";
import { addEntry, softDelete, listTrash, purgeTrash, updateEntryQuantity, StaleWriteError, entriesOn, copyDay, addWater, waterOn, removeLastWater } from "@/data/repo.ts";
import { buildBackup, verifyBackup, restoreBackup, takeSnapshot, restoreSnapshot } from "@/data/backup.ts";
import { toCsv, exportCsv } from "@/data/csv.ts";
import { offToPack } from "@/data/off-live.ts";
import { emptyNutrients, type Food } from "@/core/nutrition/types.ts";

const food: Food = {
  id: "usda-foundation:1",
  nameTr: "Tavuk göğsü",
  state: "raw",
  basis: "g",
  per100: { ...emptyNutrients(), kcal: 112, protein: 22.5, carbs: 0, fat: 1.93 },
  carbsConvention: "available",
  servings: [],
  source: { kind: "usda", ref: "1", retrievedAt: "2026-01-01", license: "CC0" },
  confidence: "reference_db",
  checks: { atwaterDeviationPct: null, issues: [] },
};

let n = 0;
beforeEach(async () => {
  n++;
  setDb(new TabakDB(`test-${n}`));
  setSafetyDb(new SafetyDB(`test-safety-${n}`));
  await db().open();
});

describe("günlük kayıtları", () => {
  it("ekle, kopya değerleri sakla, sil ve geri al", async () => {
    const e = await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    expect(e.nutrients.kcal).toBeCloseTo(168, 9);
    expect(e.snapshot.per100.kcal).toBe(112);
    const undo = await softDelete("entries", e.id);
    expect(await entriesOn("2026-12-17")).toHaveLength(0);
    expect((await listTrash())[0]).toMatchObject({ table: "entries", title: "Tavuk göğsü" });
    await undo();
    expect(await entriesOn("2026-12-17")).toHaveLength(1);
  });

  it("eski sürümün üzerine yazılamaz (iyimser kilit)", async () => {
    const e = await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 100, unit: "g" } });
    await updateEntryQuantity(e, { mode: "base", amount: 200, unit: "g" });
    await expect(updateEntryQuantity(e, { mode: "base", amount: 300, unit: "g" })).rejects.toBeInstanceOf(StaleWriteError);
    expect((await entriesOn("2026-12-17"))[0].nutrients.kcal).toBeCloseTo(224, 9);
  });

  it("30 günden eski silinenler temizlenir, yenileri kalır", async () => {
    const a = await addEntry({ date: "2026-10-01", meal: "lunch", food, quantity: { mode: "base", amount: 100, unit: "g" } });
    const b = await addEntry({ date: "2026-12-16", meal: "lunch", food, quantity: { mode: "base", amount: 100, unit: "g" } });
    await softDelete("entries", a.id);
    await softDelete("entries", b.id);
    await db().entries.update(a.id, { deletedAt: new Date(Date.now() - 31 * 86400_000).toISOString() });
    expect(await purgeTrash()).toBe(1);
    expect(await db().entries.get(a.id)).toBeUndefined();
    expect(await db().entries.get(b.id)).toBeDefined();
  });

  it("günü kopyala ve su", async () => {
    await addEntry({ date: "2026-12-16", meal: "breakfast", food, quantity: { mode: "base", amount: 100, unit: "g" } });
    await addEntry({ date: "2026-12-16", meal: "dinner", food, quantity: { mode: "base", amount: 100, unit: "g" } });
    expect(await copyDay("2026-12-16", "2026-12-17", "breakfast")).toBe(1);
    // Son kaydı sınarken iki ekleme aynı milisaniyeye denk gelmesin.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-17T10:00:00Z"));
      await addWater("2026-12-17", 200);
      vi.setSystemTime(new Date("2026-12-17T10:01:00Z"));
      await addWater("2026-12-17", 330);
    } finally {
      vi.useRealTimers();
    }
    expect(await waterOn("2026-12-17")).toBe(530);
    await removeLastWater("2026-12-17");
    expect(await waterOn("2026-12-17")).toBe(200);
  });
});

describe("yedekleme ve geri yükleme", () => {
  it("etiket fotoğrafı için yalnızca gömülü görüntüyü kabul eder", async () => {
    const b = await buildBackup();
    const photo = { dataUrl: "https://example.invalid/etiket.jpg" };
    b.data.userFoods.push({ id: "u", createdAt: b.createdAt, updatedAt: b.createdAt, rev: 1, food, labelPhoto: photo });
    b.sha256 = await sha256Hex(JSON.stringify(b.data));
    expect((await verifyBackup(JSON.stringify(b))).ok).toBe(false);
    photo.dataUrl = "data:image/jpeg;base64,/9j/2Q==";
    b.sha256 = await sha256Hex(JSON.stringify(b.data));
    expect((await verifyBackup(JSON.stringify(b))).ok).toBe(true);
    await restoreBackup(b, "merge");
    expect(b.data.userFoods[0].labelPhoto).toMatchObject({ type: "image/jpeg", size: 4 });
  });
  it("yedek → doğrula → yerine koy aynı veriyi verir", async () => {
    await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    const b = await buildBackup();
    const text = JSON.stringify(b);
    await db().entries.clear();
    const v = await verifyBackup(text);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.preview.days).toBe(1);
    const r = await restoreBackup(v.backup, "replace");
    expect(r.written.entries).toBe(1);
    expect((await entriesOn("2026-12-17"))[0].nutrients.kcal).toBeCloseTo(168, 9);
    expect(await safetyDb().snapshots.count()).toBe(1); // işlem öncesi anlık görüntü
  });

  it("bozuk ya da değiştirilmiş dosya reddedilir, hiçbir şey yazılmaz", async () => {
    await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    const b = await buildBackup();
    const tampered = JSON.parse(JSON.stringify(b));
    tampered.data.entries[0].nutrients.kcal = 9999;
    expect((await verifyBackup(JSON.stringify(tampered))).ok).toBe(false);
    expect((await verifyBackup(JSON.stringify(b).slice(0, 100))).ok).toBe(false);
    expect((await verifyBackup(JSON.stringify({ ...b, schemaVersion: 99 }))).ok).toBe(false);
    expect((await verifyBackup('{"app":"baska"}')).ok).toBe(false);
  });

  it("birleştirmede kayıtlar yinelenmez", async () => {
    await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    const v = await verifyBackup(JSON.stringify(await buildBackup()));
    if (!v.ok) throw new Error(v.error);
    await restoreBackup(v.backup, "merge");
    await restoreBackup(v.backup, "merge");
    expect(await db().entries.count()).toBe(1);
  });

  it("anlık görüntüye geri dönüş", async () => {
    await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    const s = await takeSnapshot("manual");
    await addEntry({ date: "2026-12-17", meal: "dinner", food, quantity: { mode: "base", amount: 50, unit: "g" } });
    await restoreSnapshot(s.id);
    expect(await db().entries.count()).toBe(1);
  });
});

describe("CSV ve Open Food Facts", () => {
  it("CSV: BOM, noktalı virgül, kaçış", async () => {
    const t = toCsv([["a;b", 'c"d', "Şeker"]]);
    expect(t.charCodeAt(0)).toBe(0xfeff);
    expect(t).toContain('"a;b";"c""d";Şeker');
    await addEntry({ date: "2026-12-17", meal: "lunch", food, quantity: { mode: "base", amount: 150, unit: "g" } });
    const [name, csv] = await exportCsv("entries");
    expect(name).toMatch(/^platewise-kayitlar-/);
    expect(csv).toContain("Tavuk göğsü");
    expect(csv).toContain("168");
  });

  it("OFF ürünü doğrulanır ve 100 ml bazı algılanır", () => {
    const { pack } = offToPack({ code: "8690000000001", product_name: "Ayran", product_quantity: 250, product_quantity_unit: "ml", nutriments: { "energy-kcal_100g": 38, proteins_100g: 1.7, carbohydrates_100g: 2.6, fat_100g: 2.2, salt_100g: 0.4 }, serving_size: "250 ml", last_modified_t: Date.now() / 1000 });
    expect(pack).toMatchObject({ ba: "ml", pk: 250, sv: [["250 ml", 250]] });
    expect(offToPack({ code: "1", product_name: "Bozuk", nutriments: { "energy-kcal_100g": 2000 } }).pack).toBeNull();
    const old = offToPack({ code: "2", product_name: "Eski", nutriments: { "energy-kcal_100g": 100, fat_100g: 5 }, last_modified_t: Date.now() / 1000 - 3 * 365 * 86400 });
    expect(old.pack?.x).toContain("off_old");
  });
});
