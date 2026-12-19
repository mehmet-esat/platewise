import { useRef, useState } from "react";
import { Utensils } from "lucide-react";
import { largePhoto, usePhoto, type PhotoKey } from "@/data/photos.ts";
import { foldTr } from "@/core/text.ts";
import { cx } from "./kit.tsx";

// Sıra, meals.png içindeki dokuz temsili fotoğrafın konumudur.
const tiles = [
  /^(yulaf( ezmesi)?|oatmeal|oats)\b/,
  /^(muz|banana[s]?)\b/,
  /^(yaban mersini|blueberries)\b/,
  /^(yogurt|yogurt sade|sade yogurt)\b/,
  /^(yumurta|egg|haslanmis yumurta)\b.*(haslan|boiled)|^haslanmis yumurta/,
  /^(izgara tavuk|tavuk gogsu|chicken breast)\b(?!.*\b(cig|raw)\b)|^tavuk\b.*\bgogus\b(?!.*\b(cig|raw)\b)/,
  /^(pirinc|rice|beyaz pirinc)\b.*\b(pismis|cooked|pilav)/,
  /^(yesil mercimek|mercimek|lentils)\b.*\b(pismis|cooked)/,
  /^(elma|apples?)\b(?!.*\b(suyu|juice|sirkesi)\b)/,
];

/** Bilinen dokuz besin için temsili fotoğraf, diğerleri için mavi tabak simgesi. Süs amaçlıdır. */
export function FoodArt({ name, className }: { name: string; className?: string }) {
  const tile = tiles.findIndex((re) => re.test(foldTr(name.trim())));
  if (tile < 0) return <span className={cx("food-art plate", className)} aria-hidden><Utensils /></span>;
  return <span className={cx("food-art photo", className)} aria-hidden style={{ backgroundPosition: (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 50 + "%" }} />;
}

/**
 * İnternetten bulunan gerçek fotoğraf; yoksa (ya da yüklenemezse) yukarıdaki temsili görsel.
 * `large` kapak için büyük boyu ister.
 */
export function FoodPhoto({ photo, name, className, large }: { photo: PhotoKey | null; name: string; className?: string; large?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const url = usePhoto(photo, ref);
  // Yüklenemeyen adresler: büyük boy olmazsa küçük boy, o da olmazsa temsili görsel.
  const [broken, setBroken] = useState<string[]>([]);
  const src = url ? [large ? largePhoto(url) : url, url].find((u) => !broken.includes(u)) : undefined;
  return (
    <span ref={ref} className={cx("food-art", src ? "live" : "fallback", className)} aria-hidden data-source={src ? photo?.source : undefined}>
      {src ? <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken((b) => [...b, src])} /> : <FoodArt name={name} />}
    </span>
  );
}

export function photoCredit(photo: PhotoKey | null) {
  return photo?.origin === "off" ? "Fotoğraf: Open Food Facts" : photo?.origin === "commons" ? "Temsili fotoğraf: Wikimedia Commons" : photo?.origin === "wiki" ? "Temsili fotoğraf: Vikipedi" : null;
}
