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