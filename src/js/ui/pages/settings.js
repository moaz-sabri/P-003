import { h } from "../../foundation/ui/dom.js";
import { t, LOCALES, getLocale, setLocale } from "../../i18n.js";
import { card, selectField, toast, button, badge, notifyDataChanged } from "../components.js";
import { applyTheme } from "../../theme.js";
import { exportData } from "../data-actions.js";
import { openImportDialog } from "../import-dialog.js";
import { fmtDate } from "../stats-view.js";
import { accountCard } from "../account.js";

const fmtBytes = (n) => (n == null ? t("data.unknown") : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

async function storageInfo() {
    const s = globalThis.navigator?.storage;
    // Optional browser APIs: a refusal is shown as "unknown", not as an error.
    const [est, persisted] = await Promise.all([s?.estimate?.().catch(() => null), s?.persisted?.().catch(() => null)]);
    return { usage: est?.usage ?? null, persisted };
}

export async function renderSettings(ctx) {
    const { repos } = ctx;
    const [theme, lastBackup, info, cards, collections] = await Promise.all([
        repos.settings.get("theme", "system"), repos.settings.get("last_backup_at", null), storageInfo(), repos.cards.list(), repos.collections.list()]);

    const themeField = selectField(t("settings.theme"), [["system", t("settings.theme.system")], ["light", t("settings.theme.light")], ["dark", t("settings.theme.dark")]], theme, {
        onChange: async (e) => { applyTheme(e.target.value); await repos.settings.set("theme", e.target.value); toast(t("settings.saved")); }
    });
    const langField = selectField(t("settings.language"), Object.entries(LOCALES).map(([c, l]) => [c, l.name]), getLocale(), {
        onChange: async (e) => { await repos.settings.set("locale", e.target.value); setLocale(e.target.value); }
    });

    const kv = (label, value) => h("div", { class: "kv" }, h("div", { class: "muted" }, label), h("div", {}, value));
    const persist = info.persisted === false && navigator.storage?.persist
        ? button({ label: t("data.persist"), onClick: async (e) => { const ok = await navigator.storage.persist(); toast(ok ? t("data.persistOk") : t("data.persistNo"), ok ? "info" : "error"); if (ok) e.target.disabled = true; } }) : null;
    const file = h("input", { type: "file", accept: ".json,.csv,application/json,text/csv", class: "visually-hidden", id: "import-file",
        onChange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await openImportDialog(ctx, f).catch((err) => { console.error(err); toast(t("data.failed"), "error"); }); } });

    return h("div", { class: "stack" }, h("h1", {}, t("nav.settings")),
        card(h("h2", {}, t("settings.appearance")), h("div", { class: "stack" }, themeField, langField)),
        accountCard(ctx),
        card(h("h2", {}, t("data.health")), h("div", { class: "grid statgrid" },
            kv(t("data.lastBackup"), lastBackup ? fmtDate(lastBackup) : t("data.never")), kv(t("data.cardsCount"), cards.length), kv(t("data.collectionsCount"), collections.length),
            kv(t("data.size"), fmtBytes(info.usage)), kv(t("data.storage"), info.persisted == null ? t("data.unknown") : badge(info.persisted ? t("data.persistent") : t("data.notPersistent"), info.persisted ? "success" : undefined))),
            persist && h("div", {}, persist)),
        card(h("h2", {}, t("data.export")), h("div", { class: "stack" },
            h("div", { class: "inline-row" }, button({ label: t("data.backupNow"), variant: "primary", onClick: async () => { if (await exportData(ctx, "backup")) notifyDataChanged(); } }),
                button({ label: t("data.exportCardsJson"), onClick: () => exportData(ctx, "cards") }), button({ label: t("data.exportCardsCsv"), onClick: () => exportData(ctx, "cards", { format: "csv" }) }),
                button({ label: t("data.exportCollections"), onClick: () => exportData(ctx, "collections") })),
            h("p", { class: "muted" }, t("data.csvNote")))),
        card(h("h2", {}, t("data.import")), h("div", { class: "stack" }, file, h("div", {}, h("label", { class: "btn", for: "import-file", tabindex: "0",
            onKeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } } }, t("data.chooseFile"))))));
}
