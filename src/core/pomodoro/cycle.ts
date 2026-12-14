import type {
  PomodoroState,
  Session,
  SessionKind,
  SessionOutcome,
} from "../types";
import {
  DEFAULT_TIMER_CONFIG,
  STALE_AFTER_MS,
  type TimerConfig,
} from "./config";

/** The session type that follows a session that just ended. */
export function nextKind(
  finished: SessionKind,
  outcome: SessionOutcome,
  cycleFocusCount: number,
  config: TimerConfig = DEFAULT_TIMER_CONFIG,
): SessionKind {
  if (finished !== "focus") return "focus";
  const earnedLongBreak =
    outcome === "completed" &&
    cycleFocusCount > 0 &&
    cycleFocusCount % config.sessionsPerCycle === 0;
  return earnedLongBreak ? "long_break" : "short_break";
}

/** Which session type to offer while nothing is running (e.g. after launch). */
export function suggestedKind(
  state: PomodoroState,
  now: number,
  config: TimerConfig = DEFAULT_TIMER_CONFIG,
): SessionKind {
  const last = state.lastEnded;
  if (!last || last.endedAt === null) return "focus";
  if (now - last.endedAt > STALE_AFTER_MS) return "focus";
  if (last.kind === "focus" && last.outcome !== "completed") return "focus";
  return nextKind(last.kind, last.outcome ?? "stopped", state.cycleFocusCount, config);
}

/** The focus session number that is next or running. */
export function sessionNumber(
  cycleFocusCount: number,
  config: TimerConfig = DEFAULT_TIMER_CONFIG,
): number {
  return (cycleFocusCount % config.sessionsPerCycle) + 1;
}

/** Does the session that follows `finished` start by itself? (Settings > Focus timer) */
export function autoStartsNext(finished: SessionKind, config: TimerConfig): boolean {
  return finished === "focus" ? config.autoStartBreaks : config.autoStartFocus;
}

export function remainingMs(session: Session, now: number): number {
  if (session.pausedRemainingMs !== null) return session.pausedRemainingMs;
  return Math.max(session.endsAt - now, 0);
}

/** Elapsed fraction of the session, from 0 to 1. */
export function progress(remaining: number, planned: number): number {
  if (planned <= 0) return 0;
  return Math.min(Math.max(1 - remaining / planned, 0), 1);
}

/** Remaining fraction of the session, from 0 to 1. */
export function remainingShare(remaining: number, planned: number): number {
  if (planned <= 0) return 0;
  return Math.min(Math.max(remaining / planned, 0), 1);
}

/** mm:ss, rounding up so a full session reads 25:00 and 00:00 means done. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(ms, 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}