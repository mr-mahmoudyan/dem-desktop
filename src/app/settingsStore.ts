import { useMemo, useSyncExternalStore } from "react";
import type { TimerConfig } from "@/core/pomodoro/config";
import { DEFAULT_SETTINGS, parseSettings, serialize, timerConfig, toRaw, validate } from "@/core/settings/logic";
import type { SettingKey, Settings } from "@/core/settings/types";
import { settingsRepository as repo } from "@/platform/settingsRepository";

/**
 * Settings live in the database. They are loaded once before the first screen is drawn, so the
 * theme and the timer lengths are right from the start, and kept in memory after that.
 * Windows follow each other through the `setting-changed` event.
 */

let current: Settings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();
let syncing = false;

function emit() {
  listeners.forEach((l) => l());
}

export const getSettings = (): Settings => current;

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Replaces everything in memory (used when loading, and by tests). */
export function replaceSettings(next: Settings): void {
  current = next;
  emit();
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Before the database held them, the theme and the focus target lived in localStorage.
const LEGACY = [
  { storage: "dem-theme", key: "appearance.theme" },
  { storage: "dem-focus-target", key: "focus.target" },
] as const;

/** Moves old localStorage values into the database once. Never overwrites what is already saved. */
async function migrateLegacy(raw: Record<string, string>): Promise<Record<string, string>> {
  const out = { ...raw };
  for (const { storage, key } of LEGACY) {
    let old: string | null = null;
    try {
      old = localStorage.getItem(storage);
    } catch {
      /* storage unavailable */
    }
    if (old === null) continue;
    if (out[key] === undefined) {
      try {
        out[key] = await repo.set(key, old);
      } catch {
        continue; // keep the old value for the next launch
      }
    }
    try {
      localStorage.removeItem(storage);
    } catch {
      /* ignore */
    }
  }
  return out;
}

export async function loadSettings(): Promise<void> {
  let raw: Record<string, string> = {};
  try {
    raw = await repo.all();
  } catch (error) {
    console.warn("Could not load settings, using the defaults", error);
  }
  replaceSettings(parseSettings(await migrateLegacy(raw)));

  if (!syncing) {
    syncing = true;
    repo
      .onChanged((key, value) => {
        const known = key in DEFAULT_SETTINGS;
        if (!known || serialize(key as SettingKey, current[key as SettingKey]) === value) return;
        replaceSettings(parseSettings({ ...toRaw(current), [key]: value }));
      })
      .catch(() => {
        syncing = false;
      });
  }
}

/**
 * Changes a setting. The screen updates at once; if the database refuses, the old value comes
 * back and the promise rejects with the reason.
 */
export async function updateSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void> {
  const problem = validate(key, value);
  if (problem) throw new Error(problem);
  const previous = current[key];
  replaceSettings({ ...current, [key]: value });
  try {
    await repo.set(key, serialize(key, value));
  } catch (error) {
    if (current[key] === value) replaceSettings({ ...current, [key]: previous });
    throw new Error(message(error));
  }
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings);
}

export function useSetting<K extends SettingKey>(key: K): Settings[K] {
  return useSettings()[key];
}

/** The timer's rules (lengths, rounds, auto-start) from the settings. */
export function useTimerConfig(): TimerConfig {
  const settings = useSettings();
  return useMemo(() => timerConfig(settings), [settings]);
}