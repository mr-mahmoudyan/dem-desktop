import { useEffect } from "react";
import { useNavigate } from "react-router";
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
    <main className="flex min-h-screen flex-col items-center gap-20 overflow-y-auto bg-[#17191E] px-10 py-7 text-[#F4F2ED]">
      <div className="flex w-full items-center justify-between">
        <LogoMark />
        <button
          type="button"
          onClick={exit}
          className="min-h-11 cursor-pointer rounded-full border border-[#3A3D45] bg-transparent px-[18px] text-sm text-inherit outline-none focus-visible:ring-2 focus-visible:ring-[#D08A2E]"
        >
          Exit deep focus <span className="ml-1.5 text-[#A9ACB3]">Esc</span>
        </button>
      </div>

      <div className="flex flex-col items-center justify-center gap-7">
        <div className="flex flex-col items-center gap-1">
          <span className={p.target.taskTitle ? "text-xl font-medium" : "text-xl font-medium text-[#A9ACB3]"}>
            {p.target.taskTitle ?? "No task selected"}
          </span>
          {p.target.taskTitle && p.target.projectTitle && (
            <span className="text-[13px] text-[#A9ACB3]">{p.target.projectTitle}</span>
          )}
        </div>

        <div className="relative flex size-[460px] items-center justify-center">
          <ProgressRing
            size={460}
            radius={180}
            stroke={10}
            outline={212}
            fraction={fraction}
            label={`Focus timer, ${percent} percent complete`}
            trackClass="stroke-[#2A2D34]"
            lineClass="stroke-[#2A2D34]"
          />
          <div className="relative flex flex-col items-center gap-2">
            <span className="font-display text-[120px] font-light leading-none tracking-[-0.02em] tabular-nums">
              {formatClock(p.remainingMs)}
            </span>
            <span className="text-sm text-[#A9ACB3]">
              Session {p.sessionNumber} of {config.sessionsPerCycle}
            </span>
          </div>
        </div>

        <div className="flex gap-4">
          <button
            type="button"
            onClick={p.running ? p.pause : p.resume}
            className="min-h-14 cursor-pointer rounded-full border-0 bg-[#F4F2ED] px-11 text-base font-semibold text-[#17191E] outline-none focus-visible:ring-2 focus-visible:ring-[#D08A2E]"
          >
            {p.running ? "Pause" : "Resume"}
          </button>
          <button
            type="button"
            onClick={p.reset}
            className="min-h-14 cursor-pointer rounded-full border border-[#3A3D45] bg-transparent px-7 text-base text-inherit outline-none focus-visible:ring-2 focus-visible:ring-[#D08A2E]"
          >
            End session
          </button>
        </div>

        {p.error && (
          <p role="alert" className="text-sm text-[#A9ACB3]">
            {p.error}
          </p>
        )}
      </div>
    </main>
  );
}