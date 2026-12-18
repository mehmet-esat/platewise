// Besin fotoğrafları: uygulamaya gömülmez, gerektiğinde internetten bulunur.
// Paketli ürün → Open Food Facts ön yüz fotoğrafı (barkodla; yalnızca ekranda görünen satırlar için).
// Türk mutfağı yemekleri → Türkçe Vikipedi maddesinin görseli; USDA besinleri → İngilizce Vikipedi.
// Yalnızca adres önbelleğe alınır (localStorage); görselin kendisini tarayıcı önbelleği tutar.
import { useEffect, useState } from "react";

export type PhotoSource = "off" | "wiki";
export interface PhotoKey {
  id: string;
  source: PhotoSource;
  /** off: barkod; wiki: sırayla denenecek madde adları */
  lang?: "tr" | "en";
  query: string[];
}

const STORE = "platewise-photos";
const MAX_ENTRIES = 3000;
const cache = new Map<string, string>(loadStore());
const waiting = new Map<string, Set<(url: string | null) => void>>();
const queue = new Map<string, PhotoKey>();
let timer: ReturnType<typeof setTimeout> | null = null;

function loadStore(): [string, string][] {
  try {
    return Object.entries(JSON.parse(localStorage.getItem(STORE) ?? "{}"));
  } catch {
    return [];
  }
}
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function save() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    try {
      const entries = [...cache.entries()].slice(-MAX_ENTRIES);
      localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      /* depolama dolu ya da kapalı */
    }
  }, 800);
}

// ----------------------------------------------------------------- anahtar

const STATE = new Set(["raw", "cooked", "boiled", "fresh", "dried", "frozen", "canned", "roasted", "baked", "fried", "prepared", "nfs", "plain", "regular", "whole", "unprepared", "drained", "mature seeds", "all varieties", "commercial", "home-prepared"]);
const CATEGORY: Record<string, (x: string) => string> = {
  cheese: (x) => `${x} cheese`, beans: (x) => `${x} bean`, peppers: (x) => `${x} pepper`, squash: (x) => `${x} squash`,
  lettuce: (x) => `${x} lettuce`, oil: (x) => `${x} oil`, nuts: (x) => x, seeds: (x) => x, spices: (x) => x,
  fish: (x) => x, mollusks: (x) => x, crustaceans: (x) => x, cabbage: (x) => `${x} cabbage`, onions: (x) => `${x} onion`,
};
// Hayvanın kendisi değil, yiyecek olarak madde
const AS_FOOD: Record<string, string> = {
  chicken: "Chicken as food", egg: "Egg as food", eggs: "Egg as food", turkey: "Turkey as food", beef: "Beef",
  lamb: "Lamb and mutton", pork: "Pork", milk: "Milk", fish: "Fish as food", veal: "Veal",
};

/** USDA açıklamasından ("Cheese, feta") denenecek Vikipedi maddeleri */
export function englishTitles(description: string): string[] {
  const parts = description.split(",").map((s) => s.replace(/\(.*?\)/g, "").trim().toLowerCase()).filter(Boolean);
  const [first, second] = parts;
  if (!first) return [];
  const out: string[] = [];
  if (second && !STATE.has(second) && !/\d/.test(second) && CATEGORY[first]) out.push(CATEGORY[first](second));
  out.push(AS_FOOD[first] ?? first);
  return out.map((t) => t.charAt(0).toUpperCase() + t.slice(1));
}

export function photoKey(f: { dataset?: string; ref?: string; barcode?: string; nameEn?: string; wikiTitle?: string }): PhotoKey | null {
  const ds = f.dataset ?? "";
  if (ds.startsWith("off") || (f.barcode && /^\d{8,14}$/.test(f.barcode))) {
    const code = f.barcode ?? f.ref;
    return code && /^\d{8,14}$/.test(code) ? { id: `off:${code}`, source: "off", query: [code] } : null;
  }
  if (f.wikiTitle) {
    const en = f.wikiTitle.startsWith("en:");
    const title = en ? f.wikiTitle.slice(3) : f.wikiTitle;
    return { id: `${en ? "en" : "tr"}:${title}`, source: "wiki", lang: en ? "en" : "tr", query: [title] };
  }
  if (ds.startsWith("usda") && f.nameEn) {
    const titles = englishTitles(f.nameEn);
    return titles.length ? { id: `en:${titles.join("|")}`, source: "wiki", lang: "en", query: titles } : null;
  }
  return null;
}

/** Kapak için daha büyük boy. Vikimedya yalnızca standart genişlikleri (330, 500, 960…) verir. */
export function largePhoto(url: string) {
  return url.replace(/\/\d+px-([^/?]+)(\?.*)?$/, "/960px-$1$2").replace(/\.(100|200)\.jpg$/, ".400.jpg");
}

// ----------------------------------------------------------------- toplu sorgu

function settle(id: string, url: string | null, remember: boolean) {
  if (remember) {
    cache.set(id, url ?? "");
    save();
  }
  for (const cb of waiting.get(id) ?? []) cb(url);
  waiting.delete(id);
}

// OFF ürün okuma sınırı dakikada 100 istektir; fotoğraflar için en çok 30 kullanılır (barkod sorgularına pay kalır).
const OFF_PER_MIN = 30;
const offStamps: number[] = [];
function offSlot(now = Date.now()) {
  while (offStamps.length && now - offStamps[0] > 60_000) offStamps.shift();
  if (offStamps.length >= OFF_PER_MIN) return 60_000 - (now - offStamps[0]) + 50;
  offStamps.push(now);
  return 0;
}

async function fetchOff(key: PhotoKey) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${key.query[0]}.json?fields=image_front_small_url`);
  if (r.status === 404) return settle(key.id, null, true);
  if (!r.ok) throw new Error(String(r.status));
  const data = (await r.json()) as { product?: { image_front_small_url?: string } };
  settle(key.id, data.product?.image_front_small_url ?? null, true);
}

async function fetchWiki(lang: "tr" | "en", keys: PhotoKey[]) {
  const titles = [...new Set(keys.flatMap((k) => k.query))].slice(0, 50);
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=320&titles=${encodeURIComponent(titles.join("|"))}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  const data = (await r.json()) as {
    query?: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: { title: string; thumbnail?: { source: string } }[] };
  };
  const q = data.query ?? {};
  const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
  const redir = new Map((q.redirects ?? []).map((n) => [n.from, n.to]));
  const pages = new Map((q.pages ?? []).map((p) => [p.title, p.thumbnail?.source ?? null]));
  const resolve = (t: string) => {
    let x = norm.get(t) ?? t;
    x = redir.get(x) ?? x;
    return pages.get(x) ?? null;
  };
  for (const k of keys) settle(k.id, k.query.map(resolve).find(Boolean) ?? null, true);
}

async function flush() {
  timer = null;
  const batch = [...queue.values()];
  queue.clear();
  const jobs: Promise<void>[] = [];
  const guard = (keys: PhotoKey[], run: () => Promise<void>) =>
    jobs.push(run().catch(() => {
      // Çevrimdışı ya da sunucu hatası: sonuç saklanmaz, bir dahaki gösterimde yeniden denenir.
      for (const k of keys) settle(k.id, null, false);
    }));
  let wait = 0;
  for (const k of batch.filter((k) => k.source === "off")) {
    wait = wait || offSlot();
    if (wait) queue.set(k.id, k);
    else guard([k], () => fetchOff(k));
  }
  if (wait) timer = setTimeout(flush, wait);
  for (const lang of ["tr", "en"] as const) {
    const list = batch.filter((k) => k.source === "wiki" && k.lang === lang);
    for (let i = 0; i < list.length; i += 20) {
      const part = list.slice(i, i + 20);
      guard(part, () => fetchWiki(lang, part));
    }
  }
  await Promise.all(jobs);
}

export function requestPhoto(key: PhotoKey, cb: (url: string | null) => void): () => void {
  const hit = cache.get(key.id);
  if (hit !== undefined) {
    cb(hit || null);
    return () => {};
  }
  let set = waiting.get(key.id);
  if (!set) waiting.set(key.id, (set = new Set()));
  set.add(cb);
  queue.set(key.id, key);
  timer ??= setTimeout(flush, 120);
  return () => set!.delete(cb);
}

/**
 * undefined: aranıyor · null: fotoğraf yok · string: adres.
 * `el` verilirse istek yalnızca öğe ekrana yaklaşınca gönderilir.
 */
export function usePhoto(key: PhotoKey | null, el?: { current: Element | null }): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => (key ? (cache.has(key.id) ? cache.get(key.id) || null : undefined) : null));
  const id = key?.id;
  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    const cached = cache.get(key.id);
    if (cached !== undefined) {
      setUrl(cached || null);
      return;
    }
    setUrl(undefined);
    const node = el?.current;
    if (!node || typeof IntersectionObserver === "undefined") return requestPhoto(key, setUrl);
    let cancel = () => {};
    const io = new IntersectionObserver((list) => {
      if (!list.some((e) => e.isIntersecting)) return;
      io.disconnect();
      cancel = requestPhoto(key, setUrl);
    }, { rootMargin: "200px" });
    io.observe(node);
    return () => {
      io.disconnect();
      cancel();
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}
