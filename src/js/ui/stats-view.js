import { h } from "../foundation/ui/dom.js";
import { t, getLocale } from "../i18n.js";
import { card } from "./components.js";

export const fmtPercent = (v) => (v == null ? "—" : `${Math.round(v)}%`);
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(getLocale()) : "—");

export const statTile = (value, label) => card(h("div", { class: "stat" }, h("div", { class: "stat__value" }, value), h("div", { class: "stat__label" }, label)));

/** Compact block of per-card statistics (card details). */
export function cardStatsView(s) {
    const cell = (label, value) => h("div", { class: "kv" }, h("div", { class: "muted" }, label), h("div", {}, value));
    if (!s.total) return h("p", { class: "muted" }, t("cards.noReviews"));
    return h("div", { class: "grid statgrid" },
        cell(t("stats.totalReviews"), s.total), cell(t("review.know"), s.know), cell(t("review.dontKnow"), s.dontKnow),
        cell(t("stats.successRate"), fmtPercent(s.successRate)), cell(t("stats.reviewDays"), s.reviewDays),
        cell(t("stats.firstReviewed"), fmtDate(s.firstReviewedAt)), cell(t("stats.lastReviewed"), fmtDate(s.lastReviewedAt)),
        cell(t("stats.lastResult"), t(`cards.result.${s.lastResult}`)), cell(t("stats.streak"), s.streak));
}
