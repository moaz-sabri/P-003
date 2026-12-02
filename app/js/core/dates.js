/**
 * "Local date" = the calendar day (YYYY-MM-DD) on the user's clock at the moment
 * of the event. It is computed once and STORED with each review log, so later
 * timezone changes never rewrite history: the once-per-day rule compares stored
 * strings, never recomputed instants.
 */
export function localDate(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
export function currentTimezone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}
export const nowIso = () => new Date().toISOString();
