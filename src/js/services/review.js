import { newId, logId } from "../domain/id.js";
import { localDate, currentTimezone } from "../domain/dates.js";
import { InvalidReviewError, NotFoundError, NothingToReviewError, SessionExpiredError } from "../domain/errors.js";

export const RESULTS = ["know", "dont_know"];
const MAX_CARD_SECONDS = 600; // an idle card must not inflate the session time

/**
 * Review engine. No UI, no direct storage access. Every rule about "once per
 * day" is decided by (card id, stored local date): sessions and collections
 * never matter, and the data layer's unique index is the final guard.
 */
export function createReviewService(repos, { now = () => new Date(), random = Math.random, timezone = currentTimezone } = {}) {
    const today = () => localDate(now());

    function shuffled(items) {
        const a = [...items];
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }

    /** scope: {type:"all"} | {type:"collections", ids:[…]}. Cards are de-duplicated by id. */
    async function eligibleCards(scope = { type: "all" }, date = today()) {
        const [active, reviewed] = await Promise.all([repos.cards.listActive(), repos.reviews.reviewedCardIdsOn(date)]);
        let allowed = null;
        if (scope.type === "collections") {
            allowed = new Set();
            for (const id of scope.ids ?? []) for (const cardId of await repos.collections.cardIds(id)) allowed.add(cardId);
        }
        return active.filter((c) => !reviewed.has(c.id) && (!allowed || allowed.has(c.id)));
    }

    async function closeSession(session, status) {
        return repos.reviews.updateSession({ ...session, status, completed_at: status === "completed" ? now().toISOString() : session.completed_at });
    }

    async function getActiveSession() {
        const sessions = (await repos.reviews.listSessionsByStatus("active")).sort((a, b) => b.started_at.localeCompare(a.started_at));
        let found = null;
        for (const s of sessions) {
            if (s.local_date !== today()) await closeSession(s, "expired");
            else if (found) await closeSession(s, "abandoned");
            else found = s;
        }
        return found;
    }

    async function state(sessionId) {
        let session = await repos.reviews.getSession(sessionId);
        if (!session) throw new NotFoundError("Session not found");
        const [logs, reviewed, cards] = await Promise.all([repos.reviews.listLogsBySession(sessionId), repos.reviews.reviewedCardIdsOn(session.local_date), repos.cards.getMany(session.card_ids)]);
        const byId = new Map(cards.map((c) => [c.id, c]));
        // Remaining = queued cards that still exist, are active and have no log today (by anyone).
        const queue = session.card_ids.filter((id) => byId.has(id) && !byId.get(id).archived_at && !reviewed.has(id));
        if (queue.length === 0 && session.status === "active") session = await closeSession(session, "completed");
        const live = session.local_date === today();
        return {
            session, current: session.status === "active" ? byId.get(queue[0]) ?? null : null,
            remaining: queue.length, done: logs.length, total: logs.length + queue.length, position: logs.length + 1,
            canUndo: logs.length > 0 && live && (session.status === "active" || session.status === "completed")
        };
    }

    return {
        eligibleCards, getActiveSession, state,

        async startSession(scope = { type: "all" }, { shuffle = true } = {}) {
            const cards = await eligibleCards(scope);
            if (cards.length === 0) throw new NothingToReviewError();
            for (const s of await repos.reviews.listSessionsByStatus("active")) await closeSession(s, "abandoned");
            const ids = (shuffle ? shuffled(cards) : cards).map((c) => c.id);
            const collectionIds = scope.type === "collections" ? [...new Set(scope.ids)] : [];
            const session = {
                id: newId(), scope_type: scope.type === "all" ? "all" : collectionIds.length === 1 ? "collection" : "collections",
                scope_id: scope.type === "all" ? null : collectionIds.length === 1 ? collectionIds[0] : collectionIds,
                local_date: today(), timezone: timezone(), started_at: now().toISOString(), completed_at: null, status: "active", card_ids: ids
            };
            return repos.reviews.addSession(session);
        },

        /** Records one binary rating. Throws DuplicateReviewError if the card already has a log for today. */
        async rate(sessionId, cardId, result, durationSeconds = 0) {
            if (!RESULTS.includes(result)) throw new InvalidReviewError("Rating must be know or dont_know");
            const session = await repos.reviews.getSession(sessionId);
            if (!session) throw new NotFoundError("Session not found");
            if (session.status !== "active") throw new InvalidReviewError("Session is not active");
            if (session.local_date !== today()) { await closeSession(session, "expired"); throw new SessionExpiredError(); }
            const card = session.card_ids.includes(cardId) ? await repos.cards.get(cardId) : null;
            if (!card || card.archived_at) throw new InvalidReviewError("Card is not reviewable in this session");
            const seq = (await repos.reviews.listLogsBySession(sessionId)).length;
            await repos.reviews.addLog({
                id: logId(cardId, today()), card_id: cardId, session_id: sessionId, reviewed_at: now().toISOString(), local_date: today(), timezone: timezone(),
                result, duration_seconds: Math.min(MAX_CARD_SECONDS, Math.max(0, Math.round(Number(durationSeconds) || 0))), seq
            });
            return state(sessionId);
        },

        /**
         * Removes the session's last log (never anyone else's), so the card is unreviewed again and
         * statistics, which are computed from logs, simply no longer count it. Re-opens a just-completed session.
         */
        async undo(sessionId) {
            const session = await repos.reviews.getSession(sessionId);
            if (!session) throw new NotFoundError("Session not found");
            if (session.local_date !== today()) throw new SessionExpiredError();
            if (!["active", "completed"].includes(session.status)) throw new InvalidReviewError("Session is closed");
            const logs = await repos.reviews.listLogsBySession(sessionId);
            if (logs.length === 0) throw new InvalidReviewError("Nothing to undo");
            const last = logs.reduce((a, b) => ((b.seq ?? 0) > (a.seq ?? 0) ? b : a));
            await repos.reviews.deleteLog(last.id);
            if (session.status === "completed") await repos.reviews.updateSession({ ...session, status: "active", completed_at: null });
            return state(sessionId);
        },

        async summary(sessionId) {
            const logs = await repos.reviews.listLogsBySession(sessionId);
            const know = logs.filter((l) => l.result === "know").length;
            return {
                total: logs.length, know, dontKnow: logs.length - know,
                successRate: logs.length ? (know / logs.length) * 100 : null,
                durationSeconds: logs.reduce((n, l) => n + (l.duration_seconds || 0), 0)
            };
        },

        async abandon(sessionId) {
            const s = await repos.reviews.getSession(sessionId);
            if (s && s.status === "active") await closeSession(s, "abandoned");
        }
    };
}
