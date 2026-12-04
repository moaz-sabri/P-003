# Rules for AI-assisted work on Knowledge Cards (P-003)

1. **No backend is being introduced.** This project is deliberately local-first
   and static. Do not propose a PHP/Node API, a database server, or user
   accounts unless the user explicitly asks for a new architecture — that
   would be a different project, not a Foundation-compliance fix.

2. **Respect the dependency direction**: `pages/ui → services → repositories →
   db → core`, one-way only. UI code never touches IndexedDB directly.
   Services never touch the DOM. `core` imports nothing from other layers.
   See `docs/ARCHITECTURE.md` for the full rationale.

3. **Never edit a released IndexedDB migration.** Schema changes bump
   `SCHEMA_VERSION` in `js/storage/db.js` and add a new migration step —
   existing migrations are immutable history.

4. **Preserve the `card_day = [card_id, local_date]` unique index.** It is
   what enforces "once per day per card" at the data layer, not in UI logic.
   Any review-flow change must keep this invariant intact.

5. **Writes that touch more than one store go through `runTransaction`**
   (all-or-nothing). Never split a multi-store write across separate
   transactions.

6. **Stats are pure functions derived from logs — never stored counters.**
   Do not add a cached/denormalized stat field; compute it from
   `review_logs` on read.

7. **CSP is strict and already deployed identically in `docker/nginx/default.conf`
   and `app/.htaccess`.** No inline `<script>`/`<style>`, no `eval`. Dynamic
   styling goes through CSSOM (`element.style.setProperty`), never
   `innerHTML` with interpolated data.

8. **i18n keys are flat and dotted** (e.g. `review.undo.label`). Any new
   user-facing string must be added to all three locale files (ar/en/de) —
   `npm run check:i18n` enforces parity and will fail CI if one is missing.

9. **Import/export data is parsed, never evaluated.** JSON/CSV input is
   treated as untrusted data: whitelisted fields, size limits, and a
   formula-injection guard on CSV export (per `SECURITY.md`).

10. **Docker service naming follows Foundation's `{service}-{project_id}`
    convention**: `web-003`, port `8033` (already within Foundation's 80xx
    web range — do not reassign without checking for collisions with other
    Foundation projects).

11. **"Never declare success without running it."** For a code change,
    `npm test` (covers `tests/*.test.mjs` + i18n parity) must be run and
    shown green before calling the change done. For a Service Worker
    change, `node tools/build-sw.mjs` must be re-run so the precache
    manifest matches — CI checks this via `git diff --exit-code app/sw.js`.

12. **No PHP/Composer/Eloquent artifacts belong in this repo.** If a future
    task asks to "add Foundation's standard folders" literally
    (`app/Controllers`, `database/migrations/*.sql`, etc.), stop and clarify
    with the user first — those directories would be dead weight in a
    static, backend-less architecture.
