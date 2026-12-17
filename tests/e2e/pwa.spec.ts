import { test, expect } from "@playwright/test";

// Üretim derlemesi gerekir: npm run build && npm run preview (4173). Sunucu yoksa test atlanır.
test.use({ baseURL: "http://localhost:4173/" });

test("kurulduktan sonra çevrimdışı açılır ve arama çalışır", async ({ page, context, request }) => {
  const up = await request.get("http://localhost:4173/").then((r) => r.ok()).catch(() => false);
  test.skip(!up, "Önizleme sunucusu çalışmıyor (npm run preview)");
  await page.goto("./");
  await expect(page.locator("main")).toBeVisible({ timeout: 20_000 });
  // Service worker tüm dosyaları önbelleğe alıp sayfayı denetleyene kadar bekle
  await page.waitForFunction(async () => {
    const r = await navigator.serviceWorker.ready;
    return !!r.active && !!navigator.serviceWorker.controller;
  }, null, { timeout: 30_000 }).catch(async () => { await page.reload(); });
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length >= 20, null, { timeout: 60_000 });

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("main")).toBeVisible({ timeout: 20_000 });
  await page.goto("./#/ekle");
  await page.locator("#food-search").fill("tavuk göğsü çiğ");
  await expect(page.getByRole("region", { name: "Arama sonuçları" }).locator("a").first()).toContainText(/tavuk/i, { timeout: 20_000 });
  await context.setOffline(false);
});

test("manifest kurulabilir bilgileri içerir", async ({ request }) => {
  const r = await request.get("http://localhost:4173/manifest.webmanifest").catch(() => null);
  test.skip(!r || !r.ok(), "Önizleme sunucusu çalışmıyor");
  const m = await r!.json();
  expect(m).toMatchObject({ name: expect.any(String), lang: "tr", display: "standalone" });
  expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
});
