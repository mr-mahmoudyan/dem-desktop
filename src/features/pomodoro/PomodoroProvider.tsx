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
import { useTranslation } from "@/app/i18n";
import { getSettings, useTimerConfig } from "@/app/settingsStore";
import type { TFunction } from "i18next";
import {
  autoStartsNext,
  nextKind,
  remainingMs,
  sessionNumber,
  suggestedKind,
} from "@/core/pomodoro/cycle";
import type {
  PomodoroState,
  Session,
  SessionKind,
  TimerSnapshot,
} from "@/core/types";
import {
  notify,
  playChime,
  repos,
  timerBridge,
  unlockAudio,
} from "@/platform";
import {
  loadTarget,
  onTargetSaved,
  sameTarget,
  saveTarget,
  type FocusTarget,
} from "./focusTarget";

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
  /** Id of the most recently finished session; changes when one ends. */
  lastEndedId: string | null;
  /** The project and task the next focus session counts toward. */
  target: FocusTarget;
  setTarget: (target: FocusTarget) => void;
  error: string | null;
  selectKind: (kind: SessionKind) => void;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: () => Promise<void>;
  skip: () => Promise<void>;
  /** Adds time to the running or paused break ("Add 2 minutes"). */
  extend: (seconds: number) => Promise<void>;
}

const PomodoroContext = createContext<PomodoroApi | null>(null);

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return fallback;
}

function announcement(finished: SessionKind, next: SessionKind, t: TFunction): [string, string] {
  const nextLabel = t(`timer.${next === "focus" ? "focus" : next === "short_break" ? "shortBreak" : "longBreak"}`);
  if (finished === "focus") {
    return [
      t("timer.focusComplete"),
      t("timer.breakBody", { label: nextLabel }),
    ];
  }
  return [t("timer.breakOver"), t("timer.nextFocusBody")];
}

/** Settings > Notifications, read when a session ends. */
function notificationPrefs(): { desktop: boolean; sound: boolean } {
  const settings = getSettings();
  return {
    desktop: settings["notifications.desktop"],
    sound: settings["notifications.sound"],
  };
}

/**
 * Owns the timer for the whole app, so a session keeps ticking, and ends with
 * a sound and a notification, even while another page is open or the window
 * is hidden. The database is the source of truth: it stores the absolute end
 * time. The tray icon and the floating timer mirror this state.
 */
export function PomodoroProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [state, setState] = useState<PomodoroState | null>(null);
  const [selected, setSelected] = useState<SessionKind>("focus");
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [target, setTargetState] = useState<FocusTarget>(loadTarget);
  const completing = useRef(false);
  const targetRef = useRef(target);
  targetRef.current = target;
  const config = useTimerConfig();
  const configRef = useRef(config);
  configRef.current = config;

  const active = state?.active ?? null;
  const running = active !== null && active.pausedRemainingMs === null;

  const setTarget = useCallback((next: FocusTarget) => {
    setTargetState(next);
    saveTarget(next);
  }, []);

  // Other pages choose what to work on ("Start focus"). Take it over while idle; a running
  // session keeps the task it started with, and the choice is picked up when it ends.
  const busyRef = useRef(false);
  busyRef.current = active !== null;
  useEffect(
    () =>
      onTargetSaved((next) => {
        if (!busyRef.current) setTargetState(next);
      }),
    [],
  );
  const loaded = state !== null;
  useEffect(() => {
    if (!loaded || active !== null) return;
    const stored = loadTarget();
    setTargetState((current) => (sameTarget(current, stored) ? current : stored));
  }, [loaded, active]);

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
        setSelected(suggestedKind(fresh, Date.now(), configRef.current));
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e, t("common.somethingWentWrong")));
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
        plannedSeconds: configRef.current.durationSeconds[kind],
        taskId: kind === "focus" ? targetRef.current.taskId : null,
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
        const next = nextKind(session.kind, "completed", fresh.cycleFocusCount, configRef.current);
        setSelected(next);

        const { sound, desktop } = notificationPrefs();
        if (sound) playChime();
        if (desktop) {
          const [title, body] = announcement(session.kind, next, t);
          void notify(title, body);
        }

        if (autoStartsNext(session.kind, configRef.current)) await startKind(next);
      } catch (e) {
        setError(errorMessage(e, t("common.somethingWentWrong")));
      } finally {
        completing.current = false;
      }
    },
    [refresh, startKind, t],
  );

  const remaining = active
    ? remainingMs(active, now)
    : config.durationSeconds[selected] * 1000;

  useEffect(() => {
    if (active && running && remaining <= 0) void complete(active);
  }, [active, running, remaining, complete]);

  const run = useCallback(async (action: () => Promise<void>) => {
    try {
      setError(null);
      await action();
    } catch (e) {
      setError(errorMessage(e, t("common.somethingWentWrong")));
    }
  }, [t]);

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
        setSelected(nextKind(active.kind, "stopped", fresh.cycleFocusCount, configRef.current));
      }),
    [run, active, refresh],
  );

  const extend = useCallback(
    (seconds: number) =>
      run(async () => {
        if (!active || active.kind === "focus") return;
        await repos.sessions.extend(active.id, seconds);
        await refresh();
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
    (active ? active.plannedSeconds : config.durationSeconds[selected]) * 1000;

  // Mirror the timer to the tray icon and the floating timer.
  const snapshot = useMemo<TimerSnapshot>(
    () => ({
      status: active ? (running ? "running" : "paused") : "idle",
      kind,
      endsAt: active?.endsAt ?? 0,
      remainingMs: active
        ? (active.pausedRemainingMs ?? 0)
        : config.durationSeconds[selected] * 1000,
      title: kind === "focus" ? target.taskTitle : null,
      session: sessionNumber(state?.cycleFocusCount ?? 0, config),
      plannedMs,
    }),
    [active, running, kind, selected, target.taskTitle, state?.cycleFocusCount, plannedMs, config],
  );
  const ready = state !== null;
  useEffect(() => {
    if (ready) void timerBridge.publish(snapshot).catch(() => undefined);
  }, [ready, snapshot]);

  // Commands from the tray menu and the floating timer.
  const actions = useRef({ idle: true, running: false, start, pause, resume, skip });
  actions.current = { idle: active === null, running, start, pause, resume, skip };
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    timerBridge
      .onCommand((command) => {
        const a = actions.current;
        if (command === "skip") {
          if (!a.idle) void a.skip();
        } else if (a.idle) void a.start();
        else if (a.running) void a.pause();
        else void a.resume();
      })
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const value = useMemo<PomodoroApi>(
    () => ({
      ready,
      active,
      kind,
      running,
      paused: active !== null && !running,
      remainingMs: remaining,
      plannedMs,
      sessionNumber: sessionNumber(state?.cycleFocusCount ?? 0, config),
      lastEndedId: state?.lastEnded?.id ?? null,
      target,
      setTarget,
      error,
      selectKind,
      start,
      pause,
      resume,
      reset,
      skip,
      extend,
    }),
    [ready, state, active, kind, running, remaining, plannedMs, target, setTarget, error, selectKind, start, pause, resume, reset, skip, extend, config],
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
