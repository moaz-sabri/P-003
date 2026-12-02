import "fake-indexeddb/auto";
import { openDatabase } from "../app/js/storage/db.js";
import { createRepositories } from "../app/js/storage/index.js";
import { newId } from "../app/js/core/id.js";
import { nowIso } from "../app/js/core/dates.js";

export async function freshRepos() {
    const db = await openDatabase(`test-${newId()}`);
    return { db, repos: createRepositories(db) };
}
export const makeCard = (over = {}) => ({
    id: newId(), title: "CEO", title_key: "ceo", meaning: "المدير التنفيذي", description: "", example: "", language: "en",
    category_id: null, pronunciation: "", notes: "", source_type: "user", source_id: null, custom_fields: {},
    created_at: nowIso(), updated_at: nowIso(), archived_at: null, ...over
});
export const makeCollection = (over = {}) => ({
    id: newId(), name: "Business", description: "", color: null, icon: null, source_type: "user", source_id: null,
    created_at: nowIso(), updated_at: nowIso(), archived_at: null, ...over
});
export const makeLog = (cardId, localDate, over = {}) => ({
    id: newId(), card_id: cardId, session_id: newId(), reviewed_at: nowIso(), local_date: localDate, timezone: "UTC", result: "know", duration_seconds: 3, ...over
});
