# User guide

English · [العربية](USER_GUIDE.ar.md)

## 1. What it is
Knowledge Cards helps you memorise and review what you learn. **All data stays in your browser on this device** — no account, no internet, no sync. Make **backups** regularly (section 8).

## 2. Getting started
1. Navigation: Dashboard, Daily Review, Collections, All Cards, Library, Statistics, Settings (bottom bar on phones).
2. The floating **＋** button adds a card from anywhere.
3. Want content right away? **Library → pick a pack → Import**.

## 3. Cards
**Fields:** title and meaning are required; description, example, language, category, tags, pronunciation and notes are optional.
- **Edit / archive / restore / duplicate / delete** from *All Cards* or the card details.
- **Archive** hides a card from review but keeps its history. **Delete** is permanent and also removes its review history (confirmation required).
- **Favourite** with the star.
- **Duplicate detection:** a card with the same title (same language, or one has none) triggers a warning; you choose *keep both* or *open the existing one*. Nothing is merged automatically.
- **Search & filters:** text, collection, language, category, tag, status, favourites, added/reviewed dates, know-rate. **Sorts:** newest, oldest, A–Z, most/least reviewed, last reviewed, least known, hardest.
- Card details show its statistics and review history and can export it as JSON/CSV.

## 4. Collections
Group cards by topic (e.g. “German A1”). A card can be in many collections. Each has a name, description, colour, icon and its own statistics.
- **Deleting a collection removes the collection only — never its cards.**
- Collections can be archived, duplicated and exported.

## 5. Daily Review
- **Core rule:** each card is reviewed **at most once per local day**. After you rate it, it will not return until tomorrow, even if you start another session or use another collection.
- Choose what to review (everything due or one collection) and **Start**. Read the card, reveal the answer, then rate **Don't know** or **Know**.
- **Pause & resume:** leave any time and continue from the first unrated card. A session expires at the end of the day.
- **Undo** cancels the last rating of the *same* session; statistics behave as if it never happened.
- Starting a new session closes the previous active one (its ratings stay).

**Keyboard shortcuts** (disabled while typing in fields and dialogs):

| Key | Action |
|---|---|
| Space / Enter | Show answer |
| 1 | Don't know |
| 2 | Know |
| Z | Undo |

## 6. Public Library
14 offline packs (German A1/A2/verbs/expressions; English business/expressions/tech; programming, web, APIs, databases; management, marketing, entrepreneurship).
- Open a pack, choose cards (all by default), press **Import**.
- Cards are copied as **independent** cards into a collection named after the pack; edit freely — the pack itself never changes.
- Re-importing never duplicates cards you already imported. For cards similar to yours choose **skip** or **import anyway**.
- When a newer pack version exists you will see **Update available**; only new cards are added and your edits are kept.

## 7. Statistics
Everything is computed from your review log: total reviews, know/don't know, success rate, review days, consecutive-know streak, daily (14 days) / weekly (8 weeks) / monthly (12 months) activity and hardest cards — globally, per collection and per card. No points or rewards.

## 8. Backup, import and export
**Settings → Data.**
- **Full backup (JSON):** everything (cards, collections, logs, settings). Keep a copy outside the browser.
- **Export** cards, collections or a single card/collection as JSON or CSV (CSV opens in Excel with Arabic support).
- **Import:** pick a file → it is validated and a **summary** is shown (new, duplicates, errors) → choose a mode:
  - **Add:** new items only.
  - **Merge:** newest wins, relations are combined.
  - **Replace (full backup only):** wipes current data and loads the file; needs **explicit confirmation** and offers to download your current data first.
- Imports are **all-or-nothing**: on error nothing changes.
- CSV needs `title, meaning`; tags/collections are `;`-separated. See [Data format](DATA_FORMAT.md).

## 9. Language and theme
Settings → Language (العربية / English / Deutsch; RTL/LTR switches automatically) and Theme (light / dark / system).

## 10. Install and offline
Over HTTPS you can **install** the app from the browser menu. After the first load everything works offline. When a new version is ready an **Update** prompt appears; accept it — your data is safe.

## 11. Privacy and limits
- Nothing is sent anywhere. Clearing the site's browser data **deletes your cards** — keep backups.
- Data belongs to this browser/device; to move devices use backup → import (Replace).
- Private/Incognito windows may erase everything when closed.

## 12. Troubleshooting
| Problem | Fix |
|---|---|
| Storage error on open | The browser blocks IndexedDB (private mode or full disk). Use a normal window and free space. |
| A card is missing from review | Already rated today, archived, or not in the chosen collection. |
| No install button | HTTPS (or localhost) is required. |
| Still seeing an old version | Press *Update* in the prompt, or close all app windows and reopen. |
| Import failed | Read the message (size/format/missing columns). Your data is unchanged on failure. |
