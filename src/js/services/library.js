import { stableId } from "../domain/id.js";
import { normalizeText } from "../domain/text.js";
import { AppError } from "../domain/errors.js";
import { cleanCardInput, buildNewCard } from "./cards.js";
import { labeler, titleIndex, findDup } from "./backup.js";

export class LibraryError extends AppError { constructor(code, m) { super(code, m ?? code); } }
const MAX_PACK_CARDS = 5000;

/**
 * A library source only has to answer two questions: which packs exist, and what
 * is in one pack. The built-in source reads static files next to the app, so it
 * works offline. An online source can be added later by implementing the same two
 * methods (and passing it in `sources`); nothing else in the app changes.
 */
export class LocalLibrarySource {
    constructor({ baseUrl = new URL("../../library/", import.meta.url), fetchFn = (u) => fetch(u) } = {}) {
        this.id = "builtin"; this.baseUrl = baseUrl; this.fetchFn = fetchFn;
    }
    async _json(rel) {
        let res;
        try { res = await this.fetchFn(new URL(rel, this.baseUrl).href); } catch (e) { throw new LibraryError("load_failed", e.message); }
        if (!res.ok) throw new LibraryError("load_failed", String(res.status));
        try { return await res.json(); } catch { throw new LibraryError("invalid_pack"); }
    }
    async listPacks() {
        const idx = await this._json("index.json");
        if (!Array.isArray(idx?.packs)) throw new LibraryError("invalid_pack");
        return idx.packs;
    }
    async getPack(meta) {
        const doc = await this._json(meta.file);
        if (doc?.id !== meta.id || !Number.isInteger(doc.version) || !Array.isArray(doc.cards) || doc.cards.length > MAX_PACK_CARDS) throw new LibraryError("invalid_pack");
        const keys = new Set();
        for (const c of doc.cards) {
            if (typeof c?.key !== "string" || !c.key || c.key.length > 64 || keys.has(c.key) || typeof c.title !== "string" || typeof c.meaning !== "string") throw new LibraryError("invalid_pack");
            keys.add(c.key);
        }
        return doc;
    }
}

export const localized = (obj, locale) => (typeof obj === "string" ? obj : obj?.[locale] ?? obj?.en ?? "");

export function createLibraryService(repos, { sources = [new LocalLibrarySource()], now = () => new Date() } = {}) {
    const refOf = (src, id) => `${src}:${id}`;

    async function listPacks() {
        const [collections, results] = await Promise.all([repos.collections.list(), Promise.allSettled(sources.map((s) => s.listPacks()))]);
        const imported = new Map(collections.filter((c) => c.source_type === "library" && !c.archived_at).map((c) => [c.source_id, c]));
        const packs = [], errors = [];
        results.forEach((r, i) => {
            if (r.status === "rejected") { errors.push({ source: sources[i].id, code: r.reason?.code ?? "load_failed" }); return; }
            for (const meta of r.value) {
                const ref = refOf(sources[i].id, meta.id), col = imported.get(ref) ?? null;
                packs.push({ ...meta, ref, sourceId: sources[i].id, imported: col, updateAvailable: Boolean(col && (col.source_version ?? 0) < meta.version) });
            }
        });
        return { packs, errors };
    }

    async function getPack(pack) {
        const source = sources.find((s) => s.id === pack.sourceId);
        if (!source) throw new LibraryError("unknown_source");
        const doc = await source.getPack(pack);
        return { ...pack, version: doc.version, cards: doc.cards };
    }

    const select = (pack, keys) => (keys ? pack.cards.filter((c) => keys.includes(c.key)) : pack.cards);

    /** What an import would do, without writing anything. */
    async function plan(pack, keys = null) {
        const existing = await repos.cards.list(), idx = titleIndex(existing), have = new Set(existing.map((c) => c.source_id).filter(Boolean));
        const out = { total: 0, fresh: 0, alreadyImported: 0, similar: [] };
        for (const c of select(pack, keys)) {
            out.total++;
            if (have.has(`${pack.ref}/${c.key}`)) { out.alreadyImported++; continue; }
            const dup = findDup(idx, normalizeText(c.title), c.language ?? "");
            if (dup) out.similar.push({ key: c.key, title: c.title, existing: dup.title });
            out.fresh++;
        }
        return out;
    }

    /**
     * Copies cards into the user's data as independent cards (new ids, editable). Only the origin is
     * remembered: source_type "library", source_id "<source>:<pack>/<key>", source_version. Re-importing
     * never duplicates a card that is already there, and never merges with the user's own cards.
     */
    async function importPack(pack, { keys = null, duplicates = "skip", locale = "en" } = {}) {
        const chosen = select(pack, keys);
        const inputs = chosen.map((c) => ({ card: c, input: cleanCardInput({ ...c, category: c.category ?? "", tags: c.tags ?? [] }) })); // invalid pack data throws before any write
        const t = now().toISOString();
        return repos.backup.write(async (db) => {
            const r = { added: 0, skipped: 0, alreadyImported: 0, collectionId: null, createdCollection: false };
            const existing = await db.all("cards"), idx = titleIndex(existing), have = new Set(existing.map((c) => c.source_id).filter(Boolean));
            const cols = await db.all("collections");
            let col = cols.find((c) => c.source_type === "library" && c.source_id === pack.ref && !c.archived_at) ?? null;
            const cats = await labeler(db, "categories"), tags = await labeler(db, "tags");
            for (const { card, input } of inputs) {
                const sid = `${pack.ref}/${card.key}`;
                if (have.has(sid)) { r.alreadyImported++; continue; }
                if (duplicates === "skip" && findDup(idx, normalizeText(input.title), input.language)) { r.skipped++; continue; }
                if (!col) {
                    col = { id: stableId("lc", pack.ref), name: localized(pack.name, locale).slice(0, 80), description: localized(pack.description, locale).slice(0, 1000), color: null, icon: null,
                        source_type: "library", source_id: pack.ref, source_version: pack.version, created_at: t, updated_at: t, archived_at: null };
                    await db.add("collections", col); r.createdCollection = true;
                }
                const rec = { ...buildNewCard(input, t), id: stableId("l", sid), source_type: "library", source_id: sid, source_version: pack.version };
                if (input.category) rec.category_id = (await cats.ensure(input.category)).id;
                await db.add("cards", rec);
                for (const name of input.tags) await db.put("card_tags", { card_id: rec.id, tag_id: (await tags.ensure(name)).id });
                await db.put("collection_cards", { collection_id: col.id, card_id: rec.id, created_at: t });
                r.added++;
            }
            if (col && !r.createdCollection && !keys && (col.source_version ?? 0) < pack.version) await db.put("collections", { ...col, source_version: pack.version, updated_at: t });
            r.collectionId = col?.id ?? null;
            return r;
        });
    }

    return { listPacks, getPack, plan, importPack };
}
