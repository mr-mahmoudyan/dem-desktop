import type { LanguageSetting } from "@/core/settings/types";
import { resolveSupportedLocale, textDirection, formattingLocale, type Locale } from "@/locales/registry";

export { textDirection, formattingLocale };
export type { Locale } from "@/locales/registry";

export function resolveLanguage(setting: LanguageSetting, systemLanguage = navigator.language): Locale {
  if (setting !== "system") return setting;
  return resolveSupportedLocale(systemLanguage);
}
