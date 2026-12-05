// Managed by Foundation (kit/common/src/js/foundation/ui) — do not edit in the project.
// h("div.card", { onclick, class, style: { "--x": 1 }, dataset: { id } }, child, ...)
// Text always goes in as text (never HTML); styles go through the CSSOM, so a strict CSP keeps working.
const PROPERTIES = new Set(["value", "checked", "disabled", "selected"]);

export function h(selector, props = {}, ...children) {
    const [tag, ...classes] = selector.split(".");
    const el = document.createElement(tag || "div");
    if (classes.length) el.className = classes.join(" ");
    const later = [];
    for (const [key, value] of Object.entries(props ?? {})) {
        if (value === undefined || value === false || value === null) continue;
        if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (key === "class") el.className = `${el.className} ${value}`.trim();
        else if (key === "style" && typeof value === "object") for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
        else if (key === "dataset") Object.assign(el.dataset, value);
        else if (PROPERTIES.has(key)) later.push([key, value]);
        else el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false && c !== ""));
    // Set after children so <select> can find its option.
    for (const [key, value] of later) el[key] = value;
    return el;
}

/** Removes every child of el and returns it. */
export const clear = el => { el.replaceChildren(); return el; };
