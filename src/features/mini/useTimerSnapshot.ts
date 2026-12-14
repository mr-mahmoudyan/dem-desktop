import { useEffect, useState } from "react";
import type { TimerSnapshot } from "@/core/types";
import { timerBridge } from "@/platform";

/**
 * The timer as published by the main window, for the small windows (floating timer, popover).
 * They never run a timer of their own: the time left is counted from the end time.
 */
export function useTimerSnapshot(): { snapshot: TimerSnapshot | null; remaining: number } {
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
    snapshot === null ? 0 : status === "running" ? Math.max(snapshot.endsAt - now, 0) : snapshot.remainingMs;
  return { snapshot, remaining };
}