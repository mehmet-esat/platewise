import { expect, test } from "./base";

test.use({ onboarded: false });

test("ilk açılışta sorular sorulur, plan kaydedilir ve ana sayfaya yansır", async ({ page }) => {
  const now = new Date();
  await page.goto("#/");
  await expect(page.getByRole("heading", { name: "Platewise" })).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: "docs/screenshots/giris-karsilama.png" });
  await page.getByRole("button", { name: "Başlayalım" }).click();
  await expect(page.getByRole("button", { name: "Devam" })).toBeDisabled();
  await page.getByRole("radio", { name: "Erkek" }).click();
  await page.getByRole("button", { name: "Devam" }).click();
  await page.getByLabel("Doğum yılı").fill(String(now.getFullYear() - 30));
  await page.getByLabel("Doğum ayı").selectOption(String(now.getMonth() + 1));
  await expect(page.getByText("30 yaşındasın.")).toBeVisible();
  await page.getByRole("button", { name: "Devam" }).click();
  await page.getByLabel("Boy").fill("180");
  await page.getByLabel("Kilo").fill("84");
  await expect(page.getByText("25,9")).toBeVisible();
  await expect(page.getByText("Fazla kilolu")).toBeVisible();
  await page.getByRole("button", { name: "Devam" }).click();
  await page.getByRole("radio", { name: /Hareketsiz/ }).click();
  await page.getByRole("button", { name: "Devam" }).click();
  await page.getByRole("radio", { name: "Kilo vermek" }).click();
  await expect(page.getByLabel("Hedef kilo")).toHaveValue("79");
  await page.getByRole("radio", { name: "0,5 kg" }).click();
  await page.getByRole("button", { name: "Planımı hesapla" }).click();
  // BMR 10·84 + 6,25·180 − 5·30 + 5 = 1.820; × 1,2 = 2.184; − 550 = 1.634 → 1.630
  await expect(page.getByTestId("plan-kcal")).toContainText("1.630");
  await expect(page.getByText("≈ 71,3 kg")).toBeVisible();
  await expect(page.getByText("59,9–80,7 kg")).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/giris-plan.png", fullPage: true });
  await page.getByRole("button", { name: "Planı kaydet ve başla" }).click();
  await expect(page.locator(".goal-link")).toContainText("Hedef 1.630 kcal");
  await page.reload();
  await expect(page.locator(".goal-link")).toContainText("Hedef 1.630 kcal");
  await page.goto("#/vucut");
  await expect(page.getByText("84 kg").first()).toBeVisible();
});

test("giriş atlanabilir ve Ayarlar'dan yeniden açılır", async ({ page }) => {
  await page.goto("#/");
  await page.getByRole("button", { name: "Atla" }).click();
  await expect(page.locator(".goal-link")).toContainText("Günlük hedefleri ayarla");
  await page.goto("#/ayarlar");
  await page.getByRole("button", { name: "Soruları baştan yanıtla" }).click();
  await expect(page.getByRole("heading", { name: "Platewise" })).toBeVisible();
});
