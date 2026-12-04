import { localDate } from "../domain/dates.js";
import { summarize, groupByCard, cardStats, activity, addDays } from "../domain/stats.js";

export function createStatsService(repos, { now = () => new Date() } = {}) {
    const today = () => localDate(now());

    async function load() {
        const [cards, collections, logs, links] = await Promise.all([repos.cards.list(), repos.collections.list(), repos.reviews.listLogs(), repos.collections.allLinks()]);
        return { cards, collections, logs, links };
    }
    const cardIdsOf = (links, collectionId) => new Set(links.filter((l) => l.collection_id === collectionId).map((l) => l.card_id));

    return {
        async forCard(cardId) { return cardStats(await repos.reviews.listLogsByCard(cardId)); },

        /** A card linked to two collections is counted once globally and once in each collection (never twice in the same figure). */
        async forCollection(collectionId) {
            const { cards, logs, links } = await load();
            const ids = cardIdsOf(links, collectionId);
            const mine = logs.filter((l) => ids.has(l.card_id));
            const inCol = cards.filter((c) => ids.has(c.id));
            return { totalCards: inCol.length, activeCards: inCol.filter((c) => !c.archived_at).length, ...summarize(mine), ...activity(mine, today()) };
        },

        async global() {
            const { cards, collections, logs } = await load();
            const t = today(), active = cards.filter((c) => !c.archived_at);
            const todayLogs = logs.filter((l) => l.local_date === t), reviewed = new Set(todayLogs.map((l) => l.card_id));
            return {
                totalCards: active.length, totalCollections: collections.filter((c) => !c.archived_at).length,
                reviewsToday: todayLogs.length, remainingToday: active.filter((c) => !reviewed.has(c.id)).length,
                ...summarize(logs), ...activity(logs, t)
            };
        },

        async byCollection() {
            const { cards, collections, logs, links } = await load();
            return collections.filter((c) => !c.archived_at).map((c) => {
                const ids = cardIdsOf(links, c.id), s = summarize(logs.filter((l) => ids.has(l.card_id)));
                return { collection: c, cards: cards.filter((x) => ids.has(x.id) && !x.archived_at).length, total: s.total, know: s.know, dontKnow: s.dontKnow, successRate: s.successRate };
            }).sort((a, b) => a.collection.name.localeCompare(b.collection.name));
        },

        /** Active cards with the most "Don't know" answers. A statistic only: it never changes what is shown in daily review. */
        async difficult(limit = 10) {
            const [cards, logs] = await Promise.all([repos.cards.listActive(), repos.reviews.listLogs()]);
            const stats = groupByCard(logs);
            return cards.map((card) => ({ card, stats: stats.get(card.id) })).filter((x) => x.stats?.dontKnow > 0)
                .sort((a, b) => b.stats.dontKnow - a.stats.dontKnow || a.stats.successRate - b.stats.successRate).slice(0, limit);
        },

        async dashboard() {
            const { cards, collections, logs, links } = await load();
            const t = today(), active = cards.filter((c) => !c.archived_at);
            const todayLogs = logs.filter((l) => l.local_date === t), reviewed = new Set(todayLogs.map((l) => l.card_id));
            const remaining = active.filter((c) => !reviewed.has(c.id)).length;
            const sum = summarize(todayLogs);
            const lastLog = logs.length ? logs.reduce((a, b) => (b.reviewed_at > a.reviewed_at ? b : a)) : null;
            const lastCard = lastLog ? cards.find((c) => c.id === lastLog.card_id) ?? null : null;
            const since = addDays(t, -29);
            const recent = logs.filter((l) => l.local_date >= since);
            const top = collections.filter((c) => !c.archived_at).map((c) => {
                const ids = cardIdsOf(links, c.id);
                return { collection: c, reviews: recent.filter((l) => ids.has(l.card_id)).length };
            }).filter((x) => x.reviews > 0).sort((a, b) => b.reviews - a.reviews).slice(0, 3);
            return {
                totalCards: active.length, totalCollections: collections.filter((c) => !c.archived_at).length,
                reviewedToday: todayLogs.length, remaining, know: sum.know, dontKnow: sum.dontKnow,
                percent: todayLogs.length + remaining ? Math.round((todayLogs.length / (todayLogs.length + remaining)) * 100) : 0,
                last: lastLog ? { log: lastLog, card: lastCard } : null, topCollections: top
            };
        }
    };
}
