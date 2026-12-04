import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { freshRepos } from "./helpers.mjs";
import { createCardService, cleanCardInput } from "../src/js/services/cards.js";
import { createBackupService } from "../src/js/services/backup.js";
import { createLibraryService, LocalLibrarySource, localized } from "../src/js/services/library.js";

const baseUrl = pathToFileURL(fileURLToPath(new URL("../public/library/", import.meta.url)));
const fsFetch = async (href) => { try { const b = await readFile(fileURLToPath(href), "utf8"); return { ok: true, json: async () => JSON.parse(b) }; } catch { return { ok: false, status: 404 }; } };
const source = (fetchFn = fsFetch) => new LocalLibrarySource({ baseUrl, fetchFn });

async function setup(src = source()) {
    const { repos } = await freshRepos();
    return { repos, lib: createLibraryService(repos, { sources: [src] }), cards: createCardService(repos), backup: createBackupService(repos) };
}
const load = async (lib, id) => { const { packs } = await lib.listPacks(); return lib.getPack(packs.find((p) => p.id === id)); };

test("catalog covers the packs from the spec, with consistent counts and valid cards", async () => {
    const s = source(), metas = await s.listPacks();
    const need = ["de-a1", "de-a2", "de-verbs", "de-expressions", "en-business", "en-expressions", "en-tech", "tech-programming", "tech-web", "tech-apis", "tech-databases", "biz-management", "biz-marketing", "biz-entrepreneurship"];
    assert.deepEqual(metas.map((m) => m.id).sort(), [...need].sort());
    for (const m of metas) {
        for (const l of ["ar", "en", "de"]) { assert.ok(m.name[l] && m.description[l], `${m.id} ${l}`); }
        const doc = await s.getPack(m);
        assert.equal(doc.cards.length, m.count, m.id); assert.ok(doc.cards.length >= 15, m.id);
        const titles = new Set();
        for (const c of doc.cards) {
            const clean = cleanCardInput({ ...c, tags: c.tags ?? [] });
            assert.ok(clean.title && clean.meaning && clean.language, `${m.id}/${c.key}`);
            assert.ok(!titles.has(clean.title.toLowerCase()), `duplicate title ${m.id}/${c.title}`); titles.add(clean.title.toLowerCase());
        }
    }
});

test("import whole pack: independent editable cards, collection with source info", async () => {
    const { lib, cards, repos } = await setup();
    const pack = await load(lib, "de-verbs");
    const p = await lib.plan(pack);
    assert.deepEqual([p.total, p.fresh, p.alreadyImported], [pack.cards.length, pack.cards.length, 0]);
    const r = await lib.importPack(pack, { locale: "ar" });
    assert.equal(r.added, pack.cards.length); assert.ok(r.createdCollection);
    const col = await repos.collections.get(r.collectionId);
    assert.equal(col.name, "أفعال ألمانية شائعة"); assert.deepEqual([col.source_type, col.source_id, col.source_version], ["library", "builtin:de-verbs", 1]);
    const all = await repos.cards.list();
    assert.ok(all.every((c) => c.source_type === "library" && c.source_id.startsWith("builtin:de-verbs/") && c.source_version === 1));
    assert.equal(new Set(all.map((c) => c.id)).size, all.length);
    const brauchen = all.find((c) => c.title === "brauchen");
    await cards.update(brauchen.id, { ...brauchen, meaning: "my own meaning", tags: [] });
    assert.equal((await repos.cards.get(brauchen.id)).source_id, "builtin:de-verbs/brauchen", "editing keeps origin info");
    assert.equal((await load(lib, "de-verbs")).cards.find((c) => c.key === "brauchen").meaning, "يحتاج / يحتاج إلى", "the pack itself is never changed by user edits");
    assert.equal((await repos.collections.cardIds(r.collectionId)).length, pack.cards.length);
});

test("re-import adds nothing twice; selective import adds only chosen cards to the same collection", async () => {
    const { lib, repos } = await setup();
    const pack = await load(lib, "de-a1");
    const a = await lib.importPack(pack, { keys: ["das-haus", "die-familie"] });
    assert.equal(a.added, 2);
    const again = await lib.importPack(pack, { keys: ["das-haus", "der-freund"] });
    assert.deepEqual([again.added, again.alreadyImported, again.createdCollection, again.collectionId], [1, 1, false, a.collectionId]);
    const full = await lib.importPack(pack);
    assert.equal(full.added, pack.cards.length - 3);
    assert.equal((await repos.collections.list()).length, 1);
    assert.equal((await lib.importPack(pack)).added, 0);
    assert.equal((await repos.cards.list()).length, pack.cards.length);
});

test("deleting a library collection keeps cards; re-import then recreates the collection without duplicating cards", async () => {
    const { lib, repos } = await setup();
    const pack = await load(lib, "de-expressions");
    const r = await lib.importPack(pack);
    await repos.collections.delete(r.collectionId);
    const again = await lib.importPack(pack);
    assert.equal(again.added, 0);
    assert.equal((await repos.cards.list()).length, pack.cards.length);
});

test("similar user cards are reported; user chooses skip or keep; never merged", async () => {
    const { lib, cards, repos } = await setup();
    await cards.create({ title: "Brauchen", meaning: "mine", language: "de" });
    const pack = await load(lib, "de-verbs");
    const p = await lib.plan(pack); assert.equal(p.similar.length, 1); assert.equal(p.similar[0].existing, "Brauchen");
    const skip = await lib.importPack(pack, { duplicates: "skip" });
    assert.equal(skip.skipped, 1); assert.equal(skip.added, pack.cards.length - 1);
    assert.equal((await repos.cards.list()).find((c) => c.title === "Brauchen").meaning, "mine");
    const { lib: lib2, cards: c2, repos: r2 } = await setup(); await c2.create({ title: "brauchen", meaning: "mine", language: "de" });
    const keep = await lib2.importPack(await load(lib2, "de-verbs"), { duplicates: "keep" });
    assert.equal(keep.added, pack.cards.length); assert.equal((await r2.cards.list()).filter((c) => c.title.toLowerCase() === "brauchen").length, 2);
});

test("version tracking: a newer pack offers an update; only new cards are added and old edits stay", async () => {
    let version = 1;
    const base = source();
    const patched = { ...base, id: "builtin", baseUrl, listPacks: async () => (await base.listPacks()).map((m) => (m.id === "de-a1" ? { ...m, version } : m)),
        getPack: async (m) => { const d = await base.getPack(m); return m.id === "de-a1" && version === 2 ? { ...d, version: 2, cards: [...d.cards, { key: "neu", title: "neu", meaning: "جديد", language: "de" }] } : d; } };
    const { lib, repos } = await setup(patched);
    await lib.importPack(await load(lib, "de-a1"));
    let info = (await lib.listPacks()).packs.find((p) => p.id === "de-a1");
    assert.equal(info.updateAvailable, false); assert.equal(info.imported.source_version, 1);
    version = 2;
    info = (await lib.listPacks()).packs.find((p) => p.id === "de-a1");
    assert.equal(info.updateAvailable, true);
    const before = (await repos.cards.list()).length;
    const r = await lib.importPack(await load(lib, "de-a1"));
    assert.equal(r.added, 1); assert.equal((await repos.cards.list()).length, before + 1);
    assert.equal((await repos.collections.get(r.collectionId)).source_version, 2);
    assert.equal((await lib.listPacks()).packs.find((p) => p.id === "de-a1").updateAvailable, false);
});

test("an invalid pack card aborts the whole import (nothing written)", async () => {
    const bad = source();
    const orig = bad.getPack.bind(bad);
    bad.getPack = async (m) => { const d = await orig(m); d.cards[3] = { ...d.cards[3], meaning: "" }; return d; };
    const { lib, repos } = await setup(bad);
    await assert.rejects(lib.importPack(await load(lib, "de-a1")));
    assert.equal((await repos.cards.list()).length, 0); assert.equal((await repos.collections.list()).length, 0);
});

test("offline / broken source: listing reports an error but never throws; library works with no network", async () => {
    const down = source(async () => { throw new Error("offline"); });
    const { lib } = await setup(down);
    const r = await lib.listPacks();
    assert.equal(r.packs.length, 0); assert.equal(r.errors[0].code, "load_failed");
    const local = await setup(); assert.equal((await local.lib.listPacks()).packs.length, 14);
});

test("backup/restore keeps library origin info", async () => {
    const a = await setup(), b = await setup();
    await a.lib.importPack(await load(a.lib, "tech-apis"));
    const text = JSON.stringify(await a.backup.exportPackage("backup"));
    await b.backup.run(await b.backup.analyze({ text, name: "b.json" }), { mode: "add" });
    const cards = await b.repos.cards.list(); assert.ok(cards.every((c) => c.source_type === "library" && c.source_version === 1 && c.source_id.startsWith("builtin:tech-apis/")));
    const col = (await b.repos.collections.list())[0]; assert.deepEqual([col.source_id, col.source_version], ["builtin:tech-apis", 1]);
});

test("localized names fall back to English", () => {
    assert.equal(localized({ en: "A", ar: "ب" }, "ar"), "ب"); assert.equal(localized({ en: "A" }, "de"), "A");
});
