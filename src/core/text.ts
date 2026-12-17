// Türkçe metin yardımcıları: arama için harf katlama ve sayı biçimleri.

const FOLD: Record<string, string> = { ı: "i", i: "i", ş: "s", ğ: "g", ç: "c", ö: "o", ü: "u", â: "a", î: "i", û: "u" };

/** Aramada ı/i, ş/s, ğ/g, ç/c, ö/o, ü/u ayrımı yapılmaz; büyük/küçük harf ve aksanlar yok sayılır. */
export function foldTr(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/[ıişğçöüâîû]/g, (c) => FOLD[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

// Ünlü düşmesi olan sık besin kelimeleri (göğüs → göğsü)
const IRREGULAR: Record<string, string> = { gogsu: "gogus", boynu: "boyun", karni: "karin", agzi: "agiz", burnu: "burun", oglu: "ogul", eti: "et", suyu: "su", yagi: "yag", unu: "un", tuzu: "tuz" };
const VOWELS = "aeiou";

/**
 * Hafif Türkçe kök bulma (katlanmış metin üzerinde): iyelik ekini atar ("peyniri" → "peynir",
 * "çorbası" → "corba"). Dizinde ve sorguda aynı işlev kullanıldığı için eşleşme tutarlıdır.
 */
export function stemTr(w: string): string {
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length >= 5 && /s[iu]$/.test(w) && VOWELS.includes(w[w.length - 3])) return w.slice(0, -2);
  if (w.length >= 5 && /[iu]$/.test(w) && !VOWELS.includes(w[w.length - 2])) return w.slice(0, -1);
  return w;
}

const nf0 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 1 });

/** kcal tam sayı gösterilir */
export const fmtKcal = (v: number | null | undefined) => (v == null ? "—" : nf0.format(Math.round(v)));
/** makrolar 1 ondalık gösterilir */
export const fmtG = (v: number | null | undefined) => (v == null ? "—" : nf1.format(Math.round(v * 10) / 10));
export const fmtInt = (v: number) => nf0.format(v);

/** "1,5" ya da "1.5" girdisini sayıya çevirir; geçersizse null */
export function parseDecimal(s: string): number | null {
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function capitalizeTr(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("tr") + s.slice(1) : s;
}
