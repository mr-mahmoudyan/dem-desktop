import type { ClarifyInput, InboxItem } from './types'

const MIN = 60_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** "Captured when" label, in local time. */
export function capturedLabel(capturedAt: number, now: number): string {
  const diff = now - capturedAt
  if (diff < MIN) return 'Just now'
  if (diff < 60 * MIN) return `${Math.floor(diff / MIN)} min ago`
  const d = new Date(capturedAt)
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(d)) / 86_400_000)
  if (days === 0) return `Today, ${time}`
  if (days === 1) return `Yesterday, ${time}`
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

/** Right-hand label of an inbox row: "Text", "File · 1.2 MB", "Voice · 0:24". */
export function kindLabel(item: Pick<InboxItem, 'kind' | 'fileSize' | 'durationMs'>): string {
  switch (item.kind) {
    case 'text':
      return 'Text'
    case 'image':
      return 'Image'
    case 'file':
      return item.fileSize == null ? 'File' : `File · ${formatBytes(item.fileSize)}`
    case 'voice': {
      if (item.durationMs == null) return 'Voice'
      const s = Math.round(item.durationMs / 1000)
      return `Voice · ${Math.floor(s / 60)}:${pad(s % 60)}`
    }
  }
}

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate()

export function isValidDueDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return y >= 1970 && mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo)
}

export type ClarifyField = 'actionText' | 'waitingFor' | 'dueDate' | 'estimateMin'

/** Same rules as the Rust side, so the form can show the error before sending. */
export function validateClarify(
  input: Pick<ClarifyInput, 'outcome' | 'actionText' | 'waitingFor' | 'dueDate' | 'estimateMin'>,
): { field: ClarifyField; message: string } | null {
  const needsText = ['next_action', 'project', 'waiting_for'].includes(input.outcome)
  if (needsText && !input.actionText?.trim()) {
    return { field: 'actionText', message: 'Write the next action first' }
  }
  if (input.outcome === 'waiting_for' && !input.waitingFor?.trim()) {
    return { field: 'waitingFor', message: 'Who are you waiting for?' }
  }
  if (input.dueDate && !isValidDueDate(input.dueDate)) {
    return { field: 'dueDate', message: 'Use a valid date' }
  }
  if (input.estimateMin != null && !(Number.isInteger(input.estimateMin) && input.estimateMin >= 1 && input.estimateMin <= 1440)) {
    return { field: 'estimateMin', message: 'Estimate must be 1 to 1440 minutes' }
  }
  return null
}

/** Next item to show after `currentId` leaves the list; null when the list is empty. */
export function nextSelection(items: InboxItem[], currentId: string | null): string | null {
  if (items.length === 0) return null
  const i = items.findIndex((x) => x.id === currentId)
  if (i === -1) return items[0].id
  return (items[i + 1] ?? items[i - 1] ?? null)?.id ?? null
}

/** "Skip": move to the next item, wrapping to the first. Stays put with one item. */
export function skipSelection(items: InboxItem[], currentId: string | null): string | null {
  if (items.length === 0) return null
  const i = items.findIndex((x) => x.id === currentId)
  return items[(i + 1) % items.length].id
}
