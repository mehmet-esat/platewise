import { bmiClass, dailyPlan, weightRange, type PlanInput } from "@/core/nutrition/goals.ts";

const day = new Date(2026, 11, 17);
const man: PlanInput = { sex: "male", birthYear: 1996, birthMonth: 12, heightCm: 180, weightKg: 80, activityLevel: "inactive", goal: "lose", targetWeightKg: 72, paceKg: 0.5 };

describe("Günlük plan · Mifflin-St Jeor", () => {
  it("30 yaş erkek, hareketsiz, haftada 0,5 kg verme", () => {
    expect(dailyPlan(man, day)).toMatchObject({
      age: 30, bmr: 1780, tdee: 2136, kcal: 1590, clamped: false, delta: -546,
      protein: 144, fat: 48, carbs: 146, fiber: 22, waterMl: 2000, weeks: 17, goal: "lose",
    });
  });

  it("kadın, az hareketli, koruma: çarpan 1,375 ve açık yok", () => {
    const p = dailyPlan({ ...man, sex: "female", birthYear: 2001, heightCm: 165, weightKg: 63, activityLevel: "low", goal: "maintain" }, day)!;
    expect(p).toMatchObject({ bmr: 1375, kcal: 1890, delta: -1, weeks: null, goal: "maintain", waterMl: 1600 });
  });

  it("hareketsiz biri ağır hedefte bile alt sınırın altına inmez", () => {
    const p = dailyPlan({ ...man, sex: "female", birthYear: 1986, heightCm: 160, weightKg: 50, paceKg: 1, targetWeightKg: 45 }, day)!;
    expect(p).toMatchObject({ kcal: 1200, clamped: true, delta: -167, weeks: 33 });
  });

  it("çok hareketli bile makul kalır: 80 kg erkek koruma 3.000 kcal altı", () => {
    const p = dailyPlan({ ...man, activityLevel: "very", goal: "maintain" }, day)!;
    expect(p.kcal).toBe(3070);
    expect(dailyPlan({ ...man, activityLevel: "inactive", goal: "maintain" }, day)!.kcal).toBe(2140);
  });

  it("hedef kilo yönü tutmazsa koruma planı uygulanır", () => {
    expect(dailyPlan({ ...man, targetWeightKg: 85 }, day)?.goal).toBe("maintain");
    expect(dailyPlan({ ...man, goal: "gain", targetWeightKg: 75 }, day)?.goal).toBe("maintain");
    expect(dailyPlan({ ...man, goal: "gain", targetWeightKg: 84, paceKg: 0.25 }, day)).toMatchObject({ kcal: 2410, weeks: 17 });
  });

  it("fazla kiloda protein sağlıklı aralığın üst ucuna göre hesaplanır", () => {
    expect(dailyPlan({ ...man, weightKg: 120 }, day)?.protein).toBe(145);
  });

  it("eksik veya desteklenmeyen profilde plan üretmez", () => {
    for (const d of [{ sex: null }, { birthYear: null }, { birthYear: 2012 }, { heightCm: 300 }, { weightKg: null }, { activityLevel: null }] as Partial<PlanInput>[])
      expect(dailyPlan({ ...man, ...d }, day)).toBeNull();
  });

  it("VKİ sınıfı, ideal kilo ve sağlıklı aralık", () => {
    expect(weightRange(180)).toEqual({ idealKg: 71.3, healthyKg: [59.9, 80.7] });
    expect(dailyPlan(man, day)?.bmi).toBeCloseTo(24.69, 2);
    expect([17, 22, 27, 33].map((b) => bmiClass(b).label)).toEqual(["Zayıf", "Normal", "Fazla kilolu", "Obez"]);
  });
});
