export type Quadrant = 'do_first' | 'schedule' | 'delegate' | 'let_go' | 'unsorted'

export interface TaskRow {
  id: string
  title: string
  notes: string
  status: 'next' | 'waiting' | 'someday' | 'done'
  projectId: string | null
  projectTitle: string | null
  dueDate: string | null // "YYYY-MM-DD"
  estimateMin: number | null
  quadrant: Quadrant
  completedAt: number | null // Unix ms UTC
  createdAt: number
  subtaskTotal: number
  subtaskDone: number
  focusedMs: number
  sessions: number
}

export interface Subtask {
  id: string
  taskId: string
  title: string
  done: boolean
  position: number
}

export interface TaskQuery {
  quadrant?: Quadrant
  projectId?: string
  search?: string
  since?: number // Done list: completed at or after (Unix ms)
}

/** Full replace of the detail panel's fields. */
export interface TaskEdit {
  title: string
  notes: string
  projectId: string | null
  dueDate: string | null
  estimateMin: number | null
}

export type DoneRange = 'today' | 'week' | 'month' | 'all'
export type NextView = 'list' | 'matrix' | 'done'