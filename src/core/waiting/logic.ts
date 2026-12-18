import type { Channel, WaitingRow } from './types'
import type { TFunction } from 'i18next'
import { formattingLocale } from '@/app/language'

const pad = (n: number) => String(n).padStart(2, '0')

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'email', label: 'email' },
  { value: 'phone', label: 'phone' },
  { value: 'chat', label: 'chat' },
  { value: 'in_person', label: 'in_person' },
  { value: 'other', label: 'other' },
]

export const SNOOZE_CHOICES = [
  { days: 1 },
  { days: 3 },
  { days: 7 },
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
export function waitingFor(askedOn: string | null, today: string, t: TFunction): string | null {
  if (!askedOn) return null
  const n = daysBetween(askedOn, today)
  if (n < 0) return null
  if (n === 0) return t('waiting.askedToday')
  return t('waiting.waitingDays', { count: n })
}

/** "Follow up today", "Overdue 3 days", "Follow up Fri", "Follow up 24 Dec" */
export function followUpLabel(
  row: Pick<WaitingRow, 'followUpOn' | 'receivedAt'>,
  today: string,
  locale: string,
  t: TFunction,
): string {
  const localeForFormatting = formattingLocale(locale)
  if (row.receivedAt != null) {
    const date = new Intl.DateTimeFormat(localeForFormatting, { day: 'numeric', month: 'short' }).format(row.receivedAt)
    return t('waiting.receivedOn', { date })
  }
  if (!row.followUpOn) return t('waiting.noFollowUpDate')
  const n = daysBetween(today, row.followUpOn)
  if (n < 0) return t('waiting.overdueDays', { count: -n })
  if (n === 0) return t('waiting.followUpToday')
  if (n === 1) return t('waiting.followUpTomorrow')
  if (n < 7) {
    const [y, m, d] = row.followUpOn.split('-').map(Number)
    const weekday = new Intl.DateTimeFormat(localeForFormatting, { weekday: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(y, m - 1, d)))
    return t('waiting.followUpWeekday', { weekday })
  }
  const [y, m, d] = row.followUpOn.split('-').map(Number)
  const date = new Intl.DateTimeFormat(localeForFormatting, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
  return t('waiting.followUpDate', { date })
}

export function groupWaiting(rows: WaitingRow[]): { now: WaitingRow[]; later: WaitingRow[] } {
  return { now: rows.filter((r) => r.followUpNow), later: rows.filter((r) => !r.followUpNow) }
}
