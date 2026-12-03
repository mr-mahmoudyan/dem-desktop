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