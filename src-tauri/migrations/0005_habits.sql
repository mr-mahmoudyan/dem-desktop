-- Habits: a routine slot, the weekdays it repeats on, ordered steps, and one row per day done.

CREATE TABLE habit (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  routine    TEXT NOT NULL DEFAULT 'anytime' CHECK (routine IN ('morning', 'noon', 'evening', 'night', 'anytime')),
  days       INTEGER NOT NULL DEFAULT 127 CHECK (days BETWEEN 1 AND 127), -- bitmask, Monday = 1 ... Sunday = 64
  reminder   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_habit_deleted ON habit(deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE habit_step (
  id       TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habit(id) ON DELETE CASCADE,
  title    TEXT NOT NULL,
  minutes  INTEGER,
  position INTEGER NOT NULL
);
CREATE INDEX idx_habit_step_habit ON habit_step(habit_id, position);

-- "day" is a local calendar date, "YYYY-MM-DD". A row means the habit was done that day.
CREATE TABLE habit_check (
  habit_id   TEXT NOT NULL REFERENCES habit(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (habit_id, day)
) WITHOUT ROWID;