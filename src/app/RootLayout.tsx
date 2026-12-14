import { useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { isBreak, redirectFor } from "@/core/pomodoro/screens";
import { PomodoroProvider, usePomodoro } from "@/features/pomodoro/PomodoroProvider";
import { navigation } from "@/platform/navigation";

/** Keeps the full-window screens (deep focus, break) in step with the timer. */
function ScreenGuard() {
  const p = usePomodoro();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const seen = useRef<string | null>(null);
  const activeId = p.active?.id ?? null;

  useEffect(() => {
    if (!p.ready) return;
    const breakJustStarted = p.active !== null && isBreak(p.active.kind) && activeId !== seen.current;
    seen.current = activeId;
    const to = redirectFor({ pathname, active: p.active, breakJustStarted });
    if (to) navigate(to, { replace: true });
  }, [p.ready, p.active, activeId, pathname, navigate]);

  return null;
}

/** Other windows (the floating timer's menu) ask the main window to open a page. */
function NavigationRequests() {
  const navigate = useNavigate();
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    navigation
      .onNavigate((path) => navigate(path))
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [navigate]);
  return null;
}

/**
 * The timer lives here, above both the app shell and the full-window screens, so a session
 * keeps ticking while you move between them.
 */
export function RootLayout() {
  return (
    <PomodoroProvider>
      <ScreenGuard />
      <NavigationRequests />
      <Outlet />
    </PomodoroProvider>
  );
}