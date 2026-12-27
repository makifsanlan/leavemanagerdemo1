# Yazım Kuralları

## Dil ve İsimlendirme
- **Kod:** Değişkenler, fonksiyonlar ve sınıflar için İngilizce camelCase kullanılır.
- **Dökümantasyon:** Proje dökümanları (docs/, specs/, plans/) Türkçe olarak yazılır.
- **İsimlendirme:** Dosya isimleri `kebab-case.ts` formatında olmalıdır.

## Veri ve Hata Yönetimi
- **Doğrulama:** Girdi doğrulaması için **Zod** kütüphanesi tercih edilir.
- **Hatalar:** Beklenen hatalar için açıklayıcı hata sınıfları tanımlanır. Beklenmeyen hatalar merkezi bir hata yöneticisi tarafından yakalanır.
- **Result Tipi:** Karmaşık iş mantığı fonksiyonlarında başarı/hata durumunu dönen `Result` benzeri yapılar tercih edilebilir.

## Kod Stili
- TypeScript'in katı (strict) modu her zaman açık tutulur.
- `any` tipi kullanımı yasaktır, her şey açıkça tiplendirilmelidir.
- Fonksiyonlar küçük, tek bir işi yapan ve test edilebilir yapıda olmalıdır.
