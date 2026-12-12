import type { TrashKind, TrashRow } from './types'

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

/** A row at or below this many days left goes under "Deleted for good soon". */
export const SOON_DAYS = 3

export const daysLeft = (expiresAt: number, now: number) => Math.max(0, Math.ceil((expiresAt - now) / DAY))

export function daysLeftLabel(n: number): string {
  if (n <= 0) return 'Less than a day left'
  return `${n} ${n === 1 ? 'day' : 'days'} left`
}

export const KIND_LABEL: Record<TrashKind, string> = { inbox: 'Inbox', task: 'Task', project: 'Project', note: 'Note', habit: 'Habit' }

export const TRASH_FILTERS: { value: TrashKind | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'task', label: 'Tasks' },
  { value: 'project', label: 'Projects' },
  { value: 'note', label: 'Notes' },
  { value: 'habit', label: 'Habits' },
]

export const shortDate = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
/** "6 Dec 2026, 14:30" */
export const fullDate = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "Task · deleted 6 Dec" */
export const rowSubtitle = (r: TrashRow) => `${KIND_LABEL[r.kind]} · deleted ${shortDate(r.deletedAt)}`
/** "Task · from Website" */
export const detailSubtitle = (r: TrashRow) => (r.fromProject ? `${KIND_LABEL[r.kind]} · from ${r.fromProject}` : KIND_LABEL[r.kind])

export function groupTrash(rows: TrashRow[], now: number): { soon: TrashRow[]; earlier: TrashRow[] } {
  const soon: TrashRow[] = []
  const earlier: TrashRow[] = []
  for (const r of rows) (daysLeft(r.expiresAt, now) <= SOON_DAYS ? soon : earlier).push(r)
  return { soon, earlier }
}

export const countLabel = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`