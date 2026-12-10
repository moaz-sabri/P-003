// Managed by Foundation (kit/common/src/js/foundation/theme.js) — do not edit in the project.
// Dark mode: the choice is "auto" | "light" | "dark"; the page gets <html data-bs-theme="light|dark">.
//
//   export const theme = createTheme({ storageKey: "p005.theme" });
//   theme.set("dark");

export const MODES = ["auto", "light", "dark"];
// Only a usable Storage counts: Node 25 exposes a global localStorage stub
// without methods unless --localstorage-file is given.
const store = () => {
    try {
        const s = globalThis.localStorage;
        return s && typeof s.getItem === 'function' && typeof s.setItem === 'function' ? s : null;
    } catch { return null; }
};

/** @param {{ storageKey?: string|null, initial?: string, attribute?: string }} options */
export function createTheme({ storageKey = null, initial = "auto", attribute = "data-bs-theme" } = {}) {
    const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    const listeners = new Set();
    const saved = storageKey ? store()?.getItem(storageKey) : null;
    let mode = MODES.includes(saved) ? saved : (MODES.includes(initial) ? initial : "auto");

    const resolved = () => (mode === "auto" ? (media?.matches ? "dark" : "light") : mode);

    const apply = () => {
        const value = resolved();
        globalThis.document?.documentElement?.setAttribute(attribute, value);
        listeners.forEach(fn => fn(value, mode));
        return value;
    };

    const set = next => {
        mode = MODES.includes(next) ? next : "auto";
        if (storageKey) store()?.setItem(storageKey, mode);
        return apply();
    };

    media?.addEventListener?.("change", () => { if (mode === "auto") apply(); });

    return {
        MODES,
        apply,
        set,
        get: () => mode,
        resolved,
        toggle: () => set(resolved() === "dark" ? "light" : "dark"),
        onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); }
    };
}
