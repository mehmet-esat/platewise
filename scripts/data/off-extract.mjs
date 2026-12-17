// Open Food Facts Türkiye alt kümesi: Hugging Face'teki resmi Parquet dışa aktarımından DuckDB ile
// yalnızca gereken sütunlar ve Türkiye'de satılan, besin değerleri "tamamlandı" işaretli ürünler okunur.
// Çıktı: data-raw/off/off-tr.json (ham satırlar) + data-raw/off/off-tr.meta.json
import { DuckDBInstance } from "@duckdb/node-api";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const official = "https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet";
// Hugging Face her aralık isteğini ayrı sayar ve sınırlar: yönlendirilen CDN adresi bir kez çözülür (bir saat geçerli).
async function resolveCdn() {
  const r = await fetch(official, { method: "HEAD", redirect: "manual" });
  const loc = r.headers.get("location");
  if (!loc) throw new Error(`Yönlendirme alınamadı (HTTP ${r.status})`);
  // DuckDB "*" karakterini dosya kalıbı sanıyor; imzalı adresteki "*" yüzde kodlanır
  return new URL(loc, official).href.replaceAll("*", "%2A");
}
const url = existsSync("data-raw/off/resolved-url.txt") && process.argv.includes("--cached-url")
  ? readFileSync("data-raw/off/resolved-url.txt", "utf8").trim().replaceAll("*", "%2A")
  : await resolveCdn();
const t0 = Date.now();
const db = await DuckDBInstance.create(":memory:");
const c = await db.connect();
await c.run("INSTALL httpfs; LOAD httpfs; SET enable_progress_bar=false;");
const sql = `
SELECT code, product_name, brands, nutrition_data_per, serving_size, serving_quantity, quantity,
       product_quantity, product_quantity_unit, last_modified_t, categories_tags, data_quality_errors_tags,
       list_filter(images, lambda x: x.key LIKE 'nutrition%') AS nutrition_images,
       list_filter(nutriments, lambda x: x.name IN ('energy-kcal','energy-kj','energy','proteins','carbohydrates',
         'fat','fiber','sugars','saturated-fat','salt','sodium','alcohol')) AS nutriments
FROM read_parquet('${url}')
WHERE list_contains(countries_tags, 'en:turkey')
  AND list_contains(states_tags, 'en:nutrition-facts-completed')
  AND coalesce(obsolete, false) = false`;
const r = await c.runAndReadAll(sql);
const rows = r.getRowObjectsJson();
writeFileSync("data-raw/off/off-tr.json", JSON.stringify(rows));
const meta = { source: official, extractedAt: new Date().toISOString(), rows: rows.length, seconds: Math.round((Date.now() - t0) / 1000) };
writeFileSync("data-raw/off/off-tr.meta.json", JSON.stringify(meta, null, 2));
console.log(JSON.stringify(meta));
