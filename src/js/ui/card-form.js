import { h } from "../foundation/ui/dom.js";
import { t } from "../i18n.js";
import { button, inputField, textareaField, controlOf, setFieldError, modal, toast, notifyDataChanged, card as surface } from "./components.js";
import { cardFront, cardBack } from "./card-view.js";
import { DuplicateCardError, FieldValidationError } from "../domain/errors.js";
import { openCardDetails } from "./card-details.js";

/** One form for quick add and full edit: title + meaning first, everything else folded away. */
export async function openCardForm(ctx, { card = null, onSaved } = {}) {
    const { repos, services } = ctx;
    const [collections, categories, details] = await Promise.all([services.collections.list(), repos.categories.list(), card ? services.cards.details(card.id) : null]);
    const cur = details?.card ?? {};

    const f = {
        title: inputField(t("cards.field.title"), { value: cur.title ?? "", maxlength: 200, autocomplete: "off", dir: "auto" }),
        meaning: textareaField(t("cards.field.meaning"), { value: cur.meaning ?? "", rows: 2, dir: "auto" }),
        description: textareaField(t("cards.field.description"), { value: cur.description ?? "", rows: 3, dir: "auto" }),
        example: textareaField(t("cards.field.example"), { value: cur.example ?? "", rows: 2, dir: "auto" }),
        pronunciation: inputField(t("cards.field.pronunciation"), { value: cur.pronunciation ?? "", dir: "auto" }),
        language: inputField(t("cards.field.language"), { value: cur.language ?? "", list: "dl-langs" }),
        category: inputField(t("cards.field.category"), { value: details?.category?.name ?? "", list: "dl-cats" }),
        tags: inputField(t("cards.field.tags"), { value: (details?.tags ?? []).map((x) => x.name).join(", ") }, { hint: t("cards.field.tagsHint") }),
        notes: textareaField(t("cards.field.notes"), { value: cur.notes ?? "", rows: 2, dir: "auto" })
    };
    const langs = [...new Set((await repos.cards.list()).map((c) => c.language).filter(Boolean))];
    const datalists = [
        h("datalist", { id: "dl-langs" }, langs.map((l) => h("option", { value: l }))),
        h("datalist", { id: "dl-cats" }, categories.map((c) => h("option", { value: c.name })))
    ];

    const customRows = h("div", { class: "stack" });
    const addCustom = (label = "", value = "") => {
        const l = h("input", { class: "input", value: label, placeholder: t("cards.custom.label"), maxlength: 60, "aria-label": t("cards.custom.label") });
        const v = h("input", { class: "input", value: value, placeholder: t("cards.custom.value"), dir: "auto", "aria-label": t("cards.custom.value") });
        const row = h("div", { class: "inline-row inline-row--fields" }, l, v, button({ label: "✕", variant: "ghost", onClick: () => row.remove() }));
        row.get = () => ({ label: l.value, value: v.value });
        customRows.append(row);
    };
    (cur.custom_fields ?? []).forEach((x) => addCustom(x.label, x.value));

    const selected = new Set((details?.collections ?? []).map((c) => c.id));
    const colBoxes = collections.filter((c) => !c.archived_at || selected.has(c.id)).map((c) => {
        const box = h("input", { type: "checkbox", checked: selected.has(c.id) });
        box.dataset.id = c.id;
        return h("label", { class: "check" }, box, `${c.icon ?? ""} ${c.name}`);
    });
    const fav = h("input", { type: "checkbox", checked: Boolean(cur.is_favorite) });

    const read = () => ({
        title: controlOf(f.title).value, meaning: controlOf(f.meaning).value, description: controlOf(f.description).value,
        example: controlOf(f.example).value, pronunciation: controlOf(f.pronunciation).value, language: controlOf(f.language).value,
        category: controlOf(f.category).value, notes: controlOf(f.notes).value, is_favorite: fav.checked,
        tags: controlOf(f.tags).value.split(/[,،]/u), custom_fields: [...customRows.children].map((r) => r.get()),
        collectionIds: colBoxes.map((l) => l.querySelector("input")).filter((b) => b.checked).map((b) => b.dataset.id)
    });

    const previewBox = h("div", { class: "stack" });
    const previewBtn = button({ label: t("cards.preview"), variant: "ghost", onClick: () => {
        if (previewBox.childElementCount) { previewBox.replaceChildren(); return; }
        const d = read();
        const back = h("div", { hidden: true }, cardBack({ ...d }));
        const reveal = button({ label: t("cards.preview.back"), onClick: () => { back.hidden = false; reveal.hidden = true; } });
        previewBox.append(surface(cardFront(d, d.category), reveal, back));
    } });

    let m;
    async function submit(allowDuplicate = false) {
        Object.values(f).forEach((w) => setFieldError(w, null));
        try {
            const data = read();
            const saved = card ? await services.cards.update(card.id, data, { allowDuplicate }) : await services.cards.create(data, { allowDuplicate });
            m.close(); toast(t("cards.saved")); notifyDataChanged(); onSaved?.(saved);
        } catch (e) {
            if (e instanceof FieldValidationError) {
                for (const [k, code] of Object.entries(e.fields)) { if (f[k]) setFieldError(f[k], code); }
                if (e.fields.custom_fields || e.fields.tags) toast(t(`error.${e.fields.custom_fields ?? e.fields.tags}`), "error");
                const first = Object.keys(e.fields).find((k) => f[k]);
                if (first) controlOf(f[first]).focus();
            } else if (e instanceof DuplicateCardError) askDuplicate(e.duplicates);
            else { console.error(e); toast(t("error.generic"), "error"); }
        }
    }
    function askDuplicate(dups) {
        const d = modal({
            title: t("cards.dup.title"),
            body: h("div", { class: "stack" }, h("p", {}, t("cards.dup.text")), dups.map((c) => h("div", { class: "card" }, h("strong", { dir: "auto" }, c.title), h("div", { class: "muted", dir: "auto" }, c.meaning)))),
            actions: [
                button({ label: t("cards.dup.cancel"), onClick: () => d.close() }),
                button({ label: t("cards.dup.open"), onClick: () => { d.close(); m.close(); openCardDetails(ctx, dups[0].id); } }),
                button({ label: t("cards.dup.keepBoth"), variant: "primary", onClick: () => { d.close(); submit(true); } })
            ]
        });
    }

    const more = h("details", { class: "more", open: Boolean(card && (cur.description || cur.example || cur.notes || cur.pronunciation || cur.language || details?.tags.length || cur.custom_fields?.length)) },
        h("summary", {}, t("cards.moreFields")),
        h("div", { class: "stack" }, f.description, f.example, f.pronunciation,
            h("div", { class: "grid" }, f.language, f.category), f.tags, f.notes,
            h("div", { class: "stack" }, h("h3", {}, t("cards.custom")), customRows, button({ label: t("cards.custom.add"), onClick: () => addCustom() })),
            collections.length > 0 && h("div", { class: "stack" }, h("h3", {}, t("cards.field.collections")), colBoxes),
            h("label", { class: "check" }, fav, t("cards.field.favorite"))));

    const form = h("form", { class: "stack", novalidate: true, onSubmit: (e) => { e.preventDefault(); submit(); } },
        f.title, f.meaning, more, previewBox, ...datalists,
        h("div", { class: "modal__actions" }, previewBtn, button({ label: t("common.cancel"), onClick: () => m.close() }), button({ label: t("common.save"), variant: "primary", type: "submit" })));
    m = modal({ title: card ? t("cards.edit") : t("cards.add"), body: form, actions: [] });
    controlOf(f.title).focus();
}
