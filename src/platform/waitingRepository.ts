import { invoke } from '@tauri-apps/api/core'
import type { WaitingRepository } from '@/core/waiting/repository'
import type { FollowUp, NewWaiting, WaitingEdit, WaitingQuery, WaitingRow } from '@/core/waiting/types'

export const waitingRepository: WaitingRepository = {
  list: (query: WaitingQuery, today) => invoke<WaitingRow[]>('waiting_list', { query, today }),
  dueCount: (today) => invoke<number>('waiting_due_count', { today }),
  create: (input: NewWaiting, today) => invoke<WaitingRow>('waiting_create', { input, today }),
  update: (taskId, edit: WaitingEdit, today) => invoke<WaitingRow>('waiting_update', { taskId, edit, today }),
  markReceived: (taskId, today) => invoke<WaitingRow>('waiting_received', { taskId, today }),
  reopen: (taskId, today) => invoke<WaitingRow>('waiting_reopen', { taskId, today }),
  snooze: (taskId, days, today) => invoke<WaitingRow>('waiting_snooze', { taskId, days, today }),
  followUps: (taskId) => invoke<FollowUp[]>('follow_up_list', { taskId }),
  logFollowUp: (taskId, note, happenedOn) => invoke<FollowUp>('follow_up_log', { taskId, note, happenedOn }),
  deleteFollowUp: (id) => invoke<void>('follow_up_delete', { id }),
}