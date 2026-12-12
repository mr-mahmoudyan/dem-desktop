import type { Habit, HabitEdit, HabitStep, NewHabit, StepInput } from './types'

export interface HabitsRepository {
  list(): Promise<Habit[]>
  create(input: NewHabit): Promise<Habit>
  update(id: string, edit: HabitEdit): Promise<void>
  setSteps(id: string, steps: StepInput[]): Promise<HabitStep[]>
  /** `today` is the local date. The backend refuses days after it. */
  check(id: string, day: string, done: boolean, today: string): Promise<void>
  trash(id: string): Promise<void>
}