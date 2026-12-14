// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PomodoroApi } from "./PomodoroProvider";
import { makeApi, mockPomodoro, session } from "./testing";

vi.mock("./PomodoroProvider", async () => {
  const t = await import("./testing");
  return { usePomodoro: t.useMockPomodoro, PomodoroProvider: ({ children }: { children: unknown }) => children };
});

import { BreakPage } from "./BreakPage";

const onBreak = (over: Partial<PomodoroApi> = {}) =>
  makeApi({
    active: session("short_break"),
    kind: "short_break",
    running: true,
    remainingMs: 4 * 60_000 + 12_000,
    plannedMs: 5 * 60_000,
    target: { projectId: "p", projectTitle: "Website", taskId: "t", taskTitle: "Design the hero" },
    ...over,
  });

function mount() {
  const router = createMemoryRouter(
    [
      { path: "/break", Component: BreakPage },
      { path: "/pomodoro", Component: () => <h1>Timer page</h1> },
    ],
    { initialEntries: ["/break"] },
  );
  const view = render(<RouterProvider router={router} />);
  return { router, ...view };
}

beforeEach(() => mockPomodoro.set(onBreak()));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Break screen", () => {
  it("shows the break, the time, the three suggestions and what comes next", () => {
    mount();
    expect(screen.getByText("Short break")).toBeTruthy();
    expect(screen.getByText("04:12")).toBeTruthy();
    for (const text of ["Stand up and stretch", "Drink some water", "Look away from the screen"]) {
      expect(screen.getByRole("checkbox", { name: text })).toBeTruthy();
    }
    expect(screen.getByText("Next: Design the hero")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Short break timer, 16 percent of the break complete" })).toBeTruthy();
  });

  it("names a long break, and a paused one", () => {
    mockPomodoro.set(onBreak({ active: session("long_break"), kind: "long_break" }));
    mount();
    expect(screen.getByText("Long break")).toBeTruthy();
    cleanup();

    mockPomodoro.set(onBreak({ running: false, paused: true }));
    mount();
    expect(screen.getByText("Short break · Paused")).toBeTruthy();
  });

  it("says what comes next when no task is chosen", () => {
    mockPomodoro.set(onBreak({ target: { projectId: null, projectTitle: null, taskId: null, taskTitle: null } }));
    mount();
    expect(screen.getByText("Next: Focus session")).toBeTruthy();
  });

  it("skips the break", async () => {
    const user = userEvent.setup();
    const api = onBreak();
    mockPomodoro.set(api);
    mount();
    await user.click(screen.getByRole("button", { name: "Skip break" }));
    expect(api.skip).toHaveBeenCalledTimes(1);
  });

  it("adds two minutes", async () => {
    const user = userEvent.setup();
    const api = onBreak();
    mockPomodoro.set(api);
    mount();
    await user.click(screen.getByRole("button", { name: "Add 2 minutes" }));
    expect(api.extend).toHaveBeenCalledWith(120);
  });

  it("lets the suggestions be ticked, and clears them for the next break", async () => {
    const user = userEvent.setup();
    mount();
    const water = screen.getByRole("checkbox", { name: "Drink some water" }) as HTMLInputElement;
    await user.click(water);
    expect(water.checked).toBe(true);

    act(() => mockPomodoro.set(onBreak({ active: session("short_break", { id: "s2" }) })));
    await waitFor(() =>
      expect((screen.getByRole("checkbox", { name: "Drink some water" }) as HTMLInputElement).checked).toBe(false),
    );
  });

  it("leaves with Esc or the button, and the break keeps running", async () => {
    const user = userEvent.setup();
    const api = onBreak();
    mockPomodoro.set(api);
    const a = mount();
    await user.click(screen.getByRole("button", { name: /Back to DEM/ }));
    expect(a.router.state.location.pathname).toBe("/pomodoro");
    a.unmount();

    const b = mount();
    await user.keyboard("{Escape}");
    expect(b.router.state.location.pathname).toBe("/pomodoro");
    expect(api.skip).not.toHaveBeenCalled();
  });
});