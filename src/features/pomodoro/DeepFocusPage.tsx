import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "@/app/i18n";
import { useTimerConfig } from "@/app/settingsStore";
import { ROUTES } from "@/app/routes";
import { LogoMark } from "@/components/logo";
import { formatClock, progress } from "@/core/pomodoro/cycle";
import { setFullscreen } from "@/platform/window";
import { ProgressRing } from "./ProgressRing";
import { usePomodoro } from "./PomodoroProvider";

/**
 * Deep focus: the timer and nothing else, full window, always dark. The session keeps
 * running if you leave (Esc). It is only shown while a focus session is running or paused;
 * see `redirectFor`.
 */
export function DeepFocusPage() {
  const { t } = useTranslation();
  const p = usePomodoro();
  const navigate = useNavigate();
  const config = useTimerConfig();
  const exit = () => navigate(ROUTES.pomodoro);

  useEffect(() => {
    void setFullscreen(true);
    return () => void setFullscreen(false);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") navigate(ROUTES.pomodoro);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const fraction = progress(p.remainingMs, p.plannedMs);
  const percent = Math.round(fraction * 100);

  return (
    <main className="dark flex min-h-screen flex-col items-center gap-20 overflow-y-auto bg-background px-10 py-7 text-foreground">
      <div className="flex w-full items-center justify-between">
        <LogoMark />
        <button
          type="button"
          onClick={exit}
          className="min-h-11 cursor-pointer rounded-full border border-input bg-transparent px-[18px] text-sm text-inherit outline-none focus-visible:ring-2 focus-visible:ring-mark"
        >
          {t("pomodoro.exitDeepFocus")} <span className="ms-1.5 text-muted-foreground">{t("common.escape")}</span>
        </button>
      </div>

      <div className="flex flex-col items-center justify-center gap-7">
        <div className="flex flex-col items-center gap-1">
          <span className={p.target.taskTitle ? "text-xl font-medium" : "text-xl font-medium text-muted-foreground"}>
            {p.target.taskTitle ?? t("pomodoro.noTaskSelected")}
          </span>
          {p.target.taskTitle && p.target.projectTitle && (
            <span className="text-[13px] text-muted-foreground">{p.target.projectTitle}</span>
          )}
        </div>

        <div className="relative flex size-[460px] items-center justify-center">
          <ProgressRing
            size={460}
            radius={180}
            stroke={10}
            outline={212}
            fraction={fraction}
            label={t("pomodoro.focusTimerPercent", { percent })}
            trackClass="stroke-secondary"
            lineClass="stroke-secondary"
          />
          <div className="relative flex flex-col items-center gap-2">
            <span className="font-display text-[120px] font-light leading-none tracking-[-0.02em] tabular-nums">
              {formatClock(p.remainingMs)}
            </span>
            <span className="text-sm text-muted-foreground">
              {t("timer.sessionCount", { count: p.sessionNumber, total: config.sessionsPerCycle })}
            </span>
          </div>
        </div>

        <div className="flex gap-4">
          <button
            type="button"
            onClick={p.running ? p.pause : p.resume}
            className="min-h-14 cursor-pointer rounded-full border-0 bg-primary px-11 text-base font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-mark"
          >
            {p.running ? t("timer.pause") : t("timer.resume")}
          </button>
          <button
            type="button"
            onClick={p.reset}
            className="min-h-14 cursor-pointer rounded-full border border-input bg-transparent px-7 text-base text-inherit outline-none focus-visible:ring-2 focus-visible:ring-mark"
          >
            {t("pomodoro.endSession")}
          </button>
        </div>

        {p.error && (
          <p role="alert" className="text-sm text-destructive">
            {p.error}
          </p>
        )}
      </div>
    </main>
  );
}