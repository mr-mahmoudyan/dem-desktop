import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { TimerCommand, TimerSnapshot } from "@/core/types";

/**
 * Connects the timer (in the main window) with the tray icon, the floating
 * timer window and the mini timer popover.
 */
export const timerBridge = {
  /** Main window: tell the tray, the floating timer and the popover what the timer is doing. */
  publish: (snapshot: TimerSnapshot) =>
    invoke<void>("timer_snapshot", { snapshot }),

  /** Floating timer and popover: the latest state, when they open. */
  current: () => invoke<TimerSnapshot>("timer_snapshot_get"),

  onSnapshot: (handler: (snapshot: TimerSnapshot) => void): Promise<UnlistenFn> =>
    listen<TimerSnapshot>("timer-snapshot", (event) => handler(event.payload)),

  /** Tray menu, floating timer and popover buttons send commands to the main window. */
  sendCommand: (command: TimerCommand) => emit("timer-command", command),

  onCommand: (handler: (command: TimerCommand) => void): Promise<UnlistenFn> =>
    listen<TimerCommand>("timer-command", (event) => handler(event.payload)),

  /** Brings the main window forward. */
  openMain: () => invoke<void>("show_main_window"),

  /** Popover: close itself. */
  hidePopover: () => invoke<void>("hide_popover"),

  /** Floating timer: hide itself without stopping the timer. */
  hideMini: () => invoke<void>("set_floating_visible", { visible: false }),
};