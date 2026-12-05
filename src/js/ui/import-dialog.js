import { h } from "../foundation/ui/dom.js";
import { t, setLocale, LOCALES } from "../i18n.js";
import { button, modal, confirmDialog, toast, notifyDataChanged } from "./components.js";
import { LIMITS } from "../services/package.js";
import { applyTheme } from "../theme.js";
import { exportData } from "./data-actions.js";

const errText = (e) => `${e.path}: ${t(`import.err.${e.code}`) === `import.err.${e.code}` ? e.code : t(`import.err.${e.code}`)}`;

/** Reads the file, shows what it contains, and only writes after the user picks a mode and confirms. */
export async function openImportDialog(ctx, file) {
    const svc = ctx.services.backup;
    const tooBig = file.size > Math.max(LIMITS.maxJsonBytes, LIMITS.maxCsvBytes);
    const analysis = await svc.analyze({ text: tooBig ? "" : await file.text(), name: file.name, size: file.size });

    if (analysis.errors.length) {
        const m = modal({ title: t("data.cantImport"), body: h("ul", { class: "plain stack" }, analysis.errors.slice(0, 15).map((e) => h("li", { class: "field__error" }, errText(e)))),
            actions: [button({ label: t("common.close"), onClick: () => m.close() })] });
        return;
    }
    const s = analysis.summary;
    let mode = analysis.allowedModes[0], policy = "keep", backupFirst = true;
    const dynamic = h("div", { class: "stack" });
    const radios = (name, options, current, onPick) => options.map(([value, label]) =>
        h("label", { class: "check" }, h("input", { type: "radio", name, checked: value === current, onChange: () => { onPick(value); paint(); } }), label));

    function paint() {
        dynamic.replaceChildren(
            analysis.allowedModes.length > 1 && h("div", { class: "stack" }, h("h3", {}, t("data.mode")),
                radios("mode", analysis.allowedModes.map((x) => [x, t(`data.mode.${x}`)]), mode, (v) => { mode = v; })),
            mode === "replace" && h("div", { class: "stack" }, h("p", { class: "field__error", role: "alert" }, t("data.replaceWarn")),
                h("label", { class: "check" }, h("input", { type: "checkbox", checked: backupFirst, onChange: (e) => { backupFirst = e.target.checked; } }), t("data.replaceBackupFirst"))),
            mode !== "replace" && s.cards.duplicates > 0 && h("div", { class: "stack" }, h("h3", {}, t("data.dupPolicy")),
                radios("dup", [["keep", t("data.dup.keep")], ["skip", t("data.dup.skip")]], policy, (v) => { policy = v; })));
    }

    const lines = [
        h("p", {}, h("strong", {}, t(`data.kind.${analysis.kind}`))),
        h("p", {}, t("data.sum.cards", { total: s.cards.total, existing: s.cards.existing, dup: s.cards.duplicates })),
        s.collections && h("p", {}, t("data.sum.collections", { total: s.collections.total, existing: s.collections.existing ?? 0 })),
        s.logs && s.logs.total > 0 && h("p", {}, t("data.sum.logs", { total: s.logs.total, conflicts: s.logs.conflicts })),
        s.invalidRows > 0 && h("p", { class: "field__error" }, t("data.sum.invalid", { count: s.invalidRows })),
        analysis.duplicates?.length > 0 && h("details", { class: "more" }, h("summary", {}, t("data.dupTitle")),
            h("ul", { class: "plain" }, analysis.duplicates.slice(0, 10).map((d) => h("li", { dir: "auto" }, `${d.title} ≈ ${d.existing}`)))),
        analysis.warnings.length > 0 && h("details", { class: "more" }, h("summary", {}, `${t("data.warnings")} (${analysis.warnings.length})`),
            h("ul", { class: "plain" }, analysis.warnings.slice(0, 15).map((w) => h("li", {}, errText(w)))))
    ];

    let m;
    const run = async () => {
        if (mode === "replace") {
            if (!(await confirmDialog({ title: t("data.replaceConfirm"), message: `${t("data.replaceWarn")} ${t("data.replaceConfirmText")}`, confirmLabel: t("data.mode.replace"), danger: true }))) return;
            if (backupFirst && !(await exportData(ctx, "backup"))) return; // never replace after a failed safety backup
        }
        try {
            const r = await svc.run(analysis, { mode, duplicates: policy, confirmReplace: mode === "replace" });
            m.close(); notifyDataChanged();
            const [theme, locale] = await Promise.all([ctx.repos.settings.get("theme", "system"), ctx.repos.settings.get("locale", null)]);
            applyTheme(theme); if (locale && locale in LOCALES) setLocale(locale);
            toast(`${t("data.done")} — ${t("data.result", { added: r.cardsAdded, updated: r.cardsUpdated ?? 0, skipped: r.cardsSkipped, collections: r.collectionsAdded, logs: r.logsAdded ?? 0 })}`);
        } catch (e) { console.error(e); toast(t("data.failed"), "error"); }
    };
    paint();
    m = modal({ title: t("data.importTitle"), body: h("div", { class: "stack" }, lines, dynamic),
        actions: [button({ label: t("common.cancel"), onClick: () => m.close() }), button({ label: t("data.run"), variant: mode === "replace" ? "danger" : "primary", onClick: run })] });
}
