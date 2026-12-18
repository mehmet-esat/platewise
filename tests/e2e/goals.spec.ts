import { expect, test } from "./base";
import { open } from "./helpers";

test("profil, ölçüm ve hedeften günlük kalori; elle referans", async ({ page }) => {
  const now = new Date();
  await open(page, "/ayarlar");
  await page.getByLabel("Enerji", { exact: true }).fill("2100");
  await page.getByLabel("Doğum yılı").fill(String(now.getFullYear() - 22));
  await page.getByLabel("Doğum ayı").fill(String(now.getMonth() + 1));
  await page.getByLabel("Boy", { exact: true }).fill("165");
  await page.getByRole("radio", { name: "Kadın" }).click();
  await page.getByLabel("Hareket düzeyi").selectOption("low");
  await expect(page.getByTestId("estimated-kcal")).toHaveCount(0);
  await page.getByText("Kilo ölçümü ekle").click();
  await page.getByLabel("Kilo", { exact: true }).fill("63");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByText("Ölçü kaydedildi.")).toBeVisible();
  await expect(page).toHaveURL(/#\/ayarlar$/);
  // Mifflin-St Jeor: 10·63 + 6,25·165 − 5·22 − 161 = 1.390 kcal × 1,375 ≈ 1.910 kcal (koruma)
  await expect(page.getByTestId("estimated-kcal")).toContainText("1.910");
  await page.getByLabel("Hedef", { exact: true }).selectOption("lose");
  await page.getByLabel("Hedef kilo").fill("58");
  // Haftada 0,5 kg: günde 550 kcal açık → 1.360 kcal
  await expect(page.getByTestId("estimated-kcal")).toContainText("1.360");
  await page.screenshot({ path: "docs/screenshots/gunluk-hedefler.png", fullPage: true });
  await open(page, "/");
  await expect(page.locator(".goal-link")).toContainText("Hedef 1.360 kcal");
  await expect(page.getByLabel("Makrolar")).toContainText("113 g");
  await page.getByRole("button", { name: /Sonraki özeti göster/ }).click();
  await expect(page.getByText("İçilen su")).toBeVisible();
  await expect(page.locator(".goal-link")).toContainText("İçme suyu");
  await page.getByRole("button", { name: /Sonraki özeti göster/ }).click();
  await expect(page.locator(".goal-link")).toContainText("Aktivite");
  await page.getByRole("link", { name: "Günlük hedefler ve ayarlar" }).click();
  await page.getByLabel("Boy", { exact: true }).fill("300");
  await expect(page.getByTestId("estimated-kcal")).toHaveCount(0);
  await page.getByLabel("Boy", { exact: true }).fill("165");
  await expect(page.getByTestId("estimated-kcal")).toContainText("1.360");
  await page.getByLabel("Hareket düzeyi").selectOption("");
  await open(page, "/");
  await expect(page.getByText(/Günlük referans/)).toContainText("2.100");
});

test("eski yedekten gelen bozuk referanslar Bugün ekranını bozmaz", async ({ page }) => {
  await open(page, "/");
  await page.evaluate(async () => {
    const { db } = await import(/* @vite-ignore */ "/src/data/db.ts");
    await db().settings.bulkPut([{ key: "refProtein", value: "60" }, { key: "refKcal", value: -10 }]);
  });
  await page.reload();
  await expect(page.getByLabel("Makrolar")).toBeVisible();
  await expect(page.locator(".goal-link")).toContainText("Günlük hedefleri ayarla");
});

test("mobil ekleme menüsü açılır ve seçilen yöntem çalışır", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await page.getByRole("menuitem", { name: "Besin ara" }).waitFor();
  await page.waitForTimeout(440);
  await page.screenshot({ path: "docs/screenshots/ekleme-menusu.png" });
  await page.getByRole("menuitem", { name: "Besin ara" }).click();
  await expect(page.locator("#food-search")).toBeVisible();
});
