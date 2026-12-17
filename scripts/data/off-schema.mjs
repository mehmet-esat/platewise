// Open Food Facts Parquet dışa aktarımının şemasını okur (yalnızca dosya sonundaki üst veri; tamamı indirilmez).
import { DuckDBInstance } from "@duckdb/node-api";
const url = "https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet";
const db = await DuckDBInstance.create(":memory:");
const c = await db.connect();
await c.run("INSTALL httpfs; LOAD httpfs;");
const r = await c.runAndReadAll(`DESCRIBE SELECT * FROM read_parquet('${url}')`);
for (const row of r.getRowObjects()) console.log(row.column_name, "::", String(row.column_type).slice(0, 160));
const m = await c.runAndReadAll(`SELECT count(*) AS n FROM parquet_metadata('${url}')`);
console.log("row groups x cols:", m.getRowObjects()[0].n);
