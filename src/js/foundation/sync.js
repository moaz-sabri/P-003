// Managed by Foundation (kit/modules/tam-sync) — do not edit in the project.
// Optional sync with the account (sign-in through TAM). Without an account nothing here talks to a server.
// tracked(): every committed change of a synced store is noted in "outbox" in the same transaction,
//   so changes made offline or before signing in are never missed.
// createSync(): pushes the outbox and pulls the account's changes after the cursor; the latest edit wins.

const BATCH = 200;
// A request carries about this much JSON at most (the server accepts 16 MB; large records such as pictures need it).
const MAX_BYTES = 4 * 1024 * 1024;
const ROUNDS = 20;
// Local records claimed at the first sync, and default records ({seed: true} ops), never overwrite
// what the account already has.
export const CLAIM_AT = 1;
const outboxKey = (store, id) => `${store}/${id}`;
const note = (store, rid, at) => ({ store: "outbox", put: { id: outboxKey(store, rid), store, rid, at } });

/** @param {{ stores: string[], now?: () => number }} options stores = the synced stores */
export function tracked(store, { stores, now = Date.now }) {
    const synced = new Set(stores);
    return {
        all: store.all,
        /** @returns {Promise<boolean>} whether a synced store changed */
        async commit(ops) {
            const at = now();
            const notes = new Map();
            for (const op of ops) {
                if (!synced.has(op.store)) continue;
                const ids = op.clear ? (await store.all(op.store)).map(r => r.id) : [op.put ? op.put.id : op.remove];
                for (const id of ids) notes.set(outboxKey(op.store, id), note(op.store, id, op.seed ? CLAIM_AT : at));
            }
            await store.commit([...ops.map(({ seed, ...op }) => op), ...notes.values()]);
            return notes.size > 0;
        }
    };
}

/**
 * @param {{ store: object, api: Function, stores: string[], clean?: (store: string, data: object) => object,
 *   idOf?: (store: string, record: object) => string, prepare?: (store: string, record: object) => object, lock?: string }} deps
 * store is the raw storage: remote changes are applied without being noted as local edits.
 * clean validates a record from the server (throws when it cannot be read).
 * idOf gives a record's sync id (default: record.id; composite keys can be joined).
 * prepare fits a local record to what the server accepts before it is sent (e.g. drops a large icon).
 * lock = a Web Locks name: one sync at a time across every page of the app (extension popup, side panel…).
 */
export function createSync({ store, api, stores, clean = (s, data) => data, idOf = (s, r) => r.id, prepare = (s, r) => r, lock }) {
    const synced = new Set(stores);
    const exclusive = fn => (lock && globalThis.navigator?.locks ? navigator.locks.request(lock, fn) : fn());
    let running = null;
    const meta = async () => (await store.all("sync"))[0] ?? { id: "meta", owner: "", cursor: null, at: 0 };
    const saveMeta = m => store.commit([{ store: "sync", put: { ...m, id: "meta" } }]);

    // First sync of this device with the account: every local record not already pending is offered as fill-only.
    async function claim() {
        const pending = new Set((await store.all("outbox")).map(o => o.id));
        const ops = [];
        for (const s of stores) {
            for (const r of await store.all(s)) if (!pending.has(outboxKey(s, idOf(s, r)))) ops.push(note(s, idOf(s, r), CLAIM_AT));
        }
        await store.commit(ops);
    }

    async function round(m) {
        const queued = (await store.all("outbox")).slice(0, BATCH);
        const records = {};
        for (const o of queued) records[o.store] ??= new Map((await store.all(o.store)).map(r => [idOf(o.store, r), r]));
        const outbox = [];
        const changes = [];
        let bytes = 0;
        for (const o of queued) {
            const local = records[o.store].get(o.rid);
            const change = { store: o.store, id: o.rid, data: local === undefined ? null : prepare(o.store, local), at: o.at };
            bytes += JSON.stringify(change).length;
            if (outbox.length && bytes > MAX_BYTES) break;
            outbox.push(o);
            changes.push(change);
        }
        const res = await api("/api/sync", { since: m.cursor ?? 0, changes });

        // Sent changes leave the outbox, unless edited again meanwhile; those keep the local copy.
        const current = new Map((await store.all("outbox")).map(o => [o.id, o]));
        const sent = new Set(outbox.filter(o => current.get(o.id)?.at === o.at).map(o => o.id));
        const ops = [...sent].map(id => ({ store: "outbox", remove: id }));
        let applied = 0;
        for (const c of [...res.changes, ...res.conflicts]) {
            const k = outboxKey(c.store, c.id);
            if (!synced.has(c.store) || (current.has(k) && !sent.has(k))) continue;
            let op;
            try {
                if (c.data !== null && idOf(c.store, c.data) !== c.id) throw new Error("id mismatch");
                op = c.data === null ? { store: c.store, remove: c.id } : { store: c.store, put: clean(c.store, c.data) };
            } catch {
                continue;   // a record this version cannot read stays on the server
            }
            ops.push(op);
            applied++;
        }
        const next = { ...m, cursor: res.cursor, at: Date.now() };
        ops.push({ store: "sync", put: next });
        await store.commit(ops);
        return { next, applied, rejected: res.rejected, more: res.more || queued.length === BATCH || outbox.length < queued.length };
    }

    async function run() {
        let m = await meta();
        if (!m.owner) return null;
        if (m.cursor === null) await claim();
        const result = { applied: 0, rejected: [] };
        for (let i = 0; i < ROUNDS; i++) {
            const r = await round(m);
            m = r.next;
            result.applied += r.applied;
            result.rejected.push(...r.rejected);
            if (!r.more) break;
        }
        return result;
    }

    return {
        meta,
        pending: async () => (await store.all("outbox")).length,
        /** One sync at a time; resolves to {applied, rejected} or null without an account. */
        sync: () => running ??= exclusive(run).finally(() => { running = null; }),
        /**
         * Signed in as owner. Data without an owner (or the same owner's) is kept and merged into the account.
         * Data of another account leaves this device: it is on that account already, except changes never sent.
         * @returns {Promise<"same"|"merged"|"replaced">}
         */
        async adopt(owner) {
            const m = await meta();
            if (m.owner === owner && m.cursor !== null) return "same";
            const replaced = Boolean(m.owner) && m.owner !== owner;
            const ops = replaced ? [...stores, "outbox"].map(s => ({ store: s, clear: true })) : [];
            await store.commit([...ops, { store: "sync", put: { id: "meta", owner, cursor: null, at: 0 } }]);
            return replaced ? "replaced" : "merged";
        },
        /** Signed out: the data stays on this device (and reaches the account again at the next sign-in). */
        release: async () => saveMeta({ ...(await meta()), cursor: null })
    };
}
