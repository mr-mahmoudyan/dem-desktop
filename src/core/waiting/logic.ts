import type { Channel, WaitingRow } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'chat', label: 'Chat' },
  { value: 'in_person', label: 'In person' },
  { value: 'other', label: 'Other' },
]

export const SNOOZE_CHOICES = [
  { days: 1, label: 'Tomorrow' },
  { days: 3, label: 'In 3 days' },
  { days: 7, label: 'Next week' },
]

/** The user's local date as "YYYY-MM-DD". */
export const todayIso = (now: number): string => {
  const d = new Date(now)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}
/** Whole days from a to b (b later = positive). */
export const daysBetween = (a: string, b: string) => dayNumber(b) - dayNumber(a)

/** "PN" badge: two words -> first letters, one word -> first two letters. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const chars = words.length > 1 ? [words[0][0], words[1][0]] : [...words[0]].slice(0, 2)
  return chars.join('').toUpperCase()
}

/** "waiting 12 days" */
export function waitingFor(askedOn: string | null, today: string): string | null {
  if (!askedOn) return null
  const n = daysBetween(askedOn, today)
  if (n < 0) return null
  if (n === 0) return 'asked today'
  return `waiting ${n} ${n === 1 ? 'day' : 'days'}`
}

const weekdayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

/** "Follow up today", "Overdue 3 days", "Follow up Fri", "Follow up 24 Dec" */
export function followUpLabel(row: Pick<WaitingRow, 'followUpOn' | 'receivedAt'>, today: string): string {
  if (row.receivedAt != null) {
    const d = new Date(row.receivedAt)
    return `Received ${d.getDate()} ${MONTHS[d.getMonth()]}`
  }
  if (!row.followUpOn) return 'No follow-up date'
  const n = daysBetween(today, row.followUpOn)
  if (n < 0) return `Overdue ${-n} ${-n === 1 ? 'day' : 'days'}`
  if (n === 0) return 'Follow up today'
  if (n === 1) return 'Follow up tomorrow'
  if (n < 7) return `Follow up ${weekdayOf(row.followUpOn)}`
  return `Follow up ${shortDate(row.followUpOn)}`
}

export function groupWaiting(rows: WaitingRow[]): { now: WaitingRow[]; later: WaitingRow[] } {
  return { now: rows.filter((r) => r.followUpNow), later: rows.filter((r) => !r.followUpNow) }
}

export function dueHeading(count: number): string {
  if (count === 0) return 'Nothing to follow up today'
  return count === 1 ? '1 needs a follow-up today' : `${count} need a follow-up today`
}