import { StorageError } from "../domain/errors.js";
import { labelId, logId } from "../domain/id.js";

export const DB_NAME = "p003";
export const SCHEMA_VERSION = 2;
export const STORE_NAMES = ["cards", "collections", "collection_cards", "categories", "tags", "card_tags", "review_sessions", "review_logs", "settings"];
/** Stores synced with the optional account. settings stay on the device (theme, language, last backup). */
export const SYNCED = STORE_NAMES.filter((n) => n !== "settings");
/** Composite keys of synced stores. Their sync id is the key parts joined with ":". */
export const KEY_PATHS = { collection_cards: ["collection_id", "card_id"], card_tags: ["card_id", "tag_id"] };
export const syncId = (store, record) => (KEY_PATHS[store] ? KEY_PATHS[store].map((k) => record[k]).join(":") : record.id);
export const keyOf = (store, id) => (KEY_PATHS[store] ? id.split(":") : id);

/**
 * Migrations are keyed by the version they upgrade TO and run in order, so an
 * existing database is upgraded in place and user data is never recreated.
 */
const migrations = {
    1(db) {
        const cards = db.createObjectStore("cards", { keyPath: "id" });
        cards.createIndex("archived_at", "archived_at");
        cards.createIndex("category_id", "category_id");
        cards.createIndex("language", "language");
        cards.createIndex("created_at", "created_at");
        cards.createIndex("title_key", "title_key");
        cards.createIndex("source", ["source_type", "source_id"]);

        const collections = db.createObjectStore("collections", { keyPath: "id" });
        collections.createIndex("archived_at", "archived_at");

        // Composite key = the same card cannot be linked twice to one collection.
        const cc = db.createObjectStore("collection_cards", { keyPath: ["collection_id", "card_id"] });
        cc.createIndex("collection_id", "collection_id");
        cc.createIndex("card_id", "card_id");

        db.createObjectStore("categories", { keyPath: "id" }).createIndex("name_key", "name_key", { unique: true });
        db.createObjectStore("tags", { keyPath: "id" }).createIndex("name_key", "name_key", { unique: true });

        const ct = db.createObjectStore("card_tags", { keyPath: ["card_id", "tag_id"] });
        ct.createIndex("card_id", "card_id");
        ct.createIndex("tag_id", "tag_id");

        const sessions = db.createObjectStore("review_sessions", { keyPath: "id" });
        sessions.createIndex("local_date", "local_date");
        sessions.createIndex("status", "status");

        const logs = db.createObjectStore("review_logs", { keyPath: "id" });
        // THE once-per-day rule, at the data layer: one log per card per local date,
        // whatever the session or collection.
        logs.createIndex("card_day", ["card_id", "local_date"], { unique: true });
        logs.createIndex("card_id", "card_id");
        logs.createIndex("session_id", "session_id");
        logs.createIndex("local_date", "local_date");

        db.createObjectStore("settings", { keyPath: "key" });
    },
    // 2: optional account sync. "outbox" = changes waiting to upload, "sync" = owner and cursor.
    // Categories, tags and review logs get stable ids (see domain/id.js) so devices merge them.
    2(db, tx) {
        db.createObjectStore("outbox", { keyPath: "id" });
        db.createObjectStore("sync", { keyPath: "id" });
        rekeyLabels(tx, "categories", (map) => each(tx.objectStore("cards"), (card, cursor) => {
            if (map.has(card.category_id)) cursor.update({ ...card, category_id: map.get(card.category_id) });
        }));
        rekeyLabels(tx, "tags", (map) => each(tx.objectStore("card_tags"), (link, cursor) => {
            if (!map.has(link.tag_id)) return;
            cursor.delete();
            tx.objectStore("card_tags").put({ ...link, tag_id: map.get(link.tag_id) });
        }));
        each(tx.objectStore("review_logs"), (log, cursor) => {
            const id = logId(log.card_id, log.local_date);
            if (log.id === id) return;
            cursor.delete();
            tx.objectStore("review_logs").put({ ...log, id });
        });
    }
};

// Upgrade helpers: callbacks only (an upgrade transaction cannot wait for promises).
function each(store, fn, done) {
    const rows = [];
    store.openCursor().onsuccess = (e) => {
        const cursor = e.target.result;
        if (!cursor) { done?.(rows); return; }
        fn(cursor.value, cursor);
        cursor.continue();
    };
}
function rekeyLabels(tx, name, fixReferences) {
    const store = tx.objectStore(name);
    const map = new Map();
    store.getAll().onsuccess = (e) => {
        for (const row of e.target.result) {
            const id = labelId(name, row.name_key);
            if (row.id === id) continue;
            map.set(row.id, id);
            store.delete(row.id);
        }
        for (const row of e.target.result) if (map.has(row.id)) store.put({ ...row, id: map.get(row.id) });
        if (map.size) fixReferences(map);
    };
}

/** version: only tests open an older schema (to check migrations). */
export function openDatabase(name = DB_NAME, factory = globalThis.indexedDB, version = SCHEMA_VERSION) {
    return new Promise((resolve, reject) => {
        if (!factory) { reject(new StorageError("IndexedDB is not available")); return; }
        const request = factory.open(name, version);
        request.onupgradeneeded = (event) => {
            for (let v = event.oldVersion + 1; v <= (event.newVersion ?? version); v++) migrations[v](request.result, request.transaction);
        };
        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => db.close();
            resolve(db);
        };
        request.onerror = () => reject(new StorageError("Could not open the database", { cause: request.error }));
        request.onblocked = () => reject(new StorageError("Database upgrade is blocked by another tab"));
    });
}

export const req = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

/**
 * Runs `work(stores)` inside ONE transaction. Resolves with work's result only
 * after the transaction commits; any error aborts it, so compound operations
 * are all-or-nothing. `work` may only await IndexedDB requests (via `req`).
 */
export function runTransaction(db, storeNames, mode, work) {
    return new Promise((resolve, reject) => {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        // Writes to synced stores are noted in "outbox" in the same transaction (see tracked()).
        const track = mode === "readwrite" && names.some((n) => SYNCED.includes(n)) && db.objectStoreNames.contains("outbox");
        let tx;
        try { tx = db.transaction(track ? [...names, "outbox"] : names, mode); } catch (e) { reject(new StorageError("Transaction failed", { cause: e })); return; }
        let result;
        let failure = null;
        let changed = false;
        tx.onabort = () => reject(failure ?? new StorageError("Transaction aborted", { cause: tx.error }));
        tx.oncomplete = () => { resolve(result); if (track && changed) onChange(); };
        const stores = Object.fromEntries(names.map((n) => [n, track && SYNCED.includes(n) ? tracked(tx, n, () => { changed = true; }) : tx.objectStore(n)]));
        Promise.resolve().then(() => work(stores)).then(
            (value) => { result = value; },
            (error) => { failure = error; try { tx.abort(); } catch { /* already finished */ } }
        );
    });
}

let onChange = () => {};
/** Called after every committed change of a synced store (the app schedules a sync). */
export const onSyncedChange = (fn) => { onChange = fn; };

/**
 * The object store, with its writes also noted in "outbox": {id: "store/syncId", store, rid, at}.
 * Reads and indexes pass through unchanged.
 */
function tracked(tx, name, touched) {
    const store = tx.objectStore(name);
    const outbox = tx.objectStore("outbox");
    const at = Date.now();
    const note = (rid) => { touched(); outbox.put({ id: `${name}/${rid}`, store: name, rid, at }); };
    const keyId = (key) => (Array.isArray(key) ? key.join(":") : key);
    return new Proxy(store, {
        get(target, prop) {
            if (prop === "put" || prop === "add") return (value, key) => { const r = target[prop](value, key); note(syncId(name, value)); return r; };
            if (prop === "delete") return (key) => { const r = target.delete(key); note(keyId(key)); return r; };
            if (prop === "clear") {
                return () => {
                    target.getAllKeys().onsuccess = (e) => e.target.result.forEach((key) => note(keyId(key)));
                    return target.clear();
                };
            }
            const v = target[prop];
            return typeof v === "function" ? v.bind(target) : v;
        }
    });
}

/**
 * Storage for foundation/sync.js: all(store) and an atomic commit(ops) that is NOT noted in the outbox
 * (remote changes, outbox and sync state). A record a unique index refuses is skipped, not fatal.
 */
export function syncStorage(db) {
    return {
        all: (store) => runRaw(db, store, "readonly", (s) => req(s[store].getAll())),
        commit: (ops) => (ops.length ? runRaw(db, [...new Set(ops.map((o) => o.store))], "readwrite", (s) => {
            for (const { store, put, remove, clear } of ops) {
                const r = clear ? s[store].clear() : put ? s[store].put(put) : s[store].delete(store === "outbox" || store === "sync" ? remove : keyOf(store, remove));
                r.onerror = (e) => { e.preventDefault(); console.warn(`sync: ${store} write skipped`, r.error?.name); };
            }
        }) : Promise.resolve())
    };
}
function runRaw(db, names, mode, work) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(names, mode);
        let result;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(new StorageError("Transaction aborted", { cause: tx.error }));
        const list = Array.isArray(names) ? names : [names];
        Promise.resolve(work(Object.fromEntries(list.map((n) => [n, tx.objectStore(n)])))).then((v) => { result = v; });
    });
}

export async function keysByIndex(store, indexName, key) {
    return req(store.index(indexName).getAllKeys(key));
}
