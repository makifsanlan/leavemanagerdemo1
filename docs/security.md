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
- Her yeni `leave` komutu bir erişim kuralı seçer (`cli/src/application/access-policy.ts`).

## Parola ve Oturum
- Parola komut satırından alınmaz, ekrana, çıktıya veya hata mesajına yazılmaz; yalnız tuzlu `scrypt` özeti saklanır.
- Oturum anahtarının dosyada yalnız özeti tutulur; oturum 8 saatte biter.

## İşlem Kaydı
- Veri veya hesap yazan yeni kod, işlem kaydını atlamaz (`cli/src/application/audit-recorder.ts`); kayda parola, özet veya neden yazılmaz.
