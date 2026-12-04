# Knowledge Cards

[العربية](README.ar.md) · English

A personal, **local-first** flashcard and knowledge app. Your cards live in your browser (IndexedDB), work fully offline, and never leave your device. No backend, no accounts, no tracking.

**Static files once built** — no Node, PHP or running process is needed to host it. `npm run build` writes `dist/`; upload it to any web host, or run it with Docker.

## Features

- **Cards**: title, meaning, description, example, language, category, tags, pronunciation, notes, favourites, archive, duplicate detection.
- **Collections**: group cards freely (a card may belong to many), with per-collection statistics.
- **Daily Review**: every card appears **once per local day** (enforced in the data layer), binary *Know / Don't know*, resume an interrupted session, undo the last rating, keyboard shortcuts.
- **Statistics**: derived purely from review logs — daily/weekly/monthly activity, success rate, streaks, difficult cards.
- **Public Library**: 14 offline packs / 300 ready cards (German, English, Technology, Business) imported as independent, editable cards.
- **Import / Export**: JSON and CSV, full backup, with Add / Merge / Replace modes and explicit confirmation. Atomic: any error means no change.
- **PWA**: installable, offline, safe updates that never touch your data.
- **i18n & a11y**: Arabic (RTL), English, German; keyboard friendly, light/dark themes.

## Quick start

| Goal | Command | Address |
|---|---|---|
| Develop | `npm install && npm run dev` | http://127.0.0.1:8003 |
| Docker | `docker compose up -d` | http://127.0.0.1:8003 |
| Deploy | `npm ci && npm run build` → upload `dist/` (an `.htaccess` is included) | any static host |
| Check & test | `npm run check && npm test` | |

Service Worker / install requires **HTTPS** (or `localhost`).

## Documentation

| Document | Audience |
|---|---|
| [User guide](docs/USER_GUIDE.md) · [دليل الاستخدام](docs/USER_GUIDE.ar.md) | End users |
| [Deployment](docs/DEPLOYMENT.md) | Whoever hosts it |
| [Architecture](docs/ARCHITECTURE.md) | Developers: layers, rules, design decisions |
| [Development guide](docs/DEVELOPMENT.md) | Developers: setup, tests, how to extend |
| [Data format](docs/DATA_FORMAT.md) | Import/export, backups, integrations |
| [Roadmap & history](docs/ROADMAP.md) | Everyone |
| [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) | Contributors |

## Project layout

```
src/
  index.html, manifest.webmanifest
  i18n/            ar.json · en.json · de.json (flat dotted keys)
  sass/            tokens (light + dark), base, layout, components
  js/
    domain/        pure logic: dates, text, search, stats, csv, ids, errors
    repositories/  IndexedDB + one repository per store
    services/      business rules (cards, review, stats, backup, library)
    ui/            DOM components, router; ui/pages = screens
    foundation/    managed by Foundation: i18n, theme, pwa, sw
public/            copied as-is: icons/, library/ (offline packs), .htaccess
tests/             node:test + fake-indexeddb
scripts/           managed build, dev server and checks
docker/            nginx config (managed)
```

## License

[MIT](LICENSE)
