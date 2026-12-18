# Veri kalitesi raporu

Oluşturma: 2026-12-17 · `npm run data:update` ile yeniden üretilir.

## Paketler

| Paket | Sürüm | Kayıt | Ret | İşaretli | Türkçe ad |
|---|---|---|---|---|---|
| Open Food Facts — Türkiye'de satılan ürünler | 2026-12-17 | 5492 | 437 | 1317 | — |
| USDA FoodData Central — FNDDS (Survey Foods) | 2024-10-31 | 5431 | 1 | 5477 | 3093 |
| USDA FoodData Central — Foundation Foods | 2026-10-29 | 424 | 0 | 145 | 285 |
| USDA FoodData Central — SR Legacy | 2018-04 | 7793 | 0 | 8319 | 4730 |

## usda-foundation

Toplam 424, alınan 424, reddedilen 0.

**İşaretler:** no_fiber_carbs 144, sugar_gt_carbs 1

**Değeri olmayan (null) kayıt sayısı:** kcal 50, protein 17, carbs 194, fat 31, fiber 190, sugar 263, satFat 250, salt 46

**Enerji ile makrolardan hesaplanan enerji arasındaki sapma:** medyan %3.8, %90'lık %8.6, %99'luk %15.7


## usda-srlegacy

Toplam 7793, alınan 7793, reddedilen 0.

**İşaretler:** srlegacy 7793, no_fiber_carbs 436, atwater 63, sugar_gt_carbs 27

**Değeri olmayan (null) kayıt sayısı:** kcal 0, protein 0, carbs 436, fat 0, fiber 562, sugar 1786, satFat 343, salt 84

**Enerji ile makrolardan hesaplanan enerji arasındaki sapma:** medyan %2.2, %90'lık %6.5, %99'luk %20.9


## usda-fndds

Toplam 5432, alınan 5431, reddedilen 1.

**İşaretler:** fndds 5431, sugar_gt_carbs 27, atwater 19

**Değeri olmayan (null) kayıt sayısı:** kcal 0, protein 0, carbs 0, fat 0, fiber 0, sugar 0, satFat 0, salt 0

**Enerji ile makrolardan hesaplanan enerji arasındaki sapma:** medyan %1.8, %90'lık %5.7, %99'luk %20.0

**Ret nedenleri:**

- Hiçbir besin değeri yok.: 1


## off-tr

Toplam 5929, alınan 5492, reddedilen 437.

**İşaretler:** off_old 727, off_serving_based 383, atwater 194, energy_calculated 4, satfat_gt_fat 4, sugar_gt_carbs 5

**Değeri olmayan (null) kayıt sayısı:** kcal 0, protein 120, carbs 71, fat 128, fiber 2522, sugar 750, satFat 844, salt 1340

**Enerji ile makrolardan hesaplanan enerji arasındaki sapma:** medyan %0.7, %90'lık %7.8, %99'luk %76.9

**Ret nedenleri:**

- Hiçbir besin değeri yok.: 142
- Protein + karbonhidrat + yağ + lif 100 g'ı aşıyor: 126
- Ürün adı yok.: 125
- Enerji yok ve makrolardan hesaplanamıyor.: 32
- Enerji 0–900 kcal aralığı dışında: 15
- Karbonhidrat 0–100 g aralığı dışında: 4
- Protein 0–100 g aralığı dışında: 3
- Yağ 0–100 g aralığı dışında: 2
- Lif 0–100 g aralığı dışında: 1
- Şeker 0–100 g aralığı dışında: 1
- Doymuş yağ 0–100 g aralığı dışında: 1

## Kurallar

- Eksik değer 0 sayılmaz, null kalır; toplamlarda "değer yok" sayısı ayrıca gösterilir.
- Ret: herhangi bir makro 0–100 g dışında, enerji 0–905 kcal dışında, protein+karbonhidrat+yağ+lif > 102 g ya da hiç değer yok.
- İşaret (kayıt kullanılır, kullanıcıya gösterilir): enerji makrolardan %15 ve 10 kcal'den fazla sapıyor, şeker > karbonhidrat, doymuş yağ > yağ, enerji hesaplanmış, OFF porsiyon bazlı ya da 24 aydan eski.
