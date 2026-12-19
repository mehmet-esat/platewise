import { offToPack } from "@/data/off-live.ts";
import { describe, expect, it } from "vitest";
import { englishSearch, englishTitles, largePhoto, photoKey } from "@/data/photos.ts";
import { packPhoto } from "@/data/pack.ts";

describe("fotoğraf adresleri", () => {
  it("paketteki OFF ön yüz fotoğrafından adres kurar", () => {
    expect(packPhoto({ i: "8690767774874", bc: "8690767774874", fi: "tr.12" })).toBe(
      "https://images.openfoodfacts.org/images/products/869/076/777/4874/front_tr.12.200.jpg",
    );
    expect(packPhoto({ i: "12345678", fi: "en.3" })).toBe("https://images.openfoodfacts.org/images/products/12345678/front_en.3.200.jpg");
    expect(packPhoto({ i: "8690767774874" })).toBeUndefined();
  });

  it("yemeklerde sabit Commons dosyasını kullanır, kapakta büyük boyu ister", () => {
    const u = packPhoto({ i: "kirma-borek", im: "Kırma börek.jpg" })!;
    expect(u).toBe("https://commons.wikimedia.org/wiki/Special:FilePath/K%C4%B1rma%20b%C3%B6rek.jpg?width=330");
    expect(largePhoto(u)).toContain("?width=960");
    expect(largePhoto("https://images.openfoodfacts.org/images/products/869/076/777/4874/front_tr.12.200.jpg")).toMatch(/\.400\.jpg$/);
  });

  it("adres varsa arama yapılmaz; pakette fotoğrafı olmayan ürün sorgulanmaz", () => {
    expect(photoKey({ dataset: "off-tr", ref: "8690767774874", photoUrl: "https://images.openfoodfacts.org/x.200.jpg" })).toMatchObject({ source: "url", origin: "off" });
    expect(photoKey({ dataset: "off-tr", ref: "8690767774874", fromPack: true })).toBeNull();
    // Eski günlük kaydı (adres yok): barkodla sorgulanır
    expect(photoKey({ dataset: "off-tr", ref: "8690767774874" })).toMatchObject({ source: "off", query: ["8690767774874"] });
  });

  it("USDA açıklamasından madde adları ve arama sözcükleri", () => {
    expect(englishTitles("Candies, milk chocolate")).toContain("Milk chocolate");
    expect(englishTitles("Peppers, banana, raw")[0]).toBe("Banana pepper");
    expect(englishTitles("Nuts, hazelnuts or filberts")).toContain("Hazelnut");
    expect(englishSearch("Candies, white chocolate")).toBe("white chocolate candies");
    expect(englishSearch("Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt")).toBe("chickpeas");
  });
});

describe("canlı OFF ön yüz fotoğrafı", () => {
  const base = { code: "4006381333931", product_name: "Deneme", nutriments: { "energy-kcal_100g": 420, proteins_100g: 9, carbohydrates_100g: 60, fat_100g: 14 } };
  it("fotoğraf aynı yanıttan alınır, ikinci istek gerekmez", () => {
    const { pack } = offToPack({ ...base, image_front_small_url: "https://images.openfoodfacts.org/images/products/400/638/133/3931/front_de.42.200.jpg" });
    expect(pack?.fi).toBe("de.42");
    expect(packPhoto(pack!)).toBe("https://images.openfoodfacts.org/images/products/400/638/133/3931/front_de.42.200.jpg");
  });
  it("fotoğrafı yoksa sorulduğu işaretlenir ve ayrıca sorgulanmaz", () => {
    const { pack } = offToPack(base);
    expect(pack?.fi).toBe("-");
    expect(packPhoto(pack!)).toBeUndefined();
    expect(photoKey({ dataset: "off-live", barcode: base.code, photoChecked: true, fromPack: true })).toBeNull();
  });
});
