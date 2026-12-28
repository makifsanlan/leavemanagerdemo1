# Spec 0002 — ci-yesil (mini)

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0002-plan.md`
- Self-critique: done
- Sensitive area: none
- Lane: change
- Source: B-2 (`specs/backlog.md`; spec 0001, VERIFY round 2)

## Intent
GitHub'daki CI, izin modülünden bağımsız iki nedenle kırmızı: `check` işi bağımlılıkları kurmuyor, `cli`
işi ise yapılandırılmamış ANEW şablonu bekleyen testleri çalıştırıyor. CI'ın bu projeyi doğru biçimde
sınaması ve birleştirme kararına gerçek kanıt vermesi gerekiyor.

## Changed behavior
- [ ] CB-1 — `check` işi Node'u kurar, bağımlılıkları `cli/package-lock.json` ile yükler ve temiz bir kopyada `./scripts/ci check` yeşil biter.
- [ ] CB-2 — ANEW'in kendi kurulum testleri bu projenin CI'ında çalışmaz: şablonun geliştirme klasörü `.anew-dev/` depodan kaldırılır ve `cli` işinin adımları var olan koşullarıyla atlanır.

## Preserved behavior
- [ ] PB-1 — `doctor` işi değişmez ve `./scripts/ci --base origin/main doctor selftest` yeşil kalır.
- [ ] PB-2 — `scripts/check` aynı üç adımı (build, typecheck, test) çalıştırır; 26 izin testinin hepsi geçer.
- [ ] PB-3 — Hiçbir test dosyası silinmez, atlanmaz veya zayıflatılmaz; `cli/` altındaki ANEW kaynakları ve testleri yerinde kalır.

## Out of scope
- ANEW testlerini bu depoya uyarlamak; ANEW paketini yayımlamak (B-1).
- `cli` işini iş akışı dosyasından silmek: koşulu zaten kapsıyor.

## Definition of Done
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Criterion ↔ evidence table complete for CB-* **and** PB-*
- [ ] Spec moved to `specs/done/` (immutable there)
