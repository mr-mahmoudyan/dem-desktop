import type { SessionKind } from "../types";

/** Things to do during a break, from the design. Only a reminder: nothing is saved. */
export const BREAK_SUGGESTIONS = [
  "Stand up and stretch",
  "Drink some water",
  "Look away from the screen",
] as const;

/** "Add 2 minutes" on the break screen. */
export const EXTEND_BREAK_SECONDS = 120;

const POMODORO = "/pomodoro";
const DEEP_FOCUS = "/deep-focus";
const BREAK = "/break";

export const isBreak = (kind: SessionKind): boolean => kind !== "focus";

/**
 * The full-window screens follow the timer. Returns the page to move to when the
 * current one no longer fits, or null to stay.
 *
 * - Deep focus needs a running or paused focus session. A break takes over from it.
 * - The break screen needs a break. When it ends, or is skipped, back to the timer page.
 * - A break that has just started takes over the timer page, but only the timer page:
 *   anyone working in another part of the app is not interrupted (the notification tells them).
 */
export function redirectFor(input: {
  pathname: string;
  active: { kind: SessionKind } | null;
  breakJustStarted: boolean;
}): string | null {
  const { pathname, active, breakJustStarted } = input;
  const onBreak = active !== null && isBreak(active.kind);

  if (pathname === DEEP_FOCUS) {
    if (onBreak) return BREAK;
    return active === null ? POMODORO : null;
  }
  if (pathname === BREAK) return onBreak ? null : POMODORO;
  if (pathname === POMODORO && onBreak && breakJustStarted) return BREAK;
  return null;
}