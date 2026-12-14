// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PomodoroState } from "@/core/types";

const platform = vi.hoisted(() => ({
  repos: { sessions: { state: vi.fn(), start: vi.fn(), pause: vi.fn(), resume: vi.fn(), finish: vi.fn(), extend: vi.fn() } },
  timerBridge: { publish: vi.fn(), onCommand: vi.fn() },
  notify: vi.fn(),
  playChime: vi.fn(),
  unlockAudio: vi.fn(),
}));
const settingsRepo = vi.hoisted(() => ({
  all: vi.fn(),
  set: vi.fn(),
  onChanged: vi.fn(),
}));
vi.mock("@/platform", () => platform);
vi.mock("@/platform/settingsRepository", () => ({ settingsRepository: settingsRepo }));

import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import { getSettings, replaceSettings } from "@/app/settingsStore";
import { saveTarget, type FocusTarget } from "./focusTarget";
import { PomodoroProvider, usePomodoro, type PomodoroApi } from "./PomodoroProvider";
import { session } from "./testing";

const MIN = 60_000;
const OLD: FocusTarget = { projectId: "p1", projectTitle: "Website", taskId: "t1", taskTitle: "Old task" };
const NEW: FocusTarget = { projectId: "p2", projectTitle: "Taxes", taskId: "t2", taskTitle: "New task" };

let api: PomodoroApi;
function Probe() {
  api = usePomodoro();
  return <span data-testid="task">{api.target.taskTitle ?? "none"}</span>;
}

const idle = (cycleFocusCount = 0): PomodoroState => ({ active: null, lastEnded: null, cycleFocusCount });
const running = (kind: "focus" | "short_break", over = {}): PomodoroState => ({
  active: session(kind, { id: "a1", endsAt: Date.now() + 10 * MIN, ...over }),
  lastEnded: null,
  cycleFocusCount: 0,
});

async function mount(first: PomodoroState, ...later: PomodoroState[]) {
  platform.repos.sessions.state.mockReset();
  platform.repos.sessions.state.mockResolvedValueOnce(first);
  for (const s of later) platform.repos.sessions.state.mockResolvedValueOnce(s);
  platform.repos.sessions.state.mockResolvedValue(later[later.length - 1] ?? first);
  render(
    <PomodoroProvider>
      <Probe />
    </PomodoroProvider>,
  );
  await waitFor(() => expect(api.ready).toBe(true));
}

beforeEach(() => {
  replaceSettings(DEFAULT_SETTINGS);
  settingsRepo.set.mockResolvedValue(undefined);
  platform.timerBridge.publish.mockResolvedValue(undefined);
  platform.timerBridge.onCommand.mockResolvedValue(() => undefined);
  platform.repos.sessions.finish.mockResolvedValue(undefined);
  platform.repos.sessions.extend.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("focus target chosen on another page", () => {
  it("is taken over while nothing runs", async () => {
    saveTarget(OLD);
    await mount(idle());
    expect(screen.getByTestId("task").textContent).toBe("Old task");
    act(() => saveTarget(NEW));
    expect(screen.getByTestId("task").textContent).toBe("New task");
  });

  it("does not change the task of a running session, and is picked up when it ends", async () => {
    saveTarget(OLD);
    await mount(running("focus"), idle());
    act(() => saveTarget(NEW)); // "Start focus" on another page while a session runs
    expect(screen.getByTestId("task").textContent).toBe("Old task");

    await act(async () => {
      await api.reset();
    });
    await waitFor(() => expect(screen.getByTestId("task").textContent).toBe("New task"));
  });

  it("keeps the choice made in the timer's own panel", async () => {
    await mount(idle());
    act(() => api.setTarget(NEW));
    expect(screen.getByTestId("task").textContent).toBe("New task");
    expect(JSON.parse(getSettings()["focus.target"]).taskTitle).toBe("New task");
  });
});

describe("what the tray, floating timer and popover are told", () => {
  it("includes the session number and the planned length", async () => {
    await mount(idle(2));
    await waitFor(() =>
      expect(platform.timerBridge.publish).toHaveBeenCalledWith(
        expect.objectContaining({ status: "idle", kind: "focus", session: 3, plannedMs: 25 * MIN }),
      ),
    );
  });
});

describe("adding time to a break", () => {
  it("extends the running break and publishes the longer plan", async () => {
    await mount(
      running("short_break", { plannedSeconds: 300 }),
      running("short_break", { plannedSeconds: 420 }),
    );
    await act(async () => {
      await api.extend(120);
    });
    expect(platform.repos.sessions.extend).toHaveBeenCalledWith("a1", 120);
    await waitFor(() =>
      expect(platform.timerBridge.publish).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "short_break", plannedMs: 7 * MIN })),
    );
    expect(api.plannedMs).toBe(7 * MIN);
  });

  it("does nothing for a focus session or when nothing runs", async () => {
    await mount(running("focus"));
    await act(async () => {
      await api.extend(120);
    });
    expect(platform.repos.sessions.extend).not.toHaveBeenCalled();
    cleanup();

    await mount(idle());
    await act(async () => {
      await api.extend(120);
    });
    expect(platform.repos.sessions.extend).not.toHaveBeenCalled();
  });

  it("shows the error when the break cannot be extended", async () => {
    platform.repos.sessions.extend.mockRejectedValueOnce("the break has already ended");
    await mount(running("short_break"));
    await act(async () => {
      await api.extend(120);
    });
    expect(api.error).toBe("the break has already ended");
  });
});

describe("timer rules from Settings", () => {
  const ended = (kind: "focus" | "short_break") => running(kind, { endsAt: Date.now() - 1000 });
  const after = (cycleFocusCount: number): PomodoroState => ({ active: null, lastEnded: null, cycleFocusCount });
  const settings = (over: Record<string, unknown>) => replaceSettings({ ...DEFAULT_SETTINGS, ...over });

  beforeEach(() => platform.repos.sessions.start.mockResolvedValue(session("focus")));

  it("starts a session with the length you chose", async () => {
    settings({ "timer.focus_minutes": 50, "timer.short_break_minutes": 8 });
    await mount(idle());
    expect(api.remainingMs).toBe(50 * MIN);
    expect(api.plannedMs).toBe(50 * MIN);
    await act(async () => {
      await api.start();
    });
    expect(platform.repos.sessions.start).toHaveBeenCalledWith({ kind: "focus", plannedSeconds: 3000, taskId: null });
    act(() => api.selectKind("short_break"));
    expect(api.remainingMs).toBe(8 * MIN);
  });

  it("starts the break by itself when a focus session ends, with your break length", async () => {
    settings({ "timer.short_break_minutes": 7 });
    await mount(ended("focus"), after(1));
    await waitFor(() =>
      expect(platform.repos.sessions.start).toHaveBeenCalledWith({ kind: "short_break", plannedSeconds: 420, taskId: null }),
    );
  });

  it("waits for you when breaks do not start by themselves", async () => {
    settings({ "timer.auto_start_breaks": false });
    await mount(ended("focus"), after(1));
    await waitFor(() => expect(api.kind).toBe("short_break"));
    expect(platform.repos.sessions.start).not.toHaveBeenCalled();
  });

  it("waits after a break by default, and starts focus when you ask for it", async () => {
    await mount(ended("short_break"), after(1));
    await waitFor(() => expect(api.kind).toBe("focus"));
    expect(platform.repos.sessions.start).not.toHaveBeenCalled();
    cleanup();

    settings({ "timer.auto_start_focus": true, "timer.focus_minutes": 40 });
    await mount(ended("short_break"), after(1));
    await waitFor(() =>
      expect(platform.repos.sessions.start).toHaveBeenCalledWith({ kind: "focus", plannedSeconds: 2400, taskId: null }),
    );
  });

  it("earns the long break after the number of sessions you chose", async () => {
    settings({ "timer.sessions_before_long_break": 2, "timer.long_break_minutes": 20 });
    await mount(ended("focus"), after(2));
    await waitFor(() =>
      expect(platform.repos.sessions.start).toHaveBeenCalledWith({ kind: "long_break", plannedSeconds: 1200, taskId: null }),
    );
  });

  it("counts the session number against your cycle, in the app and in what the tray is told", async () => {
    settings({ "timer.sessions_before_long_break": 6 });
    await mount(after(5));
    expect(api.sessionNumber).toBe(6);
    await waitFor(() => expect(platform.timerBridge.publish).toHaveBeenCalledWith(expect.objectContaining({ session: 6 })));
  });

  it("plays the sound and shows the notification when a session ends", async () => {
    await mount(ended("focus"), after(1));
    await waitFor(() => expect(platform.playChime).toHaveBeenCalledTimes(1));
    expect(platform.notify).toHaveBeenCalledTimes(1);
  });

  it("is quiet when sound and notifications are off", async () => {
    settings({ "notifications.sound": false, "notifications.desktop": false });
    await mount(ended("focus"), after(1));
    await waitFor(() => expect(platform.repos.sessions.finish).toHaveBeenCalled());
    await waitFor(() => expect(platform.repos.sessions.start).toHaveBeenCalled());
    expect(platform.playChime).not.toHaveBeenCalled();
    expect(platform.notify).not.toHaveBeenCalled();
  });

  it("can keep the sound and drop the notification, or the other way round", async () => {
    settings({ "notifications.desktop": false });
    await mount(ended("focus"), after(1));
    await waitFor(() => expect(platform.playChime).toHaveBeenCalledTimes(1));
    expect(platform.notify).not.toHaveBeenCalled();
    cleanup();
    vi.clearAllMocks();
    platform.timerBridge.publish.mockResolvedValue(undefined);
    platform.timerBridge.onCommand.mockResolvedValue(() => undefined);
    platform.repos.sessions.finish.mockResolvedValue(undefined);
    platform.repos.sessions.start.mockResolvedValue(session("focus"));

    settings({ "notifications.desktop": true, "notifications.sound": false });
    await mount(ended("focus"), after(1));
    await waitFor(() => expect(platform.notify).toHaveBeenCalledTimes(1));
    expect(platform.playChime).not.toHaveBeenCalled();
  });
});