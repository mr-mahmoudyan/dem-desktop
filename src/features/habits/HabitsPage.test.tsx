// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Habit, NewHabit, StepInput } from '@/core/habits/types'

const TODAY = '2026-12-10' // Thursday; the week is Mon 7 to Sun 13 Dec
const CREATED = new Date(2026, 11, 1, 12).getTime()
const WEEKDAYS = [0, 1, 2, 3, 4]
const EVERY = [0, 1, 2, 3, 4, 5, 6]

let habits: Habit[] = []

const repo = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), setSteps: vi.fn(), check: vi.fn(), trash: vi.fn() }))
const trashRepo = vi.hoisted(() => ({ restore: vi.fn() }))
vi.mock('@/platform/habitsRepository', () => ({ habitsRepository: repo }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: trashRepo }))

import { HabitsPage } from './HabitsPage'
import { habitsLoader } from './habitsRoute'

const asSteps = (id: string, steps: StepInput[]) => steps.map((s, i) => ({ id: `${id}-${i}`, ...s }))

async function mount(url = '/habits') {
  const router = createMemoryRouter([{ path: '/habits/:habitId?', loader: habitsLoader, Component: HabitsPage }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { name: 'Habits' }) // the loader has finished
  return router
}

const row = (title: string) => within(screen.getByText(title, { selector: 'span' }).closest('li') as HTMLElement)
const aside = () => within(screen.getByRole('complementary', { name: 'Habit details' }))
async function chooseOption(user: UserEvent, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 9, 30))
  habits = [
    {
      id: 'h1', title: 'Morning', routine: 'morning', frequency: 'weekly', days: WEEKDAYS, monthDay: null, reminder: false, createdAt: CREATED,
      steps: asSteps('h1', [{ title: 'Meditation', minutes: 10 }, { title: 'Exercise', minutes: 20 }]),
      checks: ['2026-12-07', '2026-12-08', '2026-12-09'],
    },
    { id: 'h2', title: 'Read', routine: 'anytime', frequency: 'weekly', days: EVERY, monthDay: null, reminder: false, createdAt: CREATED, steps: [], checks: [] },
  ]
  repo.list.mockImplementation(async () => habits)
  repo.create.mockImplementation(async (input: NewHabit) => {
    const h: Habit = { id: 'new', ...input, createdAt: CREATED, steps: asSteps('new', input.steps), checks: [] }
    habits = [...habits, h]
    return h
  })
  repo.update.mockImplementation(async (id: string, e: Partial<Habit>) => {
    habits = habits.map((h) => (h.id === id ? { ...h, ...e } : h))
  })
  repo.setSteps.mockImplementation(async (id: string, steps: StepInput[]) => {
    habits = habits.map((h) => (h.id === id ? { ...h, steps: asSteps(id, steps) } : h))
    return asSteps(id, steps)
  })
  repo.check.mockImplementation(async (id: string, day: string, done: boolean) => {
    habits = habits.map((h) => (h.id === id ? { ...h, checks: done ? [...h.checks, day].sort() : h.checks.filter((d) => d !== day) } : h))
  })
  repo.trash.mockImplementation(async (id: string) => { habits = habits.filter((h) => h.id !== id) })
  trashRepo.restore.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('week view', () => {
  it('shows the week, groups by routine and gives each habit its steps and streak', async () => {
    await mount()
    expect(screen.getByText('7–13 Dec 2026')).toBeTruthy()
    const groups = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(groups.slice(0, 2)).toEqual(['Morning routine', 'Anytime'])
    expect(screen.getByText('2 steps · 3 day streak')).toBeTruthy() // Thursday is still open, so the streak holds
    expect(screen.getByText('No steps · No streak yet')).toBeTruthy()
  })

  it('shows what is done, and blocks days that are not scheduled or not here yet', async () => {
    await mount()
    const morning = row('Morning')
    expect(morning.getByRole('button', { name: 'Mon, done' }).getAttribute('aria-pressed')).toBe('true')
    expect(morning.getByRole('button', { name: 'Thu, not done' }).hasAttribute('disabled')).toBe(false)
    expect(morning.getByRole('button', { name: 'Sat, not scheduled' }).hasAttribute('disabled')).toBe(true)
    expect(row('Read').getByRole('button', { name: 'Fri, not done' }).hasAttribute('disabled')).toBe(true) // tomorrow
  })

  it('marks a day done and takes the mark back, sending the local date of today', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(row('Read').getByRole('button', { name: 'Wed, not done' }))
    expect(repo.check).toHaveBeenCalledWith('h2', '2026-12-09', true, TODAY)
    await user.click(row('Morning').getByRole('button', { name: 'Mon, done' }))
    expect(repo.check).toHaveBeenCalledWith('h1', '2026-12-07', false, TODAY)
    await waitFor(() => expect(row('Read').getByRole('button', { name: 'Wed, done' })).toBeTruthy())
  })

  it('selects a habit and shows its details', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    expect((aside().getByLabelText('Habit name') as HTMLInputElement).value).toBe('Morning')
    await user.click(screen.getByRole('button', { name: /Read/ }))
    await waitFor(() => expect((aside().getByLabelText('Habit name') as HTMLInputElement).value).toBe('Read'))
  })

  it('shows an empty state and still lets you create the first habit', async () => {
    habits = []
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    expect(screen.getByText('No habits yet. Create one to start a routine.')).toBeTruthy()
    expect(screen.queryByRole('complementary')).toBeNull()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    expect(screen.getByRole('dialog', { name: 'New habit' })).toBeTruthy()
  })
})

describe('details', () => {
  it('shows the stats and the month', async () => {
    await mount()
    const a = aside()
    expect(a.getByText('Longest streak').nextElementSibling?.textContent).toBe('3 days')
    expect(a.getByText('Completion').nextElementSibling?.textContent).toBe('43%') // 3 of 7 weekdays so far
    const grid = a.getByRole('img', { name: 'This month, one square per day' })
    expect(grid.querySelectorAll('[data-state="done"]').length).toBe(3)
  })

  it('renames on blur and keeps the other fields', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    const name = aside().getByLabelText('Habit name')
    await user.clear(name)
    await user.type(name, 'Morning ritual')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('h1', { title: 'Morning ritual', routine: 'morning', frequency: 'weekly', days: WEEKDAYS, monthDay: null, reminder: false }))
  })

  it('puts the old name back when it is emptied', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    const name = aside().getByLabelText('Habit name') as HTMLInputElement
    await user.clear(name)
    await user.tab()
    expect(repo.update).not.toHaveBeenCalled()
    expect(name.value).toBe('Morning')
  })

  it('changes routine, repeat and reminder', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await chooseOption(user, aside().getByLabelText('Routine'), 'Evening routine')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('h1', { title: 'Morning', routine: 'evening', frequency: 'weekly', days: WEEKDAYS, monthDay: null, reminder: false }))
    await chooseOption(user, aside().getByLabelText('Repeat'), 'Every day')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('h1', { title: 'Morning', routine: 'evening', frequency: 'weekly', days: EVERY, monthDay: null, reminder: false }))
    await user.click(aside().getByRole('switch', { name: 'Reminder' }))
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('h1', { title: 'Morning', routine: 'evening', frequency: 'weekly', days: EVERY, monthDay: null, reminder: true }))
  })

  it('switches to monthly and edits the scheduled day', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await chooseOption(user, aside().getByLabelText('Repeat'), 'Monthly')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('h1', {
      title: 'Morning', routine: 'morning', frequency: 'monthly', days: WEEKDAYS, monthDay: 10, reminder: false,
    }))
    await chooseOption(user, aside().getByLabelText('Day of month'), '31')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('h1', {
      title: 'Morning', routine: 'morning', frequency: 'monthly', days: WEEKDAYS, monthDay: 31, reminder: false,
    }))
  })

  it('opens the day picker for a custom repeat and keeps at least one day', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    expect(aside().queryByRole('group', { name: 'Days' })).toBeNull()
    await chooseOption(user, aside().getByLabelText('Repeat'), 'Custom')
    await user.click(within(aside().getByRole('group', { name: 'Days' })).getByRole('button', { name: 'Sat' }))
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('h1', { title: 'Morning', routine: 'morning', frequency: 'weekly', days: [0, 1, 2, 3, 4, 5], monthDay: null, reminder: false }))
  })

  it('adds a step with its time, after the existing ones', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(aside().getByRole('button', { name: '+ Add step' }))
    await user.type(aside().getByLabelText('New step name'), 'Stretch')
    await user.type(aside().getByLabelText('New step time'), '5 min{Enter}')
    await waitFor(() =>
      expect(repo.setSteps).toHaveBeenCalledWith('h1', [
        { title: 'Meditation', minutes: 10 }, { title: 'Exercise', minutes: 20 }, { title: 'Stretch', minutes: 5 },
      ]),
    )
    expect(await aside().findByText('Stretch')).toBeTruthy()
  })

  it('does not add a step when the time is not minutes', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(aside().getByRole('button', { name: '+ Add step' }))
    await user.type(aside().getByLabelText('New step name'), 'Stretch')
    await user.type(aside().getByLabelText('New step time'), 'soon{Enter}')
    expect((await aside().findByRole('alert')).textContent).toBe('Write the time in minutes, for example 10')
    expect(repo.setSteps).not.toHaveBeenCalled()
  })

  it('removes a step', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(aside().getByRole('button', { name: 'Remove step Meditation' }))
    await waitFor(() => expect(repo.setSteps).toHaveBeenCalledWith('h1', [{ title: 'Exercise', minutes: 20 }]))
  })

  it('moves a habit to Trash and Undo brings it back', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(aside().getByRole('button', { name: 'Move to Trash' }))
    await waitFor(() => expect(repo.trash).toHaveBeenCalledWith('h1'))
    expect(await screen.findByText('Moved “Morning” to Trash')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(trashRepo.restore).toHaveBeenCalledWith('habit', 'h1'))
  })
})

describe('new habit', () => {
  it('creates a habit with steps and opens it', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    const d = within(screen.getByRole('dialog', { name: 'New habit' }))
    await user.type(d.getByLabelText('Habit name'), '  Evening wind-down ')
    await chooseOption(user, d.getByLabelText('Routine'), 'Evening routine')
    await chooseOption(user, d.getByLabelText('Repeat'), 'Weekdays')
    await user.type(d.getByLabelText('Step 1 name'), 'Journal')
    await user.type(d.getByLabelText('Step 1 time'), '10')
    await user.click(d.getByRole('button', { name: '+ Add step' }))
    await user.type(d.getByLabelText('Step 2 name'), 'Read')
    await user.type(d.getByLabelText('Step 2 time'), '20 min')
    expect(d.getByText('2 steps · about 30 min')).toBeTruthy()
    await user.click(d.getByRole('switch', { name: 'Reminder' }))
    await user.click(d.getByRole('button', { name: 'Create habit' }))

    await waitFor(() =>
      expect(repo.create).toHaveBeenCalledWith({
        title: 'Evening wind-down', routine: 'evening', frequency: 'weekly', days: WEEKDAYS, monthDay: null, reminder: true,
        steps: [{ title: 'Journal', minutes: 10 }, { title: 'Read', minutes: 20 }],
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect((aside().getByLabelText('Habit name') as HTMLInputElement).value).toBe('Evening wind-down'))
  })

  it('needs a name, and a time that is minutes', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    const d = within(screen.getByRole('dialog', { name: 'New habit' }))
    await user.click(d.getByRole('button', { name: 'Create habit' }))
    expect((await d.findByRole('alert')).textContent).toBe('Write a name first')

    await user.type(d.getByLabelText('Habit name'), 'Run')
    await user.type(d.getByLabelText('Step 1 name'), 'Jog')
    await user.type(d.getByLabelText('Step 1 time'), 'ten')
    await user.click(d.getByRole('button', { name: 'Create habit' }))
    expect((await d.findByRole('alert')).textContent).toBe('Step 1: write the time in minutes, for example 10')
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('creates a habit without steps and ignores empty step rows', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    const d = within(screen.getByRole('dialog', { name: 'New habit' }))
    await user.type(d.getByLabelText('Habit name'), 'Drink water')
    expect(d.getByText('No steps')).toBeTruthy()
    await user.click(d.getByRole('button', { name: 'Create habit' }))
    await waitFor(() => expect(repo.create).toHaveBeenCalledWith({ title: 'Drink water', routine: 'anytime', frequency: 'weekly', days: EVERY, monthDay: null, reminder: false, steps: [] }))
  })

  it('creates a monthly habit for a selected day', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    const d = within(screen.getByRole('dialog', { name: 'New habit' }))
    await user.type(d.getByLabelText('Habit name'), 'Monthly review')
    await chooseOption(user, d.getByLabelText('Repeat'), 'Monthly')
    await chooseOption(user, d.getByLabelText('Day of month'), '31')
    await user.click(d.getByRole('button', { name: 'Create habit' }))
    await waitFor(() => expect(repo.create).toHaveBeenCalledWith({
      title: 'Monthly review', routine: 'anytime', frequency: 'monthly', days: EVERY, monthDay: 31, reminder: false, steps: [],
    }))
  })

  it('closes with Escape or Cancel and creates nothing', async () => {
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    await user.type(screen.getByLabelText('Habit name', { selector: '#habit-name' }), 'Run{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('shows the error from the backend inside the dialog and keeps it open', async () => {
    repo.create.mockRejectedValueOnce('Pick at least one day')
    const user = userEvent.setup({ advanceTimers: () => {} })
    await mount()
    await user.click(screen.getByRole('button', { name: '+ New habit' }))
    const d = within(screen.getByRole('dialog', { name: 'New habit' }))
    await user.type(d.getByLabelText('Habit name'), 'Run')
    await user.click(d.getByRole('button', { name: 'Create habit' }))
    expect((await d.findByRole('alert')).textContent).toBe('Pick at least one day')
  })
})

describe('the week follows the local date', () => {
  it('on a Sunday it shows the week that ends today, and all of it can be marked', async () => {
    vi.setSystemTime(new Date(2026, 11, 13, 23, 50)) // Sun 13 Dec, late evening
    await mount()
    expect(screen.getByText('7–13 Dec 2026')).toBeTruthy()
    expect(row('Read').getByRole('button', { name: 'Sun, not done' }).hasAttribute('disabled')).toBe(false)
  })

  it('on a Monday it starts a new week where only Monday can be marked', async () => {
    vi.setSystemTime(new Date(2026, 11, 14, 0, 5)) // Mon 14 Dec, just after midnight
    await mount()
    expect(screen.getByText('14–20 Dec 2026')).toBeTruthy()
    expect(row('Read').getByRole('button', { name: 'Mon, not done' }).hasAttribute('disabled')).toBe(false)
    expect(row('Read').getByRole('button', { name: 'Tue, not done' }).hasAttribute('disabled')).toBe(true)
  })
})