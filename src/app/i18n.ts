import { isTauri, invoke } from "@tauri-apps/api/core";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import english from "@/locales/en.json";
import { getSettings, subscribeSettings } from "./settingsStore";
import { resolveLanguage, textDirection, type Locale } from "./language";
import type { LanguageSetting } from "@/core/settings/types";
type NativeLabels = typeof english.native;

const i18n = createInstance();
const localeLoaders: Record<Exclude<Locale, "en">, () => Promise<{ default: typeof english }>> = {
  zh: () => import("@/locales/zh.json"),
  es: () => import("@/locales/es.json"),
  ckb: () => import("@/locales/ckb.json"),
  fa: () => import("@/locales/fa.json"),
  ar: () => import("@/locales/ar.json"),
  fr: () => import("@/locales/fr.json"),
  it: () => import("@/locales/it.json"),
  de: () => import("@/locales/de.json"),
  ja: () => import("@/locales/ja.json"),
  ko: () => import("@/locales/ko.json"),
  tr: () => import("@/locales/tr.json"),
  hi: () => import("@/locales/hi.json"),
  id: () => import("@/locales/id.json"),
  pt: () => import("@/locales/pt.json"),
  ru: () => import("@/locales/ru.json"),
  th: () => import("@/locales/th.json"),
  pseudo: () => import("@/locales/pseudo.json"),
};
const loaded = new Set<Locale>();
let latestLanguageRequest = 0;
let languageQueue = Promise.resolve();
const initialization = i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  resources: { en: { translation: english } },
});
loaded.add("en");

async function loadLocale(locale: Locale): Promise<void> {
  if (loaded.has(locale)) return;
  if (locale === "en") return;
  const { default: resources } = await localeLoaders[locale]();
  i18n.addResourceBundle(locale, "translation", resources, true, true);
  loaded.add(locale);
}

async function applyLanguage(setting: LanguageSetting): Promise<void> {
  const locale = resolveLanguage(setting);
  const request = ++latestLanguageRequest;
  const update = languageQueue.then(async () => {
    await loadLocale(locale);
    if (request !== latestLanguageRequest) return;
    await i18n.changeLanguage(locale);
    if (request !== latestLanguageRequest) return;

    document.documentElement.lang = locale === "pseudo" ? "en" : locale;
    document.documentElement.dir = textDirection(locale);

    if (isTauri()) {
      const labels = i18n.getResourceBundle(locale, "translation").native as NativeLabels;
      try {
        await invoke("set_native_labels", { labels });
      } catch (error) {
        console.error("Could not update native language labels", error);
      }
    }
  });
  languageQueue = update.catch((error) => {
    console.error("Could not apply language", error);
  });
  await update;
}

export async function initI18n(): Promise<void> {
  await initialization;
  await applyLanguage(getSettings()["appearance.language"]);
  subscribeSettings(() => {
    void applyLanguage(getSettings()["appearance.language"]);
  });
}

export { i18n };
export { useTranslation } from "react-i18next";
