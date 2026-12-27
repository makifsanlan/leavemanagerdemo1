# AGENTS.md — Proje Kuralları

> **DURUM: YAPILANDIRILDI.** Bu çalışma alanı bir İK İzin Yönetim Sistemi projesine uyarlanmıştır.

## Proje Özeti
Bu proje, çalışanların izin taleplerini yönetmek, onay süreçlerini takip etmek ve izin bakiyelerini izlemek için tasarlanmış bir İK otomasyon sistemidir. Basitleştirilmiş Temiz Mimari prensiplerini takip eder.

## Operasyonel Mod

**Mod: lite** — bootstrap tarafından ayarlandı; her iş akışı kapılarına saygı duyar.
**Approvals: auto** — insan spec onayından sonra, plan onayı ve triyaj bağımsız denetçinin önerisini izler; sevkiyat (ship), Kritik bulgular ve hassas alanlar insanda kalır; `human` dört insan kapısını geri getirir (ANEW-0013).
**Start work** lite modda `/new-feature` ile başlar (segmentleri zincirler ve her insan kapısında durur). Segment komutları her zaman durur (`workflows/segments.md`).
**Language: chat=tr · docs=tr** — bootstrap tarafından ayarlandı; protokol alanları İngilizce kalır (`docs/conventions.md`).

## Invariant rules (bunlar bootstrap sonrası korunur — asla silmeyin veya zayıflatmayın)

1. **Spec yoksa, kod yok.** Her iş, `specs/active/` altında bir spec olarak başlar (`specs/TEMPLATE.md` dosyasından).
2. **İnşadan önce plan.** Kod yazılmadan önce plan onaylanır — bir insan tarafından veya `Approvals: auto` altında bağımsız bir plan kontrolünün kaydedilmiş sonucuyla.
3. **Üretici asla kendi işini doğrulamaz.** İnceleme ve QA, inşacının sohbetinden değil, dosyalardan (diff + spec) çalışan ayrı bir oturumda veya salt okunur bir alt temsilcide çalışır.
4. **İddialar yerine kanıtlar.** "Tamamlandı" durumu için `scripts/check` yeşil olmalı ve her kabul kriteri bir kanıta eşlenmelidir. Kanıt göstermeden tamamlanma iddiasında bulunmayın.
5. **Testler korunur.** Yeşil sonucu almak için assert'leri zayıflatmak, testleri silmek veya atlamak yasaktır — her zaman.
6. **Öneri kuralı.** Her soru, seçenek veya bulgu kendi öneriniz ve gerekçenizle gelir. Onay almadan hiçbir şey uygulanmaz: insanın veya Onaylar kuralının izin verdiği durumlarda kaydedilen `auto` kararı.
7. **Sevk edilen spec'ler sabittir.** `specs/done/` altındaki dosyalar asla düzenlenmez.
8. **Belirsizlik yüzeye çıkarılır, varsayılmaz.** Belirsizlik veya döküman/kod çelişkisi durumunda: durun ve eşleşen kurtarma rampasını kullanın (`prompts/recovery/`).

## Where things live

| What | Where |
|---|---|
| Architecture & boundaries | `docs/architecture.md` |
| Domain language & business rules | `docs/domain.md` |
| Coding conventions | `docs/conventions.md` |
| Testing rules | `docs/testing.md` |
| Security rules | `docs/security.md` |
| Git & branching rules | `docs/git.md` |
| Decisions (ADRs) · roles (who may do what) | `docs/decisions/` · `docs/roles/` |
| Specs & plans | `specs/active/` · `specs/plans/` · shipped → `specs/done/` · deferred findings → `specs/backlog.md` |
| Processes & gates · prompts & recovery ramps | `workflows/` · `prompts/` |
| Every command: what it does, where it stops, lite vs strict | `docs/commands.md` |
| The single verification command | `scripts/check` |
