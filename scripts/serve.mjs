// Managed by Foundation (kit/common/scripts/serve.mjs) — do not edit in the project.
// Development loop: build, rebuild on every change in src/, public/, templates/,
// and (frontend only) serve the build root on http://127.0.0.1:8NNN.
// Usage: node scripts/serve.mjs [--no-watch] [--no-server]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, watch } from "node:fs";
import { spawn } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";

const project = JSON.parse(await readFile("foundation.json", "utf8"));
const fullStack = project.type === "full-stack";
const root = resolve(project.build?.root ?? (fullStack ? "public" : "dist"));
const port = Number(process.env.PORT) || 8000 + Number(project.id);
const host = process.env.HOST || "127.0.0.1";
const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
    ".woff2": "font/woff2", ".woff": "font/woff", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".wasm": "application/wasm"
};

let running = false, again = false, timer;
const rebuild = () => {
    if (running) return void (again = true);
    running = true;
    spawn(process.execPath, ["scripts/build.mjs", "--dev"], { stdio: "inherit" }).on("close", () => {
        running = false;
        if (again) { again = false; rebuild(); }
    });
};
rebuild();
if (!process.argv.includes("--no-watch")) {
    for (const dir of ["src", "public", "templates"]) {
        if (!existsSync(dir) || (fullStack && dir === "public")) continue;
        watch(dir, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(rebuild, 200); });
    }
}

if (!fullStack && !process.argv.includes("--no-server")) {
    createServer(async (req, res) => {
        try {
            const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
            const file = join(root, path.endsWith("/") ? `${path}index.html` : path);
            if (file !== root && !file.startsWith(root + sep)) throw new Error("outside root");
            const body = await readFile(file);
            res.writeHead(200, {
                "Content-Type": types[extname(file)] ?? "application/octet-stream",
                "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"
            });
            res.end(body);
        } catch {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
        }
    }).listen(port, host, () => console.log(`${project.title ?? project.name}: http://127.0.0.1:${port}`));
}
