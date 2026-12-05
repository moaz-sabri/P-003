import { h } from "../../foundation/ui/dom.js";
import { t } from "../../i18n.js";
import { button, card, emptyState } from "../components.js";
import { statTile, fmtDate } from "../stats-view.js";

export async function renderDashboard(ctx) {
    const d = await ctx.services.stats.dashboard();
    const go = (hash) => () => { location.hash = hash; };
    const last = d.last
        ? h("p", {}, h("strong", { dir: "auto" }, d.last.card?.title ?? "—"), " · ", t(`cards.result.${d.last.log.result}`), " · ", fmtDate(d.last.log.reviewed_at))
        : h("p", { class: "muted" }, t("dashboard.noActivity"));
    return h("div", { class: "stack" },
        h("div", { class: "page-head" }, h("h1", {}, t("nav.dashboard")),
            h("div", { class: "inline-row" }, button({ label: t("dashboard.startReview"), variant: "primary", onClick: go("#/review") }), button({ label: t("dashboard.addCard"), onClick: ctx.quickAdd }))),
        d.totalCards === 0
            ? card(emptyState({ title: t("dashboard.emptyTitle"), text: t("dashboard.emptyText") }))
            : [
                h("div", { class: "grid" }, statTile(d.totalCards, t("dashboard.totalCards")), statTile(d.totalCollections, t("dashboard.totalCollections")),
                    statTile(d.reviewedToday, t("dashboard.reviewedToday")), statTile(d.remaining, t("dashboard.remaining"))),
                card(h("div", { class: "stack" }, h("div", { class: "page-head" }, h("h2", {}, t("dashboard.progress")), h("strong", {}, `${d.percent}%`)),
                    h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": d.percent }, h("div", { class: "progress__bar", style: { width: `${d.percent}%` } })),
                    h("div", { class: "inline-row" }, h("span", { class: "badge badge--success" }, `${t("review.know")}: ${d.know}`), h("span", { class: "badge badge--danger" }, `${t("review.dontKnow")}: ${d.dontKnow}`)))),
                h("div", { class: "grid grid--wide" },
                    card(h("h2", {}, t("dashboard.lastActivity")), last),
                    card(h("h2", {}, t("dashboard.mostActive")), d.topCollections.length
                        ? h("ul", { class: "plain" }, d.topCollections.map((x) => h("li", {}, h("a", { href: `#/collections/${encodeURIComponent(x.collection.id)}`, dir: "auto" }, `${x.collection.icon ?? ""} ${x.collection.name}`), " — ", t("stats.reviewsCount", { count: x.reviews }))))
                        : h("p", { class: "muted" }, t("dashboard.noActivity"))))
            ]);
}
