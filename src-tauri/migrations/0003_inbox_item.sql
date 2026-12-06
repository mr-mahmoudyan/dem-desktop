CREATE TABLE inbox_item (
    id            TEXT PRIMARY KEY,
    kind          TEXT NOT NULL CHECK (kind IN ('text', 'voice', 'image', 'file')),
    title         TEXT NOT NULL,
    note          TEXT,
    file_path     TEXT,
    file_name     TEXT,
    file_mime     TEXT,
    file_size     INTEGER,
    duration_ms   INTEGER,
    status        TEXT NOT NULL DEFAULT 'inbox' CHECK (status IN ('inbox', 'clarified')),
    outcome       TEXT CHECK (outcome IN
                    ('next_action', 'project', 'waiting_for', 'reference', 'maybe_one_day', 'done')),
    target_id     TEXT,
    captured_at   INTEGER NOT NULL,
    clarified_at  INTEGER,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL,
    deleted_at    INTEGER
);

CREATE INDEX idx_inbox_item_open
    ON inbox_item (status, deleted_at, captured_at DESC);
CREATE INDEX idx_inbox_item_outcome
    ON inbox_item (outcome, deleted_at, clarified_at DESC);
    