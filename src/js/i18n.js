// Translations: src/i18n/<lang>.json (flat dotted keys), wired through the Foundation module.
// The chosen language is saved with the app settings (IndexedDB), so no storageKey here.
import { createI18n } from "./foundation/i18n.js";
import ar from "../i18n/ar.json" with { type: "json" };
import en from "../i18n/en.json" with { type: "json" };
import de from "../i18n/de.json" with { type: "json" };

export const i18n = createI18n({ messages: { ar, en, de }, defaultLang: "ar", fallback: "en" });
export const { t } = i18n;
export const LOCALES = Object.fromEntries(i18n.languages.map((code) => [code, { name: i18n.name(code), dir: code === "ar" ? "rtl" : "ltr" }]));
export const getLocale = () => i18n.getLang();
export const onLocaleChange = (fn) => i18n.onChange(fn);
export const detectLocale = (languages) => i18n.detect(languages);

export function setLocale(code) {
    i18n.setLang(code);
    if (globalThis.document) document.title = t("app.name");
}
