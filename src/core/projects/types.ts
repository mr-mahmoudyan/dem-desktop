/** `someday` is shown as "On hold". */
export type ProjectStatus = 'active' | 'someday' | 'done'

export interface ProjectRow {
  id: string
  title: string
  status: ProjectStatus
  createdAt: number
  taskTotal: number // Next actions plus finished ones
  taskDone: number
  focusedMs: number // finished focus time on all tasks of the project
}

export interface ProjectTask {
  id: string
  title: string
  done: boolean
  focusedMs: number
  createdAt: number
}

export interface ProjectDetail extends ProjectRow {
  outcome: string // "Desired outcome"
  weekMs: number // focus time since the start of this week (local Monday)
  tasks: ProjectTask[]
}

export interface ProjectEdit {
  title: string
  outcome: string
}