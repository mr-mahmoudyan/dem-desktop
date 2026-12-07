import type { DoneRange, Quadrant, TaskEdit, TaskRow } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ---------------------------------------------------------------- matrix

export interface QuadrantMeta {
  id: Quadrant
  label: string
  hint: string
}

export const MATRIX_QUADRANTS: QuadrantMeta[] = [
  { id: 'do_first', label: 'Do first', hint: 'Important and urgent' },
  { id: 'delegate', label: 'Delegate', hint: 'Urgent, not important' },
  { id: 'schedule', label: 'Schedule', hint: 'Important, not urgent' },
  { id: 'let_go', label: 'Let go', hint: 'Neither' },
]

export const LIST_FILTERS: { value: Quadrant | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'do_first', label: 'Do first' },
  { value: 'schedule', label: 'Schedule' },
  { value: 'delegate', label: 'Delegate' },
]

export const quadrantLabel = (q: Quadrant): string =>
  q === 'unsorted' ? 'Unsorted' : (MATRIX_QUADRANTS.find((m) => m.id === q)?.label ?? 'Unsorted')

export function groupByQuadrant(rows: TaskRow[]): Record<Quadrant, TaskRow[]> {
  const out: Record<Quadrant, TaskRow[]> = { do_first: [], schedule: [], delegate: [], let_go: [], unsorted: [] }
  for (const r of rows) out[r.quadrant].push(r)
  return out
}

// ------------------------------------------------------------- durations

/** 25 -> "25 min", 60 -> "1 h", 90 -> "1 h 30 min" */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** 1_500_000 -> "25m", 4_200_000 -> "1h 10m". Under a minute shows "0m". */
export function formatFocus(ms: number): string {
  const total = Math.floor(ms / 60_000)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h === 0 ? `${m}m` : `${h}h ${m}m`
}

/** Matrix chip: estimate as "25m" / "1h 30m"; empty when there is none. */
export function chipEstimate(min: number | null): string {
  return min == null ? '' : formatFocus(min * 60_000)
}

// ----------------------------------------------------------------- dates

export const startOfDay = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Monday-based week start, local time. */
export function startOfWeek(ms: number): number {
  const d = new Date(startOfDay(ms))
  const back = (d.getDay() + 6) % 7
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
}

export const startOfMonth = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

/** Lower bound for the Done list, or undefined for "All". */
export function sinceFor(range: DoneRange, now: number): number | undefined {
  switch (range) {
    case 'today': return startOfDay(now)
    case 'week': return startOfWeek(now)
    case 'month': return startOfMonth(now)
    case 'all': return undefined
  }
}

export const clockLabel = (ms: number) => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "6 Dec, 14:30" */
export function finishedAtLabel(ms: number): string {
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${clockLabel(ms)}`
}

// ------------------------------------------------------------------ done

export interface DoneGroup {
  key: 'today' | 'yesterday' | 'week' | 'month' | 'earlier'
  label: string
  rows: TaskRow[]
  focusedMs: number
}

const GROUP_LABELS: Record<DoneGroup['key'], string> = {
  today: 'Today', yesterday: 'Yesterday', week: 'This week', month: 'This month', earlier: 'Earlier',
}

function groupKey(completedAt: number, now: number): DoneGroup['key'] {
  const today = startOfDay(now)
  const yesterday = new Date(new Date(today).getFullYear(), new Date(today).getMonth(), new Date(today).getDate() - 1).getTime()
  if (completedAt >= today) return 'today'
  if (completedAt >= yesterday) return 'yesterday'
  if (completedAt >= startOfWeek(now)) return 'week'
  if (completedAt >= startOfMonth(now)) return 'month'
  return 'earlier'
}

/** Done rows (newest first) grouped for the list; empty groups are left out. */
export function groupDone(rows: TaskRow[], now: number): DoneGroup[] {
  const order: DoneGroup['key'][] = ['today', 'yesterday', 'week', 'month', 'earlier']
  const map = new Map<DoneGroup['key'], DoneGroup>()
  for (const r of rows) {
    if (r.completedAt == null) continue
    const key = groupKey(r.completedAt, now)
    const g = map.get(key) ?? { key, label: GROUP_LABELS[key], rows: [], focusedMs: 0 }
    g.rows.push(r)
    g.focusedMs += r.focusedMs
    map.set(key, g)
  }
  return order.flatMap((k) => (map.has(k) ? [map.get(k)!] : []))
}

/** "5 finished today · 2h 10m focused" */
export function doneSummary(rows: TaskRow[], now: number): string {
  const today = startOfDay(now)
  const mine = rows.filter((r) => r.completedAt != null && r.completedAt >= today)
  const focused = mine.reduce((s, r) => s + r.focusedMs, 0)
  return `${mine.length} finished today · ${formatFocus(focused)} focused`
}

// ------------------------------------------------------------ detail form

export const toEdit = (t: TaskRow): TaskEdit => ({
  title: t.title,
  notes: t.notes,
  projectId: t.projectId,
  dueDate: t.dueDate,
  estimateMin: t.estimateMin,
})

export const sameEdit = (a: TaskEdit, b: TaskEdit) =>
  a.title === b.title && a.notes === b.notes && a.projectId === b.projectId && a.dueDate === b.dueDate && a.estimateMin === b.estimateMin

/** After a task leaves the list, pick the neighbour to show next. */
export function nextAfterRemoval(rows: { id: string }[], removedId: string): string | null {
  const i = rows.findIndex((r) => r.id === removedId)
  if (i === -1) return rows[0]?.id ?? null
  return (rows[i + 1] ?? rows[i - 1])?.id ?? null
}