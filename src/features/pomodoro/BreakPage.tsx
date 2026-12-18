import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "@/app/i18n";
import { ROUTES } from "@/app/routes";
import { formatClock, progress } from "@/core/pomodoro/cycle";
import { EXTEND_BREAK_SECONDS } from "@/core/pomodoro/screens";
import { ProgressRing } from "./ProgressRing";
import { usePomodoro } from "./PomodoroProvider";

const BREAK_SUGGESTION_KEYS = ["stretch", "water", "lookAway"] as const;

/**
 * The break screen: a calm, full window with the time left and three things to do.
 * Esc leaves it (the break keeps running). It is only shown during a break; see `redirectFor`.
 */
export function BreakPage() {
  const { t } = useTranslation();
  const p = usePomodoro();
  const navigate = useNavigate();
  const leave = () => navigate(ROUTES.pomodoro);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") navigate(ROUTES.pomodoro);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const fraction = progress(p.remainingMs, p.plannedMs);
  const percent = Math.round(fraction * 100);
  const label = `${t(`timer.${p.kind === "focus" ? "focus" : p.kind === "short_break" ? "shortBreak" : "longBreak"}`)}${p.paused ? ` · ${t("timer.paused")}` : ""}`;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-7 overflow-y-auto bg-background p-10 text-foreground">
      <button
        type="button"
        onClick={leave}
        className="absolute start-6 top-6 min-h-11 cursor-pointer rounded-full border-0 bg-transparent px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("pomodoro.backToDem")} <span className="ms-1.5">{t("common.escape")}</span>
      </button>

      <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">{label}</span>

      <div className="relative flex size-[360px] items-center justify-center">
        <ProgressRing
          size={360}
          radius={100}
          stroke={8}
          outline={170}
          dotted={130}
          fraction={fraction}
          label={t("pomodoro.breakTimerPercent", { label, percent })}
        />
        <span className="relative font-display text-[72px] font-light tabular-nums">
          {formatClock(p.remainingMs)}
        </span>
      </div>

      {/* A new break starts with the boxes empty. */}
      <div key={p.active?.id ?? "none"} className="flex flex-col items-start">
        {BREAK_SUGGESTION_KEYS.map((key) => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" className="m-0 size-[18px] accent-foreground" />
            <span>{t(`pomodoro.breakSuggestions.${key}`)}</span>
          </label>
        ))}
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={p.skip}
          className="min-h-12 cursor-pointer rounded-full border-0 bg-foreground px-6 text-[15px] font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("pomodoro.skipBreak")}
        </button>
        <button
          type="button"
          onClick={() => void p.extend(EXTEND_BREAK_SECONDS)}
          className="min-h-12 cursor-pointer rounded-[10px] border border-border bg-transparent px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("pomodoro.addMinutes", { count: 2 })}
        </button>
      </div>

      <span className="text-[13px] text-muted-foreground">
        {t("pomodoro.nextSession", { label: p.target.taskTitle ?? t("pomodoro.focusSession") })}
      </span>

      {p.error && (
        <p role="alert" className="text-sm text-muted-foreground">
          {p.error}
        </p>
      )}
    </main>
  );
}