import { describe, expect, it } from 'vitest'
import {
  chipEstimate, clockLabel, doneSummary, finishedAtLabel, formatFocus, formatMinutes, groupByQuadrant, groupDone,
  nextAfterRemoval, quadrantLabel, sameEdit, sinceFor, startOfWeek, toEdit,
} from './logic'
import type { TaskRow } from './types'

const at = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
const row = (id: string, over: Partial<TaskRow> = {}): TaskRow => ({
  id, title: id, notes: '', status: 'next', projectId: null, projectTitle: null, dueDate: null, estimateMin: null,
  quadrant: 'unsorted', completedAt: null, createdAt: 1, subtaskTotal: 0, subtaskDone: 0, focusedMs: 0, sessions: 0, ...over,
})

describe('durations', () => {
  it('formatMinutes', () => {
    expect(formatMinutes(25)).toBe('25 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(90)).toBe('1 h 30 min')
  })
  it('formatFocus', () => {
    expect(formatFocus(1_500_000)).toBe('25m')
    expect(formatFocus(4_200_000)).toBe('1h 10m')
    expect(formatFocus(3_900_000)).toBe('1h 5m')
    expect(formatFocus(3_600_000)).toBe('1h 0m')
    expect(formatFocus(59_000)).toBe('0m')
    expect(formatFocus(0)).toBe('0m')
  })
  it('chipEstimate', () => {
    expect(chipEstimate(null)).toBe('')
    expect(chipEstimate(25)).toBe('25m')
    expect(chipEstimate(90)).toBe('1h 30m')
  })
})

describe('local dates', () => {
  const sunday = at(2026, 12, 6, 15, 0)
  it('week starts on Monday', () => {
    expect(startOfWeek(sunday)).toBe(at(2026, 11, 30))
    expect(startOfWeek(at(2026, 12, 7, 9))).toBe(at(2026, 12, 7))
    expect(startOfWeek(at(2026, 12, 9, 9))).toBe(at(2026, 12, 7))
  })
  it('sinceFor', () => {
    expect(sinceFor('today', sunday)).toBe(at(2026, 12, 6))
    expect(sinceFor('week', sunday)).toBe(at(2026, 11, 30))
    expect(sinceFor('month', sunday)).toBe(at(2026, 12, 1))
    expect(sinceFor('all', sunday)).toBeUndefined()
  })
  it('labels', () => {
    expect(clockLabel(at(2026, 12, 6, 9, 5))).toBe('09:05')
    expect(finishedAtLabel(at(2026, 12, 6, 14, 30))).toBe('6 Dec, 14:30')
  })
})

describe('groupDone', () => {
  const now = at(2026, 12, 9, 12, 0) // Wednesday
  const done = (id: string, t: number, focusedMs = 0) => row(id, { status: 'done', completedAt: t, focusedMs })
  it('groups by local day, skips empty groups, keeps order', () => {
    const rows = [
      done('a', at(2026, 12, 9, 10), 1_500_000),
      done('b', at(2026, 12, 9, 8), 600_000),
      done('c', at(2026, 12, 8, 18), 3_000_000),
      done('d', at(2026, 12, 7, 9)),
      done('e', at(2026, 12, 2, 9)),
      done('f', at(2026, 11, 20, 9)),
    ]
    const g = groupDone(rows, now)
    expect(g.map((x) => [x.key, x.rows.map((r) => r.id), x.focusedMs])).toEqual([
      ['today', ['a', 'b'], 2_100_000],
      ['yesterday', ['c'], 3_000_000],
      ['week', ['d'], 0],
      ['month', ['e'], 0],
      ['earlier', ['f'], 0],
    ])
    expect(g[2].label).toBe('This week')
  })
  it('ignores rows without a completion time', () => {
    expect(groupDone([row('x')], now)).toEqual([])
  })
  it('midnight belongs to the new day', () => {
    expect(groupDone([done('a', at(2026, 12, 9, 0, 0))], now)[0].key).toBe('today')
    expect(groupDone([done('a', at(2026, 12, 8, 23, 59))], now)[0].key).toBe('yesterday')
  })
  it('summary counts only today', () => {
    const rows = [done('a', at(2026, 12, 9, 10), 4_200_000), done('b', at(2026, 12, 8, 10), 600_000)]
    expect(doneSummary(rows, now)).toBe('1 finished today · 1h 10m focused')
    expect(doneSummary([], now)).toBe('0 finished today · 0m focused')
  })
})

describe('matrix and edits', () => {
  it('groups by quadrant', () => {
    const g = groupByQuadrant([row('a', { quadrant: 'do_first' }), row('b'), row('c', { quadrant: 'do_first' })])
    expect(g.do_first.map((r) => r.id)).toEqual(['a', 'c'])
    expect(g.unsorted.map((r) => r.id)).toEqual(['b'])
    expect(g.let_go).toEqual([])
  })
  it('labels', () => {
    expect(quadrantLabel('let_go')).toBe('Let go')
    expect(quadrantLabel('unsorted')).toBe('Unsorted')
  })
  it('toEdit and sameEdit', () => {
    const t = row('a', { title: 'T', notes: 'N', projectId: 'p', dueDate: '2026-12-24', estimateMin: 25 })
    const e = toEdit(t)
    expect(e).toEqual({ title: 'T', notes: 'N', projectId: 'p', dueDate: '2026-12-24', estimateMin: 25 })
    expect(sameEdit(e, { ...e })).toBe(true)
    expect(sameEdit(e, { ...e, estimateMin: 30 })).toBe(false)
  })
  it('nextAfterRemoval', () => {
    const r = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(nextAfterRemoval(r, 'a')).toBe('b')
    expect(nextAfterRemoval(r, 'c')).toBe('b')
    expect(nextAfterRemoval([{ id: 'a' }], 'a')).toBeNull()
    expect(nextAfterRemoval(r, 'zz')).toBe('a')
  })
})