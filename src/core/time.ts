export interface PeriodStarts {
  today: number;
  week: number;
  month: number;
}

/** Start of today, of this week (Monday) and of this month, in local time (Unix ms). */
export function periodStarts(now: Date): PeriodStarts {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const sinceMonday = (now.getDay() + 6) % 7;
  return {
    today: new Date(y, m, d).getTime(),
    week: new Date(y, m, d - sinceMonday).getTime(),
    month: new Date(y, m, 1).getTime(),
  };
}

/** "0h 40m", "12h 05m": whole minutes, never rounded up. */
export function formatHm(ms: number): string {
  const totalMinutes = Math.floor(Math.max(ms, 0) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

/** mm:ss of time already spent (rounded down, unlike a countdown). */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(Math.max(ms, 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
