// Offline support through the Foundation module: offers the update as a toast.
import { registerPwa } from "../foundation/pwa.js";
import { t } from "../i18n.js";
import { toast } from "./components.js";

export function setupPwa() {
    registerPwa({ onUpdate: (update) => toast(t("pwa.update"), "info", { label: t("pwa.reload"), onClick: update }) });
    navigator.storage?.persist?.().catch(() => {}); // a refusal only means storage may be evicted
}
