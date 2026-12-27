# Mimari ve Sınırlar

## Mimari Stil
Bu proje **Basitleştirilmiş Temiz Mimari (Clean Architecture)** prensiplerini takip eder. Kodun iş mantığı (domain), dış dünyadan ve teknik detaylardan (CLI, dosya sistemi, dış servisler) izole edilmiştir.

### Katmanlar
1.  **Domain (Alan):** İş kuralları, varlıklar (Entities) ve arayüz tanımları (Interfaces). Hiçbir dış bağımlılığı yoktur.
2.  **Application (Uygulama):** Kullanım senaryoları (Use Cases) ve uygulama mantığı.
3.  **Infrastructure (Altyapı):** Dış servis entegrasyonları, dosya sistemi erişimi ve veri tabanı adaptörleri.
4.  **Interface (Arayüz):** CLI komutları, çıktı formatlayıcılar ve kullanıcı etkileşimi.

## Bağımlılık Kuralları
- Bağımlılıklar her zaman içeriye doğrudur: `Interface -> Application -> Domain` ve `Infrastructure -> Application -> Domain`.
- **Domain** katmanı asla başka bir katmana bağımlı olamaz.
- Modüller arası sıkı bağlardan (tight coupling) kaçınılmalı, bağımlılıklar arayüzler üzerinden yönetilmelidir.
