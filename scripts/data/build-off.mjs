// Open Food Facts Türkiye alt kümesi → uygulama veri paketi (off-tr).
// Girdi: data-raw/off/off-tr.json (scripts/data/off-extract.mjs, resmi Parquet dışa aktarımından).
// Lisans: veritabanı ODbL, tekil içerik DbCL, fotoğraflar CC BY-SA. Uygulamada tıklanabilir atıf verilir.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { atwaterKcal, kcalFromKj } from "../../src/core/nutrition/calc.ts";
import { parseServing, validatePer100 } from "../../src/core/nutrition/validate.ts";
import { ROOT, diffFoods, packValues, readPreviousFoods, writeChangeReport, writeManifest, writePackage } from "./common.mjs";

const rows = JSON.parse(readFileSync(join(ROOT, "data-raw", "off", "off-tr.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(ROOT, "data-raw", "off", "off-tr.meta.json"), "utf8"));
const now = Date.now();
const MONTH = 30.44 * 86400_000;

const nameOf = (row) => {
  const list = row.product_name ?? [];
  const pick = list.find((p) => p.lang === "tr" && p.text?.trim()) ?? list.find((p) => p.lang === "main" && p.text?.trim()) ?? list.find((p) => p.text?.trim());
  return pick?.text?.trim().replace(/\s+/g, " ") ?? null;
};

function imagePath(code) {
  if (code.length <= 8) return code;
  const c = code.padStart(13, "0");
  return `${c.slice(0, 3)}/${c.slice(3, 6)}/${c.slice(6, 9)}/${c.slice(9)}`;
}

function labelImage(row) {
  const imgs = row.nutrition_images ?? [];
  const img = imgs.find((i) => i.key === "nutrition_tr") ?? imgs.find((i) => i.key === "nutrition") ?? imgs[0];
  if (!img || img.rev == null) return null;
  return `https://images.openfoodfacts.org/images/products/${imagePath(row.code)}/${img.key}.${img.rev}.400.jpg`;
}

// Ön yüz fotoğrafı: Türkçesi, yoksa İngilizcesi, yoksa ilki. Pakette "tr.14" gibi saklanır (front_tr.14.200.jpg).
function frontImage(row) {
  const imgs = row.front_images ?? [];
  const img = imgs.find((i) => i.key === "front_tr") ?? imgs.find((i) => i.key === "front_en") ?? imgs[0];
  if (!img || img.rev == null) return null;
  return `${img.key.replace(/^front_?/, "") || "tr"}.${img.rev}`;
}

function basisOf(row) {
  const u = String(row.product_quantity_unit ?? "").toLowerCase();
  if (["ml", "cl", "l", "dl"].includes(u)) return "ml";
  if (["g", "kg", "mg"].includes(u)) return "g";
  const q = String(row.quantity ?? "").toLowerCase();
  if (/\d\s*(ml|cl|lt|l)\b/.test(q)) return "ml";
  return "g";
}

const stats = { total: rows.length, kept: 0, rejected: [], flagged: {}, missing: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, satFat: 0, salt: 0 }, withImage: 0, atwater: [], basisMl: 0, noName: 0, conflicts: 0 };
const foods = [];
const seen = new Map();

for (const row of rows) {
  const name = nameOf(row);
  if (!name) {
    stats.rejected.push({ id: row.code, name: "(adsız)", reasons: ["Ürün adı yok."] });
    stats.noName++;
    continue;
  }
  const nm = new Map((row.nutriments ?? []).map((n) => [n.name, n]));
  const v100 = (k) => {
    const x = nm.get(k)?.["100g"];
    return typeof x === "number" && Number.isFinite(x) ? x : null;
  };
  let kcal = v100("energy-kcal");
  let energyBasis;
  if (kcal == null && v100("energy-kj") != null) {
    kcal = kcalFromKj(v100("energy-kj"));
    energyBasis = "kJ → kcal (÷4,184)";
  }
  const sodium = v100("sodium");
  const per100 = {
    kcal,
    protein: v100("proteins"),
    carbs: v100("carbohydrates"),
    fat: v100("fat"),
    fiber: v100("fiber"),
    sugar: v100("sugars"),
    satFat: v100("saturated-fat"),
    salt: v100("salt") ?? (sodium == null ? null : sodium * 2.5),
  };
  const alcohol = v100("alcohol") ?? 0;
  const issues = [];
  const v = validatePer100(per100, alcohol);
  if (!v.ok) {
    stats.rejected.push({ id: row.code, name, reasons: v.errors });
    continue;
  }
  let energyCalculated = false;
  if (per100.kcal == null) {
    const a = atwaterKcal(per100, alcohol);
    if (a == null) {
      stats.rejected.push({ id: row.code, name, reasons: ["Enerji yok ve makrolardan hesaplanamıyor."] });
      continue;
    }
    per100.kcal = a;
    energyCalculated = true;
  }
  issues.push(...v.flags);
  if (row.nutrition_data_per === "serving") issues.push("off_serving_based");
  const lmMs = row.last_modified_t ? Number(row.last_modified_t) * 1000 : null;
  if (lmMs && now - lmMs > 24 * MONTH) issues.push("off_old");
  const basis = basisOf(row);
  if (basis === "ml") stats.basisMl++;
  const rec = {
    i: row.code,
    n: name,
    st: "packaged",
    ba: basis,
    v: packValues(per100),
  };
  const brand = String(row.brands ?? "").split(",")[0]?.trim();
  if (brand) rec.b = brand;
  rec.bc = row.code;
  const sv = parseServing(row.serving_size);
  if (sv && sv.unit === basis && sv.amount > 0 && sv.amount <= 5000) rec.sv = [[sv.label, Math.round(sv.amount * 100) / 100]];
  const pq = Number(row.product_quantity);
  const pu = String(row.product_quantity_unit ?? "").toLowerCase();
  const pkUnit = ["ml", "cl", "l", "dl"].includes(pu) ? "ml" : ["g", "kg", "mg"].includes(pu) ? "g" : null;
  if (pq > 0 && pkUnit === basis && pq <= 20000) rec.pk = Math.round(pq * 100) / 100;
  if (lmMs) rec.lm = new Date(lmMs).toISOString().slice(0, 10);
  const img = labelImage(row);
  if (img) {
    rec.img = img;
    stats.withImage++;
  }
  const fi = frontImage(row);
  if (fi) {
    rec.fi = fi;
    stats.withFront = (stats.withFront ?? 0) + 1;
  }
  if (energyBasis) rec.eb = energyBasis;
  if (energyCalculated) rec.ec = 1;
  if (alcohol) rec.al = alcohol;
  if (issues.length) rec.x = [...new Set(issues)];
  const cat = (row.categories_tags ?? []).find((c) => c.startsWith("en:"));
  if (cat) rec.c = cat.slice(3).replace(/-/g, " ");
  if (seen.has(row.code)) {
    stats.conflicts++;
    continue;
  }
  seen.set(row.code, true);
  for (const k of Object.keys(stats.missing)) if (per100[k] == null) stats.missing[k]++;
  for (const x of issues) stats.flagged[x] = (stats.flagged[x] ?? 0) + 1;
  if (v.atwaterDeviationPct != null) stats.atwater.push(v.atwaterDeviationPct);
  foods.push(rec);
}
stats.kept = foods.length;

const prev = readPreviousFoods("off-tr");
const diff = diffFoods(prev, foods);
const reportPath = writeChangeReport("off-tr", meta.extractedAt.slice(0, 10), diff);
const entry = writePackage(
  {
    dataset: "off-tr",
    title: "Open Food Facts — Türkiye'de satılan ürünler",
    sourceVersion: meta.extractedAt.slice(0, 10),
    sourceUrl: meta.source,
    retrievedAt: meta.extractedAt,
    rejected: stats.rejected.length,
    flagged: Object.values(stats.flagged).reduce((a, b) => a + b, 0),
    translated: null,
    note: "Gönüllülerce girilmiş topluluk verisi; etiketle karşılaştırın.",
    changeReport: reportPath.slice(ROOT.length + 1).replaceAll("\\", "/"),
    changes: diff ? { added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length } : null,
    license: "ODbL 1.0 (veritabanı), DbCL 1.0 (içerik), CC BY-SA 3.0 (fotoğraflar)",
    licenseUrl: "https://world.openfoodfacts.org/terms-of-use",
    attribution: "Open Food Facts katkıcıları — openfoodfacts.org",
    publisher: "Open Food Facts",
  },
  foods,
);
writeManifest([entry]);
writeFileSync(join(ROOT, "data-raw", "off-quality.json"), JSON.stringify(stats));
console.log(`off-tr: ${foods.length}/${rows.length} ürün, ${stats.rejected.length} reddedildi, ${stats.withImage} etiket, ${stats.withFront ?? 0} ön yüz fotoğraflı, ${stats.basisMl} ml bazlı, ${(entry.bytes / 1e6).toFixed(2)} MB`);
