import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos, makeCard, makeCollection, makeLog } from "./helpers.mjs";
import { DuplicateReviewError } from "../src/js/domain/errors.js";
import { localDate } from "../src/js/domain/dates.js";
import { normalizeText } from "../src/js/domain/text.js";

test("card: create, read, update, archive", async () => {
    const { repos } = await freshRepos();
    const c = makeCard();
    await repos.cards.add(c);
    assert.equal((await repos.cards.get(c.id)).title, "CEO");
    await repos.cards.update({ ...c, meaning: "x", archived_at: "2026-01-01T00:00:00Z" });
    assert.equal((await repos.cards.get(c.id)).meaning, "x");
    assert.equal(await repos.cards.countActive(), 0);
});

test("card can belong to several collections; collection delete keeps cards", async () => {
    const { repos } = await freshRepos();
    const card = makeCard(); const a = makeCollection(); const b = makeCollection({ name: "B" });
    await repos.cards.add(card); await repos.collections.add(a); await repos.collections.add(b);
    await repos.collections.addCards(a.id, [card.id]);
    await repos.collections.addCards(b.id, [card.id]);
    assert.equal(await repos.collections.addCards(a.id, [card.id]), 0, "no duplicate link");
    assert.equal((await repos.collections.collectionIds(card.id)).length, 2);
    await repos.collections.delete(a.id);
    assert.ok(await repos.cards.get(card.id));
    assert.deepEqual(await repos.collections.collectionIds(card.id), [b.id]);
});

test("deleting a card removes its links and logs only", async () => {
    const { repos } = await freshRepos();
    const card = makeCard(); const other = makeCard({ title: "API", title_key: "api" }); const col = makeCollection();
    await repos.cards.add(card); await repos.cards.add(other); await repos.collections.add(col);
    await repos.collections.addCards(col.id, [card.id, other.id]);
    await repos.reviews.addLog(makeLog(card.id, "2026-03-01"));
    await repos.reviews.addLog(makeLog(other.id, "2026-03-01"));
    await repos.cards.delete(card.id);
    assert.deepEqual(await repos.collections.cardIds(col.id), [other.id]);
    assert.equal((await repos.reviews.listLogs()).length, 1);
});

test("once per day is enforced by the data layer across sessions", async () => {
    const { repos } = await freshRepos();
    const card = makeCard(); await repos.cards.add(card);
    await repos.reviews.addLog(makeLog(card.id, "2026-03-01"));
    await assert.rejects(repos.reviews.addLog(makeLog(card.id, "2026-03-01")), DuplicateReviewError);
    await repos.reviews.addLog(makeLog(card.id, "2026-03-02"));
    assert.equal((await repos.reviews.listLogsByCard(card.id)).length, 2);
});

test("deleting the log (undo) allows re-review that day", async () => {
    const { repos } = await freshRepos();
    const card = makeCard(); await repos.cards.add(card);
    const log = makeLog(card.id, "2026-03-01");
    await repos.reviews.addLog(log);
    await repos.reviews.deleteLog(log.id);
    await repos.reviews.addLog(makeLog(card.id, "2026-03-01", { result: "dont_know" }));
    assert.equal((await repos.reviews.listLogsByDate("2026-03-01")).length, 1);
});

test("failed compound operation leaves no partial data", async () => {
    const { repos } = await freshRepos();
    const card = makeCard(); await repos.cards.add(card);
    await assert.rejects(repos.cards.add(card)); // same id
    assert.equal((await repos.cards.list()).length, 1);
});

test("settings round-trip and default", async () => {
    const { repos } = await freshRepos();
    assert.equal(await repos.settings.get("theme", "system"), "system");
    await repos.settings.set("theme", "dark");
    assert.equal(await repos.settings.get("theme"), "dark");
});

test("local date is YYYY-MM-DD in local time; text normalization folds case/space/Arabic+German", () => {
    assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
    assert.equal(normalizeText("  Straße   Ärger "), "straße ärger");
    assert.equal(normalizeText("المدير  التنفيذي"), "المدير التنفيذي");
});
