import { req, runTransaction, keysByIndex } from "../db.js";
import { nowIso } from "../../core/dates.js";

export class CollectionRepository {
    constructor(db) { this.db = db; }

    add(c) { return runTransaction(this.db, "collections", "readwrite", async ({ collections }) => { await req(collections.add(c)); return c; }); }
    update(c) { return runTransaction(this.db, "collections", "readwrite", async ({ collections }) => { await req(collections.put(c)); return c; }); }
    get(id) { return runTransaction(this.db, "collections", "readonly", ({ collections }) => req(collections.get(id))).then((v) => v ?? null); }
    list() { return runTransaction(this.db, "collections", "readonly", ({ collections }) => req(collections.getAll())); }
    async countActive() { return (await this.list()).filter((c) => !c.archived_at).length; }

    /** Deleting a collection removes only the links; cards stay. */
    delete(id) {
        return runTransaction(this.db, ["collections", "collection_cards"], "readwrite", async (s) => {
            for (const key of await keysByIndex(s.collection_cards, "collection_id", id)) await req(s.collection_cards.delete(key));
            await req(s.collections.delete(id));
        });
    }

    /** Idempotent: linking an already-linked card is a no-op. */
    addCards(collectionId, cardIds) {
        return runTransaction(this.db, "collection_cards", "readwrite", async ({ collection_cards: store }) => {
            let added = 0;
            for (const cardId of new Set(cardIds)) {
                if (await req(store.get([collectionId, cardId]))) continue;
                await req(store.add({ collection_id: collectionId, card_id: cardId, created_at: nowIso() }));
                added++;
            }
            return added;
        });
    }
    removeCards(collectionId, cardIds) {
        return runTransaction(this.db, "collection_cards", "readwrite", async ({ collection_cards: store }) => {
            for (const cardId of cardIds) await req(store.delete([collectionId, cardId]));
        });
    }
    allLinks() { return runTransaction(this.db, "collection_cards", "readonly", ({ collection_cards }) => req(collection_cards.getAll())); }
    cardIds(collectionId) { return runTransaction(this.db, "collection_cards", "readonly", async ({ collection_cards: s }) => (await req(s.index("collection_id").getAll(collectionId))).map((r) => r.card_id)); }
    collectionIds(cardId) { return runTransaction(this.db, "collection_cards", "readonly", async ({ collection_cards: s }) => (await req(s.index("card_id").getAll(cardId))).map((r) => r.collection_id)); }
}
