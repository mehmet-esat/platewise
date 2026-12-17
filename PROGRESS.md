# Tabak — İlerleme

Son güncelleme: 17.12.2026 19:45. Plan: `../plans/02-Beslenme-Plan.md`.

## Tamamlanan (testle doğrulandı)
- **Veri hattı (USDA):** `npm run data:usda` → `public/data/usda-foundation.json` (424), `usda-srlegacy.json` (7.793), `usda-fndds.json` (5.431; 1 kayıt reddedildi: "Milk, human", hiçbir değer yok). Manifestte SHA-256, kayıt/ret sayısı, lisans, sürüm. Çalıştırıldı, çıktı sayıları doğrulandı.
  - Enerji önceliği 208 → 958 → 957 → kJ/4,184; yoksa makrolardan hesaplanıp işaretlenir. Karbonhidrat lif hariç (toplam − lif); lif yoksa null + ham toplam saklanır. Tuz = sodyum × 2,5.
  - Saf yağların 902 kcal değeri için sınır 905'e çekildi (karar günlüğü).
- **Veri hattı (Open Food Facts Türkiye):** resmi Parquet dışa aktarımından DuckDB ile 5.929 ürün çekildi, `npm run data:off` → `off-tr.json` 5.492 ürün (437 ret: 142 değer yok, 126 makro toplamı >100 g, 125 ad yok, 32 enerji hesaplanamıyor, diğerleri aralık dışı). 2.178 üründe etiket fotoğrafı bağlantısı, 675 ürün ml bazlı. Hesap açılmadı.
- **USDA Türkçe adları:** sözlük tabanlı çeviri (`scripts/data/tr-names.mjs`). Foundation 285/424, SR Legacy 4.730/7.793, FNDDS 3.092/5.432 kayıt tam çevrildi; çevrilemeyen adlar İngilizce gösterilir ve Türkçe anahtar kelimelerle aranabilir.
- **Tip denetimi:** `npx tsc --noEmit` 0 hata (kaynak + testler).
- **Birim testleri (Vitest, 41/41 geçti):** hesap motoru altın değerleri (10 durum, beklenenle 1e-9 fark), porsiyon/paket, eksik değer = null, birim uyuşmazlığı, pişmiş ağırlıksız tarif; fast-check: ölçekleme doğrusallığı ve gün toplamının yuvarlama sınırı; doğrulama (902 kcal saf yağ kabul, kJ/kcal karışıklığı ret), porsiyon ayrıştırma; barkod (kontrol hanesi, UPC-A/E, GS1 Digital Link, geçersiz QR); Türkçe katlama/kök/ondalık; VKİ yaş kuralları; MET ve hacim; depolama (ekle/sil/geri al, iyimser kilit, 30 gün temizliği, gün kopyalama, su); yedek→doğrula→geri yükle, değiştirilmiş/kesik/yeni şemalı dosya reddi, birleştirmede yinelenmeme, anlık görüntüye dönüş; CSV (BOM, kaçış); OFF ürün eşleme (ml bazı, paket, eski ürün işareti).
- **Tarayıcıda elle denendi (geliştirme sunucusu):** Bugün (390 px koyu, 1440 px açık), Besin ekle araması ("tavuk göğsü çiğ", "yoğurt" doğru sonuç veriyor; Türkçe ek/harf katlama çalışıyor), Besin ayrıntısı (114 g × 112 kcal/100 g = 128 kcal doğru), öğüne ekleme.

## Devam eden (kod yazıldı, doğrulanmadı)
Aşağıdakiler yazıldı ve tip denetiminden geçti ama ekranları henüz incelenmedi, otomatik testleri yok. "Tamamlanan" sayılmaz.
- Kayıt düzenleme/silme (10 sn "Geri al"), Silinenler (30 gün), iyimser kilit (rev).
- Etiket girişi (100 g/porsiyon bazı, kcal/kJ, doğrulama uyarıları, paket boyutu, porsiyonlar, yerel fotoğraf).
- Barkod: yerel zxing-wasm (CDN yok), sıra: kendi etiketim → OFF Türkiye paketi → OFF önbelleği → OFF canlı sorgu (dakikada 15 sınırı) → bulunamazsa etiket formu. OFF ürününde "güncel mi" karşılaştırma tablosu.
- Hızlı kcal, dünü/öğünü kopyala, favoriler, sık/son kullanılanlar.
- Tarifler (çiğ ağırlık, pişmiş ağırlık, porsiyon; pişmiş ağırlık yoksa yalnız porsiyon).
- Aktivite (kardiyo, ağırlık setleri, şablonlar, hacim; MET tahmini Ayarlar'da kapalı varsayılan, kaloriden düşülmez).
- İlerleme (Recharts: enerji, makrolar, su, egzersiz süresi, hacim; tablo görünümü), Vücut (kilo/bel, değişim grafiği, VKİ: 20+ DSÖ sınıfı, 65+ notu, 5–19 yetişkin sınıfı yok, <5 gizli).
- Yedekleme: JSON yedek (SHA-256), doğrulama + ön izleme, birleştir/yerine koy, işlem öncesi otomatik anlık görüntü, günlük anlık görüntü (14 gün + 5 işlem), otomatik yedek klasörü (File System Access), CSV dışa aktarma (UTF-8 BOM).
- PWA: vite-plugin-pwa, "Güncelle" sorusu, veri paketleri önbelleğe alınır, simgeler üretildi (`scripts/make-icons.mjs`).
- Paket güncellenince günlükteki ilgili kayıtlar "kaynakta yeni değer var" diye işaretlenir; kullanıcı onaylarsa güncellenir.

## Eksik kalan
- Playwright uçtan uca testleri, axe erişilebilirlik testi; ekran bileşenleri için birim testleri.
- Tüm ekranların 360/390/768/1440 × açık/koyu görsel incelemesi ve düzeltmeleri.
- `scripts/data/update.mjs` (indir + yeniden üret + değişiklik raporu tek komut) yazılmadı; şimdilik `data:usda` ve `data:off` ayrı çalışıyor. `docs/data-quality.md`, `docs/sources.md`, 50 kayıtlık kaynak karşılaştırması yapılmadı.
- 5–19 yaş DSÖ VKİ persentil tabloları eklenmedi; bu yaşta yalnızca not gösteriliyor.
- README, git commit sonrası N13 (bilgisayar/telefon kurulumu) kullanıcıyla birlikte.

## Test edilemeyen (neden)
- Kamera ile barkod: geliştirme bilgisayarında kamera testi yapılmadı; elle barkod girişi yolu var.
- Telefon kurulumu (PWA): N13'te kullanıcıyla.

## Bilinen sorunlar
- Arama sıralaması bazen genel kaydı alta itiyor (ör. "pirinç beyaz pişmiş" → önce "yapışkan pirinç"; "mercimek pişmiş" → önce "filizlenmiş").
- Bazı USDA Foundation kayıtlarında enerji ve makrolar hiç yok (ör. "Oil, olive, extra light"); listede "—" görünür, aramada geri sıraya itildi.
- Çeviri kusurları kalıyor (ör. "roll" bağlama göre "rulo" olmalı).

## Test sonuçları
- tsc: 0 hata.
- Veri hattı: USDA 13.648 kayıt (1 ret), OFF 5.492 ürün (437 ret).
- Vitest: 41/41 geçti (2 dosya). E2E: henüz yok.

## Karar günlüğü
- **Enerji üst sınırı 905 kcal:** USDA saf yağlarda 9,02 katsayısıyla 902 kcal yazıyor; sınırın amacı kJ/kcal karışıklığını yakalamak. 900'de kalsaydı zeytinyağı, tereyağı yağı vb. reddedilecekti.
- **Referans paketleri bellekte, IndexedDB'de değil:** paketler service worker önbelleğinden okunuyor; IndexedDB yalnızca kullanıcı verisi ve canlı OFF önbelleği için. Paket güncellemesi kullanıcı verisine dokunmuyor.
- **Arama:** MiniSearch + Türkçe harf katlama + hafif kök bulma (iyelik eki, "göğsü→göğüs"). Kendi besinlerim ×3, Foundation ×1,6, SR ×1,35, OFF ×1,2, FNDDS ×1,1; enerji değeri olmayan kayıt ×0,3.
- **USDA besinlerinde varsayılan miktar gram:** USDA porsiyonları ABD ölçüleri (cup, oz); paketli üründe porsiyon varsayılan.
- **Playwright için sistem Edge'i (`channel: "msedge"`):** tarayıcı indirmeden simge üretimi ve testler.
- **Hesap açılmadı:** Hugging Face 429 iletisinin "hesap aç" önerisi uygulanmadı; yönlendirme bir kez çözülüp CDN adresi kullanıldı.
