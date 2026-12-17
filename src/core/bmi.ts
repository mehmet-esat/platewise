// VKİ (plan §4.3). Yetişkin (20+) sınıflaması DSÖ; 5–19 yaşta DSÖ 2007 VKİ-yaş referansıyla z-skoru ve persentil; 5 yaş altında gösterilmez.
import { WHO_BMI_FEMALE, WHO_BMI_FIRST_MONTH, WHO_BMI_LAST_MONTH, WHO_BMI_MALE } from "./who-bmi-lms.ts";

export type Sex = "female" | "male" | null;
export type BmiView =
  | { kind: "adult"; bmi: number; label: string; elderly: boolean }
  | { kind: "youth"; bmi: number; months: number; approxAge: boolean; z: number | null; percentile: number | null; label: string | null; reason: string | null }
  | { kind: "hidden"; reason: string };

export const bmiValue = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

/** DSÖ yetişkin sınıfları (nötr adlandırma) */
export function adultClass(bmi: number): string {
  if (bmi < 18.5) return "DSÖ sınıfı: zayıf aralık (18,5 altı)";
  if (bmi < 25) return "DSÖ sınıfı: normal aralık (18,5–24,9)";
  if (bmi < 30) return "DSÖ sınıfı: fazla kilolu aralık (25–29,9)";
  if (bmi < 35) return "DSÖ sınıfı: obezite 1. derece (30–34,9)";
  if (bmi < 40) return "DSÖ sınıfı: obezite 2. derece (35–39,9)";
  return "DSÖ sınıfı: obezite 3. derece (40 ve üstü)";
}

/** LMS yöntemiyle z-skoru; |z| > 3 için DSÖ'nün düzeltilmiş hesabı (WHO AnthroPlus ile aynı). */
export function lmsZ(x: number, L: number, M: number, S: number): number {
  const z = (Math.pow(x / M, L) - 1) / (L * S);
  const sd = (k: number) => M * Math.pow(1 + L * S * k, 1 / L);
  if (z > 3) return 3 + (x - sd(3)) / (sd(3) - sd(2));
  if (z < -3) return -3 + (x - sd(-3)) / (sd(-2) - sd(-3));
  return z;
}

/** Standart normal dağılım fonksiyonu (Abramowitz–Stegun 7.1.26, hata < 1,5e-7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

export function youthClass(z: number): string {
  if (z > 2) return "DSÖ: obezite aralığı (+2 SS üstü)";
  if (z > 1) return "DSÖ: fazla kilolu aralığı (+1 SS üstü)";
  if (z < -3) return "DSÖ: ileri zayıflık aralığı (−3 SS altı)";
  if (z < -2) return "DSÖ: zayıflık aralığı (−2 SS altı)";
  return "DSÖ: normal aralık (−2 ile +1 SS arası)";
}

export function whoBmiZ(bmi: number, months: number, sex: "female" | "male"): number {
  const m = Math.min(WHO_BMI_LAST_MONTH, Math.max(WHO_BMI_FIRST_MONTH, Math.round(months)));
  const [L, M, S] = (sex === "male" ? WHO_BMI_MALE : WHO_BMI_FEMALE)[m - WHO_BMI_FIRST_MONTH];
  return lmsZ(bmi, L, M, S);
}

export function bmiView(weightKg: number | null, heightCm: number | null, birthYear: number | null, now = new Date(), birthMonth: number | null = null, sex: Sex = null): BmiView {
  if (!weightKg || !heightCm) return { kind: "hidden", reason: "VKİ için Ayarlar'da boyunuzu ve burada bir kilo kaydı girin." };
  if (!birthYear) return { kind: "hidden", reason: "VKİ yorumu yaşa göre değiştiği için Ayarlar'da doğum yılınızı girin." };
  const approxAge = !birthMonth;
  // Doğum ayı yoksa yılın ortası (Temmuz) varsayılır: yaş en çok ±6 ay sapar.
  const months = (now.getFullYear() - birthYear) * 12 + (now.getMonth() + 1 - (birthMonth ?? 7));
  const bmi = bmiValue(weightKg, heightCm);
  if (months < 60) return { kind: "hidden", reason: "5 yaş altında VKİ yorumu gösterilmez." };
  if (months >= 240) return { kind: "adult", bmi, label: adultClass(bmi), elderly: months >= 65 * 12 };
  if (!sex) return { kind: "youth", bmi, months, approxAge, z: null, percentile: null, label: null, reason: "5–19 yaşta VKİ yaşa ve cinsiyete göre değerlendirilir. Yaşa göre değeri görmek için Ayarlar'da cinsiyet seçin." };
  const z = whoBmiZ(bmi, months, sex);
  return { kind: "youth", bmi, months, approxAge, z, percentile: normCdf(z) * 100, label: youthClass(z), reason: null };
}
