import { X } from "lucide-react";
import { useTranslation } from "@/app/i18n";
import { Icon } from "@/components/icons";
import { formatClock } from "@/core/pomodoro/cycle";
import { timerBridge } from "@/platform";
import { useDragCursor } from "@/features/shared/useDragCursor";
import { useTimerSnapshot } from "./useTimerSnapshot";

/**
 * The floating timer mirrors the main timer.
 */
export function MiniTimer() {
  const { t } = useTranslation();
  const { snapshot, remaining } = useTimerSnapshot();
  const { dragRegion, onMouseDown } = useDragCursor();
  const status = snapshot?.status ?? "idle";
  const running = status === "running";

  return (
    <div
      ref={dragRegion}
      data-tauri-drag-region
      onMouseDown={onMouseDown}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      className="flex h-14 w-full select-none items-center rounded-full border border-border bg-card py-1.5 ps-4 pe-2 text-foreground"
    >
      <span data-tauri-drag-region className="min-w-0 flex-1 text-center font-display text-2xl font-light tabular-nums">
        {formatClock(remaining)}
      </span>
      <div className="ms-4 flex items-center gap-1.5">
        <button
          type="button"
          aria-label={running ? t("timer.pause") : status === "paused" ? t("timer.resume") : t("timer.start")}
          onClick={() => void timerBridge.sendCommand("toggle")}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-secondary text-secondary-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name={running ? "pause" : "play"} size={16} fill="currentColor" stroke="none" />
        </button>
        <button
          type="button"
          aria-label={t("timer.closeFloating")}
          onClick={() => void timerBridge.hideMini()}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-secondary text-secondary-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}