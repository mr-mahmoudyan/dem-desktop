export type TrashKind = 'inbox' | 'task' | 'project' | 'note' | 'habit'

export interface TrashRow {
  kind: TrashKind
  id: string
  title: string
  fromProject: string | null
  deletedAt: number // Unix ms UTC
  expiresAt: number
  restoresTo: string
  notes: string
}

export interface TrashQuery {
  kind?: TrashKind
  search?: string
}