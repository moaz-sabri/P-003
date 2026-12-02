# Knowledge Cards

[العربية](README.ar.md) · English

A personal, **local-first** flashcard and knowledge app. Your cards live in your browser (IndexedDB), work fully offline, and never leave your device. No backend, no accounts, no tracking.

**Static files only** — no Node, PHP, build step or running process is needed to host it. Upload the `app/` folder to any web host, or run it with Docker.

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

| Goal | Command |
|---|---|
| Run locally (dependency-free server) | `npm run dev` → http://127.0.0.1:8080 |
| Run with Docker | `docker compose up -d --build` → http://localhost:8033 |
| Shared hosting / Apache | upload the contents of `app/` (an `.htaccess` is included) |
| Tests | `npm install && npm test` |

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
app/        the site root (served as-is)
  js/core   pure logic: dates, text, search, stats, csv, router
  js/storage  IndexedDB + repositories
  js/services  business rules (cards, review, stats, backup, library)
  js/ui, js/pages  DOM components and screens
  js/i18n   ar / en / de
  library/  offline public packs
  sw.js     Service Worker (generated precache list)
tests/      node:test + fake-indexeddb
tools/      dev server, i18n check, Service Worker builder
docker/     nginx config
docs/       documentation
```

## License

[MIT](LICENSE)
