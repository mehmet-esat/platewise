// Türk mutfağı yemeklerinin fotoğraflarını bir kez bulur ve dosya adıyla sabitler: scripts/data/dish-photos.json.
// Sıra: yemeğin "wk" maddesi → adı ve diğer adlarıyla Türkçe Vikipedi → İngilizce Vikipedi → Wikimedia Commons dosya araması.
// Commons aramasında dosya adı yemeğin adındaki bütün sözcükleri içermelidir (yanlış yemeği göstermemek için).
// Sonuç elle gözden geçirilir; yanlış ya da eksik olanlar aşağıdaki OVERRIDES ile düzeltilir (null: fotoğraf gösterme).
// --apply: arama yapmadan yalnızca OVERRIDES'ı mevcut dish-photos.json'a uygular.
// Uygulama çalışırken arama yapılmaz: yalnızca sabitlenmiş dosya Wikimedia Commons'tan gösterilir.
import { readFileSync, writeFileSync } from "node:fs";
import { DISHES } from "./dishes.mjs";

const UA = { "User-Agent": "Platewise-data-build/0.2 (local build script)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Vikimedya hızlı isteklere sınır koyar: istekler arasında beklenir, sınırda daha uzun beklenip yeniden denenir.
async function getJson(u) {
  for (let i = 0; i < 6; i++) {
    await sleep(1200);
    const r = await fetch(u, { headers: UA });
    const text = await r.text();
    try {
      const j = JSON.parse(text);
      if (j.query) return j;
    } catch {
      /* sınır sayfası JSON değil */
    }
    // Sınıra takılınca "error" nesnesi ya da düz metin döner: bekleyip yeniden dene.
    await sleep(15000 * (i + 1));
  }
  throw new Error("Vikimedya yanıt vermiyor: " + u);
}
const fold = (s) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => fold(s).replace(/ /g, "-");

async function pageImages(lang, titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 40) {
    const part = titles.slice(i, i + 40);
    const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=name&titles=${encodeURIComponent(part.join("|"))}`;
    const q = (await getJson(u)).query ?? {};
    const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
    const red = new Map((q.redirects ?? []).map((n) => [n.from, n.to]));
    const pages = new Map((q.pages ?? []).map((p) => [p.title, p.pageimage ?? null]));
    for (const t of part) {
      let x = norm.get(t) ?? t;
      x = red.get(x) ?? x;
      const img = pages.get(x);
      if (img && !/\.svg$/i.test(img)) out.set(t, img);
    }
  }
  return out;
}

async function commonsSearch(name) {
  const words = fold(name).split(" ").filter((w) => w.length > 2);
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&list=search&srnamespace=6&srlimit=20&srsearch=${encodeURIComponent(name)}`;
  const hits = (await getJson(u)).query?.search ?? [];
  for (const h of hits) {
    const file = h.title.replace(/^File:/, "");
    if (!/\.(jpe?g|png|webp)$/i.test(file)) continue;
    const f = fold(file);
    if (words.every((w) => f.includes(w))) return file;
  }
  return null;
}

// Elle seçilenler (19.12.2026 gözden geçirme). Neden: madde görseli yemeği değil çiğ malzemeyi, canlı hayvanı ya da
// ilgisiz bir şeyi gösteriyordu, ya da otomatik arama bir şey bulamadı.
const OVERRIDES = {
  "etli-nohut": "Nohut yahni.jpg",
  "zeytinyagli-pirasa": "Zeytinyağlı pırasa.jpg",
  "hamsi-tava": "Hamsi tava.jpg",
  "kasarli-pide": "Kaşarlı pide.jpg",
  "toyga-corbasi": "Toyga.jpg",
  "sebze-corbasi": "Vegetable soup 6.jpg",
  "sehriye-corbasi": "Tel şehriye (Turkish soup).jpg",
  "bal-kabagi-corbasi": "Soup made of pumpkin.jpg",
  "peynirli-omlet": "Fried cheese omelet.jpg",
  "bal-kaymak": "Kaymak_in_Turkey.jpg",
  "tahin-pekmez": "Tahin-pekmez.jpg",
  "karisik-tost": "Grilled_cheese_sandwich.jpg",
  "kumru": "Izmir kumru sandwich 1.jpg",
  "koz-patlican-salatasi": "Patlıcan salatası.jpg",
  "pancar-salatasi": "Beetroot salad (5938226398).jpg",
  "zeytinyagli-barbunya": "Barbunya pilaki.jpg",
  "nohutlu-pilav": "Pilaf_of_Turkey_(as_accompany_dish).jpg",
  "kiymali-borek": "Bürek (Saraybosna).jpg",
  "patatesli-gozleme": "Gözleme.JPG",
  "ispanakli-gozleme": "Spinachgozleme.jpg",
  "sucuklu-kasarli-pide": "Hocapasa Pidecisi, Sucuklu Pide (14285595564).jpg",
  "fistikli-baklava": "Fıstıklı Baklava.jpg",
  "orta-sekerli-turk-kahvesi": "Turkish_coffee_in_Istanbul.jpg",
  "humus": "Lebanese_style_hummus.jpg",
  "tavuk-kanat": "Buffalo_wings-01.jpg",
  "etli-bamya": "Bamia-Ocras_tomate_(cropped).JPG",
  "yesil-mercimek-corbasi": "EgFoodLentilSoup.jpg",
  "ispanak-yemegi": "Spanakorizo.jpg",
  "hosmerim": "Peynir_helva.jpg",
  "zeytinyagli-enginar": "Zeytinyağlı enginar.jpg",
  "kalamar-tava": "Kalamar tava and tartar sauce.jpg",
  "levrek-izgara": "Levrek ızgara.jpg",
  "cupra-izgara": "Grilled sea bass (7906690230).jpg",
  "alabalik-izgara": "Grilled trout fish.jpg",
  "zeytinyagli-kereviz": "Zeytinyağlı kereviz.jpg",
  "zeytinyagli-taze-fasulye": "A plate of zeytinyağlı taze fasulye.jpg",
  // Uygun fotoğraf bulunamadı ya da yalnızca çiğ malzeme vardı: simge gösterilir
  "fava": null,
  "karnabahar-yemegi": null,
  "bezelye-yemegi": "Bezelye yemeği.jpg",
  "firin-tavuk": null,
  "kirma-borek": null,
  "talas-boregi": null,
  "kaymakli-kayisi-tatlisi": null,
  "havuc-tarator": null,
  "tavuk-sote": null,
};

if (process.argv.includes("--apply")) {
  const cur = JSON.parse(readFileSync("scripts/data/dish-photos.json", "utf8"));
  for (const [k, file] of Object.entries(OVERRIDES)) cur[k] = { file, via: "elle" };
  writeFileSync("scripts/data/dish-photos.json", JSON.stringify(cur, null, 1) + "\n");
  console.log(`${Object.keys(OVERRIDES).length} elle seçim uygulandı.`);
  process.exit(0);
}

const names = (d) => [d.name, ...d.alt];
const trTitles = [...new Set(DISHES.flatMap((d) => [...(d.wk && !d.wk.startsWith("en:") ? [d.wk] : []), ...names(d)]))];
const enTitles = [...new Set(DISHES.flatMap((d) => (d.wk?.startsWith("en:") ? [d.wk.slice(3)] : [])))];
const tr = await pageImages("tr", trTitles);
const en = await pageImages("en", enTitles);

const result = {};
for (const d of DISHES) {
  const id = slug(d.name);
  if (id in OVERRIDES) {
    result[id] = { file: OVERRIDES[id], via: "elle" };
    continue;
  }
  let file = null;
  let via = null;
  if (d.wk?.startsWith("en:")) [file, via] = [en.get(d.wk.slice(3)) ?? null, d.wk];
  if (!file) for (const t of [...(d.wk && !d.wk.startsWith("en:") ? [d.wk] : []), ...names(d)]) if (tr.has(t)) { [file, via] = [tr.get(t), `tr:${t}`]; break; }
  if (!file) for (const n of names(d)) if ((file = await commonsSearch(n))) { via = `commons:${n}`; break; }
  result[id] = { file, via };
}
writeFileSync("scripts/data/dish-photos.json", JSON.stringify(result, null, 1) + "\n");
const missing = Object.entries(result).filter(([, v]) => !v.file).map(([k]) => k);
console.log(`${Object.keys(result).length} yemek, ${Object.keys(result).length - missing.length} fotoğraflı. Fotoğrafsız: ${missing.join(", ") || "yok"}`);
