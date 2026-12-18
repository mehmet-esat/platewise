import { Utensils } from "lucide-react";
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

/** Bilinen dokuz besin için temsili fotoğraf, diğerleri için mavi tabak. Süs amaçlıdır. */
export function FoodArt({ name, className }: { name: string; className?: string }) {
  const tile = tiles.findIndex((re) => re.test(foldTr(name.trim())));
  if (tile < 0) return <span className={cx("food-art plate", className)} aria-hidden><Utensils /></span>;
  return <span className={cx("food-art photo", className)} aria-hidden style={{ backgroundPosition: (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 50 + "%" }} />;
}
