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

- **B-1** — `leave.cjs` yayımlanan `@anewdev/create-anew` paketine giriyor — Source: spec 0001, review round 2 (cli/package.json:11) — Severity: Info
  — Recommendation: `files` içinde `dist` yerine `dist/anew.cjs` — Deferred by: makifsanlan, 2026-12-28, yalnız npm yayımında etkisi var

- **B-2** — CI kırmızı: `check` işi bağımlılıkları kurmuyor; `cli` işindeki ANEW kurulum testleri yapılandırılmamış şablon bekliyor — Source: spec 0001, VERIFY round 2 (.github/workflows/check.yml) — Severity: Low
  — Recommendation: `check` işine Node kurulumu ve `npm --prefix cli ci` eklenmesi; ANEW testlerinin bu depoda nasıl ele alınacağına karar verilmesi — Deferred by: makifsanlan, 2026-12-28, bootstrap'tan geliyor ve spec 0001 kapsamı dışında
