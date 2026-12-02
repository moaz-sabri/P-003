import { t } from "../i18n/index.js";
import { toast } from "./components.js";
import { downloadText } from "./download.js";
import { localDate } from "../core/dates.js";

const day = () => localDate();

/** kind: backup | cards | collections | card | collection ; format: json | csv */
export async function exportData(ctx, kind, { format = "json", cardId, collectionId } = {}) {
    try {
        const svc = ctx.services.backup;
        if (format === "csv") downloadText(`knowledge-cards-${kind}-${day()}.csv`, await svc.exportCsv({ cardId, collectionId }), "text/csv");
        else downloadText(`knowledge-cards-${kind}-${day()}.json`, JSON.stringify(await svc.exportPackage(kind, { cardId, collectionId })), "application/json");
        if (kind === "backup") await ctx.repos.settings.set("last_backup_at", new Date().toISOString());
        toast(t("data.exported"));
        return true;
    } catch (e) { console.error(e); toast(t("error.generic"), "error"); return false; }
}
