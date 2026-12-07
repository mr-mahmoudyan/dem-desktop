import type { TaskRow } from '@/core/next-actions/types'
import { saveTarget } from '@/features/pomodoro/focusTarget'

export function setFocusTarget(task: Pick<TaskRow, 'id' | 'title' | 'projectId' | 'projectTitle'>): void {
  saveTarget({
    projectId: task.projectId,
    projectTitle: task.projectTitle,
    taskId: task.id,
    taskTitle: task.title,
  })
}

export const POMODORO_PATH = '/pomodoro'