import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { SettingsRepository } from "@/core/settings/repository";

export const settingsRepository: SettingsRepository = {
  all: () => invoke<Record<string, string>>("setting_all"),
  set: (key, value) => invoke<string>("setting_set", { key, value }),
  onChanged: (handler) =>
    listen<{ key: string; value: string }>("setting-changed", (event) =>
      handler(event.payload.key, event.payload.value),
    ),
};