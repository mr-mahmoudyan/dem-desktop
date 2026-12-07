import type { Subtask, TaskEdit, TaskQuery, TaskRow, Quadrant } from './types'

export interface NextActionsRepository {
  list(query?: TaskQuery): Promise<TaskRow[]>
  listDone(query?: TaskQuery): Promise<TaskRow[]>
  listSomeday(query?: TaskQuery): Promise<TaskRow[]>
  count(): Promise<number>
  finish(id: string): Promise<TaskRow>
  reopen(id: string): Promise<TaskRow>
  moveToNext(id: string): Promise<TaskRow>
  setQuadrant(id: string, quadrant: Quadrant): Promise<TaskRow>
  update(id: string, edit: TaskEdit): Promise<TaskRow>
  backToInbox(id: string): Promise<void>

  subtasks(taskId: string): Promise<Subtask[]>
  addSubtask(taskId: string, title: string): Promise<Subtask>
  setSubtaskDone(id: string, done: boolean): Promise<void>
  renameSubtask(id: string, title: string): Promise<void>
  deleteSubtask(id: string): Promise<void>
}
