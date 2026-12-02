import { h } from "../ui/dom.js";
import { t } from "../i18n/index.js";
import { card, emptyState } from "../ui/components.js";
import { activityChart } from "../ui/charts.js";
import { statTile, fmtPercent } from "../ui/stats-view.js";
import { openCardDetails } from "../ui/card-details.js";

export async function renderStatistics(ctx) {
    const [g, rows, hard] = await Promise.all([ctx.services.stats.global(), ctx.services.stats.byCollection(), ctx.services.stats.difficult(10)]);
    const table = rows.length ? h("div", { class: "tablewrap" }, h("table", { class: "table" },
        h("thead", {}, h("tr", {}, [t("collections.name"), t("stats.activeCards"), t("stats.totalReviews"), t("review.know"), t("review.dontKnow"), t("stats.successRate")].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, rows.map((r) => h("tr", {}, h("th", { scope: "row", dir: "auto" }, h("a", { href: `#/collections/${encodeURIComponent(r.collection.id)}` }, `${r.collection.icon ?? ""} ${r.collection.name}`)),
            h("td", {}, r.cards), h("td", {}, r.total), h("td", {}, r.know), h("td", {}, r.dontKnow), h("td", {}, fmtPercent(r.successRate))))))) : null;
    return h("div", { class: "stack" }, h("h1", {}, t("nav.statistics")),
        g.totalCards === 0 && g.total === 0 ? card(emptyState({ title: t("stats.noData"), text: t("dashboard.emptyText") })) : [
            h("div", { class: "grid" }, statTile(g.totalCards, t("stats.totalCards")), statTile(g.totalCollections, t("dashboard.totalCollections")),
                statTile(g.reviewsToday, t("stats.reviewsToday")), statTile(g.remainingToday, t("stats.remainingToday")),
                statTile(g.total, t("stats.totalReviews")), statTile(fmtPercent(g.successRate), t("stats.successRate")), statTile(g.activeDays, t("stats.activeDays"))),
            card(activityChart(t("stats.daily"), g.daily)), card(activityChart(t("stats.weekly"), g.weekly)), card(activityChart(t("stats.monthly"), g.monthly)),
            table && card(h("h2", {}, t("stats.byCollection")), table),
            card(h("h2", {}, t("stats.difficult")), h("p", { class: "muted" }, t("stats.difficultHint")),
                hard.length ? h("div", { class: "list" }, hard.map(({ card: c, stats }) => h("div", { class: "listrow" },
                    h("button", { class: "rowmain", type: "button", onClick: () => openCardDetails(ctx, c.id) }, h("span", { class: "rowmain__title", dir: "auto" }, c.title), h("span", { class: "muted", dir: "auto" }, c.meaning)),
                    h("span", { class: "badge badge--danger" }, `${t("review.dontKnow")}: ${stats.dontKnow}`), h("span", { class: "badge" }, fmtPercent(stats.successRate)))))
                    : h("p", { class: "muted" }, t("stats.difficultEmpty")))
        ]);
}
