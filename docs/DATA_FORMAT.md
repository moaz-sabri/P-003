# Data format

## Envelope (JSON)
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

## Main entities (fields)
**Card**: `id, title, meaning, description, example, language, category(name), tags[], pronunciation, notes, custom_fields[{label,value}], is_favorite, archived_at, created_at, updated_at, source_type ("user"|"library"), source_id, source_version`.
**Collection**: `id, name, description, color, icon, archived_at, created_at, updated_at, source_type, source_id, source_version`.
**Review log**: `id, card_id, session_id, result ("know"|"dont_know"), local_date (YYYY-MM-DD), timezone, reviewed_at, duration_seconds, seq`.
Derived keys (`title_key`, `name_key`…) are recomputed on import and never trusted from the file.

## Validation & limits
Unknown fields are dropped (whitelist). JSON ≤ 25 MB, CSV ≤ 10 MB, ≤ 50 000 cards, ≤ 5 000 collections, ≤ 500 000 logs/links. Dates must be valid ISO. References (collection→card, log→card) must resolve. Max 30 tags and 30 custom fields per card. Files are parsed as data and never executed.

## Import modes
| Mode | Behaviour |
|---|---|
| **Add** | Only new items; existing ids are untouched; duplicates by title are reported and the user chooses keep/skip |
| **Merge** | Same id: the most recently updated wins; relations and logs are unioned |
| **Replace** | Full backup only. Clears current data then writes the file. Requires explicit confirmation |

All writes happen in **one transaction**. At most one review log per `(card_id, local_date)` is ever stored — conflicting logs are skipped.

## CSV
UTF-8 **with BOM**; delimiter auto-detected (`,` `;` Tab). Import is **Add only**. Header columns:

`title, meaning, description, example, language, category, tags, pronunciation, notes, collections, favorite, custom_fields`

- `title` and `meaning` required. `tags` and `collections` are `;`-separated (collections are created if missing).
- `favorite`: `1/true/yes`. `custom_fields`: a JSON array such as `[{"label":"Gender","value":"der"}]` (a malformed value is skipped with a warning).
- On export, cells starting with `=`, `+`, `-` or `@` are prefixed with `'` (spreadsheet formula injection guard); on import that single guard apostrophe is removed.

## Library pack files
See *Add a library pack* in [DEVELOPMENT.md](DEVELOPMENT.md). Packs are not user data; imported cards keep only `source_type/source_id/source_version`.
