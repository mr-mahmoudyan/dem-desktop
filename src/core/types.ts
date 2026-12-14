export type TaskStatus = "next" | "waiting" | "someday" | "done";

export interface Task {
  id: string;
  title: string;
  notes: string;
  status: TaskStatus;
  projectId: string | null;
  dueDate: string | null; // "YYYY-MM-DD", a local calendar date
  important: boolean;
  urgent: boolean;
  completedAt: number | null; // Unix ms (UTC)
  createdAt: number;
  updatedAt: number;
}

export interface NewTask {
  title: string;
  notes?: string;
  status?: TaskStatus;
  projectId?: string | null;
  dueDate?: string | null;
  important?: boolean;
  urgent?: boolean;
}

export type SessionKind = "focus" | "short_break" | "long_break";
export type SessionOutcome = "completed" | "stopped";

export interface Session {
  id: string;
  taskId: string | null;
  kind: SessionKind;
  plannedSeconds: number;
  startedAt: number; // Unix ms
  endsAt: number; // absolute end time (Unix ms); meaningful while running
  pausedRemainingMs: number | null; // set while paused
  endedAt: number | null;
  outcome: SessionOutcome | null;
  focusedMs: number; // time actually spent, excluding pauses
}

export interface NewSession {
  kind: SessionKind;
  plannedSeconds: number;
  taskId?: string | null;
}

export interface PomodoroState {
  active: Session | null;
  lastEnded: Session | null;
  cycleFocusCount: number; // completed focus sessions since the last long break
}

export interface Project {
  id: string;
  title: string;
  createdAt: number;
}

export interface NewProject {
  title: string;
}

export interface FocusStatsQuery {
  projectId: string | null;
  sinceToday: number; // Unix ms, local midnight
  sinceWeek: number; // Unix ms, local Monday midnight
  sinceMonth: number; // Unix ms, local midnight on the 1st
}

export interface FocusStats {
  todayMs: number;
  weekMs: number;
  monthMs: number;
  projectMs: number;
  taskMs: Record<string, number>; // focus time per task of the project
}

export type TimerStatus = "idle" | "running" | "paused";

/** What the tray and the floating timer need to know about the timer. */
export interface TimerSnapshot {
  status: TimerStatus;
  kind: SessionKind;
  endsAt: number; // absolute end time (Unix ms), used while running
  remainingMs: number; // time left while paused or idle
  title: string | null; // task being worked on
  session: number; // "Session N of 4": the focus session that is running or next
  plannedMs: number; // planned length of the running or next session (grows when a break is extended)
}

export type TimerCommand = "toggle" | "skip";
