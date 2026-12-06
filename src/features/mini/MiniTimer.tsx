import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { formatClock } from "@/core/pomodoro/cycle";
import type { TimerSnapshot } from "@/core/types";
import { timerBridge } from "@/platform";

/**
 * The floating timer: a small always-on-top pill. It only displays what the
 * main window's timer publishes and sends button presses back; it never
 * runs a timer of its own.
 */
export function MiniTimer() {
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    timerBridge
      .current()
      .then((current) => !cancelled && setSnapshot(current))
      .catch(() => undefined);
    timerBridge
      .onSnapshot((next) => setSnapshot(next))
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const status = snapshot?.status ?? "idle";
  useEffect(() => {
    if (status !== "running") return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [status]);

  const remaining =
    snapshot === null
      ? 0
      : status === "running"
        ? Math.max(snapshot.endsAt - now, 0)
        : snapshot.remainingMs;
  const running = status === "running";

  return (
    <div
      data-tauri-drag-region
      onContextMenu={(event) => {
        event.preventDefault();
        void timerBridge.popupMenu();
      }}
      className="flex h-14 w-full select-none items-center justify-between rounded-full bg-[#17191E] py-1.5 pl-5 pr-2 text-[#F4F2ED]"
    >
      <span
        data-tauri-drag-region
        className="font-display text-2xl font-light tabular-nums"
      >
        {formatClock(remaining)}
      </span>
      <button
        type="button"
        aria-label={running ? "Pause" : status === "paused" ? "Resume" : "Start"}
        onClick={() => void timerBridge.sendCommand("toggle")}
        className="flex size-11 items-center justify-center rounded-full bg-[#F4F2ED] text-[#17191E] outline-none focus-visible:ring-2 focus-visible:ring-[#D08A2E]"
      >
        <Icon name={running ? "pause" : "play"} size={16} fill="currentColor" stroke="none" />
      </button>
    </div>
  );
}
