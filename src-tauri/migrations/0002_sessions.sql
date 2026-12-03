-- A focus session is stored with its absolute end time, so a timer survives the
-- app being closed or killed: remaining time is always derived, never counted.
ALTER TABLE focus_session ADD COLUMN ends_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE focus_session ADD COLUMN paused_remaining_ms INTEGER;
ALTER TABLE focus_session ADD COLUMN focused_ms INTEGER NOT NULL DEFAULT 0;

-- At most one unfinished session at any time.
CREATE UNIQUE INDEX idx_session_one_active ON focus_session((1)) WHERE ended_at IS NULL;