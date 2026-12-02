import { h } from "./dom.js";
import { t } from "../i18n/index.js";

export const SECTIONS = [
    ["dashboard", "🏠"], ["review", "🔁"], ["collections", "🗂️"], ["cards", "🃏"], ["library", "📚"], ["statistics", "📊"], ["settings", "⚙️"]
];

/** Persistent navigation: sidebar on desktop, bottom bar on mobile (same markup, CSS decides). */
export function createShell({ onQuickAdd } = {}) {
    const main = h("main", { class: "main", id: "main", tabindex: "-1" });
    const nav = h("nav", { class: "nav", "aria-label": t("app.name") });
    const sidebar = h("aside", { class: "sidebar" }, h("div", { class: "brand" }, t("app.name")), nav);
    const fab = h("button", { class: "fab", type: "button", onClick: onQuickAdd }, "+");
    const root = h("div", { class: "shell" }, sidebar, main, fab);

    function renderNav(active) {
        nav.replaceChildren(...SECTIONS.map(([key, icon]) =>
            h("a", { href: `#/${key}`, "aria-current": key === active ? "page" : null },
                h("span", { class: "ico", "aria-hidden": "true" }, icon), h("span", {}, t(`nav.${key}`)))));
        fab.setAttribute("aria-label", t("cards.add"));
        sidebar.querySelector(".brand").textContent = t("app.name");
    }
    return { root, main, renderNav };
}
