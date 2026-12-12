import { invoke } from '@tauri-apps/api/core'
import type { HabitsRepository } from '@/core/habits/repository'
import type { Habit, HabitStep } from '@/core/habits/types'

export const habitsRepository: HabitsRepository = {
  list: () => invoke<Habit[]>('habit_list'),
  create: (input) => invoke<Habit>('habit_add', { input }),
  update: (id, edit) => invoke<void>('habit_update', { id, edit }),
  setSteps: (id, steps) => invoke<HabitStep[]>('habit_set_steps', { id, steps }),
  check: (id, day, done, today) => invoke<void>('habit_check', { id, day, done, today }),
  trash: (id) => invoke<void>('habit_trash', { id }),
}