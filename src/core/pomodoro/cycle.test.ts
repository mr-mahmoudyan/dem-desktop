import { describe, expect, it } from "vitest";
import type { PomodoroState, Session } from "../types";
import { DEFAULT_TIMER_CONFIG } from "./config";
import {
  autoStartsNext,
  formatClock,
  nextKind,
  progress,
  remainingMs,
  remainingShare,
  sessionNumber,
  suggestedKind,
} from "./cycle";

const NOW = 10_000_000;

function session(over: Partial<Session> = {}): Session {
  return {
    id: "s1",
    taskId: null,
    kind: "focus",
    plannedSeconds: 1500,
    startedAt: NOW - 1_500_000,
    endsAt: NOW,
    pausedRemainingMs: null,
    endedAt: NOW,
    outcome: "completed",
    focusedMs: 1_500_000,
    ...over,
  };
}

function state(last: Session | null, count: number): PomodoroState {
  return { active: null, lastEnded: last, cycleFocusCount: count };
}

describe("nextKind", () => {
  it("gives a short break after a completed focus session", () => {
    expect(nextKind("focus", "completed", 1)).toBe("short_break");
    expect(nextKind("focus", "completed", 3)).toBe("short_break");
  });
  it("gives a long break after every fourth completed focus session", () => {
    expect(nextKind("focus", "completed", 4)).toBe("long_break");
    expect(nextKind("focus", "completed", 8)).toBe("long_break");
  });
  it("never gives a long break for a skipped focus session", () => {
    expect(nextKind("focus", "stopped", 4)).toBe("short_break");
  });
  it("goes back to focus after any break", () => {
    expect(nextKind("short_break", "completed", 1)).toBe("focus");
    expect(nextKind("long_break", "stopped", 0)).toBe("focus");
  });
  it("uses the configured cycle length", () => {
    const config = { ...DEFAULT_TIMER_CONFIG, sessionsPerCycle: 3 };
    expect(nextKind("focus", "completed", 3, config)).toBe("long_break");
    expect(nextKind("focus", "completed", 4, config)).toBe("short_break");
    expect(suggestedKind(state(session(), 3), NOW + 1000, config)).toBe("long_break");
  });
  it("auto-starts the next session according to its kind", () => {
    expect(autoStartsNext("focus", DEFAULT_TIMER_CONFIG)).toBe(true);
    expect(autoStartsNext("short_break", DEFAULT_TIMER_CONFIG)).toBe(false);
    expect(
      autoStartsNext("long_break", {
        ...DEFAULT_TIMER_CONFIG,
        autoStartFocus: true,
      }),
    ).toBe(true);
  });
});

describe("suggestedKind", () => {
  it("starts with focus when there is no history", () => {
    expect(suggestedKind(state(null, 0), NOW)).toBe("focus");
  });
  it("offers the break that was earned", () => {
    expect(suggestedKind(state(session(), 2), NOW + 1000)).toBe("short_break");
    expect(suggestedKind(state(session(), 4), NOW + 1000)).toBe("long_break");
  });
  it("offers focus after a break or a stopped focus session", () => {
    expect(suggestedKind(state(session({ kind: "short_break" }), 1), NOW + 1000)).toBe("focus");
    expect(suggestedKind(state(session({ outcome: "stopped" }), 1), NOW + 1000)).toBe("focus");
  });
  it("starts fresh with focus after a long idle time", () => {
    expect(suggestedKind(state(session(), 2), NOW + 2 * 60 * 60 * 1000)).toBe("focus");
  });
});

describe("sessionNumber", () => {
  it("counts 1 to 4 and wraps", () => {
    expect([0, 1, 2, 3, 4, 5].map((count) => sessionNumber(count))).toEqual([1, 2, 3, 4, 1, 2]);
  });
  it("wraps at the configured cycle length", () => {
    const config = { ...DEFAULT_TIMER_CONFIG, sessionsPerCycle: 3 };
    expect([0, 1, 2, 3].map((count) => sessionNumber(count, config))).toEqual([1, 2, 3, 1]);
  });
});

describe("remainingMs and progress", () => {
  it("counts down to an absolute end time and never goes negative", () => {
    const running = session({ endedAt: null, outcome: null, endsAt: NOW + 5000 });
    expect(remainingMs(running, NOW)).toBe(5000);
    expect(remainingMs(running, NOW + 9000)).toBe(0);
  });
  it("uses the stored remaining time while paused", () => {
    const paused = session({ endedAt: null, outcome: null, pausedRemainingMs: 42_000 });
    expect(remainingMs(paused, NOW + 999_999)).toBe(42_000);
  });
  it("reports progress between 0 and 1", () => {
    expect(progress(1_500_000, 1_500_000)).toBe(0);
    expect(progress(0, 1_500_000)).toBe(1);
    expect(progress(750_000, 1_500_000)).toBe(0.5);
    expect(progress(-5, 100)).toBe(1);
  });
});

describe("formatClock", () => {
  it("formats mm:ss and rounds up", () => {
    expect(formatClock(1_500_000)).toBe("25:00");
    expect(formatClock(1_499_001)).toBe("25:00");
    expect(formatClock(1)).toBe("00:01");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(-50)).toBe("00:00");
    expect(formatClock(59_001)).toBe("01:00");
  });
});

describe("remainingShare", () => {
  it("is the part of the session still to go, between 0 and 1", () => {
    expect(remainingShare(25 * 60_000, 25 * 60_000)).toBe(1);
    expect(remainingShare(10 * 60_000, 25 * 60_000)).toBeCloseTo(0.4, 5);
    expect(remainingShare(0, 25 * 60_000)).toBe(0);
  });
  it("stays within bounds and copes with no plan", () => {
    expect(remainingShare(30 * 60_000, 25 * 60_000)).toBe(1);
    expect(remainingShare(-5, 25 * 60_000)).toBe(0);
    expect(remainingShare(1000, 0)).toBe(0);
  });
});