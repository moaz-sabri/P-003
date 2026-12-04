# Workflow — Knowledge Cards (P-003)

## Local development
```bash
npm run dev          # dependency-free Node static server, serves app/
```

## Running tests
```bash
npm test             # node:test (tests/*.test.mjs) + i18n parity check
```
A change is not complete until this is green. CI (`.github/workflows/ci.yml`)
re-runs the same command on every push/PR, plus a check that the Service
Worker precache manifest (`app/sw.js`) is not stale relative to `app/`'s
actual file list.

## Rebuilding the Service Worker precache list
Any time files under `app/` are added, removed, or change content hash:
```bash
node tools/build-sw.mjs
```
Commit the regenerated `app/sw.js`. CI will fail if this step was skipped.

## Docker (now `web-003`)
```bash
docker compose up -d --build     # http://localhost:8033  (PORT env var overrides)
docker compose logs -f web-003
docker compose down
```
Image: `nginx-unprivileged`, serving `app/` read-only, hardened
(`read_only` filesystem, `cap_drop: [ALL]`, `no-new-privileges`,
`/healthz` health check). No database or volume state to manage —
all user data lives in the browser's IndexedDB.

## Shared/Apache hosting
Upload the contents of `app/` to the web root; keep `.htaccess` in place
(MIME types, security headers, CSP, no-cache for HTML/JS/`sw.js`, gzip).
See `docs/DEPLOYMENT.md` for the full checklist.

## Release checklist (from `docs/DEPLOYMENT.md` / `docs/ROADMAP.md`)
1. `npm test` green
2. `node tools/build-sw.mjs` run, `app/sw.js` committed if changed
3. Manual smoke test of the deployed build (open app, add a card, run a
   review session, export/import a backup)
4. Update `CHANGELOG.md`

## What this pass changed (2026-12-04)
- Renamed Docker service `web` → `web-003` and `container_name` to
  `web-003` (was `knowledge-cards`), per Foundation's
  `{service}-{project_id}` naming convention. Port `8033` left unchanged —
  already within Foundation's 80xx web range.
- Updated the one stale `docker compose logs -f web` reference in
  `docs/DEPLOYMENT.md` to `web-003`.
- Added this `AI/` folder. No code, security, i18n, or testing changes were
  needed — those areas already meet or exceed Foundation's standards (see
  `AI/PROJECT.md` for the comparison table).

## Verify on your own machine
```bash
cd C:\Users\GySab\Desktop\P-003
docker compose down -v
docker compose up -d --build
docker compose ps                # should show web-003 healthy
curl http://localhost:8033/healthz
npm test
```
