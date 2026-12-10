// Managed by Foundation (kit/modules/ms-sync) — do not edit in the project.
// The optional account: sign-in through MS (a redirect), so data can sync between devices.
// Without a server (static hosting) or without MS settings, the app simply stays local.
export class ApiError extends Error {
    constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const csrf = () => document.cookie.split("; ").find(c => c.startsWith("p003_csrf="))?.slice(10) ?? "";

/** JSON API of this app's server. Network failure → ApiError(0, "offline"). */
export async function api(path, body) {
    let res;
    try {
        res = await fetch(path, body === undefined
            ? { credentials: "same-origin", headers: { Accept: "application/json" } }
            : { method: "POST", credentials: "same-origin", headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrf() }, body: JSON.stringify(body) });
    } catch {
        throw new ApiError(0, "offline");
    }
    // A non-JSON body is reported just below as ApiError("unavailable").
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new ApiError(res.status, json?.error?.code ?? "unavailable");
    return json.data;
}

/** @returns {Promise<{enabled: boolean, user: {id:number,name:string,plan:string}|null, limits: object|null}>} */
export async function status() {
    try {
        return await api("/api/auth/me");
    } catch (e) {
        if (e.status === 0) throw e;
        return { enabled: false, user: null, limits: null };   // no server here: local only
    }
}

export const login = () => { location.href = "/auth/login"; };
export const logout = () => api("/api/auth/logout", {});

/** Reads and removes the sign-in result MS sent back (?signed_in=1 / ?auth_error=code). */
export function takeReturn() {
    const params = new URLSearchParams(location.search);
    const result = params.has("signed_in") ? "signed_in" : params.get("auth_error");
    if (result) history.replaceState(null, "", location.pathname + location.hash);
    return result;
}
