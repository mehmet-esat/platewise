// Düzenlenmekte olan tarif taslağı: malzeme seçmek için arama sayfasına gidip dönüldüğünde kaybolmasın.
import type { RecipeIngredient } from "./db.ts";

export interface RecipeDraft {
  recipeId: string | null;
  baseRev: number | null;
  name: string;
  ingredients: RecipeIngredient[];
  cookedWeight: number | null;
  servings: number;
  note: string;
}

const KEY = "tabak-recipe-draft";

export function loadDraft(): RecipeDraft | null {
  try {
    const t = sessionStorage.getItem(KEY);
    return t ? (JSON.parse(t) as RecipeDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: RecipeDraft) {
  sessionStorage.setItem(KEY, JSON.stringify(d));
}

export function clearDraft() {
  sessionStorage.removeItem(KEY);
}

export function addIngredientToDraft(i: RecipeIngredient): RecipeDraft {
  const d = loadDraft() ?? { recipeId: null, baseRev: null, name: "", ingredients: [], cookedWeight: null, servings: 1, note: "" };
  d.ingredients.push(i);
  saveDraft(d);
  return d;
}
