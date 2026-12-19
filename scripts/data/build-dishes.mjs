// Türk mutfağı yemekleri → veri paketi (tr-yemek).
// Girdi: scripts/data/dishes.mjs (standart tarifler) ve public/data içindeki USDA paketleri (çiğ malzeme değerleri).
// Yöntem: malzemelerin besin değerleri toplanır, pişmiş ağırlığa bölünür (100 g başına). TürKomp lisansı toplu aktarıma
// izin vermediği için kullanılmadı.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DISHES, ING } from "./dishes.mjs";
import { OUT_DIR, PACK_KEYS, diffFoods, readPreviousFoods, writeChangeReport, writeManifest, writePackage } from "./common.mjs";

const ORDER = ["usda-foundation", "usda-srlegacy", "usda-fndds"];
// Aynı açıklama birden çok pakette varsa en az eksik değeri olan seçilir; eşitlikte Foundation önce gelir.
// (Foundation'da lif ölçülmemişse lif hariç karbonhidrat da boş kalır.)
const byName = new Map();
const gaps = (f) => f.v.filter((v) => v == null).length;
for (const ds of ORDER) {
  const pack = JSON.parse(readFileSync(join(OUT_DIR, `${ds}.json`), "utf8"));
  for (const f of pack.foods) {
    if (!f.e) continue;
    const prev = byName.get(f.e);
    if (!prev || gaps(f) < gaps(prev)) byName.set(f.e, { ...f, ds });
  }
}

/** Malzemenin tarifte görünen Türkçe adı */
const TR = {
  mercimek: "kırmızı mercimek", sogan: "kuru soğan", havuc: "havuç", zeytinyagi: "zeytinyağı", aycicek: "ayçiçek yağı",
  tereyagi: "tereyağı", domates: "domates", salca: "domates salçası", biber: "yeşil biber", aciBiber: "acı kırmızı biber",
  patlican: "patlıcan", kiyma: "dana kıyma (%20 yağlı)", yagsizKiyma: "dana kıyma (%15 yağlı)", kuzuKiyma: "kuzu kıyma",
  kusbasi: "dana kuşbaşı", pirinc: "pirinç", bulgur: "bulgur", un: "buğday unu", yumurta: "yumurta", yogurt: "tam yağlı yoğurt",
  suzmeYogurt: "süzme yoğurt", beyazPeynir: "beyaz peynir", mozzarella: "mozzarella", patates: "patates", kabak: "kabak",
  taze: "taze fasulye", nohut: "kuru nohut", kuruFasulye: "kuru fasulye", haslanmisFasulye: "haşlanmış kuru fasulye",
  maydanoz: "maydanoz", sarimsak: "sarımsak", salatalik: "salatalık", tuz: "tuz", su: "su", seker: "toz şeker", sut: "tam yağlı süt",
  yufka: "yufka", ceviz: "ceviz", irmik: "irmik", midye: "midye", asmaYapragi: "salamura asma yaprağı", ispanak: "ıspanak",
  limon: "limon suyu", tavukGogus: "tavuk göğsü", tavukBut: "tavuk but", nane: "kuru nane", bugday: "buğday", pide: "pide ekmeği",
  ekmek: "bayat ekmek içi", makarna: "şehriye/makarna", pirasa: "pırasa", cay: "demlenmiş çay", nisasta: "nişasta", maya: "kuru maya",
  pulbiber: "pul biber", kimyon: "kimyon", karabiber: "karabiber", tarcin: "tarçın", hamsi: "hamsi", misirUnu: "mısır unu",
  susam: "susam", pekmez: "pekmez (melas değeri)", kayisi: "kuru kayısı", kuruUzum: "kuru üzüm",
  krema: "krema", tuzsuzTereyagi: "tuzsuz tereyağı", kaymak: "kaymak (krema + tereyağıyla yaklaşık)", tahin: "tahin",
  ciger: "dana ciğer", tavukCiger: "tavuk ciğeri", iskembe: "işkembe", kuzu: "kuzu eti (kol)", kuzuBut: "kuzu kuşbaşı",
  karalahana: "karalahana", lahana: "beyaz lahana", bamya: "bamya", bezelye: "bezelye", balkabagi: "bal kabağı", ayva: "ayva",
  fistik: "Antep fıstığı", findik: "fındık", badem: "badem", pirincUnu: "pirinç unu", lor: "lor peyniri (ricotta değeri)",
  mantar: "mantar", misir: "mısır", eriste: "erişte", sirke: "sirke", marul: "marul", yesilSogan: "yeşil soğan", dereotu: "dereotu",
  bal: "bal", kakao: "kakao", levrek: "levrek", uskumru: "uskumru", alabalik: "alabalık", kalamar: "kalamar",
  sucuk: "sucuk (dana sosis değeri)", pastirma: "pastırma", karnabahar: "karnabahar", enginar: "enginar", kereviz: "kereviz",
  barbunya: "kuru barbunya", haslanmisNohut: "haşlanmış nohut", yesilMercimek: "yeşil mercimek", pancar: "pancar",
  tavuk: "tavuk (derili)", tavukKanat: "tavuk kanat", yumurtaSarisi: "yumurta sarısı", pudraSekeri: "pudra şekeri",
  kahve: "demlenmiş kahve", bakla: "kuru bakla", cokelek: "çökelek (süzme lor değeri)", milfoy: "milföy hamuru",
};

const slug = (s) => s.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);

// Öncelikli sorgular paketler arasında tekildir: başka pakette ya da başka yemekte kullanılan ad öne çıkarılmaz
// (yine de "w" alanından aranır).
const taken = new Set();
for (const ds of [...ORDER, "off-tr"]) {
  const pack = JSON.parse(readFileSync(join(OUT_DIR, `${ds}.json`), "utf8"));
  for (const f of pack.foods) if (f.pop) for (const q of f.pop.split("|")) taken.add(q);
}
const counts = new Map();
for (const d of DISHES) for (const q of [d.name, ...d.alt]) { const k = q.toLocaleLowerCase("tr"); counts.set(k, (counts.get(k) ?? 0) + 1); }

// Fotoğraflar: scripts/data/dish-photos.mjs ile bulunup elle gözden geçirilmiş Commons dosyaları.
const PHOTOS = existsSync("scripts/data/dish-photos.json") ? JSON.parse(readFileSync("scripts/data/dish-photos.json", "utf8")) : {};

const errors = [];
const foods = [];
for (const d of DISHES) {
  let raw = 0;
  let dry = 0;
  const sum = PACK_KEYS.map(() => 0);
  const unknownMass = PACK_KEYS.map(() => 0);
  const rc = [];
  const used = [];
  for (const [key, g] of Object.entries(d.r)) {
    // Karışım malzemeler (ör. kaymak) tarifte tek satır görünür, değeri bileşenlerinden hesaplanır.
    const parts = typeof ING[key] === "object" ? Object.entries(ING[key].mix).map(([k, share]) => [k, g * share]) : [[key, g]];
    let ok = true;
    for (const [k, pg] of parts) {
      const desc = ING[k];
      const f = typeof desc === "string" && byName.get(desc);
      if (!f) {
        errors.push(`${d.name}: malzeme bulunamadı (${k} → ${desc})`);
        ok = false;
        continue;
      }
      if (k !== "su") dry += pg;
      f.v.forEach((v, i) => {
        if (v == null) unknownMass[i] += k === "su" ? 0 : pg;
        else sum[i] += (v * pg) / 100;
      });
      used.push(`${f.ds}:${f.i}`);
    }
    if (!ok) continue;
    raw += g;
    rc.push([TR[key] ?? key, g]);
  }
  const cooked = d.w ?? Math.round(raw * d.y);
  // Bir besin öğesi kuru malzeme kütlesinin %3'ünden fazlasında yoksa değer bilinmiyor sayılır.
  const v = sum.map((s, i) => (unknownMass[i] > dry * 0.03 ? null : r3((s / cooked) * 100)));
  if (v[0] == null) errors.push(`${d.name}: enerji hesaplanamadı`);
  foods.push({
    i: slug(d.name),
    n: d.name,
    st: d.state ?? "cooked",
    ba: d.basis ?? "g",
    v,
    sv: d.sv,
    c: "Türk mutfağı",
    w: d.alt.join(" "),
    pop: [d.name, ...d.alt].map((s) => s.toLocaleLowerCase("tr")).filter((q) => !taken.has(q) && counts.get(q) === 1).join("|"),
    rc,
    ry: cooked,
    ...(PHOTOS[slug(d.name)]?.file ? { im: PHOTOS[slug(d.name)].file } : {}),
    src: [...new Set(used)],
    ...(d.note ? { nt: d.note } : {}),
  });
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const version = new Date().toISOString().slice(0, 10);
const prev = readPreviousFoods("tr-yemek");
const changes = diffFoods(prev, foods);
const changeReport = writeChangeReport("tr-yemek", version, changes);
const entry = writePackage({
  dataset: "tr-yemek",
  title: "Türk mutfağı — standart tariflerden hesaplanan yemekler",
  sourceVersion: version,
  sourceUrl: "scripts/data/dishes.mjs",
  retrievedAt: new Date().toISOString(),
  rejected: 0,
  flagged: 0,
  translated: null,
  note: "Ev tarifine göre hesaplandı; malzeme ve porsiyona göre ±%20–30 değişebilir.",
  changeReport,
  changes,
  license: "Malzeme değerleri CC0 1.0 — USDA FoodData Central; tarifler uygulamaya aittir",
  licenseUrl: "https://fdc.nal.usda.gov/",
  attribution: "USDA FoodData Central (malzemeler) · Platewise standart tarifleri",
  publisher: "Platewise",
}, foods);
writeManifest([entry]);
console.log(`tr-yemek: ${foods.length} yemek, ${entry.bytes} bayt`);
for (const f of foods) console.log(`${f.n.padEnd(28)} ${String(Math.round(f.v[0])).padStart(4)} kcal  P${Math.round(f.v[1])} K${Math.round(f.v[2])} Y${Math.round(f.v[3])}`);
