import en from "@/locales/en.json";
import zh from "@/locales/zh.json";
import es from "@/locales/es.json";
import ckb from "@/locales/ckb.json";
import fa from "@/locales/fa.json";
import ar from "@/locales/ar.json";
import fr from "@/locales/fr.json";
import italian from "@/locales/it.json";
import de from "@/locales/de.json";
import ja from "@/locales/ja.json";
import ko from "@/locales/ko.json";
import tr from "@/locales/tr.json";
import hi from "@/locales/hi.json";
import id from "@/locales/id.json";
import pt from "@/locales/pt.json";
import ru from "@/locales/ru.json";
import th from "@/locales/th.json";
import pseudo from "@/locales/pseudo.json";
import { describe, expect, it, vi } from "vitest";
import { getSettings, replaceSettings } from "./settingsStore";
import { i18n, initI18n } from "./i18n";
import { resolveLanguage, textDirection } from "./language";

function leafPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => leafPaths(child, prefix ? `${prefix}.${key}` : key));
}

describe("locale catalogs", () => {
  it("has matching keys in all locale catalogs", () => {
    const keys = leafPaths(en).sort();
    expect(leafPaths(zh).sort()).toEqual(keys);
    expect(leafPaths(es).sort()).toEqual(keys);
    expect(leafPaths(ckb).sort()).toEqual(keys);
    expect(leafPaths(fa).sort()).toEqual(keys);
    for (const catalog of [ar, fr, italian, de, ja, ko, tr, hi, id, pt, ru, th]) {
      expect(leafPaths(catalog).sort()).toEqual(keys);
    }
    expect(leafPaths(pseudo).sort()).toEqual(keys);
  });
});

describe("language resolution", () => {
  it("uses the chosen language or the supported system language", () => {
    expect(resolveLanguage("en", "zh-CN")).toBe("en");
    expect(resolveLanguage("system", "zh-CN")).toBe("zh");
    expect(resolveLanguage("system", "zh-TW")).toBe("zh");
    expect(resolveLanguage("es", "en-US")).toBe("es");
    expect(resolveLanguage("system", "es-MX")).toBe("es");
    expect(resolveLanguage("system", "ckb-IQ")).toBe("ckb");
    expect(resolveLanguage("system", "fa-IR")).toBe("fa");
    expect(resolveLanguage("system", "ar-SA")).toBe("ar");
    expect(resolveLanguage("system", "fr-FR")).toBe("fr");
    expect(resolveLanguage("system", "de-DE")).toBe("de");
    expect(resolveLanguage("system", "ja-JP")).toBe("ja");
    expect(resolveLanguage("system", "ko-KR")).toBe("ko");
    expect(resolveLanguage("system", "tr-TR")).toBe("tr");
    expect(resolveLanguage("system", "hi-IN")).toBe("hi");
    expect(resolveLanguage("system", "id-ID")).toBe("id");
    expect(resolveLanguage("system", "pt-BR")).toBe("pt");
    expect(resolveLanguage("system", "ru-RU")).toBe("ru");
    expect(resolveLanguage("system", "th-TH")).toBe("th");
  });

  it("uses right-to-left direction only for Sorani", () => {
    expect(textDirection("ckb")).toBe("rtl");
    expect(textDirection("fa")).toBe("rtl");
    expect(textDirection("ar")).toBe("rtl");
    expect(textDirection("es")).toBe("ltr");
  });
});

describe("language changes", () => {
  it("keeps the most recently requested locale active when changes overlap", async () => {
    const originalSettings = getSettings();
    vi.stubGlobal("document", { documentElement: { lang: "", dir: "" } });
    await initI18n();

    const changeLanguage = i18n.changeLanguage.bind(i18n);
    let finishSpanish: (() => void) | undefined;
    const changeLanguageSpy = vi.spyOn(i18n, "changeLanguage").mockImplementation(async (language, callback) => {
      if (language === "es") {
        await new Promise<void>((resolve) => {
          finishSpanish = resolve;
        });
      }
      return changeLanguage(language, callback);
    });

    replaceSettings({ ...getSettings(), "appearance.language": "es" });
    await vi.waitFor(() => expect(finishSpanish).toBeTypeOf("function"));
    replaceSettings({ ...getSettings(), "appearance.language": "de" });
    finishSpanish?.();

    await vi.waitFor(() => {
      expect(i18n.language).toBe("de");
      expect(document.documentElement.lang).toBe("de");
    });

    replaceSettings(originalSettings);
    await vi.waitFor(() => expect(i18n.language).toBe(resolveLanguage(originalSettings["appearance.language"])));
    changeLanguageSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
