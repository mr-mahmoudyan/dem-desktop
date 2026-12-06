import { invoke } from '@tauri-apps/api/core'
import type { InboxRepository } from '@/core/inbox/repository'
import type { ClarifyInput, InboxItem, InboxListQuery } from '@/core/inbox/types'

// ADAPT: reuse your existing invoke wrapper if you have one.
export const inboxRepository: InboxRepository = {
  list: (query: InboxListQuery = {}) => invoke<InboxItem[]>('inbox_list', { query }),
  countOpen: () => invoke<number>('inbox_count'),
  captureText: (text) => invoke<InboxItem>('inbox_capture_text', { text }),
  captureFile: (sourcePath) => invoke<InboxItem>('inbox_capture_file', { sourcePath }),
  clarify: (input: ClarifyInput) => invoke<InboxItem>('inbox_clarify', { input }),
  trash: (id) => invoke<void>('inbox_trash', { id }),
  restore: (id) => invoke<void>('inbox_restore', { id }),
}