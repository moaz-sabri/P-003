import { h } from "../ui/dom.js";
import { t } from "../i18n/index.js";
import { button, card, emptyState, searchField, selectField, controlOf, badge, toast, notifyDataChanged } from "../ui/components.js";
import { filterCards } from "../core/search.js";
import { openCardForm } from "../ui/card-form.js";
import { openCardDetails } from "../ui/card-details.js";

const PAGE = 50;
// Filter state survives re-renders (e.g. after saving) but never touches review data.
const state = { text: "", sort: "newest", status: "active", collectionId: "", language: "", categoryId: "", tagId: "", favoriteOnly: false, rate: "", addedFrom: "", addedTo: "", reviewedFrom: "", reviewedTo: "", limit: PAGE };

export async function renderCards(ctx) {
    let cat = await ctx.services.cards.catalog();
    const list = h("div", { class: "stack" });
    const withAll = (items) => [["", t("common.all")], ...items];

    const search = searchField({ value: state.text, placeholder: t("cards.search"), "aria-label": t("cards.search"), onInput: (e) => { state.text = e.target.value; state.limit = PAGE; paint(); } });
    const sel = (key, label, items) => selectField(label, withAll(items), state[key], { onChange: (e) => { state[key] = e.target.value; state.limit = PAGE; paint(); } });
    const langs = [...new Set(cat.cards.map((c) => c.language).filter(Boolean))].map((l) => [l, l]);
    const filters = h("div", { class: "grid filters" },
        selectField(t("cards.filter.sort"), [["newest", t("cards.sort.newest")], ["oldest", t("cards.sort.oldest")], ["alpha", t("cards.sort.alpha")], ["mostReviewed", t("cards.sort.mostReviewed")], ["leastReviewed", t("cards.sort.leastReviewed")], ["lastReviewed", t("cards.sort.lastReviewed")], ["leastKnown", t("cards.sort.leastKnown")], ["difficult", t("cards.sort.difficult")]], state.sort, { onChange: (e) => { state.sort = e.target.value; paint(); } }),
        selectField(t("cards.filter.status"), [["active", t("cards.status.active")], ["archived", t("cards.status.archived")], ["all", t("cards.status.all")]], state.status, { onChange: (e) => { state.status = e.target.value; state.limit = PAGE; paint(); } }),
        sel("collectionId", t("cards.filter.collection"), cat.collections.map((c) => [c.id, c.name])),
        sel("language", t("cards.filter.language"), langs),
        sel("categoryId", t("cards.filter.category"), cat.categories.map((c) => [c.id, c.name])),
        sel("tagId", t("cards.filter.tag"), cat.tags.map((x) => [x.id, x.name])),
        sel("rate", t("cards.filter.rate"), [["unreviewed", t("cards.rate.unreviewed")], ["low", t("cards.rate.low")], ["mid", t("cards.rate.mid")], ["high", t("cards.rate.high")]]));
    const dateField = (key, label) => h("div", { class: "field" }, h("label", {}, label),
        h("input", { class: "input", type: "date", value: state[key], onChange: (e) => { state[key] = e.target.value; state.limit = PAGE; paint(); } }));
    const dates = h("details", { class: "more", open: Boolean(state.addedFrom || state.addedTo || state.reviewedFrom || state.reviewedTo) }, h("summary", {}, t("cards.filter.more")),
        h("div", { class: "grid" }, dateField("addedFrom", t("cards.filter.addedFrom")), dateField("addedTo", t("cards.filter.addedTo")),
            dateField("reviewedFrom", t("cards.filter.reviewedFrom")), dateField("reviewedTo", t("cards.filter.reviewedTo"))));
    const favBox = h("input", { type: "checkbox", checked: state.favoriteOnly, onChange: (e) => { state.favoriteOnly = e.target.checked; paint(); } });

    function row(c) {
        const star = button({ label: c.is_favorite ? "★" : "☆", variant: "ghost", onClick: async (e) => { e.stopPropagation(); await ctx.services.cards.toggleFavorite(c.id); notifyDataChanged(); } });
        star.setAttribute("aria-label", t("cards.field.favorite"));
        star.setAttribute("aria-pressed", String(Boolean(c.is_favorite)));
        const open = h("button", { class: "rowmain", type: "button", onClick: () => openCardDetails(ctx, c.id) },
            h("span", { class: "rowmain__title", dir: "auto" }, c.title), h("span", { class: "muted", dir: "auto" }, c.meaning));
        return h("div", { class: "listrow" }, open, c.language && badge(c.language), c.archived_at && badge(t("collections.archivedBadge")), star,
            button({ label: t("common.edit"), variant: "ghost", onClick: () => openCardForm(ctx, { card: c }) }));
    }

    function paint() {
        const results = filterCards(cat, state);
        if (cat.cards.length === 0) { list.replaceChildren(card(emptyState({ title: t("cards.empty.title"), text: t("cards.empty.text"), action: button({ label: t("cards.add"), variant: "primary", onClick: () => openCardForm(ctx) }) }))); return; }
        if (results.length === 0) { list.replaceChildren(card(emptyState({ title: t("cards.noResults") }))); return; }
        list.replaceChildren(
            h("div", { class: "muted", role: "status" }, t("cards.count", { count: results.length })),
            h("div", { class: "card list" }, results.slice(0, state.limit).map(row)),
            results.length > state.limit && button({ label: t("common.showMore"), onClick: () => { state.limit += PAGE; paint(); } }));
    }
    paint();

    return h("div", { class: "stack" },
        h("div", { class: "page-head" }, h("h1", {}, t("nav.cards")), button({ label: t("cards.add"), variant: "primary", onClick: () => openCardForm(ctx) })),
        h("div", { class: "stack" }, search, filters, dates, h("label", { class: "check" }, favBox, t("cards.favoritesOnly"))),
        list);
}
