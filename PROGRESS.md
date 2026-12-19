# Tabak — İlerleme

Son güncelleme: 18.12.2026 20:20. Uygulamanın adı artık **Platewise** (paket kimliği `local.tabak.app` ve klasör adı değişmedi). Plan: `../plans/02-Beslenme-Plan.md`.

## Tamamlanan (testle doğrulandı, ekranı incelendi)
- **Veri hattı (USDA):** `npm run data:usda` → `public/data/usda-foundation.json` (424), `usda-srlegacy.json` (7.793), `usda-fndds.json` (5.431; 1 ret: "Milk, human", hiçbir değer yok). Manifestte SHA-256, kayıt/ret sayısı, lisans, sürüm.
  - Enerji önceliği 208 → 958 → 957 → kJ/4,184; yoksa makrolardan hesaplanıp işaretlenir. Karbonhidrat lif hariç (toplam − lif); lif yoksa null + ham toplam saklanır. Tuz = sodyum × 2,5.
- **Veri hattı (Open Food Facts Türkiye):** resmi Parquet dışa aktarımından DuckDB ile 5.929 ürün → `off-tr.json` 5.492 ürün (437 ret). 2.178 üründe etiket fotoğrafı bağlantısı, 675 ürün ml bazlı. Hesap açılmadı.
- **USDA Türkçe adları:** sözlük tabanlı çeviri. Foundation 285/424, SR Legacy 4.730/7.793, FNDDS 3.093/5.432 tam çevrildi; kalanlar İngilizce gösterilir, Türkçe anahtar kelimeyle aranabilir.
- **Güncelleme ve kalite:** `npm run data:update` (paketleri yeniden üretir, `docs/data-reports/` değişiklik raporu, `docs/data-quality.md` kalite özeti). Kaynaklar ve lisanslar: `docs/sources.md`.
- **Hesap motoru, doğrulama, barkod, Türkçe metin, VKİ, MET:** birim testleriyle (aşağıda).
- **Besin arama ve ekleme:** Türkçe harf katlama + kök bulma, öncelik sırası, sorguda olmayan özel çeşitleri (filizlenmiş, yapışkan, bebek maması…) geri iten yeniden sıralama. E2E: ara → ilk sonuç → 150 g → Öğle'de 168 kcal.
- **Kayıt düzenleme, silme, 10 sn geri al:** E2E (150 → 200 g = 224 kcal, sil, geri al).
- **Etiketten ürün girişi:** E2E (ürün kaydedilir, aramada ilk sırada çıkar).
- **Su:** E2E (2 bardak, son kaydı sil, geri al).
- **Aktivite:** E2E (35 dk, 3,2 km kaydedilir, Bugün'de görünür; kaloriden düşülmez).
- **Vücut ölçümü:** E2E (72,5 kg kaydedilir, listede görünür).
- **Tarifler:** E2E (malzeme seçmek için aramaya gidip dönünce taslak korunur, 400 g mercimek ÷ 4 porsiyon = 116 kcal, kaydedilir, listede görünür).
- **Yedekleme:** E2E (yedek indirilir, adı `platewise-yedek-YYYY-AA-GG.json`, boş bir tarayıcıya birleştirme ile geri yüklenir, kayıtlar aynı). Birim: değiştirilmiş/kesik/yeni şemalı dosya reddedilir, hiçbir şey yazılmaz; işlem öncesi anlık görüntü; anlık görüntüye dönüş; CSV.
- **Çevrimdışı kurulum (PWA):** üretim derlemesi + E2E: service worker 28 dosyayı (veri paketleri dahil, 7,8 MB) önbelleğe alır; internet kesikken uygulama açılır ve arama çalışır. Manifest Türkçe, 192/512 simge, `standalone`.
- **Ekranlar (14):** Bugün, Besin ekle, Geçmiş, Menü, Ayarlar, Yedekleme, Tariflerim, Yeni tarif, Aktivite, Aktivite ekle, İlerleme, Vücut, Etiketten gir, Barkod. E2E her biri 360/768/1440 px × açık/koyu temada örnek veriyle açılır: yatay taşma yok, axe "ciddi/kritik" ihlal yok. 360 px açık/koyu ve 1440 px açık ekran görüntüleri tek tek incelendi.

- **5–19 yaş VKİ:** DSÖ 2007 VKİ-yaş referansı (resmî xlsx → `src/core/who-bmi-lms.ts`, `scripts/data/build-who.py`), LMS z-skoru, |z|>3 için DSÖ düzeltmesi, persentil, nötr DSÖ aralık adı, isteğe bağlı doğum ayı (yoksa yaş yaklaşık ve bu belirtilir), cinsiyet seçilmemişse açıklama. Birim + E2E, ekran incelendi (12 yaş 11 ay, VKİ 17,8 → persentil 43, z −0,2).
- **Barkod kamerası:** sahte kamera (Chromium `--use-file-for-fake-video-capture`, `scripts/make-barcode-fixture.mjs` ile üretilen EAN-13 görüntüsü) üzerinden yerel zxing-wasm okuyor, Türkiye paketindeki ürün açılıyor. Geçersiz kontrol hanesi ekran okuyucuya duyurulur.
- **Canlı OFF sorgusu:** taklit sunucuyla E2E (bulunur, önbelleğe alınır, ikinci aramada istek gitmez, kişisel veri gönderilmez; bulunamayan barkod etiket formuna yönlendirilir). Gerçek API bir ürünle denendi, alanlar taklitle aynı.
- **OFF "Güncel mi?" karşılaştırması** ve **paket güncellenince kaydın işaretlenmesi → "Yeni değeri uygula"**: E2E.
- **Otomatik yedek klasörü:** tarayıcının özel test alanıyla (OPFS) E2E: ilk yedek yazılır, dosya doğrulamadan geçer, aynı gün ikinci kez yazılmaz, "Kapat" klasörü unutur ve dosyaya dokunmaz.
- **Hızlı kcal, önceki günü/dünkü öğünü kopyala, favoriler:** E2E.
- **İlerleme ve Vücut grafikleri:** 90 günlük veriyle 30 gün / 12 ay / egzersiz görünümleri açık ve koyu temada incelendi. Seyrek kilo ölçümlerinde çizgi noktaları birleştirir; makro çizgisi kayıt tutulmayan günleri bilerek boş bırakır.

- **Android kurulumu:** Capacitor 8, `local.tabak.app`, imzası kontrol edilmiş debug APK. Redmi Note 14'e USB ile kuruldu. Cihazdaki APK'nın SHA-256 değeri yerel derlemeyle aynı. WebView'da service worker kaydı ve yatay taşma yok. İlk sürümde açılış, süt araması, miktar ve yedek ekranları fiziksel cihazda incelendi. Son sürümde öğün paneli, ekleme menüsü ve geri hareketi cihazda doğrulandı.
- **Arama ve çeviri:** 100 genel sorgunun her birinde temel USDA kaydı önde. Aynı adlı kişisel kayıt önceliğini korur. Suşi, et ve ekmek bağlamında roll, koyu çavdar, feta ve pirinç pilavı adları düzeltildi. Dört paket doğrulandı. 19.140 kayıtta kimlikler ve besin değerleri önceki sürümle aynı.
- **Arayüz (mavi tema, 18.12):** kullanıcının verdiği referans görsele göre yeniden tasarlandı. Kobalttan buzula inen üst alan ve eş merkezli halkalar, büyük sayı ile enerji/su/aktivite arasında ‹ › geçişi ve hedefe ilerleme çubuğu, üç cam makro kutusu, "Öğünler / Aktivite / Su" sekmeleri (ok tuşlarıyla gezinilir), mavi tonlu öğün kartları (P/K/Y çipleri, + düğmesi, ⋯ ile öğün detayı), ortadan taşan lacivert + düğmeli beyaz alt çubuk. Öğün detayı ve besin detayı tam ekran yemek fotoğrafı (meals.png) ve altında yükselen panelde gösterilir; öğün detayında makro enerji payı sütunları var. Halkalar ekranın tepesinden çıkan sabit eş merkezli çizgilerdir. Hareketler: sayı sayarak değişir, seçili gün/sekme/segment işaretçisi kayar, kartlar sırayla belirir, sayfalar ve alt sayfalar kayarak açılır, + düğmesi dönerek × olur, öğün detayında kapak yakınlaşarak açılır ve makro sütunları dolar. "Hareketi azalt" açıkken hareketler kapanır. Yazı tipi Onest. Açık/koyu tema, 375 px ve 1280 px ekranları incelendi.
- **Günlük hedefler:** Kullanıcı talebiyle ilk planın otomatik tahmin kısıtı değişti. Ayarlar'da hareket düzeyi seçildiğinde DRI 2023 enerji tahmini, yaşa göre makro aralıkları, lif ve toplam su gösterilir. Kişisel referanslar saklanır. Kilo değişimi hedefi yok. Ulusal Akademiler örneği, çocuk ve yetişkin katsayıları, geçersiz profil ve eski yedekler test edildi.
- **Windows:** Başlat menüsündeki Tabak kısayolundan Edge uygulama penceresi açıldı. PWA manifesti yerel adreste doğrulandı.

- **Giriş ve kilo hedefli plan (18.12):** ilk açılışta karşılama → cinsiyet → doğum tarihi → boy ve kilo (canlı VKİ göstergesi) → hareket düzeyi → hedef (ver/koru/al, hedef kilo, haftalık 0,25–1 kg) → plan. Plan: Mifflin-St Jeor bazal metabolizma × hareket çarpanı (1,2/1,375/1,55/1,725), hedefe göre 1 kg ≈ 7.700 kcal açık/fazla, alt sınır kadın 1.200 / erkek 1.500 kcal. Protein 1,4 g/kg (koruma) ya da 1,8 g/kg (fazla kiloda sağlıklı aralığın üst ucundaki kilo), yağ %27–30, kalan karbonhidrat, lif 14 g/1.000 kcal, içme suyu EFSA. VKİ sınıfı, ideal kilo (VKİ 22), sağlıklı aralık (VKİ 18,5–24,9) ve tahmini varış tarihi gösterilir. Kilo bugünün ölçümü olarak kaydedilir. Ana sayfada "Hedef 1.630 kcal · 1.120 kaldı". "Atla" ile geçilebilir; Ayarlar → "Soruları baştan yanıtla" ile yeniden açılır. Birim (8 test, elle hesaplanmış değerler) + E2E (iki giriş testi, Ayarlar'dan hedef değiştirme). Açık/koyu tema 375 px'te incelendi.
- **Türk mutfağı paketi (18.12):** `npm run data:dishes` (`scripts/data/build-dishes.mjs`) → `public/data/tr-yemek.json`, 50 yemek (çorbalar, zeytinyağlılar, etli yemekler, kebaplar, pilavlar, mezeler, hamur işleri, tatlılar, ayran, çay) ve 190'dan fazla ad (ör. "ezo gelin", "yaprak dolması", "iskender", "gevrek"). Değerler `scripts/data/dishes.mjs`'teki standart ev tariflerinden USDA çiğ malzeme değerleriyle, pişmiş ağırlığa bölünerek hesaplanır. Her yemeğin sayfasında tarif ve malzemeler görünür; kaynak "Standart tarif". 42 genel sorguda (imam bayıldı, gözleme, cacık, musakka, iskender…) ilk sonuç bu pakettir.
- **Arama sonuçlarında fotoğraf (18.12):** fotoğraflar uygulamaya gömülmez; internet varken paketli ürünlerde Open Food Facts ön yüz fotoğrafı (barkodla, yalnızca ekranda görünen satırlar, dakikada en çok 30 istek), yemeklerde Vikipedi maddesinin görseli, USDA besinlerinde İngilizce Vikipedi görseli. Yalnızca adres önbelleğe alınır. Fotoğraf yoksa ya da yüklenemezse temsili simge. Besin ve öğün detayında kapak fotoğrafı ve "Temsili fotoğraf: Vikipedi" / "Fotoğraf: Open Food Facts" notu. 50 yemeğin madde adları tek tek denetlendi, yanlış yemeği gösterenler (ör. "Sote" için havuç) çıkarıldı.
- **Ad ve logo (18.12):** Platewise. İşaret: tabağı gösteren açık halka ve boşluğundan çıkan onay çizgisi. Uygulama içi logo, PWA simgeleri (192, 512, maskelenebilir), Android başlatıcı simgesi ve açılış ekranı yenilendi. Yedek ve CSV dosya adları `platewise-…`; eski `tabak-yedek` dosyaları geri yüklenebilir.
- **Telefonda deneme (19.12, Redmi Note 14):** yeni APK yüklendi. Mevcut kullanıcıda karşılama ekranı açılıyor; adımlar deneme değerleriyle geçildi (180 cm, 84 kg, hareketsiz, haftada 0,5 kg → 1.630 kcal, VKİ 25,9), plan kaydedilmedi. "karnıyarık" ve "ülker" aramalarında sonuçların hepsinde fotoğraf geldi. Konsol hatası yok.

## Devam eden (kod yazıldı, kısmen doğrulandı)
- **Otomatik yedek izni:** tarayıcı yeniden açıldığında gerçek bir klasör için izin isteme adımı ("İzin ver ve yedekle") otomatik testte denenemez (OPFS izni hep verilidir). Kurulumda kullanıcıyla denenecek.
- **Gerçek kamera:** sahte kamerayla doğrulandı; telefon kamerasıyla N13'te denenecek.

## Eksik kalan
- N13 kurulumları yapıldı. Fiziksel kamera, Android dosya aktarımı ve gerçek masaüstü klasör izninin kullanıcıyla son denemesi kaldı.

## Test edilemeyen (neden)
- Gerçek kamera izni ve ürün barkodu kullanıcı etkileşimi gerektiriyor. Kamera akışı Edge'de kontrollü video ile doğrulandı.
- Telefona deneme öğünü eklenmedi. Otomatik onay incelemesi kişisel veri içerebilen gerçek cihaz yedeğini Android paylaşım menüsüne açmayı reddetti. Hiçbir dosya gönderilmedi. JSON geri yükleme, CSV ve iptal yolları tarayıcı veya eklenti testleriyle doğrulandı. Gerçek paylaşım ve dosya seçerek geri yükleme denenmedi.
- Masaüstünde gerçek klasör izni yerine izole OPFS kullanıldı.

## Bilinen sorunlar
- Otomatik çevirinin kapsamadığı USDA adları İngilizce görünebilir.
- USDA besinlerinin fotoğrafı İngilizce adın ilk sözcüğünden bulunur; genel madde görseli gelebilir (ör. "Meatballs" için köfteli çorba). Bu yüzden "temsili" yazılır.
- Türk mutfağı değerleri tarif tahminidir: ev tarifine ve porsiyona göre ±%20–30 değişebilir. Kaşar yerine mozzarella, pekmez yerine melas değeri kullanıldı (tarifte yazılı).
- Bazı USDA Foundation kayıtlarında enerji ve makrolar yok (ör. "Oil, olive, extra light"); listede "—", aramada geri sıraya itildi.
- Android lint 0 hata, 3 uyarı (iki AndroidX sürüm bildirimi, Capacitor'un oluşturduğu config.xml). Gradle ayrıca flatDir ve Gradle 10 uyumluluğu uyarıları veriyor.

## Test sonuçları
- `npm run typecheck` (tsc --noEmit) 0 hata. Ayrı bir web lint komutu tanımlı değil.
- Vitest: **69/69** geçti (DRI enerji testleri yerine 8 Mifflin-St Jeor plan testi) (hesap motoru altın değerleri, fast-check, doğrulama, barkod, metin, VKİ yetişkin + DSÖ 5–19 yaş LMS, MET, depolama, yedekleme, CSV, OFF eşleme, arama sıralaması).
- Playwright (sistem Edge, indirme yok): **37/37** geçti (giriş akışı ve giriş ekranının açık/koyu ve 3 genişlikte erişilebilirlik taraması dahil) — akışlar (ekleme, düzenleme/geri al, etiket, su, aktivite, vücut, tarif, VKİ 5–19, hızlı kcal, gün/öğün kopyalama, favoriler, yedek indir/geri yükle, otomatik yedek klasörü), sahte kamerayla barkod, canlı OFF (taklit sunucu), paket güncelleme işareti, 90 günlük grafikler, 6 ekran taraması (14 ekran × 3 genişlik × 2 tema), 2 PWA (üretim derlemesi + önizleme).
- Kaynak karşılaştırması: **60/60** aynı (50 USDA kaydı ham FDC dosyasıyla, 10 OFF ürünü canlı siteyle), `docs/data-verification.md`.
- Derleme geçti. Ana JS 401,72 KB (gzip 124,40 KB). Vite parça boyutu uyarısı yok. Üretim PWA önbelleği 36 dosya. Gradle assembleDebug ve lintDebug geçti.
- Veri: USDA 13.648 kayıt (1 ret), OFF 5.492 ürün (437 ret).

## Karar günlüğü
- **Kalori hesabı değişti (18.12):** Health Canada DRI denklemleri yerine Mifflin-St Jeor × hareket çarpanı. Neden: kullanıcı, az hareketli biri için gösterilen ~4.000 kcal'yi saçma buldu; DRI denklemleri ortalama harcamayı tahmin ediyor, kilo hedefi yok. Klasik diyet uygulamalarındaki gibi hedef kilo ve haftalık hıza göre açık uygulanıyor, alt sınır korunuyor. Önceki "kalan gösterilmez" kararı kaldırıldı: kullanıcı hedef ve kalan kalori istedi. 18 yaş altında plan hesaplanmaz (denklem yetişkinler için).
- **Türk mutfağı verisi (18.12):** TürKomp lisansı toplu aktarıma izin vermediği için kullanılmadı. Yemekler açık standart tariflerden USDA (CC0) malzeme değerleriyle hesaplanıyor. Malzeme seçiminde en eksiksiz kayıt tercih ediliyor (Foundation'da lif ölçülmemişse karbonhidrat boş kalıyordu).
- **Fotoğraflar çevrimiçi (18.12):** kullanıcı uygulamaya gömülmesini istemedi ("çok yer kaplar"). OFF toplu arama ucu artık hesap istiyor, bu yüzden ürün başına istek ve görünürlüğe göre sıra kullanılıyor. Vikimedya yalnızca standart genişlikleri verdiği için kapakta 960 px isteniyor.
- **Ad Platewise (18.12):** kullanıcı Türkçe değil, global bir ad istedi ve seçenekler arasından Platewise'ı seçti. Paket kimliği değişirse telefondaki veriler yeni uygulamaya geçmez; bu yüzden `local.tabak.app` korundu.
- **Akıcılık ölçümü (18.12, Redmi Note 14, CDP ile):** Sürekli dalga animasyonu ana sayfayı 17 kare/sn'ye düşürüyordu; durdurulunca 120 kare/sn. Makro kutularındaki arka plan bulanıklığı kaydırmayı 99'dan 78 kare/sn'ye düşürüp takılma yaratıyordu. Neden kaldırıldı: telefonda hareketli içerik üstündeki bulanıklık ve sürekli büyüyen 1300 px katmanlar GPU'yu dolduruyor. Sonuç: ana sayfa dururken ve kaydırırken 120 kare/sn, takılan kare 0. Android pencere zemini tanımsız olduğu için açılışta siyah ekran vardı; açık/koyu zemin rengi verildi. Açılış ekranı mavi temaya alındı.
- **Mavi tema ve sekmeler (18.12):** Su ve aktivite kartları referanstaki gibi sekmelere alındı. Neden: ana sayfa tek kaydırmada okunuyor. `?su=1` adresi Su sekmesiyle açılır. Enerji halkası kaldırıldı, hedefe ilerleme sayının altındaki çubukla gösterilir. Büyük sayı alınan enerjidir, "kalan" gösterilmez. Neden: referans bir üst sınır değil.
- **Yerel veriler:** Android paylaşımında gerçek kayıt sonucu doğrulanamadığı için kullanıcı onayı olmadan son yedek tarihi ilerlemez. Eklenti günlüğü kapalı. Yedek fotoğrafları yalnızca gömülü veriden okunur. PC ve Android ayrı depolardır.
- **Hesaplar:** [Health Canada EER](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) hareketi içerdiği için egzersiz ikinci kez eklenmez. Toplam suya besinler de dahildir. İçilen su için ayrı referans korunur.
- **Enerji üst sınırı 905 kcal:** USDA saf yağlarda 9,02 katsayısıyla 902 kcal yazıyor; sınırın amacı kJ/kcal karışıklığını yakalamak. 900'de kalsaydı zeytinyağı, tereyağı yağı vb. reddedilecekti.
- **Referans paketleri bellekte, IndexedDB'de değil:** paketler service worker önbelleğinden okunur; IndexedDB yalnızca kullanıcı verisi ve canlı OFF önbelleği için. Paket güncellemesi kullanıcı verisine dokunmaz.
- **Arama:** MiniSearch + Türkçe harf katlama + hafif kök bulma (iyelik eki, "göğsü→göğüs"). Kendi besinlerim ×3, Foundation ×1,6, SR ×1,35, OFF ×1,2, FNDDS ×1,1; enerji değeri olmayan ×0,3. Sonra yeniden sıralama: baş sözcük sorguyla aynıysa ×1,5, sorguda olmayan özel çeşit sözcüğü başına ×0,5, fazladan her niteleyici için hafif ceza. Neden: "mercimek pişmiş" filizlenmiş mercimeği, "pirinç beyaz pişmiş" yapışkan pirinci öne getiriyordu.
- **USDA besinlerinde varsayılan miktar gram:** USDA porsiyonları ABD ölçüleri (cup, oz); paketli üründe porsiyon varsayılan.
- **Playwright için sistem Edge'i (`channel: "msedge"`):** tarayıcı indirmeden testler ve simge üretimi.
- **Hesap açılmadı:** Hugging Face 429 iletisinin "hesap aç" önerisi uygulanmadı.
- **Gelecek günler gün şeridinde soluk değil, gri rakamla:** saydamlık metin kontrastını 4,5:1'in altına düşürüyordu (axe).
- **Su düğmesi için ayrı yazı rengi (`--water-ink`):** su mavisi açık zeminde 3,1:1 kalıyordu; grafik rengi aynı, yazı koyulaştırıldı (4,8:1).
- **Açılış işlemleri tek sefer:** geliştirmede StrictMode etkileri iki kez çağırdığı için günlük anlık görüntü yineleniyordu.
