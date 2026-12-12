-- Weekly habits keep their weekday mask; monthly habits store a day of month.
ALTER TABLE habit ADD COLUMN frequency TEXT NOT NULL DEFAULT 'weekly'
  CHECK (frequency IN ('weekly', 'monthly'));
ALTER TABLE habit ADD COLUMN month_day INTEGER
  CHECK (month_day BETWEEN 1 AND 31);
