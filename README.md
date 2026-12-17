# Tabak

Kişisel beslenme ve aktivite günlüğü. Tarayıcıda çalışan, kurulabilen (PWA), çevrimdışı çalışan bir uygulama. Bütün veriler cihazda (IndexedDB) kalır; hesap, sunucu ya da reklam yok.

## Çalıştırma
```
npm install
npm run dev        # http://localhost:5180
npm test           # birim testleri (Vitest)
npm run e2e        # uçtan uca testler (Playwright, sistemdeki Edge ile)
npm run build      # dist/ altına üretim derlemesi
```

## Veri
Besin paketleri `public/data/` altındadır: USDA FoodData Central (Foundation, SR Legacy, FNDDS) ve Open Food Facts Türkiye. Kaynaklar ve lisanslar: [docs/sources.md](docs/sources.md). Kalite raporu: [docs/data-quality.md](docs/data-quality.md). Yeniden üretmek için `npm run data:update`.

## İlkeler
- Eksik değer 0 sayılmaz; toplamlarda kaç kayıtta değer olmadığı gösterilir.
- Uygulama hedef, diyet önerisi ya da tıbbi yorum vermez. Kullanıcı isterse kendi referans değerlerini girer.
- Her kayıt eklendiği andaki besin değerlerinin kopyasını saklar; kaynak paket güncellenirse kullanıcıya sorulur.
- Yedekler SHA-256 ile doğrulanır; geri yüklemeden önce otomatik anlık görüntü alınır.

İlerleme ve bilinen sorunlar: [PROGRESS.md](PROGRESS.md).
