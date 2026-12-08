import { openDatabase } from "./repositories/db.js";
import { createRepositories } from "./repositories/index.js";
import { detectLocale, setLocale, onLocaleChange, t, LOCALES } from "./i18n.js";
import { applyTheme } from "./theme.js";
import { startRouter } from "./ui/router.js";
import { createShell, SECTIONS } from "./ui/shell.js";
import { loading, toast, emptyState } from "./ui/components.js";
import { h, clear } from "./foundation/ui/dom.js";
import { renderDashboard } from "./ui/pages/dashboard.js";
import { renderSettings } from "./ui/pages/settings.js";
import { setupPwa } from "./ui/pwa.js";
import { renderLibrary } from "./ui/pages/library.js";
import { renderStatistics } from "./ui/pages/statistics.js";
import { createStatsService } from "./services/stats.js";
import { renderReview } from "./ui/pages/review.js";
import { createReviewService } from "./services/review.js";
import { createBackupService } from "./services/backup.js";
import { renderCards } from "./ui/pages/cards.js";
import { renderCollections } from "./ui/pages/collections.js";
import { openCardForm } from "./ui/card-form.js";
import { createCardService } from "./services/cards.js";
import { createCollectionService } from "./services/collections.js";
import { startAccount } from "./ui/account.js";

const pages = {
    dashboard: renderDashboard,
    settings: renderSettings,
    review: renderReview,
    statistics: renderStatistics,
    cards: renderCards,
    collections: renderCollections,
    library: renderLibrary
};

async function boot() {
    const app = document.getElementById("app");
    setLocale(detectLocale());
    let repos, db;
    try {
        db = await openDatabase();
        repos = createRepositories(db);
        const [theme, locale] = await Promise.all([repos.settings.get("theme", "system"), repos.settings.get("locale", null)]);
        applyTheme(theme);
        if (locale && locale in LOCALES) setLocale(locale);
    } catch (error) {
        console.error(error);
        clear(app).append(emptyState({ title: t("app.name"), text: t("error.storage") }));
        return;
    }

    const services = { cards: createCardService(repos), collections: createCollectionService(repos), review: createReviewService(repos), stats: createStatsService(repos), backup: createBackupService(repos) };
    const ctx = { repos, services, params: [] };
    ctx.quickAdd = () => openCardForm(ctx);
    startAccount(ctx, db);
    const shell = createShell({ onQuickAdd: ctx.quickAdd });
    clear(app).append(shell.root);
    let route = { name: "dashboard", params: [] };

    async function render() {
        shell.renderNav(route.name);
        shell.main.replaceChildren(loading());
        try {
            const view = await pages[route.name]({ ...ctx, params: route.params });
            shell.main.replaceChildren(view);
        } catch (error) {
            console.error(error);
            shell.main.replaceChildren(h("p", { role: "alert" }, t("error.generic")));
            toast(t("error.generic"), "error");
        }
    }
    onLocaleChange(render);
    addEventListener("data-changed", render);
    startRouter({ routes: SECTIONS.map(([k]) => k), fallback: "dashboard", onChange: (name, params) => { route = { name, params }; render(); } });
}

boot().then(setupPwa);
