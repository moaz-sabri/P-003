import { h } from "../../foundation/ui/dom.js";
import { t } from "../../i18n.js";
import { card, emptyState } from "../components.js";

export const renderSoon = (section) => () =>
    h("div", { class: "stack" }, h("h1", {}, t(`nav.${section}`)), card(emptyState({ title: t("soon.title"), text: t("soon.text") })));
