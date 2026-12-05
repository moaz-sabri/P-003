// Managed by Foundation — the shared building blocks of every screen (styles: src/sass/foundation).
import { h } from "./dom.js";

export const card = (title, ...body) => h("section.card.mb-3", {},
    h("div.card-body", {}, title && h("h2.h6.text-body-secondary.mb-3", {}, title), ...body));
export const empty = text => h("p.empty", {}, text);
export const list = (rows, emptyText = "") => rows.length ? h("ul.items", {}, rows) : empty(emptyText);
export const meta = (...parts) => parts.filter(Boolean).join(" · ");

export const row = ({ lead, strong, late, title, subtitle, struck, end, actions, extra }) => h("li.item", { class: late && "is-late" },
    lead !== undefined && h("span.lead-tile", { class: strong && "is-strong", "aria-hidden": "true" }, lead),
    h("div.flex-grow-1.min-w-0", {},
        h("div.text-break.fw-medium", { class: struck && "is-struck", dir: "auto" }, title),
        subtitle && h("small.text-body-secondary.d-block", { dir: "auto" }, subtitle), extra),
    end && h("div.fw-semibold", {}, end),
    actions);

export const button = (label, onclick, variant = "outline-secondary", extra = {}) =>
    h(`button.btn.btn-sm.btn-${variant}`, { type: "button", onclick, ...extra }, label);
export const buttons = (...items) => h("div.d-flex.flex-wrap.gap-2.mb-3", {}, items);
/** The buttons on the title line (.page-head). */
export const actions = (...items) => h("div.page-actions", {}, items);
export const action = (label, name, onclick, variant = "outline-primary", extra = {}) =>
    button(label, onclick, variant, { "aria-label": name, title: name, ...extra });

export const stat = (label, value) => h("div.col", {},
    h("div.card.h-100", {}, h("div.card-body", {}, h("div.small.text-body-secondary", {}, label), h("div.stat", {}, value))));

export const bar = (ratio, label) => h("div.progress", { role: "progressbar", "aria-label": label, "aria-valuenow": Math.round(ratio * 100), "aria-valuemin": 0, "aria-valuemax": 100 },
    h("div.progress-bar", { class: ratio > 1 && "is-over", style: `width:${Math.min(100, ratio * 100)}%` }));

/** Segmented filter: options = [[value, text], …]. */
export const segmented = (options, value, onchange) => h("div.choices.mb-3", { role: "group" },
    options.map(([v, text]) => h("button.segment", { type: "button", class: v === value && "is-on", "aria-pressed": String(v === value), onclick: () => onchange(v) }, text)));

/** Page title line: h1, optional "?" tip and actions. */
export const pageHead = (title, ...rest) => h("div.page-head", {}, h("h1.h4", {}, title), ...rest);

/** Short message at the bottom; action = [label, onclick] adds a button and keeps it until used. */
export function toast(message, { error = false, action: act } = {}) {
    document.querySelector(".app-toast")?.remove();
    const el = h("div.app-toast", { role: "status" }, error ? `⚠︎ ${message}` : message,
        act && h("button", { type: "button", onclick: () => { el.remove(); act[1](); } }, act[0]));
    document.body.append(el);
    if (!act) setTimeout(() => el.remove(), 3000);
    return el;
}

/** One link of the app nav (.app-nav): icon + label; on phones the nav is the bottom bar. */
export const navLink = (href, label, iconEl, active) =>
    h("a.nav-link", { href, class: active && "active", "aria-current": active && "page" }, iconEl, h("span", {}, label));
