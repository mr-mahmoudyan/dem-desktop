// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeApi, mockPomodoro, session } from "./testing";

vi.mock("./PomodoroProvider", async () => {
  const t = await import("./testing");
  return { usePomodoro: t.useMockPomodoro, PomodoroProvider: ({ children }: { children: unknown }) => children };
});
vi.mock("./PomodoroPanel", () => ({ PomodoroPanel: () => null }));

import { PomodoroPage } from "./PomodoroPage";

function mount() {
  const router = createMemoryRouter(
    [
      { path: "/pomodoro", Component: PomodoroPage },
      { path: "/deep-focus", Component: () => <h1>Deep focus screen</h1> },
    ],
    { initialEntries: ["/pomodoro"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Deep focus button on the timer page", () => {
  it("starts a session first when nothing is running, then opens deep focus", async () => {
    const user = userEvent.setup();
    const api = makeApi();
    mockPomodoro.set(api);
    const router = mount();
    await user.click(await screen.findByRole("button", { name: "Deep focus" }));
    expect(api.start).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(router.state.location.pathname).toBe("/deep-focus"));
  });

  it("goes straight to deep focus when a session is running", async () => {
    const user = userEvent.setup();
    const api = makeApi({ active: session("focus"), running: true });
    mockPomodoro.set(api);
    const router = mount();
    await user.click(await screen.findByRole("button", { name: "Deep focus" }));
    expect(api.start).not.toHaveBeenCalled();
    await waitFor(() => expect(router.state.location.pathname).toBe("/deep-focus"));
  });

  it("is not offered for a break", async () => {
    mockPomodoro.set(makeApi({ kind: "short_break", plannedMs: 5 * 60_000, remainingMs: 5 * 60_000 }));
    mount();
    await screen.findByRole("button", { name: "Start" });
    expect(screen.queryByRole("button", { name: "Deep focus" })).toBeNull();
  });

  it("waits until the timer has loaded", async () => {
    mockPomodoro.set(makeApi({ ready: false }));
    mount();
    expect((await screen.findByRole("button", { name: "Deep focus" })).hasAttribute("disabled")).toBe(true);
  });
});