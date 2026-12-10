// Managed by Foundation (kit/common/src/js/foundation/i18n.js) — do not edit in the project.
// Translations come from src/i18n/<lang>.json (flat objects). The project wires them once:
//
//   import ar from "../../i18n/ar.json" with { type: "json" };
//   import en from "../../i18n/en.json" with { type: "json" };
//   export const i18n = createI18n({ messages: { ar, en }, storageKey: "p005.lang" });
//   export const { t } = i18n;
//
// Missing keys fall back to the fallback language, then to the key itself (visible, never fatal).

const META = {
    ar: { name: "العربية", dir: "rtl", locale: "ar-u-nu-latn" },
    en: { name: "English", dir: "ltr", locale: "en-GB" },
    de: { name: "Deutsch", dir: "ltr", locale: "de-DE" },
    fr: { name: "Français", dir: "ltr", locale: "fr-FR" },
    tr: { name: "Türkçe", dir: "ltr", locale: "tr-TR" }
};
const ATTRS = ["placeholder", "title", "aria-label", "alt", "content", "label", "value"];

// Only a usable Storage counts: Node 25 exposes a global localStorage stub
// without methods unless --localstorage-file is given.
const store = () => {
    try {
        const s = globalThis.localStorage;
        return s && typeof s.getItem === 'function' && typeof s.setItem === 'function' ? s : null;
    } catch { return null; }
};

/**
 * @param {{ messages: Record<string, Record<string,string>>, defaultLang?: string, fallback?: string,
 *           storageKey?: string|null, meta?: Record<string, {name?:string, dir?:string, locale?:string}> }} options
 */
export function createI18n({ messages, defaultLang = "ar", fallback = "en", storageKey = null, meta = {} }) {
    const languages = Object.keys(messages);
    // Own keys only: "constructor" or "toString" are not languages.
    const known = code => Object.hasOwn(messages, code);
    const info = code => ({ name: code, dir: "ltr", locale: code, ...META[code], ...meta[code] });
    const listeners = new Set();
    let lang = known(defaultLang) ? defaultLang : languages[0];

    const t = (key, params) => {
        let text = messages[lang]?.[key] ?? messages[fallback]?.[key] ?? key;
        if (params !== undefined && params !== null) {
            const values = typeof params === "object" ? params : { n: params };
            text = text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
        }
        return text;
    };

    /** Saved choice → browser languages → default. */
    const detect = (list = globalThis.navigator?.languages ?? []) => {
        const saved = storageKey ? store()?.getItem(storageKey) : null;
        if (saved && known(saved)) return saved;
        for (const l of list) {
            const code = String(l).slice(0, 2).toLowerCase();
            if (known(code)) return code;
        }
        return known(defaultLang) ? defaultLang : languages[0];
    };

    /** Sets <html lang dir> and swaps <link id="app-css"> between app.css and app.rtl.css (keeping ?v=). */
    const applyDocument = () => {
        const doc = globalThis.document;
        const html = doc?.documentElement;
        if (!html) return;
        html.lang = lang;
        html.dir = info(lang).dir;
        const css = doc.getElementById?.("app-css");
        const href = css?.getAttribute("href");
        if (href) {
            const next = href.replace(/app(\.rtl)?\.css/, info(lang).dir === "rtl" ? "app.rtl.css" : "app.css");
            if (next !== href) css.setAttribute("href", next);
        }
    };

    /** Translates [data-i18n] text and [data-i18n-<attr>] attributes under root. */
    const apply = (root = globalThis.document) => {
        if (!root?.querySelectorAll) return;
        applyDocument();
        root.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
        for (const attr of ATTRS) {
            root.querySelectorAll(`[data-i18n-${attr}]`).forEach(el => el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`))));
        }
    };

    const setLang = code => {
        const next = known(code) ? code : (known(defaultLang) ? defaultLang : languages[0]);
        const changed = next !== lang;
        lang = next;
        if (storageKey) store()?.setItem(storageKey, lang);
        applyDocument();
        if (changed) listeners.forEach(fn => fn(lang));
        return lang;
    };

    return {
        t,
        apply,
        detect,
        setLang,
        languages,
        getLang: () => lang,
        dir: () => info(lang).dir,
        locale: () => info(lang).locale,
        name: code => info(code ?? lang).name,
        isRtl: () => info(lang).dir === "rtl",
        has: key => key in (messages[lang] ?? {}),
        onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); },
        /** Picks the entry of a per-language object: pick({ ar: "…", en: "…" }). */
        pick: values => values?.[lang] ?? values?.[fallback] ?? ""
    };
}
