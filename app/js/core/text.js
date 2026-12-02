/** Key used by duplicate detection: NFC, collapsed whitespace, case-folded. */
export function normalizeText(value) {
    return String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").trim().toLocaleLowerCase();
}
