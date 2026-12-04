# Architecture

## Goals and constraints
- **Local-first**: data lives in the browser (IndexedDB). No backend, accounts, sync, notifications, gamification or social features in v1.
- **Zero run process**: static files after the Foundation build (esbuild + sass). Must run on shared hosting by uploading `dist/`, and in Docker (nginx).
- **Correctness of review data** over convenience: the once-per-day rule and statistics are enforced/derived at the data layer, never trusted to the UI.

## Layers (dependency direction ↓)
```
pages / ui      DOM screens and components           (js/ui/pages, js/ui)
services        business rules, validation, use-cases (js/services)
repositories    the only code that touches IndexedDB  (js/repositories/repositories)
db              schema, migrations, transactions      (js/repositories/db.js)
core            pure functions, no I/O                (js/domain)
```
- UI never calls IndexedDB. Services never touch the DOM. `core` imports nothing from other layers.
- Dependencies are injected: `main.js` builds `repos` → `services` → `ctx` and passes `ctx` to pages. Tests build the same graph over `fake-indexeddb`.
- A future cloud/sync repository can implement the same repository interfaces without changing services or UI.

## Storage (IndexedDB, schema v1)
Stores: `cards`, `collections`, `collection_cards` (composite key), `categories`, `tags` (unique `name_key`), `card_tags`, `review_sessions`, `review_logs`, `settings`.

- `review_logs` has a **unique compound index `card_day = [card_id, local_date]`** — the once-per-day rule cannot be bypassed by any code path (UI, import, race between tabs). A violation surfaces as `DuplicateReviewError`.
- `local_date` (`YYYY-MM-DD`) is **stored on the log** at review time. Changing the device timezone later cannot re-qualify a card.
- Migrations are keyed by version in `db.js` (`SCHEMA_VERSION`). Never edit a released migration; add the next one. Provide a test with data created by the previous version.
- `runTransaction(db, stores, mode, work)` gives all-or-nothing semantics; every compound operation (save card + relations, cascade delete, import, replace) uses it.
- Delete semantics: deleting a card removes its links, tags relations and logs in one transaction (archive is the non-destructive alternative); deleting a collection removes links only.

## Review engine (`services/review.js`)
- **Eligibility**: active cards with no log for `localDate()` today, deduplicated by card id, independent of session/collection.
- **One active session**: starting a new one abandons the previous (its logs stay). A session stores the ordered `card_ids`; **resume** = first unreviewed card still active.
- **Expiry**: a session from an earlier local day is `expired` and cannot be rated.
- **Undo**: deletes the last log (highest `seq`) of the *same* session; reopens a just-completed session. Stats are derived, so nothing else needs fixing.
- Duration per card is capped at 600 s to ignore idle time.

## Statistics (`domain/stats.js`)
Pure functions over logs. **No stored counters.** Card in several collections counts once globally and once per collection. Series: daily(14), weekly(8, Monday start), monthly(12). "Difficult" cards are a statistic only and never alter the daily selection.

## Import / export (`services/package.js`, `services/backup.js`)
Pipeline: size check → JSON parse (never `eval`) → `validatePackage` (whitelist fields, recompute derived keys, check references, limits) → duplicate analysis → summary → mode (Add/Merge/Replace) → **single transaction**. See [DATA_FORMAT.md](DATA_FORMAT.md).

Duplicates (normalised title + language rule) are **never auto-merged**; the user chooses.

## Public Library (`services/library.js`)
A *source* implements `listPacks()` and `getPack(meta)`. The built-in `LocalLibrarySource` reads static JSON from `library/` (source: `public/library/`). Importing copies cards as independent records with `source_type:"library"`, `source_id:"<source>:<pack>/<key>"`, `source_version`. The collection for a pack is reused on re-import. An online source (v2+) only needs to implement the same two methods.

## UI
- `h()` (`ui/dom.js`) builds elements and inserts text as text nodes — **never use `innerHTML` with data**.
- Styles use CSS variables (`tokens.css`, light/dark via `data-theme`), logical properties for RTL/LTR; dynamic styles go through CSSOM (`style.setProperty`) because of the strict CSP.
- Routing: hash router (`#/section/params`) so it works in any sub-folder without server rewrites. Pages re-render on the `data-changed` event.
- i18n: flat dotted keys in `src/i18n/{ar,en,de}.json`, `t(key, params)` with fallback en → key (Foundation module). `npm run check` enforces key parity.
- Accessibility: semantic controls, labelled fields, focus management in dialogs, `aria-live` toasts, keyboard shortcuts disabled while typing, `prefers-reduced-motion`/colour-scheme respected.

## PWA
The Service Worker is Foundation's (`src/js/foundation/sw.js`): the build writes it with the list of every file in `dist/` and a content-hash cache name; old caches are deleted on activate; pages are network-first with an offline fallback. An update is offered as a toast (`ui/pwa.js`). It never touches IndexedDB.

## Security
Strict CSP, no inline script/style, `connect-src 'self'`; text-only DOM; imports are inert data (whitelist, size limits, prototype-pollution-safe copying); CSV export guards formula injection (`= + - @` prefixed with `'`). See [SECURITY.md](../SECURITY.md).

## Decision log
| Decision | Why |
|---|---|
| No bundler/framework | Must be deployable by copying files; small surface; long-term maintainability |
| Hash routing | No server rewrite rules needed anywhere |
| Unique index for once-per-day | Data-layer enforcement is race-proof and import-proof |
| Stats derived from logs | Undo/import/replace can never leave counters wrong |
| Local date stored per log | Timezone/DST changes cannot rewrite history |
| Library as copy-with-origin | Users own and edit cards; packs stay immutable and updatable |
| Generated precache list | Deterministic offline set, guarded by a test |
