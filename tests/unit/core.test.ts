import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as fc from "fast-check";
import type { Manifest, PackFile } from "@/data/pack.ts";
import { computeEntry, sumNutrients, scale, recipePer100, servingTo100, availableCarbsFromTotal, atwaterKcal, isAtwaterInconsistent, UnitMismatchError, InvalidQuantityError, kcalFromKj, saltFromSodiumMg } from "@/core/nutrition/calc.ts";
import { validatePer100, parseServing } from "@/core/nutrition/validate.ts";
import { emptyNutrients, type Food, type Nutrients } from "@/core/nutrition/types.ts";
import { parseBarcode, hasValidCheckDigit, upcEToUpcA, gtinFromDigitalLink, BarcodeError } from "@/core/barcode.ts";
import { foldTr, stemTr, parseDecimal, fmtG, fmtKcal } from "@/core/text.ts";
import { bmiView } from "@/core/bmi.ts";
import { metKcal, volumeKg } from "@/core/exercises.ts";

const n = (o: Partial<Nutrients>): Nutrients => ({ ...emptyNutrients(), ...o });
const food = (o: Partial<Food> = {}): Food => ({
  id: "t:1",
  nameTr: "Deneme",
  state: "raw",
  basis: "g",
  per100: n({ kcal: 112, protein: 22.5, carbs: 0, fat: 1.93 }),
  carbsConvention: "available",
  servings: [{ label: "1 dilim", amount: 25 }],
  packageSize: { amount: 400, unit: "g" },
  source: { kind: "usda", ref: "1", retrievedAt: "2026-01-01", license: "CC0" },
  confidence: "reference_db",
  checks: { atwaterDeviationPct: null, issues: [] },
  ...o,
});

describe("hesap motoru — altın değerler", () => {
  // Elle hesaplanmış beklenen değerler: per100 × miktar / 100
  const cases: [string, Partial<Nutrients>, number, number][] = [
    ["tavuk göğsü 114 g", { kcal: 112 }, 114, 127.68],
    ["yoğurt 200 g", { kcal: 77.3 }, 200, 154.6],
    ["ekmek 60 g", { kcal: 245 }, 60, 147],
    ["zeytinyağı 10 g", { kcal: 884 }, 10, 88.4],
    ["elma 180 g", { kcal: 48 }, 180, 86.4],
    ["süt 250 ml", { kcal: 61 }, 250, 152.5],
    ["0 g", { kcal: 300 }, 0, 0],
    ["1 g", { kcal: 900 }, 1, 9],
    ["1000 g", { kcal: 52 }, 1000, 520],
    ["ondalık 37,5 g", { kcal: 389 }, 37.5, 145.875],
  ];
  it.each(cases)("%s", (_l, per100, g, kcal) => {
    const r = computeEntry(food({ per100: n(per100) }), { mode: "base", amount: g, unit: "g" });
    expect(r.kcal).toBeCloseTo(kcal, 9);
  });

  it("porsiyon × adet ve paket", () => {
    const f = food();
    expect(computeEntry(f, { mode: "serving", servingIndex: 0, count: 2 }).kcal).toBeCloseTo((112 * 50) / 100, 9);
    expect(computeEntry(f, { mode: "package", count: 0.5 }).kcal).toBeCloseTo((112 * 200) / 100, 9);
  });

  it("eksik değer eksik kalır, 0 sayılmaz", () => {
    const r = computeEntry(food(), { mode: "base", amount: 100, unit: "g" });
    expect(r.fiber).toBeNull();
    const t = sumNutrients([r, n({ kcal: 50, fiber: 3 })]);
    expect(t.fiber.value).toBe(3);
    expect(t.fiber.missing).toBe(1);
  });

  it("birim uyuşmazlığında hata (yoğunluk tahmini yapılmaz)", () => {
    expect(() => computeEntry(food(), { mode: "base", amount: 100, unit: "ml" })).toThrow(UnitMismatchError);
    expect(() => computeEntry(food(), { mode: "base", amount: -1, unit: "g" })).toThrow(InvalidQuantityError);
    expect(() => computeEntry(food({ packageSize: undefined }), { mode: "package", count: 1 })).toThrow(InvalidQuantityError);
  });

  it("pişmiş ağırlığı olmayan tarif yalnızca porsiyonla", () => {
    const totals = n({ kcal: 1200, protein: 60 });
    const f = food({ recipe: { totals, rawWeight: 900, cookedWeight: null, servings: 4 }, servings: [{ label: "1 porsiyon", amount: 1 }] });
    expect(computeEntry(f, { mode: "serving", servingIndex: 0, count: 1 }).kcal).toBe(300);
    expect(() => computeEntry(f, { mode: "base", amount: 100, unit: "g" })).toThrow(InvalidQuantityError);
    expect(recipePer100(totals, 1500).kcal).toBeCloseTo(80, 9);
  });

  it("porsiyon bazlı etiket 100 g'a çevrilir", () => {
    expect(servingTo100(n({ kcal: 150, protein: 6 }), 30).kcal).toBeCloseTo(500, 9);
  });

  it("dönüşümler", () => {
    expect(kcalFromKj(418.4)).toBeCloseTo(100, 9);
    expect(saltFromSodiumMg(400)).toBeCloseTo(1, 9);
    expect(availableCarbsFromTotal(42.7, 6)).toBeCloseTo(36.7, 9);
    expect(availableCarbsFromTotal(20, null)).toBeNull();
    expect(availableCarbsFromTotal(0, null)).toBe(0);
  });

  it("Atwater tutarlılığı (%15 ve 10 kcal birlikte)", () => {
    expect(atwaterKcal(n({ protein: 10, carbs: 10, fat: 10, fiber: 0 }))).toBeCloseTo(170, 9);
    expect(isAtwaterInconsistent(n({ kcal: 300, protein: 10, carbs: 10, fat: 10, fiber: 0 }))).toBe(true);
    expect(isAtwaterInconsistent(n({ kcal: 175, protein: 10, carbs: 10, fat: 10, fiber: 0 }))).toBe(false);
  });
});

describe("hesap motoru — özellik testleri", () => {
  const val = fc.option(fc.double({ min: 0, max: 100, noNaN: true }), { nil: null });
  const per100 = fc.record({ kcal: fc.option(fc.double({ min: 0, max: 900, noNaN: true }), { nil: null }), protein: val, carbs: val, fat: val, fiber: val, sugar: val, satFat: val, salt: val });

  it("ölçekleme doğrusal: a + b gram = a gram + b gram", () => {
    fc.assert(
      fc.property(per100, fc.double({ min: 0, max: 2000, noNaN: true }), fc.double({ min: 0, max: 2000, noNaN: true }), (p, a, b) => {
        const s = scale(p, a + b);
        const t = sumNutrients([scale(p, a), scale(p, b)]);
        for (const k of Object.keys(p) as (keyof Nutrients)[]) {
          if (p[k] == null) expect(s[k]).toBeNull();
          else expect(Math.abs(s[k]! - t[k].value!)).toBeLessThan(1e-6);
        }
      }),
    );
  });

  it("gün toplamı ham değerlerden: gösterimdeki yuvarlama farkı kayıt başına ≤ 0,5 kcal", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.double({ min: 0, max: 900, noNaN: true }), fc.double({ min: 0, max: 500, noNaN: true })), { minLength: 1, maxLength: 30 }), (items) => {
        const list = items.map(([k, g]) => scale(n({ kcal: k }), g));
        const total = sumNutrients(list).kcal.value!;
        const roundedSum = list.reduce((s, x) => s + Math.round(x.kcal!), 0);
        expect(Math.abs(Math.round(total) - roundedSum)).toBeLessThanOrEqual(0.5 * list.length + 0.5);
      }),
    );
  });
});

describe("doğrulama", () => {
  it("geçerli kayıt", () => {
    expect(validatePer100(n({ kcal: 112, protein: 22.5, carbs: 0, fat: 1.9 })).ok).toBe(true);
  });
  it("reddedilenler", () => {
    expect(validatePer100(emptyNutrients()).ok).toBe(false);
    expect(validatePer100(n({ kcal: 1700 })).ok).toBe(false); // kJ yanlışlıkla kcal yazılmış
    expect(validatePer100(n({ kcal: 902, fat: 100 })).ok).toBe(true); // USDA saf yağ
    expect(validatePer100(n({ kcal: 100, protein: 120 })).ok).toBe(false);
    expect(validatePer100(n({ kcal: 400, protein: 40, carbs: 40, fat: 30 })).ok).toBe(false);
  });
  it("işaretler", () => {
    expect(validatePer100(n({ kcal: 100, carbs: 10, sugar: 20 })).flags).toContain("sugar_gt_carbs");
    expect(validatePer100(n({ protein: 10, carbs: 10, fat: 10, fiber: 0 })).flags).toContain("energy_calculated");
  });
  it("porsiyon ayrıştırma", () => {
    expect(parseServing("1 dilim (25 g)")).toEqual({ label: "1 dilim", amount: 25, unit: "g" });
    expect(parseServing("250 ml")).toMatchObject({ amount: 250, unit: "ml" });
    expect(parseServing("2 x 15 g")).toMatchObject({ amount: 30, unit: "g" });
    expect(parseServing("33 cl")).toMatchObject({ amount: 330, unit: "ml" });
    expect(parseServing("1 kase")).toBeNull();
  });
});

describe("barkod", () => {
  it("kontrol hanesi", () => {
    expect(hasValidCheckDigit("8690504055037")).toBe(true);
    expect(hasValidCheckDigit("8690504055038")).toBe(false);
    expect(hasValidCheckDigit("96385074")).toBe(true);
  });
  it("UPC-A ve UPC-E", () => {
    expect(parseBarcode("036000291452").code).toBe("0036000291452");
    expect(upcEToUpcA("04252614")).toBe("042100005264");
  });
  it("GS1 Digital Link QR", () => {
    expect(gtinFromDigitalLink("https://id.gs1.org/01/08690504055037/10/ABC")).toBe("08690504055037");
    expect(parseBarcode("https://id.gs1.org/01/08690504055037", "qr_code").code).toBe("8690504055037");
    expect(() => parseBarcode("https://example.com/menu", "qr_code")).toThrow(BarcodeError);
  });
  it("geçersiz barkod reddedilir", () => {
    expect(() => parseBarcode("8690504055038")).toThrow(BarcodeError);
    expect(() => parseBarcode("12345")).toThrow(BarcodeError);
  });
});

describe("Türkçe metin", () => {
  it("harf katlama ve kök", () => {
    expect(foldTr("Şekerli Çörek ĞÜÖI")).toBe("sekerli corek guoi");
    expect(stemTr(foldTr("göğsü"))).toBe(stemTr(foldTr("göğüs")));
    expect(stemTr(foldTr("peyniri"))).toBe(stemTr(foldTr("peynir")));
    expect(stemTr(foldTr("çorbası"))).toBe("corba");
    expect(stemTr("eti")).toBe("et");
  });
  it("ondalık virgül", () => {
    expect(parseDecimal("1,5")).toBe(1.5);
    expect(parseDecimal("2.25")).toBe(2.25);
    expect(parseDecimal("abc")).toBeNull();
    expect(fmtG(1.25)).toMatch(/^1,[23]$/);
    expect(fmtKcal(1018.4)).toBe("1.018");
  });
});

describe("VKİ ve egzersiz", () => {
  const now = new Date(2026, 11, 17);
  it("yaşa uygun gösterim", () => {
    expect(bmiView(70, 175, 1990, now)).toMatchObject({ kind: "adult", elderly: false });
    expect(bmiView(70, 175, 1950, now)).toMatchObject({ kind: "adult", elderly: true });
    expect(bmiView(40, 150, 2012, now).kind).toBe("youth");
    expect(bmiView(15, 100, 2023, now).kind).toBe("hidden");
    expect(bmiView(70, null, 1990, now).kind).toBe("hidden");
  });
  it("MET ve hacim", () => {
    expect(metKcal(8, 70, 30)).toBeCloseTo(280, 9);
    expect(metKcal(8, null, 30)).toBeNull();
    expect(volumeKg([{ reps: 10, weightKg: 60 }, { reps: 8, weightKg: null }])).toBe(600);
  });
});

describe("arama sıralaması", async () => {
  const { rerank, searchFoods, refreshUserDocs, _test } = await import("@/data/search.ts");
  const refstore = await import("@/data/refstore.ts");

  describe("çevrimdışı paketler", () => {
    let packs: PackFile[];
    beforeAll(() => {
      const read = (file: string) => JSON.parse(readFileSync(join("public", "data", file), "utf8"));
      const manifest: Manifest = read("manifest.json");
      packs = manifest.packages.map((p) => read(p.file));
      vi.spyOn(refstore, "loadAllPacks").mockResolvedValue({ manifest, packs });
    });
    afterAll(() => {
      _test.reset();
      vi.restoreAllMocks();
    });

    it.each([
      ["süt", "Milk, whole"],
      [" SUT ", "Milk, whole"],
      ["peynir", "Cheese, feta"],
      ["yumurta", "Egg, whole, raw, fresh"],
      ["ekmek", "Bread, white"],
      ["pilav", "Rice pilaf"],
    ])("%s için ilk sonuç temel USDA kaydıdır", async (query, description) => {
      const [first] = await searchFoods(query, 1);
      expect(first).toMatchObject({ dataset: expect.stringMatching(/^usda-/), alt: description });
    });

    it("her temel sorgunun tek bir öncelikli kaydı vardır ve ilk sırada gösterilir", async () => {
      const queries = new Set<string>();
      for (const pack of packs) {
        for (const f of pack.foods) {
          for (const q of f.pop?.split("|") ?? []) {
            expect(queries.has(q), q).toBe(false);
            queries.add(q);
            const [first] = await searchFoods(q, 1);
            expect.soft(first?.id, q).toBe(pack.dataset + ":" + f.i);
          }
        }
      }
      expect(queries.size).toBeGreaterThan(200);
    });

    it("marka ve özel çeşit aramaları korunur", async () => {
      expect((await searchFoods("sushi roll")).some((hit) => hit.name === "Suşi rulosu, somon")).toBe(true);
      expect((await searchFoods("sütaş süt", 1))[0].dataset).toBe("off-tr");
      expect((await searchFoods("yumurta haşlanmış", 1))[0].name).toMatch(/haşlanmış/i);
    });

    it("kullanıcının kendi süt kaydı genel kaydın önünde kalır", async () => {
      const { saveUserFood } = await import("@/data/repo.ts");
      const { db, setDb, TabakDB } = await import("@/data/db.ts");
      const previous = db();
      const isolated = new TabakDB("Tabak-test-arama");
      setDb(isolated);
      try {
        const userFood = await saveUserFood(food({ nameTr: "Süt" }));
        await refreshUserDocs();
        expect((await searchFoods("süt", 1))[0].id).toBe(userFood.id);
      } finally {
        setDb(previous);
        isolated.close();
        await refreshUserDocs();
      }
    });
  });

  it("sorguda olmayan özel çeşit geri düşer", () => {
    const r = rerank("mercimek pişmiş", [
      { name: "Mercimek, filizlenmiş, pişmiş", score: 10, tier: 2 },
      { name: "Mercimek, olgun tohum, pişmiş, haşlanmış, tuzsuz", score: 9, tier: 2 },
    ]);
    expect(r[0].name).toMatch(/olgun/);
    const r2 = rerank("filizlenmiş mercimek", [
      { name: "Mercimek, olgun tohum, pişmiş", score: 9, tier: 2 },
      { name: "Mercimek, filizlenmiş, pişmiş", score: 10, tier: 2 },
    ]);
    expect(r2[0].name).toMatch(/filizlenmiş/);
  });
});

describe("DSÖ 5–19 yaş VKİ", async () => {
  const { lmsZ, normCdf, whoBmiZ, bmiView: view, youthClass } = await import("@/core/bmi.ts");
  const { WHO_BMI_MALE, WHO_BMI_FEMALE } = await import("@/core/who-bmi-lms.ts");
  it("tablo 61–228 ay, iki cinsiyet; DSÖ dosyasındaki ilk satır", () => {
    expect(WHO_BMI_MALE).toHaveLength(168);
    expect(WHO_BMI_FEMALE).toHaveLength(168);
    expect(WHO_BMI_MALE[0]).toEqual([-0.7387, 15.2641, 0.0839]);
  });
  it("LMS: medyan z=0, +2 SS değeri z=2, ±3 SS ötesinde sürekli", () => {
    const [L, M, S] = WHO_BMI_FEMALE[120 - 61];
    const sd = (k: number) => M * Math.pow(1 + L * S * k, 1 / L);
    expect(lmsZ(M, L, M, S)).toBeCloseTo(0, 9);
    expect(lmsZ(sd(2), L, M, S)).toBeCloseTo(2, 9);
    expect(lmsZ(sd(-2), L, M, S)).toBeCloseTo(-2, 9);
    expect(lmsZ(sd(3) + 1e-9, L, M, S)).toBeCloseTo(3, 6);
    expect(lmsZ(sd(3) + (sd(3) - sd(2)), L, M, S)).toBeCloseTo(4, 9);
    expect(lmsZ(sd(-3) - (sd(-2) - sd(-3)), L, M, S)).toBeCloseTo(-4, 9);
  });
  it("normal dağılım ve sınıflar", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normCdf(-1)).toBeCloseTo(0.1587, 3);
    expect(youthClass(2.1)).toMatch(/obezite/);
    expect(youthClass(1.5)).toMatch(/fazla kilolu/);
    expect(youthClass(0)).toMatch(/normal/);
    expect(youthClass(-2.5)).toMatch(/^DSÖ: zayıflık/);
    expect(youthClass(-3.2)).toMatch(/ileri zayıflık/);
  });
  it("yaşa ve cinsiyete göre görünüm", () => {
    const now = new Date(2026, 11, 17); // Aralık 2026
    expect(whoBmiZ(15.2641, 61, "male")).toBeCloseTo(0, 6);
    const v = view(40, 150, 2014, now, 6, "male"); // 12 yaş 6 ay = 150 ay
    expect(v).toMatchObject({ kind: "youth", months: 150, approxAge: false });
    if (v.kind !== "youth") throw new Error();
    expect(v.z).toBeCloseTo(whoBmiZ(40 / 1.5 ** 2, 150, "male"), 9);
    expect(v.percentile).toBeCloseTo(normCdf(v.z!) * 100, 9);
    const noSex = view(40, 150, 2014, now, 6, null);
    expect(noSex).toMatchObject({ kind: "youth", z: null });
    expect(view(40, 150, 2014, now, null, "female")).toMatchObject({ kind: "youth", approxAge: true });
    expect(view(15, 100, 2022, now, 1, "male").kind).toBe("hidden"); // 59 ay
    expect(view(70, 175, 2006, now, 12, "male").kind).toBe("adult"); // 240 ay
  });
});
