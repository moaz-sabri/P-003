/* Service Worker — generated precache list: run `npm run build:sw` after adding/changing files. */
// BEGIN GENERATED
const VERSION = "9ebda0b907";
const PRECACHE = [
    "./",
    "./css/base.css",
    "./css/components.css",
    "./css/layout.css",
    "./css/tokens.css",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "./icons/icon.svg",
    "./icons/maskable-512.png",
    "./index.html",
    "./js/core/csv.js",
    "./js/core/dates.js",
    "./js/core/errors.js",
    "./js/core/id.js",
    "./js/core/pwa.js",
    "./js/core/router.js",
    "./js/core/search.js",
    "./js/core/stats.js",
    "./js/core/text.js",
    "./js/core/theme.js",
    "./js/i18n/index.js",
    "./js/i18n/locales/ar.js",
    "./js/i18n/locales/de.js",
    "./js/i18n/locales/en.js",
    "./js/main.js",
    "./js/pages/cards.js",
    "./js/pages/collections.js",
    "./js/pages/dashboard.js",
    "./js/pages/library.js",
    "./js/pages/review.js",
    "./js/pages/settings.js",
    "./js/pages/soon.js",
    "./js/pages/statistics.js",
    "./js/services/backup.js",
    "./js/services/cards.js",
    "./js/services/collections.js",
    "./js/services/library.js",
    "./js/services/overview.js",
    "./js/services/package.js",
    "./js/services/review.js",
    "./js/services/stats.js",
    "./js/storage/db.js",
    "./js/storage/index.js",
    "./js/storage/repositories/backup.js",
    "./js/storage/repositories/cards.js",
    "./js/storage/repositories/collections.js",
    "./js/storage/repositories/labels.js",
    "./js/storage/repositories/reviews.js",
    "./js/storage/repositories/settings.js",
    "./js/ui/card-details.js",
    "./js/ui/card-form.js",
    "./js/ui/card-view.js",
    "./js/ui/charts.js",
    "./js/ui/components.js",
    "./js/ui/data-actions.js",
    "./js/ui/dom.js",
    "./js/ui/download.js",
    "./js/ui/import-dialog.js",
    "./js/ui/shell.js",
    "./js/ui/stats-view.js",
    "./library/index.json",
    "./library/packs/biz-entrepreneurship.json",
    "./library/packs/biz-management.json",
    "./library/packs/biz-marketing.json",
    "./library/packs/de-a1.json",
    "./library/packs/de-a2.json",
    "./library/packs/de-expressions.json",
    "./library/packs/de-verbs.json",
    "./library/packs/en-business.json",
    "./library/packs/en-expressions.json",
    "./library/packs/en-tech.json",
    "./library/packs/tech-apis.json",
    "./library/packs/tech-databases.json",
    "./library/packs/tech-programming.json",
    "./library/packs/tech-web.json",
    "./manifest.webmanifest"
];
// END GENERATED

const CACHE = `kc-${VERSION}`;
const INDEX = "./index.html";

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        for (const k of await caches.keys()) if (k.startsWith("kc-") && k !== CACHE) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener("message", (event) => { if (event.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        try { return await fetch(req); }
        catch (e) {
            if (req.mode === "navigate") { const idx = await cache.match(INDEX); if (idx) return idx; }
            return new Response("", { status: 504, statusText: "Offline" });
        }
    })());
});
