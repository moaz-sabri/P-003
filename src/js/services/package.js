import { SCHEMA_VERSION } from "../repositories/db.js";
import { normalizeText } from "../domain/text.js";
import { COLLECTION_COLORS, COLLECTION_ICONS } from "./collections.js";

export const FORMAT = "knowledge-cards";
export const KINDS = ["backup", "cards", "collections", "card", "collection"];
export const LIMITS = { maxJsonBytes: 25 * 1024 * 1024, maxCsvBytes: 10 * 1024 * 1024, maxCards: 50000, maxCollections: 5000, maxLogs: 500000, maxLinks: 500000 };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const squash = (v) => v.normalize("NFC").replace(/\s+/gu, " ").trim();

/**
 * Validates and CLEANS an untrusted package. Only known fields are copied (so
 * __proto__ or extra keys can never reach storage), derived keys are recomputed
 * instead of trusted, and nothing in the file is ever evaluated.
 * Returns { pkg, errors, warnings }; pkg is null when there are errors.
 */
export function validatePackage(raw, { now = () => new Date().toISOString(), limits = LIMITS } = {}) {
    const errors = [], warnings = [];
    const err = (path, code) => { if (errors.length < 100) errors.push({ path, code }); };
    const warn = (path, code) => { if (warnings.length < 100) warnings.push({ path, code }); };
    if (!isObj(raw) || raw.format !== FORMAT) { err("format", "not_ours"); return { pkg: null, errors, warnings }; }
    if (!Number.isInteger(raw.schema_version) || raw.schema_version < 1) err("schema_version", "invalid");
    else if (raw.schema_version > SCHEMA_VERSION) err("schema_version", "newer");
    if (!KINDS.includes(raw.kind)) err("kind", "invalid");
    if (!isObj(raw.data)) { err("data", "invalid"); return { pkg: null, errors, warnings }; }
    if (errors.length) return { pkg: null, errors, warnings };

    const d = raw.data, stamp = now();
    const list = (name, max) => {
        const v = d[name] ?? [];
        if (!Array.isArray(v)) { err(name, "invalid"); return []; }
        if (v.length > max) { err(name, "too_many"); return []; }
        return v;
    };
    // field readers: each reports its own error and returns a safe value
    const reader = (path, o) => ({
        str(k, max, { req = false, def = "", squashed = false } = {}) {
            const v = o[k];
            if (v == null || v === "") { if (req) err(`${path}.${k}`, "required"); return def; }
            if (typeof v !== "string") { err(`${path}.${k}`, "bad_type"); return def; }
            const x = squashed ? squash(v) : v.normalize("NFC").trim();
            if (req && !x) err(`${path}.${k}`, "required");
            if (x.length > max) { err(`${path}.${k}`, "tooLong"); return def; }
            return x;
        },
        id(k, { nullable = false } = {}) {
            const v = o[k];
            if (v == null && nullable) return null;
            if (typeof v !== "string" || !v || v.length > 64) { err(`${path}.${k}`, "invalid_id"); return null; }
            return v;
        },
        iso(k, { nullable = false } = {}) {
            const v = o[k];
            if (v == null || v === "") return nullable ? null : stamp;
            if (typeof v !== "string" || v.length > 40 || Number.isNaN(Date.parse(v))) { err(`${path}.${k}`, "invalid_date"); return stamp; }
            return v;
        },
        date(k) { const v = o[k]; if (typeof v !== "string" || !ISO_DATE.test(v)) { err(`${path}.${k}`, "invalid_date"); return ""; } return v; },
        oneOf(k, allowed, def) { const v = o[k] ?? def; if (!allowed.includes(v)) { err(`${path}.${k}`, "invalid"); return def; } return v; }
    });
    const each = (name, max, fn) => list(name, max).map((o, i) => (isObj(o) ? fn(reader(`${name}[${i}]`, o), o, `${name}[${i}]`) : (err(`${name}[${i}]`, "bad_type"), null))).filter(Boolean);
    const unique = (name, items, keyOf) => {
        const seen = new Set();
        return items.filter((it) => { const k = keyOf(it); if (seen.has(k)) { err(name, "duplicate_id"); return false; } seen.add(k); return true; });
    };

    const categories = unique("categories", each("categories", limits.maxCards, (r) => {
        const name = r.str("name", 80, { req: true, squashed: true });
        return { id: r.id("id"), name, name_key: normalizeText(name), color: null, created_at: r.iso("created_at") };
    }), (c) => c.id);
    const tags = unique("tags", each("tags", limits.maxCards, (r) => {
        const name = r.str("name", 60, { req: true, squashed: true });
        return { id: r.id("id"), name, name_key: normalizeText(name), color: null, created_at: r.iso("created_at") };
    }), (c) => c.id);
    const categoryIds = new Set(categories.map((c) => c.id)), tagIds = new Set(tags.map((c) => c.id));

    const cards = unique("cards", each("cards", limits.maxCards, (r, o, path) => {
        const title = r.str("title", 200, { req: true, squashed: true });
        let custom = [];
        if (o.custom_fields != null) {
            if (!Array.isArray(o.custom_fields) || o.custom_fields.length > 30) err(`${path}.custom_fields`, "invalid");
            else custom = o.custom_fields.filter(isObj).map((f) => ({ label: String(f.label ?? "").slice(0, 60), value: String(f.value ?? "").slice(0, 2000) })).filter((f) => f.label);
        }
        let categoryId = o.category_id ?? null;
        if (categoryId != null && !categoryIds.has(categoryId)) { warn(`${path}.category_id`, "missing_ref"); categoryId = null; }
        return {
            id: r.id("id"), title, title_key: normalizeText(title), meaning: r.str("meaning", 2000, { req: true }),
            description: r.str("description", 5000), example: r.str("example", 5000), language: r.str("language", 40, { squashed: true }),
            category_id: categoryId, pronunciation: r.str("pronunciation", 200, { squashed: true }), notes: r.str("notes", 5000),
            source_type: r.oneOf("source_type", ["user", "library"], "user"), source_id: r.str("source_id", 128, { def: null }) || null,
            source_version: Number.isInteger(o.source_version) && o.source_version >= 0 ? o.source_version : null,
            custom_fields: custom, is_favorite: o.is_favorite === true,
            created_at: r.iso("created_at"), updated_at: r.iso("updated_at"), archived_at: r.iso("archived_at", { nullable: true })
        };
    }), (c) => c.id);
    const cardIds = new Set(cards.map((c) => c.id));

    const collections = unique("collections", each("collections", limits.maxCollections, (r, o) => ({
        id: r.id("id"), name: r.str("name", 80, { req: true, squashed: true }), description: r.str("description", 1000),
        color: COLLECTION_COLORS.includes(r.str("color", 16)) ? r.str("color", 16) : null, icon: COLLECTION_ICONS.includes(r.str("icon", 8)) ? r.str("icon", 8) : null,
        source_type: r.oneOf("source_type", ["user", "library"], "user"), source_id: r.str("source_id", 128, { def: null }) || null,
        source_version: Number.isInteger(o.source_version) && o.source_version >= 0 ? o.source_version : null,
        created_at: r.iso("created_at"), updated_at: r.iso("updated_at"), archived_at: r.iso("archived_at", { nullable: true })
    })), (c) => c.id);
    const collectionIds = new Set(collections.map((c) => c.id));

    const link = (name, a, b, okA, okB, extra) => {
        const seen = new Set();
        return each(name, limits.maxLinks, (r, o, path) => {
            const x = r.id(a), y = r.id(b);
            if (!x || !y) return null;
            if (!okA.has(x) || !okB.has(y)) { warn(path, "missing_ref"); return null; }
            if (seen.has(`${x}|${y}`)) { warn(path, "duplicate_id"); return null; }
            seen.add(`${x}|${y}`);
            return { [a]: x, [b]: y, ...(extra ? extra(r) : {}) };
        });
    };
    const collection_cards = link("collection_cards", "collection_id", "card_id", collectionIds, cardIds, (r) => ({ created_at: r.iso("created_at") }));
    const card_tags = link("card_tags", "card_id", "tag_id", cardIds, tagIds);

    const review_sessions = unique("review_sessions", each("review_sessions", limits.maxLogs, (r, o, path) => {
        let scopeId = o.scope_id ?? null;
        if (Array.isArray(scopeId)) scopeId = scopeId.filter((x) => typeof x === "string").slice(0, 1000); else if (scopeId != null && typeof scopeId !== "string") { err(`${path}.scope_id`, "bad_type"); scopeId = null; }
        return {
            id: r.id("id"), scope_type: r.oneOf("scope_type", ["all", "collection", "collections"], "all"), scope_id: scopeId, local_date: r.date("local_date"),
            timezone: r.str("timezone", 64, { def: "UTC" }), started_at: r.iso("started_at"), completed_at: r.iso("completed_at", { nullable: true }),
            status: r.oneOf("status", ["active", "completed", "abandoned", "expired"], "abandoned"),
            card_ids: Array.isArray(o.card_ids) ? o.card_ids.filter((x) => typeof x === "string").slice(0, limits.maxCards) : []
        };
    }), (s) => s.id);
    const sessionIds = new Set(review_sessions.map((s) => s.id));

    const dayKeys = new Set();
    const review_logs = unique("review_logs", each("review_logs", limits.maxLogs, (r, o, path) => {
        const l = {
            id: r.id("id"), card_id: r.id("card_id"), session_id: r.id("session_id"), reviewed_at: r.iso("reviewed_at"), local_date: r.date("local_date"),
            timezone: r.str("timezone", 64, { def: "UTC" }), result: r.oneOf("result", ["know", "dont_know"], "dont_know"),
            duration_seconds: Number.isFinite(o.duration_seconds) ? Math.min(600, Math.max(0, Math.round(o.duration_seconds))) : 0,
            seq: Number.isInteger(o.seq) && o.seq >= 0 ? o.seq : 0
        };
        if (l.card_id && !cardIds.has(l.card_id)) { warn(path, "missing_ref"); return null; }
        if (l.session_id && !sessionIds.has(l.session_id)) { err(`${path}.session_id`, "missing_ref"); return null; }
        const k = `${l.card_id}|${l.local_date}`;
        if (dayKeys.has(k)) { err(path, "duplicate_review"); return null; }
        dayKeys.add(k);
        return l;
    }), (l) => l.id);

    const settings = each("settings", 1000, (r, o) => {
        const key = r.str("key", 64, { req: true }), v = o.value;
        const ok = v === null || ["string", "number", "boolean"].includes(typeof v) || Array.isArray(v) || isObj(v);
        if (!ok || JSON.stringify(v ?? null).length > 10000) { err(`settings.${key}`, "invalid"); return null; }
        return { key, value: v ?? null };
    });

    if (errors.length) return { pkg: null, errors, warnings };
    return { pkg: { kind: raw.kind, schema_version: raw.schema_version, exported_at: typeof raw.exported_at === "string" ? raw.exported_at : null, data: { cards, collections, collection_cards, categories, tags, card_tags, review_sessions, review_logs, settings } }, errors, warnings };
}
