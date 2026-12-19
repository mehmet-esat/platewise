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
