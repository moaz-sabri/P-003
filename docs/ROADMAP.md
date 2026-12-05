# خارطة الطريق — Knowledge Cards

## التالي

- [ ] مصدر مكتبة عبر الإنترنت (اختياري)
- [ ] تكرار متباعد (spaced repetition) بدل «مرة يومياً»

## تفاصيل

### Roadmap and history

#### Delivered (v1.0.0)
| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: structure, Docker/static hosting, IndexedDB + repositories, i18n, themes, shell | ✅ |
| 2 | Cards & collections, search/filter/sort, duplicate detection | ✅ |
| 3 | Daily Review: once/day, resume, undo, shortcuts | ✅ |
| 4 | Statistics derived from logs | ✅ |
| 5 | JSON/CSV import-export, backups, Add/Merge/Replace | ✅ |
| 6 | Public Library (offline packs) | ✅ |
| 7 | PWA, offline, update flow, docs, tests | ✅ |

#### Known gaps / good first issues
- Automated UI tests (browser/E2E, e.g. Playwright) — the UI is currently verified manually.
- Quick Capture (fast multi-card entry) was descoped.
- Drawer / Dropdown / Tooltip / Pagination components (lists use “show more”).
- Accessibility audit with assistive technology; performance profiling with 50k cards.
- More library packs and more UI languages.

#### Out of scope for v1 (explicit)
Backend, accounts, cloud sync, notifications, points/gamification, social/sharing, online library. These belong to a possible v2; the Repository and library-source abstractions are the intended extension points, and the data format already carries `source_*` fields.

#### Principles for changes
Local-first and privacy by default; no run process needed to host; data safety over features; every behavioural change comes with a test and documentation.
