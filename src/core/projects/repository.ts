import type { ProjectDetail, ProjectEdit, ProjectRow, ProjectStatus, ProjectTask } from './types'

export interface ProjectsRepository {
  rows(status: ProjectStatus): Promise<ProjectRow[]>
  detail(id: string, sinceWeek: number): Promise<ProjectDetail>
  create(title: string): Promise<ProjectRow>
  update(id: string, edit: ProjectEdit): Promise<void>
  setStatus(id: string, status: ProjectStatus): Promise<void>
  trash(id: string): Promise<void>
  addTask(projectId: string, title: string): Promise<ProjectTask>
}