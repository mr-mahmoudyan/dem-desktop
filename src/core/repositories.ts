import type { NewTask, Task, TaskStatus } from "@/core/types";

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
  list(status?: TaskStatus): Promise<Task[]>;
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  remove(id: string): Promise<void>;
}