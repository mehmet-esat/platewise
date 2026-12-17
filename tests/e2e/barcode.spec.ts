import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { open } from "./helpers";

// Sahte kamera: Chromium tests/e2e/fixtures/barcode.mjpeg dosyasını kamera görüntüsü olarak verir
// (üretmek için: node scripts/make-barcode-fixture.mjs 8690504014201).
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${resolve("tests/e2e/fixtures/barcode.mjpeg")}`] },
});

test("kamerayla barkod okunur, Türkiye paketindeki ürün açılır", async ({ page }) => {
  await open(page, "/barkod");
  await page.getByRole("button", { name: "Kamerayı aç" }).click();
  await expect(page).toHaveURL(/#\/besin\/off-tr%3A8690504014201/, { timeout: 20_000 });
  await expect(page.locator("main")).toContainText(/Biskrem/i);
});

test("elle girilen geçersiz barkod açıklamayla reddedilir", async ({ page }) => {
  await open(page, "/barkod");
  await page.getByLabel(/Barkodu elle yaz/i).fill("8690504014202");
  await page.getByRole("button", { name: "Ara" }).click();
  await expect(page.getByRole("alert")).toContainText(/kontrol hanesi|geçersiz/i);
});
