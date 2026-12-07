import { describe, expect, it } from 'vitest'
import { countLabel, daysLeft, daysLeftLabel, detailSubtitle, fullDate, groupTrash, rowSubtitle, shortDate } from './logic'
import type { TrashRow } from './types'

const DAY = 86_400_000
const row = (id: string, expiresAt: number, over: Partial<TrashRow> = {}): TrashRow => ({
  kind: 'task', id, title: id, fromProject: null, deletedAt: expiresAt - 14 * DAY, expiresAt, restoresTo: 'Next actions', notes: '', ...over,
})

describe('trash logic', () => {
  const now = new Date(2026, 11, 6, 12, 0).getTime()
  it('daysLeft rounds up and never goes negative', () => {
    expect(daysLeft(now + 2 * DAY, now)).toBe(2)
    expect(daysLeft(now + 2 * DAY - 1000, now)).toBe(2)
    expect(daysLeft(now + 1000, now)).toBe(1)
    expect(daysLeft(now - 5, now)).toBe(0)
  })
  it('labels', () => {
    expect(daysLeftLabel(2)).toBe('2 days left')
    expect(daysLeftLabel(1)).toBe('1 day left')
    expect(daysLeftLabel(0)).toBe('Less than a day left')
    expect(countLabel(1)).toBe('1 item')
    expect(countLabel(4)).toBe('4 items')
    expect(shortDate(new Date(2026, 11, 6).getTime())).toBe('6 Dec')
    expect(fullDate(new Date(2026, 11, 6, 9, 5).getTime())).toBe('6 Dec 2026, 09:05')
  })
  it('subtitles', () => {
    const r = row('a', now + DAY, { kind: 'note', fromProject: 'Website', deletedAt: new Date(2026, 10, 30).getTime() })
    expect(rowSubtitle(r)).toBe('Note · deleted 30 Nov')
    expect(detailSubtitle(r)).toBe('Note · from Website')
    expect(detailSubtitle(row('b', now))).toBe('Task')
  })
  it('groups by days left', () => {
    const g = groupTrash([row('a', now + DAY), row('b', now + 3 * DAY), row('c', now + 3 * DAY + 1000), row('d', now + 12 * DAY)], now)
    expect([g.soon.map((r) => r.id), g.earlier.map((r) => r.id)]).toEqual([['a', 'b'], ['c', 'd']])
  })
})