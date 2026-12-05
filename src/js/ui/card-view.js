import { h } from "../foundation/ui/dom.js";
import { t } from "../i18n.js";

/** Front/back as the review screen shows them (used by the form preview and details). */
export function cardFront(card, categoryName) {
    return h("div", { class: "cardface" },
        h("div", { class: "cardface__title", dir: "auto" }, card.title),
        (card.language || categoryName) && h("div", { class: "muted" }, [card.language, categoryName].filter(Boolean).join(" · ")));
}
export function cardBack(card) {
    const row = (label, value) => value ? h("div", { class: "kv" }, h("div", { class: "muted" }, label), h("div", { dir: "auto" }, value)) : null;
    return h("div", { class: "cardface" },
        h("div", { class: "cardface__meaning", dir: "auto" }, card.meaning),
        row(t("cards.field.pronunciation"), card.pronunciation),
        row(t("cards.field.description"), card.description),
        row(t("cards.field.example"), card.example),
        row(t("cards.field.notes"), card.notes),
        (card.custom_fields ?? []).map((f) => row(f.label, f.value)));
}
