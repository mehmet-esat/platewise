import { test, expect } from "./base";
import { open, addFood } from "./helpers";

test("besin ara, öğüne ekle, Bugün'de toplamı gör", async ({ page }) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  await open(page, "/");
  const lunch = page.getByRole("region", { name: "Öğle", exact: true });
  await expect(lunch).toContainText(/tavuk/i);
  await expect(lunch).toContainText("168");
});

test("kaydı düzenle, sil ve geri al", async ({ page }) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  await open(page, "/");
  await page.getByRole("region", { name: "Öğle", exact: true }).getByRole("link", { name: /tavuk/i }).click();
  await page.getByLabel("Miktar", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByRole("region", { name: "Öğle", exact: true })).toContainText("224");

  await page.getByRole("region", { name: "Öğle", exact: true }).getByRole("link", { name: /tavuk/i }).click();
  await page.getByRole("button", { name: "Sil", exact: true }).click();
  await expect(page.getByRole("region", { name: "Öğle", exact: true })).not.toContainText("224");
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(page.getByRole("region", { name: "Öğle", exact: true })).toContainText("224");
});

test("etiketten ürün gir, aramada bul", async ({ page }) => {
  await open(page, "/etiket/yeni");
  await page.getByLabel("Ürün adı").fill("Deneme süzme yoğurt");
  await page.getByLabel("Enerji (zorunlu)").fill("95");
  await page.getByLabel("Yağ", { exact: true }).fill("4,5");
  await page.getByLabel("Karbonhidrat", { exact: true }).fill("4");
  await page.getByLabel("Protein", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Etiketi kaydet" }).click();
  await expect(page.getByRole("status").filter({ hasText: /kaydedildi/i })).toBeVisible();
  await open(page, "/ekle");
  await page.locator("#food-search").fill("deneme süzme");
  await expect(page.getByRole("region", { name: "Arama sonuçları" }).locator("a").first()).toContainText("Deneme süzme yoğurt");
});

test("yedeği indir, boş cihaza geri yükle", async ({ page, browser }, info) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  await open(page, "/yedek");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Yedeği indir" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^platewise-yedek-\d{4}-\d{2}-\d{2}\.json$/);
  const file = info.outputPath("yedek.json");
  await dl.saveAs(file);

  const other = await browser.newContext({ locale: "tr-TR", viewport: { width: 390, height: 844 } });
  await other.addInitScript(() => localStorage.setItem("platewise-onboarded", "1"));
  const p2 = await other.newPage();
  await open(p2, "/yedek");
  await p2.locator('input[type="file"]').setInputFiles(file);
  await p2.getByRole("button", { name: "Birleştir", exact: true }).click();
  await expect(p2.getByRole("status").filter({ hasText: /geri yüklendi/i })).toBeVisible();
  await open(p2, "/");
  await expect(p2.getByRole("region", { name: "Öğle", exact: true })).toContainText("168");
  await other.close();
});

test("su ekle ve son kaydı geri al", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("tab", { name: "Su" }).click();
  const water = page.getByRole("region", { name: "Su", exact: true });
  await water.getByRole("button", { name: "200 ml", exact: true }).click();
  await water.getByRole("button", { name: "200 ml", exact: true }).click();
  await expect(water).toContainText("400");
  await water.getByRole("button", { name: "200 ml çıkar" }).click();
  await expect(water).toContainText("200");
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(water).toContainText("400");
});

test("aktivite kaydet, Bugün'de gör", async ({ page }) => {
  await open(page, "/aktivite/yeni");
  await page.getByLabel("Süre", { exact: true }).fill("35");
  await page.getByLabel("Mesafe", { exact: true }).fill("3,2");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /kaydedildi/i })).toBeVisible();
  await open(page, "/");
  await page.getByRole("tab", { name: "Aktivite" }).click();
  await expect(page.getByRole("region", { name: "Aktivite" })).toContainText("35");
});

test("kilo ölçümü ekle", async ({ page }) => {
  await open(page, "/vucut");
  await page.getByLabel("Kilo", { exact: true }).fill("72,5");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.locator("main")).toContainText("72,5");
});

test("tarif oluştur: malzeme ekle, porsiyon değerini gör, kaydet", async ({ page }) => {
  await open(page, "/tarif/yeni");
  await page.getByLabel("Tarif adı (zorunlu)").fill("Deneme mercimek çorbası");
  await page.getByRole("button", { name: "Malzeme ekle" }).click();
  await page.locator("#food-search").fill("mercimek pişmiş");
  await page.getByRole("region", { name: "Arama sonuçları" }).locator("a").first().click();
  await page.getByLabel("Miktar", { exact: true }).fill("400");
  await page.getByRole("button", { name: "Tarife ekle" }).click();
  await expect(page.getByLabel("Tarif adı (zorunlu)")).toHaveValue("Deneme mercimek çorbası");
  await page.getByLabel("Porsiyon sayısı").fill("4");
  await expect(page.locator("main")).toContainText("116"); // 400 g × 116 kcal/100 g ÷ 4
  await page.getByRole("button", { name: "Tarifi kaydet" }).click();
  await open(page, "/tarifler");
  await expect(page.locator("main")).toContainText("Deneme mercimek çorbası");
});

test("5–19 yaş: VKİ yaşa göre persentil ve z-skoruyla gösterilir", async ({ page }) => {
  const y = new Date().getFullYear() - 12;
  await open(page, "/ayarlar");
  await page.getByLabel("Doğum yılı", { exact: true }).fill(String(y));
  await page.getByLabel("Doğum ayı (isteğe bağlı)").fill("1");
  await page.getByLabel("Boy", { exact: true }).fill("150");
  await page.getByRole("radio", { name: "Erkek" }).click();
  await open(page, "/vucut");
  await page.getByLabel("Kilo", { exact: true }).fill("40");
  await page.getByRole("button", { name: "Kaydet", exact: true }).click();
  const card = page.getByRole("region", { name: "Vücut kitle indeksi" });
  await expect(card).toContainText("Yaşa göre persentil");
  await expect(card).toContainText("z-skoru");
  await expect(card).toContainText(/DSÖ: .*aralı/);
  await expect(card).not.toContainText("DSÖ sınıfı:"); // yetişkin sınıflaması yok
  await page.screenshot({ path: "docs/screenshots/vki-genc.png", fullPage: true });
});
