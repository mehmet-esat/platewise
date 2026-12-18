# Tabak

Kişisel beslenme ve aktivite günlüğü. Android uygulaması ve tarayıcı sürümü (PWA) çevrimdışı çalışır. Hesap gerekmez. Kayıtlar cihazdaki IndexedDB'de saklanır. Cihazlar arasında otomatik eşitleme yoktur.

## Günlük hedefler
Bugün ekranındaki halkaya dokunarak enerji, içme suyu ve aktivite arasında geçin. Ayarlar → Günlük hedefler bölümünde doğum yılı ve ayını, boyu, cinsiyeti ve olağan hareket düzeyini girin. Kilo ölçümünü Vücut ekranından kaydedin. Uygulama bugüne kadarki en son ölçümü kullanır. “Elle belirle” önceden yazdığınız değerleri korur.

5 yaşından itibaren [DRI enerji denklemleri](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) kullanılır. Yaş ay hassasiyetindedir. 19 yaşından önce büyüme payı hesaba katılır. Hareket düzeyi olağan haftayı temsil eder. Egzersizler enerji hesabına ikinci kez eklenmez. Sonuç benzer profillerin ortalama ihtiyacı için bir tahmindir. Bireysel ihtiyaç değişebilir. Gebelik, emzirme ve özel tıbbi gereksinimler için uygun değildir.

[Makro besin tablolarındaki](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html) enerji yüzdeleri, yuvarlanmamış tahminden gram aralığına çevrilir. Lif ve toplam su için yaş grubunun yeterli alım değeri gösterilir. Yiyeceklerdeki su da toplam suya dahildir. İçme suyu kaydı ayrıdır.

## Windows ve Android
- Bu bilgisayarda Başlat → Tabak veya proje klasöründeki `Tabak.cmd` ile açın. Kısayol proje klasörüne, Node.js'e ve Edge'e bağlıdır. Yerel sunucu sadece `127.0.0.1:45181` üzerinde çalışır ve iki dakika istek gelmezse kapanır. İlk yüklemeden sonra PWA çevrimdışı çalışır. Aynı Edge profilini ve adresi kullanın.
- Android için JDK 21 ve Android SDK 36 gerekir. Oturumda `JAVA_HOME` ile `ANDROID_HOME` değerlerini tanımladıktan sonra Windows'ta `npm run android:debug` çalıştırın. APK yolu `android/app/build/outputs/apk/debug/app-debug.apk`. Güncellemede aynı imzayı kullanın. Uygulamayı kaldırmak verileri siler.
- Menü → Yedekleme üzerinden JSON yedeği alın. Android'de paylaşım menüsünden güvendiğiniz bir konuma kaydedin. Dosya şifrelenmez ve etiket fotoğraflarını da içerir. Diğer cihazda “Yedekten geri yükle” ile dosyayı seçip özeti kontrol edin. “Birleştir” kayıtları kimliğe göre birleştirir. “Yerine koy” hedefteki tüm kayıtları değiştirir. CSV yalnızca dışa aktarma içindir.
- Klasöre otomatik yedekleme destekleyen masaüstü tarayıcılarda kullanılabilir. Android'de yerel anlık görüntüler ve elle yedek paylaşımı vardır.

## Çalıştırma
```
npm ci
npm run dev        # http://localhost:5180
npm test           # birim testleri (Vitest)
npm run build      # dist/ altına üretim derlemesi
npm run e2e        # önce build, sonra Edge ile geliştirme ve üretim testleri
```

## Veri
Besin paketleri `public/data/` altındadır: USDA FoodData Central (Foundation, SR Legacy, FNDDS) ve Open Food Facts Türkiye. Kaynaklar ve lisanslar: [docs/sources.md](docs/sources.md). Kalite raporu: [docs/data-quality.md](docs/data-quality.md). Yeniden üretmek için `npm run data:update`.

## İlkeler
- Eksik değer 0 sayılmaz; toplamlarda kaç kayıtta değer olmadığı gösterilir.
- Enerji tahmini bir üst sınır değildir. Kilo değiştirme hedefi veya kalori açığı oluşturulmaz.
- USDA kayıtları referans değerlerdir. Open Food Facts topluluk verileri güncel ambalajdan farklı olabilir. Canlı aramada ürün barkodu Open Food Facts'e gider. Kendi etiket kaydınız önceliklidir.
- Her kayıt eklendiği andaki besin değerlerinin kopyasını saklar; kaynak paket güncellenirse kullanıcıya sorulur.
- Yedekler SHA-256 ile doğrulanır; geri yüklemeden önce otomatik anlık görüntü alınır.

İlerleme ve bilinen sorunlar: [PROGRESS.md](PROGRESS.md).
