import { normalizeText } from "./text.js";
import { localDate } from "./dates.js";
import { EMPTY_STATS } from "./stats.js";

/** Builds lookup maps once per catalog load; filtering is then pure and never touches review data. */
export function buildContext({ cards, categories, tags, tagLinks, collectionLinks }) {
    const categoriesById = new Map(categories.map((c) => [c.id, c]));
    const tagsById = new Map(tags.map((t) => [t.id, t]));
    const tagIdsByCard = new Map();
    for (const l of tagLinks) (tagIdsByCard.get(l.card_id) ?? tagIdsByCard.set(l.card_id, new Set()).get(l.card_id)).add(l.tag_id);
    const cardIdsByCollection = new Map();
    const collectionIdsByCard = new Map();
    for (const l of collectionLinks) {
        (cardIdsByCollection.get(l.collection_id) ?? cardIdsByCollection.set(l.collection_id, new Set()).get(l.collection_id)).add(l.card_id);
        (collectionIdsByCard.get(l.card_id) ?? collectionIdsByCard.set(l.card_id, new Set()).get(l.card_id)).add(l.collection_id);
    }
    return { cards, categoriesById, tagsById, tagIdsByCard, cardIdsByCollection, collectionIdsByCard };
}

const alpha = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
const statsOf = (ctx, c) => ctx.statsByCard?.get(c.id) ?? EMPTY_STATS;
// Review-based sorts: unreviewed cards always go last. Ties fall back to A–Z.
const SORTS = {
    newest: () => (a, b) => b.created_at.localeCompare(a.created_at),
    oldest: () => (a, b) => a.created_at.localeCompare(b.created_at),
    alpha: () => alpha,
    mostReviewed: (ctx) => (a, b) => statsOf(ctx, b).total - statsOf(ctx, a).total || alpha(a, b),
    leastReviewed: (ctx) => (a, b) => statsOf(ctx, a).total - statsOf(ctx, b).total || alpha(a, b),
    lastReviewed: (ctx) => (a, b) => (statsOf(ctx, b).lastReviewedAt ?? "").localeCompare(statsOf(ctx, a).lastReviewedAt ?? "") || alpha(a, b),
    leastKnown: (ctx) => (a, b) => (statsOf(ctx, a).successRate ?? 101) - (statsOf(ctx, b).successRate ?? 101) || alpha(a, b),
    difficult: (ctx) => (a, b) => statsOf(ctx, b).dontKnow - statsOf(ctx, a).dontKnow || alpha(a, b)
};
const RATE = { unreviewed: (r) => r == null, low: (r) => r != null && r < 50, mid: (r) => r != null && r >= 50 && r < 80, high: (r) => r != null && r >= 80 };

export function filterCards(ctx, f = {}) {
    const q = normalizeText(f.text);
    const status = f.status ?? "active";
    const out = ctx.cards.filter((card) => {
        if (status === "active" && card.archived_at) return false;
        if (status === "archived" && !card.archived_at) return false;
        if (f.favoriteOnly && !card.is_favorite) return false;
        if (f.collectionId && !ctx.cardIdsByCollection.get(f.collectionId)?.has(card.id)) return false;
        if (f.language && normalizeText(card.language) !== normalizeText(f.language)) return false;
        if (f.categoryId && card.category_id !== f.categoryId) return false;
        if (f.tagId && !ctx.tagIdsByCard.get(card.id)?.has(f.tagId)) return false;
        const st = statsOf(ctx, card);
        if (f.rate && RATE[f.rate] && !RATE[f.rate](st.successRate)) return false;
        if (f.sort === "difficult" && st.dontKnow === 0) return false; // statistical filter only
        if (f.reviewedFrom && !(st.lastLocalDate && st.lastLocalDate >= f.reviewedFrom)) return false;
        if (f.reviewedTo && !(st.lastLocalDate && st.lastLocalDate <= f.reviewedTo)) return false;
        const added = localDate(new Date(card.created_at));
        if (f.addedFrom && added < f.addedFrom) return false;
        if (f.addedTo && added > f.addedTo) return false;
        if (q) {
            const tagNames = [...(ctx.tagIdsByCard.get(card.id) ?? [])].map((id) => ctx.tagsById.get(id)?.name ?? "");
            const haystack = normalizeText([card.title, card.meaning, card.description, card.example, card.language, ctx.categoriesById.get(card.category_id)?.name, ...tagNames].join(" \n "));
            if (!haystack.includes(q)) return false;
        }
        return true;
    });
    return out.sort((SORTS[f.sort] ?? SORTS.newest)(ctx));
}
