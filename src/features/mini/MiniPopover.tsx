import { useEffect } from "react";
import { X } from "lucide-react";
import { useTranslation } from "@/app/i18n";
import { useTimerConfig } from "@/app/settingsStore";
import { formatClock, remainingShare } from "@/core/pomodoro/cycle";
import { cn } from "@/lib/utils";
import { timerBridge } from "@/platform";
import { useDragCursor } from "@/features/shared/useDragCursor";
import { ProgressRing } from "@/features/pomodoro/ProgressRing";
import { useTimerSnapshot } from "./useTimerSnapshot";

/**
 * The mini timer popover: a small window in the top-right corner, opened from the tray menu.
 * Like the floating timer it only mirrors the main window's timer and sends buttons back.
 * Esc closes it.
 */
export function MiniPopover() {
  const { t } = useTranslation();
  const { snapshot, remaining } = useTimerSnapshot();
  const config = useTimerConfig();
  const { dragRegion, onMouseDown } = useDragCursor();

  // The window is transparent so the rounded corners show.
  useEffect(() => {
    const html = document.documentElement.style.background;
    const body = document.body.style.background;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    return () => {
      document.documentElement.style.background = html;
      document.body.style.background = body;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") void timerBridge.hidePopover();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const status = snapshot?.status ?? "idle";
  const kind = snapshot?.kind ?? "focus";
  const planned = snapshot?.plannedMs || config.durationSeconds[kind] * 1000;
  // The ring shows the time left, as in the design: full when a session starts, draining to nothing.
  const fraction = remainingShare(remaining, planned);

  const kindLabel = t(`timer.${kind === "focus" ? "focus" : kind === "short_break" ? "shortBreak" : "longBreak"}`);
  const header = kind === "focus"
    ? t("pomodoro.headerSession", { count: Math.max(snapshot?.session ?? 1, 1), total: config.sessionsPerCycle })
    : t("pomodoro.headerKind", { label: kindLabel });
  const primary = status === "running" ? t("timer.pause") : status === "paused" ? t("timer.resume") : t("timer.start");

  const openMain = () => {
    void timerBridge.openMain();
    void timerBridge.hidePopover();
  };

  return (
    // The window is transparent and a little larger than the card, so rounded corners show.
    <div
      ref={dragRegion}
      data-tauri-drag-region
      onMouseDown={onMouseDown}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      className="box-border h-screen w-screen px-[15px] pb-[14px] pt-3"
    >
      <div data-tauri-drag-region className="box-border flex h-full flex-col items-center gap-4 rounded-[18px] border border-border bg-card p-6 text-foreground">
        <div data-tauri-drag-region className="relative flex w-full items-center justify-center">
          <span data-tauri-drag-region className="text-xs text-muted-foreground">{header}</span>
          <button
            type="button"
            aria-label={t("timer.closeMini")}
            onClick={() => void timerBridge.hidePopover()}
            className="absolute end-[-12px] top-[-12px] flex size-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div data-tauri-drag-region className="relative flex size-28 items-center justify-center">
          <ProgressRing size={112} radius={50} stroke={6} fraction={fraction} />
          <span data-tauri-drag-region className="relative font-display text-[30px] font-light tabular-nums">
            {formatClock(remaining)}
          </span>
        </div>

        {kind === "focus" && (
          <span data-tauri-drag-region className={cn("max-w-full truncate font-medium", !snapshot?.title && "text-muted-foreground")}>
            {snapshot?.title ?? t("pomodoro.noTaskSelected")}
          </span>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void timerBridge.sendCommand("toggle")}
            className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-6 font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {primary}
          </button>
          <button
            type="button"
            disabled={status === "idle"}
            onClick={() => void timerBridge.sendCommand("skip")}
            className="min-h-11 cursor-pointer rounded-[10px] border border-border bg-transparent px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50"
          >
            {t("timer.skip")}
          </button>
        </div>

        <button
          type="button"
          onClick={openMain}
          className="min-h-11 cursor-pointer rounded-[10px] border border-transparent bg-transparent px-4 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("tray.open")}
        </button>
      </div>
    </div>
  );
}