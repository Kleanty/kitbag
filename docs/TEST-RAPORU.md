# Test raporu ve sınırlamalar

## Yapılan testler (masaüstü Chromium, telefon boyutu)
| Grup | Sonuç | Doğrulama |
|---|---|---|
| PDF | 23/23 | pypdf, pikepdf ile çıktı okundu (AES-256 ve bozuk dosya dahil) |
| Görsel, dönüştürücü, metin, QR | 51/51 | Pillow, openpyxl, zipfile; QR’ler geri okundu |
| Ses, video | 15/15 | ffprobe ile süre, codec, çözünürlük |
| Tarama, tasarım, kamera, kayıt, gezinme | 21/21 | Sahte kamera/mikrofon |
| Yeni araçlar ve renk seçici (1.1) | 9/9 | PDF sayfa sırası/dönüşü, piksel rengi |
| Dosyayla başla, devam et, arama, ayar hatırlama (1.3) | 18/18 | Dosyanın araca aktarıldığı kontrol edildi; Android paylaşımı köprü taklidiyle |
| İngilizce arayüz (1.4): tüm sayfalar, sonuç metinleri, arama, hedef boyut | 8/8 | Çevrilmemiş Türkçe metin ve taşma taraması |
| 85 ekran: taşma, etiket, buton boyutu (telefon, koyu, masaüstü) | Geçti | Otomatik denetim ve gözle kontrol |
| APK paket içeriği (köprü taklidiyle) | Geçti | OCR, kaydet, paylaş, FFmpeg, 3 MB parçalı aktarım |
| Web çevrimdışı | Geçti | Ağ kesilip PDF birleştirildi |
| PDF çalışma alanları (1.8): düzenleyici, sürükle-bırak, metni koruyan sıkıştırma, imzala ve yaz | 23/23 | `tests/t_pdfui.py`; gerçek telefonda dokunmatik sürükleme denenmedi |
| Belge tarayıcı (1.7): sahte kamerayla otomatik/elle çekim, önizleme, filtre, döndürme, köşe düzeltme, geri tuşu, 390×844 ve 360×640'ta kaydırmasız | 44/44 | `tests/t_scan_ui.py` |
| Köşe bulma: üretilmiş 4 zor fotoğraf (gölge, az ışık, ahşap/açık zemin) | en büyük hata %1,4 | `tests/mkscan.py` + `tests/t_scan.py`; gerçek telefon fotoğrafı değil |
| Arayüz standardı (1.5): dokunma alanı ≥ 48 px, metin kontrastı ≥ 4.5:1, denetim kenarı ≥ 3:1 (360 px, açık ve koyu) | 0 ihlal | `tests/t_std.py`; dosya yüklenince açılan düğmeler ayrıca ölçüldü |

Metinden sese yalnızca cihazda denenebilir; test edilmedi.

## YAPILMAYAN testler
- **APK gerçek telefonda veya emülatörde hiç çalıştırılmadı.** İzinler, dosya seçici, kaydetme, paylaşma, “Paylaş → Kitbag”,
  kamera ve koyu tema telefonda denenmeli.
- Büyük dosya, düşük RAM, farklı Android sürümü testleri; ayrı birim testleri.

## Çevrimdışı / çevrimiçi
APK’daki 85 aracın hepsi internetsiz çalışır (sesli okuma için telefonda Türkçe ses paketi yüklü olmalı).
Web sitesinde bir araç ilk kullanımda indirilir, sonra çevrimdışı çalışır.

## Desteklenen sürümler
Android 7.0 (API 24) ve üzeri, Android System WebView 97+. Hedef API 34.

## Eksik özellikler
- Word/Excel/PowerPoint’ten biçimi koruyan PDF; PPTX; TAR
- Yapay zekâ araçları, konuşmadan metne, yapay zekâlı arka plan silme / çözünürlük artırma
- Döviz çevirici, internet hız testi, dosya yöneticisi
- PDF karartma, PDF karşılaştırma, PDF onarma, PDF/A, PDF→Word

## Bilinen sınırlamalar
- Video/ses: toplam 300 MB sınırı; video işleme yavaştır.
- “Orta/Güçlü” PDF sıkıştırma metni görsele çevirir.
- PDF kırpma içeriği silmez, gizler. İmza görseldir, e-imza değildir.
- TXT/Word→PDF yalnızca düz yazı aktarır; DejaVu yazı tipinde olmayan karakterler (ör. Arapça, Çince, emoji) görünmez.
- OCR yalnızca Türkçe ve İngilizce; el yazısında zayıf.
- Kenar algılama koyu zemindeki açık kâğıtta iyi çalışır; gerekirse köşeleri elle sürükleyin.
- “Düz Arka Plan Sil” yalnızca tek renk fonlar içindir.
