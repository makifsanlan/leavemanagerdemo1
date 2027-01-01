# Backlog — deferred findings

Findings triaged as **defer**: real, but fixed later by decision (`workflows/feature-development.md`,
step 7) — a human's, or `auto` by the Approvals rule (a Low/Info finding still reported after
fix-2 lands here with `Deferred by: auto`). Nothing lands here without that decision; noise is rejected in the triage record, not parked here.

- A criterion moved out at the ship gate (R-08, `→ moved to B-<n>`) lands here too, by the
  human's ship decision; the entry names the spec and criterion.
- One entry per finding, newest last. Delete the entry in the commit of the work that closes it.
- An entry that grows into new behavior becomes a spec (`specs/active/`), not a fix.

<!-- Format (labels stay English):
- **B-<n>** — <finding, one line> — Source: spec <NNNN>, review round <n> (<file:line>) — Severity: <…>
  — Recommendation: <the reviewer's action> — Deferred by: <name, or auto>, <YYYY-MM-DD>, <why>
  A decision deferred at bootstrap (its REPORT) uses Source: bootstrap <YYYY-MM-DD>.
-->

- **B-1** — `LEAVE_SESSION_FILE` hesap dosyasını gösterirse girişsiz `logout` o dosyayı siler ve giriş zorunluluğu kalkar — Source: spec 0013, review round 2 (cli/src/application/account-service.ts:64, cli/src/infrastructure/session-file.ts:30) — Severity: Info
  — Recommendation: `logout` yalnız içinde oturum anahtarı bulunan dosyayı silsin; `login` oturum dosyası olmayan bir dosyanın üzerine yazmasın — Deferred by: makifsanlan, 2027-01-01, 0012'nin oturum dosyasından geliyor, 0013'ün kapsamı değil
- **B-2** — Kurulum yapılmış ama yedek klasörü henüz yokken, `\\.\` aygıt yolu ve sonuna nokta eklenen klasör adıyla girişsiz sahte yedek bırakılabilir — Source: spec 0013, review round 3 (cli/src/leave-cli.ts, `assertNotBackup`; cli/src/infrastructure/files.ts:16) — Severity: Info
  — Recommendation: `setup` ve `login` yedek klasörünü baştan oluştursun; klasör varken gerçek adı bulunur (denenmedi) — Deferred by: makifsanlan, 2027-01-01, yanlışlıkla oluşmaz, yapan kişi klasöre zaten yazabilir; ilk yedekle kapanır
