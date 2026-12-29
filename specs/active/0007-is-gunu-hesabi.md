# Spec 0007 — is-gunu-hesabi

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0007-plan.md`
- Self-critique: done
- Sensitive area: Bakiye Hesaplama (`docs/domain.md`)

## Intent
İzin bugün takvim günü olarak sayılıyor; cumadan pazartesiye alınan izin bakiyeden 4 gün düşüyor. Bu iş
cumartesi, pazar ve resmi tatilleri izin gününden çıkarır, böylece çalışan yalnız iş günleri için bakiye harcar.
Karar (kullanıcı, 2026-12-29): cumartesi izin gününden sayılmaz.

## Requirements
- İzin günü, tarih aralığındaki cumartesi, pazar ve resmi tatil dışındaki günlerin sayısıdır; bütün izin türlerinde aynıdır.
- Tarihi her yıl aynı olan ulusal tatiller kendiliğinden tanınmalıdır: 1 Ocak, 23 Nisan, 1 Mayıs, 19 Mayıs, 15 Temmuz, 30 Ağustos, 29 Ekim.
- Tarihi değişen tatiller (dini bayramlar) ve iş yerinin ek tatilleri komutla eklenebilmeli, listelenebilmeli ve silinebilmelidir.
- Bekleyen talebin günü, onaylandığı andaki tatil listesine göre hesaplanmalıdır.
- Onayda düşülen gün sayısı taleple birlikte saklanmalı ve sonradan değişmemelidir.
- Bu işten önce onaylanmış talepler, düşüldükleri takvim günü sayısıyla görünmeye devam etmelidir; bakiyeler yeniden hesaplanmaz.

## User experience
- Flow:
  - `leave holiday add --date <YYYY-AA-GG> --name <ad>`
  - `leave holiday list --year <YYYY>`
  - `leave holiday remove --date <YYYY-AA-GG>`
- States:
  - Tatil ekleme ve silmede başarı mesajı ve tatilin özeti.
  - Liste: o yılın sabit ve eklenen tatilleri, tarih sırasıyla, tarih ve adla.
  - Geçersiz tarih, yıl veya ad, zaten tatil olan gün, listede olmayan tatilin silinmesi ve sabit tatilin silinmesi için açıklayıcı hata mesajı (çıkış kodu 1).
  - İçinde iş günü olmayan talep için açıklayıcı hata mesajı (çıkış kodu 1).
  - Talep çıktıları gün sayısını iş günü olarak gösterir.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- İş günü içermeyen yeni talep açılamaz; sonradan eklenen tatil yüzünden iş günü kalmayan bekleyen talep onaylanamaz, reddedilebilir veya iptal edilebilir.
- Tarih çakışması eskisi gibi bütün takvim aralığına bakar.
- Dini bayramların tarihleri hazır gelmez; girilmeyen bayram iş günü sayılır.
- Yarım gün tatiller (arife, 28 Ekim öğleden sonra) tam iş günü sayılır; bakiye tam sayıdır.
- Tatil listesini kimin değiştirdiği denetlenmez: kimlik doğrulama yok (0001'deki bilinen sınır).
- Davranış bilerek değiştiği için, takvim gününe dayanan eski testlerin yalnız tarihleri veya beklenen günleri güncellenir; sınadıkları kural aynı kalır ve hiçbiri silinmez. Ön denemede hafta sonu kuralı 5 testi kırdı; iş günü içermeyen talep kuralı cumartesiye talep açan bir testi daha etkiler. Kesin liste planda yazılır.
- Kapsam dışı: çalışana özel çalışma günleri veya vardiya, yarım gün izin, tatilleri internetten alma, eski izinler için bakiye iadesi.

## Acceptance criteria
- [ ] AC-1 — Cumadan pazartesiye izin 2 gün sayılır; onayda bakiyeden 2 gün düşer. Kural dört izin türünde aynıdır.
- [ ] AC-2 — Hafta içine gelen sabit veya eklenmiş tatil izin gününden sayılmaz; hafta sonuna gelen tatil iki kez düşülmez.
- [ ] AC-3 — İş günü içermeyen talep açılamaz ve hiçbir şey değişmez; sonradan iş günü kalmayan bekleyen talebin onayı reddedilir, bakiye değişmez.
- [ ] AC-4 — Yeterli bakiye iş gününe göre denetlenir: bakiye kadar iş günü kabul edilir, bir fazlası talepte ve onayda reddedilir; bakiye eksiye düşmez.
- [ ] AC-5 — Tatil eklenir, yıla göre tarih sırasıyla listelenir ve silinir; geçersiz tarih, yıl veya ad, tekrar eklenen gün, bulunmayan tatil ve sabit tatilin silinmesi reddedilir, veri dosyası değişmez.
- [ ] AC-6 — Tatil eklemek veya silmek bekleyen talebin gün sayısını değiştirir; onaylanmış talebin gün sayısını, hiçbir bakiyeyi ve bakiye geçmişini değiştirmez.
- [ ] AC-7 — Bütün talep çıktıları iş gününü gösterir; onaylanmış talep, onayda düşülen günü gösterir.
- [ ] AC-8 — Önceki sürümün yazdığı dosya kayıpsız okunur: eski onaylı talep takvim günüyle görünür, bekleyen talep iş günüyle onaylanır, bakiyeler yeniden hesaplanmaz; tatil listesi olmayan dosya geçerlidir, bozuk tatil listesi veya gün sayısı dosyayı reddettirir ve dosya değişmez.
- [ ] AC-9 — Planda adı geçenler dışındaki eski testler değişmeden geçer; adı geçenler aynı kuralı iş günüyle sınar.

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
| Review findings: real / noise / deferred | 0 / 3 / 1 (VERIFY turu dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
