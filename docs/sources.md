# Veri kaynakları ve lisanslar

Tabak'taki besin değerleri üç kaynaktan gelir. Her kayıt kendi kaynağını, sürümünü ve güven düzeyini taşır; uygulamada "Kaynak ve güven" kartında görünür. Ücretli servis, hesap ya da API anahtarı kullanılmaz.

| Kaynak | Ne içerir | Sürüm | Lisans | İndirme |
|---|---|---|---|---|
| USDA FoodData Central — Foundation Foods | Laboratuvar analizli temel gıdalar (çiğ et, sebze, meyve, tahıl) | 2026-10-29 | CC0 1.0 (kamu malı) | https://fdc.nal.usda.gov/download-datasets |
| USDA FoodData Central — SR Legacy | Eski standart referans tablosu; artık güncellenmiyor | 2018-04 | CC0 1.0 | aynı sayfa |
| USDA FoodData Central — FNDDS | ABD tariflerine göre hazırlanmış yemekler | 2024-10-31 | CC0 1.0 | aynı sayfa |
| Open Food Facts (Türkiye'de satılan ürünler) | Paketli ürünler, barkod, etiket fotoğrafları | 2026-12-17 dışa aktarımı | Veritabanı ODbL 1.0, içerik DbCL 1.0, fotoğraflar CC BY-SA 3.0 | Hugging Face `openfoodfacts/product-database` (`food.parquet`), hesap gerekmez |
| Open Food Facts canlı sorgu | Pakette olmayan barkodlar | anlık | aynı | `world.openfoodfacts.org/api/v2/product/<barkod>` (dakikada en çok 15 istek, kişisel veri gönderilmez) |

## Güven düzeyleri
- **Etiketten doğrulandı:** kullanıcı paketin üzerindeki tabloyu girdi. En yüksek öncelik.
- **Referans veritabanı:** USDA kaydı. Ortalama değerdir; marka ve tarif farkı olabilir.
- **Topluluk verisi:** Open Food Facts. Gönüllülerce girilmiştir, doğrulanmamıştır; etiketle karşılaştırılması önerilir.
- **Tahmini:** hızlı kcal girişi ya da makrolardan hesaplanan enerji.

## Atıf
Open Food Facts verisi ODbL koşuluyla kullanılır: veritabanından türetilen paket (`public/data/off-tr.json`) aynı lisansla paylaşılabilir ve kaynak belirtilmelidir. Ürün fotoğrafları yalnızca bağlantı olarak tutulur, uygulamaya kopyalanmaz.

## Güncelleme
`npm run data:update` paketleri yeniden üretir ve `docs/data-reports/` altına eklenen, çıkarılan ve değişen kayıtları listeleyen bir rapor yazar. `--off` ile OFF dışa aktarımı yeniden indirilir. USDA dosyaları elle indirilip `data-raw/usda/` altına açılır. Kalite özeti: [data-quality.md](data-quality.md).
