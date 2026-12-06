-- Organize layer: Next actions, Waiting for, Reference, Trash.

-- Next actions
ALTER TABLE task ADD COLUMN estimate_min INTEGER;
-- 0 = unsorted in the Eisenhower matrix (important/urgent are ignored until the user sorts it)
ALTER TABLE task ADD COLUMN sorted INTEGER NOT NULL DEFAULT 0;
-- set when "It needs review: back to Inbox" is used; such tasks never show in Trash
ALTER TABLE task ADD COLUMN moved_to_inbox_at INTEGER;
UPDATE task SET sorted = 1 WHERE important = 1 OR urgent = 1;

CREATE TABLE subtask (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_subtask_task ON subtask(task_id, position);

-- Waiting for: a task with status 'waiting' plus this row
CREATE TABLE waiting_info (
  task_id        TEXT PRIMARY KEY REFERENCES task(id) ON DELETE CASCADE,
  person         TEXT NOT NULL,
  channel        TEXT CHECK (channel IN ('email', 'phone', 'chat', 'in_person', 'other')),
  asked_on       TEXT,
  follow_up_on   TEXT,
  blocks_task_id TEXT REFERENCES task(id) ON DELETE SET NULL,
  received_at    INTEGER
);
CREATE INDEX idx_waiting_follow_up ON waiting_info(follow_up_on) WHERE received_at IS NULL;

CREATE TABLE follow_up (
  id          TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  note        TEXT NOT NULL,
  happened_on TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_follow_up_task ON follow_up(task_id, happened_on DESC);

-- Reference (notes)
CREATE TABLE note_folder (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE note (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',
  folder_id  TEXT REFERENCES note_folder(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES project(id) ON DELETE SET NULL,
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_note_folder ON note(folder_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_note_deleted ON note(deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE note_tag (
  note_id TEXT NOT NULL REFERENCES note(id) ON DELETE CASCADE,
  tag     TEXT NOT NULL,
  PRIMARY KEY (note_id, tag)
);
CREATE INDEX idx_note_tag_tag ON note_tag(tag);

CREATE TABLE note_attachment (
  id         TEXT PRIMARY KEY,
  note_id    TEXT NOT NULL REFERENCES note(id) ON DELETE CASCADE,
  file_path  TEXT NOT NULL,
  file_name  TEXT NOT NULL,
  file_mime  TEXT NOT NULL,
  file_size  INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_note_attachment_note ON note_attachment(note_id);
