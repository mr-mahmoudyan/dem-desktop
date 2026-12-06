import { invoke } from "@tauri-apps/api/core";
import type { TaskRepository } from "@/core/repositories";
import type { Task } from "@/core/types";

export const taskRepository: TaskRepository = {
  create: (input) => invoke<Task>("task_create", { input }),
  list: (status) => invoke<Task[]>("task_list", { status: status ?? null }),
  listForProject: (projectId) => invoke<Task[]>("task_list_for_project", { projectId }),
  setStatus: (id, status) => invoke<Task>("task_set_status", { id, status }),
  remove: (id) => invoke<void>("task_delete", { id }),
};
