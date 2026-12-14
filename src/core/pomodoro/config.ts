import type { SessionKind } from "../types";

/** The timer's rules. They come from Settings; these are the defaults. */
export interface TimerConfig {
  durationSeconds: Record<SessionKind, number>;
  /** A long break after this many completed focus sessions. */
  sessionsPerCycle: number;
  /** When a focus session ends, start the break by itself. */
  autoStartBreaks: boolean;
  /** When a break ends, start the next focus session by itself. */
  autoStartFocus: boolean;
}

export const DEFAULT_TIMER_CONFIG: TimerConfig = {
  durationSeconds: { focus: 25 * 60, short_break: 5 * 60, long_break: 15 * 60 },
  sessionsPerCycle: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
};

export const KIND_LABEL: Record<SessionKind, string> = {
  focus: "Focus",
  short_break: "Short break",
  long_break: "Long break",
};

/** After this long idle, a new launch starts with Focus again. */
export const STALE_AFTER_MS = 60 * 60 * 1000;
