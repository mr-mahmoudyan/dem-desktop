import { useSyncExternalStore } from "react";

export type ThemeSetting = "system" | "light" | "dark";

const KEY = "dem-theme";

function read(): ThemeSetting {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* storage unavailable */
  }
  return "system";
}

let current: ThemeSetting = read();
const listeners = new Set<() => void>();

function apply(setting: ThemeSetting) {
  const dark =
    setting === "dark" ||
    (setting === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function initTheme() {
  apply(current);
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (current === "system") apply("system");
    });
}

export function setTheme(next: ThemeSetting) {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage unavailable */
  }
  apply(next);
  listeners.forEach((l) => l());
}

export function useTheme(): ThemeSetting {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}