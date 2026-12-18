import { test, expect } from "./base";
import AxeBuilder from "@axe-core/playwright";
import { open, seed } from "./helpers";

const ROUTES = ["/", "/ekle", "/gecmis", "/menu", "/ayarlar", "/yedek", "/tarifler", "/tarif/yeni", "/aktivite", "/aktivite/yeni", "/ilerleme", "/vucut", "/etiket/yeni", "/barkod", "/baslangic"];
const SIZES = [
  { w: 360, h: 780 },
  { w: 768, h: 1024 },
  { w: 1440, h: 900 },
];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme === "light" ? "açık" : "koyu"} tema`, () => {
    test.use({ colorScheme: scheme });
    for (const s of SIZES) {
      test(`${s.w} px: taşma yok, erişilebilirlik ihlali yok`, async ({ page }) => {
        await page.setViewportSize({ width: s.w, height: s.h });
        await open(page, "/");
        await seed(page);
        const problems: string[] = [];
        for (const r of ROUTES) {
          await open(page, r);
          await page.waitForTimeout(400);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 1) problems.push(`${r}: yatay taşma ${overflow}px`);
          const axe = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
          for (const v of axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical"))
            problems.push(`${r}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`);
          await page.screenshot({ path: `docs/screenshots/${scheme}-${s.w}${r.replace(/\//g, "_") || "_"}.png`, fullPage: true });
        }
        expect(problems, problems.join("\n")).toEqual([]);
      });
    }
  });
}
