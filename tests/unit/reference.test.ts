import { dailyReference } from "@/core/nutrition/reference.ts";

const day = new Date(2026, 11, 17);
const profile = { birthYear: 2004, birthMonth: 12, sex: "female", heightCm: 165, activityLevel: "low" } as const;

describe("Günlük gereksinimler · DRI", () => {
  it("National Academies 2023, özet bölümündeki 22 yaş örneğini verir", () => {
    // https://www.ncbi.nlm.nih.gov/sites/books/NBK591034/
    expect(dailyReference(profile, 63, day)).toMatchObject({
      kcal: 2275, growth: 0, protein: [57, 199], carbs: [256, 370], fat: [51, 88], fiber: 25, totalWaterL: 2.7,
    });
  });

  it.each([
    [7, "male", 121, 24, "low", 1590, 15, 25],
    [11, "female", 145, 38, "active", 1995, 30, 26],
    [12, "male", 150, 40, "inactive", 2099, 25, 31],
    [16, "male", 175, 65, "very", 3610, 20, 38],
    [35, "female", 165, 60, "inactive", 1986, 0, 25],
  ] as const)("%i yaş · %s · ayrı katsayılar ve büyüme payı", (age, sex, heightCm, kg, activityLevel, kcal, growth, fiber) => {
    const p = { ...profile, birthYear: 2026 - age, sex, heightCm, activityLevel };
    expect(dailyReference(p, kg, day)).toMatchObject({ kcal, growth, fiber });
  });

  it("doğum ayından önce genç, doğum ayında yetişkin tablosunu kullanır", () => {
    const p = { ...profile, birthYear: 2007 };
    expect(dailyReference(p, 60, new Date(2026, 10, 30))).toMatchObject({ growth: 20, fiber: 26, totalWaterL: 2.3 });
    expect(dailyReference(p, 60, day)).toMatchObject({ growth: 0, fiber: 25, totalWaterL: 2.7 });
    expect(dailyReference({ ...p, birthYear: 1975 }, 60, day)?.fiber).toBe(21);
  });

  it("eksik, desteklenmeyen veya bozuk profilde sonuç üretmez", () => {
    for (const data of [{ birthMonth: null }, { birthYear: 2022 }, { birthMonth: 13 }, { sex: null },
      { activityLevel: null }, { heightCm: Infinity }, { birthYear: 2000.5 }]) {
      expect(dailyReference({ ...profile, ...data }, 63, day)).toBeNull();
    }
    for (const kg of [0, NaN, null, 405]) expect(dailyReference(profile, kg, day)).toBeNull();
  });
});
