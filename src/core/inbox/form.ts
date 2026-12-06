import { isValidDueDate, validateClarify, type ClarifyField } from './logic'
import type { ClarifyInput, ClarifyOutcome } from './types'

export interface ClarifyForm {
  actionText: string
  isProject: boolean
  important: boolean
  urgent: boolean
  projectId: string // '' = no project
  estimate: string
  due: string
  waitingFor: string
}

export const initialForm = (title: string): ClarifyForm => ({
  actionText: title,
  isProject: false,
  important: false,
  urgent: false,
  projectId: '',
  estimate: '',
  due: '',
  waitingFor: '',
})

type Parsed<T> = { ok: true; value: T | undefined } | { ok: false }

/** "25", "25 min", "2h", "1h30", "1.5h" -> minutes. Empty -> undefined. */
export function parseEstimate(input: string): Parsed<number> {
  const s = input.trim().toLowerCase()
  if (!s) return { ok: true, value: undefined }
  let m: RegExpExecArray | null
  let minutes: number
  if ((m = /^(\d+)\s*(?:m|min|mins|minutes?)?$/.exec(s))) minutes = Number(m[1])
  else if ((m = /^(\d+)\s*h(?:rs?|ours?)?\s*(\d+)\s*(?:m|min|mins|minutes?)?$/.exec(s))) minutes = Number(m[1]) * 60 + Number(m[2])
  else if ((m = /^(\d+(?:[.,]\d+)?)\s*h(?:rs?|ours?)?$/.exec(s))) minutes = Math.round(parseFloat(m[1].replace(',', '.')) * 60)
  else return { ok: false }
  return minutes >= 1 && minutes <= 1440 ? { ok: true, value: minutes } : { ok: false }
}

const pad = (n: number) => String(n).padStart(2, '0')
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** "today", "tomorrow", "+3d", "mon"/"monday" (next one), or "YYYY-MM-DD". Empty -> undefined. */
export function parseDue(input: string, today: Date): Parsed<string> {
  const s = input.trim().toLowerCase()
  if (!s) return { ok: true, value: undefined }
  if (s === 'today') return { ok: true, value: toIsoDate(today) }
  if (s === 'tomorrow') return { ok: true, value: toIsoDate(addDays(today, 1)) }
  let m = /^\+(\d{1,4})d$/.exec(s)
  if (m) return Number(m[1]) <= 3650 ? { ok: true, value: toIsoDate(addDays(today, Number(m[1]))) } : { ok: false }
  m = /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*$/.exec(s)
  if (m) {
    const diff = ((WEEKDAYS.indexOf(m[1]) - today.getDay() + 7) % 7) || 7
    return { ok: true, value: toIsoDate(addDays(today, diff)) }
  }
  return isValidDueDate(s) ? { ok: true, value: s } : { ok: false }
}

export function outcomeOf(form: Pick<ClarifyForm, 'isProject' | 'waitingFor'>): Extract<ClarifyOutcome, 'project' | 'waiting_for' | 'next_action'> {
  if (form.isProject) return 'project'
  return form.waitingFor.trim() ? 'waiting_for' : 'next_action'
}

export function primaryLabel(form: Pick<ClarifyForm, 'isProject' | 'waitingFor'>): string {
  return { project: 'Create project', waiting_for: 'Add to Waiting for', next_action: 'Add to Next actions' }[outcomeOf(form)]
}

export type BuildResult =
  | { ok: true; input: ClarifyInput }
  | { ok: false; field: ClarifyField; message: string }

/** Turns the clarify form into the command input, or says which field is wrong. */
export function buildClarifyInput(id: string, form: ClarifyForm, today: Date): BuildResult {
  const outcome = outcomeOf(form)
  const actionText = form.actionText.trim()

  if (outcome === 'project') {
    const err = validateClarify({ outcome, actionText })
    return err ? { ok: false, ...err } : { ok: true, input: { id, outcome, actionText } }
  }

  const est = parseEstimate(form.estimate)
  if (!est.ok) return { ok: false, field: 'estimateMin', message: 'Use minutes or hours, like 25 min or 1h30' }
  const due = parseDue(form.due, today)
  if (!due.ok) return { ok: false, field: 'dueDate', message: 'Use today, tomorrow, a weekday or YYYY-MM-DD' }

  const input: ClarifyInput = {
    id,
    outcome,
    actionText,
    estimateMin: est.value,
    dueDate: due.value,
    waitingFor: outcome === 'waiting_for' ? form.waitingFor.trim() : undefined,
    projectId: form.projectId || undefined,
    important: form.important,
    urgent: form.urgent,
  }
  const err = validateClarify(input)
  return err ? { ok: false, ...err } : { ok: true, input }
}

/** Outcomes that need no form: Do it now, Maybe one day, Reference. */
export const quickInput = (id: string, outcome: Extract<ClarifyOutcome, 'done' | 'maybe_one_day' | 'reference'>): ClarifyInput => ({ id, outcome })