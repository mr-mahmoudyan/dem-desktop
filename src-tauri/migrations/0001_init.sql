CREATE TABLE setting (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE project (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  notes      TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'done', 'someday')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE task (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  notes        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'next'
               CHECK (status IN ('next', 'waiting', 'someday', 'done')),
  project_id   TEXT REFERENCES project(id) ON DELETE SET NULL,
  due_date     TEXT,
  important    INTEGER NOT NULL DEFAULT 0,
  urgent       INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  deleted_at   INTEGER
);

CREATE INDEX idx_task_status  ON task(status)     WHERE deleted_at IS NULL;
CREATE INDEX idx_task_project ON task(project_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_task_deleted ON task(deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE focus_session (
  id              TEXT PRIMARY KEY,
  task_id         TEXT REFERENCES task(id) ON DELETE SET NULL,
  kind            TEXT NOT NULL
                  CHECK (kind IN ('focus', 'short_break', 'long_break')),
  planned_seconds INTEGER NOT NULL,
  started_at      INTEGER NOT NULL,
  ended_at        INTEGER,
  outcome         TEXT CHECK (outcome IN ('completed', 'stopped'))
);

CREATE INDEX idx_session_started ON focus_session(started_at);
