import { useEffect } from "react";
import { useNavigate } from "react-router";
import { ROUTES } from "@/app/routes";
import { KIND_LABEL } from "@/core/pomodoro/config";
import { formatClock, progress } from "@/core/pomodoro/cycle";
import { BREAK_SUGGESTIONS, EXTEND_BREAK_SECONDS } from "@/core/pomodoro/screens";
import { ProgressRing } from "./ProgressRing";
import { usePomodoro } from "./PomodoroProvider";

/**
 * The break screen: a calm, full window with the time left and three things to do.
 * Esc leaves it (the break keeps running). It is only shown during a break; see `redirectFor`.
 */
export function BreakPage() {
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
  const label = KIND_LABEL[p.kind] + (p.paused ? " · Paused" : "");

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-7 overflow-y-auto bg-background p-10 text-foreground">
      <button
        type="button"
        onClick={leave}
        className="absolute left-6 top-6 min-h-11 cursor-pointer rounded-full border-0 bg-transparent px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        Back to DEM <span className="ml-1.5">Esc</span>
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
          label={`${KIND_LABEL[p.kind]} timer, ${percent} percent of the break complete`}
        />
        <span className="relative font-display text-[72px] font-light tabular-nums">
          {formatClock(p.remainingMs)}
        </span>
      </div>

      {/* A new break starts with the boxes empty. */}
      <div key={p.active?.id ?? "none"} className="flex flex-col items-start">
        {BREAK_SUGGESTIONS.map((text) => (
          <label key={text} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" className="m-0 size-[18px] accent-foreground" />
            <span>{text}</span>
          </label>
        ))}
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={p.skip}
          className="min-h-12 cursor-pointer rounded-full border-0 bg-foreground px-6 text-[15px] font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Skip break
        </button>
        <button
          type="button"
          onClick={() => void p.extend(EXTEND_BREAK_SECONDS)}
          className="min-h-12 cursor-pointer rounded-[10px] border border-border bg-transparent px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Add 2 minutes
        </button>
      </div>

      <span className="text-[13px] text-muted-foreground">Next: {p.target.taskTitle ?? "Focus session"}</span>

      {p.error && (
        <p role="alert" className="text-sm text-muted-foreground">
          {p.error}
        </p>
      )}
    </main>
  );
}