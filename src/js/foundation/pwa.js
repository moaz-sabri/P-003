// Managed by Foundation (kit/common/src/js/foundation/pwa.js) — do not edit in the project.
// Registers the service worker that scripts/build.mjs writes, and exposes install / update hooks.
//
//   const pwa = registerPwa({ onUpdate: () => showUpdateBanner(pwa.update) });
//   pwa.onInstallable(can => installButton.hidden = !can);
//   installButton.onclick = () => pwa.install();

/** @param {{ url?: string, scope?: string, onUpdate?: (apply: () => void) => void, onOffline?: () => void }} options */
export function registerPwa({ url = "sw.js", scope, onUpdate, onOffline } = {}) {
    const listeners = new Set();
    let deferred = null;
    let waiting = null;
    let reloading = false;

    const notify = () => listeners.forEach(fn => fn(Boolean(deferred)));
    const update = () => waiting?.postMessage({ type: "SKIP_WAITING" });

    globalThis.addEventListener?.("beforeinstallprompt", e => { e.preventDefault(); deferred = e; notify(); });
    globalThis.addEventListener?.("appinstalled", () => { deferred = null; notify(); });
    if (onOffline) globalThis.addEventListener?.("offline", onOffline);

    const sw = globalThis.navigator?.serviceWorker;
    const ready = sw && globalThis.location?.protocol !== "file:"
        ? sw.register(url, scope ? { scope } : undefined).then(reg => {
            const offer = worker => { waiting = worker; onUpdate?.(update); };
            if (reg.waiting && sw.controller) offer(reg.waiting);
            reg.addEventListener("updatefound", () => {
                const worker = reg.installing;
                worker?.addEventListener("statechange", () => {
                    if (worker.state === "installed" && sw.controller) offer(worker);
                });
            });
            sw.addEventListener("controllerchange", () => {
                if (reloading || !waiting) return;
                reloading = true;
                globalThis.location.reload();
            });
            return reg;
        }).catch((error) => {
            // Offline support is optional; the app still works, but say why it is off.
            console.warn("[pwa] service worker registration failed", error);
            return null;
        })
        : Promise.resolve(null);

    return {
        ready,
        update,
        canInstall: () => Boolean(deferred),
        onInstallable: fn => { listeners.add(fn); fn(Boolean(deferred)); return () => listeners.delete(fn); },
        install: async () => {
            if (!deferred) return false;
            deferred.prompt();
            const { outcome } = await deferred.userChoice;
            deferred = null;
            notify();
            return outcome === "accepted";
        },
        isStandalone: () => Boolean(globalThis.matchMedia?.("(display-mode: standalone)").matches || globalThis.navigator?.standalone)
    };
}
