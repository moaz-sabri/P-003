// Fails when a locale is missing keys that another locale has.
import ar from "../app/js/i18n/locales/ar.js";
import en from "../app/js/i18n/locales/en.js";
import de from "../app/js/i18n/locales/de.js";

const all = { ar, en, de };
const keys = new Set(Object.values(all).flatMap((m) => Object.keys(m)));
let bad = 0;
for (const [name, messages] of Object.entries(all)) {
    for (const k of keys) if (!(k in messages)) { console.error(`${name}: missing "${k}"`); bad++; }
}
if (bad) process.exit(1);
console.log(`i18n ok: ${keys.size} keys × ${Object.keys(all).length} locales`);
