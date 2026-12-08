export function newId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// 53-bit string hash (cyrb53), run twice with different seeds → 106 bits. Synchronous on purpose:
// ids are made inside IndexedDB transactions, which close at the first non-IndexedDB await.
function cyrb53(str, seed) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Records with a natural identity get the same id on every device, so syncing two devices merges
 * them instead of duplicating them (or breaking a unique index).
 */
export const stableId = (prefix, text) => `${prefix}-${cyrb53(text, 1)}${cyrb53(text, 2)}`;
/** Category or tag, by normalized name. */
export const labelId = (store, nameKey) => stableId(store === "tags" ? "t" : "c", nameKey);
/** One review log per card per local day. */
export const logId = (cardId, localDate) => `r-${cardId}-${localDate}`;
