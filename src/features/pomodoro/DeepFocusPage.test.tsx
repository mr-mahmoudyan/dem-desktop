// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replaceSettings } from "@/app/settingsStore";
import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import type { PomodoroApi } from "./PomodoroProvider";
import { makeApi, mockPomodoro, session } from "./testing";

const win = vi.hoisted(() => ({ setFullscreen: vi.fn() }));
vi.mock("@/platform/window", () => win);
vi.mock("./PomodoroProvider", async () => {
  const t = await import("./testing");
  return { usePomodoro: t.useMockPomodoro, PomodoroProvider: ({ children }: { children: unknown }) => children };
});

import { DeepFocusPage } from "./DeepFocusPage";

const focusing = (over: Partial<PomodoroApi> = {}) =>
  makeApi({
    active: session("focus"),
    running: true,
    remainingMs: 16 * 60_000 + 42_000,
    sessionNumber: 3,
    target: { projectId: "p", projectTitle: "Website", taskId: "t", taskTitle: "Write the launch copy" },
    ...over,
  });

function mount() {
  const router = createMemoryRouter(
    [
      { path: "/deep-focus", Component: DeepFocusPage },
      { path: "/pomodoro", Component: () => <h1>Timer page</h1> },
    ],
    { initialEntries: ["/deep-focus"] },
  );
  const view = render(<RouterProvider router={router} />);
  return { router, ...view };
}

beforeEach(() => {
  replaceSettings(DEFAULT_SETTINGS);
  win.setFullscreen.mockResolvedValue(undefined);
  mockPomodoro.set(focusing());
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Deep focus", () => {
  it("shows the task, the project, the time and the session, with the ring labelled", () => {
    mount();
    expect(screen.getByText("Write the launch copy")).toBeTruthy();
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.getByText("16:42")).toBeTruthy();
    expect(screen.getByText("Session 3 of 4")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Focus timer, 33 percent complete" })).toBeTruthy();
  });

  it("says so when there is no task", () => {
    mockPomodoro.set(focusing({ target: { projectId: null, projectTitle: null, taskId: null, taskTitle: null } }));
    mount();
    expect(screen.getByText("No task selected")).toBeTruthy();
  });

  it("pauses a running session and resumes a paused one", async () => {
    const user = userEvent.setup();
    const running = focusing();
    mockPomodoro.set(running);
    mount();
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(running.pause).toHaveBeenCalledTimes(1);

    cleanup();
    const paused = focusing({ running: false, paused: true });
    mockPomodoro.set(paused);
    mount();
    await user.click(screen.getByRole("button", { name: "Resume" }));
    expect(paused.resume).toHaveBeenCalledTimes(1);
  });

  it("ends the session", async () => {
    const user = userEvent.setup();
    const api = focusing();
    mockPomodoro.set(api);
    mount();
    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(api.reset).toHaveBeenCalledTimes(1);
  });

  it("leaves with the button or with Esc, and the session keeps running", async () => {
    const user = userEvent.setup();
    const api = focusing();
    mockPomodoro.set(api);
    const a = mount();
    await user.click(screen.getByRole("button", { name: /Exit deep focus/ }));
    expect(a.router.state.location.pathname).toBe("/pomodoro");
    a.unmount();

    const b = mount();
    await user.keyboard("{Escape}");
    expect(b.router.state.location.pathname).toBe("/pomodoro");
    expect(api.reset).not.toHaveBeenCalled();
    expect(api.pause).not.toHaveBeenCalled();
  });

  it("goes fullscreen while it is open and back when it closes", () => {
    const { unmount } = mount();
    expect(win.setFullscreen).toHaveBeenLastCalledWith(true);
    unmount();
    expect(win.setFullscreen).toHaveBeenLastCalledWith(false);
  });

  it("shows an error from the timer", () => {
    mockPomodoro.set(focusing({ error: "Could not pause" }));
    mount();
    expect(screen.getByRole("alert").textContent).toBe("Could not pause");
  });

  it("counts sessions against the cycle you chose", () => {
    replaceSettings({ ...DEFAULT_SETTINGS, "timer.sessions_before_long_break": 6 });
    mount();
    expect(screen.getByText("Session 3 of 6")).toBeTruthy();
  });
});