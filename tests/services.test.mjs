import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos, makeLog } from "./helpers.mjs";
import { createCardService } from "../app/js/services/cards.js";
import { createCollectionService } from "../app/js/services/collections.js";
import { filterCards } from "../app/js/core/search.js";
import { DuplicateCardError, FieldValidationError } from "../app/js/core/errors.js";

async function setup() {
    const { repos } = await freshRepos();
    return { repos, cards: createCardService(repos), cols: createCollectionService(repos) };
}
const base = { title: "CEO", meaning: "المدير التنفيذي" };

test("only title and meaning are required", async () => {
    const { cards } = await setup();
    await assert.rejects(cards.create({ title: " ", meaning: "x" }), (e) => e instanceof FieldValidationError && e.fields.title === "required");
    await assert.rejects(cards.create({ title: "x", meaning: "" }), (e) => e.fields.meaning === "required");
    const c = await cards.create(base);
    assert.equal(c.archived_at, null); assert.equal(c.source_type, "user");
});

test("duplicate detection ignores case/spacing, warns, never auto-merges, user can keep both", async () => {
    const { cards, repos } = await setup();
    await cards.create({ ...base, language: "en" });
    await assert.rejects(cards.create({ title: "  ceo ", meaning: "y", language: "EN" }), DuplicateCardError);
    await cards.create({ title: "ceo", meaning: "different language", language: "de" }); // other language is fine
    await cards.create({ title: " Ceo", meaning: "kept", language: "en" }, { allowDuplicate: true });
    assert.equal((await repos.cards.list()).length, 3);
});

test("tags, category, custom fields and collections saved together; edit keeps id", async () => {
    const { cards, cols, repos } = await setup();
    const col = await cols.create({ name: "Business" });
    const c = await cards.create({ ...base, category: "Management", tags: ["a", "A", " b "], custom_fields: [{ label: "Grammar", value: "noun" }, { label: "", value: "" }], collectionIds: [col.id, "missing-id"] });
    const d = await cards.details(c.id);
    assert.equal(d.category.name, "Management");
    assert.deepEqual(d.tags.map((t) => t.name).sort(), ["a", "b"]);
    assert.deepEqual(d.card.custom_fields, [{ label: "Grammar", value: "noun" }]);
    assert.deepEqual(d.collections.map((x) => x.id), [col.id]);
    await cards.update(c.id, { ...base, meaning: "new", tags: ["b"], collectionIds: [] });
    const d2 = await cards.details(c.id);
    assert.equal(d2.card.id, c.id); assert.equal(d2.card.meaning, "new");
    assert.deepEqual(d2.tags.map((t) => t.name), ["b"]); assert.equal(d2.collections.length, 0);
});

test("editing a card keeps its review logs", async () => {
    const { cards, repos } = await setup();
    const c = await cards.create(base);
    await repos.reviews.addLog(makeLog(c.id, "2026-03-01"));
    await cards.update(c.id, { ...base, meaning: "edited" });
    assert.equal((await repos.reviews.listLogsByCard(c.id)).length, 1);
});

test("archive / restore / favorite / duplicate copy", async () => {
    const { cards, cols, repos } = await setup();
    const col = await cols.create({ name: "X" });
    const c = await cards.create({ ...base, tags: ["t"], collectionIds: [col.id] });
    assert.ok((await cards.setArchived(c.id, true)).archived_at);
    assert.equal((await cards.setArchived(c.id, false)).archived_at, null);
    assert.equal((await cards.toggleFavorite(c.id)).is_favorite, true);
    const copy = await cards.duplicate(c.id, "(copy)");
    assert.notEqual(copy.id, c.id); assert.equal(copy.title, "CEO (copy)");
    const d = await cards.details(copy.id);
    assert.deepEqual(d.collections.map((x) => x.id), [col.id]); assert.equal(d.tags[0].name, "t");
    assert.equal((await repos.cards.list()).length, 2);
});

test("collections: card in many, delete keeps cards, duplicate shares cards, counts", async () => {
    const { cards, cols } = await setup();
    const c = await cards.create(base);
    const a = await cols.create({ name: "A", color: "#3b5bdb" }), b = await cols.create({ name: "B", color: "bad" });
    assert.equal(b.color, null);
    await cols.addCards(a.id, [c.id]); await cols.addCards(b.id, [c.id]);
    const copy = await cols.duplicate(a.id, "(copy)");
    assert.equal((await cols.list()).find((x) => x.id === copy.id).cardCount, 1);
    await cols.remove(a.id);
    assert.ok(await cards.details(c.id));
    assert.equal((await cards.details(c.id)).collections.length, 2);
    await assert.rejects(cols.create({ name: "" }), FieldValidationError);
});

test("search and filters (text, collection, language, category, tag, status, favorites, sort)", async () => {
    const { cards, cols } = await setup();
    const col = await cols.create({ name: "Tech" });
    const a = await cards.create({ title: "API", meaning: "واجهة برمجة التطبيقات", language: "en", category: "Dev", tags: ["web"], collectionIds: [col.id], is_favorite: true });
    const b = await cards.create({ title: "Brauchen", meaning: "يحتاج", language: "de", example: "Ich brauche Hilfe" });
    await cards.setArchived(b.id, true);
    const ctx = () => cards.catalog();
    const titles = (r) => r.map((c) => c.title);
    assert.deepEqual(titles(filterCards(await ctx(), {})), ["API"]);
    assert.deepEqual(titles(filterCards(await ctx(), { status: "all", sort: "alpha" })), ["API", "Brauchen"]);
    assert.deepEqual(titles(filterCards(await ctx(), { status: "archived" })), ["Brauchen"]);
    assert.deepEqual(titles(filterCards(await ctx(), { text: "برمجة" })), ["API"]);
    assert.deepEqual(titles(filterCards(await ctx(), { text: "WEB" })), ["API"]);
    assert.deepEqual(titles(filterCards(await ctx(), { status: "all", text: "ich  BRAUCHE" })), ["Brauchen"]);
    assert.deepEqual(titles(filterCards(await ctx(), { collectionId: col.id })), ["API"]);
    assert.deepEqual(titles(filterCards(await ctx(), { status: "all", language: "DE" })), ["Brauchen"]);
    assert.deepEqual(titles(filterCards(await ctx(), { favoriteOnly: true })), ["API"]);
    assert.equal(filterCards(await ctx(), { categoryId: a.category_id }).length, 1);
    assert.equal(filterCards(await ctx(), { text: "zzz" }).length, 0);
});
