/** RFC 4180 CSV: quoted fields, embedded commas/quotes/newlines, CRLF or LF, UTF-8 BOM. No dependencies. */
export function detectDelimiter(text) {
    const first = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
    let best = ",", bestN = -1;
    for (const d of [",", ";", "\t"]) {
        let n = 0, q = false;
        for (const ch of first) { if (ch === '"') q = !q; else if (ch === d && !q) n++; }
        if (n > bestN) { best = d; bestN = n; }
    }
    return best;
}

export function parseCsv(text, delimiter = detectDelimiter(text)) {
    const s = text.replace(/^﻿/, "");
    const rows = []; let row = [], cell = "", q = false, any = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (q) {
            if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
        } else if (c === '"' && cell === "") { q = true; any = true; }
        else if (c === delimiter) { row.push(cell); cell = ""; any = true; }
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && s[i + 1] === "\n") i++;
            if (any || cell !== "" || row.length) { row.push(cell); rows.push(row); }
            row = []; cell = ""; any = false;
        } else { cell += c; any = true; }
    }
    if (q) throw new Error("unterminated_quote");
    if (any || cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
}

// Spreadsheet formula guard: cells starting with = + - @ get a leading apostrophe on export (removed again on import).
const FORMULA = /^[=+\-@]/;
export const unguardCell = (v) => (/^'[=+\-@]/.test(v) ? v.slice(1) : v);
const esc = (v) => {
    let x = String(v ?? "");
    if (FORMULA.test(x)) x = `'${x}`;
    return /[",\r\n]|^\s|\s$/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
};
export const toCsv = (rows) => rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
