import { h } from "../../foundation/ui/dom.js";
import { t } from "../../i18n.js";
import { button, card, emptyState, loading, toast } from "../components.js";
import { cardFront, cardBack } from "../card-view.js";
import { openCardDetails } from "../card-details.js";
import { DuplicateReviewError, NothingToReviewError, SessionExpiredError, InvalidReviewError } from "../../domain/errors.js";

// Survives re-renders (e.g. after editing a card from here) so the answer does not hide again.
const ui = { cardId: null, revealed: false, shownAt: 0, pausedMs: 0, pausedAt: 0, doneSessionId: null, scope: { all: true, ids: [] } };
const clock = () => Date.now();
const fmtDuration = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export async function renderReview(ctx) {
    const svc = ctx.services.review;
    const root = h("div", { class: "stack" }, loading());
    let busy = false, actions = null;

    function onKey(e) {
        if (!root.isConnected) { removeEventListener("keydown", onKey); return; }
        if (!actions || document.querySelector("dialog[open]") || e.metaKey || e.altKey) return;
        const el = e.target;
        if (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "")) return; // never steal typing
        if (e.ctrlKey && e.key.toLowerCase() === "z") { e.preventDefault(); actions.undo(); return; }
        if (e.ctrlKey || e.repeat) return;
        const onButton = el?.tagName === "BUTTON";
        if ((e.key === " " || e.key === "Enter") && !onButton) { e.preventDefault(); actions.reveal(); }
        else if (e.key === "1") actions.rate("dont_know");
        else if (e.key === "2") actions.rate("know");
        else if (e.key.toLowerCase() === "z") actions.undo();
    }
    addEventListener("keydown", onKey);

    const show = (...nodes) => root.replaceChildren(...nodes.filter(Boolean));
    const fail = (e) => {
        if (e instanceof SessionExpiredError) toast(t("review.expired"), "error");
        else if (e instanceof DuplicateReviewError) toast(t("review.alreadyReviewed"), "error");
        else if (e instanceof InvalidReviewError || e instanceof NothingToReviewError) toast(t("review.none.title"), "error");
        else { console.error(e); toast(t("error.generic"), "error"); }
    };
    const guarded = (fn) => async (...a) => { if (busy) return; busy = true; try { await fn(...a); } catch (e) { fail(e); } finally { busy = false; } await paint(); };

    async function paint() {
        actions = null;
        if (ui.doneSessionId) return paintDone();
        const active = await svc.getActiveSession();
        if (!active) return paintStart();
        const st = await svc.state(active.id);
        if (!st.current) { ui.doneSessionId = st.session.id; return paintDone(); }
        paintCard(st);
    }

    async function paintStart() {
        const collections = (await ctx.services.collections.list()).filter((c) => !c.archived_at);
        const counts = new Map(await Promise.all(collections.map(async (c) => [c.id, (await svc.eligibleCards({ type: "collections", ids: [c.id] })).length])));
        const info = h("p", { role: "status" });
        const begin = button({ label: t("review.begin"), variant: "primary" });
        const scope = () => (ui.scope.all ? { type: "all" } : { type: "collections", ids: ui.scope.ids });
        async function refresh() {
            const n = (await svc.eligibleCards(scope())).length;
            info.textContent = ui.scope.all || ui.scope.ids.length ? t("review.eligible", { count: n }) : t("review.pickCollection");
            begin.disabled = n === 0;
        }
        const radio = (all, label) => {
            const r = h("input", { type: "radio", name: "scope", checked: ui.scope.all === all, onChange: () => { ui.scope.all = all; list.hidden = all; refresh(); } });
            return h("label", { class: "check" }, r, label);
        };
        const list = h("div", { class: "stack", hidden: ui.scope.all }, collections.map((c) => {
            const b = h("input", { type: "checkbox", checked: ui.scope.ids.includes(c.id), disabled: counts.get(c.id) === 0, onChange: (e) => {
                ui.scope.ids = e.target.checked ? [...ui.scope.ids, c.id] : ui.scope.ids.filter((x) => x !== c.id); refresh(); } });
            return h("label", { class: "check", dir: "auto" }, b, `${c.icon ?? ""} ${c.name} (${counts.get(c.id)})`);
        }));
        begin.addEventListener("click", guarded(async () => { await svc.startSession(scope()); }));
        const total = (await svc.eligibleCards({ type: "all" })).length;
        if (total === 0) { show(h("h1", {}, t("review.title")), card(emptyState({ title: t("review.none.title"), text: t("review.none.text") }))); return; }
        show(h("h1", {}, t("review.title")),
            card(h("div", { class: "stack" }, h("h2", {}, t("review.scope")), radio(true, t("review.scope.all")),
                collections.length > 0 && radio(false, t("review.scope.collections")), list, info, h("div", {}, begin))));
        refresh();
    }

    function paintCard(st) {
        const c = st.current;
        if (ui.cardId !== c.id) Object.assign(ui, { cardId: c.id, revealed: false, shownAt: clock(), pausedMs: 0, pausedAt: 0 });
        const paused = ui.pausedAt > 0;
        const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
        const bar = h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct }, h("div", { class: "progress__bar", style: { width: `${pct}%` } }));

        const reveal = () => { if (ui.pausedAt) return; ui.revealed = true; paint(); };
        const rate = guarded(async (result) => {
            if (!ui.revealed || ui.pausedAt) return;
            const secs = (clock() - ui.shownAt - ui.pausedMs) / 1000;
            const next = await svc.rate(st.session.id, c.id, result, secs);
            if (!next.current) ui.doneSessionId = st.session.id;
        });
        const undo = guarded(async () => { if (!st.canUndo) return; ui.cardId = null; await svc.undo(st.session.id); toast(t("review.undone")); });
        const togglePause = () => { if (ui.pausedAt) { ui.pausedMs += clock() - ui.pausedAt; ui.pausedAt = 0; } else ui.pausedAt = clock(); paint(); };
        actions = { reveal, rate: (r) => rate(r), undo: () => undo() };

        const face = paused
            ? card(emptyState({ title: t("review.paused"), action: button({ label: t("review.continue"), variant: "primary", onClick: togglePause }) }))
            : card(cardFront(c, null), ui.revealed && [h("hr"), cardBack(c)]);
        const main = paused ? null : ui.revealed
            ? h("div", { class: "rate" }, button({ label: t("review.dontKnow"), variant: "dont", onClick: () => rate("dont_know") }), button({ label: t("review.know"), variant: "know", onClick: () => rate("know") }))
            : button({ label: t("review.showAnswer"), variant: "primary", onClick: reveal });
        if (main?.classList) main.classList.add("big");

        show(
            h("div", { class: "page-head" }, h("strong", {}, t("review.position", { n: st.position, total: st.total })), h("span", { class: "muted" }, t("review.remaining", { count: st.remaining }))),
            bar, h("div", { class: "reviewcard" }, face), main,
            h("div", { class: "inline-row" },
                button({ label: t("review.undo"), variant: "ghost", disabled: !st.canUndo, onClick: undo }),
                button({ label: t("review.details"), variant: "ghost", onClick: () => openCardDetails(ctx, c.id) }),
                button({ label: paused ? t("review.continue") : t("review.pause"), variant: "ghost", onClick: togglePause }),
                button({ label: t("review.exit"), variant: "ghost", onClick: () => { location.hash = "#/dashboard"; } }),
                button({ label: t("review.end"), variant: "ghost", onClick: guarded(async () => { await svc.abandon(st.session.id); ui.cardId = null; }) })),
            h("p", { class: "muted hint" }, t("review.keys")));
    }

    async function paintDone() {
        const sum = await svc.summary(ui.doneSessionId);
        const st = await svc.state(ui.doneSessionId);
        const stat = (v, l) => card(h("div", { class: "stat" }, h("div", { class: "stat__value" }, v), h("div", { class: "stat__label" }, l)));
        actions = { reveal() {}, rate() {}, undo: guarded(async () => { ui.doneSessionId = null; ui.cardId = null; await svc.undo(st.session.id); toast(t("review.undone")); }) };
        const more = (await svc.eligibleCards()).length > 0;
        show(h("h1", {}, t("review.done.title")), h("p", {}, t("review.done.text")),
            h("div", { class: "grid" }, stat(sum.total, t("review.done.total")), stat(sum.know, t("review.know")), stat(sum.dontKnow, t("review.dontKnow")),
                stat(sum.successRate == null ? "—" : `${Math.round(sum.successRate)}%`, t("review.done.rate")), stat(fmtDuration(sum.durationSeconds), t("review.done.time"))),
            h("div", { class: "inline-row" },
                button({ label: t("review.done.back"), variant: "primary", onClick: () => { ui.doneSessionId = null; location.hash = "#/dashboard"; } }),
                button({ label: t("review.undo"), disabled: !st.canUndo, onClick: () => actions.undo() }),
                more && button({ label: t("review.done.more"), onClick: () => { ui.doneSessionId = null; paint(); } })));
    }

    paint().catch(fail);
    return root;
}
