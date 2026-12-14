import type { ThemeSetting } from "@/core/settings/types";
import { getSettings, subscribeSettings, updateSetting, useSetting } from "./settingsStore";

export type { ThemeSetting };

const current = (): ThemeSetting => getSettings()["appearance.theme"];

function apply(setting: ThemeSetting) {
  const dark =
    setting === "dark" ||
    (setting === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/** Call after the settings are loaded. Follows the setting, also when another window changes it. */
export function initTheme() {
  apply(current());
  subscribeSettings(() => apply(current()));
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (current() === "system") apply("system");
    });
}

export function setTheme(next: ThemeSetting): Promise<void> {
  return updateSetting("appearance.theme", next);
}

export function useTheme(): ThemeSetting {
  return useSetting("appearance.theme");
}