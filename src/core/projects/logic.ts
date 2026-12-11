import type { ProjectRow, ProjectStatus, ProjectTask } from './types'

export const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'someday', label: 'On hold' },
  { value: 'done', label: 'Done' },
]

export const EMPTY_TEXT: Record<ProjectStatus, string> = {
  active: 'No active projects yet.',
  someday: 'Nothing on hold.',
  done: 'No finished projects yet.',
}

export function parseStatus(value: string | null): ProjectStatus | undefined {
  return STATUS_OPTIONS.find((o) => o.value === value)?.value
}

/** 0 to 100, whole numbers. No tasks means 0. */
export function progressPercent(p: Pick<ProjectRow, 'taskTotal' | 'taskDone'>): number {
  if (p.taskTotal <= 0) return 0
  return Math.min(100, Math.round((p.taskDone / p.taskTotal) * 100))
}

export function progressText(p: Pick<ProjectRow, 'taskTotal' | 'taskDone'>): string {
  if (p.taskTotal <= 0) return 'No subtasks yet'
  return `${p.taskDone} of ${p.taskTotal} ${p.taskTotal === 1 ? 'subtask' : 'subtasks'} done`
}

/** The first unfinished task, in list order. */
export function nextTaskId(tasks: ProjectTask[]): string | null {
  return tasks.find((t) => !t.done)?.id ?? null
}

/** What the person can do with a project in this status. */
export function statusActions(status: ProjectStatus): { label: string; to: ProjectStatus }[] {
  switch (status) {
    case 'active':
      return [{ label: 'Put on hold', to: 'someday' }, { label: 'Mark done', to: 'done' }]
    case 'someday':
      return [{ label: 'Make active', to: 'active' }, { label: 'Mark done', to: 'done' }]
    case 'done':
      return [{ label: 'Reopen', to: 'active' }]
  }
}