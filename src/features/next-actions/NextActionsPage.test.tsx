// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Quadrant, Subtask, TaskRow } from '@/core/next-actions/types'

const task = (id: string, title: string, over: Partial<TaskRow> = {}): TaskRow => ({
  id, title, notes: '', status: 'next', projectId: null, projectTitle: null, dueDate: null, estimateMin: null,
  quadrant: 'unsorted', completedAt: null, createdAt: 1, subtaskTotal: 0, subtaskDone: 0, focusedMs: 0, sessions: 0, ...over,
})

let rows: TaskRow[] = []
let subs: Subtask[] = []
const repo = vi.hoisted(() => ({
  list: vi.fn(), listDone: vi.fn(), count: vi.fn(), finish: vi.fn(), reopen: vi.fn(), setQuadrant: vi.fn(), update: vi.fn(),
  backToInbox: vi.fn(), subtasks: vi.fn(), addSubtask: vi.fn(), setSubtaskDone: vi.fn(), renameSubtask: vi.fn(), deleteSubtask: vi.fn(),
}))
const focus = vi.hoisted(() => ({ setFocusTarget: vi.fn() }))
vi.mock('@/platform/nextActionsRepository', () => ({ nextActionsRepository: repo }))
vi.mock('@/platform/tauri/projects', () => ({ projectRepository: { list: async () => [{ id: 'p1', title: 'Website' }, { id: 'p2', title: 'Home' }] } }))
vi.mock('./startFocus', () => ({ setFocusTarget: focus.setFocusTarget, POMODORO_PATH: '/pomodoro' }))

import { NextActionsPage } from './NextActionsPage'
import { nextActionsAction, nextActionsLoader } from './nextActionsRoute'

function mount(url = '/next-actions') {
  const router = createMemoryRouter(
    [
      { path: '/next-actions', loader: nextActionsLoader, action: nextActionsAction, Component: NextActionsPage },
      { path: '/pomodoro', Component: () => <h1>Pomodoro page</h1> },
    ],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  return router
}

async function chooseOption(user: UserEvent, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => {
  rows = [
    task('a', 'Write copy', { projectId: 'p1', projectTitle: 'Website', notes: 'first draft', estimateMin: 25 }),
    task('b', 'Fix bug', { quadrant: 'do_first', estimateMin: 90 }),
    task('c', 'Call dentist'),
  ]
  subs = [{ id: 's1', taskId: 'a', title: 'Outline', done: false, position: 1 }]
  repo.list.mockImplementation(async (q: { quadrant?: Quadrant }) => rows.filter((r) => r.status === 'next' && (!q?.quadrant || r.quadrant === q.quadrant)))
  repo.listDone.mockImplementation(async () => rows.filter((r) => r.status === 'done'))
  repo.count.mockImplementation(async () => rows.filter((r) => r.status === 'next').length)
  repo.finish.mockImplementation(async (id: string) => { rows = rows.map((r) => (r.id === id ? { ...r, status: 'done', completedAt: Date.now() } : r)) })
  repo.reopen.mockImplementation(async (id: string) => { rows = rows.map((r) => (r.id === id ? { ...r, status: 'next', completedAt: null } : r)) })
  repo.setQuadrant.mockImplementation(async (id: string, q: Quadrant) => { rows = rows.map((r) => (r.id === id ? { ...r, quadrant: q } : r)) })
  repo.update.mockImplementation(async () => undefined)
  repo.backToInbox.mockImplementation(async (id: string) => { rows = rows.filter((r) => r.id !== id) })
  repo.subtasks.mockImplementation(async (taskId: string) => subs.filter((s) => s.taskId === taskId))
  repo.addSubtask.mockImplementation(async (taskId: string, title: string) => { subs = [...subs, { id: 'n' + subs.length, taskId, title, done: false, position: subs.length + 1 }] })
  repo.setSubtaskDone.mockImplementation(async (id: string, done: boolean) => { subs = subs.map((s) => (s.id === id ? { ...s, done } : s)) })
  repo.deleteSubtask.mockImplementation(async (id: string) => { subs = subs.filter((s) => s.id !== id) })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('List view', () => {
  it('shows rows, the count and the first task in the detail panel', async () => {
    mount()
    expect(await screen.findByText('3 to do')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Next actions' })).getByText('Website', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('first draft', { selector: 'span' })).toBeTruthy()
    const detail = within(screen.getByRole('complementary'))
    expect((detail.getByLabelText('Task') as HTMLInputElement).value).toBe('Write copy')
    expect((detail.getByLabelText('Estimate') as HTMLInputElement).value).toBe('25 min')
    expect(await detail.findByLabelText('Outline')).toBeTruthy() // subtask
  })

  it('filters by quadrant through the URL', async () => {
    const user = userEvent.setup()
    const router = mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: 'Do first' }))
    await waitFor(() => expect(repo.list).toHaveBeenLastCalledWith(expect.objectContaining({ quadrant: 'do_first' })))
    expect(router.state.location.search).toBe('?quadrant=do_first')
    expect(await screen.findByRole('button', { name: 'Fix bug' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Write copy' })).toBeNull()
  })

  it('Finish shows the toast, selects the next task, and Undo reopens', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: 'Finish Write copy' }))
    await waitFor(() => expect(repo.finish).toHaveBeenCalledWith('a'))
    const toast = await screen.findByRole('status')
    expect(toast.textContent).toContain('Finished “Write copy”')
    await waitFor(() => expect((within(screen.getByRole('complementary')).getByLabelText('Task') as HTMLInputElement).value).toBe('Fix bug'))
    await user.click(within(toast).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(repo.reopen).toHaveBeenCalledWith('a'))
    expect(await screen.findByRole('button', { name: 'Finish Write copy' })).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('Dismiss closes the toast without undoing', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: 'Finish Fix bug' }))
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(repo.reopen).not.toHaveBeenCalled()
  })

  it('Start sets the focus target and opens the Pomodoro page', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: 'Start Fix bug' }))
    expect(focus.setFocusTarget).toHaveBeenCalledWith(expect.objectContaining({ id: 'b', title: 'Fix bug' }))
    expect(await screen.findByText('Pomodoro page')).toBeTruthy()
  })

  it('Start shows an error instead of navigating when the focus target cannot be set', async () => {
    const user = userEvent.setup()
    focus.setFocusTarget.mockImplementationOnce(() => { throw new Error('x') })
    mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: 'Start Fix bug' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not start focus/)
    expect(screen.queryByText('Pomodoro page')).toBeNull()
  })

  it('saves edits when a field loses focus, with parsed values', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    const detail = within(screen.getByRole('complementary'))
    const estimate = detail.getByLabelText('Estimate')
    await user.clear(estimate)
    await user.type(estimate, '1h30')
    await user.type(detail.getByLabelText('Due'), '2026-12-24')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalled())
    expect(repo.update.mock.calls[repo.update.mock.calls.length - 1]).toEqual(['a', { title: 'Write copy', notes: 'first draft', projectId: 'p1', dueDate: '2026-12-24', estimateMin: 90 }])
    expect((estimate as HTMLInputElement).value).toBe('1 h 30 min') // normalised
  })

  it('does not save when nothing changed, and shows field errors for bad input', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    const detail = within(screen.getByRole('complementary'))
    await user.click(detail.getByLabelText('Task'))
    await user.tab()
    expect(repo.update).not.toHaveBeenCalled()
    await user.type(detail.getByLabelText('Due'), 'soon')
    await user.tab()
    expect(await detail.findByText(/Use today, tomorrow/)).toBeTruthy()
    expect(repo.update).not.toHaveBeenCalled()
    const title = detail.getByLabelText('Task')
    await user.clear(title)
    await user.tab()
    expect(await detail.findByText(/Use today, tomorrow|Give the task a name/)).toBeTruthy()
  })

  it('changing the project saves immediately', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    await chooseOption(user, within(screen.getByRole('complementary')).getByLabelText('Project'), 'Home')
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('a', expect.objectContaining({ projectId: 'p2' })))
  })

  it('adds, ticks and removes subtasks', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    const detail = within(screen.getByRole('complementary'))
    await user.type(await detail.findByLabelText('Add a subtask'), 'Draft{Enter}')
    await waitFor(() => expect(repo.addSubtask).toHaveBeenCalledWith('a', 'Draft'))
    expect(await detail.findByLabelText('Draft')).toBeTruthy()
    await user.click(detail.getByLabelText('Outline'))
    await waitFor(() => expect(repo.setSubtaskDone).toHaveBeenCalledWith('s1', true))
    await user.click(detail.getByRole('button', { name: 'Remove subtask Outline' }))
    await waitFor(() => expect(repo.deleteSubtask).toHaveBeenCalledWith('s1'))
  })

  it('back to Inbox removes the task from the list', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to do')
    await user.click(screen.getByRole('button', { name: /back to Inbox/ }))
    await waitFor(() => expect(repo.backToInbox).toHaveBeenCalledWith('a'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Finish Write copy' })).toBeNull())
  })

  it('shows the empty state', async () => {
    rows = []
    mount()
    expect(await screen.findByText(/No next actions yet/)).toBeTruthy()
  })
})

describe('Matrix view', () => {
  it('places tasks in their squares and Unsorted', async () => {
    mount('/next-actions?view=matrix')
    expect(await screen.findByText('Sort by importance and urgency.')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Do first' })).getByText('Fix bug')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Unsorted' })).getByText('Write copy')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Do first' })).getByText('1h 30m')).toBeTruthy()
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('moves a task with the select', async () => {
    const user = userEvent.setup()
    mount('/next-actions?view=matrix')
    await screen.findByText('Sort by importance and urgency.')
    await chooseOption(user, screen.getByLabelText('Move Call dentist to'), 'Schedule')
    await waitFor(() => expect(repo.setQuadrant).toHaveBeenCalledWith('c', 'schedule'))
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Schedule' })).getByText('Call dentist')).toBeTruthy())
  })

  it('moves a task by dropping it on a square', async () => {
    mount('/next-actions?view=matrix')
    await screen.findByText('Sort by importance and urgency.')
    const data: Record<string, string> = {}
    const dataTransfer = { setData: (k: string, v: string) => { data[k] = v }, getData: (k: string) => data[k] ?? '', effectAllowed: '', dropEffect: '' }
    const chip = screen.getByText('Fix bug').closest('li')!
    fireEvent.dragStart(chip, { dataTransfer })
    fireEvent.dragOver(screen.getByRole('region', { name: 'Let go' }), { dataTransfer })
    fireEvent.drop(screen.getByRole('region', { name: 'Let go' }), { dataTransfer })
    await waitFor(() => expect(repo.setQuadrant).toHaveBeenCalledWith('b', 'let_go'))
  })
})

describe('Done view', () => {
  const doneRows = () => {
    const now = Date.now()
    return [
      task('x', 'Ship it', { status: 'done', completedAt: now - 60_000, projectId: 'p1', projectTitle: 'Website', focusedMs: 1_500_000, sessions: 1, estimateMin: 25, notes: 'done notes' }),
      task('y', 'Old one', { status: 'done', completedAt: now - 3 * 86_400_000, focusedMs: 600_000 }),
    ]
  }

  it('groups finished tasks and shows the header summary', async () => {
    rows = doneRows()
    mount('/next-actions?view=done&range=all')
    expect(await screen.findByText(/finished today · 25m focused/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Today' })).toBeTruthy()
    expect(screen.getByText('Website · 25m focused')).toBeTruthy()
  })

  it('detail shows the facts, Reopen works and Go to project navigates', async () => {
    const user = userEvent.setup()
    rows = doneRows()
    mount('/next-actions?view=done&range=all')
    await screen.findByText(/finished today/)
    const detail = within(screen.getByRole('complementary'))
    expect(detail.getByText('Time focused')).toBeTruthy()
    expect(detail.getByText('25 min')).toBeTruthy() // estimate
    expect(detail.getByText('done notes')).toBeTruthy()
    expect(detail.getByRole('button', { name: 'Go to Website' })).toBeTruthy()
    await user.click(detail.getByRole('button', { name: 'Reopen' }))
    await waitFor(() => expect(repo.reopen).toHaveBeenCalledWith('x'))
  })

  it('period filter reaches the repository with a lower bound', async () => {
    const user = userEvent.setup()
    rows = doneRows()
    mount('/next-actions?view=done&range=all')
    await screen.findByText(/finished today/)
    await user.click(screen.getByRole('button', { name: 'This week' }))
    await waitFor(() => {
      const calls = repo.listDone.mock.calls.filter((c: unknown[]) => (c[0] as { search?: string }).search !== undefined)
      const last = calls[calls.length - 1][0] as { since: number }
      expect(typeof last.since).toBe('number')
    })
  })

  it('empty state', async () => {
    rows = []
    mount('/next-actions?view=done')
    expect(await screen.findByText('Nothing finished in this period.')).toBeTruthy()
  })
})