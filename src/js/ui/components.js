import { h } from "../foundation/ui/dom.js";
import { t } from "../i18n.js";

export const button = ({ label, variant = "default", type = "button", onClick, disabled } = {}) =>
    h("button", { class: `btn${variant === "default" ? "" : ` btn--${variant}`}`, type, disabled, onClick }, label);

export const card = (...children) => h("div", { class: "card" }, ...children);
export const badge = (text, tone) => h("span", { class: `badge${tone ? ` badge--${tone}` : ""}` }, text);

let fieldSeq = 0;
function field(label, control, { hint, error } = {}) {
    const id = `f${++fieldSeq}`;
    control.id = id;
    return h("div", { class: "field" }, h("label", { for: id }, label), control, hint && h("div", { class: "field__hint" }, hint), error && h("div", { class: "field__error", role: "alert" }, error));
}
export const inputField = (label, props = {}, opts) => field(label, h("input", { class: "input", type: "text", ...props }), opts);
export const textareaField = (label, props = {}, opts) => field(label, h("textarea", { class: "textarea", ...props }), opts);
export const selectField = (label, options, value, props = {}, opts) =>
    field(label, h("select", { class: "select", ...props }, options.map(([v, text]) => h("option", { value: v, selected: v === value }, text))), opts);
export const searchField = (props = {}) => h("input", { class: "input", type: "search", ...props });

export const emptyState = ({ title, text, action }) => h("div", { class: "empty" }, h("h2", {}, title), text && h("p", {}, text), action);
export const loading = () => h("div", { class: "spinner", role: "status", "aria-label": t("common.loading") });

export function modal({ title, body, actions = [] }) {
    const dialog = h("dialog", { class: "modal app-dialog", "aria-labelledby": "modal-title" },
        h("h2", { id: "modal-title" }, title), body, h("div", { class: "modal__actions" }, actions));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    return { dialog, close: () => dialog.close() };
}

/** Resolves true on confirm, false on cancel/Escape. Use only before deleting or replacing data. */
export function confirmDialog({ title, message, confirmLabel = t("common.confirm"), danger = false }) {
    return new Promise((resolve) => {
        let answer = false;
        const m = modal({
            title, body: h("p", {}, message),
            actions: [
                button({ label: t("common.cancel"), onClick: () => m.close() }),
                button({ label: confirmLabel, variant: danger ? "danger" : "primary", onClick: () => { answer = true; m.close(); } })
            ]
        });
        m.dialog.addEventListener("close", () => resolve(answer));
    });
}

let toastHost;
export function toast(message, kind = "info", action = null) {
    toastHost ??= document.body.appendChild(h("div", { class: "toasts", role: "status", "aria-live": "polite" }));
    const el = toastHost.appendChild(h("div", { class: `toast${kind === "error" ? " toast--error" : ""}` }, message,
        action && h("button", { class: "btn btn--ghost", type: "button", onClick: () => { action.onClick(); el.remove(); } }, action.label)));
    if (!action) setTimeout(() => el.remove(), kind === "error" ? 6000 : 2800);
}

export const controlOf = (wrapper) => wrapper.querySelector("input,textarea,select");
export function setFieldError(wrapper, code) {
    wrapper.querySelector(".field__error")?.remove();
    if (code) wrapper.append(h("div", { class: "field__error", role: "alert" }, t(`error.${code}`)));
}
export const notifyDataChanged = () => dispatchEvent(new CustomEvent("data-changed"));
