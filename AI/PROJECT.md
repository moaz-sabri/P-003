# Knowledge Cards — Project Profile (Foundation ID: P-003)

## What this is
A personal, local-first flashcard/knowledge PWA. Pure vanilla JavaScript (ES2022+),
no framework, no bundler, no build step. Data lives entirely in the browser's
IndexedDB — no backend, no accounts, no network calls to third parties.

This is **not** a PHP/MySQL application. Foundation's standard docs
(`core/standards/{naming,structure,docker,coding,security,testing}.md`) are written
for that stack. Where they describe PHP-specific artifacts (Controllers, Eloquent
Models, Composer, `database/migrations/*.sql`), those do not apply here — there is
no server-side request lifecycle to structure. Where they describe
*principles* — consistent naming, layered separation of concerns, hardened
Docker, defense-in-depth security headers, "never declare success without
running it" testing discipline — this project already meets or exceeds them.

## Stack
- Runtime: static files served as-is (nginx, Apache, or a dependency-free Node
  dev server) — no PHP-FPM, no app server, no process to manage
- Storage: IndexedDB only (via `idb`-style repository wrappers), schema-versioned
- Packaging: Service Worker-driven PWA with a generated precache manifest
- i18n: Arabic / English / German, flat dotted keys, automated parity check
  (`npm run check:i18n`)
- Theming: light/dark via CSS variables + `data-theme`, no inline styles (CSP-safe)
- Tests: `node:test` + `fake-indexeddb`, run via `npm test`

## Foundation alignment status
| Area | Status |
|---|---|
| Docker service naming (`{service}-{project_id}`) | ✅ aligned — `web` renamed to `web-003` |
| Security headers / CSP | ✅ already exceeds Foundation's security standard (strict CSP in both nginx and `.htaccess`, hardened container: `read_only`, `cap_drop: [ALL]`, `no-new-privileges`) |
| Layered architecture | ✅ already documented and enforced: `pages/ui → services → repositories → db → core`, one-way dependency direction — the static-PWA equivalent of Foundation's Controller → Service → Repository pattern |
| i18n | ✅ already implemented (ar/en/de) with automated parity testing — ahead of Foundation's baseline |
| Testing discipline | ✅ already enforced — release checklist requires a green `npm test` run, CI verifies the Service Worker precache manifest is not stale |
| `AI/` documentation | ✅ added by this pass (this file + `RULES.md` + `WORKFLOW.md`) |
| PHP-specific items (Composer, Eloquent Models, SQL migrations, Slim DI) | ⛔ not applicable — no server-side backend exists in this architecture |

## Where things live
See `docs/ARCHITECTURE.md` for the authoritative layer map and IndexedDB schema,
and `docs/DEPLOYMENT.md` for hosting (shared/Apache, Docker, or local dev).
