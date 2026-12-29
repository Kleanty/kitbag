<div align="center">

<img src="web/icon.png" width="96" alt="Kitbag simgesi">

# Kitbag

**80 araç, tek uygulama. Ücretsiz, reklamsız, hesapsız ve çevrimdışı.**

PDF · Görsel · Belge tarama ve OCR · Tasarım · Video · Ses · Dönüştürücü · Metin · QR

### [⬇️ Android APK indir](apk/Kitbag.apk?raw=true)

### [🌐 Web sitesini aç](https://kleanty.github.io/kitbag/)

</div>

## Ekran görüntüleri

| Ana sayfa | PDF araçları | Koyu tema |
|:---:|:---:|:---:|
| <img src="docs/ekran/1-Ana-sayfa.png" width="240" alt="Ana sayfa"> | <img src="docs/ekran/2-PDF-araclari.png" width="240" alt="PDF araçları"> | <img src="docs/ekran/8-Koyu-tema.png" width="240" alt="Koyu tema"> |

| Belge tarama | PDF sayfa düzenleyici | İşaretle ve karart |
|:---:|:---:|:---:|
| <img src="docs/ekran/4-Belge-tarama.png" width="240" alt="Belge tarama"> | <img src="docs/ekran/9-PDF-duzenleyici.png" width="240" alt="PDF sayfa düzenleyici"> | <img src="docs/ekran/10-Isaretle-karart.png" width="240" alt="Görsel işaretleme"> |

| Tasarım editörü | Video sıkıştırma | Wi-Fi QR |
|:---:|:---:|:---:|
| <img src="docs/ekran/5-Tasarim-editoru.png" width="240" alt="Tasarım editörü"> | <img src="docs/ekran/6-Video-sikistirma.png" width="240" alt="Video sıkıştırma"> | <img src="docs/ekran/7-WiFi-QR.png" width="240" alt="Wi-Fi QR"> |

| Dosyayla başla |
|:---:|
| <img src="docs/ekran/11-Dosyayla-basla.png" width="240" alt="Dosyayla başla: dosyaya uygun araçlar"> |

<sub>Görüntüler telefon boyutunda masaüstü tarayıcıdan alınmıştır.</sub>

## Kolay kullanım

- **Türkçe / English:** sağ üstteki düğmeyle dil değiştirin.
- Görsel sıkıştırırken **en fazla boyutu (KB)** yazabilirsiniz (başvuru siteleri için).
- **Dosyayla başla:** dosyayı seçin, ona uygun araçlar listelensin.
- **Paylaş → Kitbag:** galeriden veya başka uygulamadan dosya gönderin (Android).
- **Devam et:** çıkan sonucu kaydetmeden başka araca aktarın.
- “resim küçült”, “karekod” gibi günlük sözcüklerle arayın.

## Neler yapabilir?

| Kategori | Örnekler |
|---|---|
| **PDF** (14) | Sayfaları görerek birleştir, böl, sırala ve sil; yazıyı bozmadan sıkıştır; imza ve yazı ekle; şifrele, filigran, OCR |
| **Görsel** (12) | Dönüştür, sıkıştır, boyutlandır, kırp, işaretle/karart, EXIF sil |
| **Tarama ve OCR** (3) | Tam ekran kamera, otomatik köşe bulma ve çekim, perspektif düzeltme, gölge temizleme, Türkçe OCR, belge arşivi |
| **Tasarım** (1) | Poster, logo, gönderi, hikâye, kartvizit, davetiye, CV şablonları |
| **Video ve ses** (16) | Kırp, birleştir, sıkıştır, GIF, sesi ayır, gürültü azalt, kayıt |
| **Dönüştürücü** (8) | JSON/XML/YAML/CSV, Excel↔CSV, Word→metin, ZIP |
| **Metin, QR, ek** (26) | Şifreleme, hash, regex, QR/barkod, birim, KDV, kredi, notlar |

## Tasarım ölçütleri

- Dokunma alanları en az 48×48 ([Android erişilebilirlik önerisi](https://support.google.com/accessibility/android/answer/7101858)).
- Metin kontrastı en az 4.5:1, denetim kenarları en az 3:1 ([WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast)).
- 4/8 px boşluk ızgarası ve alt gezinme çubuğu ([Material Design](https://material.io/design/layout/spacing-methods.html) örnek alındı).

Yazı tipi: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License), uygulamanın içinde gelir.

Belge köşesi bulma: [Scanic](https://github.com/marquaye/scanic) ve DocCornerNet modeli (MIT), cihazda çalışır.

## Gizlilik

Dosyalarınız cihazınızda işlenir. Sunucu, hesap, reklam ve izleme yoktur.
Android uygulamasının **internet izni bile yoktur**; yalnızca kamera ve mikrofon (kullanırsanız) istenir.

## Kurulum

1. APK’yı telefonunuza indirip açın.
2. Android sorarsa “bilinmeyen kaynaktan yükleme” iznini verin.

Android 7.0+ ve güncel *Android System WebView* gerekir.

> **Durum:** Erken sürüm. Araçlar masaüstü tarayıcıda test edildi; farklı telefonlarda henüz denenmedi.
> Sorun görürseniz *Issues* bölümüne telefon modelinizi ve ekran görüntüsünü yazın.

## Bilinen sınırlamalar

- Video işleme yavaştır; toplam dosya sınırı 300 MB.
- Word/Excel/PowerPoint’ten biçimi koruyan PDF, PDF→Word ve yapay zekâ araçları yok.

Ayrıntılar: [test raporu](docs/TEST-RAPORU.md) · [araştırma ve yol haritası](docs/RAPOR.md)

## Geliştiriciler için

    cd web && python3 -m http.server        # web sürümü: http://localhost:8000

    # APK (Ubuntu)
    sudo apt install default-jdk aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
    android/build.sh                        # kendi imza anahtarınız yoksa oluşturur

Testler: `tests/` klasöründe (`python3 make.py` ile örnek dosyalar, sonra `t_*.py`).
Yeni araç eklemek için `web/js/` içine bir `T({...})` kaydı yazmak yeterli.

## English

**Kitbag** is a free, open-source, offline toolbox with 80 tools for PDF, images, scanning and OCR, simple design, video, audio, converters, text, QR and more. Files are processed on your device; there is no server, account or ad, and the Android app has no internet permission.

- [Open the web app](https://kleanty.github.io/kitbag/) · [Download the Android APK](apk/Kitbag.apk?raw=true)
- English and Turkish interface (button at the top right)
- Start with a file, “Share → Kitbag” on Android, and continue from one tool into another

<img src="docs/ekran/12-English.png" width="240" alt="Kitbag in English">

This is an early release: it is tested in a desktop browser, not yet on a range of phones. License: GPL-3.0.
