-- Knowledge Cards server: accounts come from TAM (the TAM id, plan and TAM session only — no passwords),
-- and each account's records, one row per IndexedDB record. Portable placeholders: {ID} {TEXT} {INT} {NOW} {ENGINE}.
-- client_ts = when the user edited it (ms, last edit wins); seq = per-account change counter (pull cursor).
CREATE TABLE IF NOT EXISTS users (id {ID}, tam_uid VARCHAR(80) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL DEFAULT '',
    plan VARCHAR(40) NOT NULL DEFAULT 'user', tam_refresh VARCHAR(128) NULL, tam_checked_at BIGINT NOT NULL DEFAULT 0,
    sync_seq BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMP NULL {NOW}){ENGINE};

CREATE TABLE IF NOT EXISTS records (user_id INT UNSIGNED NOT NULL, store VARCHAR(20) NOT NULL, rid VARCHAR(100) NOT NULL,
    data {TEXT} NULL, deleted {INT} NOT NULL DEFAULT 0, client_ts BIGINT NOT NULL DEFAULT 0, seq BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, store, rid), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE){ENGINE};
CREATE INDEX idx_records_seq ON records (user_id, seq);
