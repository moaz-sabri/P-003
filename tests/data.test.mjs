import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos } from "./helpers.mjs";
import { createCardService } from "../src/js/services/cards.js";
import { createCollectionService } from "../src/js/services/collections.js";
import { createReviewService } from "../src/js/services/review.js";
import { createBackupService, ImportError } from "../src/js/services/backup.js";
import { parseCsv, toCsv } from "../src/js/domain/csv.js";

async function world(name = "A") {
    const { repos } = await freshRepos();
    const cards = createCardService(repos), cols = createCollectionService(repos), review = createReviewService(repos), backup = createBackupService(repos);
    return { repos, cards, cols, review, backup, name };
}
async function seed(w) {
    const col = await w.cols.create({ name: "Deutsch", color: "#3b5bdb", icon: "🗣️" });
    const a = await w.cards.create({ title: "Brauchen", meaning: "يحتاج", language: "de", category: "Verben", tags: ["A1", "häufig"], collectionIds: [col.id], example: "Ich brauche Hilfe, bitte.", custom_fields: [{ label: "Grammar", value: "regelmäßig" }] });
    const b = await w.cards.create({ title: 'CEO "Chief"', meaning: "المدير التنفيذي,\nمثال", language: "en", collectionIds: [col.id] });
    const s = await w.review.startSession({ type: "all" }, { shuffle: false });
    for (let i = 0; i < 2; i++) { const st = await w.review.state(s.id); await w.review.rate(s.id, st.current.id, i ? "dont_know" : "know", 3); }
    await w.repos.settings.set("theme", "dark");
    return { col, a, b };
}
const json = async (w, kind, o) => JSON.stringify(await w.backup.exportPackage(kind, o));
const analyze = (w, text, name = "x.json") => w.backup.analyze({ text, name });
const counts = async (w) => { const s = await w.repos.backup.snapshot(); return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length])); };

test("csv: commas, quotes, newlines, CRLF, BOM, Arabic and German round-trip; ; delimiter detected", () => {
    const rows = [["a", "b,c", 'say "hi"', "line1\nline2"], ["straße", "مرحبا", "", " padded "]];
    assert.deepEqual(parseCsv("﻿" + toCsv(rows)), rows);
    assert.deepEqual(parseCsv("x;y\r\n1;\"2;3\"\r\n"), [["x", "y"], ["1", "2;3"]]);
    assert.throws(() => parseCsv('a,"open'));
    assert.deepEqual(parseCsv(toCsv([["=1+1", "ok"]]))[0][0], "'=1+1", "formula guard on export");
});

test("full backup round-trips everything into an empty database, incl. review logs and settings", async () => {
    const w1 = await world(), w2 = await world();
    await seed(w1);
    const a = await analyze(w2, await json(w1, "backup"));
    assert.equal(a.errors.length, 0); assert.equal(a.kind, "backup");
    const r = await w2.backup.run(a, { mode: "add" });
    assert.equal(r.cardsAdded, 2); assert.equal(r.logsAdded, 2);
    assert.deepEqual(await counts(w2), await counts(w1));
    const d = await w2.cards.details((await w2.repos.cards.list()).find((c) => c.title === "Brauchen").id);
    assert.deepEqual(d.tags.map((t) => t.name).sort(), ["A1", "häufig"]); assert.equal(d.category.name, "Verben");
    assert.equal(d.card.custom_fields[0].value, "regelmäßig"); assert.equal(d.collections.length, 1);
    assert.equal(await w2.repos.settings.get("theme"), "dark");
    assert.equal((await w2.repos.reviews.listLogs()).length, 2);
});

test("single card / collection / all exports re-import without logs and keep relations", async () => {
    const w1 = await world(), w2 = await world(), w3 = await world();
    const { col, a } = await seed(w1);
    const one = await w1.backup.exportPackage("card", { cardId: a.id });
    assert.equal(one.data.cards.length, 1); assert.equal(one.data.review_logs, undefined);
    const colPkg = JSON.stringify(await w1.backup.exportPackage("collection", { collectionId: col.id }));
    await w2.backup.run(await analyze(w2, colPkg), { mode: "add" });
    assert.deepEqual([(await counts(w2)).cards, (await counts(w2)).collections, (await counts(w2)).collection_cards, (await counts(w2)).review_logs], [2, 1, 2, 0]);
    await w3.backup.run(await analyze(w3, await json(w1, "cards")), { mode: "add" });
    assert.equal((await counts(w3)).cards, 2);
    await assert.rejects(w1.backup.exportPackage("card", { cardId: "nope" }));
});

test("duplicates are detected, never auto-merged; user chooses keep both or skip", async () => {
    const w1 = await world(), w2 = await world();
    await seed(w1);
    await w2.cards.create({ title: " brauchen ", meaning: "mine", language: "de" });
    const a = await analyze(w2, await json(w1, "cards"));
    assert.equal(a.summary.cards.duplicates, 1); assert.equal(a.duplicates[0].existing, "brauchen");
    const keep = await w2.backup.run(a, { mode: "add", duplicates: "keep" });
    assert.equal(keep.cardsAdded, 2); assert.equal((await counts(w2)).cards, 3);
    const w3 = await world(); await w3.cards.create({ title: "Brauchen", meaning: "mine", language: "de" });
    const skip = await w3.backup.run(await analyze(w3, await json(w1, "cards")), { mode: "add", duplicates: "skip" });
    assert.equal(skip.cardsAdded, 1); assert.equal(skip.cardsSkipped, 1);
    assert.equal((await w3.repos.cards.list()).find((c) => c.meaning === "mine").meaning, "mine", "existing card untouched");
});

test("Add keeps existing data; Merge takes the newer record and unions relations; both are idempotent", async () => {
    const w1 = await world(), w2 = await world();
    const { a } = await seed(w1);
    const text = await json(w1, "backup");
    await w2.backup.run(await analyze(w2, text), { mode: "add" });
    const again = await w2.backup.run(await analyze(w2, text), { mode: "merge" });
    assert.deepEqual([again.cardsAdded, again.logsAdded, again.linksAdded], [0, 0, 0]);
    assert.equal((await counts(w2)).review_logs, 2);
    await w1.cards.update(a.id, { title: "Brauchen", meaning: "يحتاج إلى", language: "de", tags: ["A1"], collectionIds: [] });
    const newer = await w2.backup.run(await analyze(w2, await json(w1, "backup")), { mode: "merge" });
    assert.equal(newer.cardsUpdated, 1);
    assert.equal((await w2.repos.cards.get(a.id)).meaning, "يحتاج إلى");
    const add = await w2.backup.run(await analyze(w2, await json(w1, "backup")), { mode: "add" });
    assert.equal(add.cardsUpdated, 0);
});

test("Replace needs explicit confirmation and only works for full backups; it swaps all data", async () => {
    const w1 = await world(), w2 = await world();
    await seed(w1); await w2.cards.create({ title: "Old", meaning: "o" });
    const a = await analyze(w2, await json(w1, "backup"));
    await assert.rejects(w2.backup.run(a, { mode: "replace" }), (e) => e instanceof ImportError && e.code === "replace_needs_confirmation");
    assert.equal((await counts(w2)).cards, 1, "nothing changed without confirmation");
    await w2.backup.run(a, { mode: "replace", confirmReplace: true });
    assert.deepEqual(await counts(w2), await counts(w1));
    assert.ok(!(await w2.repos.cards.list()).some((c) => c.title === "Old"));
    const sub = await analyze(w2, await json(w1, "cards"));
    assert.ok(!sub.allowedModes.includes("replace"));
    await assert.rejects(w2.backup.run(sub, { mode: "replace", confirmReplace: true }), ImportError);
});

test("import never creates a second review for a card/day", async () => {
    const w1 = await world(), w2 = await world();
    await seed(w1);
    await w2.backup.run(await analyze(w2, await json(w1, "backup")), { mode: "add" });
    const log = (await w2.repos.reviews.listLogs())[0];
    const pkg = await w1.backup.exportPackage("backup");
    pkg.data.review_logs.push({ ...pkg.data.review_logs[0], id: "other-id" });
    const a = await analyze(w2, JSON.stringify(pkg));
    assert.ok(a.errors.some((e) => e.code === "duplicate_review"), "same card+date twice in a file is invalid");
    assert.ok(log);
});

test("invalid files are rejected with clear codes and write nothing", async () => {
    const w = await world(); await w.cards.create({ title: "Keep", meaning: "me" });
    const code = async (text, name = "x.json") => (await analyze(w, text, name)).errors[0]?.code;
    assert.equal(await code("{not json"), "bad_json");
    assert.equal(await code('{"hello":1}'), "not_ours");
    assert.equal(await code(JSON.stringify({ format: "knowledge-cards", kind: "backup", schema_version: 99, data: {} })), "newer");
    assert.equal(await code("x", "x.exe"), "unsupported_file");
    assert.equal((await w.backup.analyze({ text: "{}", name: "big.json", size: 26 * 1024 * 1024 })).errors[0].code, "too_big");
    const bad = (mut) => { const p = { format: "knowledge-cards", kind: "backup", schema_version: 1, data: { cards: [], collections: [], review_sessions: [], review_logs: [] } }; mut(p.data); return JSON.stringify(p); };
    assert.ok((await analyze(w, bad((d) => d.cards.push({ id: "1", title: "", meaning: "" })))).errors.some((e) => e.code === "required"));
    assert.ok((await analyze(w, bad((d) => d.cards.push({ id: "1", title: "a", meaning: "b" }, { id: "1", title: "c", meaning: "d" })))).errors.some((e) => e.code === "duplicate_id"));
    assert.ok((await analyze(w, bad((d) => { d.review_logs.push({ id: "l", card_id: "1", session_id: "ghost", local_date: "2026-01-01", result: "know" }); d.cards.push({ id: "1", title: "a", meaning: "b" }); }))).errors.some((e) => e.code === "missing_ref"));
    assert.ok((await analyze(w, bad((d) => d.cards.push({ id: "1", title: "a".repeat(201), meaning: "b" })))).errors.some((e) => e.code === "tooLong"));
    assert.deepEqual(await counts(w), { ...(await counts(w)), cards: 1 });
    await assert.rejects(w.backup.run(await analyze(w, "{bad")), ImportError);
});

test("hostile content is stored as inert text; unknown/proto keys never reach storage", async () => {
    const w = await world();
    const pkg = { format: "knowledge-cards", kind: "cards", schema_version: 1, data: { cards: [JSON.parse('{"id":"x1","title":"<img src=x onerror=alert(1)>","meaning":"</script><script>alert(1)</script>","__proto__":{"polluted":true},"evil":"x"}')] } };
    const a = await analyze(w, JSON.stringify(pkg));
    assert.equal(a.errors.length, 0);
    await w.backup.run(a, { mode: "add" });
    const c = (await w.repos.cards.list())[0];
    assert.equal(c.title, "<img src=x onerror=alert(1)>"); assert.equal(c.evil, undefined); assert.equal({}.polluted, undefined);
});

test("failure in the middle of an import rolls back everything", async () => {
    const w = await world(); await w.cards.create({ title: "Keep", meaning: "me" });
    const before = await counts(w);
    await assert.rejects(w.repos.backup.write(async (db) => { await db.clear("cards"); await db.add("collections", { id: "c1", name: "tmp" }); throw new Error("boom"); }));
    assert.deepEqual(await counts(w), before);
});

test("csv export → import: UTF-8, quotes, newlines, tags, collections created by name", async () => {
    const w1 = await world(), w2 = await world();
    await seed(w1);
    const csv = await w1.backup.exportCsv();
    assert.ok(csv.startsWith("﻿"));
    const a = await w2.backup.analyze({ text: csv, name: "cards.csv" });
    assert.equal(a.errors.length, 0); assert.deepEqual(a.allowedModes, ["add"]);
    const r = await w2.backup.run(a, { mode: "add" });
    assert.deepEqual([r.cardsAdded, r.collectionsAdded], [2, 1]);
    const cards = await w2.repos.cards.list();
    const ceo = cards.find((c) => c.title.startsWith("CEO"));
    assert.equal(ceo.title, 'CEO "Chief"'); assert.equal(ceo.meaning, "المدير التنفيذي,\nمثال");
    const d = await w2.cards.details(cards.find((c) => c.title === "Brauchen").id);
    assert.deepEqual(d.tags.map((t) => t.name).sort(), ["A1", "häufig"]); assert.equal(d.collections[0].name, "Deutsch");
    assert.equal(d.card.custom_fields[0].label, "Grammar");
    assert.equal((await counts(w2)).review_logs, 0, "csv carries no history");
});

test("csv: aliases, ; delimiter, bad rows reported and skipped, duplicate policy, missing columns", async () => {
    const w = await world(); await w.cards.create({ title: "API", meaning: "x" });
    const text = "word;translation;tags\r\nAPI;واجهة;web\r\n;no title;\r\nDeploy;نشر;ops;extra\r\n";
    const a = await w.backup.analyze({ text, name: "a.csv" });
    assert.equal(a.rows.length, 2); assert.equal(a.summary.invalidRows, 1); assert.equal(a.summary.cards.duplicates, 1);
    const r = await w.backup.run(a, { mode: "add", duplicates: "skip" });
    assert.deepEqual([r.cardsAdded, r.cardsSkipped], [1, 1]);
    assert.equal((await w.backup.analyze({ text: "a,b\n1,2", name: "a.csv" })).errors[0].code, "missing_columns");
    assert.equal((await w.backup.analyze({ text: "title,meaning\n", name: "a.csv" })).errors[0].code, "empty");
    assert.equal((await w.backup.analyze({ text: 'title,meaning\n"x', name: "a.csv" })).errors[0].code, "bad_csv");
});
