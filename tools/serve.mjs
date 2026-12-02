// Minimal static server for local use: serves ./app (no dependencies).
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "app");
const port = Number(process.env.PORT) || 8080;
const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png"
};

http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let file = path.join(root, path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
    try {
        const body = await readFile(file);
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }).end(body);
    } catch {
        const body = await readFile(path.join(root, "index.html"));
        res.writeHead(200, { "Content-Type": types[".html"] }).end(body);
    }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
