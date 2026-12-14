// Helpers for tests that need a timer without running one.
import { useSyncExternalStore } from "react";
import { vi } from "vitest";
import type { Session, SessionKind } from "@/core/types";
import { EMPTY_TARGET } from "./focusTarget";
import type { PomodoroApi } from "./PomodoroProvider";

export function session(kind: SessionKind, over: Partial<Session> = {}): Session {
  return {
    id: "s1",
    taskId: null,
    kind,
    plannedSeconds: kind === "focus" ? 1500 : 300,
    startedAt: 0,
    endsAt: 0,
    pausedRemainingMs: null,
    endedAt: null,
    outcome: null,
    focusedMs: 0,
    ...over,
  };
}

export function makeApi(over: Partial<PomodoroApi> = {}): PomodoroApi {
  const done = () => vi.fn().mockResolvedValue(undefined);
  return {
    ready: true,
    active: null,
    kind: "focus",
    running: false,
    paused: false,
    remainingMs: 25 * 60_000,
    plannedMs: 25 * 60_000,
    sessionNumber: 1,
    lastEndedId: null,
    target: EMPTY_TARGET,
    setTarget: vi.fn(),
    error: null,
    selectKind: vi.fn(),
    start: done(),
    pause: done(),
    resume: done(),
    reset: done(),
    skip: done(),
    extend: done(),
    ...over,
  };
}

let current = makeApi();
const listeners = new Set<() => void>();

/** The timer the mocked `usePomodoro` returns. `set` re-renders everything that uses it. */
export const mockPomodoro = {
  get: () => current,
  set(next: PomodoroApi) {
    current = next;
    listeners.forEach((l) => l());
  },
};

export function useMockPomodoro(): PomodoroApi {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}