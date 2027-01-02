# 40 MB planı: uygulama nasıl daha hızlı açılır ve internetsiz çalışır

Durum: **plan**, kod yazılmadı. Ölçüm tarihi 28 Aralık 2026. Karar uygulama sahibinin.

## Bugün nasıl çalışıyor

Mağazadan inen uygulamanın içinde yalnızca giriş ekranı var (3,1 MB web dosyası, toplam paket
yaklaşık 18 MB). Giriş yapınca bütün ekranlar kaifyai.org'dan geliyor. İnternet yoksa ekran da yok.

## Ölçüm

Yavaş telefon taklidi: işlemci 4 kat yavaş, 4 Mbit/s bağlantı, 100 ms gecikme, sunucu yanıtı 300 ms.
Betik üretim derlemesine karşı yerelde çalıştı; gerçek telefonda sayılar farklı çıkabilir.

| Ekran | İlk açılış | Sonraki açılış | İlk inen | Sonra inen |
|---|---|---|---|---|
| Ana sayfa | 3,5 sn | 2,5 sn | 960 KB | 67 KB |
| Mesajlar | 3,0 sn | 2,4 sn | 910 KB | 53 KB |
| Kütüphane (salon) | 2,5 sn | 1,7 sn | 1,2 MB | 104 KB |
| Maya sohbeti | 3,5 sn | 2,7 sn | 860 KB | 41 KB |
| Market | 2,5 sn | 1,8 sn | 940 KB | 110 KB |
| Ayarlar | 3,2 sn | 2,4 sn | 1,1 MB | 97 KB |

### Yeniden ölçüm, 29 Aralık 2026 (mobil hız işinden sonra, aynı ayarlar)

| Ekran | İlk açılış | Sonraki açılış |
|---|---|---|
| Ana sayfa | 3,3 sn | 1,9 sn |
| Mesajlar | 2,9 sn | 2,0 sn |
| Kütüphane (salon) | 2,5 sn | 1,4 sn |
| Maya sohbeti | 3,1 sn | 2,3 sn |
| Market | 2,4 sn | 1,5 sn |
| Ayarlar | 2,8 sn | 2,0 sn |

Ne anlatıyor:

- İkinci açılışta neredeyse hiçbir şey inmiyor. Kalan sürenin çoğu işlemci ve sunucu yanıtı.
  Yani **uygulamaya resim koymak açılışı hızlandırmaz**, sadece ilk günü ve kötü çeken salonu düzeltir.
- Asıl eksik internetsiz kullanım: bağlantı yokken hiçbir ekran açılmıyor.

## Üç adım, faydası en yüksek olandan

### 1. Antrenman ekranı internetsiz çalışsın

Salonda en çok kullanılan ekran bu. Bugünün planı ve hareket resimleri telefonda saklanır; yapılan
setler internet gelince gönderilir.

- Paket boyutu: +0 MB. Telefonda saklanan: yaklaşık 3 MB (103 resim 2,2 MB, plan, ekran kodu).
- Android'de sitenin kendi "service worker" dosyasıyla yapılabilir, mağazaya yeni sürüm gerekmez.
- iPhone'da aynı yöntem için uygulamanın ayar dosyasına kaifyai.org yazılmalı, yani bir yeni sürüm gerekir.
- Dikkat: aynı set iki kez kaydedilmemeli. İstek anahtarı (Idempotency-Key) bunun için zaten var.

### 2. En çok yapılan 40 hareketin kısa filmi telefonda dursun

2 saniyelik sessiz döngüler, tanesi yaklaşık 124 KB, toplam yaklaşık 5 MB. Wi-Fi'deyken arkada iner.
Paket boyutu yine değişmez.

### 3. Bütün ekranlar uygulamanın içinde gelsin

- Paket: yaklaşık +8 MB (tahmin; ekran kodu, yazı tipleri, 54 dil).
- Kazanç: uygulama internetsiz de açılır, ilk açılış ikinci açılış kadar hızlı olur, Apple'ın
  "bu sadece bir web sitesi" deme riski azalır.
- Bedel: en büyük iş. Sayfalar bugün sunucuda güvenlik anahtarıyla hazırlanıyor, içeriden açılınca
  giriş ve güvenlik kuralları yeniden kurulmalı. Ayrıca bir ekran düzeltmesi artık hemen değil,
  yeni mağaza sürümüyle ulaşır (ya da ücretli/ayrı bir güncelleme sistemi gerekir).

## Toplam

| | Paket | Telefonda sonradan |
|---|---|---|
| Bugün | ~18 MB | – |
| 1. adım | ~18 MB | ~3 MB |
| 1 + 2 | ~18 MB | ~8 MB |
| 1 + 2 + 3 | ~26 MB | ~8 MB |

Hepsi 40 MB sınırının altında kalıyor.

## Öneri

Önce 1. adım. Yayından önce yapılabilecek kadar küçük ve salonda hemen fark edilir. 2. adım yayından
sonra, hangi hareketlerin açıldığı görülünce. 3. adım ancak uygulama para kazanmaya başlayınca ya da
Apple "sadece web sitesi" diye geri çevirirse.
