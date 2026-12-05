// Managed by Foundation — a "⋯" (or text) button with a menu of actions.
import { h } from "./dom.js";
import { attachPopover } from "./popover.js";

// items: { label, icon, onclick } — falsy entries are skipped. label: the button's accessible name.
export function menu(items, { label = "⋯", text } = {}) {
    const list = h("div.menu", { role: "menu" }, items.filter(Boolean).map(item =>
        h("button.menu-item", { type: "button", role: "menuitem", onclick: () => { list.hidePopover(); item.onclick(); } },
            h("span.menu-icon", { "aria-hidden": "true" }, item.icon), item.label)));
    const trigger = h(text ? "button.btn.btn-outline-primary" : "button.icon-btn",
        { type: "button", "aria-haspopup": "menu", "aria-label": label },
        text ? `${text} ▾` : "⋯");
    attachPopover(trigger, list, () => list.querySelector("button")?.focus({ preventScroll: true }));
    return h("div.menu-wrap", {}, trigger, list);
}
