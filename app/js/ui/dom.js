/**
 * Element factory. Text always goes in as text nodes (never innerHTML) so user
 * content cannot become markup, and styles go through CSSOM so the strict CSP
 * (no 'unsafe-inline') keeps working.
 */
export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props ?? {})) {
        if (value == null || value === false) continue;
        if (key === "class") el.className = value;
        else if (key === "style") for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
        else if (key === "dataset") Object.assign(el.dataset, value);
        else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (key === "value" || key === "checked" || key === "disabled" || key === "selected") el[key] = value;
        else el.setAttribute(key, value === true ? "" : String(value));
    }
    append(el, children);
    return el;
}
function append(el, children) {
    for (const child of children.flat(Infinity)) {
        if (child == null || child === false) continue;
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
}
export function clear(el) { el.replaceChildren(); return el; }
