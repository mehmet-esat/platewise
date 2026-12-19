import { test, expect } from "./base";
import { open } from "./helpers";

test("renk teması seçilir, uygulanır ve yeniden açılışta korunur", async ({ page }) => {
  await open(page, "/ayarlar");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-palette", "mavi");
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--h").trim());
  await page.getByRole("radiogroup", { name: "Renk" }).getByRole("radio", { name: "Zümrüt" }).click();
  await expect(html).toHaveAttribute("data-palette", "zumrut");
  await expect(page.getByRole("radio", { name: "Zümrüt" })).toHaveAttribute("aria-checked", "true");
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--h").trim());
  expect(after).not.toBe(before);
  await page.getByRole("radiogroup", { name: "Tema" }).getByRole("radio", { name: "Koyu" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "zumrut");
  await expect(html).toHaveAttribute("data-theme", "dark");
});
