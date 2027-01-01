# Spec 0014 — islem-kaydi

- Status: Draft
- Mode: lite
- Plan: `specs/plans/0014-plan.md`
- Self-critique: pending (spec onayı)
- Sensitive area: Yetkilendirme, Bakiye Hesaplama (`docs/domain.md`)

## Intent
Bugün bir iznin kimin hesabıyla onaylandığı, bir hesabı kimin sıfırladığı veya bir çalışanı kimin başka yöneticiye bağladığı
görülemiyor; İK, bir Yönetici hesabı üzerinden izin onaylatırsa iz kalmıyor (0013'teki bilinen sınır). Çalışan, yönetici ve
İK, kendini ilgilendiren değişikliği kimin yaptığını görebilmek istiyor. Bu iş böyle bir işlemi engellemez, görünür yapar.

## Requirements
- Kurulumdan sonra veriyi veya hesapları değiştiren her başarılı işlem kaydedilmelidir.
- Kayıt; zamanı, işlemi yapan hesabı, işlemi, ilgili kişiyi ve varsa talebi göstermeli; bakiye ve yönetici değişikliğinde eski
  ve yeni değeri de içermelidir. Parola veya parola özeti hiçbir kayıtta bulunmamalıdır.
- Herkes kaydın yalnız kendini ilgilendiren bölümünü, İK tamamını görebilmelidir.
- Kayıt yazılamazsa işlem yapılmamalı; işlem başarısız olursa kayıt kalmamalıdır.
- Yedekten dönmek kaydı geri almamalı, geri yükleme de kaydedilmelidir.
- Hiçbir komut kaydı silememeli veya değiştirememelidir.

## User experience
- Flow: `leave audit list [--start <YYYY-AA-GG>] [--end <YYYY-AA-GG>]`
- Kaydedilen işlemler: talep açma, onay, ret, iptal ve onaylanmış izni iptal; çalışan ekleme ve güncelleme; tatil ekleme ve
  silme; yedekten dönüş; kurulum, hesap açma, sıfırlama, silme ve parola değiştirme.
- Kim neyi görür:

| Rol | Gördüğü kayıtlar |
|---|---|
| Çalışan | kendi hesabıyla yapılanlar ve kendisiyle ilgili olanlar |
| Yönetici | Çalışan'ın gördükleri, güncel ekibiyle ilgili olanlar ve eski ya da yeni yönetici olarak adının geçtikleri |
| İK | hepsi |

- Tatil değişikliği ve yedekten dönüş herkesi ilgilendirir; üç rol de görür.
- States:
  - Liste: en yeniden eskiye, her işlem bir satır; zaman yerel saattir. Tarih süzgeci yerel güne göredir, iki uç dahildir.
  - Görülecek kayıt yoksa bilgi mesajı (çıkış kodu 0).
  - Geçersiz tarih veya ters aralık: açıklayıcı hata (çıkış kodu 1).
  - Kurulum yapılmadıysa: önce kurulum gerektiğini söyleyen hata (çıkış kodu 1).
  - Kayıt yazılamıyor veya bozuk: değişiklik yapan komut ve liste hata verir (çıkış kodu 1); kayıt dosyasına dokunulmaz.
  - Diğer komutların çıktısı değişmez.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- Kurulumdan önceki işlemler kaydedilmez, geçmiş işlemler sonradan eklenmez. Daha önce kurulum yapılmış veride kayıt, bu
  sürümdeki ilk değişiklikle başlar.
- Kayıt veri dosyasından ayrıdır, süresiz saklanır ve yedeklenmez. Kişisel veri içerir (README'de yazılır).
- **Koruma sınırı:** Kayıt yerel bir dosyadır; ona yazabilen biri kaydı değiştirebilir veya silebilir, bu fark edilmez.
- Kayıt hesabı gösterir, hesabı kullanan kişiyi değil: İK, sıfırladığı hesapla işlem yaparsa onay yöneticinin adıyla görünür,
  hemen öncesindeki sıfırlama ise İK'nın adıyla. Silinip aynı kimlikle yeniden açılan hesap aynı kişi sayılır.
- İşlem sırasında program veya bilgisayar aniden kapanırsa, yapılmamış bir işlemin kaydı kalabilir; kayıtsız değişiklik kalmaz.
- Ret, iptal ve bakiye nedenleri kayda yazılmaz; bugünkü yerlerinde görünmeye devam eder.
- Veri ve hesap dosyalarının biçimi değişmez.
- Kapsam dışı: giriş, çıkış ve reddedilen denemeler, rapor görüntüleme, dışa aktarma, kaydı imzalama, saklama süresi, bildirim.

## Acceptance criteria
- [ ] AC-1 — Kurulumdan önce kayıt oluşmaz ve mevcut komutların davranışı değişmez; `audit list` kurulum ister; mevcut 172 izin testi değiştirilmeden geçer.
- [ ] AC-2 — Kurulumdan sonra User experience'ta sayılan her işlem tam bir kayıt bırakır; kayıtta zaman, işlemi yapan, işlem, ilgili kişi ve varsa talep doğrudur.
- [ ] AC-3 — Salt okunur, reddedilen ve hatalı komutlar ile `login` ve `logout` kayıt bırakmaz.
- [ ] AC-4 — Elle bakiye ve yönetici değişikliği kaydı eski ve yeni değeri gösterir; hiçbir kayıtta parola veya özeti bulunmaz.
- [ ] AC-5 — Çalışan yalnız kendi hesabıyla yapılanları, kendisiyle ilgili olanları ve herkesi ilgilendirenleri görür.
- [ ] AC-6 — Yönetici ayrıca güncel ekibiyle ilgili olanları ve eski ya da yeni yönetici olarak adının geçtiklerini görür, başka ekibin kaydını görmez; İK hepsini görür.
- [ ] AC-7 — İK yeni bir Yönetici hesabı açıp çalışanı ona bağlar, izni onaylatır ve geri alırsa; çalışan ve asıl yöneticisi iki bağlama işlemini İK'nın, onayı yeni hesabın adıyla görür.
- [ ] AC-8 — Kayıt yazılamazsa veya bozuksa değişiklik yapan her komut hata verir; veri, hesaplar, yedekler ve kayıt dosyası değişmez. Veri yazılamazsa kayıt kalmaz.
- [ ] AC-9 — Yedekten dönüş önceki kayıtları korur ve kendisi de, dönülen yedeğin kimliğiyle kaydedilir.
- [ ] AC-10 — Liste en yeniden eskiye ve yerel saatledir; tarih süzgeci iki ucu kapsar; boş sonuç bilgi mesajı, geçersiz tarih ve ters aralık hata verir.

## Definition of Done
- [ ] Every acceptance criterion mapped to proof (test or reproducible observation)
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Docs / ADRs updated if behavior or architecture changed
- [ ] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard (fill at ship — honest numbers make the process improvable)
| Metric | Value |
|---|---|
| Spec revisions | |
| Fix rounds | |
| Review findings: real / noise / deferred | |
| Regressions introduced | |
| Bugs escaped to production | |
