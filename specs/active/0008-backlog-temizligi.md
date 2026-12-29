# Spec 0008 — backlog-temizligi (mini)

- Status: In progress
- Mode: lite
- Plan: `specs/plans/0008-plan.md`
- Self-critique: done
- Sensitive area: none
- Lane: change
- Source: B-1 ve B-5 (`specs/backlog.md`; spec 0001, review round 2 ve spec 0007, VERIFY round 1)

## Intent
İzin uygulamasının derlenmiş dosyası (`leave.cjs`) ilgisi olmayan ANEW npm paketine giriyor. Ayrıca komut
çıktısındaki gün sayısının eklenen tatilleri hesaba kattığını koruyan test yok. Bu iş ikisini kapatır.

## Changed behavior
- [ ] CB-1 — `@anewdev/create-anew` paketi `dist/leave.cjs` dosyasını içermez; `dist/anew.cjs`, `README.md` ve `package.json` pakette kalır.

## Preserved behavior
- [ ] PB-1 — `npm --prefix cli run build` iki dosyayı da üretir ve `node cli/dist/leave.cjs` depo içinde bugünkü gibi çalışır.
- [ ] PB-2 — Bekleyen talebin gün sayısı `request list` ve `request history` çıktısında eklenen tatili hesaba katar; bu artık testle korunur (B-5). Ürün davranışı değişmez.
- [ ] PB-3 — Mevcut 87 izin testinin beklentileri değişmeden geçer.

## Out of scope
- İzin uygulamasını ayrı bir paket olarak yayımlamak veya `leave` komutunu kurulabilir yapmak.
- Paketi npm'de yayımlamak.
- Pakete giren `cli/README.md` içindeki izin yönetimi bölümünü ayırmak.
- Bakiye hesabı ve yetki kuralları: değişmez, bu yüzden hassas alan işaretlenmedi.

## Definition of Done
- [ ] `scripts/check` green
- [ ] Independent review done; real findings fixed, noise rejected with written rationale, deferred ones in `specs/backlog.md`
- [ ] Criterion ↔ evidence table complete for CB-* **and** PB-*
- [ ] Spec moved to `specs/done/` (immutable there)
