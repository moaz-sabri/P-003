import { req, runTransaction, keysByIndex } from "../db.js";
import { ensureLabel } from "./labels.js";
import { nowIso } from "../../core/dates.js";

export class CardRepository {
    constructor(db) { this.db = db; }

    add(card) { return runTransaction(this.db, "cards", "readwrite", async ({ cards }) => { await req(cards.add(card)); return card; }); }
    update(card) { return this.put(card); }
    get(id) { return runTransaction(this.db, "cards", "readonly", ({ cards }) => req(cards.get(id))).then((v) => v ?? null); }
    getMany(ids) { return runTransaction(this.db, "cards", "readonly", async ({ cards }) => (await Promise.all(ids.map((id) => req(cards.get(id))))).filter(Boolean)); }
    list() { return runTransaction(this.db, "cards", "readonly", ({ cards }) => req(cards.getAll())); }
    async listActive() { return (await this.list()).filter((c) => !c.archived_at); }
    async countActive() { return (await this.listActive()).length; }
    findByTitleKey(titleKey) { return runTransaction(this.db, "cards", "readonly", ({ cards }) => req(cards.index("title_key").getAll(titleKey))); }
    /** Plain put for single-field changes (archive, favorite). */
    put(card) { return runTransaction(this.db, "cards", "readwrite", async ({ cards }) => { await req(cards.put(card)); return card; }); }

    /**
     * Saves a card together with its category, tags and collection links in ONE
     * transaction: either everything is stored or nothing is.
     * categoryName/tagNames/collectionIds === undefined leaves that relation untouched.
     */
    saveWithRelations({ card, isNew, categoryName, tagNames, collectionIds }) {
        const stores = ["cards", "categories", "tags", "card_tags", "collection_cards", "collections"];
        return runTransaction(this.db, stores, "readwrite", async (s) => {
            const record = { ...card };
            if (categoryName !== undefined) record.category_id = categoryName ? (await ensureLabel(s.categories, categoryName)).id : null;
            await req(isNew ? s.cards.add(record) : s.cards.put(record));

            if (tagNames !== undefined) {
                for (const key of await keysByIndex(s.card_tags, "card_id", record.id)) await req(s.card_tags.delete(key));
                for (const name of tagNames) {
                    const tag = await ensureLabel(s.tags, name);
                    if (!(await req(s.card_tags.get([record.id, tag.id])))) await req(s.card_tags.add({ card_id: record.id, tag_id: tag.id }));
                }
            }
            if (collectionIds !== undefined) {
                const wanted = new Set();
                for (const id of collectionIds) if (await req(s.collections.get(id))) wanted.add(id);
                const existing = await req(s.collection_cards.index("card_id").getAll(record.id));
                for (const link of existing) if (!wanted.has(link.collection_id)) await req(s.collection_cards.delete([link.collection_id, record.id]));
                const have = new Set(existing.map((l) => l.collection_id));
                for (const id of wanted) if (!have.has(id)) await req(s.collection_cards.add({ collection_id: id, card_id: record.id, created_at: nowIso() }));
            }
            return record;
        });
    }

    /** Hard delete: removes the card with its links and review logs in one transaction. Archiving is the non-destructive alternative. */
    delete(id) {
        return runTransaction(this.db, ["cards", "collection_cards", "card_tags", "review_logs"], "readwrite", async (s) => {
            for (const [store, index] of [["collection_cards", "card_id"], ["card_tags", "card_id"], ["review_logs", "card_id"]]) {
                for (const key of await keysByIndex(s[store], index, id)) await req(s[store].delete(key));
            }
            await req(s.cards.delete(id));
        });
    }
}
