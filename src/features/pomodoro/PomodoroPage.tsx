import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "@/app/i18n";
import { ROUTES } from "@/app/routes";
import { useTimerConfig } from "@/app/settingsStore";
import { Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { formatClock, progress } from "@/core/pomodoro/cycle";
import type { SessionKind } from "@/core/types";
import { cn } from "@/lib/utils";
import { PomodoroPanel } from "@/features/pomodoro/PomodoroPanel";
import { usePomodoro } from "@/features/pomodoro/PomodoroProvider";

const KINDS: SessionKind[] = ["focus", "short_break", "long_break"];
const RING_LENGTH = 2 * Math.PI * 150;

function TimerRing({
  fraction,
  label,
  children,
}: {
  fraction: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex size-[380px] items-center justify-center">
      <svg
        width="380"
        height="380"
        viewBox="0 0 380 380"
        role="img"
        aria-label={label}
        className="absolute inset-0"
      >
        <circle cx="190" cy="190" r="184" fill="none" strokeWidth="1" className="stroke-border" />
        <circle cx="190" cy="190" r="150" fill="none" strokeWidth="10" className="stroke-border" />
        {fraction > 0 && (
          <circle
            cx="190"
            cy="190"
            r="150"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - fraction)}
            transform="rotate(-90 190 190)"
            className="stroke-mark transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
          />
        )}
        <circle cx="190" cy="190" r="168" fill="none" strokeWidth="1" strokeDasharray="2 6" className="stroke-border" />
      </svg>
      <div className="relative flex flex-col items-center gap-2">{children}</div>
    </div>
  );
}

export function PomodoroPage() {
  const { t } = useTranslation();
  const p = usePomodoro();
  const navigate = useNavigate();
  const config = useTimerConfig();
  const idle = p.active === null;

  // Deep focus starts the session first when nothing is running. If the start fails the
  // full-window screen sends you straight back here, where the error is shown.
  const enterDeepFocus = async () => {
    if (idle) await p.start();
    navigate(ROUTES.deepFocus);
  };

  const fraction = idle ? 0 : progress(p.remainingMs, p.plannedMs);
  const percent = Math.round(fraction * 100);
  const kindLabel = (kind: SessionKind) =>
    t(`timer.${kind === "focus" ? "focus" : kind === "short_break" ? "shortBreak" : "longBreak"}`);
  const subtitle = p.kind === "focus"
    ? `${kindLabel("focus")} · ${t("timer.sessionCount", { count: p.sessionNumber, total: config.sessionsPerCycle })}`
    : kindLabel(p.kind);

  const primaryLabel = idle ? t("timer.start") : p.running ? t("timer.pause") : t("timer.resume");
  const onPrimary = idle ? p.start : p.running ? p.pause : p.resume;

  return (
    <div className="flex min-h-full">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-7 px-6 py-8">
        <div className="flex w-full max-w-[560px] flex-col items-center gap-1.5">
          <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
            {t("pomodoro.workingOn")}
          </span>
          <span
            className={cn(
              "max-w-full truncate text-xl font-medium",
              !p.target.taskTitle && "text-muted-foreground",
            )}
          >
            {p.target.taskTitle ?? t("pomodoro.noTaskSelected")}
          </span>
          {p.target.taskTitle && p.target.projectTitle && (
            <span className="max-w-full truncate text-sm text-muted-foreground">
              {p.target.projectTitle}
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label={t("pomodoro.sessionType")}
          className="flex gap-1 rounded-full bg-secondary p-1"
        >
          {KINDS.map((kind) => {
            const selected = p.kind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={selected}
                disabled={!idle}
                onClick={() => p.selectKind(kind)}
                className={cn(
                  "min-h-11 rounded-full border px-5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-border bg-card font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                  !idle && !selected && "opacity-50",
                  !idle && "cursor-default",
                )}
              >
                {kindLabel(kind)} · {config.durationSeconds[kind] / 60}
              </button>
            );
          })}
        </div>

        <TimerRing
          fraction={fraction}
          label={t("pomodoro.sessionTimerPercent", { label: kindLabel(p.kind), percent })}
        >
          <span className="font-display text-[104px] font-light leading-none tracking-[-0.02em] tabular-nums">
            {formatClock(p.remainingMs)}
          </span>
          <span className="text-sm text-muted-foreground">{subtitle}</span>
        </TimerRing>

        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("pomodoro.resetSession")}
            disabled={idle}
            onClick={p.reset}
            className="size-12 rounded-full bg-card"
          >
            <Icon name="reset" size={20} />
          </Button>

          <Button
            disabled={!p.ready}
            onClick={onPrimary}
            className="h-14 rounded-full px-10 text-base font-semibold"
          >
            {primaryLabel}
          </Button>

          <Button
            variant="outline"
            size="icon"
            aria-label={p.kind === "focus" ? t("pomodoro.skipToBreak") : t("pomodoro.skipBreak")}
            disabled={idle}
            onClick={p.skip}
            className="size-12 rounded-full bg-card"
          >
            <Icon name="skip" size={20} />
          </Button>
        </div>

        {p.kind === "focus" && (
          <Button
            variant="outline"
            disabled={!p.ready}
            onClick={() => void enterDeepFocus()}
            className="h-11 rounded-full bg-card px-6"
          >
            {t("pomodoro.deepFocus")}
          </Button>
        )}

        {p.error && (
          <p role="alert" className="text-sm text-muted-foreground">
            {p.error}
          </p>
        )}
      </div>

      <PomodoroPanel />
    </div>
  );
}
