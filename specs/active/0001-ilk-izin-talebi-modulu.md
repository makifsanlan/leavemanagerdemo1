# Spec 0001 — ilk-izin-talebi-modulu

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0001-plan.md`
- Self-critique: done

## Intent
Çalışanların temel İK süreçleri kapsamında izin talebi oluşturabilmesi, bu talepleri yönetici onayına sunabilmesi ve bakiye takibini yapabilmesi için ilk uçtan uca modülü geliştiriyoruz. Bu modül, sistemin temel "İzin Talebi Yaşam Döngüsü" (Taslak -> Beklemede -> Onaylandı/Reddedildi -> Tamamlandı) akışını hayata geçirecektir. Bu sürümde gelişmiş takvim entegrasyonları veya çoklu departman onay kademeleri kapsam dışıdır; tek kademeli yönetici onayı yeterlidir.

## Requirements
- Çalışanlar sistem üzerinden yeni bir izin talebi (başlangıç tarihi, bitiş tarihi, izin türü) oluşturabilmelidir.
- Oluşturulan talep "Beklemede" durumuna geçmelidir.
- Yöneticiler bekleyen izin taleplerini listeleyebilmeli ve onaylayıp reddedebilmelidir.
- Onaylanan izin talepleri çalışanın izin bakiyesinden düşülmeli ve durumu "Tamamlandı" olmalıdır.
- Negatif bakiye ile izin talebi oluşturulması engellenmelidir.
- Çalışanın beklemede veya tamamlanmış bir talebiyle tarihi çakışan yeni talep engellenmelidir.

## User experience
- Flow: Kullanıcı CLI veya komut satırı arayüzü üzerinden `leave request create` komutu ile talep oluşturur, yönetici `leave request approve` ile onaylar.
- States:
  - Başarılı talep oluşturma / onaylama mesajı.
  - Yetersiz bakiye durumunda hata mesajı.
  - Bekleyen talep bulunamadığında bilgilendirme mesajı.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- Sadece komut satırı (CLI) üzerinden çalışacaktır.
- Çoklu yönetici onay zinciri bu sürümde yoktur.

## Acceptance criteria
- [ ] AC-1 — Çalışan geçerli tarih aralığı ve yeterli bakiye ile izin talebi oluşturabilsin ve talep "Beklemede" durumuna geçsin.
- [ ] AC-2 — Yetersiz bakiye durumunda talep oluşturma işlemi hata versin ve reddedilsin.
- [ ] AC-3 — Yönetici bekleyen talepleri listeleyebilsin ve bir talebi onaylayabilsin.
- [ ] AC-4 — Onaylanan taleplerin bakiyeden düşüldüğü ve durumunun "Tamamlandı" olduğu doğrulansın.
- [ ] AC-5 — Yönetici bir talebi reddedebilsin ve durumunun "Reddedildi" olduğu doğrulansın.
- [ ] AC-6 — Çalışanın beklemede veya tamamlanmış bir talebiyle tarihi çakışan yeni talep reddedilir; reddedilmiş talepler yeni talebi engellemez. (inceleme turu 1, M-2)

## Definition of Done
- [ ] Every acceptance criterion mapped to proof (test or reproducible observation)
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Docs / ADRs updated if behavior or architecture changed
- [ ] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard
| Metric | Value |
|---|---|
| Spec revisions | 1 (AC-6 eklendi) |
| Fix rounds | 3 |
| Review findings: real / noise / deferred | 7 / 1 / 2 (VERIFY turları dahil) |
| Regressions introduced | 1 (M-1; sevkten önce düzeltildi) |
| Bugs escaped to production | 0 (sevk anında) |
