import { StorageError } from "../domain/errors.js";

export const DB_NAME = "knowledge-cards";
export const SCHEMA_VERSION = 1;
export const STORE_NAMES = ["cards", "collections", "collection_cards", "categories", "tags", "card_tags", "review_sessions", "review_logs", "settings"];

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
    }
};

export function openDatabase(name = DB_NAME, factory = globalThis.indexedDB) {
    return new Promise((resolve, reject) => {
        if (!factory) { reject(new StorageError("IndexedDB is not available")); return; }
        const request = factory.open(name, SCHEMA_VERSION);
        request.onupgradeneeded = (event) => {
            for (let v = event.oldVersion + 1; v <= (event.newVersion ?? SCHEMA_VERSION); v++) migrations[v](request.result, request.transaction);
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
        let tx;
        try { tx = db.transaction(storeNames, mode); } catch (e) { reject(new StorageError("Transaction failed", { cause: e })); return; }
        let result;
        let failure = null;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure ?? new StorageError("Transaction aborted", { cause: tx.error }));
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]));
        Promise.resolve().then(() => work(stores)).then(
            (value) => { result = value; },
            (error) => { failure = error; try { tx.abort(); } catch { /* already finished */ } }
        );
    });
}

export async function keysByIndex(store, indexName, key) {
    return req(store.index(indexName).getAllKeys(key));
}
