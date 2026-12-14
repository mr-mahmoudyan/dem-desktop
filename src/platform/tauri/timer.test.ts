import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  emit: vi.fn(),
  listen: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: tauri.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ emit: tauri.emit, listen: tauri.listen }));

import { timerBridge } from "./timer";

beforeEach(() => {
  vi.clearAllMocks();
  tauri.invoke.mockResolvedValue(undefined);
  tauri.emit.mockResolvedValue(undefined);
});

describe("other bridge calls", () => {
  it("sends commands and published state to the right place", async () => {
    await timerBridge.sendCommand("skip");
    expect(tauri.emit).toHaveBeenCalledWith("timer-command", "skip");
    await timerBridge.hidePopover();
    expect(tauri.invoke).toHaveBeenCalledWith("hide_popover");
    await timerBridge.hideMini();
    expect(tauri.invoke).toHaveBeenCalledWith("set_floating_visible", { visible: false });
    await timerBridge.openMain();
    expect(tauri.invoke).toHaveBeenCalledWith("show_main_window");
  });
});