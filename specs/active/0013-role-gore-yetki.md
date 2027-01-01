# Spec 0013 — role-gore-yetki

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0013-plan.md`
- Self-critique: done
- Sensitive area: Yetkilendirme, Bakiye Hesaplama (`docs/domain.md`)

## Intent
0012 ile izin talepleri giriş yapan kişiye bağlandı, ama giriş yapan herkes hâlâ çalışan kaydını, bakiyeyi, tatilleri ve
yedekleri değiştirebiliyor; bir Yönetici, çalışanı kendine bağlayıp iznini onaylayabiliyor. İK, bu işlemleri yalnız
yetkili rolün yapmasını istiyor. Bu iş kalan komutları role göre kısıtlar; yeni rol veya komut eklemez.

## Requirements
- Çalışan kayıtlarını ve bakiye geçmişini yalnız İK görebilmeli ve değiştirebilmelidir.
- Raporlarda İK herkesi, Yönetici yalnız kendi güncel ekibini görmelidir; Çalışan rolü rapor görememelidir.
- Tatil listesini giriş yapan herkes görebilmeli, tatilleri yalnız İK değiştirebilmelidir.
- Yedekleri yalnız İK listeleyebilmeli ve geri yükleyebilmelidir.
- Yetkisiz komut hiçbir kaydı göstermemeli ve değiştirmemelidir.
- Kurulum yapılmadıysa bütün komutlar bugünkü gibi çalışmalıdır.

## User experience
- Flow: komutlar ve seçenekleri değişmez; yalnız kimin çalıştırabildiği değişir.

| Komut | Çalışan | Yönetici | İK |
|---|---|---|---|
| `employee add`, `update`, `list`, `history` | — | — | evet |
| `report absences`, `report balances` | — | kendi ekibi | herkes |
| `holiday list` | evet | evet | evet |
| `holiday add`, `holiday remove` | — | — | evet |
| `backup list`, `backup restore` | — | — | evet |

- States:
  - Yetkisiz rol: gereken rolü söyleyen hata (çıkış kodu 1).
  - Yönetici raporda `--manager` yazmazsa kendi ekibi gösterilir; başka bir yönetici yazarsa komut reddedilir.
  - Ekibi olmayan Yönetici: bugünkü "Bu yöneticiye bağlı çalışan bulunamadı." mesajı (çıkış kodu 0).
  - İK raporda `--manager` yazmazsa herkesi, yazarsa o ekibi görür.
  - Giriş yok ve geçici parola: 0012'deki hatalar aynen geçerlidir.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- İK kendi bakiyesini değiştirebilir; değişiklik nedeniyle birlikte bakiye geçmişine yazılır.
- **Kalan sınır:** İK hesapları yönettiği için bir Yönetici hesabını sıfırlayıp onun adına giriş yapabilir ve izin onaylayabilir.
  Yönetici bunu parolasının çalışmamasından fark eder. İK ayrıca yeni bir Yönetici hesabı açıp çalışanı ona bağlayabilir, izni
  onaylayıp değişiklikleri geri alabilir; bunu kimse fark etmez. İşlemi yapanın kaydı tutulmaz (README'de yazılır).
- 0012'deki koruma sınırı sürer: dosyalara yazabilen biri girişi aşabilir.
- İzin talebi, bakiye görüntüleme ve hesap komutlarının kuralları değişmez. Veri ve hesap dosyalarının biçimi değişmez.
- Kapsam dışı: yeni roller, bir kişiye birden çok rol, işlem kaydı, rapora yeni alan.

## Acceptance criteria
- [x] AC-1 — Kurulumdan önce bu komutların çıktısı ve davranışı değişmez; mevcut 157 izin testi değiştirilmeden geçer.
- [x] AC-2 — Dört `employee` komutu İK ile çalışır; Çalışan ve Yönetici reddedilir, kayıt gösterilmez ve veri değişmez.
- [x] AC-3 — Yönetici, `employee update` ile bir çalışanı kendine bağlayıp iznini onaylayamaz; yönetici, bakiye ve talep aynı kalır.
- [x] AC-4 — İki rapor da İK'ya herkesi, `--manager` ile yalnız o ekibi gösterir.
- [x] AC-5 — İki rapor da Yönetici'ye, `--manager` yazsa da yazmasa da, yalnız kendi güncel ekibini gösterir; başka yönetici reddedilir; ekibi yoksa bilgi mesajı verilir (çıkış kodu 0).
- [x] AC-6 — Çalışan rolü iki raporda da reddedilir; `--manager` ile kendi yöneticisini yazması sonucu değiştirmez.
- [x] AC-7 — `holiday list` üç rolle de çalışır; `holiday add` ve `holiday remove` yalnız İK ile çalışır, diğerleri reddedilir ve veri değişmez.
- [x] AC-8 — İki `backup` komutu yalnız İK ile çalışır; diğerleri reddedilir, veri ve yedekler değişmez.
- [x] AC-9 — İK kendi bakiyesini nedeniyle değiştirebilir ve değişiklik `employee history` çıktısında görünür.

## Definition of Done
- [x] Every acceptance criterion mapped to proof (test or reproducible observation)
- [x] `scripts/check` green
- [x] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [x] Docs / ADRs updated if behavior or architecture changed
- [x] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard (fill at ship — honest numbers make the process improvable)
| Metric | Value |
|---|---|
| Spec revisions | 1 (A-1: yalnız "Kalan sınır" maddesi) |
| Fix rounds | 2 |
| Review findings: real / noise / deferred | 5 / 0 / 2 (B-1, B-2) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
