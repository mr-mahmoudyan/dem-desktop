import { saveTarget } from '@/features/pomodoro/focusTarget'

interface Ref {
  id: string
  title: string
}

/** Work on one task of a project. */
export function focusOnTask(project: Ref, task: Ref): void {
  saveTarget({ projectId: project.id, projectTitle: project.title, taskId: task.id, taskTitle: task.title })
}

/** Work on the project: its next action if it has one, else the project alone. */
export function focusOnProject(project: Ref, next: Ref | null): void {
  saveTarget({
    projectId: project.id,
    projectTitle: project.title,
    taskId: next?.id ?? null,
    taskTitle: next?.title ?? null,
  })
}