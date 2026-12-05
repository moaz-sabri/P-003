import { h } from "../foundation/ui/dom.js";
import { icon } from "../foundation/ui/icons.js";
import { navLink } from "../foundation/ui/components.js";
import { t } from "../i18n.js";

// Page key → icon of the shared Foundation set.
export const SECTIONS = [
    ["dashboard", "home"], ["review", "repeat"], ["collections", "folder"], ["cards", "cards"], ["library", "book"], ["statistics", "chart"], ["settings", "settings"]
];

/** The Foundation app shell: header with brand and nav (bottom bar on phones), main area, quick-add button. */
export function createShell({ onQuickAdd } = {}) {
    const main = h("main.container.py-3", { id: "main", tabindex: "-1" });
    const nav = h("nav.app-nav.nav.nav-pills.flex-nowrap", { "aria-label": t("app.name") });
    const brand = h("a.brand", { href: "#/dashboard" }, t("app.name"));
    const header = h("header.app-header", {}, h("div.container.d-flex.align-items-center.gap-3.py-2", {}, brand, nav));
    const fab = h("button.fab", { type: "button", onclick: onQuickAdd }, "+");
    const root = h("div.shell", {}, header, main, fab);

    function renderNav(active) {
        nav.replaceChildren(...SECTIONS.map(([key, name]) => navLink(`#/${key}`, t(`nav.${key}`), icon(name), key === active)));
        fab.setAttribute("aria-label", t("cards.add"));
        brand.textContent = t("app.name");
    }
    return { root, main, renderNav };
}
