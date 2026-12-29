# Spec 0004 — calisan-guncelleme

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0004-plan.md`
- Self-critique: done
- Sensitive area: Bakiye Hesaplama, Yetkilendirme (`docs/domain.md`)

## Intent
Çalışan eklenebiliyor, ama yanlış girilen veya sonradan değişen bilgi komutla düzeltilemiyor. Bu iş ad,
e-posta, yönetici ve bakiyenin güncellenmesini sağlar. Bakiye izin hakkını doğrudan etkilediği için her
elle değişiklik nedeni, eski ve yeni değeriyle kaydedilir ve sonradan görülebilir.

## Requirements
- Çalışanın adı, e-postası, yöneticisi ve bakiyesi ayrı ayrı veya birlikte güncellenebilmelidir; verilmeyen alan değişmemelidir.
- Yeni değerler çalışan eklemedeki kurallara uymalıdır. Kimlik değiştirilemez.
- Bakiye değişikliğinde neden zorunludur; çalışan, eski değer, yeni değer, neden ve zaman birlikte kaydedilmelidir.
- Bir çalışanın bakiye değişiklikleri eskiden yeniye listelenebilmelidir.
- Yönetici değişince çalışanın bekleyen talepleri yeni yöneticiye geçmelidir; karara bağlanmış talepler değişmemelidir.
- Güncelleme ya bütünüyle uygulanmalı ya da hiçbir şeyi değiştirmemelidir.

## User experience
- Flow:
  - `leave employee update --id <id> [--name <ad>] [--email <e-posta>] [--manager <id>] [--balance <gün> --reason <neden>]`
  - `leave employee history --id <id>`
- States:
  - Başarılı güncelleme mesajı ve çalışanın yeni özeti; bekleyen talepler devredildiyse sayısı.
  - Kayıtlı olmayan çalışan, geçersiz alan, hiç alan verilmemesi, nedensiz bakiye veya bakiyesiz neden için açıklayıcı hata mesajı (çıkış kodu 1).
  - Geçmiş: her satırda zaman, eski bakiye, yeni bakiye ve neden.
  - Geçmiş boşsa bilgilendirme mesajı.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- `--balance` yeni bakiyenin kendisidir, eklenecek veya çıkarılacak gün değildir.
- Mevcut bakiyeyle aynı değer reddedilir; geçmişe boş kayıt girmez.
- Bakiye bekleyen taleplerin toplamının altına indirilebilir; onayda bakiye yeniden kontrol edildiği için eksiye düşmez.
- Geçmiş yalnız elle yapılan değişiklikleri içerir; onaylanan izinler taleplerde zaten görünür.
- Değişikliği kimin yaptığı kaydedilmez: kimlik doğrulama yok (0001'deki bilinen sınır).
- Kapsam dışı: çalışan silme, ad, e-posta ve yönetici geçmişi, toplu güncelleme, yıllık hak ediş.

## Acceptance criteria
- [ ] AC-1 — Ad, e-posta ve yönetici ayrı ayrı veya birlikte güncellenir; verilmeyen alanlar, bakiye ve karara bağlanmış talepler değişmez.
- [ ] AC-2 — Kayıtlı olmayan çalışan, geçersiz değer, kendi yöneticisi olma veya hiç alan verilmemesi reddedilir; geçerli alanlar da verilmiş olsa hiçbir şey değişmez.
- [ ] AC-3 — Nedeniyle verilen bakiye uygulanır; eski ve yeni değer, neden ve zaman aynı anda kaydedilir.
- [ ] AC-4 — Nedensiz bakiye, bakiyesiz neden, mevcut değerle aynı bakiye ve negatif, kesirli veya sayı olmayan bakiye reddedilir; bakiye ve geçmiş değişmez.
- [ ] AC-5 — `leave employee history` yalnız o çalışanın bakiye değişikliklerini eskiden yeniye gösterir; kayıt yoksa bilgi, çalışan yoksa hata mesajı verir.
- [ ] AC-6 — Yönetici değişince bekleyen talepleri yalnız yeni yönetici görür ve karara bağlar; eski yönetici reddedilir.
- [ ] AC-7 — Bakiye bekleyen bir talebin altına indirilince o talebin onayı yetersiz bakiyeyle reddedilir ve bakiye eksiye düşmez.
- [ ] AC-8 — Önceki sürümün yazdığı veri dosyası kayıpsız okunur ve güncellenebilir; 0001 ve 0003'ün testleri değişmeden geçer.

## Definition of Done
- [ ] Every acceptance criterion mapped to proof (test or reproducible observation)
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Docs / ADRs updated if behavior or architecture changed
- [ ] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard
| Metric | Value |
|---|---|
| Spec revisions | 0 |
| Fix rounds | 1 |
| Review findings: real / noise / deferred | 2 / 1 / 2 (VERIFY turu dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
