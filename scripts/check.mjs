// Managed by Foundation (kit/common/scripts/check.mjs) — do not edit in the project.
// Verifies the project against Foundation Standard v2:
//   1. foundation.json is valid
//   2. required files exist, forbidden legacy paths are gone
//   3. file names follow the naming rules
//   4. every language in src/i18n has exactly the same keys, none empty
//   5. every literal t("key") / data-i18n="key" / {{ t('key') }} exists in the translations
//   6. scripts/check.project.mjs (if present) passes
// Exit code 1 on any error.
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { spawnSync } from "node:child_process";

const errors = [];
const warn = [];
const fail = msg => errors.push(msg);

const project = JSON.parse(await readFile("foundation.json", "utf8"));
const fullStack = project.type === "full-stack";
if (!/^\d{3}$/.test(project.id ?? "")) fail("foundation.json: id must be three digits");
if (!["frontend", "full-stack"].includes(project.type)) fail("foundation.json: type must be frontend or full-stack");
if (!/^[a-z0-9-]+$/.test(project.name ?? "")) fail("foundation.json: name must be kebab-case");
const languages = project.languages ?? [];
for (const l of ["ar", "en"]) if (!languages.includes(l)) fail(`foundation.json: languages must include "${l}"`);

const list = async dir => existsSync(dir)
    ? (await readdir(dir, { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile())
        .map(f => join(f.parentPath ?? f.path, f.name).replaceAll("\\", "/"))
    : [];

// 2. Structure.
const required = [
    "AI/PROJECT.md", "AI/RULES.md", "AI/WORKFLOW.md", "AGENTS.md", "README.md", "CHANGELOG.md", "LICENSE",
    "docs/ARCHITECTURE.md", "docs/DEVELOPMENT.md", "docs/DEPLOYMENT.md", "docs/ROADMAP.md",
    "src/js/main.js", "src/sass/app.scss", "src/i18n/ar.json", "src/i18n/en.json",
    "src/js/foundation/i18n.js", "src/js/foundation/theme.js", "src/js/foundation/pwa.js", "src/js/foundation/sw.js",
    "scripts/build.mjs", "scripts/serve.mjs", "docker-compose.yml", "docker/nginx/default.conf", "package.json", "eslint.config.js"
];
if (fullStack) required.push("app/bootstrap.php", "app/routes.php", "app/Core/Database.php", "app/Core/View.php", "public/index.php", "composer.json", "docker/php/Dockerfile", "database/schema.sql");
else required.push("src/index.html", "src/manifest.webmanifest");
for (const f of required) if (!existsSync(f)) fail(`missing ${f}`);

const forbidden = ["src/icons", "src/style.css", "app/js"];
// One schema file, no migrations (decision 0014).
if (fullStack) forbidden.push("database/migrations", "app/Core/Migrator.php");
if (!fullStack) forbidden.push("app", "composer.json");
for (const f of forbidden) if (existsSync(f)) fail(`legacy path must be removed or moved: ${f}`);
for (const f of await list("src")) if (/\.(ts|tsx)$/.test(f)) fail(`TypeScript is not part of the standard: ${f}`);

const pkg = JSON.parse(await readFile("package.json", "utf8"));
for (const s of ["dev", "build", "test", "lint", "check", "package"]) if (!pkg.scripts?.[s]) fail(`package.json: missing script "${s}"`);
if (pkg.name !== `p-${project.id}-${project.name}`) fail(`package.json: name must be "p-${project.id}-${project.name}"`);
for (const dep of ["webpack", "vite", "typescript", "vitest", "jest", "express"]) {
    if (pkg.dependencies?.[dep] || pkg.devDependencies?.[dep]) fail(`package.json: "${dep}" is not part of the standard`);
}

// One shape for every project: nothing at the root, in docs/ or in .github/ beyond the standard set.
const ROOT = new Set(["AI", "src", "public", "scripts", "tests", "docs", "docker", "dist", "node_modules", ".github", ".git",
    "foundation.json", "package.json", "package-lock.json", "docker-compose.yml", "eslint.config.js", "AGENTS.md", "README.md",
    "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md", "CODE_OF_CONDUCT.md", "LICENSE", ".editorconfig", ".gitattributes", ".gitignore", ".env", ".env.example",
    "release", "Claude outputs", "_to_delete"]);
// private/: git-ignored private packages (e.g. ms-connect), see foundation.json "gitignore".
if (fullStack) for (const f of ["app", "bin", "templates", "database", "storage", "vendor", "private", "composer.json", "composer.lock"]) ROOT.add(f);
for (const f of await readdir(".")) if (!ROOT.has(f)) fail(`not part of the standard layout (move or delete): ${f}`);
const DOCS = new Set(["ARCHITECTURE.md", "DEVELOPMENT.md", "DEPLOYMENT.md", "ROADMAP.md", "USER_GUIDE.md"]);
for (const f of existsSync("docs") ? await readdir("docs") : []) if (!DOCS.has(f)) fail(`docs/${f}: the standard docs are ${[...DOCS].join(", ")} — merge it into one of them`);
for (const f of await list(".github")) if (![".github/workflows/ci.yml", ".github/pull_request_template.md", ".github/CODEOWNERS", ".github/dependabot.yml"].includes(f)) fail(`not part of the standard layout: ${f}`);
const SECTIONS = {
    "README.md": ["## ما هو", "## التشغيل", "## البنية", "## التوثيق", "## الترخيص"],
    "docs/ARCHITECTURE.md": ["## الطبقات", "## البيانات"],
    "docs/DEVELOPMENT.md": ["## الأوامر", "## أين أضيف"],
    "docs/ROADMAP.md": ["## التالي"]
};
for (const [file, heads] of Object.entries(SECTIONS)) {
    if (!existsSync(file)) continue;
    const text = await readFile(file, "utf8");
    for (const head of heads) if (!text.split("\n").includes(head)) fail(`${file}: missing section "${head}"`);
}
for (const f of ["src/sass/foundation/_index.scss", "src/js/foundation/ui/dom.js"]) if (!existsSync(f)) fail(`missing ${f}`);
if (!(await readFile("src/sass/app.scss", "utf8").catch(() => "")).includes('@import "foundation/index"')) fail('src/sass/app.scss must start with @import "foundation/index" (the shared design)');

// 3. Naming.
const kebab = /^[a-z0-9]+(?:[-.][a-z0-9]+)*$/;
const stem = f => basename(f).replace(/^_/, "").replace(/\.(test\.)?[a-z0-9]+$/i, "");
const ignoredNames = new Set(["README", "CHANGELOG", "LICENSE"]);
for (const f of [...await list("src/js"), ...await list("src/sass"), ...await list("templates"), ...await list("tests"), ...await list("scripts")]) {
    if (f.startsWith("tests/php/") || ignoredNames.has(stem(f)) || basename(f) === ".gitkeep") continue;
    if (!kebab.test(stem(f))) fail(`file name must be kebab-case: ${f}`);
}
for (const f of await list("src/js")) {
    for (const dir of f.split("/").slice(2, -1)) if (!kebab.test(dir)) fail(`folder name must be kebab-case: ${f}`);
}
if (fullStack) {
    for (const f of await list("app")) {
        if (extname(f) === ".php" && !f.startsWith("app/Config/") && !["bootstrap", "routes", "helpers"].includes(stem(f)) && !/^[A-Z][A-Za-z0-9]*$/.test(stem(f))) {
            fail(`PHP class file must be PascalCase: ${f}`);
        }
    }
}

// Every relative import points at a file that exists.
for (const f of [...await list("src/js"), ...await list("tests")].filter(f => /\.m?js$/.test(f))) {
    const text = await readFile(f, "utf8");
    for (const [, spec] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g)) {
        if (!existsSync(join(f, "..", spec))) fail(`${f}: import "${spec}" does not exist`);
    }
}

// 4. Translations.
const dict = {};
for (const lang of languages) {
    const file = `src/i18n/${lang}.json`;
    if (!existsSync(file)) { fail(`missing ${file}`); continue; }
    try { dict[lang] = JSON.parse(await readFile(file, "utf8")); } catch (e) { fail(`${file}: ${e.message}`); continue; }
    for (const [k, v] of Object.entries(dict[lang])) {
        if (typeof v !== "string") fail(`${file}: "${k}" must be a string (flat keys only)`);
        else if (v.trim() === "") fail(`${file}: "${k}" is empty`);
    }
}
for (const f of await list("src/i18n")) {
    const lang = basename(f, ".json");
    if (extname(f) === ".json" && !languages.includes(lang)) fail(`${f}: language "${lang}" is not listed in foundation.json`);
}
const base = dict.en ?? {};
for (const lang of Object.keys(dict)) {
    for (const k of Object.keys(base)) if (!(k in dict[lang])) fail(`src/i18n/${lang}.json: missing "${k}"`);
    for (const k of Object.keys(dict[lang])) if (!(k in base)) fail(`src/i18n/${lang}.json: "${k}" is not in en.json`);
}

// 5. Used keys exist.
const sources = [...await list("src"), ...await list("templates")].filter(f => /\.(js|html|twig)$/.test(f) && !f.includes("/foundation/"));
const patterns = [/(?<![\w.$])t\(\s*["'`]([a-zA-Z][a-zA-Z0-9_]*(?:[.-][a-zA-Z0-9_]+)*)["'`]\s*[,)]/g, /data-i18n(?:-[a-z-]+)?="([a-zA-Z0-9_.-]+)"/g];
const missing = new Set();
for (const f of sources) {
    const text = await readFile(f, "utf8");
    for (const re of patterns) for (const [, key] of text.matchAll(re)) if (Object.keys(base).length && !(key in base)) missing.add(`${key} (${f})`);
}
for (const m of missing) fail(`translation key used but not defined: ${m}`);

// 6. Project-specific checks.
if (existsSync("scripts/check.project.mjs")) {
    const r = spawnSync(process.execPath, ["scripts/check.project.mjs"], { stdio: "inherit" });
    if (r.status !== 0) fail("scripts/check.project.mjs failed");
}

for (const w of warn) console.warn(`warn  ${w}`);
if (errors.length) {
    for (const e of errors) console.error(`error ${e}`);
    console.error(`\n✗ ${errors.length} problem(s) — Foundation Standard ${project.standard ?? "?"}`);
    process.exit(1);
}
console.log(`✓ P-${project.id} ${project.name} matches Foundation Standard ${project.standard} (${Object.keys(base).length} keys × ${languages.length} languages)`);
