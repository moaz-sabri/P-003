import { h } from "../foundation/ui/dom.js";
import { t } from "../i18n.js";
import { button, badge, modal, confirmDialog, toast, notifyDataChanged } from "./components.js";
import { cardFront, cardBack } from "./card-view.js";
import { openCardForm } from "./card-form.js";
import { exportData } from "./data-actions.js";
import { cardStatsView } from "./stats-view.js";

export async function openCardDetails(ctx, cardId) {
    const { repos, services } = ctx;
    const d = await services.cards.details(cardId);
    if (!d) return;
    const logs = (await repos.reviews.listLogsByCard(cardId)).sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at));
    const { card } = d;
    const cardStats = await services.stats.forCard(cardId);
    const done = (msg) => { m.close(); toast(msg); notifyDataChanged(); };

    const history = logs.length
        ? h("ul", { class: "plain" }, logs.slice(0, 30).map((l) => h("li", {}, `${l.local_date} — `, badge(t(`cards.result.${l.result}`), l.result === "know" ? "success" : "danger"))))
        : h("p", { class: "muted" }, t("cards.noReviews"));

    const m = modal({
        title: t("cards.details"),
        body: h("div", { class: "stack" },
            cardFront(card, d.category?.name), h("hr"), cardBack(card),
            d.tags.length > 0 && h("div", { class: "inline-row" }, d.tags.map((x) => badge(x.name))),
            d.collections.length > 0 && h("div", { class: "inline-row" }, d.collections.map((c) => badge(`${c.icon ?? ""} ${c.name}`))),
            card.archived_at && badge(t("collections.archivedBadge")),
            h("h3", {}, t("nav.statistics")), cardStatsView(cardStats),
            h("h3", {}, t("cards.reviewHistory")), history),
        actions: [
            button({ label: t("common.close"), onClick: () => m.close() }),
            button({ label: t("common.edit"), onClick: () => { m.close(); openCardForm(ctx, { card }); } }),
            button({ label: `${t("data.export")} JSON`, onClick: () => exportData(ctx, "card", { cardId: card.id }) }),
            button({ label: `${t("data.export")} CSV`, onClick: () => exportData(ctx, "card", { format: "csv", cardId: card.id }) }),
            button({ label: t("cards.duplicate"), onClick: async () => { await services.cards.duplicate(card.id, t("cards.copySuffix")); done(t("cards.duplicatedDone")); } }),
            button({ label: card.archived_at ? t("cards.restore") : t("cards.archive"), onClick: async () => { await services.cards.setArchived(card.id, !card.archived_at); done(card.archived_at ? t("cards.restoredDone") : t("cards.archivedDone")); } }),
            button({ label: t("common.delete"), variant: "danger", onClick: async () => {
                if (await confirmDialog({ title: t("cards.confirmDelete.title"), message: t("cards.confirmDelete.text"), confirmLabel: t("common.delete"), danger: true })) {
                    await services.cards.remove(card.id); done(t("cards.deleted"));
                }
            } })
        ]
    });
}
