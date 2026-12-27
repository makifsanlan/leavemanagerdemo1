# Test Kuralları

## Strateji
Kalite, piramit yapısına uygun test katmanları ile sağlanır.

## Test Katmanları
1.  **Birim Testleri (Unit Tests):** İş mantığı (Domain) ve yardımcı fonksiyonların testi. Bağımlılıklar mock'lanır.
2.  **Bileşen Testleri (Component Tests):** CLI komutlarının ve uygulama senaryolarının (Use Cases) entegrasyon testi.
3.  **Entegrasyon Testleri:** Infrastructure katmanının dış dünya ile etkileşiminin testi.

## Test Araçları
- Node.js'in yerleşik (native) test runner'ı kullanılır (`node --test`).
- İddia (assertion) kütüphanesi olarak Node.js `assert` modülü kullanılır.

## Test Yazım Kuralları
- Her dosyanın testi aynı klasörde `.test.ts` uzantısı ile yer alır.
- Testler deterministik olmalıdır (sabit tarih, sabit rastgelelik).
- Testlerin çalışması için dış servislere (veritabanı, internet vb.) bağımlılık olmamalıdır.
