import type { TimerConfig } from "../pomodoro/config";
import type { LanguageSetting, NumberSettingKey, SettingKey, Settings, ThemeSetting } from "./types";
import { isSupportedLocale } from "@/locales/registry";

export const DEFAULT_SETTINGS: Settings = {
  "timer.focus_minutes": 25,
  "timer.short_break_minutes": 5,
  "timer.long_break_minutes": 15,
  "timer.sessions_before_long_break": 4,
  "timer.auto_start_breaks": true,
  "timer.auto_start_focus": false,
  "appearance.theme": "system",
  "appearance.language": "system",
  "notifications.desktop": true,
  "notifications.sound": true,
  "focus.target": "",
};

/** The same limits as the backend, which has the last word. */
export const LIMITS: Record<NumberSettingKey, { min: number; max: number; label: string; unit: string }> = {
  "timer.focus_minutes": { min: 1, max: 180, label: "Focus length", unit: "minutes" },
  "timer.short_break_minutes": { min: 1, max: 60, label: "Short break", unit: "minutes" },
  "timer.long_break_minutes": { min: 1, max: 120, label: "Long break", unit: "minutes" },
  "timer.sessions_before_long_break": { min: 1, max: 12, label: "Sessions before a long break", unit: "sessions" },
};

export const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

const isTheme = (v: string): v is ThemeSetting => v === "light" || v === "dark" || v === "system";
const isLanguage = (v: string): v is LanguageSetting => v === "system" || isSupportedLocale(v);

/** "25" or " 25 " is a whole number. "25.5", "2 5", "abc" and "" are not. */
export function parseWholeNumber(text: string): number | null {
  const t = text.trim();
  return /^\d{1,4}$/.test(t) ? Number(t) : null;
}

export const isNumberKey = (key: SettingKey): key is NumberSettingKey => key in LIMITS;

/** A message when the value is not allowed, otherwise null. */
export function validate<K extends SettingKey>(key: K, value: Settings[K]): string | null {
  if (isNumberKey(key)) {
    const { min, max, label, unit } = LIMITS[key];
    const n = value as number;
    return Number.isInteger(n) && n >= min && n <= max ? null : `${label} must be between ${min} and ${max} ${unit}`;
  }
  if (key === "appearance.theme") return isTheme(value as string) ? null : "Choose Light, Dark or System";
  if (key === "appearance.language")
    return isLanguage(value as string)
      ? null
      : "Choose a supported language";
  return null;
}

/** Stored settings to typed ones. A missing or damaged value becomes the default. */
export function parseSettings(raw: Record<string, string>): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  const number = (key: NumberSettingKey) => {
    const n = parseWholeNumber(raw[key] ?? "");
    if (n !== null && validate(key, n) === null) out[key] = n;
  };
  const flag = (key: "timer.auto_start_breaks" | "timer.auto_start_focus" | "notifications.desktop" | "notifications.sound") => {
    if (raw[key] === "true") out[key] = true;
    else if (raw[key] === "false") out[key] = false;
  };
  (Object.keys(LIMITS) as NumberSettingKey[]).forEach(number);
  flag("timer.auto_start_breaks");
  flag("timer.auto_start_focus");
  flag("notifications.desktop");
  flag("notifications.sound");
  const theme = raw["appearance.theme"];
  if (theme !== undefined && isTheme(theme)) out["appearance.theme"] = theme;
  const language = raw["appearance.language"];
  if (language !== undefined && isLanguage(language)) out["appearance.language"] = language;
  if (typeof raw["focus.target"] === "string") out["focus.target"] = raw["focus.target"];
  return out;
}

export function serialize<K extends SettingKey>(_key: K, value: Settings[K]): string {
  return String(value);
}

export function toRaw(settings: Settings): Record<string, string> {
  return Object.fromEntries((Object.keys(settings) as SettingKey[]).map((k) => [k, serialize(k, settings[k])]));
}

/** What the timer needs from the settings. */
export function timerConfig(s: Settings): TimerConfig {
  return {
    durationSeconds: {
      focus: s["timer.focus_minutes"] * 60,
      short_break: s["timer.short_break_minutes"] * 60,
      long_break: s["timer.long_break_minutes"] * 60,
    },
    sessionsPerCycle: s["timer.sessions_before_long_break"],
    autoStartBreaks: s["timer.auto_start_breaks"],
    autoStartFocus: s["timer.auto_start_focus"],
  };
}