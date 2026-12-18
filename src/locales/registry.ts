export const SUPPORTED_LOCALES = [
  "en",
  "zh",
  "es",
  "ckb",
  "fa",
  "ar",
  "fr",
  "it",
  "de",
  "ja",
  "ko",
  "tr",
  "hi",
  "id",
  "pt",
  "ru",
  "th",
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export type Locale = SupportedLocale | "pseudo";

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function resolveSupportedLocale(systemLanguage: string): SupportedLocale {
  const language = systemLanguage.toLowerCase();
  for (const locale of SUPPORTED_LOCALES) {
    if (locale === "en") continue;
    if (language.startsWith(locale)) return locale;
  }
  return "en";
}

export function textDirection(locale: Locale): "ltr" | "rtl" {
  return locale === "ckb" || locale === "fa" || locale === "ar" ? "rtl" : "ltr";
}

export function formattingLocale(locale: string): string {
  return locale === "pseudo" ? "en" : locale;
}
