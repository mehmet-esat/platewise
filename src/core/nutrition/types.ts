// Ortak besin modeli (plan §2.1). Eksik değer her zaman null'dır, asla 0 değildir.

export type Basis = "g" | "ml";
export type FoodState = "raw" | "cooked" | "dry" | "prepared" | "packaged";
export type Confidence = "verified_label" | "reference_db" | "community" | "user_estimate";
export type SourceKind = "label_user" | "usda" | "turkomp_user" | "off" | "recipe" | "custom";

export const NUTRIENT_KEYS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "satFat", "salt"] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Record<NutrientKey, number | null>;

export interface Serving {
  /** Kullanıcıya gösterilen ad: "1 dilim", "1 su bardağı, doğranmış" */
  label: string;
  /** Besinin kendi biriminde (basis) miktar */
  amount: number;
}

export interface FoodSource {
  kind: SourceKind;
  /** Kaynaktaki kimlik: USDA fdcId, barkod, TürKomp kodu… */
  ref: string;
  /** Veri paketi: usda-foundation, usda-srlegacy, usda-fndds, off-tr */
  dataset?: string;
  /** Veri paketinin kaynak sürümü (USDA yayın tarihi, OFF dışa aktarım tarihi) */
  datasetVersion?: string;
  /** Verinin çekildiği an (ISO) */
  retrievedAt: string;
  /** Kaynaktaki son düzenleme (ISO) */
  lastModified?: string;
  url?: string;
  license: string;
  /** Kullanıcıya gösterilecek ek not ("ABD tarifine göre", "2018, güncellenmeyen referans") */
  note?: string;
  /** Enerjinin kaynaktaki dayanağı ("Energy", "Atwater özel katsayılar"…) */
  energyBasis?: string;
}

export interface FoodChecks {
  atwaterDeviationPct: number | null;
  issues: string[];
}

export interface RecipeInfo {
  /** Malzemelerin çiğ ağırlıklarıyla toplam besin değeri */
  totals: Nutrients;
  /** Malzemelerin toplam çiğ ağırlığı (g) */
  rawWeight: number;
  /** Tartılan pişmiş toplam ağırlık; yoksa yalnızca porsiyonla giriş yapılır */
  cookedWeight: number | null;
  servings: number;
}

export interface Food {
  id: string;
  nameTr: string;
  nameEn?: string;
  brand?: string;
  barcode?: string;
  category?: string;
  state: FoodState;
  basis: Basis;
  /** 100 g ya da 100 ml başına (basis) */
  per100: Nutrients;
  /** AB/TR etiketi: lif hariç ("available"); uygulama her zaman "available" gösterir */
  carbsConvention: "available" | "total";
  /** USDA'dan gelen ham (lif dahil) karbonhidrat, bilgi için saklanır */
  carbsTotalRaw?: number | null;
  servings: Serving[];
  packageSize?: { amount: number; unit: Basis };
  source: FoodSource;
  confidence: Confidence;
  checks: FoodChecks;
  /** kcal kaynakta yoktu, makrolardan hesaplandı ("hesaplanmış" etiketi) */
  energyCalculated?: boolean;
  labelImageUrl?: string;
  recipe?: RecipeInfo;
  /** Hazır yemek paketinde standart tarifin malzemeleri */
  ingredients?: { name: string; grams: number }[];
  /** Standart tarifin pişmiş toplam ağırlığı (g) */
  cookedWeight?: number;
  /** Fotoğraf aramasında kullanılacak Vikipedi madde adı */
  wikiTitle?: string;
  /** Paketten gelen fotoğraf adresi (OFF ön yüz ya da Commons dosyası); yoksa fotoğraf adla aranır. */
  photoUrl?: string;
  /** Kaynak fotoğrafı zaten bildirdi (yoksa da): ayrıca sorgulanmaz */
  photoChecked?: boolean;
}

export const emptyNutrients = (): Nutrients => ({
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  fiber: null,
  sugar: null,
  satFat: null,
  salt: null,
});

export const NUTRIENT_LABELS: Record<NutrientKey, string> = {
  kcal: "Enerji",
  protein: "Protein",
  carbs: "Karbonhidrat",
  fat: "Yağ",
  fiber: "Lif",
  sugar: "Şeker",
  satFat: "Doymuş yağ",
  salt: "Tuz",
};

export const STATE_LABELS: Record<FoodState, string> = {
  raw: "Çiğ",
  cooked: "Pişmiş",
  dry: "Kuru",
  prepared: "Hazır",
  packaged: "Paketli",
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  verified_label: "Etiketten doğrulandı",
  reference_db: "Referans veritabanı",
  community: "Topluluk verisi",
  user_estimate: "Kullanıcı tahmini",
};

export const CONFIDENCE_NOTES: Record<Confidence, string> = {
  verified_label: "Üretici etiketi. Yasal etiket toleransları geçerlidir.",
  reference_db: "Ortalama değer. Doğal besinlerde tür, mevsim ve olgunluğa göre ±%10–20 fark olabilir.",
  community: "Gönüllülerce girildi, doğrulanmamış. Etiketle karşılaştırın.",
  user_estimate: "Tahmini değer.",
};
