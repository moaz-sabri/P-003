import { req, runTransaction, STORE_NAMES } from "../db.js";

/** Whole-database access for export/import. `write` runs in ONE transaction: if anything throws, nothing is changed. */
export class BackupRepository {
    constructor(db) { this.db = db; }
    snapshot() {
        return runTransaction(this.db, STORE_NAMES, "readonly", async (s) =>
            Object.fromEntries(await Promise.all(STORE_NAMES.map(async (n) => [n, await req(s[n].getAll())]))));
    }
    write(work) {
        return runTransaction(this.db, STORE_NAMES, "readwrite", (s) => work({
            all: (n) => req(s[n].getAll()), put: (n, r) => req(s[n].put(r)), add: (n, r) => req(s[n].add(r)), clear: (n) => req(s[n].clear())
        }));
    }
}
