import { useSyncExternalStore } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";

export type ThemeSetting = "system" | "light" | "dark";

const KEY = "dem-theme";
const THEME_EVENT = "theme-setting-changed";

function isThemeSetting(value: unknown): value is ThemeSetting {
  return value === "light" || value === "dark" || value === "system";
}

function read(): ThemeSetting {
  try {
    const v = localStorage.getItem(KEY);
    if (isThemeSetting(v)) return v;
  } catch {
    /* storage unavailable */
  }
  return "system";
}

let current: ThemeSetting = read();
const listeners = new Set<() => void>();
let initialized = false;

function apply(setting: ThemeSetting) {
  const dark =
    setting === "dark" ||
    (setting === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function initTheme() {
  current = read();
  apply(current);
  if (initialized) return;
  initialized = true;

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (current === "system") apply("system");
    });

  window.addEventListener("storage", (event) => {
    if (event.key !== KEY || !isThemeSetting(event.newValue)) return;
    current = event.newValue;
    apply(current);
    listeners.forEach((l) => l());
  });

  if (isTauri()) {
    void listen<unknown>(THEME_EVENT, (event) => {
      if (!isThemeSetting(event.payload)) return;
      current = event.payload;
      apply(current);
      listeners.forEach((l) => l());
    }).catch((error) => console.error("Could not listen for theme changes", error));
  }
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
  if (isTauri()) {
    void emit(THEME_EVENT, next).catch((error) =>
      console.error("Could not sync theme to other windows", error),
    );
  }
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