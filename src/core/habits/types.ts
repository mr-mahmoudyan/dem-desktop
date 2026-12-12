export type Routine = 'morning' | 'noon' | 'evening' | 'night' | 'anytime'
export type Frequency = 'weekly' | 'monthly'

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
  frequency: Frequency
  days: number[] // weekdays it repeats on, Monday = 0 ... Sunday = 6
  monthDay: number | null
  reminder: boolean // stored only: nothing fires yet
  createdAt: number
  steps: HabitStep[]
  checks: string[] // every day done, "YYYY-MM-DD" local dates
}

export interface NewHabit {
  title: string
  routine: Routine
  frequency: Frequency
  days: number[]
  monthDay: number | null
  reminder: boolean
  steps: StepInput[]
}

export interface HabitEdit {
  title: string
  routine: Routine
  frequency: Frequency
  days: number[]
  monthDay: number | null
  reminder: boolean
}
