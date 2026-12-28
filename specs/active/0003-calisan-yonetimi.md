# Spec 0003 — calisan-yonetimi

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0003-plan.md`
- Self-critique: done
- Sensitive area: Bakiye Hesaplama, Yetkilendirme (`docs/domain.md`)

## Intent
İzin modülü şu an yalnızca örnek çalışan `emp-1` ile çalışıyor; yeni çalışan eklenemediği için gerçek bir
ekipte kullanılamıyor. Bu iş, çalışanların başlangıç bakiyesi ve yöneticisiyle birlikte komut satırından
eklenmesini ve listelenmesini sağlar.

## Requirements
- Çalışan; kimlik, ad, e-posta, başlangıç bakiyesi ve yönetici kimliğiyle eklenebilmelidir. Hepsi zorunludur.
- Kayıtlı bir kimlik yeniden eklenememeli, mevcut çalışanın bakiyesi ve bilgileri değişmemelidir.
- Başlangıç bakiyesi sıfır veya pozitif tam sayı olmalıdır.
- Çalışan kendi yöneticisi olamamalıdır; aksi halde kendi iznini onaylayabilir.
- Çalışanlar bakiyeleri ve yöneticileriyle listelenebilmelidir.
- Örnek çalışan gerçek ekibin listesine karışmamalıdır.

## User experience
- Flow:
  - `leave employee add --id <id> --name <ad> --email <e-posta> --balance <gün> --manager <id>`
  - `leave employee list`
  - Eklenen çalışan mevcut `leave request …` ve `leave balance` komutlarıyla hemen kullanılabilir.
- States:
  - Başarılı ekleme mesajı ve eklenen çalışanın özeti.
  - Kayıtlı kimlik, geçersiz alan veya eksik seçenek için açıklayıcı hata mesajı (çıkış kodu 1).
  - Liste: her satırda kimlik, ad, bakiye ve yönetici.
- Design reference: none — the flow above is the design.
- Accessibility: N/A (CLI tabanlı arayüz).

## Constraints & out of scope
- Kimlik yalnız harf, rakam, `-` ve `_` içerir. E-postada temel biçim kontrolü yapılır, posta gönderilmez.
- Yöneticinin kayıtlı bir çalışan olması gerekmez.
- Komutu kimin çalıştırdığı denetlenmez: bu sürümde kimlik doğrulama yok (0001'deki bilinen sınır).
- Kapsam dışı: çalışan güncelleme ve silme, bakiyeyi sonradan değiştirme, yıllık hak ediş, toplu içe aktarma.

## Acceptance criteria
- [ ] AC-1 — Geçerli bilgilerle eklenen çalışan kaydedilir ve ayrı komutlarla izin talebi açıp yöneticisinden onay alabilir; bakiyesi başlangıç değerinden düşer.
- [ ] AC-2 — Kayıtlı bir kimlikle ekleme reddedilir; mevcut çalışanın bakiyesi ve bilgileri değişmez.
- [ ] AC-3 — Negatif, kesirli veya sayı olmayan bakiye reddedilir ve hiçbir şey kaydedilmez; 0 kabul edilir.
- [ ] AC-4 — Yöneticisi kendisi olan çalışan reddedilir.
- [ ] AC-5 — Eksik veya geçersiz kimlik, ad, e-posta ya da yönetici reddedilir ve hiçbir şey kaydedilmez.
- [ ] AC-6 — `leave employee list` bütün çalışanları kimlik, ad, bakiye ve yöneticiyle gösterir.
- [ ] AC-7 — Veri dosyası yokken eklenen ilk çalışan örnek `emp-1`'in yerine geçer; veri dosyası varsa mevcut çalışanlar ve talepler korunur.
- [ ] AC-8 — Veri dosyası yokken mevcut komutlar bugünkü gibi örnek `emp-1` ile çalışır; 0001'in testleri değişmeden geçer.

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
| Fix rounds | 2 (ikincisi yalnız belge) |
| Review findings: real / noise / deferred | 4 / 1 / 0 (VERIFY turları dahil) |
| Regressions introduced | 1 (L-1; sevkten önce düzeltildi) |
| Bugs escaped to production | 0 (sevk anında) |
