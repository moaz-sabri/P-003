import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { compute } from "../tools/build-sw.mjs";

const app = (p) => fileURLToPath(new URL(`../app/${p}`, import.meta.url));
const swSource = await readFile(app("sw.js"), "utf8");

function makeSw({ files = {}, online = true, caches: store = new Map() } = {}) {
    const handlers = {};
    const cacheApi = {
        keys: async () => [...store.keys()], delete: async (k) => store.delete(k),
        open: async (k) => { if (!store.has(k)) store.set(k, new Map()); const m = store.get(k);
            return { addAll: async (reqs) => { for (const r of reqs) { const u = new URL(r.url ?? r, "https://x.test/").pathname; if (!(u in files)) throw new Error("404 " + u); m.set(u, files[u]); } },
                match: async (req) => m.get(new URL(req.url ?? req, "https://x.test/").pathname) ?? undefined }; }
    };
    const clients = { claimed: false, claim: async () => { clients.claimed = true; } };
    const self = { location: { origin: "https://x.test" }, addEventListener: (n, f) => (handlers[n] = f), clients, skipped: false, skipWaiting() { self.skipped = true; } };
    class Response { constructor(b, o = {}) { this.body = b; this.status = o.status ?? 200; } }
    class Request { constructor(u) { this.url = new URL(u, "https://x.test/").href; } }
    const fetch = async (r) => { if (!online) throw new Error("offline"); return new Response("net:" + r.url); };
    vm.runInNewContext(swSource, { self, caches: cacheApi, Response, Request, fetch, URL });
    const run = (name, ev) => { let p; handlers[name]({ ...ev, waitUntil: (x) => (p = x), respondWith: (x) => (p = x) }); return p; };
    return { self, store, run, req: (u, extra = {}) => ({ url: new URL(u, "https://x.test/").href, method: "GET", mode: "cors", ...extra }) };
}

test("precache list in sw.js matches the files on disk (run `npm run build:sw` if this fails)", async () => {
    const { files, version } = await compute();
    const m = swSource.match(/const VERSION = "([^"]+)"/), list = JSON.parse(swSource.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
    assert.equal(m[1], version, "stale cache version");
    assert.deepEqual(list, ["./", ...files.map((f) => `./${f}`)]);
    for (const need of ["index.html", "js/main.js", "css/tokens.css", "library/index.json", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"]) assert.ok(files.includes(need), need);
    assert.ok(files.filter((f) => f.startsWith("library/packs/")).length === 14);
});

test("manifest is installable and icons exist", async () => {
    const mf = JSON.parse(await readFile(app("manifest.webmanifest"), "utf8"));
    assert.equal(mf.display, "standalone"); assert.ok(mf.start_url && mf.scope && mf.name);
    assert.ok(mf.icons.some((i) => i.sizes === "192x192") && mf.icons.some((i) => i.sizes === "512x512") && mf.icons.some((i) => i.purpose === "maskable"));
    for (const i of mf.icons) await readFile(app(i.src));
});

test("SW: install precaches, offline serves cache and navigations fall back to index", async () => {
    const files = { "/": "root", "/index.html": "idx", "/js/main.js": "main" };
    const sw = makeSw({ files, online: false });
    // PRECACHE in the real file lists many files; satisfy them all
    const all = JSON.parse(swSource.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]).map((u) => u.replace(/^\./, ""));
    for (const u of all) files[u] ??= "f";
    await sw.run("install", {});
    assert.ok([...sw.store.keys()][0].startsWith("kc-"));
    assert.equal((await sw.run("fetch", { request: sw.req("/js/main.js") })).valueOf(), "main");
    assert.equal(await sw.run("fetch", { request: sw.req("/library/packs/de-a1.json?x=1") }), "f", "ignores query string");
    assert.equal(await sw.run("fetch", { request: sw.req("/some/route", { mode: "navigate" }) }), "idx");
    assert.equal((await sw.run("fetch", { request: sw.req("/nope.json") })).status, 504);
});

test("SW: ignores non-GET and cross-origin; activate drops old caches and keeps data layer untouched", async () => {
    const store = new Map([["kc-old", new Map()], ["other", new Map()]]);
    const sw = makeSw({ caches: store });
    let handled = false; sw.self.addEventListener; // handlers are internal; use run
    assert.equal(sw.run("fetch", { request: { ...sw.req("/a"), method: "POST" } }), undefined);
    assert.equal(sw.run("fetch", { request: sw.req("https://other.test/a") }), undefined);
    await sw.run("activate", {});
    assert.ok(!store.has("kc-old") && store.has("other")); assert.ok(sw.self.clients.claimed);
    sw.run("message", { data: "SKIP_WAITING" }); assert.ok(sw.self.skipped);
});

test("SW never touches IndexedDB or user data", () => {
    assert.ok(!/indexedDB|localStorage/.test(swSource));
});
