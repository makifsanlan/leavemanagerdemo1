# Git ve Dallanma Kuralları

## Dallanma Modeli
- `main`: Kararlı ve yayına hazır dal.
- `feature/*`: Yeni özellikler için kullanılan dallar.
- `fix/*`: Hata düzeltmeleri için kullanılan dallar.
- `chore/*`: Bakım ve yapılandırma işleri için kullanılan dallar.

## Commit Mesajları
- Mesajlar kısa ve açıklayıcı olmalıdır (örn: `feat: add leave request validation`).
- Gerektiğinde detaylı açıklama eklenebilir.

## Trivial Değişiklikler
- Yazım hataları veya etiket güncellemeleri gibi önemsiz değişiklikler için:
  - **Kural:** PR açılır, bir inceleme (review) gerekir, ancak spec yazılması zorunlu değildir.

## Merge Süreci
- Tüm testler (`scripts/check`) yeşil olmadan merge yapılamaz.
- Kod incelemesi (Review) tamamlanmış olmalıdır.
