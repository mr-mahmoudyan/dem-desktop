export type ThemeSetting = "system" | "light" | "dark";

/** Every setting the app keeps, by its key in the `setting` table. */
export interface Settings {
  "timer.focus_minutes": number;
  "timer.short_break_minutes": number;
  "timer.long_break_minutes": number;
  "timer.sessions_before_long_break": number;
  "timer.auto_start_breaks": boolean;
  "timer.auto_start_focus": boolean;
  "appearance.theme": ThemeSetting;
  "notifications.desktop": boolean;
  "notifications.sound": boolean;
  /** What you are working on, as JSON text. Empty: nothing chosen. */
  "focus.target": string;
}

export type SettingKey = keyof Settings;

/** The settings that are whole numbers of minutes or sessions. */
export type NumberSettingKey =
  | "timer.focus_minutes"
  | "timer.short_break_minutes"
  | "timer.long_break_minutes"
  | "timer.sessions_before_long_break";