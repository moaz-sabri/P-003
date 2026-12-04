import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos } from "./helpers.mjs";
import { createCardService } from "../src/js/services/cards.js";
import { createCollectionService } from "../src/js/services/collections.js";
import { createReviewService } from "../src/js/services/review.js";
import { createStatsService } from "../src/js/services/stats.js";
import { filterCards } from "../src/js/domain/search.js";
import { activitySeries, cardStats, weekStart, addDays } from "../src/js/domain/stats.js";

async function setup(n = 3) {
    const { repos } = await freshRepos();
    const clock = { t: new Date(2026, 2, 4, 10, 0, 0) }; // Wed 4 Mar 2026
    const opts = { now: () => new Date(clock.t), random: () => 0.5 };
    const cards = createCardService(repos), cols = createCollectionService(repos);
    const review = createReviewService(repos, opts), stats = createStatsService(repos, opts);
    const made = [];
    for (let i = 0; i < n; i++) made.push(await cards.create({ title: `C${i}`, meaning: "m" }));
    const day = async (results) => { // one session, ratings in order; cards in stable order
        const s = await review.startSession({ type: "all" }, { shuffle: false });
        for (const r of results) { const st = await review.state(s.id); await review.rate(s.id, st.current.id, r, 3); }
        return s;
    };
    return { repos, cards, cols, review, stats, made, clock, day };
}

test("card stats: totals, rate, review days, first/last, last result, streak", async () => {
    const { stats, made, clock, day } = await setup(1);
    await day(["dont_know"]); clock.t = new Date(2026, 2, 5, 9); await day(["know"]);
    clock.t = new Date(2026, 2, 6, 9); await day(["know"]);
    const s = await stats.forCard(made[0].id);
    assert.deepEqual([s.total, s.know, s.dontKnow, s.reviewDays, s.lastResult, s.streak], [3, 2, 1, 3, "know", 2]);
    assert.equal(Math.round(s.successRate), 67);
    assert.ok(s.firstReviewedAt < s.lastReviewedAt);
    assert.equal(s.lastLocalDate, "2026-03-06");
});

test("unreviewed card has empty stats with null rate", async () => {
    const { stats, made } = await setup(1);
    const s = await stats.forCard(made[0].id);
    assert.equal(s.total, 0); assert.equal(s.successRate, null);
});

test("undo is not counted; stats rebuild from logs", async () => {
    const { stats, review, repos } = await setup(2);
    const s = await review.startSession({ type: "all" }, { shuffle: false });
    const st = await review.state(s.id); await review.rate(s.id, st.current.id, "know", 1);
    assert.equal((await stats.global()).total, 1);
    await review.undo(s.id);
    const g = await stats.global();
    assert.equal(g.total, 0); assert.equal(g.reviewsToday, 0); assert.equal(g.remainingToday, 2);
    assert.equal((await repos.reviews.listLogs()).length, 0);
});

test("a card in two collections is counted once globally, once per collection", async () => {
    const { stats, cols, made, day } = await setup(2);
    const a = await cols.create({ name: "A" }), b = await cols.create({ name: "B" });
    await cols.addCards(a.id, [made[0].id]); await cols.addCards(b.id, [made[0].id, made[1].id]);
    await day(["know", "dont_know"]);
    const g = await stats.global();
    assert.equal(g.total, 2);
    const ca = await stats.forCollection(a.id), cb = await stats.forCollection(b.id);
    assert.equal(ca.total, 1); assert.equal(cb.total, 2);
    assert.deepEqual([cb.know, cb.dontKnow, cb.totalCards, cb.activeCards], [1, 1, 2, 2]);
    assert.equal(cb.daily.at(-1).total, 2);
});

test("global: today / remaining / active days / overall rate", async () => {
    const { stats, clock, day, cards } = await setup(3);
    await day(["know", "know"]);
    let g = await stats.global();
    assert.deepEqual([g.reviewsToday, g.remainingToday, g.total, g.activeDays], [2, 1, 2, 1]);
    clock.t = new Date(2026, 2, 5, 9); await day(["dont_know", "know", "know"]);
    g = await stats.global();
    assert.deepEqual([g.total, g.activeDays, g.reviewsToday, g.remainingToday], [5, 2, 3, 0]);
    assert.equal(Math.round(g.successRate), 80);
    await cards.create({ title: "Late", meaning: "x" });
    assert.equal((await stats.global()).remainingToday, 1, "new card shows as remaining");
});

test("dashboard: progress %, last activity, most active collections; archived excluded", async () => {
    const { stats, cols, cards, made, day } = await setup(4);
    const c = await cols.create({ name: "Hot" }); await cols.addCards(c.id, [made[0].id, made[1].id]);
    await cards.setArchived(made[3].id, true);
    await day(["know", "dont_know"]);
    const d = await stats.dashboard();
    assert.deepEqual([d.totalCards, d.reviewedToday, d.remaining, d.percent, d.know, d.dontKnow], [3, 2, 1, 67, 1, 1]);
    assert.ok(d.last.card); assert.equal(d.topCollections[0].collection.id, c.id);
});

test("activity series: daily/weekly/monthly buckets, empty buckets kept, week starts Monday", () => {
    const logs = [
        { local_date: "2026-03-04", result: "know" }, { local_date: "2026-03-04", result: "dont_know" },
        { local_date: "2026-03-01", result: "know" }, { local_date: "2026-01-20", result: "know" }
    ];
    const d = activitySeries(logs, "daily", 5, "2026-03-04");
    assert.deepEqual(d.map((b) => b.key), ["2026-02-28", "2026-03-01", "2026-03-02", "2026-03-03", "2026-03-04"]);
    assert.deepEqual(d.map((b) => b.total), [0, 1, 0, 0, 2]);
    assert.equal(weekStart("2026-03-01"), "2026-02-23"); // Sunday belongs to the week starting Monday 23 Feb
    const w = activitySeries(logs, "weekly", 2, "2026-03-04");
    assert.deepEqual(w.map((b) => [b.key, b.total]), [["2026-02-23", 1], ["2026-03-02", 2]]);
    const m = activitySeries(logs, "monthly", 3, "2026-03-04");
    assert.deepEqual(m.map((b) => [b.key, b.total]), [["2026-01", 1], ["2026-02", 0], ["2026-03", 3]]);
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(activitySeries([], "monthly", 2, "2026-01-15")[0].key, "2025-12");
});

test("cardStats orders by time, not input order", () => {
    const s = cardStats([
        { reviewed_at: "2026-03-02T10:00:00Z", local_date: "2026-03-02", result: "know" },
        { reviewed_at: "2026-03-01T10:00:00Z", local_date: "2026-03-01", result: "dont_know" }
    ]);
    assert.equal(s.lastResult, "know"); assert.equal(s.streak, 1); assert.equal(s.firstReviewedAt, "2026-03-01T10:00:00Z");
});

test("performance filters & sorts; difficult list; review-based filters never change data", async () => {
    const { cards, stats, clock, day, repos } = await setup(3);
    await day(["know", "dont_know", "know"]);
    clock.t = new Date(2026, 2, 5, 9); await day(["dont_know", "dont_know", "know"]);
    const all = await repos.reviews.listLogs();
    const cat = await cards.catalog();
    const names = (r) => r.map((c) => c.title);
    const hard = await stats.difficult();
    assert.ok(hard.every((x) => x.stats.dontKnow > 0));
    assert.deepEqual(names(filterCards(cat, { sort: "difficult" })), hard.map((x) => x.card.title));
    const withLow = filterCards(cat, { rate: "low" });
    assert.ok(withLow.every((c) => cat.statsByCard.get(c.id).successRate < 50));
    assert.equal(filterCards(cat, { reviewedFrom: "2026-03-05", reviewedTo: "2026-03-05" }).length, 3);
    assert.equal(filterCards(cat, { reviewedFrom: "2026-03-06" }).length, 0);
    const fresh = await cards.create({ title: "Z", meaning: "z" });
    const cat2 = await cards.catalog();
    assert.deepEqual(names(filterCards(cat2, { rate: "unreviewed" })), ["Z"]);
    assert.equal(filterCards(cat2, { sort: "mostReviewed" }).at(-1).id, fresh.id, "unreviewed last");
    assert.equal((await repos.reviews.listLogs()).length, all.length);
});
