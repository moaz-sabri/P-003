import ar from "./locales/ar.js";
import en from "./locales/en.js";
import de from "./locales/de.js";

export const LOCALES = { ar: { name: "العربية", dir: "rtl", messages: ar }, en: { name: "English", dir: "ltr", messages: en }, de: { name: "Deutsch", dir: "ltr", messages: de } };
let current = "ar";
const listeners = new Set();

export const getLocale = () => current;
export const onLocaleChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function detectLocale(languages = globalThis.navigator?.languages ?? []) {
    for (const l of languages) { const code = String(l).slice(0, 2).toLowerCase(); if (code in LOCALES) return code; }
    return "ar";
}

export function setLocale(code) {
    current = code in LOCALES ? code : "ar";
    if (globalThis.document) {
        document.documentElement.lang = current;
        document.documentElement.dir = LOCALES[current].dir;
        document.title = t("app.name");
    }
    listeners.forEach((fn) => fn(current));
}

/** Missing keys fall back to English, then to the key itself, so a gap is visible but never fatal. */
export function t(key, params = {}) {
    const text = LOCALES[current].messages[key] ?? en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`));
}
