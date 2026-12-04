# Deployment

The product is **static files**. `app/` is the whole site. No runtime, no build.

## Shared / regular hosting (Apache)
1. Upload the **contents** of `app/` to the web root or any sub-folder (paths are relative, routing uses `#/`).
2. Keep `.htaccess` (MIME types incl. `.webmanifest`, security headers, CSP, no-cache for HTML/JS/`sw.js`, gzip). If `AllowOverride` is disabled, set the same in the vhost.
3. Serve over **HTTPS** (needed for Service Worker/installation; IndexedDB works on http too).
4. Updating: upload the new files, replacing the old ones. Users get an *Update* prompt.

Other servers (nginx, Caddy, S3/static hosts): see `docker/nginx/default.conf` for the required headers. The Service Worker file `sw.js` and HTML must **not** be cached long-term.

## Docker
```bash
docker compose up -d --build     # http://localhost:8033  (PORT env var changes it)
docker compose logs -f web-003
docker compose down
```
The image is `nginx-unprivileged` serving `app/` read-only, with `read_only` filesystem, dropped capabilities and a `/healthz` health-check. No volumes or databases are needed — user data lives in each user's browser.

## Local development
`npm run dev` → dependency-free static server on http://127.0.0.1:8080.

## Release checklist
1. `npm test` is green.
2. `npm run build:sw` (updates the precache list & cache version) and commit `app/sw.js`.
3. Update `CHANGELOG.md` and `package.json` version.
4. Tag `vX.Y.Z`, deploy.

## Security headers (reference CSP)
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`

Do not add inline scripts/styles; if you must load anything external, extend the CSP consciously and document why.

## Backups & data location
There is no server data. Users export backups from *Settings → Data*. Moving to another domain/origin does **not** carry data over (IndexedDB is per-origin): export on the old origin, import on the new.
