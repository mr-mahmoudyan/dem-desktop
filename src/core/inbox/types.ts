export type InboxKind = 'text' | 'voice' | 'image' | 'file'

export type ClarifyOutcome =
  | 'next_action'
  | 'project'
  | 'waiting_for'
  | 'reference'
  | 'maybe_one_day'
  | 'done'

export interface InboxItem {
  id: string
  kind: InboxKind
  title: string
  note: string | null
  fileName: string | null
  fileMime: string | null
  fileSize: number | null
  durationMs: number | null
  status: 'inbox' | 'clarified'
  outcome: ClarifyOutcome | null
  targetId: string | null
  capturedAt: number // Unix ms UTC
  clarifiedAt: number | null
  deletedAt: number | null
}

export type InboxSort = 'newest' | 'oldest'

export interface InboxListQuery {
  kind?: InboxKind
  search?: string
  sort?: InboxSort
}

export interface ClarifyInput {
  id: string
  outcome: ClarifyOutcome
  actionText?: string
  projectId?: string
  estimateMin?: number
  dueDate?: string // "YYYY-MM-DD"
  waitingFor?: string
  important?: boolean
  urgent?: boolean
}