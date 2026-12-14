// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeApi, mockPomodoro, session } from "@/features/pomodoro/testing";

const nav = vi.hoisted(() => ({ handler: null as null | ((path: string) => void), stop: vi.fn() }));
vi.mock("@/platform/navigation", () => ({
  navigation: {
    onNavigate: async (h: (path: string) => void) => {
      nav.handler = h;
      return nav.stop;
    },
  },
}));
vi.mock("@/features/pomodoro/PomodoroProvider", async () => {
  const t = await import("@/features/pomodoro/testing");
  return { usePomodoro: t.useMockPomodoro, PomodoroProvider: ({ children }: { children: unknown }) => children };
});

import { RootLayout } from "./RootLayout";

function mount(url: string) {
  const page = (text: string) => () => <h1>{text}</h1>;
  const router = createMemoryRouter(
    [
      {
        Component: RootLayout,
        children: [
          { path: "/pomodoro", Component: page("Timer page") },
          { path: "/deep-focus", Component: page("Deep focus screen") },
          { path: "/break", Component: page("Break screen") },
          { path: "/inbox", Component: page("Inbox page") },
          { path: "/review", Component: page("Review page") },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const focus = (over = {}) => makeApi({ active: session("focus"), running: true, ...over });
const rest = (over = {}) => makeApi({ active: session("short_break", { id: "b1" }), kind: "short_break", running: true, ...over });

beforeEach(() => {
  nav.handler = null;
  mockPomodoro.set(makeApi());
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("full-window screens follow the timer", () => {
  it("deep focus without a session goes back to the timer page", async () => {
    mockPomodoro.set(makeApi({ active: null }));
    const router = mount("/deep-focus");
    await waitFor(() => expect(router.state.location.pathname).toBe("/pomodoro"));
  });

  it("deep focus with a running session stays", async () => {
    mockPomodoro.set(focus());
    mount("/deep-focus");
    expect(await screen.findByText("Deep focus screen")).toBeTruthy();
  });

  it("does not judge before the timer has loaded", async () => {
    mockPomodoro.set(makeApi({ ready: false, active: null }));
    mount("/deep-focus");
    expect(await screen.findByText("Deep focus screen")).toBeTruthy();
  });

  it("a break that starts during deep focus moves to the break screen", async () => {
    mockPomodoro.set(focus());
    const router = mount("/deep-focus");
    await screen.findByText("Deep focus screen");
    act(() => mockPomodoro.set(rest()));
    await waitFor(() => expect(router.state.location.pathname).toBe("/break"));
  });

  it("a break that starts while you are on the timer page takes over", async () => {
    mockPomodoro.set(focus());
    const router = mount("/pomodoro");
    await screen.findByText("Timer page");
    act(() => mockPomodoro.set(rest()));
    await waitFor(() => expect(router.state.location.pathname).toBe("/break"));
  });

  it("a break that starts while you work elsewhere does not interrupt you", async () => {
    mockPomodoro.set(focus());
    const router = mount("/inbox");
    await screen.findByText("Inbox page");
    act(() => mockPomodoro.set(rest()));
    await new Promise((r) => setTimeout(r, 30));
    expect(router.state.location.pathname).toBe("/inbox");
    // ...and opening the timer page later does not pull you into a break that began long ago.
    await act(() => router.navigate("/pomodoro"));
    await new Promise((r) => setTimeout(r, 30));
    expect(router.state.location.pathname).toBe("/pomodoro");
  });

  it("the break screen goes back when the break is skipped or the next session starts", async () => {
    mockPomodoro.set(rest());
    const router = mount("/break");
    await screen.findByText("Break screen");
    act(() => mockPomodoro.set(focus({ active: session("focus", { id: "f2" }) })));
    await waitFor(() => expect(router.state.location.pathname).toBe("/pomodoro"));
  });

  it("the break screen without a break goes to the timer page", async () => {
    mockPomodoro.set(makeApi({ active: null }));
    const router = mount("/break");
    await waitFor(() => expect(router.state.location.pathname).toBe("/pomodoro"));
  });
});

describe("pages requested by other windows", () => {
  it("opens the page the floating timer menu asks for", async () => {
    const router = mount("/pomodoro");
    await waitFor(() => expect(nav.handler).not.toBeNull());
    await act(async () => {
      nav.handler?.("/inbox");
    });
    await waitFor(() => expect(router.state.location.pathname).toBe("/inbox"));
    await act(async () => {
      nav.handler?.("/review");
    });
    await waitFor(() => expect(router.state.location.pathname).toBe("/review"));
  });

  it("stops listening when it unmounts", async () => {
    mount("/pomodoro");
    await waitFor(() => expect(nav.handler).not.toBeNull());
    cleanup();
    expect(nav.stop).toHaveBeenCalled();
  });
});