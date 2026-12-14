import type { SettingKey } from "./types";

export interface SettingsRepository {
  /** Everything saved so far, as stored text. Keys never saved are missing. */
  all(): Promise<Record<string, string>>;
  /** Saves one setting; rejects with a message when the value is not allowed. */
  set(key: SettingKey, value: string): Promise<string>;
  /** Called when any window saves a setting. Returns a function that stops listening. */
  onChanged(handler: (key: string, value: string) => void): Promise<() => void>;
}