import { useState, type ReactNode } from "react";
import { useTranslation } from "@/app/i18n";
import { useTheme, setTheme } from "@/app/theme";
import { updateSetting, useSettings } from "@/app/settingsStore";
import { ToggleSwitch } from "@/components/toggle-switch";
import { SelectField } from "@/components/ui/select";
import { LIMITS, parseWholeNumber, validate } from "@/core/settings/logic";
import type { LanguageSetting, NumberSettingKey, Settings, ThemeSetting } from "@/core/settings/types";
import { Segmented, inputClass } from "@/features/inbox/ui";
import { cn } from "@/lib/utils";
import { isSupportedLocale } from "@/locales/registry";

type SwitchKey = "timer.auto_start_breaks" | "timer.auto_start_focus" | "notifications.desktop" | "notifications.sound";

const LABEL_KEYS: Record<NumberSettingKey, "settings.focusLength" | "settings.shortBreak" | "settings.longBreak" | "settings.sessionsBeforeLongBreak"> = {
  "timer.focus_minutes": "settings.focusLength",
  "timer.short_break_minutes": "settings.shortBreak",
  "timer.long_break_minutes": "settings.longBreak",
  "timer.sessions_before_long_break": "settings.sessionsBeforeLongBreak",
};
const LANGUAGE_FLAGS = {
  en: "\u{1F1FA}\u{1F1F8}",
  zh: "\u{1F1E8}\u{1F1F3}",
  es: "\u{1F1EA}\u{1F1F8}",
  ar: "\u{1F1F8}\u{1F1E6}",
  fr: "\u{1F1EB}\u{1F1F7}",
  it: "\u{1F1EE}\u{1F1F9}",
  de: "\u{1F1E9}\u{1F1EA}",
  ja: "\u{1F1EF}\u{1F1F5}",
  ko: "\u{1F1F0}\u{1F1F7}",
  tr: "\u{1F1F9}\u{1F1F7}",
  hi: "\u{1F1EE}\u{1F1F3}",
  id: "\u{1F1EE}\u{1F1E9}",
  pt: "\u{1F1F5}\u{1F1F9}",
  ru: "\u{1F1F7}\u{1F1FA}",
  th: "\u{1F1F9}\u{1F1ED}",
};

function FlagKurdistan() {
  const rays = Array.from({ length: 13 });
  return (
    <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]">
      <rect width="60" height="12" fill="#ED1C24" />
      <rect y="12" width="60" height="12" fill="#FFFFFF" />
      <rect y="24" width="60" height="12" fill="#007A3D" />
      <g transform="translate(30,18)">
        {rays.map((_, i) => (
          <rect
            key={i}
            x="-0.6"
            y="-9"
            width="1.2"
            height="4"
            fill="#FFC726"
            transform={`rotate(${(360 / rays.length) * i})`}
          />
        ))}
        <circle r="5" fill="#FFC726" />
      </g>
    </svg>
  );
}

function FlagIran() {
  return (
    <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
      <rect width="60" height="12" fill="#239F40" />
      <rect y="12" width="60" height="12" fill="#FFFFFF" />
      <rect y="24" width="60" height="12" fill="#DA0000" />
      <path d="M27 15h6v6h-6zM30 13l1.5 2h-3zM30 23l-1.5-2h3z" fill="#DA0000" />
    </svg>
  );
}

function languageOptions(
  system: string,
  english: string,
  chinese: string,
  spanish: string,
  sorani: string,
  persian: string,
) {
  return [
    { value: "system", label: system },
    { value: "en", label: `${LANGUAGE_FLAGS.en} ${english}` },
    { value: "zh", label: `${LANGUAGE_FLAGS.zh} ${chinese}` },
    { value: "es", label: `${LANGUAGE_FLAGS.es} ${spanish}` },
    {
      value: "ckb",
      label: (
        <span className="inline-flex items-center gap-2">
          <FlagKurdistan />
          {sorani}
        </span>
      ),
    },
    {
      value: "fa",
      label: (
        <span className="inline-flex items-center gap-2">
          <FlagIran />
          {persian}
        </span>
      ),
    },
    { value: "ar", label: `${LANGUAGE_FLAGS.ar} العربية` },
    { value: "fr", label: `${LANGUAGE_FLAGS.fr} Français` },
    { value: "it", label: `${LANGUAGE_FLAGS.it} Italiano` },
    { value: "de", label: `${LANGUAGE_FLAGS.de} Deutsch` },
    { value: "ja", label: `${LANGUAGE_FLAGS.ja} 日本語` },
    { value: "ko", label: `${LANGUAGE_FLAGS.ko} 한국어` },
    { value: "tr", label: `${LANGUAGE_FLAGS.tr} Türkçe` },
    { value: "hi", label: `${LANGUAGE_FLAGS.hi} हिन्दी` },
    { value: "id", label: `${LANGUAGE_FLAGS.id} Bahasa Indonesia` },
    { value: "pt", label: `${LANGUAGE_FLAGS.pt} Português` },
    { value: "ru", label: `${LANGUAGE_FLAGS.ru} Русский` },
    { value: "th", label: `${LANGUAGE_FLAGS.th} ไทย` },
  ];
}

function isLanguageSetting(value: string): value is LanguageSetting {
  return value === "system" || isSupportedLocale(value);
}

function Row(props: { title: string; description: string; children: ReactNode; error?: string | null }) {
  return (
    <div className="border-b border-border py-4">
      <div className="flex items-center justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium">{props.title}</span>
          <span className="text-[13px] text-muted-foreground">{props.description}</span>
        </div>
        <div className="flex flex-none items-center gap-2">{props.children}</div>
      </div>
      {props.error && (
        <p role="alert" className="m-0 mt-2 text-sm text-destructive">
          {props.error}
        </p>
      )}
    </div>
  );
}

/** A whole number of minutes or sessions. Saved when you leave the field or press Enter. */
function NumberRow(props: { settingKey: NumberSettingKey; description: string; settings: Settings }) {
  const { t } = useTranslation();
  const { min, max } = LIMITS[props.settingKey];
  const label = t(LABEL_KEYS[props.settingKey]);
  const unit = t(props.settingKey === "timer.sessions_before_long_break" ? "settings.sessions" : "settings.minutes");
  const saved = props.settings[props.settingKey];
  const [text, setText] = useState(String(saved));
  const [error, setError] = useState<string | null>(null);
  const reason = (e: unknown) =>
    e instanceof Error && e.message ? e.message : t("common.somethingWentWrong");

  // Show the stored value again after a change from outside (another window, a refused save).
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setText(String(saved));
  }

  async function commit() {
    const n = parseWholeNumber(text);
    if (n === null) {
      setError(t("settings.numberWhole", { label }));
      return setText(String(saved));
    }
    const problem = validate(props.settingKey, n);
    if (problem) {
      setError(t("settings.numberRange", { label, min, max, unit }));
      return setText(String(saved));
    }
    setError(null);
    if (n === saved) return setText(String(saved));
    try {
      await updateSetting(props.settingKey, n);
    } catch (e) {
      setError(reason(e));
      setText(String(saved));
    }
  }

  return (
    <Row title={label} description={props.description} error={error}>
      <input
        aria-label={label}
        inputMode="numeric"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={cn(inputClass, "w-20 text-end")}
      />
      <span className="w-16 text-sm text-muted-foreground">{unit}</span>
    </Row>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const settings = useSettings();
  const theme = useTheme();
  const [active, setActive] = useState<"timer" | "appearance" | "notifications" | "data">("timer");
  const [problem, setProblem] = useState<string | null>(null);
  const reason = (e: unknown) =>
    e instanceof Error && e.message ? e.message : t("common.somethingWentWrong");

  async function save(action: () => Promise<void>) {
    setProblem(null);
    try {
      await action();
    } catch (e) {
      setProblem(reason(e));
    }
  }

  const sections = [
    { id: "timer", label: t("settings.sections.timer") },
    { id: "appearance", label: t("settings.sections.appearance") },
    { id: "notifications", label: t("settings.sections.notifications") },
    { id: "data", label: t("settings.sections.data") },
  ] as const;

  const toggle = (key: SwitchKey, title: string, description: string) => (
    <Row title={title} description={description}>
      <ToggleSwitch label={title} checked={settings[key]} onChange={(on) => void save(() => updateSetting(key, on))} />
    </Row>
  );

  return (
    <div className="flex min-h-full">
      <nav aria-label={t("settings.title")} className="sticky top-0 flex h-fit w-60 flex-none flex-col gap-0.5 self-start px-4 py-8">
        {sections.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-current={active === s.id ? "page" : undefined}
            onClick={() => setActive(s.id)}
            className={cn(
              "flex min-h-11 items-center rounded-[10px] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active === s.id ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s.label}
          </a>
        ))}
      </nav>

      <div className="flex min-w-0 max-w-[760px] flex-1 flex-col gap-8 px-12 py-8">
        <h1 className="m-0 text-[26px] font-semibold">{t("settings.title")}</h1>

        {problem && (
          <p role="alert" className="m-0 text-sm text-destructive">
            {problem}
          </p>
        )}

        <section id="timer" aria-labelledby="timer-title" className="flex scroll-mt-8 flex-col">
          <h2 id="timer-title" className="m-0 mb-1 text-lg font-semibold">{t("settings.sections.timer")}</h2>
          <NumberRow settingKey="timer.focus_minutes" description={t("settings.focusLengthDescription")} settings={settings} />
          <NumberRow settingKey="timer.short_break_minutes" description={t("settings.shortBreakDescription")} settings={settings} />
          <NumberRow settingKey="timer.long_break_minutes" description={t("settings.longBreakDescription")} settings={settings} />
          <NumberRow settingKey="timer.sessions_before_long_break" description="" settings={settings} />
          {toggle("timer.auto_start_breaks", t("settings.startBreaksAutomatically"), t("settings.startBreaksDescription"))}
          {toggle("timer.auto_start_focus", t("settings.startFocusAutomatically"), t("settings.startFocusDescription"))}
        </section>

        <section id="appearance" aria-labelledby="appearance-title" className="flex scroll-mt-8 flex-col">
          <h2 id="appearance-title" className="m-0 mb-1 text-lg font-semibold">{t("settings.sections.appearance")}</h2>
          <Row title={t("settings.theme.title")} description={t("settings.theme.description")}>
            <Segmented<ThemeSetting>
              label={t("settings.theme.title")}
              value={theme}
              options={[
                { value: "light", label: t("settings.theme.light") },
                { value: "dark", label: t("settings.theme.dark") },
                { value: "system", label: t("settings.theme.system") },
              ]}
              onChange={(t) => void save(() => setTheme(t))}
            />
          </Row>
          <Row title={t("settings.language.title")} description={t("settings.language.description")}>
            <SelectField
              aria-label={t("settings.language.title")}
              value={settings["appearance.language"]}
              options={languageOptions(
                t("settings.language.system"),
                t("settings.language.english"),
                t("settings.language.chinese"),
                t("settings.language.spanish"),
                t("settings.language.sorani"),
                t("settings.language.persian"),
              )}
              onValueChange={(language) => {
                if (isLanguageSetting(language)) {
                  void save(() => updateSetting("appearance.language", language));
                }
              }}
              className="w-44"
            />
          </Row>
        </section>

        <section id="notifications" aria-labelledby="notifications-title" className="flex scroll-mt-8 flex-col">
          <h2 id="notifications-title" className="m-0 mb-1 text-lg font-semibold">{t("settings.sections.notifications")}</h2>
          {toggle("notifications.desktop", t("settings.desktopNotification"), t("settings.desktopNotificationDescription"))}
          {toggle("notifications.sound", t("settings.sound"), t("settings.soundDescription"))}
        </section>

        <section id="data" aria-labelledby="data-title" className="flex scroll-mt-8 flex-col">
          <h2 id="data-title" className="m-0 mb-1 text-lg font-semibold">{t("settings.sections.data")}</h2>
          <Row title={t("settings.storage")} description={t("settings.storageDescription")}>
            <span className="text-sm text-muted-foreground">{t("settings.local")}</span>
          </Row>
        </section>
      </div>
    </div>
  );
}