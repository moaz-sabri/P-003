// The optional account: sign-in through MS, then sync between devices. The app never waits for it.
// startAccount() wires it at boot; accountCard() is the Settings card (hidden where sign-in is off).
import { h } from "../foundation/ui/dom.js";
import { t, getLocale } from "../i18n.js";
import { card, button, toast, notifyDataChanged, confirmDialog } from "./components.js";
import { syncStorage, onSyncedChange, SYNCED, syncId } from "../repositories/db.js";
import { createSync } from "../foundation/sync.js";
import * as account from "../foundation/account.js";

const SYNC_DELAY = 2000;
const SYNC_EVERY = 60000;
const AUTH_ERRORS = ["state", "failed", "unavailable", "expired", "denied"];
const idle = () => !document.querySelector("dialog[open]");

export function startAccount(ctx, db) {
    const sync = createSync({ store: syncStorage(db), api: account.api, stores: SYNCED, idOf: syncId });
    const state = ctx.account = { enabled: false, user: null, offline: false, pending: 0, lastSync: 0 };
    let timer = 0;

    async function refreshState() {
        state.pending = await sync.pending();
        state.lastSync = (await sync.meta()).at;
    }
    async function run(manual = false) {
        if (!state.user) return;
        try {
            const result = await sync.sync();
            state.offline = false;
            if (result?.rejected.length) toast(t("sync.limit", result.rejected.length), "error");
            else if (manual) toast(t("sync.done"));
            if (result?.applied && idle()) notifyDataChanged();
        } catch (e) {
            state.offline = e.status === 0;
            if (e.status === 401) {
                state.user = null;
                await sync.release();
                toast(t("account.error.expired"), "error");
            } else if (manual) {
                toast(t(state.offline ? "account.offline" : "sync.failed"), "error");
            }
            if (e.status !== 0 && e.status !== 401) console.warn("sync failed:", e.code);
        }
        await refreshState();
    }

    ctx.sync = {
        now: async () => { await run(true); notifyDataChanged(); },
        login: account.login,
        async logout() {
            // A failed last sync is not fatal: pending() below still warns about unsent changes.
            await sync.sync().catch((error) => console.warn("[sync] final sync before logout failed", error));
            const pending = await sync.pending();
            if (pending && !(await confirmDialog({ title: t("account.logout"), message: t("account.logoutPending", pending) }))) return;
            try {
                await account.logout();
            } catch (e) {
                if (e.status === 0) return toast(t("account.offline"), "error");
            }
            await sync.release();
            state.user = null;
            toast(t("account.signedOut"));
            notifyDataChanged();
        }
    };

    onSyncedChange(() => {
        if (!state.user) return;
        clearTimeout(timer);
        timer = setTimeout(run, SYNC_DELAY);
    });
    addEventListener("online", () => run());
    setInterval(() => { if (!document.hidden) run(); }, SYNC_EVERY);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) run(); });

    (async () => {
        const back = account.takeReturn();
        try {
            Object.assign(state, await account.status(), { offline: false });
        } catch {
            state.offline = Boolean((await sync.meta()).owner);
            return;
        }
        if (state.user) {
            if (await sync.adopt(String(state.user.id)) === "replaced") toast(t("account.replaced"));
            await run();
        } else if ((await sync.meta()).cursor !== null) {
            await sync.release();   // the session ended elsewhere: stay local
        }
        if (back === "signed_in") toast(t("account.signedIn"));
        else if (back) toast(t(`account.error.${AUTH_ERRORS.includes(back) ? back : "failed"}`), "error");
        await refreshState();
        if (idle()) notifyDataChanged();
    })().catch((e) => console.warn(e));
}

export function accountCard(ctx) {
    const a = ctx.account;
    if (!a || (!a.enabled && !a.offline)) return null;
    const p = (text) => h("p", { class: "muted" }, text);
    if (!a.user) {
        return card(h("h2", {}, t("account")), p(t("account.hint")),
            a.offline ? p(t("account.offline")) : h("div", {}, button({ label: t("account.login"), variant: "primary", onClick: ctx.sync.login })));
    }
    const when = (ms) => new Date(ms).toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" });
    return card(h("h2", {}, t("account")), h("div", { class: "stack" },
        h("p", {}, t("account.as", a.user.name)),
        p(t("account.plan", a.user.plan)),
        p(a.lastSync ? t("account.lastSync", when(a.lastSync)) : t("account.never")),
        a.pending > 0 && p(t("account.pending", a.pending)),
        a.offline && p(t("account.offline")),
        h("div", { class: "inline-row" },
            button({ label: t("account.syncNow"), onClick: () => ctx.sync.now(), disabled: a.offline }),
            button({ label: t("account.logout"), onClick: () => ctx.sync.logout() }))));
}
