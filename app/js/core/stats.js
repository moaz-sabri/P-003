/**
 * Pure statistics. Everything is derived from review logs, never from stored
 * counters, so undoing a review (which deletes its log) cannot leave a trace and
 * every figure can be rebuilt from the logs alone. Dates are stored local-date
 * strings (YYYY-MM-DD); arithmetic on them is done in UTC to dodge DST.
 */
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const toMs = (d) => { const [y, m, x] = d.split("-").map(Number); return Date.UTC(y, m - 1, x); };
const toStr = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const addDays = (d, n) => toStr(toMs(d) + n * DAY);
export const weekStart = (d) => toStr(toMs(d) - ((new Date(toMs(d)).getUTCDay() + 6) % 7) * DAY); // Monday
export const monthKey = (d) => d.slice(0, 7);

export const EMPTY_STATS = Object.freeze({ total: 0, know: 0, dontKnow: 0, successRate: null, reviewDays: 0, firstReviewedAt: null, lastReviewedAt: null, lastLocalDate: null, lastResult: null, streak: 0 });

export function summarize(logs) {
    const know = logs.filter((l) => l.result === "know").length;
    return {
        total: logs.length, know, dontKnow: logs.length - know,
        successRate: logs.length ? (know / logs.length) * 100 : null,
        activeDays: new Set(logs.map((l) => l.local_date)).size
    };
}

const byTime = (a, b) => a.reviewed_at.localeCompare(b.reviewed_at) || (a.seq ?? 0) - (b.seq ?? 0);

/** Per-card statistics. `streak` = consecutive "know" results ending at the latest review. */
export function cardStats(logs) {
    if (!logs.length) return EMPTY_STATS;
    const sorted = [...logs].sort(byTime);
    const s = summarize(sorted), last = sorted.at(-1);
    let streak = 0;
    for (let i = sorted.length - 1; i >= 0 && sorted[i].result === "know"; i--) streak++;
    return {
        total: s.total, know: s.know, dontKnow: s.dontKnow, successRate: s.successRate, reviewDays: s.activeDays,
        firstReviewedAt: sorted[0].reviewed_at, lastReviewedAt: last.reviewed_at, lastLocalDate: last.local_date, lastResult: last.result, streak
    };
}

export function groupByCard(logs) {
    const m = new Map();
    for (const l of logs) (m.get(l.card_id) ?? m.set(l.card_id, []).get(l.card_id)).push(l);
    return new Map([...m].map(([id, ls]) => [id, cardStats(ls)]));
}

/** Oldest → newest buckets ending at `today`: [{key, total, know}], empty buckets included. */
export function activitySeries(logs, granularity, count, today) {
    const keys = [];
    if (granularity === "daily") for (let i = count - 1; i >= 0; i--) keys.push(addDays(today, -i));
    else if (granularity === "weekly") for (let i = count - 1; i >= 0; i--) keys.push(weekStart(addDays(today, -7 * i)));
    else {
        const [y, m] = today.split("-").map(Number);
        for (let i = count - 1; i >= 0; i--) { const t = y * 12 + (m - 1) - i; keys.push(`${Math.floor(t / 12)}-${pad((t % 12) + 1)}`); }
    }
    const of = { daily: (d) => d, weekly: weekStart, monthly: monthKey }[granularity];
    const buckets = new Map(keys.map((k) => [k, { key: k, total: 0, know: 0 }]));
    for (const l of logs) {
        const b = buckets.get(of(l.local_date));
        if (b) { b.total++; if (l.result === "know") b.know++; }
    }
    return keys.map((k) => buckets.get(k));
}

export const activity = (logs, today) => ({
    daily: activitySeries(logs, "daily", 14, today), weekly: activitySeries(logs, "weekly", 8, today), monthly: activitySeries(logs, "monthly", 12, today)
});
