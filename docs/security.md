# Güvenlik Kuralları

## Hassas Veriler
- Gizli anahtarlar, şifreler ve API anahtarları asla koda gömülmez.
- Yerel geliştirme için `.env` dosyası kullanılır ve bu dosya `.gitignore` listesinde yer alır.
- Üretim ortamında çevre değişkenleri (environment variables) kullanılır.

## Bağımlılıklar
- Yeni bir kütüphane eklemeden önce güvenlik taraması yapılmalıdır.
- Sadece aktif olarak bakımı yapılan ve güvenilir kütüphaneler kullanılır.

## Yetkilendirme
- İş mantığı katmanında yetki kontrolleri her zaman yapılmalıdır.
- "En az yetki" prensibi uygulanır.
