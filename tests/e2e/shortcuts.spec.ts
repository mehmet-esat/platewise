import { test, expect, type Page } from "@playwright/test";
import { open, addFood } from "./helpers";

const lunch = (page: Page) => page.getByRole("region", { name: "Öğle", exact: true });
const dinner = (page: Page) => page.getByRole("region", { name: "Akşam", exact: true });

/** Dünkü güne geliştirme sunucusunun modülleriyle kayıt ekler. */
async function addYesterday(page: Page, query: string, grams: number, meal: string) {
  await page.evaluate(async ([query, grams, meal]) => {
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const repo = await imp("/src/data/repo.ts");
    const search = await imp("/src/data/search.ts");
    const d = new Date(Date.now() - 86400_000).toLocaleDateString("sv-SE");
    const food = await repo.getFood((await search.searchFoods(query, 1))[0].id);
    await repo.addEntry({ date: d, meal, food, quantity: { mode: "base", amount: grams, unit: "g" } });
  }, [query, grams, meal] as const);
}

test("hızlı kcal tahmini olarak eklenir", async ({ page }) => {
  await open(page, "/ekle?ogun=lunch");
  await page.getByRole("button", { name: "Hızlı kcal" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Ne yediniz? (isteğe bağlı)").fill("Restoran pidesi");
  await sheet.getByLabel("Enerji (zorunlu)").fill("650");
  await sheet.getByRole("button", { name: "Öğle öğününe ekle" }).click();
  await open(page, "/");
  await expect(lunch(page)).toContainText("Restoran pidesi");
  await expect(lunch(page)).toContainText("650");
  await expect(lunch(page)).toContainText("tahmini");
  await expect(lunch(page)).toContainText("P —");
  await expect(page.getByLabel("Makrolar")).toContainText("— g");
});

test("önceki günü kopyala: boş günde tüm kayıtlar gelir", async ({ page }) => {
  await open(page, "/");
  await addYesterday(page, "tavuk göğsü çiğ", 150, "lunch");
  await addYesterday(page, "mercimek pişmiş", 200, "dinner");
  await open(page, "/");
  await page.getByRole("button", { name: "Önceki günü kopyala" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Önceki günden 2 kayıt kopyalandı" })).toBeVisible();
  await expect(lunch(page)).toContainText("168");
  await expect(dinner(page)).toContainText("232");
});

test("dünkü öğünü kopyala: yalnızca o öğün gelir", async ({ page }) => {
  await open(page, "/");
  await addYesterday(page, "tavuk göğsü çiğ", 150, "lunch");
  await addYesterday(page, "mercimek pişmiş", 200, "dinner");
  await open(page, "/ekle?ogun=lunch");
  await page.getByRole("button", { name: "Dünkü öğünü kopyala" }).click();
  await expect(page.getByRole("status").filter({ hasText: "(1)" })).toBeVisible();
  await open(page, "/");
  await expect(lunch(page)).toContainText("168");
  await expect(dinner(page)).not.toContainText("232");
});

test("favorilere ekle, besin ekle ekranında görünür, çıkar", async ({ page }) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  const id = await page.evaluate(async () => (await (await import(/* @vite-ignore */ "/src/data/db.ts")).db().entries.toArray())[0].foodId);
  await open(page, `/besin/${encodeURIComponent(id)}`);
  await page.getByRole("button", { name: "Favorilere ekle" }).click();
  await expect(page.getByRole("button", { name: "Favorilerden çıkar" })).toBeVisible();
  await open(page, "/ekle");
  await expect(page.getByRole("region", { name: "Favoriler" }).or(page.locator("section", { hasText: "Favoriler" }))).toContainText(/tavuk/i);
  await open(page, `/besin/${encodeURIComponent(id)}`);
  await page.getByRole("button", { name: "Favorilerden çıkar" }).click();
  await open(page, "/ekle");
  await expect(page.locator("main")).not.toContainText("Favoriler");
});
