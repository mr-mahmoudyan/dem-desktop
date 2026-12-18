import { describe, expect, it } from 'vitest'
import { daysLeft, groupTrash } from './logic'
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
  it('groups by days left', () => {
    const g = groupTrash([row('a', now + DAY), row('b', now + 3 * DAY), row('c', now + 3 * DAY + 1000), row('d', now + 12 * DAY)], now)
    expect([g.soon.map((r) => r.id), g.earlier.map((r) => r.id)]).toEqual([['a', 'b'], ['c', 'd']])
  })
})