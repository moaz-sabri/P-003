# البنية — Knowledge Cards

## الطبقات

`ui → services → repositories`، و`domain` نقي بلا I/O (Foundation Standard).

| الطبقة | الملفات | الدور |
|---|---|---|
| domain | `src/js/domain/{dates,text,search,stats,csv,id,errors}.js` | منطق نقي: تواريخ محلية، بحث، إحصاء، CSV، أخطاء مصنّفة |
| services | `src/js/services/{cards,collections,review,stats,backup,package,library,overview}.js` | قواعد العمل: مراجعة مرة يومياً، استيراد ذرّي، المكتبة |
| repositories | `src/js/repositories/db.js` + مستودع لكل مخزن | IndexedDB `p003` و`runTransaction` (يسجّل الكتابات المتزامنة في `outbox`) |
| services (مزامنة) | `src/js/services/{sync,account}.js`، `ui/account.js` | رفع `outbox` وسحب تغييرات الحساب؛ الدخول عبر TAM |
| الخادم | `app/` | Controller → Service → Repository: `AuthService` (TAM)، `SyncService`، `UserRepository`/`RecordRepository` |
| ui | `src/js/ui/*.js`، `ui/pages/*.js`، `ui/router.js` | الشاشات بمسارات `#/…` وهيكل Foundation (`ui/shell.js`) |

## البيانات

IndexedDB باسم `p003` (المخطط والإصدارات في `repositories/db.js`): البطاقات، المجموعات، الوسوم، سجل المراجعة، الإعدادات. الإحصائيات مشتقة من سجل المراجعة. صيغة الاستيراد/التصدير موثقة في التفاصيل أدناه. حزم المكتبة: `public/library/` و`key` كل بطاقة هو هوية استيرادها.

## الإضافات

لا إضافات: المشروع يستعمل Foundation فقط.

## تفاصيل

### Architecture

#### Goals and constraints
- **Local-first**: data lives in the browser (IndexedDB). An optional account (sign-in through TAM) syncs it between devices; the app never waits for the server. No notifications, gamification or social features.
- **Foundation full-stack**: PHP + MySQL only for sign-in and sync; the build (esbuild + sass) goes to `public/`. Shared hosting: `npm run package`; Docker: `app-003` + `web-003` + `mysql-003`.
- **Correctness of review data** over convenience: the once-per-day rule and statistics are enforced/derived at the data layer, never trusted to the UI.

#### Layers (dependency direction ↓)
```
pages / ui      DOM screens and components           (js/ui/pages, js/ui)
services        business rules, validation, use-cases (js/services)
repositories    the only code that touches IndexedDB  (js/repositories/repositories)
db              schema, migrations, transactions      (js/repositories/db.js)
core            pure functions, no I/O                (js/domain)
```
- UI never calls IndexedDB. Services never touch the DOM. `core` imports nothing from other layers.
- Dependencies are injected: `main.js` builds `repos` → `services` → `ctx` and passes `ctx` to pages. Tests build the same graph over `fake-indexeddb`.
- Sync sits under the repositories: `runTransaction` notes writes of synced stores in `outbox`, and `foundation/sync.js` (the Foundation `tam-sync` module) applies remote changes through `syncStorage()`, so services and UI know nothing about it.

#### Storage (IndexedDB, schema v2)
Stores: `cards`, `collections`, `collection_cards` (composite key), `categories`, `tags` (unique `name_key`), `card_tags`, `review_sessions`, `review_logs`, `settings`; v2 adds `outbox` and `sync` (optional account sync).

- **Stable ids** (`domain/id.js`) so two devices merge instead of duplicating: categories/tags by `name_key`, review logs by card + local date, library cards and collections by source. Migration 2 re-keys existing data and fixes references.

- `review_logs` has a **unique compound index `card_day = [card_id, local_date]`** — the once-per-day rule cannot be bypassed by any code path (UI, import, race between tabs). A violation surfaces as `DuplicateReviewError`.
- `local_date` (`YYYY-MM-DD`) is **stored on the log** at review time. Changing the device timezone later cannot re-qualify a card.
- Migrations are keyed by version in `db.js` (`SCHEMA_VERSION`). Never edit a released migration; add the next one. Provide a test with data created by the previous version.
- `runTransaction(db, stores, mode, work)` gives all-or-nothing semantics; every compound operation (save card + relations, cascade delete, import, replace) uses it.
- Delete semantics: deleting a card removes its links, tags relations and logs in one transaction (archive is the non-destructive alternative); deleting a collection removes links only.

#### Review engine (`services/review.js`)
- **Eligibility**: active cards with no log for `localDate()` today, deduplicated by card id, independent of session/collection.
- **One active session**: starting a new one abandons the previous (its logs stay). A session stores the ordered `card_ids`; **resume** = first unreviewed card still active.
- **Expiry**: a session from an earlier local day is `expired` and cannot be rated.
- **Undo**: deletes the last log (highest `seq`) of the *same* session; reopens a just-completed session. Stats are derived, so nothing else needs fixing.
- Duration per card is capped at 600 s to ignore idle time.

#### Statistics (`domain/stats.js`)
Pure functions over logs. **No stored counters.** Card in several collections counts once globally and once per collection. Series: daily(14), weekly(8, Monday start), monthly(12). "Difficult" cards are a statistic only and never alter the daily selection.

#### Import / export (`services/package.js`, `services/backup.js`)
Pipeline: size check → JSON parse (never `eval`) → `validatePackage` (whitelist fields, recompute derived keys, check references, limits) → duplicate analysis → summary → mode (Add/Merge/Replace) → **single transaction**. See [DATA_FORMAT.md](DATA_FORMAT.md).

Duplicates (normalised title + language rule) are **never auto-merged**; the user chooses.

#### Public Library (`services/library.js`)
A *source* implements `listPacks()` and `getPack(meta)`. The built-in `LocalLibrarySource` reads static JSON from `library/` (source: `public/library/`). Importing copies cards as independent records with `source_type:"library"`, `source_id:"<source>:<pack>/<key>"`, `source_version`. The collection for a pack is reused on re-import. An online source (v2+) only needs to implement the same two methods.

#### UI
- `h()` (`ui/dom.js`) builds elements and inserts text as text nodes — **never use `innerHTML` with data**.
- Styles use CSS variables (`tokens.css`, light/dark via `data-theme`), logical properties for RTL/LTR; dynamic styles go through CSSOM (`style.setProperty`) because of the strict CSP.
- Routing: hash router (`#/section/params`) so it works in any sub-folder without server rewrites. Pages re-render on the `data-changed` event.
- i18n: flat dotted keys in `src/i18n/{ar,en,de}.json`, `t(key, params)` with fallback en → key (Foundation module). `npm run check` enforces key parity.
- Accessibility: semantic controls, labelled fields, focus management in dialogs, `aria-live` toasts, keyboard shortcuts disabled while typing, `prefers-reduced-motion`/colour-scheme respected.

#### PWA
The Service Worker is Foundation's (`src/js/foundation/sw.js`): the build writes it with the list of every file in `dist/` and a content-hash cache name; old caches are deleted on activate; pages are network-first with an offline fallback. An update is offered as a toast (`ui/pwa.js`). It never touches IndexedDB.

#### Security
Strict CSP, no inline script/style, `connect-src 'self'`; text-only DOM; imports are inert data (whitelist, size limits, prototype-pollution-safe copying); CSV export guards formula injection (`= + - @` prefixed with `'`). See [SECURITY.md](../SECURITY.md).

#### Decision log
| Decision | Why |
|---|---|
| No bundler/framework | Must be deployable by copying files; small surface; long-term maintainability |
| Hash routing | No server rewrite rules needed anywhere |
| Unique index for once-per-day | Data-layer enforcement is race-proof and import-proof |
| Stats derived from logs | Undo/import/replace can never leave counters wrong |
| Local date stored per log | Timezone/DST changes cannot rewrite history |
| Library as copy-with-origin | Users own and edit cards; packs stay immutable and updatable |
| Generated precache list | Deterministic offline set, guarded by a test |

### Data format

#### Envelope (JSON)
```json
{
  "format": "knowledge-cards",
  "kind": "backup | cards | collections | card | collection",
  "schema_version": 1,
  "exported_at": "2026-12-02T10:00:00.000Z",
  "data": { }
}
```
- `kind: backup` — everything: cards, collections, links, categories, tags, review sessions & logs, settings.
- `cards` / `collections` / `card` / `collection` — content only (collections carry their card links; **no review logs**).
- Files with a newer `schema_version` than the app supports are rejected; older ones are accepted.

#### Main entities (fields)
**Card**: `id, title, meaning, description, example, language, category(name), tags[], pronunciation, notes, custom_fields[{label,value}], is_favorite, archived_at, created_at, updated_at, source_type ("user"|"library"), source_id, source_version`.
**Collection**: `id, name, description, color, icon, archived_at, created_at, updated_at, source_type, source_id, source_version`.
**Review log**: `id, card_id, session_id, result ("know"|"dont_know"), local_date (YYYY-MM-DD), timezone, reviewed_at, duration_seconds, seq`.
Derived keys (`title_key`, `name_key`…) are recomputed on import and never trusted from the file.

#### Validation & limits
Unknown fields are dropped (whitelist). JSON ≤ 25 MB, CSV ≤ 10 MB, ≤ 50 000 cards, ≤ 5 000 collections, ≤ 500 000 logs/links. Dates must be valid ISO. References (collection→card, log→card) must resolve. Max 30 tags and 30 custom fields per card. Files are parsed as data and never executed.

#### Import modes
| Mode | Behaviour |
|---|---|
| **Add** | Only new items; existing ids are untouched; duplicates by title are reported and the user chooses keep/skip |
| **Merge** | Same id: the most recently updated wins; relations and logs are unioned |
| **Replace** | Full backup only. Clears current data then writes the file. Requires explicit confirmation |

All writes happen in **one transaction**. At most one review log per `(card_id, local_date)` is ever stored — conflicting logs are skipped.

#### CSV
UTF-8 **with BOM**; delimiter auto-detected (`,` `;` Tab). Import is **Add only**. Header columns:

`title, meaning, description, example, language, category, tags, pronunciation, notes, collections, favorite, custom_fields`

- `title` and `meaning` required. `tags` and `collections` are `;`-separated (collections are created if missing).
- `favorite`: `1/true/yes`. `custom_fields`: a JSON array such as `[{"label":"Gender","value":"der"}]` (a malformed value is skipped with a warning).
- On export, cells starting with `=`, `+`, `-` or `@` are prefixed with `'` (spreadsheet formula injection guard); on import that single guard apostrophe is removed.

#### Library pack files
See *Add a library pack* in [DEVELOPMENT.md](DEVELOPMENT.md). Packs are not user data; imported cards keep only `source_type/source_id/source_version`.
