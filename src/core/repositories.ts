import type {
  NewSession,
  NewTask,
  PomodoroState,
  Session,
  SessionOutcome,
  Task,
  TaskStatus,
} from "@/core/types";

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
  list(status?: TaskStatus): Promise<Task[]>;
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  remove(id: string): Promise<void>;
}

export interface SessionRepository {
  state(): Promise<PomodoroState>;
  start(input: NewSession): Promise<Session>;
  pause(id: string): Promise<Session>;
  resume(id: string): Promise<Session>;
  finish(id: string, outcome: SessionOutcome): Promise<Session>;
}