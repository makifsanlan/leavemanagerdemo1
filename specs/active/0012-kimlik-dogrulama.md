# Spec 0012 — kimlik-dogrulama

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0012-plan.md`
- Self-critique: done
- Sensitive area: Yetkilendirme (`docs/domain.md`)

## Intent
Bugün `--manager mgr-1` yazan herkes o yönetici adına izin onaylayabiliyor (0001'den beri bilinen sınır). İK, izin
işlemlerini gerçekten yetkili kişinin yaptığından emin olmak istiyor. Bu iş kişisel hesap ve parolayla giriş getirir,
izin talebi işlemlerini giriş yapan kişiye bağlar. Çalışan kayıtları, tatil, rapor ve yedek komutlarının role göre
kısıtlanması ayrı bir iştir (0013).

## Requirements
- İlk İK hesabı, hiç hesap yokken tek seferlik kurulumla açılmalıdır; diğer hesapları yalnız İK yönetebilmelidir.
- Kurulumdan önce bütün komutlar bugünkü gibi çalışmalı, kurulumdan sonra girişsiz hiçbir veri komutu çalışmamalıdır.
- Her hesabın tek rolü vardır: Çalışan, Yönetici veya İK. Her rol kendi izin talebini açabilir ve iptal edebilir;
  onay, ret ve onaylanmış izni iptal yalnız Yönetici rolüyle ve yalnız talebin yöneticisince yapılabilir.
- Kişi kendi kimliğini yazmak zorunda kalmamalı; başkasının kimliğini yazarsa komut reddedilmelidir.
- İK'nın verdiği parola geçici olmalı, sahibi onu değiştirmeden başka işlem yapamamalıdır.
- Parola komut satırından alınmamalı, ekranda görünmemeli ve okunabilir biçimde saklanmamalıdır.
- Yedekten dönmek hesapları ve parolaları değiştirmemelidir.

## User experience
- Flow:
  - Kurulum: `leave setup --id <id>` → parola iki kez sorulur → İK hesabı açılır, ardından giriş gerekir.
  - Hesap (İK): `leave account add --id <id> --role <Çalışan|Yönetici|İK>`, `leave account list`,
    `leave account reset --id <id>`, `leave account remove --id <id>`. `add` ve `reset` geçici parolayı iki kez sorar.
  - Kişi: `leave login --id <id>` → parola; `leave account password` → eski parola, iki kez yeni parola; `leave logout`.
  - Talep komutları: `--employee` ve `--manager` giriş yapılmışken yazılmayabilir; o zaman giriş yapan kişi geçerlidir.
- States:
  - Giriş başarılı: kimlik, rol ve oturumun yerel bitiş saati; parola geçiciyse değiştirme komutu da yazılır.
  - Hesap listesi: kimlik, rol ve varsa "geçici parola"; parola veya özeti hiçbir çıktıda görünmez.
  - Giriş yok, süresi dolmuş oturum, yetkisiz işlem, geçici parola, hatalı giriş ve bozuk hesap dosyası: ne yapılacağını
    söyleyen hata (çıkış kodu 1).
  - Oturum yokken `logout`: bilgi mesajı (çıkış kodu 0).
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- **Koruma sınırı:** Veri ve hesaplar yerel dosyalardır. Dosyalara yazabilen biri onları elle değiştirebilir, hesap
  dosyasını silerek korumayı kaldırabilir. Bu iş yalnız komut üzerinden başkası adına işlem yapılmasını önler (README'de yazılır).
- **0013'e kadar açık kalan yol:** Giriş yapan herkes çalışan kaydı, bakiye, yönetici, tatil ve yedekleri değiştirebilir;
  bir Yönetici, çalışanı kendine bağlayıp iznini onaylayabilir. 0012, 0013 olmadan tam yetkilendirme sayılmaz (README'de yazılır).
- Görüntüleme: `request history` ve `balance` kişinin kendisi, güncel yöneticisi (Yönetici rolüyle) ve İK içindir.
  `request list` Yönetici'nin kendi bekleyen taleplerini gösterir.
- Oturum girişten 8 saat sonra biter, kullanımla uzamaz. Hesap başına tek oturum vardır: yeni giriş öncekini kapatır.
  Parola değişikliği, sıfırlama ve hesap silme de oturumu kapatır.
- Parola 8–128 karakterdir, satır sonu gibi denetim karakteri içeremez; yeni parola eskisiyle aynı olamaz.
- Terminal yoksa parola sorulmaz ve komut hata verir. Betikler için `--password-stdin` parolaları satır satır girdiden okur.
- Çalışan rolü yalnız kayıtlı çalışana verilir; Yönetici ve İK kayıtlı çalışan olmayabilir. Rol değişikliği, hesabı silip
  yeniden açmaktır. Son İK hesabı silinemez.
- Hesaplar veri dosyasından ayrı saklanır ve yedeklenmez. Veri dosyasının biçimi değişmez, mevcut kayıtlar aynen kalır.
- Hesap dosyası bozuk veya okunamıyorsa komutlar korumasız çalışmaz, hata verir.
- Split: 0012 (hesap, giriş, talep komutları) ve 0013 (diğer komutların role göre kısıtlanması) — makifsanlan, 2026-12-31.
- Kapsam dışı: sunucu, SSO, e-postayla sıfırlama, İK parolasını unutunca kurtarma, hatalı girişte kilitleme, iki aşamalı
  doğrulama, işlemi yapanın kaydı.

## Acceptance criteria
- [x] AC-1 — Kurulumdan önce mevcut komutların çıktısı ve davranışı değişmez; mevcut 126 izin testi değiştirilmeden geçer.
- [x] AC-2 — `setup` hiç hesap yokken İK hesabı açar; hesap varken, parolalar uyuşmazken veya kurala uymazken hata verir ve hesaplar değişmez.
- [x] AC-3 — Kurulumdan sonra girişsiz, çıkış yapılmış, süresi 8 saatte dolmuş veya yeni girişle kapanmış oturumla her veri ve hesap komutu reddedilir, veri değişmez; yardım, `login` ve `logout` çalışır.
- [x] AC-4 — Doğru parola oturum açar. Yanlış parola ile bilinmeyen kimlik aynı hatayı verir ve açık oturumu kapatmaz.
- [x] AC-5 — Hesap ekleme, listeleme, sıfırlama ve silme yalnız İK'ya açıktır. Yinelenen kimlik, geçersiz rol, kayıtlı olmayan Çalışan, bilinmeyen hesap ve son İK hesabının silinmesi hata verir; silinen veya sıfırlanan hesabın oturumu geçersizdir.
- [x] AC-6 — Geçici parolayla giren kişi parolasını değiştirmeden yalnız `account password` ve `logout` çalıştırabilir; değişiklik eski parolayı ister, oturumu kapatır ve sonrasında yalnız yeni parola geçer.
- [x] AC-7 — `request create` ve `request cancel` giriş yapan kişi adına çalışır; başka bir `--employee` reddedilir, veri değişmez.
- [x] AC-8 — `request list`, `approve`, `reject` ve `revoke` yalnız Yönetici rolüyle ve giriş yapan kişi adına çalışır; Çalışan, İK, başka `--manager` ve talebin yöneticisi olmayan Yönetici reddedilir, veri değişmez.
- [x] AC-9 — `request history` ve `balance` kişinin kendisine, güncel yöneticisine ve İK'ya açıktır, başkasına reddedilir; `--employee` yazılmazsa kişinin kendi kaydı gösterilir.
- [x] AC-10 — Parola çıktılarda ve dosyalarda okunabilir biçimde bulunmaz, terminalde yazılırken görünmez; terminal yokken `--password-stdin` verilmezse komut hata verir.
- [x] AC-11 — Yedekten dönmek hesapları değiştirmez; bozuk hesap dosyasıyla hiçbir veri komutu çalışmaz ve dosyanın üzerine yazılmaz.

## Definition of Done
- [x] Every acceptance criterion mapped to proof (test or reproducible observation)
- [x] `scripts/check` green
- [x] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [x] Docs / ADRs updated if behavior or architecture changed
- [x] Spec moved to `specs/done/` (it becomes immutable there)

## Scorecard (fill at ship — honest numbers make the process improvable)
| Metric | Value |
|---|---|
| Spec revisions | 0 |
| Fix rounds | 3 |
| Review findings: real / noise / deferred | 6 / 0 / 0 (VERIFY turları dahil) |
| Regressions introduced | 0 |
| Bugs escaped to production | 0 (sevk anında) |
