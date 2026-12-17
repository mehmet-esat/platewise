import { test, expect, type Page } from "@playwright/test";
import { open, addFood } from "./helpers";

// Open Food Facts canlı sorgusu taklit edilir: gerçek sunucuya istek gitmez, sonuç belirlenimci olur.
async function mockOff(page: Page, products: Record<string, object>) {
  const calls: string[] = [];
  await page.route("https://world.openfoodfacts.org/api/v2/product/**", (route) => {
    const code = new URL(route.request().url()).pathname.split("/").pop()!.replace(/\.json$/, "");
    calls.push(route.request().url());
    const p = products[code];
    return route.fulfill({ status: p ? 200 : 404, contentType: "application/json", body: JSON.stringify(p ? { status: 1, code, product: { code, ...p } } : { status: 0, code }) });
  });
  return calls;
}

const fresh = () => Math.floor(Date.now() / 1000);

test("pakette olmayan barkod canlı sorgudan bulunur ve önbelleğe alınır", async ({ page }) => {
  const calls = await mockOff(page, {
    "4006381333931": { product_name: "Deneme Granola", brands: "Test", product_quantity: 500, product_quantity_unit: "g", serving_size: "40 g", nutriments: { "energy-kcal_100g": 420, proteins_100g: 9, carbohydrates_100g: 60, sugars_100g: 18, fat_100g: 14, "saturated-fat_100g": 3, fiber_100g: 7, salt_100g: 0.2 }, last_modified_t: fresh() },
  });
  await open(page, "/barkod");
  await page.getByLabel("Barkodu elle yaz").fill("4006381333931");
  await page.getByRole("button", { name: "Ara" }).click();
  await expect(page).toHaveURL(/#\/besin\/off-live%3A4006381333931/, { timeout: 15_000 });
  await expect(page.locator("main")).toContainText("Deneme Granola");
  expect(calls).toHaveLength(1);
  expect(calls[0]).not.toMatch(/@|user|email/i); // kişisel veri gönderilmez
  // İkinci kez: önbellekten açılır, yeni istek yok
  await open(page, "/barkod");
  await page.getByLabel("Barkodu elle yaz").fill("4006381333931");
  await page.getByRole("button", { name: "Ara" }).click();
  await expect(page.locator("main")).toContainText("Deneme Granola");
  expect(calls).toHaveLength(1);
});

test("hiçbir kaynakta olmayan barkod etiket formuna yönlendirilir", async ({ page }) => {
  await mockOff(page, {});
  await open(page, "/barkod");
  await page.getByLabel("Barkodu elle yaz").fill("4006381333948");
  await page.getByRole("button", { name: "Ara" }).click();
  await expect(page.getByRole("alert")).toContainText("hiçbir kaynakta bulunamadı");
});

test("paketteki OFF ürünü güncel kayıtla karşılaştırılır", async ({ page }) => {
  await mockOff(page, {
    "8690504014201": { product_name: "Ulker Biskrem Cocoa Biscuit", nutriments: { "energy-kcal_100g": 470, proteins_100g: 6, carbohydrates_100g: 65, fat_100g: 20, salt_100g: 0.5 }, last_modified_t: fresh() },
  });
  await open(page, "/besin/off-tr%3A8690504014201");
  await page.getByRole("button", { name: "Open Food Facts'te kontrol et" }).click();
  const table = page.getByRole("table").filter({ hasText: "Güncel OFF" });
  await expect(table).toContainText("Yerel paket");
  await expect(table).toContainText("419");
  await expect(table).toContainText("470");
  await page.getByRole("button", { name: "Güncel kaydı kullan" }).click();
  await expect(page).toHaveURL(/off-live%3A8690504014201/);
});

test("veri paketi güncellenince eski kayıt işaretlenir, kullanıcı onaylarsa güncellenir", async ({ page }) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  // Eski paketle eklenmiş gibi: kaydın kopyasındaki değeri ve saklanan paket özetini değiştir
  const flagged = await page.evaluate(async () => {
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const { db } = await imp("/src/data/db.ts");
    const { checkDatasetUpdates } = await imp("/src/data/refstore.ts");
    const e = (await db().entries.toArray())[0];
    await db().entries.update(e.id, { snapshot: { ...e.snapshot, per100: { ...e.snapshot.per100, kcal: 100 } } });
    const meta = await db().meta.get("datasets");
    const ds = e.foodId.split(":")[0];
    meta.value[ds].sha256 = "eski";
    await db().meta.put(meta);
    return (await checkDatasetUpdates()).flagged;
  });
  expect(flagged).toBe(1);
  await open(page, "/");
  await page.getByRole("region", { name: "Öğle", exact: true }).getByRole("link", { name: /tavuk/i }).click();
  await expect(page.getByRole("main")).toContainText("Kaynakta yeni değer var");
  await expect(page.getByRole("main")).toContainText("100 kcal · şimdi: 112 kcal");
  await page.getByRole("button", { name: "Yeni değeri uygula" }).click();
  await expect(page.getByRole("status").filter({ hasText: "yeni değerlerle güncellendi" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("Kaynakta yeni değer var");
  await open(page, "/");
  await expect(page.getByRole("region", { name: "Öğle", exact: true })).toContainText("168");
});
