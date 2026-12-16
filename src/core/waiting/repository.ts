import type { FollowUp, NewWaiting, WaitingEdit, WaitingQuery, WaitingRow } from './types'

/** `today` is the user's local date, "YYYY-MM-DD". */
export interface WaitingRepository {
  list(query: WaitingQuery, today: string): Promise<WaitingRow[]>
  dueCount(today: string): Promise<number>
  create(input: NewWaiting, today: string): Promise<WaitingRow>
  update(taskId: string, edit: WaitingEdit, today: string): Promise<WaitingRow>
  markReceived(taskId: string, today: string): Promise<WaitingRow>
  reopen(taskId: string, today: string): Promise<WaitingRow>
  snooze(taskId: string, days: number, today: string): Promise<WaitingRow>
  followUps(taskId: string): Promise<FollowUp[]>
  logFollowUp(taskId: string, note: string, happenedOn: string): Promise<FollowUp>
  deleteFollowUp(id: string): Promise<void>
}
