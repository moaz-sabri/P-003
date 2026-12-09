// Managed by Foundation (kit/common/scripts/build.mjs) — do not edit in the project.
// Builds the project described by foundation.json:
//   src/js  → <root>/assets/*.js      (esbuild)
//   src/sass → <root>/assets/*.css    (sass, + *.rtl.css when an RTL language is enabled)
//   src/*.html, public/, manifest → <root>/
//   src/js/foundation/sw.js (+ src/sw.extra.js) → <root>/sw.js with the asset list and a content hash.
// Usage: node scripts/build.mjs [--dev]
import { build } from "esbuild";
import * as sass from "sass";
import rtlcss from "rtlcss";
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";

const DEV = process.argv.includes("--dev");
const RTL = new Set(["ar", "he", "fa", "ur"]);
const project = JSON.parse(await readFile("foundation.json", "utf8"));
const cfg = project.build ?? {};
const fullStack = project.type === "full-stack";
const root = cfg.root ?? (fullStack ? "public" : "dist");
const assets = `${root}/assets`;
// build.rtl = false: the layout must not mirror (game HUDs, canvases) — one stylesheet for every language.
const rtl = cfg.rtl ?? (project.languages ?? []).some(l => RTL.has(l));
const { version } = JSON.parse(await readFile("package.json", "utf8"));

const list = async dir => existsSync(dir)
    ? (await readdir(dir, { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile())
        .map(f => join(f.parentPath ?? f.path, f.name).replaceAll("\\", "/"))
        .sort()
    : [];

// 1. Clean only what the build owns.
if (fullStack) {
    await rm(assets, { recursive: true, force: true });
    await rm(`${root}/sw.js`, { force: true });
} else {
    await rm(root, { recursive: true, force: true });
}
await mkdir(assets, { recursive: true });

// 2. JavaScript.
for (const [entry, out] of Object.entries(cfg.js ?? { "src/js/main.js": "app.js" })) {
    await build({
        entryPoints: [entry], outfile: `${assets}/${out}`, bundle: true, format: "esm",
        target: "es2022", minify: !DEV, sourcemap: DEV ? "inline" : false, legalComments: "none",
        define: { "import.meta.env.DEV": JSON.stringify(DEV), __APP_VERSION__: JSON.stringify(version) }, logLevel: "warning",
        ...(cfg.esbuild ?? {})
    });
}

// 3. Styles.
for (const [entry, out] of Object.entries(cfg.css ?? { "src/sass/app.scss": "app.css" })) {
    const { css } = sass.compile(entry, {
        loadPaths: ["node_modules", "src/sass"], style: DEV ? "expanded" : "compressed",
        quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions"]
    });
    await writeFile(`${assets}/${out}`, css);
    if (rtl) await writeFile(`${assets}/${out.replace(/\.css$/, ".rtl.css")}`, rtlcss.process(css));
}

// 4. Static files (frontend: public/ is copied; full-stack: public/ already is the root).
if (!fullStack && existsSync("public")) await cp("public", root, { recursive: true });
for (const page of cfg.html ?? []) await cp(page, `${root}/${basename(page)}`);
if (existsSync("src/manifest.webmanifest")) await cp("src/manifest.webmanifest", `${root}/manifest.webmanifest`);

// 5. Version tag = package version + hash of every built byte.
const hash = createHash("sha256");
const built = await list(assets);
for (const f of built) hash.update(await readFile(f));
for (const page of cfg.html ?? []) hash.update(await readFile(`${root}/${basename(page)}`));
const tag = `${version}-${hash.copy().digest("hex").slice(0, 8)}`;
const rel = f => f.slice(root.length + 1);
const hasManifest = existsSync("src/manifest.webmanifest");
const versioned = [...built.map(rel), ...(hasManifest ? ["manifest.webmanifest"] : [])];

// Every reference to a built file in the HTML gets ?v=<tag>, so no cache serves an old build.
for (const page of cfg.html ?? []) {
    const file = `${root}/${basename(page)}`;
    let html = await readFile(file, "utf8");
    for (const f of versioned) html = html.replaceAll(`"${f}"`, `"${f}?v=${tag}"`).replaceAll(`"/${f}"`, `"/${f}?v=${tag}"`);
    await writeFile(file, html);
}
await writeFile(`${assets}/version.json`, JSON.stringify({ version, tag }));

// 6. Service worker.
const swTemplate = "src/js/foundation/sw.js";
if (existsSync(swTemplate)) {
    const base = fullStack ? "/" : "./";
    const skip = new Set(cfg.precacheSkip ?? []);
    const statics = fullStack
        // full-stack: icons, plus the folders in build.precacheDirs (static files the app needs offline, e.g. "models").
        ? (await Promise.all(["icons", ...(cfg.precacheDirs ?? [])].map(d => list(`${root}/${d}`)))).flat().map(rel)
        : (await list(root)).map(rel).filter(f => !f.startsWith("assets/") && !(cfg.html ?? []).map(p => basename(p)).includes(f) && f !== "manifest.webmanifest");
    // A Set: Cache.addAll() rejects the whole install when one URL appears twice.
    const precache = [...new Set([
        base,
        ...(fullStack ? (cfg.pages ?? []) : (cfg.html ?? []).map(p => basename(p)).filter(p => p !== "index.html").map(p => base + p)),
        ...versioned.filter(f => f !== "assets/version.json").map(f => `${base}${f}?v=${tag}`),
        ...statics.filter(f => !skip.has(f) && !f.endsWith(".map")).map(f => base + f)
    ])];
    let sw = await readFile(swTemplate, "utf8");
    if (existsSync("src/sw.extra.js")) sw += "\n" + await readFile("src/sw.extra.js", "utf8");
    // Static files are served cache-first too: a changed one must give a new cache.
    for (const f of statics) hash.update(await readFile(`${root}/${f}`));
    hash.update(sw);
    sw = sw
        .replace("__CACHE__", `p${project.id}-${hash.digest("hex").slice(0, 8)}`)
        .replace("__PREFIX__", `p${project.id}-`)
        .replace("__ASSETS__", JSON.stringify(precache))
        .replace("__OFFLINE__", JSON.stringify(cfg.offline ?? base))
        .replace("__BYPASS__", JSON.stringify(cfg.swBypass ?? ["/api/"]));
    await writeFile(`${root}/sw.js`, sw);
}

const size = (await Promise.all(built.map(f => stat(f)))).reduce((s, f) => s + f.size, 0);
console.log(`Built ${project.title ?? project.name} → ${root}/ (${built.length} assets, ${(size / 1024).toFixed(0)} KB, v=${tag}${DEV ? ", dev" : ""})`);
