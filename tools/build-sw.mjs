// Regenerates the precache list and cache version inside app/sw.js (no runtime build needed on the host).
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../app/", import.meta.url));
const SKIP = new Set(["sw.js", ".htaccess"]);

export async function collect(dir = root) {
    const out = [];
    for (const e of await readdir(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) out.push(...(await collect(p)));
        else if (!SKIP.has(e.name)) out.push(relative(root, p).split(sep).join("/"));
    }
    return out.sort();
}
export async function compute() {
    const files = await collect(), h = createHash("sha256");
    for (const f of files) { h.update(f); h.update(await readFile(join(root, f))); }
    return { files, version: h.digest("hex").slice(0, 10) };
}
export async function build() {
    const { files, version } = await compute();
    const list = ["./", ...files.map((f) => `./${f}`)];
    const block = `// BEGIN GENERATED\nconst VERSION = ${JSON.stringify(version)};\nconst PRECACHE = ${JSON.stringify(list, null, 4)};\n// END GENERATED`;
    const p = join(root, "sw.js"), s = await readFile(p, "utf8");
    await writeFile(p, s.replace(/\/\/ BEGIN GENERATED[\s\S]*?\/\/ END GENERATED/, () => block));
    return { version, count: list.length };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(await build());
