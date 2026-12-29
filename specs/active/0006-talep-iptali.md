# Spec 0006 — talep-iptali

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0006-plan.md`
- Self-critique: done
- Sensitive area: Yetkilendirme (`docs/domain.md`)

## Intent
Yanlış açılan veya artık gerekmeyen bir talebi bugün yalnız yönetici, reddederek kapatabiliyor. Bu iş
çalışanın bekleyen talebini kendisinin geri çekmesini sağlar. Talep numarası yalnız oluşturulurken
gösterildiği için çalışan kendi taleplerini numaraları ve durumlarıyla listeleyebilir.

## Requirements
- Çalışan yalnız kendi talebini ve yalnız talep beklemedeyken iptal edebilmelidir.
- İptal edilen talep silinmemeli, "İptal Edildi" durumu ve iptal zamanıyla kayıtta kalmalıdır.
- İptal bakiyeyi ve bakiye geçmişini değiştirmemelidir.
- İptal edilen talep son durumdadır: onaylanamaz, reddedilemez, yeniden iptal edilemez ve yönetici değişince devredilmez.
- İptal edilen talebin tarihleri için yeni talep açılabilmelidir.
- Çalışan bütün taleplerini, her durumda, açılış sırasıyla listeleyebilmelidir.

## User experience
- Flow:
  - `leave request cancel <talep> --employee <id>`
  - `leave request history --employee <id>`
- States:
  - Başarılı iptal mesajı ve talebin yeni özeti.
  - Bulunamayan talep, başkasının talebi, beklemede olmayan talep (mevcut durumuyla) ve eksik seçenek için açıklayıcı hata mesajı (çıkış kodu 1).
  - Liste: her satırda talep numarası, tarihler, gün sayısı, tür ve durum.
  - Çalışanın talebi yoksa bilgilendirme mesajı; kayıtlı olmayan çalışan için hata mesajı.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- `--employee` beyana dayanır: kimlik doğrulama yok (0001'deki bilinen sınır).
- Yönetici çalışan adına iptal edemez; bunun için reddetme vardır.
- Yöneticisi atanmamış bekleyen talep de iptal edilebilir.
- İptal edilmiş talep içeren veri dosyasını önceki sürüm "bozuk" sayıp reddeder; dosyayı değiştirmez.
- Kapsam dışı: onaylanmış iznin iptali ve bakiye iadesi, iptal nedeni, talebin tarihini değiştirme, bildirim.

## Acceptance criteria
- [ ] AC-1 — Çalışan bekleyen talebini iptal eder; durum "İptal Edildi" olur, iptal zamanı kaydedilir, talebin diğer bilgileri ve diğer talepler değişmez.
- [ ] AC-2 — Başka bir çalışanın kimliğiyle veya talebin yöneticisinin kimliğiyle iptal reddedilir; hiçbir şey değişmez.
- [ ] AC-3 — Tamamlanmış, reddedilmiş, iptal edilmiş veya bulunamayan talebin iptali reddedilir; hiçbir şey değişmez.
- [ ] AC-4 — İptal çalışanın bakiyesini ve bakiye geçmişini değiştirmez.
- [ ] AC-5 — İptal edilen talep yöneticinin bekleyen listesinde görünmez, onaylanamaz ve reddedilemez; yönetici değişince devredilmez.
- [ ] AC-6 — İptal edilen talebin tarihleri için yeni talep açılabilir; beklemede ve tamamlanmış talepler çakışmayı engellemeye devam eder.
- [ ] AC-7 — `leave request history` yalnız o çalışanın bütün taleplerini açılış sırasıyla ve durumlarıyla gösterir; talep yoksa bilgi, çalışan yoksa hata mesajı verir.
- [ ] AC-8 — Önceki sürümün yazdığı veri dosyası kayıpsız okunur ve içindeki bekleyen talep iptal edilebilir; mevcut 58 izin testi değişmeden geçer.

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
| Fix rounds | 0 |
| Review findings: real / noise / deferred | 0 / 0 / 0 (VERIFY turu dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
