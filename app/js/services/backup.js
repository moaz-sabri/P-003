import { newId } from "../core/id.js";
import { normalizeText } from "../core/text.js";
import { parseCsv, toCsv, unguardCell } from "../core/csv.js";
import { AppError, NotFoundError } from "../core/errors.js";
import { SCHEMA_VERSION } from "../storage/db.js";
import { FORMAT, LIMITS, validatePackage } from "./package.js";
import { cleanCardInput, buildNewCard } from "./cards.js";
import { COLLECTION_COLORS } from "./collections.js";

export class ImportError extends AppError { constructor(code, m) { super(code, m ?? code); } }

export const CSV_COLUMNS = ["title", "meaning", "description", "example", "language", "category", "tags", "pronunciation", "notes", "collections", "favorite", "custom_fields"];
const ALIASES = { word: "title", term: "title", translation: "meaning", definition: "meaning", favourite: "favorite", is_favorite: "favorite" };
const LIST_SEP = ";";

const sameLang = (a, b) => !a || !b || normalizeText(a) === normalizeText(b);
export function titleIndex(cards) {
    const m = new Map();
    for (const c of cards) (m.get(c.title_key ?? normalizeText(c.title)) ?? m.set(c.title_key ?? normalizeText(c.title), []).get(c.title_key ?? normalizeText(c.title))).push(c);
    return m;
}
export const findDup = (index, key, language) => (index.get(key) ?? []).find((c) => sameLang(c.language, language)) ?? null;

/** Finds or creates categories/tags by normalized name inside a write transaction. */
export async function labeler(db, store) {
    const rows = await db.all(store);
    const byKey = new Map(rows.map((r) => [r.name_key, r])), ids = new Set(rows.map((r) => r.id));
    return {
        async ensure(name, preferredId) {
            const key = normalizeText(name);
            if (byKey.has(key)) return byKey.get(key);
            const rec = { id: preferredId && !ids.has(preferredId) ? preferredId : newId(), name: String(name).normalize("NFC").replace(/\s+/gu, " ").trim(), name_key: key, color: null, created_at: new Date().toISOString() };
            await db.add(store, rec); ids.add(rec.id); byKey.set(key, rec);
            return rec;
        }
    };
}

export function createBackupService(repos, { now = () => new Date() } = {}) {
    const stamp = () => now().toISOString();

    // ---------- export ----------
    function subset(snap, cardIds, collectionIds) {
        const cs = new Set(cardIds), ks = new Set(collectionIds);
        const card_tags = snap.card_tags.filter((l) => cs.has(l.card_id));
        const cards = snap.cards.filter((c) => cs.has(c.id));
        const catIds = new Set(cards.map((c) => c.category_id).filter(Boolean)), tagIds = new Set(card_tags.map((l) => l.tag_id));
        return {
            cards, collections: snap.collections.filter((c) => ks.has(c.id)),
            collection_cards: snap.collection_cards.filter((l) => ks.has(l.collection_id) && cs.has(l.card_id)),
            categories: snap.categories.filter((c) => catIds.has(c.id)), tags: snap.tags.filter((t) => tagIds.has(t.id)), card_tags
        };
    }
    async function exportPackage(kind, { cardId, collectionId } = {}) {
        const snap = await repos.backup.snapshot();
        let data;
        if (kind === "backup") data = snap;
        else if (kind === "cards") data = subset(snap, snap.cards.map((c) => c.id), []);
        else if (kind === "card") { if (!snap.cards.some((c) => c.id === cardId)) throw new NotFoundError("Card not found"); data = subset(snap, [cardId], []); }
        else if (kind === "collection" || kind === "collections") {
            const ks = kind === "collection" ? [collectionId] : snap.collections.map((c) => c.id);
            if (kind === "collection" && !snap.collections.some((c) => c.id === collectionId)) throw new NotFoundError("Collection not found");
            const kset = new Set(ks);
            data = subset(snap, [...new Set(snap.collection_cards.filter((l) => kset.has(l.collection_id)).map((l) => l.card_id))], ks);
        } else throw new ImportError("invalid_kind");
        return { format: FORMAT, kind, schema_version: SCHEMA_VERSION, exported_at: stamp(), data };
    }

    async function exportCsv({ cardId, collectionId } = {}) {
        const snap = await repos.backup.snapshot();
        let cards = snap.cards;
        if (cardId) cards = cards.filter((c) => c.id === cardId);
        if (collectionId) { const ids = new Set(snap.collection_cards.filter((l) => l.collection_id === collectionId).map((l) => l.card_id)); cards = cards.filter((c) => ids.has(c.id)); }
        const cat = new Map(snap.categories.map((c) => [c.id, c.name])), tag = new Map(snap.tags.map((t) => [t.id, t.name])), col = new Map(snap.collections.map((c) => [c.id, c.name]));
        const names = (arr) => arr.map((x) => x.replaceAll(LIST_SEP, ",")).join(LIST_SEP);
        const rows = [CSV_COLUMNS, ...cards.map((c) => [
            c.title, c.meaning, c.description, c.example, c.language, cat.get(c.category_id) ?? "",
            names(snap.card_tags.filter((l) => l.card_id === c.id).map((l) => tag.get(l.tag_id)).filter(Boolean)), c.pronunciation, c.notes,
            names(snap.collection_cards.filter((l) => l.card_id === c.id).map((l) => col.get(l.collection_id)).filter(Boolean)),
            c.is_favorite ? "1" : "0", c.custom_fields?.length ? JSON.stringify(c.custom_fields) : ""
        ])];
        return "﻿" + toCsv(rows); // BOM so Excel reads Arabic/German as UTF-8
    }

    // ---------- analyze (nothing is written) ----------
    const fail = (code, path = "file") => ({ source: null, kind: null, errors: [{ path, code }], warnings: [], summary: null, allowedModes: [] });

    async function analyze({ text, name = "", size = text?.length ?? 0 }) {
        const lower = name.toLowerCase();
        if (lower.endsWith(".csv")) {
            if (size > LIMITS.maxCsvBytes) return fail("too_big");
            return analyzeCsv(text);
        }
        if (lower.endsWith(".json")) {
            if (size > LIMITS.maxJsonBytes) return fail("too_big");
            let raw;
            try { raw = JSON.parse(text); } catch { return fail("bad_json"); }
            return analyzeJson(raw);
        }
        return fail("unsupported_file");
    }

    async function analyzeJson(raw) {
        const { pkg, errors, warnings } = validatePackage(raw, { now: stamp });
        if (!pkg) return { source: "json", kind: null, errors, warnings, summary: null, allowedModes: [] };
        const snap = await repos.backup.snapshot();
        const d = pkg.data, idx = titleIndex(snap.cards);
        const existingCards = new Set(snap.cards.map((c) => c.id)), existingCols = new Set(snap.collections.map((c) => c.id));
        const dupes = d.cards.filter((c) => !existingCards.has(c.id) && findDup(idx, c.title_key, c.language)).map((c) => ({ title: c.title, existing: findDup(idx, c.title_key, c.language).title }));
        const usedDays = new Set(snap.review_logs.map((l) => `${l.card_id}|${l.local_date}`)), logIds = new Set(snap.review_logs.map((l) => l.id));
        const summary = {
            cards: { total: d.cards.length, existing: d.cards.filter((c) => existingCards.has(c.id)).length, duplicates: dupes.length },
            collections: { total: d.collections.length, existing: d.collections.filter((c) => existingCols.has(c.id)).length },
            logs: { total: d.review_logs.length, conflicts: d.review_logs.filter((l) => !logIds.has(l.id) && usedDays.has(`${l.card_id}|${l.local_date}`)).length },
            tags: d.tags.length, categories: d.categories.length, sessions: d.review_sessions.length, settings: d.settings.length
        };
        return { source: "json", kind: pkg.kind, pkg, errors, warnings, summary, duplicates: dupes, allowedModes: pkg.kind === "backup" ? ["add", "merge", "replace"] : ["add", "merge"] };
    }

    async function analyzeCsv(text) {
        let table;
        try { table = parseCsv(text); } catch { return fail("bad_csv"); }
        if (table.length < 2) return fail(table.length ? "empty" : "empty");
        const header = table[0].map((h) => { const k = h.normalize("NFC").trim().toLowerCase(); return ALIASES[k] ?? k; });
        if (!header.includes("title") || !header.includes("meaning")) return fail("missing_columns");
        if (table.length - 1 > LIMITS.maxCards) return fail("too_many");
        const warnings = [], rows = [];
        const snap = await repos.backup.snapshot(), idx = titleIndex(snap.cards);
        let dupes = 0; const dupList = [];
        table.slice(1).forEach((cells, i) => {
            if (cells.every((c) => !c.trim())) return;
            const get = (k) => { const j = header.indexOf(k); return j >= 0 ? unguardCell(cells[j] ?? "") : ""; };
            let custom = [];
            const rawCustom = get("custom_fields").trim();
            if (rawCustom) { try { const v = JSON.parse(rawCustom); if (Array.isArray(v)) custom = v; } catch { warnings.push({ path: `row ${i + 2}`, code: "bad_custom_fields" }); } }
            const list = (k) => get(k).split(LIST_SEP).map((x) => x.trim()).filter(Boolean);
            try {
                const input = cleanCardInput({
                    title: get("title"), meaning: get("meaning"), description: get("description"), example: get("example"), language: get("language"), category: get("category"),
                    tags: list("tags"), pronunciation: get("pronunciation"), notes: get("notes"), custom_fields: custom, is_favorite: ["1", "true", "yes"].includes(get("favorite").trim().toLowerCase())
                });
                const collections = list("collections").map((n) => n.normalize("NFC").replace(/\s+/gu, " ").trim().slice(0, 80));
                const dup = findDup(idx, normalizeText(input.title), input.language);
                if (dup) { dupes++; if (dupList.length < 20) dupList.push({ title: input.title, existing: dup.title }); }
                rows.push({ input, collections, duplicate: Boolean(dup) });
            } catch (e) {
                warnings.push({ path: `row ${i + 2}`, code: e.fields ? `invalid:${Object.keys(e.fields).join(",")}` : "invalid" });
            }
        });
        if (!rows.length) return { ...fail("empty"), source: "csv", warnings };
        return { source: "csv", kind: "csv", rows, errors: [], warnings: warnings.slice(0, 100), duplicates: dupList, allowedModes: ["add"],
            summary: { cards: { total: rows.length, existing: 0, duplicates: dupes }, invalidRows: warnings.filter((w) => w.code.startsWith("invalid")).length, collections: { total: new Set(rows.flatMap((r) => r.collections.map(normalizeText))).size } } };
    }

    // ---------- run (one transaction; failure changes nothing) ----------
    async function run(analysis, { mode = "add", duplicates = "keep", confirmReplace = false } = {}) {
        if (!analysis || analysis.errors?.length) throw new ImportError("invalid_analysis");
        if (!analysis.allowedModes.includes(mode)) throw new ImportError("mode_not_allowed");
        if (mode === "replace" && confirmReplace !== true) throw new ImportError("replace_needs_confirmation");
        return repos.backup.write((db) => (analysis.source === "csv" ? applyCsv(db, analysis.rows, { duplicates }) : applyPackage(db, analysis.pkg, { mode, duplicates })));
    }

    async function applyCsv(db, rows, { duplicates }) {
        const r = { cardsAdded: 0, cardsSkipped: 0, collectionsAdded: 0 };
        const idx = titleIndex(await db.all("cards"));
        const cats = await labeler(db, "categories"), tags = await labeler(db, "tags");
        const colRows = await db.all("collections"), cols = new Map(colRows.map((c) => [normalizeText(c.name), c]));
        const t = stamp();
        for (const row of rows) {
            if (duplicates === "skip" && findDup(idx, normalizeText(row.input.title), row.input.language)) { r.cardsSkipped++; continue; }
            const card = buildNewCard(row.input, t);
            if (row.input.category) card.category_id = (await cats.ensure(row.input.category)).id;
            await db.add("cards", card); r.cardsAdded++;
            for (const name of row.input.tags) await db.put("card_tags", { card_id: card.id, tag_id: (await tags.ensure(name)).id });
            for (const name of row.collections) {
                let col = cols.get(normalizeText(name));
                if (!col) {
                    col = { id: newId(), name, description: "", color: null, icon: null, source_type: "user", source_id: null, created_at: t, updated_at: t, archived_at: null };
                    await db.add("collections", col); cols.set(normalizeText(name), col); r.collectionsAdded++;
                }
                await db.put("collection_cards", { collection_id: col.id, card_id: card.id, created_at: t });
            }
        }
        return r;
    }

    async function applyPackage(db, pkg, { mode, duplicates }) {
        const d = pkg.data;
        const r = { cardsAdded: 0, cardsUpdated: 0, cardsSkipped: 0, collectionsAdded: 0, collectionsUpdated: 0, collectionsSkipped: 0, linksAdded: 0, sessionsAdded: 0, logsAdded: 0, logsSkipped: 0, settingsApplied: 0 };
        if (mode === "replace") for (const n of ["cards", "collections", "collection_cards", "categories", "tags", "card_tags", "review_sessions", "review_logs", "settings"]) await db.clear(n);

        const cats = await labeler(db, "categories"), tagger = await labeler(db, "tags");
        const catMap = new Map(), tagMap = new Map();
        for (const c of d.categories) catMap.set(c.id, (await cats.ensure(c.name, c.id)).id);
        for (const x of d.tags) tagMap.set(x.id, (await tagger.ensure(x.name, x.id)).id);

        const existingCards = new Map((await db.all("cards")).map((c) => [c.id, c]));
        const idx = titleIndex([...existingCards.values()]);
        const presentCards = new Set(existingCards.keys()), addedCards = new Set();
        const withCat = (c) => ({ ...c, category_id: c.category_id ? catMap.get(c.category_id) ?? null : null });
        for (const c of d.cards) {
            const ex = existingCards.get(c.id);
            if (ex) {
                if (mode === "merge" && c.updated_at > ex.updated_at) { await db.put("cards", withCat(c)); r.cardsUpdated++; } else r.cardsSkipped++;
                continue;
            }
            if (mode !== "replace" && duplicates === "skip" && findDup(idx, c.title_key, c.language)) { r.cardsSkipped++; continue; } // never merged automatically
            await db.add("cards", withCat(c)); presentCards.add(c.id); addedCards.add(c.id); r.cardsAdded++;
        }

        const existingCols = new Map((await db.all("collections")).map((c) => [c.id, c]));
        const presentCols = new Set(existingCols.keys()), addedCols = new Set();
        for (const c of d.collections) {
            const ex = existingCols.get(c.id);
            if (ex) {
                if (mode === "merge" && c.updated_at > ex.updated_at) { await db.put("collections", c); r.collectionsUpdated++; } else r.collectionsSkipped++;
                continue;
            }
            await db.add("collections", c); presentCols.add(c.id); addedCols.add(c.id); r.collectionsAdded++;
        }

        const links = new Set((await db.all("collection_cards")).map((l) => `${l.collection_id}|${l.card_id}`));
        for (const l of d.collection_cards) {
            const key = `${l.collection_id}|${l.card_id}`;
            if (links.has(key) || !presentCols.has(l.collection_id) || !presentCards.has(l.card_id)) continue;
            if (mode === "add" && !addedCols.has(l.collection_id) && !addedCards.has(l.card_id)) continue;
            await db.add("collection_cards", l); links.add(key); r.linksAdded++;
        }
        const tagLinks = new Set((await db.all("card_tags")).map((l) => `${l.card_id}|${l.tag_id}`));
        for (const l of d.card_tags) {
            const tagId = tagMap.get(l.tag_id), key = `${l.card_id}|${tagId}`;
            if (!tagId || tagLinks.has(key) || !presentCards.has(l.card_id)) continue;
            if (mode === "add" && !addedCards.has(l.card_id)) continue;
            await db.add("card_tags", { card_id: l.card_id, tag_id: tagId }); tagLinks.add(key);
        }

        const sessionIds = new Set((await db.all("review_sessions")).map((s) => s.id));
        for (const s of d.review_sessions) if (!sessionIds.has(s.id)) { await db.add("review_sessions", s); sessionIds.add(s.id); r.sessionsAdded++; }
        const existingLogs = await db.all("review_logs");
        const logIds = new Set(existingLogs.map((l) => l.id)), days = new Set(existingLogs.map((l) => `${l.card_id}|${l.local_date}`));
        for (const l of d.review_logs) {
            const day = `${l.card_id}|${l.local_date}`;
            if (logIds.has(l.id) || days.has(day) || !presentCards.has(l.card_id) || !sessionIds.has(l.session_id)) { r.logsSkipped++; continue; } // one log per card per day, always
            await db.add("review_logs", l); logIds.add(l.id); days.add(day); r.logsAdded++;
        }

        const haveKeys = new Set((await db.all("settings")).map((s) => s.key));
        for (const s of d.settings) if (mode === "replace" || !haveKeys.has(s.key)) { await db.put("settings", s); r.settingsApplied++; }
        return r;
    }

    return { exportPackage, exportCsv, analyze, run };
}
