import { h } from "../../foundation/ui/dom.js";
import { t, getLocale } from "../../i18n.js";
import { button, card, badge, emptyState, searchField, selectField, controlOf, modal, toast, notifyDataChanged } from "../components.js";
import { createLibraryService, localized } from "../../services/library.js";
import { normalizeText } from "../../domain/text.js";

const svc = (ctx) => (ctx.services.library ??= createLibraryService(ctx.repos));
const loc = () => (typeof getLocale === "function" ? getLocale() : "en");

async function openImport(ctx, pack, { preselect = null } = {}) {
    const lib = svc(ctx), full = await lib.getPack(pack), locale = loc();
    const selected = new Set(preselect ?? full.cards.map((c) => c.key));
    const plan = await lib.plan(full);
    const imported = new Set((await ctx.repos.cards.list()).map((c) => c.source_id).filter(Boolean));
    const similar = new Set(plan.similar.map((s) => s.key));
    const summary = h("p", { class: "muted" });
    const boxes = full.cards.map((c) => {
        const done = imported.has(`${full.ref}/${c.key}`);
        const b = h("input", { type: "checkbox", disabled: done });
        b.checked = !done && selected.has(c.key); b.dataset.key = c.key;
        b.addEventListener("change", update);
        return h("label", { class: "check", dir: "auto" }, b, `${c.title} — ${c.meaning}`, done && badge(t("library.imported")), similar.has(c.key) && !done && badge(t("library.similar"), "warn"));
    });
    const dup = selectField(t("library.duplicates"), [["skip", t("library.dup.skip")], ["keep", t("library.dup.keep")]], "skip");
    const keys = () => boxes.map((l) => l.querySelector("input")).filter((b) => b.checked).map((b) => b.dataset.key);
    function update() { summary.textContent = t("library.selected", { n: keys().length, total: full.cards.length }); okBtn.disabled = keys().length === 0; }
    let m;
    const okBtn = button({ label: t("library.import"), variant: "primary", onClick: async () => {
        okBtn.disabled = true;
        try {
            const r = await lib.importPack(full, { keys: keys(), duplicates: controlOf(dup).value, locale });
            m.close(); toast(t("library.done", { added: r.added, skipped: r.skipped + r.alreadyImported })); notifyDataChanged();
        } catch (e) { console.error(e); toast(t("error.generic"), "error"); okBtn.disabled = false; }
    } });
    m = modal({ title: localized(full.name, locale), body: h("div", { class: "stack" },
        h("p", { class: "muted", dir: "auto" }, localized(full.description, locale)), summary,
        plan.similar.length > 0 && dup, h("div", { class: "stack scroll" }, boxes)),
        actions: [button({ label: t("common.cancel"), onClick: () => m.close() }), okBtn] });
    update();
}

export async function renderLibrary(ctx) {
    const lib = svc(ctx), locale = loc();
    const { packs, errors } = await lib.listPacks();
    const q = searchField({ placeholder: t("library.search"), "aria-label": t("library.search") });
    const langs = [...new Set(packs.map((p) => p.language))], cats = [...new Set(packs.map((p) => p.category))];
    const lang = selectField(t("cards.filter.language"), [["", t("common.all")], ...langs.map((l) => [l, l])], "");
    const cat = selectField(t("library.category"), [["", t("common.all")], ...cats.map((c) => [c, c])], "");
    const list = h("div", { class: "grid" });
    const draw = () => {
        const text = normalizeText(q.value), L = controlOf(lang).value, C = controlOf(cat).value;
        const rows = packs.filter((p) => (!L || p.language === L) && (!C || p.category === C) &&
            (!text || normalizeText(`${localized(p.name, locale)} ${localized(p.description, locale)} ${p.category}`).includes(text)));
        list.replaceChildren(...(rows.length ? rows.map((p) => card(h("div", { class: "stack" },
            h("h3", { dir: "auto" }, localized(p.name, locale)),
            h("p", { class: "muted", dir: "auto" }, localized(p.description, locale)),
            h("div", { class: "inline-row" }, badge(p.category), badge(p.language), badge(t("library.count", { n: p.count })),
                p.imported && badge(t("library.imported"), "ok"), p.updateAvailable && badge(t("library.update"), "warn")),
            button({ label: p.imported ? (p.updateAvailable ? t("library.update") : t("library.addMore")) : t("library.view"), variant: "primary",
                onClick: () => openImport(ctx, p).catch((e) => { console.error(e); toast(t("library.error.load"), "error"); }) })))) : [emptyState({ title: t("library.empty") })]));
    };
    q.addEventListener("input", draw); controlOf(lang).addEventListener("change", draw); controlOf(cat).addEventListener("change", draw);
    draw();
    return h("div", { class: "stack" }, h("div", { class: "page-head" }, h("h1", {}, t("nav.library"))),
        h("p", { class: "muted" }, t("library.intro")),
        errors.length > 0 && card(h("p", {}, t("library.error.load"))),
        h("div", { class: "inline-row" }, q, lang, cat), list);
}
