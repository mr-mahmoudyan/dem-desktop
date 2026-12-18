import { describe, expect, it } from 'vitest'
import { daysBetween, followUpLabel, groupWaiting, initials, todayIso, waitingFor } from './logic'
import type { WaitingRow } from './types'

const row = (over: Partial<WaitingRow> = {}): WaitingRow => ({
  taskId: 't', what: 'w', notes: '', person: 'p', channel: null, askedOn: null, followUpOn: null, projectId: null, projectTitle: null,
  blocksTaskId: null, blocksTaskTitle: null, receivedAt: null, followUpCount: 0, followUpNow: false, overdue: false, ...over,
})
const labels: Record<string, string> = {
  'waiting.askedToday': 'asked today',
  'waiting.waitingDays_one': 'waiting {{count}} day',
  'waiting.waitingDays_other': 'waiting {{count}} days',
  'waiting.noFollowUpDate': 'No follow-up date',
  'waiting.overdueDays_one': 'Overdue {{count}} day',
  'waiting.overdueDays_other': 'Overdue {{count}} days',
  'waiting.followUpToday': 'Follow up today',
  'waiting.followUpTomorrow': 'Follow up tomorrow',
  'waiting.followUpWeekday': 'Follow up {{weekday}}',
  'waiting.followUpDate': 'Follow up {{date}}',
  'waiting.receivedOn': 'Received {{date}}',
}
const t = ((key: string, options?: Record<string, unknown>) => {
  const count = typeof options?.count === 'number' ? options.count : null
  const lookup = count !== null && (key === 'waiting.waitingDays' || key === 'waiting.overdueDays')
    ? `${key}_${count === 1 ? 'one' : 'other'}`
    : key
  let value = labels[lookup] ?? key
  for (const [name, replacement] of Object.entries(options ?? {})) {
    value = value.replace(`{{${name}}}`, String(replacement))
  }
  return value
}) as never

describe('dates', () => {
  it('todayIso uses local time', () => {
    expect(todayIso(new Date(2026, 11, 6, 23, 59).getTime())).toBe('2026-12-06')
    expect(todayIso(new Date(2026, 0, 1, 0, 0).getTime())).toBe('2026-01-01')
  })
  it('daysBetween across month, year and leap day', () => {
    expect(daysBetween('2026-11-24', '2026-12-06')).toBe(12)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetween('2026-12-06', '2026-12-01')).toBe(-5)
  })
})

describe('labels', () => {
  it('initials', () => {
    expect(initials('Lena Fischer')).toBe('LF')
    expect(initials('lena')).toBe('LE')
    expect(initials('  Omar  al  Rashid ')).toBe('OA')
    expect(initials('')).toBe('?')
  })
  it('waitingFor', () => {
    expect(waitingFor('2026-11-24', '2026-12-06', t)).toBe('waiting 12 days')
    expect(waitingFor('2026-12-05', '2026-12-06', t)).toBe('waiting 1 day')
    expect(waitingFor('2026-12-06', '2026-12-06', t)).toBe('asked today')
    expect(waitingFor('2026-12-10', '2026-12-06', t)).toBeNull()
    expect(waitingFor(null, '2026-12-06', t)).toBeNull()
  })
  it('followUpLabel', () => {
    const today = '2026-12-06' // Sunday
    const l = (followUpOn: string | null) => followUpLabel(row({ followUpOn }), today, 'en', t)
    expect(l(null)).toBe('No follow-up date')
    expect(l('2026-12-06')).toBe('Follow up today')
    expect(l('2026-12-07')).toBe('Follow up tomorrow')
    expect(l('2026-12-11')).toBe('Follow up Fri')
    expect(l('2026-12-13')).toBe('Follow up Dec 13')
    expect(l('2026-12-03')).toBe('Overdue 3 days')
    expect(l('2026-12-05')).toBe('Overdue 1 day')
    expect(followUpLabel(row({ receivedAt: new Date(2026, 11, 2, 10).getTime() }), today, 'en', t)).toBe('Received Dec 2')
  })
  it('groupWaiting', () => {
    const g = groupWaiting([row({ taskId: 'a', followUpNow: true }), row({ taskId: 'b' })])
    expect([g.now.map((r) => r.taskId), g.later.map((r) => r.taskId)]).toEqual([['a'], ['b']])
  })
})