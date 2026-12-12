import type { LoaderFunctionArgs } from 'react-router'
import { weekDays } from '@/core/habits/logic'
import { todayIso } from '@/core/waiting/logic'
import { habitsRepository as repo } from '@/platform/habitsRepository'

/** /habits/:habitId. An unknown or missing id selects the first habit. */
export async function habitsLoader({ params }: LoaderFunctionArgs) {
  const today = todayIso(Date.now())
  const habits = await repo.list()
  const selectedId = habits.find((h) => h.id === params.habitId)?.id ?? habits[0]?.id ?? null
  return { habits, today, week: weekDays(today), selectedId }
}