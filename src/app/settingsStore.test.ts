// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/platform/settingsRepository", () => ({
  settingsRepository: { all: vi.fn(), set: vi.fn().mockResolvedValue(""), onChanged: vi.fn() },
}));

import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import { replaceSettings } from "./settingsStore";
import { initTheme, setTheme } from "./theme";

let systemDark = false;
let notify: () => void = () => undefined;

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: systemDark,
    media: query,
    addEventListener: (_: string, cb: () => void) => (notify = cb),
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  initTheme();
});
beforeEach(() => {
  systemDark = false;
  replaceSettings(DEFAULT_SETTINGS);
});
afterEach(() => document.documentElement.classList.remove("dark"));

const isDark = () => document.documentElement.classList.contains("dark");

describe("theme", () => {
  it("follows the system when set to System", () => {
    systemDark = true;
    replaceSettings({ ...DEFAULT_SETTINGS, "appearance.theme": "system" });
    expect(isDark()).toBe(true);
    systemDark = false;
    notify();
    expect(isDark()).toBe(false);
  });

  it("ignores the system when Light or Dark is chosen", () => {
    systemDark = true;
    replaceSettings({ ...DEFAULT_SETTINGS, "appearance.theme": "light" });
    expect(isDark()).toBe(false);
    systemDark = false;
    replaceSettings({ ...DEFAULT_SETTINGS, "appearance.theme": "dark" });
    expect(isDark()).toBe(true);
    notify(); // a system change does not matter now
    expect(isDark()).toBe(true);
  });

  it("changes the screen at once when you choose a theme", async () => {
    await setTheme("dark");
    expect(isDark()).toBe(true);
    await setTheme("light");
    expect(isDark()).toBe(false);
  });
});