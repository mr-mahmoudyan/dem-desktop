export type Routine = 'morning' | 'noon' | 'evening' | 'night' | 'anytime'

export interface HabitStep {
  id: string
  title: string
  minutes: number | null
}

export interface StepInput {
  title: string
  minutes: number | null
}

export interface Habit {
  id: string
  title: string
  routine: Routine
  days: number[] // weekdays it repeats on, Monday = 0 ... Sunday = 6
  reminder: boolean // stored only: nothing fires yet
  createdAt: number
  steps: HabitStep[]
  checks: string[] // every day done, "YYYY-MM-DD" local dates
}

export interface NewHabit {
  title: string
  routine: Routine
  days: number[]
  reminder: boolean
  steps: StepInput[]
}

export interface HabitEdit {
  title: string
  routine: Routine
  days: number[]
  reminder: boolean
}
