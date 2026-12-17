# Tabak — İlerleme

Son güncelleme: 17.12.2026 20:20. Plan: `../plans/02-Beslenme-Plan.md`.

## Tamamlanan (testle doğrulandı, ekranı incelendi)
- **Veri hattı (USDA):** `npm run data:usda` → `public/data/usda-foundation.json` (424), `usda-srlegacy.json` (7.793), `usda-fndds.json` (5.431; 1 ret: "Milk, human", hiçbir değer yok). Manifestte SHA-256, kayıt/ret sayısı, lisans, sürüm.
  - Enerji önceliği 208 → 958 → 957 → kJ/4,184; yoksa makrolardan hesaplanıp işaretlenir. Karbonhidrat lif hariç (toplam − lif); lif yoksa null + ham toplam saklanır. Tuz = sodyum × 2,5.
- **Veri hattı (Open Food Facts Türkiye):** resmi Parquet dışa aktarımından DuckDB ile 5.929 ürün → `off-tr.json` 5.492 ürün (437 ret). 2.178 üründe etiket fotoğrafı bağlantısı, 675 ürün ml bazlı. Hesap açılmadı.
- **USDA Türkçe adları:** sözlük tabanlı çeviri. Foundation 285/424, SR Legacy 4.730/7.793, FNDDS 3.092/5.432 tam çevrildi; kalanlar İngilizce gösterilir, Türkçe anahtar kelimeyle aranabilir.
- **Güncelleme ve kalite:** `npm run data:update` (paketleri yeniden üretir, `docs/data-reports/` değişiklik raporu, `docs/data-quality.md` kalite özeti). Kaynaklar ve lisanslar: `docs/sources.md`.
- **Hesap motoru, doğrulama, barkod, Türkçe metin, VKİ, MET:** birim testleriyle (aşağıda).
- **Besin arama ve ekleme:** Türkçe harf katlama + kök bulma, öncelik sırası, sorguda olmayan özel çeşitleri (filizlenmiş, yapışkan, bebek maması…) geri iten yeniden sıralama. E2E: ara → ilk sonuç → 150 g → Öğle'de 168 kcal.
- **Kayıt düzenleme, silme, 10 sn geri al:** E2E (150 → 200 g = 224 kcal, sil, geri al).
- **Etiketten ürün girişi:** E2E (ürün kaydedilir, aramada ilk sırada çıkar).
- **Su:** E2E (2 bardak, son kaydı sil, geri al).
- **Aktivite:** E2E (35 dk, 3,2 km kaydedilir, Bugün'de görünür; kaloriden düşülmez).
- **Vücut ölçümü:** E2E (72,5 kg kaydedilir, listede görünür).
- **Tarifler:** E2E (malzeme seçmek için aramaya gidip dönünce taslak korunur, 400 g mercimek ÷ 4 porsiyon = 116 kcal, kaydedilir, listede görünür).
- **Yedekleme:** E2E (yedek indirilir, adı `tabak-yedek-YYYY-AA-GG.json`, boş bir tarayıcıya birleştirme ile geri yüklenir, kayıtlar aynı). Birim: değiştirilmiş/kesik/yeni şemalı dosya reddedilir, hiçbir şey yazılmaz; işlem öncesi anlık görüntü; anlık görüntüye dönüş; CSV.
- **Çevrimdışı kurulum (PWA):** üretim derlemesi + E2E: service worker 28 dosyayı (veri paketleri dahil, 7,8 MB) önbelleğe alır; internet kesikken uygulama açılır ve arama çalışır. Manifest Türkçe, 192/512 simge, `standalone`.
- **Ekranlar (14):** Bugün, Besin ekle, Geçmiş, Menü, Ayarlar, Yedekleme, Tariflerim, Yeni tarif, Aktivite, Aktivite ekle, İlerleme, Vücut, Etiketten gir, Barkod. E2E her biri 360/768/1440 px × açık/koyu temada örnek veriyle açılır: yatay taşma yok, axe "ciddi/kritik" ihlal yok. 360 px açık/koyu ve 1440 px açık ekran görüntüleri tek tek incelendi.

- **5–19 yaş VKİ:** DSÖ 2007 VKİ-yaş referansı (resmî xlsx → `src/core/who-bmi-lms.ts`, `scripts/data/build-who.py`), LMS z-skoru, |z|>3 için DSÖ düzeltmesi, persentil, nötr DSÖ aralık adı, isteğe bağlı doğum ayı (yoksa yaş yaklaşık ve bu belirtilir), cinsiyet seçilmemişse açıklama. Birim + E2E, ekran incelendi (12 yaş 11 ay, VKİ 17,8 → persentil 43, z −0,2).
- **Barkod kamerası:** sahte kamera (Chromium `--use-file-for-fake-video-capture`, `scripts/make-barcode-fixture.mjs` ile üretilen EAN-13 görüntüsü) üzerinden yerel zxing-wasm okuyor, Türkiye paketindeki ürün açılıyor. Geçersiz kontrol hanesi ekran okuyucuya duyurulur.
- **Canlı OFF sorgusu:** taklit sunucuyla E2E (bulunur, önbelleğe alınır, ikinci aramada istek gitmez, kişisel veri gönderilmez; bulunamayan barkod etiket formuna yönlendirilir). Gerçek API bir ürünle denendi, alanlar taklitle aynı.
- **OFF "Güncel mi?" karşılaştırması** ve **paket güncellenince kaydın işaretlenmesi → "Yeni değeri uygula"**: E2E.
- **Otomatik yedek klasörü:** tarayıcının özel test alanıyla (OPFS) E2E: ilk yedek yazılır, dosya doğrulamadan geçer, aynı gün ikinci kez yazılmaz, "Kapat" klasörü unutur ve dosyaya dokunmaz.
- **Hızlı kcal, önceki günü/dünkü öğünü kopyala, favoriler:** E2E.
- **İlerleme ve Vücut grafikleri:** 90 günlük veriyle 30 gün / 12 ay / egzersiz görünümleri açık ve koyu temada incelendi. Seyrek kilo ölçümlerinde çizgi noktaları birleştirir; makro çizgisi kayıt tutulmayan günleri bilerek boş bırakır.

## Devam eden (kod yazıldı, kısmen doğrulandı)
- **Otomatik yedek izni:** tarayıcı yeniden açıldığında gerçek bir klasör için izin isteme adımı ("İzin ver ve yedekle") otomatik testte denenemez (OPFS izni hep verilidir). Kurulumda kullanıcıyla denenecek.
- **Gerçek kamera:** sahte kamerayla doğrulandı; telefon kamerasıyla N13'te denenecek.

## Eksik kalan
- N13: bilgisayara ve telefona kurulum kullanıcıyla birlikte yapılacak.

## Test edilemeyen (neden)
- Kamera ile barkod: geliştirme bilgisayarında kamera testi yapılmadı (elle barkod girişi yolu var).
- Otomatik yedek klasörü: tarayıcı klasör iznini yalnızca kullanıcı tıklamasıyla verir.
- Telefon kurulumu: N13'te kullanıcıyla.

## Bilinen sorunlar
- Tek sözcüklü genel aramalarda (ör. "süt", "peynir") markalı ya da kısa adlı OFF ürünleri genel USDA kaydının önüne geçebiliyor. Her satırda kaynak rozeti ve kcal görünür; seçim kullanıcıda.
- Çeviri kusurları kalıyor (ör. "roll" → "küçük ekmek"; "pumpernickel" çevrilmemiş).
- Bazı USDA Foundation kayıtlarında enerji ve makrolar yok (ör. "Oil, olive, extra light"); listede "—", aramada geri sıraya itildi.
- Ana paket 604 KB (gzip 185 KB); grafik kitaplığı ayrı parçada. Vite büyük parça uyarısı veriyor, işlevi etkilemiyor.

## Test sonuçları
- `npx tsc --noEmit`: 0 hata.
- Vitest: **46/46** geçti (hesap motoru altın değerleri, fast-check, doğrulama, barkod, metin, VKİ yetişkin + DSÖ 5–19 yaş LMS, MET, depolama, yedekleme, CSV, OFF eşleme, arama sıralaması).
- Playwright (sistem Edge, indirme yok): **30/30** geçti — akışlar (ekleme, düzenleme/geri al, etiket, su, aktivite, vücut, tarif, VKİ 5–19, hızlı kcal, gün/öğün kopyalama, favoriler, yedek indir/geri yükle, otomatik yedek klasörü), sahte kamerayla barkod, canlı OFF (taklit sunucu), paket güncelleme işareti, 90 günlük grafikler, 6 ekran taraması (14 ekran × 3 genişlik × 2 tema), 2 PWA (üretim derlemesi + önizleme).
- Kaynak karşılaştırması: **60/60** aynı (50 USDA kaydı ham FDC dosyasıyla, 10 OFF ürünü canlı siteyle), `docs/data-verification.md`.
- Derleme: `npm run build` 1,8 sn, uyarı yalnızca parça boyutu.
- Veri: USDA 13.648 kayıt (1 ret), OFF 5.492 ürün (437 ret).

## Karar günlüğü
- **Enerji üst sınırı 905 kcal:** USDA saf yağlarda 9,02 katsayısıyla 902 kcal yazıyor; sınırın amacı kJ/kcal karışıklığını yakalamak. 900'de kalsaydı zeytinyağı, tereyağı yağı vb. reddedilecekti.
- **Referans paketleri bellekte, IndexedDB'de değil:** paketler service worker önbelleğinden okunur; IndexedDB yalnızca kullanıcı verisi ve canlı OFF önbelleği için. Paket güncellemesi kullanıcı verisine dokunmaz.
- **Arama:** MiniSearch + Türkçe harf katlama + hafif kök bulma (iyelik eki, "göğsü→göğüs"). Kendi besinlerim ×3, Foundation ×1,6, SR ×1,35, OFF ×1,2, FNDDS ×1,1; enerji değeri olmayan ×0,3. Sonra yeniden sıralama: baş sözcük sorguyla aynıysa ×1,5, sorguda olmayan özel çeşit sözcüğü başına ×0,5, fazladan her niteleyici için hafif ceza. Neden: "mercimek pişmiş" filizlenmiş mercimeği, "pirinç beyaz pişmiş" yapışkan pirinci öne getiriyordu.
- **USDA besinlerinde varsayılan miktar gram:** USDA porsiyonları ABD ölçüleri (cup, oz); paketli üründe porsiyon varsayılan.
- **Playwright için sistem Edge'i (`channel: "msedge"`):** tarayıcı indirmeden testler ve simge üretimi.
- **Hesap açılmadı:** Hugging Face 429 iletisinin "hesap aç" önerisi uygulanmadı.
- **Gelecek günler gün şeridinde soluk değil, gri rakamla:** saydamlık metin kontrastını 4,5:1'in altına düşürüyordu (axe).
- **Su düğmesi için ayrı yazı rengi (`--water-ink`):** su mavisi açık zeminde 3,1:1 kalıyordu; grafik rengi aynı, yazı koyulaştırıldı (4,8:1).
- **Açılış işlemleri tek sefer:** geliştirmede StrictMode etkileri iki kez çağırdığı için günlük anlık görüntü yineleniyordu.
