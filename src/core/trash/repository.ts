import type { TrashKind, TrashQuery, TrashRow } from './types'

export interface TrashRepository {
  list(query?: TrashQuery): Promise<TrashRow[]>
  restore(kind: TrashKind, id: string): Promise<void>
  deleteNow(kind: TrashKind, id: string): Promise<void>
  empty(): Promise<number>
  /** Used by Maybe one day and Waiting for. */
  trashTask(id: string): Promise<void>
}