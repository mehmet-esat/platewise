// USDA FoodData Central (Foundation, SR Legacy, FNDDS) → uygulama veri paketleri.
// Girdi: data-raw/usda/ altındaki resmi JSON dışa aktarımları (scripts/data/update.mjs indirir).
// Kurallar: kcal kaynakta varsa aynen alınır; karbonhidrat lif hariç tanıma çevrilir (toplam − lif);
// eksik değer null kalır; §2.4 doğrulamasını geçemeyen kayıt reddedilir ve raporlanır.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { availableCarbsFromTotal, kcalFromKj, atwaterKcal, saltFromSodiumMg } from "../../src/core/nutrition/calc.ts";
import { validatePer100 } from "../../src/core/nutrition/validate.ts";
import { ROOT, diffFoods, packValues, readPreviousFoods, writeChangeReport, writeManifest, writePackage } from "./common.mjs";
import { translatePortion, translateUsdaName } from "./tr-names.mjs";
import { POPULAR } from "./popular.mjs";

const RAW = join(ROOT, "data-raw", "usda");

const DATASETS = [
  {
    dataset: "usda-foundation",
    prefix: "FoodData_Central_foundation_food_json_",
    key: "FoundationFoods",
    title: "USDA FoodData Central — Foundation Foods",
    note: null,
    issue: null,
  },
  {
    dataset: "usda-srlegacy",
    prefix: "FoodData_Central_sr_legacy_food_json_",
    key: "SRLegacyFoods",
    title: "USDA FoodData Central — SR Legacy",
    note: "2018, güncellenmeyen referans",
    issue: "srlegacy",
  },
  {
    dataset: "usda-fndds",
    prefix: "FoodData_Central_survey_food_json_",
    key: "SurveyFoods",
    title: "USDA FoodData Central — FNDDS (Survey Foods)",
    note: "ABD tarifine göre",
    issue: "fndds",
  },
];

const LICENSE = {
  license: "CC0 1.0 (kamu malı)",
  licenseUrl: "https://fdc.nal.usda.gov/api-guide",
  attribution: "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov",
  publisher: "USDA Agricultural Research Service",
};

const COOKED = /\b(cooked|boiled|roasted|baked|fried|grilled|broiled|braised|stewed|steamed|simmered|microwaved|toasted|sauteed|poached|scrambled|pan-fried|stir-fried|heated|rotisserie)\b/i;

function stateOf(desc, dataset) {
  const d = desc.toLowerCase();
  if (/\braw\b/.test(d) && !COOKED.test(d)) return "raw";
  if (COOKED.test(d)) return "cooked";
  if (/\b(dry|dried|dehydrated|powder|powdered)\b/.test(d)) return "dry";
  if (dataset === "usda-fndds") return "prepared";
  return "prepared";
}

function nutrientMap(food) {
  const m = new Map();
  for (const n of food.foodNutrients ?? []) {
    const num = n.nutrient?.number;
    if (num && typeof n.amount === "number") m.set(num, { amount: n.amount, unit: n.nutrient.unitName });
  }
  return m;
}

const g = (m, num) => {
  const v = m.get(num);
  if (!v) return null;
  if (v.unit === "mg") return v.amount / 1000;
  if (v.unit === "µg" || v.unit === "ug") return v.amount / 1e6;
  return v.amount;
};

function energy(m) {
  if (m.has("208")) return { kcal: m.get("208").amount, basis: "Energy (kcal)" };
  if (m.has("958")) return { kcal: m.get("958").amount, basis: "Energy (Atwater Specific Factors)" };
  if (m.has("957")) return { kcal: m.get("957").amount, basis: "Energy (Atwater General Factors)" };
  if (m.has("268")) return { kcal: kcalFromKj(m.get("268").amount), basis: "Energy (kJ → kcal, ÷4,184)" };
  return { kcal: null, basis: null };
}

function servingsOf(food, dataset) {
  const out = [];
  for (const p of food.foodPortions ?? []) {
    const grams = p.gramWeight;
    if (!(grams > 0)) continue;
    let label;
    if (dataset === "usda-fndds") {
      label = p.portionDescription;
      if (!label || /quantity not specified/i.test(label)) continue;
    } else {
      const unit = p.measureUnit?.name && p.measureUnit.name !== "undetermined" ? p.measureUnit.name : "";
      const amount = p.amount ?? p.value ?? 1;
      label = [amount, unit, p.modifier].filter((x) => x !== undefined && x !== null && x !== "").join(" ");
      if (/^\d+$/.test(String(p.modifier ?? "")) && !unit) continue;
    }
    out.push([translatePortion(label), Math.round(grams * 100) / 100]);
    if (out.length >= 8) break;
  }
  return out;
}

const report = { generatedAt: new Date().toISOString(), datasets: [] };
const manifestEntries = [];

for (const ds of DATASETS) {
  const dir = readdirSync(RAW, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.startsWith(ds.prefix)).map((e) => e.name).sort().at(-1);
  if (!dir) throw new Error(`${ds.dataset}: ham veri bulunamadı (${ds.prefix}*). Önce npm run data:update çalıştırın.`);
  const version = dir.slice(ds.prefix.length);
  const jsonFile = readdirSync(join(RAW, dir)).find((f) => f.endsWith(".json"));
  const raw = JSON.parse(readFileSync(join(RAW, dir, jsonFile), "utf8"))[ds.key];
  const zipStat = readdirSync(RAW).find((f) => f === `${dir}.zip`);
  const stats = { dataset: ds.dataset, total: raw.length, kept: 0, rejected: [], flagged: {}, missing: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, satFat: 0, salt: 0 }, translated: 0, atwater: [] };
  const foods = [];
  for (const f of raw) {
    const m = nutrientMap(f);
    const e = energy(m);
    const total = g(m, "205");
    const fiber = g(m, "291");
    const summation = g(m, "205.2");
    let carbs = availableCarbsFromTotal(total, fiber);
    const issues = [];
    if (total == null && summation != null) carbs = summation;
    else if (carbs == null && total != null) issues.push("no_fiber_carbs");
    const sodiumG = g(m, "307");
    const per100 = {
      kcal: e.kcal,
      protein: g(m, "203"),
      carbs,
      fat: g(m, "204"),
      fiber,
      sugar: g(m, "269") ?? g(m, "269.3"),
      satFat: g(m, "606"),
      salt: sodiumG == null ? null : saltFromSodiumMg(sodiumG * 1000),
    };
    const alcohol = g(m, "221") ?? 0;
    let energyCalculated = false;
    if (per100.kcal == null) {
      const a = atwaterKcal(per100, alcohol);
      if (a != null) {
        per100.kcal = a;
        energyCalculated = true;
      }
    }
    const v = validatePer100({ ...per100, kcal: energyCalculated ? null : per100.kcal }, alcohol);
    if (!v.ok) {
      stats.rejected.push({ id: f.fdcId, name: f.description, reasons: v.errors });
      continue;
    }
    for (const fl of v.flags) issues.push(fl);
    if (ds.issue) issues.push(ds.issue);
    for (const k of Object.keys(stats.missing)) if (per100[k] == null) stats.missing[k]++;
    for (const x of issues) stats.flagged[x] = (stats.flagged[x] ?? 0) + 1;
    if (v.atwaterDeviationPct != null) stats.atwater.push(v.atwaterDeviationPct);
    const tr = translateUsdaName(f.description);
    if (tr.name) stats.translated++;
    const rec = {
      i: String(f.fdcId),
      n: tr.name,
      e: f.description,
      c: f.foodCategory?.description ?? f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? undefined,
      st: stateOf(f.description, ds.dataset),
      ba: "g",
      v: packValues(per100),
    };
    const popular = POPULAR[ds.dataset];
    if (Object.hasOwn(popular, f.description) && tr.name && per100.kcal != null) rec.pop = popular[f.description];
    if (total != null && total !== per100.carbs) rec.ct = Math.round(total * 1000) / 1000;
    const sv = servingsOf(f, ds.dataset);
    if (sv.length) rec.sv = sv;
    if (issues.length) rec.x = [...new Set(issues)];
    if (e.basis && e.basis !== "Energy (kcal)") rec.eb = e.basis;
    if (energyCalculated) rec.ec = 1;
    if (!tr.name && tr.keywords.length) rec.w = tr.keywords.join(" ");
    if (f.publicationDate) rec.lm = new Date(f.publicationDate).toISOString().slice(0, 10);
    if (alcohol) rec.al = alcohol;
    foods.push(rec);
  }
  stats.kept = foods.length;
  const prev = readPreviousFoods(ds.dataset);
  const diff = diffFoods(prev, foods);
  const reportPath = writeChangeReport(ds.dataset, version, diff);
  const entry = writePackage(
    {
      dataset: ds.dataset,
      title: ds.title,
      sourceVersion: version,
      sourceUrl: `https://fdc.nal.usda.gov/fdc-datasets/${dir}.zip`,
      retrievedAt: new Date().toISOString(),
      rejected: stats.rejected.length,
      flagged: Object.values(stats.flagged).reduce((a, b) => a + b, 0),
      translated: stats.translated,
      note: ds.note,
      changeReport: reportPath.slice(ROOT.length + 1).replaceAll("\\", "/"),
      changes: diff ? { added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length } : null,
      ...LICENSE,
    },
    foods,
  );
  manifestEntries.push(entry);
  report.datasets.push(stats);
  console.log(`${ds.dataset} ${version}: ${foods.length}/${raw.length} kayıt, ${stats.rejected.length} reddedildi, ${stats.translated} Türkçe ad, ${(entry.bytes / 1e6).toFixed(2)} MB${zipStat ? "" : " (zip yok)"}`);
}

writeManifest(manifestEntries);
mkdirSync(join(ROOT, "data-raw"), { recursive: true });
writeFileSync(join(ROOT, "data-raw", "usda-quality.json"), JSON.stringify(report));
