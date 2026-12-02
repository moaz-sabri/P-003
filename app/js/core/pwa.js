import { t } from "../i18n/index.js";
import { toast } from "../ui/components.js";

/** Registers the Service Worker (when supported and served securely). Never blocks the app. */
export async function setupPwa() {
    if (!("serviceWorker" in navigator)) return;
    try {
        const reg = await navigator.serviceWorker.register("sw.js");
        const offer = (worker) => toast(t("pwa.update"), "info", { label: t("pwa.reload"), onClick: () => worker.postMessage("SKIP_WAITING") });
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener("updatefound", () => {
            const w = reg.installing;
            w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); });
        });
        let reloaded = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
    } catch (e) { console.warn("Service worker unavailable", e); }
    navigator.storage?.persist?.().catch(() => {});
}
