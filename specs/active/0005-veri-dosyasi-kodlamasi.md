# Spec 0005 — veri-dosyasi-kodlamasi (mini)

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0005-plan.md`
- Self-critique: done
- Sensitive area: none
- Lane: change
- Source: B-3 ve B-4 (`specs/backlog.md`; spec 0004, review round 2 ve VERIFY round 1)

## Intent
Veri dosyası elle UTF-8 dışında bir kodlamayla kaydedilirse uygulama bunu fark etmiyor ve sonraki
kayıtta Türkçe harfleri kalıcı olarak bozuyor. Bu iş veri kaybını önler ve bakiye geçmişindeki zamanın
doğruluğunu koruyan eksik testi ekler.

## Changed behavior
- [ ] CB-1 — Geçerli UTF-8 olmayan veri dosyasında okuyan ve yazan bütün komutlar çıkış kodu 1 ile durur; dosya bayt bayt aynı kalır.
- [ ] CB-2 — Hata mesajı dosyanın yolunu ve UTF-8 olarak kaydedilmesi gerektiğini söyler.

## Preserved behavior
- [ ] PB-1 — UTF-8 dosyalar bugünkü gibi çalışır; Türkçe harfler okuma ve yazmadan sonra aynı kalır.
- [ ] PB-2 — Bozuk JSON ve UTF-8 BOM ile başlayan dosya bugünkü gibi "Veri dosyası bozuk" hatasıyla reddedilir ve değişmez.
- [ ] PB-3 — Bakiye geçmişine güncellemenin yapıldığı an yazılır; bu artık testle korunur (B-4). Ürün davranışı değişmez.
- [ ] PB-4 — Mevcut 53 izin testinin beklentileri değişmeden geçer.

## Out of scope
- Başka kodlamaları otomatik tanıma veya dönüştürme; daha önce bozulmuş harfleri onarma.
- BOM'lu dosyaları kabul etmek.
- Bakiye hesabı ve yetki kuralları: değişmez, bu yüzden hassas alan işaretlenmedi.

## Definition of Done
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Criterion ↔ evidence table complete for CB-* **and** PB-*
- [ ] Spec moved to `specs/done/` (immutable there)
