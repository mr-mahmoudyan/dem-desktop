import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AUTO_START_NEXT,
  DURATION_SECONDS,
  KIND_LABEL,
} from "@/core/pomodoro/config";
import {
  nextKind,
  remainingMs,
  sessionNumber,
  suggestedKind,
} from "@/core/pomodoro/cycle";
import type { PomodoroState, Session, SessionKind } from "@/core/types";
import { notify, playChime, repos, unlockAudio } from "@/platform";

export interface PomodoroApi {
  ready: boolean;
  active: Session | null;
  /** The running session's type, or the selected type while idle. */
  kind: SessionKind;
  running: boolean;
  paused: boolean;
  remainingMs: number;
  plannedMs: number;
  sessionNumber: number;
  error: string | null;
  selectKind: (kind: SessionKind) => void;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: () => Promise<void>;
  skip: () => Promise<void>;
}

const PomodoroContext = createContext<PomodoroApi | null>(null);

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

function announcement(finished: SessionKind, next: SessionKind): [string, string] {
  if (finished === "focus") {
    return [
      "Focus session complete",
      `Time for a ${KIND_LABEL[next].toLowerCase()}.`,
    ];
  }
  return ["Break over", "Ready for the next focus session."];
}

/**
 * Owns the timer for the whole app, so a session keeps ticking, and ends with
 * a sound and a notification, even while another page is open.
 * The database is the source of truth: it stores the absolute end time.
 */
export function PomodoroProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PomodoroState | null>(null);
  const [selected, setSelected] = useState<SessionKind>("focus");
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const completing = useRef(false);

  const active = state?.active ?? null;
  const running = active !== null && active.pausedRemainingMs === null;

  const refresh = useCallback(async () => {
    const fresh = await repos.sessions.state();
    setState(fresh);
    return fresh;
  }, []);

  // Load once. If the app was closed mid-session, this restores it.
  useEffect(() => {
    let cancelled = false;
    repos.sessions
      .state()
      .then((fresh) => {
        if (cancelled) return;
        setState(fresh);
        setSelected(suggestedKind(fresh, Date.now()));
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Tick only while running. Remaining time is derived from the end time.
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  const startKind = useCallback(
    async (kind: SessionKind) => {
      unlockAudio();
      await repos.sessions.start({
        kind,
        plannedSeconds: DURATION_SECONDS[kind],
      });
      await refresh();
    },
    [refresh],
  );

  const complete = useCallback(
    async (session: Session) => {
      if (completing.current) return;
      completing.current = true;
      try {
        await repos.sessions.finish(session.id, "completed");
        const fresh = await refresh();
        const next = nextKind(session.kind, "completed", fresh.cycleFocusCount);
        setSelected(next);

        playChime();
        const [title, body] = announcement(session.kind, next);
        void notify(title, body);

        if (AUTO_START_NEXT) await startKind(next);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        completing.current = false;
      }
    },
    [refresh, startKind],
  );

  const remaining = active
    ? remainingMs(active, now)
    : DURATION_SECONDS[selected] * 1000;

  useEffect(() => {
    if (active && running && remaining <= 0) void complete(active);
  }, [active, running, remaining, complete]);

  const run = useCallback(async (action: () => Promise<void>) => {
    try {
      setError(null);
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  const start = useCallback(() => run(() => startKind(selected)), [run, startKind, selected]);

  const pause = useCallback(
    () =>
      run(async () => {
        if (!active) return;
        await repos.sessions.pause(active.id);
        await refresh();
      }),
    [run, active, refresh],
  );

  const resume = useCallback(
    () =>
      run(async () => {
        if (!active) return;
        await repos.sessions.resume(active.id);
        await refresh();
      }),
    [run, active, refresh],
  );

  const reset = useCallback(
    () =>
      run(async () => {
        if (!active) return;
        await repos.sessions.finish(active.id, "stopped");
        await refresh();
        setSelected(active.kind);
      }),
    [run, active, refresh],
  );

  const skip = useCallback(
    () =>
      run(async () => {
        if (!active) return;
        await repos.sessions.finish(active.id, "stopped");
        const fresh = await refresh();
        setSelected(nextKind(active.kind, "stopped", fresh.cycleFocusCount));
      }),
    [run, active, refresh],
  );

  const selectKind = useCallback(
    (kind: SessionKind) => {
      if (!active) setSelected(kind);
    },
    [active],
  );

  const kind = active?.kind ?? selected;
  const plannedMs =
    (active ? active.plannedSeconds : DURATION_SECONDS[selected]) * 1000;

  const value = useMemo<PomodoroApi>(
    () => ({
      ready: state !== null,
      active,
      kind,
      running,
      paused: active !== null && !running,
      remainingMs: remaining,
      plannedMs,
      sessionNumber: sessionNumber(state?.cycleFocusCount ?? 0),
      error,
      selectKind,
      start,
      pause,
      resume,
      reset,
      skip,
    }),
    [state, active, kind, running, remaining, plannedMs, error, selectKind, start, pause, resume, reset, skip],
  );

  return (
    <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>
  );
}

export function usePomodoro(): PomodoroApi {
  const api = useContext(PomodoroContext);
  if (!api) throw new Error("usePomodoro must be used inside PomodoroProvider");
  return api;
}