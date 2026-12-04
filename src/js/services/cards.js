import { newId } from "../domain/id.js";
import { nowIso } from "../domain/dates.js";
import { normalizeText } from "../domain/text.js";
import { DuplicateCardError, FieldValidationError, NotFoundError } from "../domain/errors.js";
import { buildContext } from "../domain/search.js";
import { groupByCard } from "../domain/stats.js";

const LIMITS = { title: 200, meaning: 2000, description: 5000, example: 5000, notes: 5000, pronunciation: 200, language: 40, category: 80, tag: 60 };
const MAX_TAGS = 30, MAX_CUSTOM = 30, LABEL_MAX = 60, VALUE_MAX = 2000;
const squash = (v) => String(v ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
const text = (v) => String(v ?? "").normalize("NFC").trim();

/** Validates and normalizes user input. Only title and meaning are required. */
export function cleanCardInput(input) {
    const errors = {};
    const out = {
        title: squash(input.title), meaning: text(input.meaning), description: text(input.description), example: text(input.example),
        notes: text(input.notes), pronunciation: squash(input.pronunciation), language: squash(input.language),
        category: squash(input.category), is_favorite: Boolean(input.is_favorite)
    };
    for (const k of ["title", "meaning"]) if (!out[k]) errors[k] = "required";
    for (const [k, max] of Object.entries(LIMITS)) if (out[k] && out[k].length > max) errors[k] = "tooLong";

    const tags = [], seen = new Set();
    for (const raw of input.tags ?? []) {
        const name = squash(raw), key = normalizeText(name);
        if (!name || seen.has(key)) continue;
        seen.add(key); tags.push(name);
    }
    if (tags.length > MAX_TAGS || tags.some((x) => x.length > LIMITS.tag)) errors.tags = "tooLong";
    out.tags = tags;

    const custom = [];
    for (const f of input.custom_fields ?? []) {
        const label = squash(f?.label), value = text(f?.value);
        if (!label && !value) continue;
        custom.push({ label, value });
    }
    if (custom.length > MAX_CUSTOM || custom.some((f) => f.label.length > LABEL_MAX || f.value.length > VALUE_MAX)) errors.custom_fields = "tooLong";
    else if (custom.some((f) => !f.label)) errors.custom_fields = "required";
    out.custom_fields = custom;

    out.collectionIds = input.collectionIds ? [...new Set(input.collectionIds)] : undefined;
    if (Object.keys(errors).length) throw new FieldValidationError(errors);
    return out;
}

const fieldsOf = (v) => ({
        title: v.title, title_key: normalizeText(v.title), meaning: v.meaning, description: v.description, example: v.example, language: v.language,
        pronunciation: v.pronunciation, notes: v.notes, custom_fields: v.custom_fields, is_favorite: v.is_favorite
    });

/** New card record from validated input (shared by the form service and CSV import). */
export function buildNewCard(v, stamp = nowIso()) {
    return { id: newId(), ...fieldsOf(v), category_id: null, source_type: "user", source_id: null, created_at: stamp, updated_at: stamp, archived_at: null };
}

export function createCardService(repos) {
    async function findDuplicates({ title, language, excludeId }) {
        const lang = normalizeText(language);
        return (await repos.cards.findByTitleKey(normalizeText(title))).filter((c) => c.id !== excludeId && (!lang || !c.language || normalizeText(c.language) === lang));
    }

    return {
        findDuplicates,

        /** Never merges or deletes silently: a likely duplicate throws DuplicateCardError unless allowDuplicate is set. */
        async create(input, { allowDuplicate = false } = {}) {
            const v = cleanCardInput(input);
            if (!allowDuplicate) {
                const dups = await findDuplicates(v);
                if (dups.length) throw new DuplicateCardError(dups);
            }
            const now = nowIso();
            const card = { id: newId(), ...fieldsOf(v), category_id: null, source_type: "user", source_id: null, created_at: now, updated_at: now, archived_at: null };
            return repos.cards.saveWithRelations({ card, isNew: true, categoryName: v.category, tagNames: v.tags, collectionIds: v.collectionIds });
        },

        /** Editing never touches review logs, so it cannot make a reviewed card eligible again today. */
        async update(id, input, { allowDuplicate = false } = {}) {
            const existing = await repos.cards.get(id);
            if (!existing) throw new NotFoundError("Card not found");
            const v = cleanCardInput(input);
            if (!allowDuplicate) {
                const dups = await findDuplicates({ ...v, excludeId: id });
                if (dups.length) throw new DuplicateCardError(dups);
            }
            const card = { ...existing, ...fieldsOf(v), updated_at: nowIso() };
            return repos.cards.saveWithRelations({ card, isNew: false, categoryName: v.category, tagNames: v.tags, collectionIds: v.collectionIds });
        },

        async setArchived(id, archived) {
            const card = await repos.cards.get(id);
            if (!card) throw new NotFoundError("Card not found");
            return repos.cards.put({ ...card, archived_at: archived ? nowIso() : null, updated_at: nowIso() });
        },
        async toggleFavorite(id) {
            const card = await repos.cards.get(id);
            if (!card) throw new NotFoundError("Card not found");
            return repos.cards.put({ ...card, is_favorite: !card.is_favorite });
        },
        remove: (id) => repos.cards.delete(id),

        /** Independent copy (own id, own history) with the same category, tags and collections. */
        async duplicate(id, suffix) {
            const d = await this.details(id);
            if (!d) throw new NotFoundError("Card not found");
            const now = nowIso();
            const { id: _id, archived_at, ...rest } = d.card;
            const card = { ...rest, id: newId(), title: `${d.card.title} ${suffix}`.trim(), title_key: normalizeText(`${d.card.title} ${suffix}`), source_type: "user", source_id: null, created_at: now, updated_at: now, archived_at: null };
            return repos.cards.saveWithRelations({ card, isNew: true, categoryName: d.category?.name ?? "", tagNames: d.tags.map((t) => t.name), collectionIds: d.collections.map((c) => c.id) });
        },

        async details(id) {
            const card = await repos.cards.get(id);
            if (!card) return null;
            const [cats, tags, collectionIds] = await Promise.all([repos.categories.list(), repos.tags.forCard(id), repos.collections.collectionIds(id)]);
            const collections = (await Promise.all(collectionIds.map((cid) => repos.collections.get(cid)))).filter(Boolean);
            return { card, category: cats.find((c) => c.id === card.category_id) ?? null, tags, collections };
        },

        async catalog() {
            const [cards, categories, tags, tagLinks, collections, collectionLinks, logs] = await Promise.all([
                repos.cards.list(), repos.categories.list(), repos.tags.list(), repos.tags.allLinks(), repos.collections.list(), repos.collections.allLinks(), repos.reviews.listLogs()
            ]);
            return { ...buildContext({ cards, categories, tags, tagLinks, collectionLinks }), statsByCard: groupByCard(logs), categories, tags, collections };
        }
    };
}
