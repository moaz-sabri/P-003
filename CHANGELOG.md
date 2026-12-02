# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) · Versioning: [SemVer](https://semver.org/).

## [1.0.0] — 2026-12-02
First complete release (phases 1–7 of the product specification).

### Added
- Cards, collections, categories, tags, favourites, archive, duplicate detection.
- Daily Review: once per local day (unique index `[card_id, local_date]`), resume, undo, shortcuts.
- Statistics derived from review logs (card, collection, global).
- JSON/CSV import & export, full backup, Add/Merge/Replace, atomic transactions.
- Public Library: 14 offline packs / 300 cards, selective import, update detection.
- PWA: Service Worker precache, manifest, icons, update prompt.
- Arabic (RTL), English, German; light/dark themes.
- Docker (nginx) and Apache/shared-hosting deployment without any build step.
- 66 automated tests.

### Not included (by design in v1)
Backend, accounts, sync, notifications, points/gamification, social features, online library.
