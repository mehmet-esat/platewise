// Kaynak karşılaştırması: paketlerden rastgele (sabit tohumlu) kayıtları kaynağın kendisiyle bağımsız olarak karşılaştırır.
// USDA: ham FDC JSON dosyası (kaynak) yeniden okunur; OFF: canlı API (dakikada ≤15 istek, kişisel veri yok).
// Çıktı: docs/data-verification.md. Kullanım: node scripts/data/verify-sample.mjs [--off]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
let seed = 20261217;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (arr, n) => { const a = [...arr], out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "satFat", "salt"];
const close = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005));
const rows = [], issues = [];
const SETS = [["usda-foundation", "foundation", "FoundationFoods", 20], ["usda-srlegacy", "sr_legacy", "SRLegacyFoods", 20], ["usda-fndds", "survey", "SurveyFoods", 10]];
for (const [ds, dir, key, n] of SETS) {
  const d = readdirSync("data-raw/usda").find((x) => x.includes(dir) && !x.endsWith(".zip"));
  const raw = JSON.parse(readFileSync(`data-raw/usda/${d}/${readdirSync(`data-raw/usda/${d}`)[0]}`, "utf8"))[key];
  const byId = new Map(raw.map((f) => [String(f.fdcId), f]));
  const pack = JSON.parse(readFileSync(`public/data/${ds}.json`, "utf8")).foods;
  for (const p of pick(pack, n)) {
    const f = byId.get(p.i);
    const num = (k) => f.foodNutrients.find((x) => x.nutrient?.number === k && typeof x.amount === "number")?.amount ?? null;
    const fiber = num("291"), total = num("205") ?? num("205.2");
    const src = {
      kcal: num("208") ?? num("958") ?? num("957") ?? (num("268") != null ? num("268") / 4.184 : null),
      protein: num("203"), fat: num("204"), fiber,
      carbs: total === 0 ? 0 : total != null && fiber != null ? Math.max(0, total - fiber) : null,
      sugar: num("269") ?? num("269.3"), satFat: num("606"), salt: num("307") != null ? (num("307") * 2.5) / 1000 : null,
    };
    const ours = Object.fromEntries(KEYS.map((k, i) => [k, p.v[i]]));
    const diff = KEYS.filter((k) => !(p.ec && k === "kcal") && !close(ours[k], src[k] == null ? null : Math.round(src[k] * 1000) / 1000));
    rows.push([ds, p.i, f.description, diff.length ? "uyuşmazlık" : "aynı"]);
    for (const k of diff) issues.push(`${ds}:${p.i} ${k}: paket ${ours[k]} · kaynak ${src[k]}`);
  }
}
if (process.argv.includes("--off")) {
  const pack = JSON.parse(readFileSync("public/data/off-tr.json", "utf8")).foods;
  for (const p of pick(pack, 10)) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${p.i}.json?fields=product_name,nutriments,last_modified_t`, { headers: { "User-Agent": "Tabak/0.1 (yerel gelistirme)" } }).then((r) => r.json());
    const nm = r.product?.nutriments ?? {};
    const src = { kcal: nm["energy-kcal_100g"] ?? null, protein: nm.proteins_100g ?? null, fat: nm.fat_100g ?? null, salt: nm.salt_100g ?? null };
    const ours = { kcal: p.v[0], protein: p.v[1], fat: p.v[3], salt: p.v[7] };
    const diff = Object.keys(src).filter((k) => src[k] != null && !close(ours[k], src[k]));
    rows.push(["off-tr (canlı)", p.i, p.n, !r.product ? "artık yok" : diff.length ? "OFF'te değişmiş" : "aynı"]);
    for (const k of diff) issues.push(`off-tr:${p.i} ${k}: paket ${ours[k]} · OFF şimdi ${src[k]} (dışa aktarımdan sonra düzenlenmiş olabilir)`);
    await new Promise((s) => setTimeout(s, 4500));
  }
}
const same = rows.filter((r) => r[3] === "aynı").length;
const md = ["# Kaynak karşılaştırması", "", `Oluşturma: ${new Date().toISOString().slice(0, 10)} · \`node scripts/data/verify-sample.mjs --off\` ile yeniden üretilir. Sabit tohumlu rastgele örnek.`, "",
  "USDA kayıtları ham FDC dosyasından bağımsız olarak yeniden okunur (enerji 208 → 958 → 957 → kJ/4,184; karbonhidrat = toplam (205, yoksa 205.2) − lif, toplam 0 ise 0; şeker 269, yoksa 269.3; tuz = sodyum × 2,5). Makrolardan hesaplanmış enerjisi olan kayıtlarda enerji karşılaştırılmaz. Tolerans: 0,02 g ya da %0,5.", "",
  `**Sonuç:** ${rows.length} kayıttan ${same} tanesi kaynakla aynı.`, "", "| Paket | Kimlik | Ad (kaynakta) | Sonuç |", "|---|---|---|---|", ...rows.map((r) => `| ${r.join(" | ")} |`), "",
  "## Uyuşmazlıklar", "", ...(issues.length ? issues.map((i) => `- ${i}`) : ["Yok."])];
writeFileSync("docs/data-verification.md", md.join("\n") + "\n");
console.log(`${rows.length} kayıt, ${same} aynı, ${issues.length} uyuşmazlık`);
issues.slice(0, 12).forEach((i) => console.log(i));
