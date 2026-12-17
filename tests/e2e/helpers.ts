import { expect, type Page } from "@playwright/test";

export async function open(page: Page, path = "/") {
  await page.goto("#" + path);
  await expect(page.locator("main")).toBeVisible({ timeout: 20_000 });
}

/** Arayüzden besin ekler: ara → ilk sonuç → miktar → öğüne ekle. */
export async function addFood(page: Page, query: string, grams: number, meal = "lunch") {
  await open(page, `/ekle?ogun=${meal}`);
  await page.locator("#food-search").fill(query);
  const results = page.getByRole("region", { name: "Arama sonuçları" });
  await expect(results.locator("a").first()).toBeVisible({ timeout: 20_000 });
  await results.locator("a").first().click();
  const qty = page.getByLabel("Miktar", { exact: true });
  await qty.fill(String(grams));
  await page.getByRole("button", { name: /öğününe ekle$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "öğününe eklendi" })).toBeVisible();
}

/** Ekran görüntüsü ve inceleme için geliştirme sunucusunun modülleriyle örnek gün verisi yazar. */
export async function seed(page: Page) {
  await page.evaluate(async () => {
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const repo = await imp("/src/data/repo.ts");
    const search = await imp("/src/data/search.ts");
    const day = new Date().toLocaleDateString("sv-SE");
    const items: [string, number, string][] = [
      ["yoğurt tam yağlı", 200, "breakfast"],
      ["yumurta haşlanmış", 100, "breakfast"],
      ["tavuk göğsü çiğ", 150, "lunch"],
      ["pirinç beyaz pişmiş", 150, "lunch"],
      ["mercimek pişmiş", 200, "dinner"],
      ["elma çiğ", 180, "snack"],
    ];
    for (const [q, g, meal] of items) {
      const hit = (await search.searchFoods(q, 1))[0];
      const food = await repo.getFood(hit.id);
      await repo.addEntry({ date: day, meal, food, quantity: { mode: "base", amount: g, unit: food.basis } });
    }
    await repo.addWater(day, 200);
    await repo.addWater(day, 330);
  });
}
