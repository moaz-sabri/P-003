import { req, runTransaction } from "../db.js";
import { DuplicateReviewError } from "../../core/errors.js";

export class ReviewRepository {
    constructor(db) { this.db = db; }

    addSession(s) { return runTransaction(this.db, "review_sessions", "readwrite", async ({ review_sessions }) => { await req(review_sessions.add(s)); return s; }); }
    updateSession(s) { return runTransaction(this.db, "review_sessions", "readwrite", async ({ review_sessions }) => { await req(review_sessions.put(s)); return s; }); }
    getSession(id) { return runTransaction(this.db, "review_sessions", "readonly", ({ review_sessions }) => req(review_sessions.get(id))).then((v) => v ?? null); }
    listSessionsByStatus(status) { return runTransaction(this.db, "review_sessions", "readonly", ({ review_sessions }) => req(review_sessions.index("status").getAll(status))); }

    /** Rejects with DuplicateReviewError when the card already has a log for log.local_date. */
    addLog(log) {
        return runTransaction(this.db, "review_logs", "readwrite", async ({ review_logs }) => {
            try { await req(review_logs.add(log)); } catch (e) {
                if (e?.name === "ConstraintError") throw new DuplicateReviewError(`Card ${log.card_id} already reviewed on ${log.local_date}`, { cause: e });
                throw e;
            }
            return log;
        });
    }
    deleteLog(id) { return runTransaction(this.db, "review_logs", "readwrite", async ({ review_logs }) => { await req(review_logs.delete(id)); }); }
    getLog(id) { return runTransaction(this.db, "review_logs", "readonly", ({ review_logs }) => req(review_logs.get(id))).then((v) => v ?? null); }
    listLogs() { return runTransaction(this.db, "review_logs", "readonly", ({ review_logs }) => req(review_logs.getAll())); }
    listLogsByDate(localDate) { return runTransaction(this.db, "review_logs", "readonly", ({ review_logs }) => req(review_logs.index("local_date").getAll(localDate))); }
    listLogsBySession(sessionId) { return runTransaction(this.db, "review_logs", "readonly", ({ review_logs }) => req(review_logs.index("session_id").getAll(sessionId))); }
    listLogsByCard(cardId) { return runTransaction(this.db, "review_logs", "readonly", ({ review_logs }) => req(review_logs.index("card_id").getAll(cardId))); }
    async reviewedCardIdsOn(localDate) { return new Set((await this.listLogsByDate(localDate)).map((l) => l.card_id)); }
}
