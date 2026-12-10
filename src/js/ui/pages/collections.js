import { h } from "../../foundation/ui/dom.js";
import { t } from "../../i18n.js";
import { button, card, emptyState, inputField, textareaField, selectField, controlOf, setFieldError, modal, confirmDialog, toast, badge, notifyDataChanged } from "../components.js";
import { COLLECTION_COLORS, COLLECTION_ICONS } from "../../services/collections.js";
import { FieldValidationError } from "../../domain/errors.js";
import { openCardDetails } from "../card-details.js";
import { exportData } from "../data-actions.js";
import { activityChart } from "../charts.js";
import { statTile, fmtPercent } from "../stats-view.js";

export function openCollectionForm(ctx, { collection = null, onSaved } = {}) {
    const cur = collection ?? {};
    const name = inputField(t("collections.name"), { value: cur.name ?? "", maxlength: 80, dir: "auto" });
    const desc = textareaField(t("collections.description"), { value: cur.description ?? "", rows: 2, dir: "auto" });
    const color = selectField(t("collections.color"), [["", "—"], ...COLLECTION_COLORS.map((c) => [c, c])], cur.color ?? "");
    const icon = selectField(t("collections.icon"), [["", "—"], ...COLLECTION_ICONS.map((c) => [c, c])], cur.icon ?? "");
    let m;
    const form = h("form", { class: "stack", novalidate: true, onSubmit: async (e) => {
        e.preventDefault();
        [name, desc].forEach((w) => setFieldError(w, null));
        const data = { name: controlOf(name).value, description: controlOf(desc).value, color: controlOf(color).value, icon: controlOf(icon).value };
        try {
            const saved = collection ? await ctx.services.collections.update(collection.id, data) : await ctx.services.collections.create(data);
            m.close(); toast(t("collections.saved")); notifyDataChanged(); onSaved?.(saved);
        } catch (err) {
            if (err instanceof FieldValidationError) { if (err.fields.name) setFieldError(name, err.fields.name); if (err.fields.description) setFieldError(desc, err.fields.description); }
            else { console.error(err); toast(t("error.generic"), "error"); }
        }
    } }, name, desc, h("div", { class: "grid" }, color, icon),
        h("div", { class: "modal__actions" }, button({ label: t("common.cancel"), onClick: () => m.close() }), button({ label: t("common.save"), variant: "primary", type: "submit" })));
    m = modal({ title: collection ? t("collections.edit") : t("collections.new"), body: form, actions: [] });
    controlOf(name).focus();
}

async function openAddCards(ctx, collection) {
    const [cards, linked] = await Promise.all([ctx.repos.cards.listActive(), ctx.services.collections.cardIds(collection.id)]);
    const free = cards.filter((c) => !linked.includes(c.id)).sort((a, b) => a.title.localeCompare(b.title));
    const boxes = free.map((c) => { const b = h("input", { type: "checkbox" }); b.dataset.id = c.id; return h("label", { class: "check", dir: "auto" }, b, `${c.title} — ${c.meaning}`); });
    let m;
    m = modal({
        title: t("collections.addCards"),
        body: free.length ? h("div", { class: "stack scroll" }, boxes) : h("p", { class: "muted" }, t("collections.noCardsToAdd")),
        actions: [button({ label: t("common.cancel"), onClick: () => m.close() }),
            free.length > 0 && button({ label: t("common.save"), variant: "primary", onClick: async () => {
                const ids = boxes.map((l) => l.querySelector("input")).filter((b) => b.checked).map((b) => b.dataset.id);
                if (ids.length) await ctx.services.collections.addCards(collection.id, ids);
                m.close(); notifyDataChanged();
            } })]
    });
}

async function renderDetail(ctx, id) {
    const col = await ctx.services.collections.get(id).catch((error) => {
        console.warn("[collections] cannot load collection", id, error);
        return null;
    });
    if (!col) { location.hash = "#/collections"; return h("div"); }
    const cards = await ctx.repos.cards.getMany(await ctx.services.collections.cardIds(id));
    const rows = cards.sort((a, b) => a.title.localeCompare(b.title)).map((c) => h("div", { class: "listrow" },
        h("button", { class: "rowmain", type: "button", onClick: () => openCardDetails(ctx, c.id) }, h("span", { class: "rowmain__title", dir: "auto" }, c.title), h("span", { class: "muted", dir: "auto" }, c.meaning)),
        c.archived_at && badge(t("collections.archivedBadge")),
        button({ label: t("common.remove"), variant: "ghost", onClick: async () => { await ctx.services.collections.removeCards(id, [c.id]); notifyDataChanged(); } })));
    const cs = await ctx.services.stats.forCollection(id);
    const go = (msg) => { toast(msg); location.hash = "#/collections"; notifyDataChanged(); };
    return h("div", { class: "stack" },
        h("div", { class: "page-head" }, h("h1", {}, `${col.icon ?? ""} ${col.name}`),
            h("div", { class: "inline-row" },
                button({ label: t("collections.addCards"), variant: "primary", onClick: () => openAddCards(ctx, col) }),
                button({ label: t("common.edit"), onClick: () => openCollectionForm(ctx, { collection: col }) }),
                button({ label: `${t("data.export")} JSON`, onClick: () => exportData(ctx, "collection", { collectionId: id }) }),
                button({ label: `${t("data.export")} CSV`, onClick: () => exportData(ctx, "collection", { format: "csv", collectionId: id }) }),
                button({ label: t("cards.duplicate"), onClick: async () => { await ctx.services.collections.duplicate(id, t("cards.copySuffix")); go(t("collections.duplicated")); } }),
                button({ label: col.archived_at ? t("cards.restore") : t("cards.archive"), onClick: async () => { await ctx.services.collections.setArchived(id, !col.archived_at); notifyDataChanged(); } }),
                button({ label: t("common.delete"), variant: "danger", onClick: async () => {
                    if (await confirmDialog({ title: t("collections.confirmDelete.title"), message: t("collections.confirmDelete.text"), confirmLabel: t("common.delete"), danger: true })) { await ctx.services.collections.remove(id); go(t("collections.deleted")); }
                } }))),
        col.description && h("p", { class: "muted", dir: "auto" }, col.description),
        h("a", { href: "#/collections" }, `← ${t("common.back")}`),
        h("div", { class: "grid" }, statTile(cs.totalCards, t("stats.totalCards")), statTile(cs.activeCards, t("stats.activeCards")), statTile(cs.total, t("stats.totalReviews")),
            statTile(cs.know, t("review.know")), statTile(cs.dontKnow, t("review.dontKnow")), statTile(fmtPercent(cs.successRate), t("stats.successRate"))),
        cs.total > 0 && card(h("div", { class: "stack" }, activityChart(t("stats.daily"), cs.daily), activityChart(t("stats.weekly"), cs.weekly), activityChart(t("stats.monthly"), cs.monthly))),
        cards.length ? h("div", { class: "card list" }, rows) : card(emptyState({ title: t("collections.emptyCollection") })));
}

export async function renderCollections(ctx) {
    if (ctx.params[0]) return renderDetail(ctx, ctx.params[0]);
    const cols = await ctx.services.collections.list();
    const tile = (c) => {
        const a = h("a", { class: "tile", href: `#/collections/${encodeURIComponent(c.id)}` },
            h("span", { class: "tile__icon", "aria-hidden": "true" }, c.icon ?? "🗂️"),
            h("span", { class: "tile__name", dir: "auto" }, c.name),
            h("span", { class: "muted" }, t("cards.count", { count: c.cardCount })),
            c.archived_at && badge(t("collections.archivedBadge")));
        if (c.color) a.style.setProperty("border-inline-start", `4px solid ${c.color}`);
        return a;
    };
    return h("div", { class: "stack" },
        h("div", { class: "page-head" }, h("h1", {}, t("nav.collections")), button({ label: t("collections.new"), variant: "primary", onClick: () => openCollectionForm(ctx) })),
        cols.length ? h("div", { class: "grid" }, cols.map(tile)) : card(emptyState({ title: t("collections.empty.title"), text: t("collections.empty.text"), action: button({ label: t("collections.new"), variant: "primary", onClick: () => openCollectionForm(ctx) }) })));
}
