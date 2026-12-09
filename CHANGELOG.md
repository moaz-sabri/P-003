# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) · Versioning: [SemVer](https://semver.org/).


## [Unreleased]
### Added
- حساب اختياري عبر TAM للمزامنة بين الأجهزة (نموذج P-005/P-006): التطبيق يعمل كاملاً بلا حساب كما كان.
  - الخادم: `AuthService`، `SyncService` (آخر تعديل يفوز)، `PlanLimits` (records: 10000 / 100000 / بلا حد).
  - العميل: `runTransaction` يسجّل الكتابات في `outbox` في المعاملة نفسها؛ قسم «الحساب والمزامنة» في الإعدادات (ar/en/de).
- IndexedDB الإصدار 2: `outbox` و`sync`، وهويات ثابتة للتصنيفات والوسوم وسجلات المراجعة (ترحيل البيانات القديمة) وبطاقات المكتبة الجديدة.
### Changed
- الدخول والمزامنة من وحدة Foundation `tam-sync` (Standard 2.4.0): حُذفت `services/{sync,account}.js` المكررة؛ المخازن والمفاتيح المركبة في `app/Config/sync.php`.
- `frontend` → `full-stack` (Foundation 2.3.0): البناء في `public/`، وقشرة الصفحة `templates/pages/index.twig`.
- Foundation Standard 2.2.0: `npm run package` يبني زيب النشر.
- Foundation Standard v2: `app/` → `src/` (source) + `public/` (icons, library, .htaccess) + `dist/` (build).
- Layers renamed to the standard: `core/` → `domain/`, `storage/` → `repositories/`, `pages/` → `ui/pages/`.
- Translations in `src/i18n/{ar,en,de}.json`; i18n, theme (`data-bs-theme`) and the service worker come from Foundation.
- Unified build (esbuild + sass), managed dev server and checks; Docker `node-003` + `web-003` on 8003.
- Removed `tools/`, `Dockerfile`, `jsconfig.json`.
### Fixed
- The library language filter used a missing translation key (`cards.language`).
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
