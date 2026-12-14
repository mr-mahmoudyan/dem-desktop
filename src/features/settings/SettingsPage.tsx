import { useState, type ReactNode } from "react";
import { useTheme, setTheme } from "@/app/theme";
import { updateSetting, useSettings } from "@/app/settingsStore";
import { ToggleSwitch } from "@/components/toggle-switch";
import { LIMITS, THEMES, parseWholeNumber, validate } from "@/core/settings/logic";
import type { NumberSettingKey, Settings } from "@/core/settings/types";
import { Segmented, inputClass } from "@/features/inbox/ui";
import { cn } from "@/lib/utils";

type SwitchKey = "timer.auto_start_breaks" | "timer.auto_start_focus" | "notifications.desktop" | "notifications.sound";

const SECTIONS = [
  { id: "timer", label: "Focus timer" },
  { id: "appearance", label: "Appearance" },
  { id: "notifications", label: "Notifications" },
  { id: "data", label: "Data" },
] as const;

const reason = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Try again");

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
  const { label, unit } = LIMITS[props.settingKey];
  const saved = props.settings[props.settingKey];
  const [text, setText] = useState(String(saved));
  const [error, setError] = useState<string | null>(null);

  // Show the stored value again after a change from outside (another window, a refused save).
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setText(String(saved));
  }

  async function commit() {
    const n = parseWholeNumber(text);
    if (n === null) {
      setError(`${label} must be a whole number`);
      return setText(String(saved));
    }
    const problem = validate(props.settingKey, n);
    if (problem) {
      setError(problem);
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
        className={cn(inputClass, "w-20 text-right")}
      />
      <span className="w-16 text-sm text-muted-foreground">{unit}</span>
    </Row>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  const theme = useTheme();
  const [active, setActive] = useState<(typeof SECTIONS)[number]["id"]>("timer");
  const [problem, setProblem] = useState<string | null>(null);

  async function save(action: () => Promise<void>) {
    setProblem(null);
    try {
      await action();
    } catch (e) {
      setProblem(reason(e));
    }
  }

  const toggle = (key: SwitchKey, title: string, description: string) => (
    <Row title={title} description={description}>
      <ToggleSwitch label={title} checked={settings[key]} onChange={(on) => void save(() => updateSetting(key, on))} />
    </Row>
  );

  return (
    <div className="flex min-h-full">
      <nav aria-label="Settings" className="sticky top-0 flex h-fit w-60 flex-none flex-col gap-0.5 self-start border-r border-border px-4 py-8">
        {SECTIONS.map((s) => (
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
        <h1 className="m-0 text-[26px] font-semibold">Settings</h1>

        {problem && (
          <p role="alert" className="m-0 text-sm text-destructive">
            {problem}
          </p>
        )}

        <section id="timer" aria-labelledby="timer-title" className="flex scroll-mt-8 flex-col">
          <h2 id="timer-title" className="m-0 mb-1 text-lg font-semibold">Focus timer</h2>
          <NumberRow settingKey="timer.focus_minutes" description="Time for one focus session" settings={settings} />
          <NumberRow settingKey="timer.short_break_minutes" description="Between focus sessions" settings={settings} />
          <NumberRow settingKey="timer.long_break_minutes" description="After a full round of sessions" settings={settings} />
          <NumberRow settingKey="timer.sessions_before_long_break" description="" settings={settings} />
          {toggle("timer.auto_start_breaks", "Start breaks automatically", "Begin the break when a session ends")}
          {toggle("timer.auto_start_focus", "Start focus automatically", "Begin the next session when a break ends")}
        </section>

        <section id="appearance" aria-labelledby="appearance-title" className="flex scroll-mt-8 flex-col">
          <h2 id="appearance-title" className="m-0 mb-1 text-lg font-semibold">Appearance</h2>
          <Row title="Theme" description="Choose how DEM looks">
            <Segmented label="Theme" value={theme} options={THEMES} onChange={(t) => void save(() => setTheme(t))} />
          </Row>
        </section>

        <section id="notifications" aria-labelledby="notifications-title" className="flex scroll-mt-8 flex-col">
          <h2 id="notifications-title" className="m-0 mb-1 text-lg font-semibold">Notifications</h2>
          {toggle("notifications.desktop", "Desktop notification", "Tell me when a session or break ends")}
          {toggle("notifications.sound", "Sound", "Play a soft sound at the end")}
        </section>

        <section id="data" aria-labelledby="data-title" className="flex scroll-mt-8 flex-col">
          <h2 id="data-title" className="m-0 mb-1 text-lg font-semibold">Data</h2>
          <Row title="Storage" description="Your data is kept on this device">
            <span className="text-sm text-muted-foreground">Local</span>
          </Row>
        </section>
      </div>
    </div>
  );
}