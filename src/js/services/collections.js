import { newId } from "../domain/id.js";
import { nowIso } from "../domain/dates.js";
import { FieldValidationError, NotFoundError } from "../domain/errors.js";

export const COLLECTION_COLORS = ["#3b5bdb", "#2f9e44", "#e8590c", "#c2255c", "#7048e8", "#0c8599"];
export const COLLECTION_ICONS = ["📘", "💼", "💻", "🌍", "🧪", "📝", "⭐", "🗣️"];

export function cleanCollectionInput(input) {
    const name = String(input.name ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
    const description = String(input.description ?? "").normalize("NFC").trim();
    const errors = {};
    if (!name) errors.name = "required"; else if (name.length > 80) errors.name = "tooLong";
    if (description.length > 1000) errors.description = "tooLong";
    if (Object.keys(errors).length) throw new FieldValidationError(errors);
    return {
        name, description,
        color: COLLECTION_COLORS.includes(input.color) ? input.color : null,
        icon: COLLECTION_ICONS.includes(input.icon) ? input.icon : null
    };
}

export function createCollectionService(repos) {
    const need = async (id) => { const c = await repos.collections.get(id); if (!c) throw new NotFoundError("Collection not found"); return c; };
    return {
        async create(input) {
            const now = nowIso();
            return repos.collections.add({ id: newId(), ...cleanCollectionInput(input), source_type: "user", source_id: null, created_at: now, updated_at: now, archived_at: null });
        },
        async update(id, input) { return repos.collections.update({ ...(await need(id)), ...cleanCollectionInput(input), updated_at: nowIso() }); },
        async setArchived(id, archived) { return repos.collections.update({ ...(await need(id)), archived_at: archived ? nowIso() : null, updated_at: nowIso() }); },
        /** Removes the collection and its links only; the cards survive. */
        remove: (id) => repos.collections.delete(id),
        /** Same cards linked to a new collection (cards are shared, not cloned). */
        async duplicate(id, suffix) {
            const src = await need(id);
            const copy = await this.create({ ...src, name: `${src.name} ${suffix}`.trim().slice(0, 80) });
            await repos.collections.addCards(copy.id, await repos.collections.cardIds(id));
            return copy;
        },
        get: need,
        addCards: (id, cardIds) => repos.collections.addCards(id, cardIds),
        removeCards: (id, cardIds) => repos.collections.removeCards(id, cardIds),
        cardIds: (id) => repos.collections.cardIds(id),
        /** Collections with their linked card counts. */
        async list() {
            const [collections, links] = await Promise.all([repos.collections.list(), repos.collections.allLinks()]);
            const counts = new Map();
            for (const l of links) counts.set(l.collection_id, (counts.get(l.collection_id) ?? 0) + 1);
            return collections.map((c) => ({ ...c, cardCount: counts.get(c.id) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name));
        }
    };
}
