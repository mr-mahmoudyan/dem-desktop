import type { SessionKind } from "../types";

export const DURATION_SECONDS: Record<SessionKind, number> = {
    focus: 25 * 60,
    short_break: 5 * 60,
    long_break: 15 * 60,
};

export const KIND_LABEL: Record<SessionKind, string> = {
    focus: "Focus",
    short_break: "Short break",
    long_break: "Long break",
};

/** A long break after this many completed focus sessions. */
export const SESSIONS_PER_CYCLE = 4;

/** When a session ends, start the next one automatically. */
export const AUTO_START_NEXT = true;

/** After this long idle, a new launch starts with Focus again. */
export const STALE_AFTER_MS = 60 * 60 * 1000;
