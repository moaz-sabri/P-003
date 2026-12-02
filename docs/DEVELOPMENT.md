# Development guide

## Requirements
Node ≥ 20 (only for tests/dev tools — **not** needed to run or host the app).

## Setup
```bash
git clone <repo> && cd knowledge-cards
npm install          # installs fake-indexeddb for tests
npm run dev          # http://127.0.0.1:8080
npm test             # node:test + i18n parity check
```
No bundler: edit files under `app/` and refresh. After adding/removing/changing files in `app/` run **`npm run build:sw`** (CI and `tests/pwa.test.mjs` fail otherwise). During development, unregister the Service Worker (DevTools → Application) or use “Update on reload”.

## Scripts
| Script | Purpose |
|---|---|
| `npm run dev` | Dependency-free static server (`tools/serve.mjs`) |
| `npm test` | `test:client` + `check:i18n` |
| `npm run test:client` | `node --test tests/*.test.mjs` |
| `npm run check:i18n` | All locales must have identical keys |
| `npm run build:sw` | Regenerate precache list + cache version in `app/sw.js` |

## Tests
`tests/*.test.mjs`, run with the Node test runner; IndexedDB comes from `fake-indexeddb/auto`. `tests/helpers.mjs` has `freshRepos()` (new empty DB per test). Cover: storage & transactions, services, review rules (once/day, resume, undo, expiry, timezone), statistics, import/export & rollback, library, PWA (precache consistency, offline behaviour, update flow).

The UI layer is verified manually (no DOM test harness): run the checklist below before releases.

### Manual smoke checklist
- [ ] Create card → appears in list; edit; archive; delete.
- [ ] Duplicate title warns and offers choices.
- [ ] Review: rate a few, reload page (resume), undo, finish; same cards do not reappear.
- [ ] Library: import a pack, re-import (no duplicates), edit an imported card.
- [ ] Export backup → Replace import into a clean profile restores everything.
- [ ] Switch language (RTL/LTR) and theme; keyboard-only navigation works.
- [ ] Offline (DevTools → Network → Offline, reload) works; install prompt over HTTPS; update prompt after deploying a new version.

## Conventions
- ES modules, no globals, no frameworks; small functions; JSDoc where intent is not obvious.
- Layers per [ARCHITECTURE.md](ARCHITECTURE.md): never import a higher layer from a lower one.
- **Never** use `innerHTML`/`insertAdjacentHTML` with data; use `h()`.
- Errors: throw typed errors from `core/errors.js`; UI maps them to messages (`error.*` keys).
- Every user-visible string is an i18n key in **all three** locales.
- Dates: use `core/dates.js` (`localDate()`); never `new Date().toISOString().slice(0,10)` for “today”.
- Compound writes go through `runTransaction`.

## How to…
### Add a UI language
1. Copy `app/js/i18n/locales/en.js` → `xx.js`, translate values.
2. Register it in `LOCALES` (`js/i18n/index.js`; set `dir: "rtl"` if needed).
3. `npm run check:i18n`, `npm run build:sw`.

### Add a card field
Update `cleanCardInput`/`buildNewCard` (`services/cards.js`), the form (`ui/card-form.js`) and view, CSV columns and the package whitelist (`services/package.js`), docs/DATA_FORMAT.md, and add tests. If persisted data shape changes in a way old data cannot satisfy, add a migration (see below).

### Add a database migration
Add `version N+1` in `storage/db.js`, bump `SCHEMA_VERSION`, keep `package.js` accepting older `schema_version`s, and test upgrading a DB created at the previous version.

### Add a library pack
1. Create `app/library/packs/<id>.json`:
   ```json
   { "format": "knowledge-cards-library-pack", "id": "my-pack", "version": 1,
     "cards": [ { "key": "unique-key", "title": "…", "meaning": "…", "language": "en", "category": "…", "tags": ["…"], "example": "…" } ] }
   ```
2. Add an entry to `app/library/index.json` (`id, version, name{ar,en,de}, description{ar,en,de}, language, category, count, file`).
3. Rules: stable unique `key` per card (never reuse/rename — it is the import identity), unique titles inside the pack, `count` equals number of cards, original content you have the right to publish. Bump `version` when changing a released pack (only *new* keys are added to users).
4. Add the id to the list in `tests/library.test.mjs`, then `npm run build:sw` and `npm test`.

### Add an online library source (v2+)
Implement `{ id, listPacks(), getPack(meta) }` like `LocalLibrarySource` and pass it in `sources` to `createLibraryService`. Respect the CSP (`connect-src`) and keep offline behaviour for the built-in packs.

## Releasing
See [DEPLOYMENT.md](DEPLOYMENT.md#release-checklist). Use SemVer; data-format changes that old versions cannot read bump the `schema_version`.
