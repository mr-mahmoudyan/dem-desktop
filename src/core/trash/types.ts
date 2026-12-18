export type TrashKind = 'inbox' | 'task' | 'project' | 'note' | 'habit'
export type TrashDestination = 'Next actions' | 'Waiting for' | 'Maybe one day' | 'Inbox' | 'Projects' | 'Reference' | 'Habits'

export interface TrashRow {
  kind: TrashKind
  id: string
  title: string
  fromProject: string | null
  deletedAt: number // Unix ms UTC
  expiresAt: number
  restoresTo: TrashDestination
  notes: string
}

export interface TrashQuery {
  kind?: TrashKind
  search?: string
}