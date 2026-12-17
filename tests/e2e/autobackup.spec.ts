import { test, expect } from "@playwright/test";
import { open, addFood } from "./helpers";

// Klasör seçme penceresi otomatik testte açılamaz; yerine tarayıcının kendi özel dosya alanından (OPFS)
// bir test klasörü verilir. Gerçek diske hiçbir şey yazılmaz.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Tabak-test-yedek", { create: true });
  });
});

const listBackups = () => async () => {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("Tabak-test-yedek", { create: true });
  const out: { name: string; text: string }[] = [];
  for await (const [name, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries()) out.push({ name, text: await (await h.getFile()).text() });
  return out;
};

test("klasör seçilince ilk yedek yazılır; doğrulanabilir; günde bir kez yinelenir", async ({ page }) => {
  await addFood(page, "tavuk göğsü çiğ", 150);
  await open(page, "/yedek");
  await page.getByRole("button", { name: "Klasör seç" }).click();
  await expect(page.getByRole("status").filter({ hasText: "klasörüne ilk yedek yazıldı" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Tabak-test-yedek");

  const files = await page.evaluate(listBackups());
  expect(files).toHaveLength(1);
  expect(files[0].name).toMatch(/^tabak-yedek-\d{4}-\d{2}-\d{2}\.json$/);
  const ok = await page.evaluate(async (text) => {
    const { verifyBackup } = await import(/* @vite-ignore */ "/src/data/backup.ts");
    const v = await verifyBackup(text);
    return v.ok && v.backup.data.entries.length;
  }, files[0].text);
  expect(ok).toBe(1);

  // Aynı gün yeniden açılış: ikinci yedek yazılmaz
  const second = await page.evaluate(async () => (await import(/* @vite-ignore */ "/src/data/autobackup.ts")).runAutoBackup());
  expect(second).toBe("skipped");

  // Kapatınca klasör unutulur, klasördeki dosyaya dokunulmaz
  await page.getByRole("button", { name: "Kapat", exact: true }).click();
  await expect(page.getByRole("button", { name: "Klasör seç" })).toBeVisible();
  expect(await page.evaluate(listBackups())).toHaveLength(1);
});
