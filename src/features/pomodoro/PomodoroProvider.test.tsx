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
vi.mock("@/platform", () => platform);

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
  localStorage.clear();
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
    expect(JSON.parse(localStorage.getItem("dem-focus-target") ?? "{}").taskTitle).toBe("New task");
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