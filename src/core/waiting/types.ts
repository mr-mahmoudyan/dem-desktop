export type Channel = 'email' | 'phone' | 'chat' | 'in_person' | 'other'

export interface WaitingRow {
  taskId: string
  what: string // what you asked for
  notes: string
  person: string
  channel: Channel | null
  askedOn: string | null // "YYYY-MM-DD"
  followUpOn: string | null
  projectId: string | null
  projectTitle: string | null
  blocksTaskId: string | null
  blocksTaskTitle: string | null
  receivedAt: number | null // Unix ms UTC
  followUpCount: number
  followUpNow: boolean
  overdue: boolean
}

export type WaitingFilter = 'all' | 'overdue' | 'received'

export interface WaitingQuery {
  filter?: WaitingFilter
  search?: string
}

export interface NewWaiting {
  what: string
  person: string
  projectId?: string
  channel?: Channel
  askedOn?: string
  followUpOn?: string
  note?: string
}

/** Full replace of the detail panel's fields. */
export interface WaitingEdit {
  what: string
  person: string
  channel: Channel | null
  askedOn: string | null
  followUpOn: string | null
  projectId: string | null
  blocksTaskId: string | null
  note: string
}

export interface FollowUp {
  id: string
  taskId: string
  note: string
  happenedOn: string
}