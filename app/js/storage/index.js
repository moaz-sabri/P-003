import { CardRepository } from "./repositories/cards.js";
import { CollectionRepository } from "./repositories/collections.js";
import { ReviewRepository } from "./repositories/reviews.js";
import { LabelRepository, TagRepository } from "./repositories/labels.js";
import { BackupRepository } from "./repositories/backup.js";
import { SettingsRepository } from "./repositories/settings.js";

/**
 * The only door to storage. UI and services receive this object and never touch
 * IndexedDB, so another data source (API, SQLite, sync) can implement the same
 * methods later without changing them.
 */
export function createRepositories(db) {
    return {
        cards: new CardRepository(db),
        collections: new CollectionRepository(db),
        categories: new LabelRepository(db, "categories"),
        tags: new TagRepository(db),
        backup: new BackupRepository(db),
        reviews: new ReviewRepository(db),
        settings: new SettingsRepository(db)
    };
}
