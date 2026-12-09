import { req, runTransaction } from "./db.js";
import { labelId } from "../domain/id.js";
import { nowIso } from "../domain/dates.js";
import { normalizeText } from "../domain/text.js";

/** Finds a category/tag by normalized name or creates it. Must run inside a readwrite transaction. */
export async function ensureLabel(store, name) {
    const key = normalizeText(name);
    const existing = await req(store.index("name_key").get(key));
    if (existing) return existing;
    const record = { id: labelId(store.name, key), name: String(name).normalize("NFC").replace(/\s+/gu, " ").trim(), name_key: key, color: null, created_at: nowIso() };
    await req(store.add(record));
    return record;
}

export class LabelRepository {
    constructor(db, store) { this.db = db; this.store = store; }
    list() { return runTransaction(this.db, this.store, "readonly", (s) => req(s[this.store].getAll())); }
    getOrCreate(name) { return runTransaction(this.db, this.store, "readwrite", (s) => ensureLabel(s[this.store], name)); }
}

export class TagRepository extends LabelRepository {
    constructor(db) { super(db, "tags"); }
    allLinks() { return runTransaction(this.db, "card_tags", "readonly", ({ card_tags }) => req(card_tags.getAll())); }
    forCard(cardId) {
        return runTransaction(this.db, ["card_tags", "tags"], "readonly", async (s) => {
            const links = await req(s.card_tags.index("card_id").getAll(cardId));
            return (await Promise.all(links.map((l) => req(s.tags.get(l.tag_id))))).filter(Boolean);
        });
    }
}
