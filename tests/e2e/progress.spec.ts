import { test, expect } from "@playwright/test";
import { open } from "./helpers";

// 90 günlük belirlenimci örnek veriyle İlerleme ve Vücut grafiklerinin görüntüsü (docs/screenshots).
test.use({ viewport: { width: 1280, height: 900 } });

for (const scheme of ["light", "dark"] as const) {
  test(`çok günlük veriyle grafikler (${scheme === "light" ? "açık" : "koyu"})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "/");
    await page.evaluate(async () => {
      const imp = (p: string) => import(/* @vite-ignore */ p);
      const repo = await imp("/src/data/repo.ts");
      const search = await imp("/src/data/search.ts");
      const { db, newId, nowIso } = await imp("/src/data/db.ts");
      const foods = [];
      for (const q of ["yoğurt tam yağlı", "tavuk göğsü çiğ", "pirinç beyaz pişmiş", "elma çiğ", "mercimek pişmiş"]) foods.push(await repo.getFood((await search.searchFoods(q, 1))[0].id));
      const day = (k: number) => new Date(Date.now() - k * 86400_000).toLocaleDateString("sv-SE");
      for (let k = 89; k >= 0; k--) {
        if (k % 7 === 3) continue; // kayıt tutulmayan günler
        for (let j = 0; j < foods.length; j++) {
          const g = 80 + ((k * 37 + j * 53) % 120);
          await repo.addEntry({ date: day(k), meal: ["breakfast", "lunch", "lunch", "snack", "dinner"][j], food: foods[j], quantity: { mode: "base", amount: g, unit: "g" } });
        }
        await repo.addWater(day(k), 1200 + ((k * 91) % 900));
        if (k % 2 === 0) {
          const t = nowIso();
          await db().activities.add({ id: newId(), createdAt: t, updatedAt: t, rev: 1, deletedAt: null, date: day(k), kind: "cardio", exerciseId: "walk", name: "Yürüyüş", durationMin: 25 + (k % 30), distanceKm: 2 + (k % 4), avgHr: null, deviceKcal: null, note: "" });
        }
        if (k % 5 === 0) {
          const t = nowIso();
          await db().body.add({ id: newId(), createdAt: t, updatedAt: t, rev: 1, deletedAt: null, date: day(k), weightKg: 78 - (89 - k) * 0.03 + (k % 3) * 0.2, waistCm: null });
        }
      }
    });
    for (const [path, name] of [["/ilerleme", "ilerleme"], ["/vucut", "vucut"]]) {
      await open(page, path);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `docs/screenshots/cok-gun-${scheme}-${name}.png`, fullPage: true });
    }
    await open(page, "/ilerleme");
    await page.getByRole("radio", { name: "Son 12 ay" }).click();
    await page.waitForTimeout(700);
    await expect(page.locator("main")).toContainText("Enerji");
    await page.screenshot({ path: `docs/screenshots/cok-gun-${scheme}-ilerleme-12ay.png`, fullPage: true });
    await page.getByRole("radio", { name: "Egzersiz" }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `docs/screenshots/cok-gun-${scheme}-egzersiz.png`, fullPage: true });
  });
}
