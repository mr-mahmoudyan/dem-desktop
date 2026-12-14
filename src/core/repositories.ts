import type {
  FocusStats,
  FocusStatsQuery,
  NewProject,
  NewSession,
  NewTask,
  PomodoroState,
  Project,
  Session,
  SessionOutcome,
  Task,
  TaskStatus,
} from "@/core/types";

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
  list(status?: TaskStatus): Promise<Task[]>;
  listForProject(projectId: string): Promise<Task[]>;
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  remove(id: string): Promise<void>;
}

export interface SessionRepository {
  state(): Promise<PomodoroState>;
  start(input: NewSession): Promise<Session>;
  pause(id: string): Promise<Session>;
  resume(id: string): Promise<Session>;
  /** Adds time to a running or paused break. */
  extend(id: string, extraSeconds: number): Promise<Session>;
  finish(id: string, outcome: SessionOutcome): Promise<Session>;
}

export interface ProjectRepository {
  create(input: NewProject): Promise<Project>;
  list(): Promise<Project[]>;
}

export interface StatsRepository {
  focus(query: FocusStatsQuery): Promise<FocusStats>;
}
