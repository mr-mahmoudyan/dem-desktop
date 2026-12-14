// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replaceSettings } from "@/app/settingsStore";
import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import type { TimerSnapshot } from "@/core/types";

const bridge = vi.hoisted(() => ({
  current: vi.fn(),
  onSnapshot: vi.fn(),
  sendCommand: vi.fn(),
  openMain: vi.fn(),
  hidePopover: vi.fn(),
  push: null as null | ((s: TimerSnapshot) => void),
}));
vi.mock("@/platform", () => ({ timerBridge: bridge }));

import { MiniPopover } from "./MiniPopover";

const NOW = new Date(2026, 11, 12, 10, 0, 0).getTime();
const MIN = 60_000;

const snap = (over: Partial<TimerSnapshot> = {}): TimerSnapshot => ({
  status: "paused",
  kind: "focus",
  endsAt: 0,
  remainingMs: 16 * MIN + 42_000,
  title: "Write the launch copy",
  session: 3,
  plannedMs: 25 * MIN,
  ...over,
});

/** How much of the ring is drawn in the accent colour, 0 to 1. */
function drawnShare(): number {
  const circles = document.querySelectorAll("svg circle");
  const progress = circles[circles.length - 1];
  const length = 2 * Math.PI * 50;
  return (length - Number(progress.getAttribute("stroke-dashoffset") ?? length)) / length;
}

async function mount(s: TimerSnapshot) {
  bridge.current.mockResolvedValue(s);
  render(<MiniPopover />);
  await waitFor(() => expect(bridge.current).toHaveBeenCalled());
}

beforeEach(() => {
  replaceSettings(DEFAULT_SETTINGS);
  bridge.push = null;
  bridge.onSnapshot.mockImplementation(async (cb: (s: TimerSnapshot) => void) => {
    bridge.push = cb;
    return () => undefined;
  });
  bridge.sendCommand.mockResolvedValue(undefined);
  bridge.openMain.mockResolvedValue(undefined);
  bridge.hidePopover.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("mini timer popover", () => {
  it("shows the session, the time and the task, with Resume while paused", async () => {
    await mount(snap());
    expect(await screen.findByText("Pomodoro · Session 3 of 4")).toBeTruthy();
    expect(screen.getByText("16:42")).toBeTruthy();
    expect(screen.getByText("Write the launch copy")).toBeTruthy();
    const dragRegion = document.querySelector("[data-tauri-drag-region]") as HTMLElement;
    expect(dragRegion.style.cursor).toBe("");
    fireEvent.mouseDown(dragRegion, { button: 0 });
    expect(dragRegion.style.cursor).toBe("grabbing");
    fireEvent.mouseUp(window, { button: 0 });
    expect(dragRegion.style.cursor).toBe("");
    expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skip" }).hasAttribute("disabled")).toBe(false);
  });

  it("shows Pause while running, counting down from the end time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    await mount(snap({ status: "running", endsAt: NOW + 10 * MIN, remainingMs: 0 }));
    expect(await screen.findByText("10:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("draws the time left, as the design does: 40 percent of the ring at 10 of 25 minutes left", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    await mount(snap({ status: "running", endsAt: NOW + 10 * MIN, remainingMs: 0 }));
    await screen.findByText("10:00");
    expect(drawnShare()).toBeCloseTo(0.4, 2);
  });

  it("draws a full ring when a session is about to start, and an extended break against its new length", async () => {
    await mount(snap({ status: "idle", title: null, remainingMs: 25 * MIN }));
    await screen.findByText("25:00");
    expect(drawnShare()).toBeCloseTo(1, 2);
    cleanup();

    // A 5 minute break extended to 7: 6 minutes left is 6/7 of the ring.
    await mount(snap({ kind: "short_break", status: "paused", title: null, remainingMs: 6 * MIN, plannedMs: 7 * MIN }));
    await screen.findByText("06:00");
    expect(drawnShare()).toBeCloseTo(6 / 7, 2);
  });

  it("names a break and leaves the task line out", async () => {
    await mount(snap({ kind: "short_break", status: "running", endsAt: NOW + 4 * MIN, title: null, plannedMs: 5 * MIN }));
    expect(await screen.findByText("Pomodoro · Short break")).toBeTruthy();
    expect(screen.queryByText("No task selected")).toBeNull();
  });

  it("is ready to start when idle, and Skip is off", async () => {
    await mount(snap({ status: "idle", title: null, remainingMs: 25 * MIN }));
    expect(await screen.findByText("25:00")).toBeTruthy();
    expect(screen.getByText("No task selected")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skip" }).hasAttribute("disabled")).toBe(true);
  });

  it("follows new snapshots", async () => {
    await mount(snap());
    await screen.findByText("16:42");
    act(() => bridge.push?.(snap({ remainingMs: 15 * MIN, session: 4 })));
    expect(await screen.findByText("15:00")).toBeTruthy();
    expect(screen.getByText("Pomodoro · Session 4 of 4")).toBeTruthy();
  });

  it("sends the buttons to the main window and stays open", async () => {
    const user = userEvent.setup();
    await mount(snap());
    await user.click(await screen.findByRole("button", { name: "Resume" }));
    expect(bridge.sendCommand).toHaveBeenLastCalledWith("toggle");
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(bridge.sendCommand).toHaveBeenLastCalledWith("skip");
    expect(bridge.hidePopover).not.toHaveBeenCalled();
  });

  it("Open DEM brings the main window forward and closes the popover", async () => {
    const user = userEvent.setup();
    await mount(snap());
    await user.click(await screen.findByRole("button", { name: "Open DEM" }));
    expect(bridge.openMain).toHaveBeenCalledTimes(1);
    expect(bridge.hidePopover).toHaveBeenCalledTimes(1);
  });

  it("Esc closes it", async () => {
    const user = userEvent.setup();
    await mount(snap());
    await screen.findByText("16:42");
    await user.keyboard("{Escape}");
    expect(bridge.hidePopover).toHaveBeenCalledTimes(1);
  });

  it("suppresses the browser context menu on right-click", async () => {
    await mount(snap());
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    document.querySelector("[data-tauri-drag-region]")?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("closes from the close button", async () => {
    const user = userEvent.setup();
    await mount(snap());
    await user.click(await screen.findByRole("button", { name: "Close mini timer" }));
    expect(bridge.hidePopover).toHaveBeenCalledTimes(1);
  });

  it("copes with a timer that has not published yet", async () => {
    bridge.current.mockRejectedValue("no timer");
    render(<MiniPopover />);
    expect(await screen.findByText("Pomodoro · Session 1 of 4")).toBeTruthy();
    expect(screen.getByText("00:00")).toBeTruthy();
  });

  it("counts sessions against the cycle you chose", async () => {
    replaceSettings({ ...DEFAULT_SETTINGS, "timer.sessions_before_long_break": 6 });
    await mount(snap({ session: 5 }));
    expect(await screen.findByText("Pomodoro · Session 5 of 6")).toBeTruthy();
  });

  it("uses your session length for the ring before the first snapshot has a plan", async () => {
    replaceSettings({ ...DEFAULT_SETTINGS, "timer.focus_minutes": 50 });
    await mount(snap({ status: "paused", plannedMs: 0, remainingMs: 25 * MIN }));
    await screen.findByText("25:00");
    const circles = document.querySelectorAll("svg circle");
    const length = 2 * Math.PI * 50;
    const drawn = (length - Number(circles[circles.length - 1].getAttribute("stroke-dashoffset"))) / length;
    expect(drawn).toBeCloseTo(0.5, 2); // 25 of 50 minutes left
  });
});