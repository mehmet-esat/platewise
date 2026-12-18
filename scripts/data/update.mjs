// Veri paketlerini yeniden üretir ve değişiklik raporlarını yazar (docs/data-reports/).
// Kullanım: npm run data:update            → mevcut ham verilerden USDA + OFF paketleri
//           npm run data:update -- --off   → önce OFF Türkiye alt kümesini yeniden indirir (internet, hesap gerekmez)
// USDA dışa aktarımları elle indirilir (fdc.nal.usda.gov/download-datasets), data-raw/usda/ altına açılır.
import { execFileSync } from "node:child_process";
const run = (f, args = []) => execFileSync(process.execPath, [f, ...args], { stdio: "inherit" });
if (process.argv.includes("--off")) run("scripts/data/off-extract.mjs");
run("scripts/data/build-usda.mjs");
run("scripts/data/build-off.mjs");
// Yemekler USDA paketlerinden hesaplandığı için onlardan sonra üretilir.
run("scripts/data/build-dishes.mjs");
run("scripts/data/quality-report.mjs");
console.log("Paketler güncellendi. Değişiklikler: docs/data-reports/, kalite özeti: docs/data-quality.md");
