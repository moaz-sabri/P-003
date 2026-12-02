import { req, runTransaction } from "../db.js";

export class SettingsRepository {
    constructor(db) { this.db = db; }
    async get(key, fallback = null) {
        const row = await runTransaction(this.db, "settings", "readonly", ({ settings }) => req(settings.get(key)));
        return row ? row.value : fallback;
    }
    set(key, value) { return runTransaction(this.db, "settings", "readwrite", async ({ settings }) => { await req(settings.put({ key, value })); }); }
    all() { return runTransaction(this.db, "settings", "readonly", ({ settings }) => req(settings.getAll())); }
}
