// The service worker itself is Foundation's (tested there); here: the manifest and what the build must ship.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

test("manifest is installable and icons exist", async () => {
    const mf = JSON.parse(await readFile("src/manifest.webmanifest", "utf8"));
    assert.equal(mf.display, "standalone");
    assert.ok(mf.start_url && mf.scope && mf.name);
    assert.ok(mf.icons.some((i) => i.sizes === "192x192") && mf.icons.some((i) => i.sizes === "512x512") && mf.icons.some((i) => i.purpose === "maskable"));
    for (const i of mf.icons) await readFile(`public/${i.src}`);
});

test("library packs live in public/ so the build precaches them for offline use", async () => {
    const packs = (await readdir("public/library/packs")).filter((f) => f.endsWith(".json"));
    assert.equal(packs.length, 14);
    const index = JSON.parse(await readFile("public/library/index.json", "utf8"));
    assert.ok(index);
});
