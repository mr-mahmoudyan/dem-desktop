import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { Menu } from "@tauri-apps/api/menu";
import type { TimerCommand, TimerSnapshot } from "@/core/types";

/**
 * Connects the timer (in the main window) with the tray icon and the
 * floating timer window.
 */
export const timerBridge = {
  /** Main window: tell the tray and the floating timer what the timer is doing. */
  publish: (snapshot: TimerSnapshot) =>
    invoke<void>("timer_snapshot", { snapshot }),

  /** Floating timer: the latest state, when it opens. */
  current: () => invoke<TimerSnapshot>("timer_snapshot_get"),

  onSnapshot: (handler: (snapshot: TimerSnapshot) => void): Promise<UnlistenFn> =>
    listen<TimerSnapshot>("timer-snapshot", (event) => handler(event.payload)),

  /** Tray menu and floating timer buttons send commands to the main window. */
  sendCommand: (command: TimerCommand) => emit("timer-command", command),

  onCommand: (handler: (command: TimerCommand) => void): Promise<UnlistenFn> =>
    listen<TimerCommand>("timer-command", (event) => handler(event.payload)),

  /** Right-click menu of the floating timer. */
  async popupMenu(): Promise<void> {
    try {
      const menu = await Menu.new({
        items: [
          {
            id: "toggle",
            text: "Start or pause",
            action: () => void emit("timer-command", "toggle"),
          },
          {
            id: "open",
            text: "Open DEM",
            action: () => void invoke("show_main_window"),
          },
          {
            id: "close-timer",
            text: "Close timer",
            action: () => void invoke("set_floating_visible", { visible: false }),
          },
          { id: "quit", text: "Quit", action: () => void invoke("quit_app") },
        ],
      });
      await menu.popup();
    } catch (error) {
      console.warn("Could not open the menu", error);
    }
  },
};
