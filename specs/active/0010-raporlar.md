# Spec 0010 — raporlar

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0010-plan.md`
- Self-critique: done
- Sensitive area: none

## Intent
Kimin ne zaman izinli olduğunu ve kalan bakiyeleri görmek için bugün her çalışana ayrı ayrı bakmak gerekiyor.
Bu iş iki salt okunur rapor ekler: seçilen tarih aralığındaki izinler ve çalışanların bakiye özeti. İkisi de
bütün çalışanlar ya da tek bir yöneticinin ekibi için alınabilir.

## Requirements
- İzin raporu, seçilen aralıkla en az bir günü kesişen onaylanmış ("Tamamlandı") izinleri göstermelidir.
- Bakiye raporu her çalışanın kalan bakiyesini ve bekleyen taleplerinin toplam gününü göstermelidir.
- Yönetici verilirse yalnız o yöneticinin ekibi, verilmezse bütün çalışanlar gösterilmelidir.
- Ekip, çalışanın kayıtlı güncel yöneticisine göre belirlenmelidir; izni eski yönetici onaylamış olsa da sonuç değişmez.
- Raporlar hiçbir veriyi değiştirmemeli ve veri dosyası yokken dosya oluşturmamalıdır.

## User experience
- Flow:
  - `leave report absences --start <YYYY-AA-GG> --end <YYYY-AA-GG> [--manager <id>]`
  - `leave report balances [--manager <id>]`
- States:
  - İzin raporu: her satırda çalışan kimliği, adı, iznin başlangıcı, bitişi, gün sayısı ve türü; başlangıç tarihine göre sıralı.
  - Bakiye raporu: her satırda çalışan kimliği, adı, kalan bakiye ve bekleyen gün; çalışan listesindeki sırayla.
  - Aralıkta izin yoksa ve yöneticiye bağlı çalışan yoksa bilgilendirme mesajı (çıkış kodu 0).
  - Geçersiz tarih, bitişi başlangıcından önce olan aralık ve eksik seçenek için açıklayıcı hata mesajı (çıkış kodu 1).
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- Satırdaki gün sayısı iznin tamamınındır, yalnız aralığa düşen kısmın değil; `request history` ile aynı sayıdır.
- Bekleyen gün güncel tatil listesine göre iş günüdür ve bakiyeden düşülmez, ayrı gösterilir.
- Bekleyen, reddedilmiş ve iptal edilmiş talepler izin raporunda yer almaz.
- `--manager` beyana dayanır ve yalnız süzgeçtir: kimlik doğrulama yok (0001'deki bilinen sınır). Uygulamayı tek kişinin kullandığı varsayılır.
- Bakiye hesabı ve yetki kuralları değişmez, bu yüzden hassas alan işaretlenmedi.
- Kapsam dışı: dosyaya veya Excel'e aktarma, takvim görünümü, yıllık kullanım istatistikleri, izin türüne göre süzme.

## Acceptance criteria
- [ ] AC-1 — İzin raporu aralıkla kesişen bütün onaylanmış izinleri gösterir: aralığın içinde kalan, başından veya sonundan taşan, aralığı kapsayan ve yalnız ilk ya da son günde kesişen; bir gün dışarıda kalan gösterilmez.
- [ ] AC-2 — Beklemede, reddedilmiş ve iptal edilmiş talepler (yönetici iptali dahil) izin raporunda görünmez.
- [ ] AC-3 — İzin raporu başlangıç tarihine göre sıralıdır; satırda kimlik, ad, tarihler, tür ve `request history` ile aynı gün sayısı vardır.
- [ ] AC-4 — Bakiye raporu her çalışan için kayıtlı bakiyeyi ve yalnız bekleyen taleplerinin toplam iş gününü gösterir; bekleyen talebi olmayanda bu sayı 0'dır.
- [ ] AC-5 — `--manager` verilince iki rapor da yalnız güncel yöneticisi o olan çalışanları gösterir; verilmeyince yöneticisi olmayanlar dahil bütün çalışanları gösterir.
- [ ] AC-6 — Sonuç yoksa bilgi mesajı (çıkış kodu 0); geçersiz tarih, ters aralık ve eksik tarih için hata mesajı (çıkış kodu 1) verilir.
- [ ] AC-7 — Raporlar veri dosyasını bayt bayt aynı bırakır, dosya yokken oluşturmaz; önceki sürümün dosyasıyla çalışır; mevcut 100 izin testinin beklentileri değişmeden geçer.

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
