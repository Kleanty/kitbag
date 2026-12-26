# Araştırma ve teknik fizibilite (Aralık 2026)

## 1. ToolzCombo
Site kendi ifadesiyle 388 araç sunuyor; ücretsiz, hesapsız, filigransız, günlük sınırsız ve dosyalar cihazda kalıyor
(https://www.toolzcombo.com/). Yani “ücretsiz web sitesi” ihtiyacını zaten büyük ölçüde karşılıyor.

| Kategori | Sayı | Bizde |
|---|---|---|
| PDF | 43 | Temel işlemlerin çoğu var; PDF↔Office, onarma, karartma yok |
| Görsel | 53 | Temel işlemler var; AVIF/HEIC, vesikalık, kolaj yok |
| Video ve ses | 49 | 16 araç; ekran kaydı, yazıya dökme yok |
| Metin | 35 | Temel araçlar var |
| URL | 13 | Yok (çoğu internet ister) |
| Hesaplayıcı/zaman | 33 | Hesap makinesi ve tarih; finans hesapları yok |
| Birim dönüştürücü | 77 | Tek araçta 10 birim türü |
| Yapay zekâ yazım | 4 | Yok |
| JSON | 9 | Biçimlendirme ve dönüştürme |
| Geliştirici | 50 | Hash, regex, Base64, URL; çoğu yok |
| Cihaz/ağ | 22 | Yok |

Araçların tek tek açıklamaları sitenin ana sayfasında yer almadığından karşılaştırma kategori düzeyindedir.

## 2. Rakipler
Bilgiler web aramasına dayanır; çoğu üçüncü taraf yazılardır ve fiyat/sınırlar değişebilir.

| Platform | Ücretsiz sürümde | Not |
|---|---|---|
| iLovePDF | Günlük işlem ve boyut sınırı, reklam | Sunucuda işler |
| Smallpdf | Günlük sınır | Sunucuda işler |
| Sejda | Saatlik/günlük görev sınırı (kaynaklar farklı: saatte 3 veya günde 3), 50 MB / 200 sayfa | Masaüstü sürümü var |
| PDF24 | Sınırsız, reklamlı | Çevrimiçi sürüm sunucuda; Windows programı çevrimdışı |
| TinyWow | Belirtilen günlük sınır yok; reklam/doğrulama | Sunucuda işler |
| Convertio | Bu araştırmada sınırları doğrulanmadı | |
| Photopea | Reklamlı, güçlü editör | Tarayıcıda |
| Canva | Temel kullanım ücretsiz, premium öğeler ücretli | İnternet ister |
| CamScanner | Kaynaklara göre filigranlı | |
| JellyKit | 547 tarayıcı aracı, ücretsiz | Tarayıcıda işler |

## 3. Hazır ücretsiz Android uygulaması var mı?
- **PDF Toolkit** (F-Droid, Apache-2.0): PDF, görsel, tarama, OCR. https://f-droid.org/packages/com.yourname.pdftoolkit/
- **Image Toolbox** (F-Droid): çok kapsamlı görsel araçları. https://f-droid.org/packages/ru.tech.imageresizershrinker

İkisini kurmak PDF ve görsel ihtiyacının büyük kısmını karşılar. Alet Çantası’nın farkı: ses/video, metin, QR, tasarım
ve hesaplayıcıları da tek Türkçe uygulamada ve web sitesinde toplaması.

## 4. Mimari karar
İstenen: Kotlin + Compose + ML Kit. Yapılan: **tek web kod tabanı + ince Java Android kabuğu (WebView)**.
- Bu derleme ortamında Google’ın Android/Maven depoları kapalı; Compose, CameraX, ML Kit indirilemiyor.
- Web sitesi ve APK aynı anda istendi; tek kod ikisini de veriyor.
- Bedeli: yerel arayüz değil; video işleme yerel FFmpeg’den çok yavaş; arka planda (WorkManager) işlem yok;
  uygulama arka plana atılırsa uzun iş durabilir.
- İleride: Android Studio ile Kotlin kabuğa geçip video/OCR yerelleştirilebilir. FFmpegKit resmen emekliye ayrıldığı
  için (devamı FFmpegKitNext yalnızca kaynak kod dağıtıyor) bu ayrıca derleme işi ister.

Yapı: `core.js` (araç kaydı, arayüz, kaydetme) ← `pdf, image, scan, design, media, text, extra` modülleri.
Android tarafı: dosyaları uygulama içinden sunar, dosya seçici, kamera/mikrofon izni, kaydet/paylaş, sesli okuma.

## 5. Kategori bazında fizibilite (hepsi 0 TL)
| Alan | İnternet | Zorluk | Motor |
|---|---|---|---|
| PDF | Hayır | Orta | pdf-lib, pdf.js |
| Görsel, tasarım | Hayır | Kolay–orta | Canvas |
| OCR | Hayır | Orta | Tesseract (tur, eng) |
| Ses/video | Hayır | Zor, yavaş | FFmpeg WebAssembly |
| Office → PDF (biçimli) | Pratikte sunucu veya büyük motor gerekir | Çok zor | Yapılmadı |
| Yapay zekâ (özet, çeviri…) | Yerel model yüzlerce MB; API ise anahtar/ücret | Zor | Yapılmadı |
| Döviz, hız testi | Evet | Kolay | Yapılmadı (uygulamada internet izni yok) |

## 6. Yol haritası
1. **Telefonda deneme** ve çıkan hataların düzeltilmesi.
2. ~~Görsel PDF sayfa düzenleme, ekran görüntüsü işaretleme~~ (1.1’de eklendi). Sırada: PDF karartma ve karşılaştırma, kolaj.
3. İngilizce dil desteği, erişilebilirlik denetimi.
4. Yerel yapay zekâ (isteğe bağlı model indirme): arka plan silme, çeviri, konuşmadan yazıya.
5. Kotlin kabuk, arka planda işlem, donanım hızlandırmalı video.
