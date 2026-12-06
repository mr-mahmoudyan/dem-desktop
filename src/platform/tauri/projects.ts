import { invoke } from "@tauri-apps/api/core";
import type { ProjectRepository } from "@/core/repositories";
import type { Project } from "@/core/types";

export const projectRepository: ProjectRepository = {
  create: (input) => invoke<Project>("project_create", { input }),
  list: () => invoke<Project[]>("project_list"),
};
