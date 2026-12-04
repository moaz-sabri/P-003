import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos } from "./helpers.mjs";
import { createCardService } from "../src/js/services/cards.js";
import { createCollectionService } from "../src/js/services/collections.js";
import { createReviewService } from "../src/js/services/review.js";
import { DuplicateReviewError, InvalidReviewError, NothingToReviewError, SessionExpiredError } from "../src/js/domain/errors.js";

async function setup(n = 4) {
    const { repos } = await freshRepos();
    const clock = { t: new Date(2026, 2, 1, 10, 0, 0) };
    const opts = { now: () => new Date(clock.t), random: () => 0.5, timezone: () => "Europe/Paris" };
    const cards = createCardService(repos), cols = createCollectionService(repos);
    const review = createReviewService(repos, opts);
    const made = [];
    for (let i = 0; i < n; i++) made.push(await cards.create({ title: `Card ${i}`, meaning: `m${i}` }));
    return { repos, cards, cols, review, made, clock, opts };
}
const rateCurrent = async (review, sid, result = "know") => { const st = await review.state(sid); return review.rate(sid, st.current.id, result, 2); };

test("each eligible card appears once per day, across sessions, scopes and collections", async () => {
    const { review, cols, made } = await setup();
    const a = await cols.create({ name: "A" }), b = await cols.create({ name: "B" });
    await cols.addCards(a.id, [made[0].id, made[1].id]); await cols.addCards(b.id, [made[1].id, made[2].id]);
    assert.equal((await review.eligibleCards({ type: "collections", ids: [a.id, b.id] })).length, 3, "card in two collections counted once");
    const s1 = await review.startSession({ type: "collections", ids: [a.id] });
    await rateCurrent(review, s1.id); await rateCurrent(review, s1.id);
    const s2 = await review.startSession({ type: "all" });
    assert.equal(s2.card_ids.length, 2, "only the two unreviewed cards remain");
    assert.ok(!s2.card_ids.includes(made[0].id) || !s2.card_ids.includes(made[1].id));
    const reviewedIds = (await review.state(s1.id)).session.card_ids.slice(0, 2);
    assert.ok(reviewedIds.every((id) => !s2.card_ids.includes(id)));
});

test("rating twice the same card the same day is rejected by the data layer", async () => {
    const { review, repos } = await setup(2);
    const s = await review.startSession();
    const st = await review.state(s.id);
    await review.rate(s.id, st.current.id, "know");
    const s2 = await repos.reviews.addSession({ ...s, id: "other", card_ids: [st.current.id] });
    await assert.rejects(review.rate(s2.id, st.current.id, "know"), DuplicateReviewError);
});

test("binary rating only; unknown cards and bad results rejected", async () => {
    const { review, made } = await setup(2);
    const s = await review.startSession();
    await assert.rejects(review.rate(s.id, made[0].id, "maybe"), InvalidReviewError);
    await assert.rejects(review.rate(s.id, "ghost", "know"), InvalidReviewError);
});

test("wrong answers are not repeated today; Know/Don't Know do not change the rule", async () => {
    const { review } = await setup(3);
    const s = await review.startSession();
    await rateCurrent(review, s.id, "dont_know");
    const st = await rateCurrent(review, s.id, "know");
    assert.equal(st.remaining, 1); assert.equal(st.done, 2);
    const last = await rateCurrent(review, s.id, "dont_know");
    assert.equal(last.current, null); assert.equal(last.session.status, "completed");
    await assert.rejects(review.startSession(), NothingToReviewError);
});

test("resume after reload: same session, next unreviewed card, never a reviewed one", async () => {
    const { review, repos, opts } = await setup(4);
    const s = await review.startSession();
    const r1 = await rateCurrent(review, s.id); const reviewedId = (await repos.reviews.listLogsBySession(s.id))[0].card_id;
    const reloaded = createReviewService(repos, opts); // fresh service = app restarted
    const active = await reloaded.getActiveSession();
    assert.equal(active.id, s.id);
    const st = await reloaded.state(active.id);
    assert.equal(st.done, 1); assert.equal(st.remaining, 3); assert.notEqual(st.current.id, reviewedId);
    assert.equal(r1.position, 2);
});

test("undo removes the last log, makes the card current again, and statistics source drops it", async () => {
    const { review, repos } = await setup(3);
    const s = await review.startSession();
    await rateCurrent(review, s.id, "know");
    const before = (await review.state(s.id)).current.id;
    const st2 = await rateCurrent(review, s.id, "dont_know");
    const ratedId = (await repos.reviews.listLogsBySession(s.id)).find((l) => l.seq === 1).card_id;
    assert.equal(st2.done, 2);
    const st3 = await review.undo(s.id);
    assert.equal(st3.current.id, ratedId); assert.equal(st3.done, 1);
    assert.equal((await repos.reviews.listLogs()).length, 1, "no orphan/duplicate logs");
    const st4 = await review.rate(s.id, ratedId, "know");
    assert.equal(st4.done, 2); assert.equal((await repos.reviews.listLogs()).length, 2);
    assert.ok(before);
});

test("undo reopens a just-completed session, and cannot undo someone else's log", async () => {
    const { review } = await setup(1);
    const s = await review.startSession();
    const done = await rateCurrent(review, s.id);
    assert.equal(done.session.status, "completed");
    const reopened = await review.undo(s.id);
    assert.equal(reopened.session.status, "active"); assert.ok(reopened.current);
    await review.abandon(s.id);
    await assert.rejects(review.undo(s.id), InvalidReviewError);
});

test("undo with nothing rated fails; undo only touches this session", async () => {
    const { review, made, cols } = await setup(3);
    const c = await cols.create({ name: "C" }); await cols.addCards(c.id, [made[0].id]);
    const s1 = await review.startSession({ type: "collections", ids: [c.id] });
    await rateCurrent(review, s1.id);
    const s2 = await review.startSession({ type: "all" });
    await assert.rejects(review.undo(s2.id), InvalidReviewError);
    assert.equal((await review.summary(s1.id)).total, 1, "session 1 log untouched");
});

test("cards added during the day are eligible; editing a reviewed card does not requalify it", async () => {
    const { review, cards, made } = await setup(2);
    const s = await review.startSession();
    await rateCurrent(review, s.id); await rateCurrent(review, s.id);
    const added = await cards.create({ title: "New", meaning: "n" });
    await cards.update(made[0].id, { title: "Card 0 edited", meaning: "changed" });
    const s2 = await review.startSession();
    assert.deepEqual(s2.card_ids, [added.id]);
});

test("archived cards are never shown, even if archived mid-session", async () => {
    const { review, cards, made } = await setup(3);
    await cards.setArchived(made[0].id, true);
    const s = await review.startSession();
    assert.ok(!s.card_ids.includes(made[0].id));
    await cards.setArchived(made[1].id, true);
    const st = await review.state(s.id);
    assert.equal(st.remaining, 1); assert.equal(st.current.id, made[2].id);
    await assert.rejects(review.rate(s.id, made[1].id, "know"), InvalidReviewError);
});

test("next local day: cards are eligible again and the old session expires", async () => {
    const { review, clock, repos } = await setup(2);
    const s = await review.startSession();
    await rateCurrent(review, s.id);
    clock.t = new Date(2026, 2, 2, 0, 5, 0);
    assert.equal(await review.getActiveSession(), null);
    assert.equal((await repos.reviews.getSession(s.id)).status, "expired");
    assert.equal((await review.eligibleCards()).length, 2);
    await assert.rejects(review.rate(s.id, s.card_ids[1], "know"), InvalidReviewError, "expired session is not active");
});

test("rating after midnight in a still-active session is refused as expired", async () => {
    const { review, clock } = await setup(2);
    const s = await review.startSession();
    clock.t = new Date(2026, 2, 2, 0, 1, 0);
    await assert.rejects(review.rate(s.id, s.card_ids[0], "know"), SessionExpiredError);
});

test("timezone label changes do not make a reviewed card eligible again today", async () => {
    const { review, repos, clock } = await setup(1);
    const s = await review.startSession(); await rateCurrent(review, s.id);
    const travelling = createReviewService(repos, { now: () => new Date(clock.t), timezone: () => "Asia/Tokyo" });
    assert.equal((await travelling.eligibleCards()).length, 0);
    assert.equal((await repos.reviews.listLogs())[0].timezone, "Europe/Paris", "the log keeps the zone it was made in");
});

test("completion summary: counts, success rate, duration; nothing restarts automatically", async () => {
    const { review } = await setup(3);
    const s = await review.startSession();
    await rateCurrent(review, s.id, "know"); await rateCurrent(review, s.id, "know"); await rateCurrent(review, s.id, "dont_know");
    const sum = await review.summary(s.id);
    assert.deepEqual([sum.total, sum.know, sum.dontKnow, sum.durationSeconds], [3, 2, 1, 6]);
    assert.equal(Math.round(sum.successRate), 67);
    assert.equal(await review.getActiveSession(), null);
});

test("starting a new session closes the previous active one (single active session)", async () => {
    const { review, repos } = await setup(3);
    const a = await review.startSession(); const b = await review.startSession();
    assert.equal((await repos.reviews.getSession(a.id)).status, "abandoned");
    assert.equal((await review.getActiveSession()).id, b.id);
});
