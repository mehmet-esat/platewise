// VKİ (plan §4.3). Yetişkin (20+) sınıflaması DSÖ; 5–19 yaşta yetişkin sınıflaması uygulanmaz; 5 yaş altında gösterilmez.
export type BmiView =
  | { kind: "adult"; bmi: number; label: string; elderly: boolean }
  | { kind: "youth"; bmi: number }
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

export function bmiView(weightKg: number | null, heightCm: number | null, birthYear: number | null, now = new Date()): BmiView {
  if (!weightKg || !heightCm) return { kind: "hidden", reason: "VKİ için Ayarlar'da boyunuzu ve burada bir kilo kaydı girin." };
  if (!birthYear) return { kind: "hidden", reason: "VKİ yorumu yaşa göre değiştiği için Ayarlar'da doğum yılınızı girin." };
  const age = now.getFullYear() - birthYear;
  const bmi = bmiValue(weightKg, heightCm);
  if (age < 5) return { kind: "hidden", reason: "5 yaş altında VKİ yorumu gösterilmez." };
  if (age < 20) return { kind: "youth", bmi };
  return { kind: "adult", bmi, label: adultClass(bmi), elderly: age >= 65 };
}
