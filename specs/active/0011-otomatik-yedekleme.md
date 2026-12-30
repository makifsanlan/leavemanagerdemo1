# Spec 0011 — otomatik-yedekleme

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0011-plan.md`
- Self-critique: done
- Sensitive area: Bakiye Hesaplama (`docs/domain.md`) — geri yükleme bütün bakiyeleri değiştirir

## Intent
Bütün kayıtlar tek bir dosyada duruyor; yanlış bir komut ya da bozulan dosya bugün geri alınamıyor. Bu iş, veriyi
değiştiren her komuttan önce dosyanın kopyasını kendiliğinden saklar ve seçilen bir kopyaya dönmeyi sağlar.

## Requirements
- Veriyi değiştiren her komut, var olan veri dosyasını değiştirmeden önce kopyasını saklamalıdır.
- En yeni 20 yedek tutulmalı, daha eskileri silinmelidir.
- Yedek alınamazsa komut hata vermeli ve veri değişmemelidir.
- Kullanıcı yedekleri listeleyebilmeli ve kimliğiyle seçtiği yedeğe dönebilmelidir.
- Geri yükleme, önce o anki dosyayı yedeklemelidir; böylece kendisi de geri alınabilir.
- Geri yükleme, veri dosyası bozukken veya yokken de çalışmalıdır; bozuk bir yedek ise geri yüklenmemelidir.

## User experience
- Flow:
  - `leave backup list`
  - `leave backup restore --id <yedek>`
- States:
  - Liste: en yeniden eskiye; her satırda yedek kimliği, yerel saatle alındığı zaman, çalışan ve talep sayısı. Okunamayan yedek "bozuk" diye görünür.
  - Yedek yoksa bilgilendirme mesajı (çıkış kodu 0).
  - Geri yükleme: dönülen yedeğin kimliği ve önceki durumun saklandığı yeni yedeğin kimliği yazılır; veri dosyası yoksa yeni yedek olmadığı belirtilir.
  - Bilinmeyen kimlik, eksik `--id`, bozuk yedek ve alınamayan yedek için açıklayıcı hata mesajı (çıkış kodu 1).
  - Veriyi değiştiren diğer komutların çıktısı değişmez.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- Yedekler veri dosyasının yanında, `<veri dosyası>.backups` klasöründe durur (varsayılan: `.leave/data.json.backups/`). `.leave/` zaten git dışındadır; `LEAVE_DATA_FILE` ile başka yer seçen, yedeklerin de kişisel veri içerdiğini bilmelidir (README'de yazılır).
- Yedek, dosyanın bayt bayt kopyasıdır. Salt okunur, reddedilen ve hata veren komutlar yedek oluşturmaz.
- Geri yükleme dosyanın tamamını değiştirir: yedekten sonraki bütün talepler, onaylar, çalışanlar, tatiller ve bakiye geçmişi birlikte geri gider. Tek kayıt geri alınamaz.
- Geri yükleme yönetici veya neden istemez: kimlik doğrulama yok (0001'deki bilinen sınır), uygulamayı tek kişinin kullandığı varsayılır.
- Mevcut `cli/test/leave-cli.test.ts` testinin `.leave` klasöründe yalnız `data.json` bekleyen satırı, yedek klasörünü de bekleyecek biçimde güncellenir; geçici dosya kalmadığını denetlemeye devam eder. Başka mevcut beklenti değişmez.
- Yedekler aynı disktedir: disk arızasına karşı koruma sağlamaz.
- Kapsam dışı: başka diske veya buluta kopyalama, şifreleme, elle yedek alma komutu, yedek sayısını ayarlama, tek kaydı geri alma.

## Acceptance criteria
- [x] AC-1 — Veri dosyası varken veriyi değiştiren her komut (çalışan ekleme ve güncelleme; talep açma, onaylama, reddetme, iptal ve yönetici iptali; tatil ekleme ve silme) tam bir yeni yedek bırakır; yedek, dosyanın komuttan önceki haliyle bayt bayt aynıdır.
- [x] AC-2 — Salt okunur, reddedilen ve hatalı komutlar ile veri dosyasını ilk kez oluşturan komut yedek bırakmaz.
- [x] AC-3 — 20. yedekten sonra hiçbiri silinmez, 21.'de yalnız en eskisi silinir; yedek klasöründeki başka dosyalara dokunulmaz.
- [x] AC-4 — Yedek alınamazsa komut hata verir (çıkış kodu 1), veri dosyası bayt bayt aynı kalır.
- [x] AC-5 — `backup list` yedekleri en yeniden eskiye kimlik, zaman, çalışan ve talep sayısıyla gösterir; bozuk yedeği "bozuk" diye belirtir ve diğerlerini göstermeyi sürdürür; yedek yoksa bilgi mesajı verir (çıkış kodu 0) ve klasör oluşturmaz.
- [x] AC-6 — `backup restore` veri dosyasını seçilen yedekle bayt bayt aynı yapar; bakiyeler ve talepler o anki haline döner. Önceki durum yeni yedek olarak saklanır ve ona dönülerek geri yükleme geri alınabilir; seçilen yedek 20 yedeğin en eskisiyken de çalışır.
- [x] AC-7 — Geri yükleme veri dosyası bozukken (bozuk hali de saklanır) ve yokken çalışır. Bilinmeyen kimlik, yedek klasörü dışını gösteren kimlik, eksik `--id` ve bozuk yedek hata verir (çıkış kodu 1); veri dosyası ve yedekler değişmez.
- [x] AC-8 — Önceki sürümün dosyası yedeklenip geri yüklenebilir; mevcut 112 izin testi, Constraints'te yazılan tek satır dışında değişmeden geçer.

## Definition of Done
- [x] Every acceptance criterion mapped to proof (test or reproducible observation)
- [x] `scripts/check` green
- [x] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [x] Docs / ADRs updated if behavior or architecture changed
- [x] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard
| Metric | Value |
|---|---|
| Spec revisions | 0 |
| Fix rounds | 1 |
| Review findings: real / noise / deferred | 2 / 1 / 0 (VERIFY turu dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
