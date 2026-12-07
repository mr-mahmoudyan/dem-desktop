import { invoke } from '@tauri-apps/api/core'
import type { NextActionsRepository } from '@/core/next-actions/repository'
import type { Quadrant, Subtask, TaskEdit, TaskQuery, TaskRow } from '@/core/next-actions/types'

// ADAPT: reuse your existing invoke wrapper if you have one.
export const nextActionsRepository: NextActionsRepository = {
  list: (query: TaskQuery = {}) => invoke<TaskRow[]>('next_list', { query }),
  listDone: (query: TaskQuery = {}) => invoke<TaskRow[]>('next_done_list', { query }),
  listSomeday: (query: TaskQuery = {}) => invoke<TaskRow[]>('someday_list', { query }),
  count: () => invoke<number>('next_count'),
  finish: (id) => invoke<TaskRow>('next_finish', { id }),
  reopen: (id) => invoke<TaskRow>('next_reopen', { id }),
  moveToNext: (id) => invoke<TaskRow>('next_move_to_next', { id }),
  setQuadrant: (id: string, quadrant: Quadrant) => invoke<TaskRow>('next_set_quadrant', { id, quadrant }),
  update: (id: string, edit: TaskEdit) => invoke<TaskRow>('next_update', { id, edit }),
  backToInbox: (id) => invoke<void>('next_back_to_inbox', { id }),

  subtasks: (taskId) => invoke<Subtask[]>('subtask_list', { taskId }),
  addSubtask: (taskId, title) => invoke<Subtask>('subtask_add', { taskId, title }),
  setSubtaskDone: (id, done) => invoke<void>('subtask_set_done', { id, done }),
  renameSubtask: (id, title) => invoke<void>('subtask_rename', { id, title }),
  deleteSubtask: (id) => invoke<void>('subtask_delete', { id }),
}