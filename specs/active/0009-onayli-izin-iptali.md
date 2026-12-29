# Spec 0009 — onayli-izin-iptali

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0009-plan.md`
- Self-critique: done
- Sensitive area: Bakiye Hesaplama, Yetkilendirme (`docs/domain.md`)

## Intent
Onaylanan izin bugün geri alınamıyor; yönetici bakiyeyi elle düzeltmek zorunda kalıyor ve izin kayıtta
kullanılmış görünüyor. Bu iş yöneticinin onaylanmış izni nedeniyle iptal etmesini ve düşülen günün
bakiyeye tam olarak bir kez iade edilmesini sağlar.
Karar (kullanıcı, 2026-12-29): yalnız yönetici iptal eder; başlamış ve geçmiş izinler de iptal edilebilir.

## Requirements
- Onaylanmış ("Tamamlandı") talebi yalnız o talebin yöneticisi iptal edebilmelidir; neden zorunludur.
- İade, onayda bakiyeden düşülen gün kadar olmalıdır; sonradan eklenen veya silinen tatil sayıyı değiştirmemelidir.
- İş günü hesabından (0007) önce onaylanmış taleplerde düşülmüş olan takvim günü sayısı iade edilmelidir.
- Bakiye, durum, neden, iade edilen gün ve iptal zamanı birlikte kaydedilmelidir; aynı talep için ikinci iade yapılamamalıdır.
- İptal edilen talep silinmemeli, "İptal Edildi" durumu, nedeni ve iade edilen günüyle görünmelidir.
- İptal edilen tarihler için yeni talep açılabilmelidir.
- Çalışanın bekleyen talebini iptal etmesi (0006) değişmemelidir.

## User experience
- Flow:
  - `leave request history --employee <id>` ile talep numarası bulunur.
  - `leave request revoke <talep> --manager <id> --reason <neden>`
- States:
  - Başarılı iptal mesajı: talebin yeni özeti, iade edilen gün ve çalışanın yeni bakiyesi.
  - Bulunamayan talep, talebin yöneticisi olmayan kişi, onaylanmamış talep (mevcut durumuyla), eksik veya boş neden için açıklayıcı hata mesajı (çıkış kodu 1).
  - `request history` satırı yöneticinin iptal ettiği talepte nedeni de gösterir; diğer satırların biçimi değişmez.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- `--manager` beyana dayanır: kimlik doğrulama yok (0001'deki bilinen sınır).
- Çalışanın yöneticisi değişse de karara bağlanmış talep eski yöneticisinde kalır (0004); onaylanmış izni yalnız talepte kayıtlı yönetici iptal edebilir.
- Onaydan sonra bakiye elle değiştirilmiş olsa da iade güncel bakiyeye eklenir. İzin için bakiye daha önce elle düzeltildiyse iptal ikinci kez gün ekler; yönetici bunu yeni bakiyeden görür.
- İade elle yapılan bakiye değişikliği sayılmaz: `employee history` içinde değil, talebin kendisinde görünür.
- Yönetici iptali içeren veri dosyasını önceki sürümler "bozuk" sayıp reddeder; dosyayı değiştirmez.
- Kapsam dışı: iznin bir kısmını iptal etme, tarihini değiştirme, çalışanın iptal istemesi, iptali geri alma, bildirim.

## Acceptance criteria
- [ ] AC-1 — Yönetici onaylanmış talebi nedeniyle iptal eder; durum "İptal Edildi" olur, düşülen gün bakiyeye eklenir, neden, gün ve zaman kaydedilir; diğer talepler, çalışanlar ve bakiye geçmişi değişmez.
- [ ] AC-2 — Onaydan sonra tatil eklense veya silinse de onayda düşülen gün iade edilir; düşülen günü kayıtlı olmayan eski onaylı talepte takvim günü iade edilir.
- [ ] AC-3 — Talebin yöneticisi olmayan herkes (başka yönetici, çalışanın kendisi, çalışanın yeni yöneticisi) reddedilir; hiçbir şey değişmez ve mesaj talebin durumunu söylemez.
- [ ] AC-4 — Beklemede, reddedilmiş, daha önce iptal edilmiş veya bulunamayan talep ve eksik, boş ya da satır sonu içeren neden reddedilir; bakiye ve dosya değişmez, ikinci iade yapılmaz.
- [ ] AC-5 — Başlamış veya bitmiş izin de iptal edilir.
- [ ] AC-6 — İptal edilen talebin tarihleri için yeni talep açılıp onaylanabilir; iptal edilen talep onaylanamaz, reddedilemez ve çalışan tarafından yeniden iptal edilemez.
- [ ] AC-7 — Çıktı iade edilen günü ve yeni bakiyeyi gösterir; `request history` iptal edilen onaylı talebi iade edilen günü ve nedeniyle gösterir, tatil listesi sonradan değişse de gün aynı kalır.
- [ ] AC-8 — Önceki sürümün yazdığı dosya kayıpsız okunur ve içindeki onaylı talep iptal edilebilir; bozuk neden veya gün sayısı dosyayı reddettirir ve dosya değişmez; mevcut 89 izin testinin beklentileri değişmeden geçer.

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
| Review findings: real / noise / deferred | 1 / 0 / 0 (VERIFY turu dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
