import { invoke } from '@tauri-apps/api/core'
import type { ProjectsRepository } from '@/core/projects/repository'
import type { ProjectDetail, ProjectRow, ProjectTask } from '@/core/projects/types'

// Not to be confused with `projectRepository` (platform/tauri/projects.ts): that one only lists active
// projects for the pickers. This one backs the Projects page.
export const projectsRepository: ProjectsRepository = {
  rows: (status) => invoke<ProjectRow[]>('project_rows', { status }),
  detail: (id, sinceWeek) => invoke<ProjectDetail>('project_detail', { id, sinceWeek }),
  create: (title) => invoke<ProjectRow>('project_add', { title }),
  update: (id, edit) => invoke<void>('project_update', { id, edit }),
  setStatus: (id, status) => invoke<void>('project_set_status', { id, status }),
  trash: (id) => invoke<void>('project_trash', { id }),
  addTask: (projectId, title) => invoke<ProjectTask>('project_task_add', { projectId, title }),
}