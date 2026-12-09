// Optional account sync on real IndexedDB (fake-indexeddb): change tracking, the v2 migration
// (stable ids), and two devices merging through an in-memory stand-in for POST /api/sync.
import test from "node:test";
import assert from "node:assert/strict";
import { freshRepos, makeCard, makeLog } from "./helpers.mjs";
import { openDatabase, syncStorage, SYNCED, syncId, req, runTransaction } from "../src/js/repositories/db.js";
import { createRepositories } from "../src/js/repositories/index.js";
import { createSync } from "../src/js/foundation/sync.js";
import { labelId, logId, newId } from "../src/js/domain/id.js";

function server() {
    const rows = new Map();
    let seq = 0;
    const api = async (path, { since, changes }) => {
        const conflicts = [];
        for (const c of changes) {
            const k = `${c.store}/${c.id}`;
            const old = rows.get(k);
            if (old && old.at > c.at) { conflicts.push(old); continue; }
            if (!c.data && !old?.data) continue;
            rows.set(k, { store: c.store, id: c.id, data: c.data, at: c.at, seq: ++seq });
        }
        const page = [...rows.values()].filter(r => r.seq > since).sort((a, b) => a.seq - b.seq);
        return { changes: page, conflicts, rejected: [], cursor: page.at(-1)?.seq ?? since, more: false };
    };
    return { rows, api };
}
async function device(api) {
    const { db, repos } = await freshRepos();
    const store = syncStorage(db);
    return { db, repos, store, sync: createSync({ store, api, stores: SYNCED, idOf: syncId }) };
}

test("writes to synced stores are noted in the outbox in the same transaction; settings are not", async () => {
    const { repos, store } = await device(server().api);
    const card = makeCard();
    await repos.cards.saveWithRelations({ card, isNew: true, categoryName: "Business", tagNames: ["Work"] });
    await repos.settings.set("theme", "dark");
    const ids = (await store.all("outbox")).map(o => o.id).sort();
    assert.deepEqual(ids, [`card_tags/${card.id}:${labelId("tags", "work")}`, `cards/${card.id}`, `categories/${labelId("categories", "business")}`, `tags/${labelId("tags", "work")}`].sort());
});

test("the same category made on two devices merges into one (stable ids, unique name index kept)", async () => {
    const srv = server();
    const a = await device(srv.api);
    const b = await device(srv.api);
    await a.repos.categories.getOrCreate("Grammar");
    await b.repos.categories.getOrCreate("grammar ");
    await a.sync.adopt("7"); await a.sync.sync();
    await b.sync.adopt("7"); await b.sync.sync();
    await a.sync.sync();
    assert.equal((await a.repos.categories.list()).length, 1);
    assert.equal((await b.repos.categories.list()).length, 1);
});

test("cards, links and reviews reach the other device; one review per card per day stays true", async () => {
    const srv = server();
    const a = await device(srv.api);
    const b = await device(srv.api);
    const card = makeCard();
    await a.repos.cards.saveWithRelations({ card, isNew: true, tagNames: ["x"] });
    await a.repos.reviews.addLog(makeLog(card.id, "2026-12-08", { id: logId(card.id, "2026-12-08") }));
    await a.sync.adopt("7"); await a.sync.sync();
    await b.sync.adopt("7"); await b.sync.sync();
    assert.equal((await b.repos.cards.list()).length, 1);
    assert.equal((await b.repos.tags.allLinks()).length, 1);
    assert.equal((await b.repos.reviews.listLogsByCard(card.id)).length, 1);
    // Reviewed again on b the same day: the same log id, so it replaces instead of duplicating.
    await runTransaction(b.db, "review_logs", "readwrite", ({ review_logs }) => req(review_logs.put(makeLog(card.id, "2026-12-08", { id: logId(card.id, "2026-12-08"), result: "dont_know" }))));
    await b.sync.sync(); await a.sync.sync();
    const logs = await a.repos.reviews.listLogsByCard(card.id);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].result, "dont_know");
});

test("deleting a card removes its links on the other device too", async () => {
    const srv = server();
    const a = await device(srv.api);
    const b = await device(srv.api);
    const card = makeCard();
    await a.repos.cards.saveWithRelations({ card, isNew: true, tagNames: ["x"] });
    await a.sync.adopt("7"); await a.sync.sync();
    await b.sync.adopt("7"); await b.sync.sync();
    await new Promise(r => setTimeout(r, 2));
    await a.repos.cards.delete(card.id);
    await a.sync.sync(); await b.sync.sync();
    assert.equal((await b.repos.cards.list()).length, 0);
    assert.equal((await b.repos.tags.allLinks()).length, 0);
});

test("upgrading to v2 gives existing categories, tags and logs stable ids and fixes references", async () => {
    const name = `migrate-${newId()}`;
    const v1 = await openDatabase(name, globalThis.indexedDB, 1);
    const card = makeCard({ category_id: "old-cat" });
    await runTransaction(v1, ["cards", "categories", "tags", "card_tags", "review_logs"], "readwrite", async (s) => {
        await req(s.categories.add({ id: "old-cat", name: "Business", name_key: "business", color: null, created_at: "" }));
        await req(s.tags.add({ id: "old-tag", name: "Work", name_key: "work", color: null, created_at: "" }));
        await req(s.cards.add(card));
        await req(s.card_tags.add({ card_id: card.id, tag_id: "old-tag" }));
        await req(s.review_logs.add(makeLog(card.id, "2026-12-01", { id: "old-log" })));
    });
    v1.close();
    const repos = createRepositories(await openDatabase(name));
    const [cat] = await repos.categories.list();
    assert.equal(cat.id, labelId("categories", "business"));
    assert.equal((await repos.cards.get(card.id)).category_id, cat.id);
    assert.deepEqual((await repos.tags.allLinks()).map(l => l.tag_id), [labelId("tags", "work")]);
    assert.deepEqual((await repos.reviews.listLogs()).map(l => l.id), [logId(card.id, "2026-12-01")]);
});
