import { invoke } from '@tauri-apps/api/core'
import type { TrashRepository } from '@/core/trash/repository'
import type { TrashKind, TrashQuery, TrashRow } from '@/core/trash/types'

export const trashRepository: TrashRepository = {
  list: (query: TrashQuery = {}) => invoke<TrashRow[]>('trash_list', { query }),
  restore: (kind: TrashKind, id) => invoke<void>('trash_restore', { kind, id }),
  deleteNow: (kind: TrashKind, id) => invoke<void>('trash_delete_now', { kind, id }),
  empty: () => invoke<number>('trash_empty'),
  trashTask: (id) => invoke<void>('task_trash', { id }),
}