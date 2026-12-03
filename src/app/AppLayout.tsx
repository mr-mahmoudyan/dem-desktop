import { Outlet } from "react-router";
import { PomodoroProvider } from "@/features/pomodoro/PomodoroProvider";
import { Sidebar } from "@/app/Sidebar";

export function AppLayout() {
  return (
    <PomodoroProvider>
      <div className="flex h-screen bg-background text-foreground">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </PomodoroProvider>
  );
}