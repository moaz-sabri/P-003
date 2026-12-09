// Managed by Foundation (kit/common/src/js/foundation/sw.js) — do not edit in the project.
// scripts/build.mjs fills in the cache name, the asset list and the offline page, and appends src/sw.extra.js.
// Strategy: precache the whole shell; same-origin GET = cache first, network fallback;
// pages = network first (fresh when online), cache when offline. Paths in BYPASS (default /api/) are never touched.
const CACHE = "__CACHE__";
const PREFIX = "__PREFIX__";
const ASSETS = __ASSETS__;
const OFFLINE = __OFFLINE__;
const BYPASS = __BYPASS__;

self.addEventListener("install", event => event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(url => new Request(url, { cache: "reload" }))))));

self.addEventListener("activate", event => event.waitUntil(
    caches.keys()
        .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim())));

self.addEventListener("message", event => {
    if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== location.origin || BYPASS.some(prefix => url.pathname.startsWith(prefix))) return;
    if (request.mode === "navigate") {
        event.respondWith(fetch(request)
            .then(response => {
                // Clone now: once the page reads the body, a later clone() throws.
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE).then(cache => cache.put(request, copy));
                }
                return response;
            })
            .catch(() => caches.match(request, { ignoreSearch: true }).then(hit => hit || caches.match(OFFLINE))));
        return;
    }
    event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
});
