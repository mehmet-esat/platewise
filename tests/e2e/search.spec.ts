import { expect, test } from "@playwright/test";
import { open } from "./helpers";

for (const theme of ["light", "dark"] as const) {
  test(`Genel arama ve bağlama göre çeviri · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await open(page, "/ekle");
    const input = page.locator("#food-search");
    const first = page.getByRole("region", { name: "Arama sonuçları" }).locator("a").first();
    for (const [query, name] of [
      ["sut", "Süt, tam yağlı"], ["peynir", "Peynir, beyaz (feta)"],
      ["yumurta", "Yumurta, bütün, çiğ"], ["ekmek", "Ekmek, beyaz"],
      ["suşi rulosu somon", "Suşi rulosu, somon"], ["pumpernickel", "koyu çavdarlı"],
    ]) {
      await input.fill(query);
      await expect(first).toContainText(name, { timeout: 15000 });
      await expect(first).toHaveAttribute("href", /usda-/);
      if (query === "sut" || query.startsWith("suşi")) {
        await page.screenshot({ path: `docs/screenshots/${theme}-arama-${query.split(" ")[0]}.png` });
      }
    }
  });
}
