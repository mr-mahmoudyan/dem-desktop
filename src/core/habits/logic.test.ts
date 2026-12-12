import { describe, expect, it } from 'vitest'
import type { Habit } from './types'
import { completion, currentStreak, isScheduled, monthGrid } from './logic'

const monthlyHabit = (monthDay: number, checks: string[] = []): Habit => ({
  id: 'monthly',
  title: 'Monthly habit',
  routine: 'anytime',
  frequency: 'monthly',
  days: [0, 1, 2, 3, 4, 5, 6],
  monthDay,
  reminder: false,
  createdAt: new Date(2026, 9, 1, 12).getTime(),
  steps: [],
  checks,
})

describe('monthly schedules', () => {
  it('uses the last day of shorter months when the selected day does not exist', () => {
    const habit = monthlyHabit(31)
    expect(isScheduled(habit, '2026-02-27')).toBe(false)
    expect(isScheduled(habit, '2026-02-28')).toBe(true)
    expect(isScheduled(habit, '2026-03-31')).toBe(true)
  })

  it('uses monthly dates consistently for calendar status, completion, and streaks', () => {
    const habit = monthlyHabit(31, ['2026-10-31', '2026-11-30', '2026-12-31'])
    expect(monthGrid(habit, '2026-12-31').find((cell) => cell.iso === '2026-12-30')?.state).toBe('off')
    expect(monthGrid(habit, '2026-12-31').find((cell) => cell.iso === '2026-12-31')?.state).toBe('done')
    expect(completion(habit, '2026-12-31')).toBe(100)
    expect(currentStreak(habit, '2026-12-31')).toBe(3)
  })
})
