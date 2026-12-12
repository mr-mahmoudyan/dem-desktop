import { daysBetween, todayIso } from '../waiting/logic'
import type { Frequency, Habit, HabitStep, Routine, StepInput } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export const ROUTINES: { value: Routine; label: string }[] = [
  { value: 'morning', label: 'Morning routine' },
  { value: 'noon', label: 'Noon routine' },
  { value: 'evening', label: 'Evening routine' },
  { value: 'night', label: 'Night routine' },
  { value: 'anytime', label: 'Anytime' },
]

export type RepeatKind = 'every' | 'weekdays' | 'custom' | 'monthly'

export const REPEAT_OPTIONS: { value: RepeatKind; label: string }[] = [
  { value: 'every', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'custom', label: 'Custom' },
  { value: 'monthly', label: 'Monthly' },
]

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const WEEKDAYS = [0, 1, 2, 3, 4]

export const daysFor = (kind: Exclude<RepeatKind, 'monthly'>): number[] => (kind === 'weekdays' ? WEEKDAYS : EVERY_DAY)

export function repeatKind(days: number[], frequency: Frequency = 'weekly'): RepeatKind {
  if (frequency === 'monthly') return 'monthly'
  const key = [...days].sort().join()
  if (key === EVERY_DAY.join()) return 'every'
  if (key === WEEKDAYS.join()) return 'weekdays'
  return 'custom'
}

/** Switches one weekday on or off. The last day cannot be switched off. */
export function toggleDay(days: number[], day: number): number[] {
  if (!days.includes(day)) return [...days, day].sort((a, b) => a - b)
  return days.length === 1 ? days : days.filter((d) => d !== day)
}

// ---- local calendar dates, "YYYY-MM-DD". All arithmetic is in UTC, so time zones and DST never matter.

const utc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d }
}
const fmt = (ms: number) => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function addDays(iso: string, n: number): string {
  const { y, m, d } = utc(iso)
  return fmt(Date.UTC(y, m - 1, d + n))
}

/** Monday = 0 ... Sunday = 6 */
export function weekdayIndex(iso: string): number {
  const { y, m, d } = utc(iso)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

/** The seven days (Monday to Sunday) of the week that contains `today`. */
export function weekDays(today: string): string[] {
  const monday = addDays(today, -weekdayIndex(today))
  return EVERY_DAY.map((i) => addDays(monday, i))
}

/** "8–14 Dec 2026", "30 Nov – 6 Dec 2026", "29 Dec 2026 – 4 Jan 2027" */
export function formatWeekRange(days: string[]): string {
  const a = utc(days[0])
  const b = utc(days[days.length - 1])
  const left = `${a.d} ${MONTHS[a.m - 1]}`
  const right = `${b.d} ${MONTHS[b.m - 1]} ${b.y}`
  if (a.y !== b.y) return `${left} ${a.y} – ${right}`
  if (a.m !== b.m) return `${left} – ${right}`
  return `${a.d}–${right}`
}

// ---- streaks and completion

const createdOn = (h: Habit) => todayIso(h.createdAt)

/** The first day that can count: creation day, or an earlier day that was marked. */
function firstDay(h: Habit): string {
  return h.checks.reduce((min, d) => (d < min ? d : min), createdOn(h))
}

export function isScheduled(h: Pick<Habit, 'frequency' | 'days' | 'monthDay'>, iso: string): boolean {
  if (h.frequency === 'monthly') {
    if (h.monthDay === null) return false
    const { y, m, d } = utc(iso)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return d === Math.min(h.monthDay, lastDay)
  }
  return h.days.includes(weekdayIndex(iso))
}

/**
 * Days in a row, counting back from today, on which the habit was done. Days it does not repeat on are skipped.
 * Today does not break the streak until it is over.
 */
export function currentStreak(h: Habit, today: string): number {
  const done = new Set(h.checks)
  const first = firstDay(h)
  let n = 0
  for (let d = today; d >= first; d = addDays(d, -1)) {
    if (done.has(d)) n++
    else if (!isScheduled(h, d)) continue
    else if (d !== today) break
  }
  return n
}

export function longestStreak(h: Habit, today: string): number {
  const done = new Set(h.checks)
  let run = 0
  let best = 0
  for (let d = firstDay(h); d <= today; d = addDays(d, 1)) {
    if (done.has(d)) best = Math.max(best, ++run)
    else if (isScheduled(h, d) && d !== today) run = 0
  }
  return best
}

/** Percent of this month's days done, from the 1st (or the day the habit was made) to today. Null before any day counts. */
export function completion(h: Habit, today: string): number | null {
  const done = new Set(h.checks)
  const monthStart = `${today.slice(0, 8)}01`
  const start = createdOn(h) > monthStart ? createdOn(h) : monthStart
  let counted = 0
  let ok = 0
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (done.has(d)) {
      counted++
      ok++
    } else if (isScheduled(h, d) && d < today) counted++ // today is not missed until it is over
  }
  return counted === 0 ? null : Math.round((ok / counted) * 100)
}

export type CellState = 'done' | 'missed' | 'off' | 'future'
export interface MonthCell {
  iso: string | null // null pads the first week so columns line up with Monday to Sunday
  state: CellState
}

export function monthGrid(h: Habit, today: string): MonthCell[] {
  const done = new Set(h.checks)
  const { y, m } = utc(today)
  const first = `${y}-${pad(m)}-01`
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: MonthCell[] = Array.from({ length: weekdayIndex(first) }, () => ({ iso: null, state: 'off' as CellState }))
  for (let i = 0; i < count; i++) {
    const iso = addDays(first, i)
    let state: CellState
    if (done.has(iso)) state = 'done'
    else if (iso > today) state = 'future'
    else if (isScheduled(h, iso) && iso >= createdOn(h)) state = 'missed'
    else state = 'off'
    cells.push({ iso, state })
  }
  return cells
}

// ---- text

export function stepsText(n: number): string {
  return n === 0 ? 'No steps' : `${n} ${n === 1 ? 'step' : 'steps'}`
}

export function streakText(n: number): string {
  return n === 0 ? 'No streak yet' : `${n} day streak`
}

/** "2 steps · about 30 min" (the time part only when steps have times) */
export function stepsSummary(steps: { minutes: number | null }[]): string {
  const total = steps.reduce((sum, s) => sum + (s.minutes ?? 0), 0)
  return total > 0 ? `${stepsText(steps.length)} · about ${total} min` : stepsText(steps.length)
}

export const minutesText = (m: number | null) => (m === null ? '' : `${m} min`)

/**
 * "10", "10 min", "10m" -> 10. Empty -> null (no time). Anything else, 0 or more than a day -> undefined.
 */
export function parseMinutes(text: string): number | null | undefined {
  const t = text.trim().toLowerCase()
  if (t === '') return null
  const m = /^(\d{1,4})\s*(m|min|mins)?$/.exec(t)
  if (!m) return undefined
  const n = Number(m[1])
  return n >= 1 && n <= 1440 ? n : undefined
}

export function groupByRoutine(habits: Habit[]): { routine: Routine; label: string; habits: Habit[] }[] {
  return ROUTINES.map((r) => ({ routine: r.value, label: r.label, habits: habits.filter((h) => h.routine === r.value) })).filter(
    (g) => g.habits.length > 0,
  )
}

export const toStepInputs = (steps: HabitStep[]): StepInput[] => steps.map((s) => ({ title: s.title, minutes: s.minutes }))

export { daysBetween }
