// Barkod normalizasyonu: EAN-13, EAN-8, UPC-A, UPC-E ve GS1 Digital Link QR.

export type BarcodeKind = "ean13" | "ean8" | "upca" | "upce" | "gs1-digital-link";

export interface ParsedBarcode {
  /** Open Food Facts sorgusunda kullanılacak kod (EAN-13 ya da EAN-8) */
  code: string;
  kind: BarcodeKind;
}

export class BarcodeError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "BarcodeError";
  }
}

/** GS1 mod-10 kontrol hanesi (son hane hariç rakamlar için) */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const d = body.charCodeAt(body.length - 1 - i) - 48;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

export const hasValidCheckDigit = (code: string) =>
  /^\d{8,14}$/.test(code) && gs1CheckDigit(code.slice(0, -1)) === Number(code.at(-1));

/** UPC-E (8 hane: sayı sistemi + 6 hane + kontrol) → UPC-A (12 hane) */
export function upcEToUpcA(upce: string): string {
  if (!/^[01]\d{7}$/.test(upce)) throw new BarcodeError("Geçersiz UPC-E kodu.");
  const ns = upce[0];
  const d = upce.slice(1, 7);
  const check = upce[7];
  const last = d[5];
  let body: string;
  if ("012".includes(last)) body = `${d[0]}${d[1]}${last}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === "3") body = `${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === "4") body = `${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${last}`;
  return `${ns}${body}${check}`;
}

/** GS1 Digital Link adresinden GTIN: https://id.gs1.org/01/09506000134352/... */
export function gtinFromDigitalLink(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const m = url.pathname.match(/\/(?:01|gtin)\/(\d{8,14})(?:\/|$)/);
  return m ? m[1] : null;
}

/** GTIN-14/13/12/8'i OFF'un kullandığı biçime indirger (baştaki sıfırlar EAN-13'e kadar atılır). */
function gtinToOffCode(gtin: string): { code: string; kind: BarcodeKind } {
  let g = gtin;
  if (g.length === 14 && g.startsWith("0")) g = g.slice(1);
  if (g.length === 13) return { code: g, kind: "ean13" };
  if (g.length === 12) return { code: `0${g}`, kind: "upca" };
  if (g.length === 8) return { code: g, kind: "ean8" };
  throw new BarcodeError("Desteklenmeyen GTIN uzunluğu.");
}

/**
 * Okunan ya da yazılan barkodu doğrular ve OFF koduna çevirir.
 * QR yalnızca GS1 Digital Link ise kabul edilir.
 */
export function parseBarcode(raw: string, format?: string): ParsedBarcode {
  const text = raw.trim();
  if (format === "qr_code" || /^https?:\/\//i.test(text)) {
    const gtin = gtinFromDigitalLink(text);
    if (!gtin) throw new BarcodeError("Desteklenmeyen QR kodu: GS1 Digital Link değil.");
    if (!hasValidCheckDigit(gtin)) throw new BarcodeError("QR içindeki GTIN'in kontrol hanesi hatalı.");
    return { code: gtinToOffCode(gtin).code, kind: "gs1-digital-link" };
  }
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits)) throw new BarcodeError("Barkod yalnızca rakamlardan oluşmalı.");
  if (format === "upc_e" || (digits.length === 8 && format === undefined && /^[01]/.test(digits) && !hasValidCheckDigit(digits))) {
    const upca = upcEToUpcA(digits);
    if (!hasValidCheckDigit(upca)) throw new BarcodeError("UPC-E kontrol hanesi hatalı.");
    return { code: `0${upca}`, kind: "upce" };
  }
  if (![8, 12, 13, 14].includes(digits.length)) throw new BarcodeError("Barkod 8, 12, 13 ya da 14 haneli olmalı.");
  if (!hasValidCheckDigit(digits)) throw new BarcodeError("Barkodun kontrol hanesi hatalı; rakamları kontrol edin.");
  return gtinToOffCode(digits);
}
