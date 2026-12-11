// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectDetail, ProjectRow, ProjectStatus, ProjectTask } from '@/core/projects/types'
import { periodStarts } from '@/core/time'

const MIN = 60_000
const task = (id: string, title: string, done = false, focusedMs = 0): ProjectTask => ({ id, title, done, focusedMs, createdAt: 1 })

let projects: ProjectDetail[] = []
const toRow = (p: ProjectDetail): ProjectRow => ({
  id: p.id,
  title: p.title,
  status: p.status,
  createdAt: p.createdAt,
  taskTotal: p.tasks.length,
  taskDone: p.tasks.filter((t) => t.done).length,
  focusedMs: p.focusedMs,
})

const repo = vi.hoisted(() => ({
  rows: vi.fn(), detail: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), trash: vi.fn(), addTask: vi.fn(),
}))
const tasks = vi.hoisted(() => ({ finish: vi.fn(), reopen: vi.fn() }))
const trashRepo = vi.hoisted(() => ({ restore: vi.fn() }))
const target = vi.hoisted(() => ({ saveTarget: vi.fn() }))
vi.mock('@/platform/projectsRepository', () => ({ projectsRepository: repo }))
vi.mock('@/platform/nextActionsRepository', () => ({ nextActionsRepository: tasks }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: trashRepo }))
vi.mock('@/features/pomodoro/focusTarget', () => ({ saveTarget: target.saveTarget }))

import { ProjectsPage } from './ProjectsPage'
import { projectsLoader } from './projectsRoute'

async function mount(url = '/projects') {
  const router = createMemoryRouter(
    [
      { path: '/projects/:projectId?', loader: projectsLoader, Component: ProjectsPage },
      { path: '/pomodoro', Component: () => <h1>Pomodoro page</h1> },
    ],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { name: 'Projects' }) // the loader has finished
  return router
}

const detailPane = () => within(screen.getByRole('region', { name: 'Project details' }))

beforeEach(() => {
  projects = [
    {
      id: 'p1', title: 'Website', status: 'active', createdAt: 2, outcome: 'Site is live', focusedMs: 760 * MIN, weekMs: 190 * MIN,
      taskTotal: 3, taskDone: 1,
      tasks: [task('a', 'Write copy', true, 40 * MIN), task('b', 'Design hero', false, 15 * MIN), task('c', 'Publish')],
    },
    { id: 'p2', title: 'Taxes', status: 'active', createdAt: 1, outcome: '', focusedMs: 0, weekMs: 0, taskTotal: 0, taskDone: 0, tasks: [] },
    { id: 'p3', title: 'Garden', status: 'someday', createdAt: 0, outcome: '', focusedMs: 0, weekMs: 0, taskTotal: 0, taskDone: 0, tasks: [] },
  ]
  repo.rows.mockImplementation(async (s: ProjectStatus) => projects.filter((p) => p.status === s).map(toRow))
  repo.detail.mockImplementation(async (id: string) => {
    const p = projects.find((x) => x.id === id)
    if (!p) throw 'Item not found'
    return { ...p, taskTotal: p.tasks.length, taskDone: p.tasks.filter((t) => t.done).length }
  })
  repo.create.mockImplementation(async (title: string) => {
    const p: ProjectDetail = { id: 'new', title, status: 'active', createdAt: 9, outcome: '', focusedMs: 0, weekMs: 0, taskTotal: 0, taskDone: 0, tasks: [] }
    projects = [p, ...projects]
    return toRow(p)
  })
  repo.update.mockImplementation(async (id: string, e: { title: string; outcome: string }) => {
    projects = projects.map((p) => (p.id === id ? { ...p, ...e } : p))
  })
  repo.setStatus.mockImplementation(async (id: string, s: ProjectStatus) => {
    projects = projects.map((p) => (p.id === id ? { ...p, status: s } : p))
  })
  repo.trash.mockImplementation(async (id: string) => { projects = projects.filter((p) => p.id !== id) })
  repo.addTask.mockImplementation(async (id: string, title: string) => {
    projects = projects.map((p) => (p.id === id ? { ...p, tasks: [...p.tasks, task('n' + p.tasks.length, title)] } : p))
  })
  tasks.finish.mockResolvedValue(undefined)
  tasks.reopen.mockResolvedValue(undefined)
  trashRepo.restore.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('list and detail', () => {
  it('shows each project with time and progress, and the first one in the detail pane', async () => {
    await mount()
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeTruthy()
    const list = within(screen.getByRole('region', { name: 'Projects' }))
    expect(list.getByText('12h 40m')).toBeTruthy()
    expect(list.getByText('1 of 3 subtasks done')).toBeTruthy()
    expect(list.getByText('No subtasks yet')).toBeTruthy()
    expect(list.queryByText('Garden')).toBeNull() // on hold
    expect(list.getByRole('progressbar', { name: 'Website progress' }).getAttribute('aria-valuenow')).toBe('33')

    const d = detailPane()
    expect((d.getByLabelText('Project name') as HTMLInputElement).value).toBe('Website')
    expect((d.getByLabelText('Desired outcome') as HTMLTextAreaElement).value).toBe('Site is live')
    expect(d.getByText('Time focused').nextElementSibling?.textContent).toBe('12h 40m')
    expect(d.getByText('This week').nextElementSibling?.textContent).toBe('3h 10m')
  })

  it('puts the Next badge on the first unfinished task only', async () => {
    await mount()
    const d = detailPane()
    const rows = await d.findAllByRole('listitem')
    expect(rows.map((r) => within(r).queryByText('Next') !== null)).toEqual([false, true, false])
    expect(within(rows[1]).getByText('0h 15m')).toBeTruthy()
  })

  it('opens another project, and the tabs switch lists', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: /Taxes/ }))
    await waitFor(() => expect((detailPane().getByLabelText('Project name') as HTMLInputElement).value).toBe('Taxes'))

    await user.click(screen.getByRole('button', { name: 'On hold' }))
    expect(await screen.findByRole('button', { name: /Garden/ })).toBeTruthy()
    expect((detailPane().getByLabelText('Project name') as HTMLInputElement).value).toBe('Garden')

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('No finished projects yet.')).toBeTruthy()
    expect(screen.getByText('Select a project to see its details.')).toBeTruthy()
  })

  it('lands on the right tab when the URL names a project (Go to project)', async () => {
    await mount('/projects/p3')
    expect((await detailPane().findByLabelText('Project name') as HTMLInputElement).value).toBe('Garden')
    expect(screen.getByRole('button', { name: 'On hold' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('falls back to the first project when the one in the URL is gone', async () => {
    await mount('/projects/missing')
    expect((await detailPane().findByLabelText('Project name') as HTMLInputElement).value).toBe('Website')
  })
})

describe('editing', () => {
  it('saves the outcome on blur, trimmed, and keeps the name', async () => {
    const user = userEvent.setup()
    await mount()
    const box = await detailPane().findByLabelText('Desired outcome')
    await user.clear(box)
    await user.type(box, '  Launched  ')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('p1', { title: 'Website', outcome: 'Launched' }))
  })

  it('renames on blur, and puts the old name back when it is emptied', async () => {
    const user = userEvent.setup()
    await mount()
    const name = (await detailPane().findByLabelText('Project name')) as HTMLInputElement
    await user.clear(name)
    await user.type(name, 'Site v2')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('p1', { title: 'Site v2', outcome: 'Site is live' }))

    repo.update.mockClear()
    await user.clear(name)
    await user.tab()
    expect(repo.update).not.toHaveBeenCalled()
    expect(name.value).toBe('Site v2')
  })

  it('does not save when nothing changed', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await detailPane().findByLabelText('Desired outcome'))
    await user.tab()
    expect(repo.update).not.toHaveBeenCalled()
  })
})

describe('subtasks', () => {
  it('adds a subtask with Enter and clears the field', async () => {
    const user = userEvent.setup()
    await mount()
    const input = (await detailPane().findByLabelText('Add a subtask')) as HTMLInputElement
    await user.type(input, '  Test on phone {Enter}')
    await waitFor(() => expect(repo.addTask).toHaveBeenCalledWith('p1', 'Test on phone'))
    expect(await detailPane().findByText('Test on phone')).toBeTruthy()
    expect(input.value).toBe('')
  })

  it('finishes and reopens through the checkbox', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await detailPane().findByLabelText('Complete Design hero'))
    await waitFor(() => expect(tasks.finish).toHaveBeenCalledWith('b'))
    await user.click(detailPane().getByLabelText('Complete Write copy'))
    await waitFor(() => expect(tasks.reopen).toHaveBeenCalledWith('a'))
  })

  it('shows the error and keeps the text when adding fails', async () => {
    const user = userEvent.setup()
    repo.addTask.mockRejectedValueOnce('Write a title first')
    await mount()
    const input = (await detailPane().findByLabelText('Add a subtask')) as HTMLInputElement
    await user.type(input, 'x{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Write a title first')
    expect(input.value).toBe('x')
  })
})

describe('focus', () => {
  it('Start focus targets the project and its next task, then opens Pomodoro', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: 'Start focus' }))
    expect(target.saveTarget).toHaveBeenCalledWith({ projectId: 'p1', projectTitle: 'Website', taskId: 'b', taskTitle: 'Design hero' })
    expect(await screen.findByText('Pomodoro page')).toBeTruthy()
  })

  it('Start focus on a project without tasks targets the project alone', async () => {
    const user = userEvent.setup()
    await mount('/projects/p2')
    await user.click(await screen.findByRole('button', { name: 'Start focus' }))
    expect(target.saveTarget).toHaveBeenCalledWith({ projectId: 'p2', projectTitle: 'Taxes', taskId: null, taskTitle: null })
  })

  it('the play button on a subtask targets that task', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: 'Start focus on Publish' }))
    expect(target.saveTarget).toHaveBeenCalledWith({ projectId: 'p1', projectTitle: 'Website', taskId: 'c', taskTitle: 'Publish' })
    expect(await screen.findByText('Pomodoro page')).toBeTruthy()
  })
})

describe('new project, status and trash', () => {
  it('creates a project from the inline field and opens it', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: '+ New project' }))
    await user.type(screen.getByLabelText('New project name'), ' Book {Enter}')
    await waitFor(() => expect(repo.create).toHaveBeenCalledWith('Book'))
    await waitFor(() => expect((detailPane().getByLabelText('Project name') as HTMLInputElement).value).toBe('Book'))
    expect(screen.queryByLabelText('New project name')).toBeNull()
  })

  it('Escape closes the new project field without creating anything', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: '+ New project' }))
    await user.type(screen.getByLabelText('New project name'), 'Book{Escape}')
    expect(screen.queryByLabelText('New project name')).toBeNull()
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('puts a project on hold and it moves to the other tab', async () => {
    const user = userEvent.setup()
    await mount()
    await user.click(await screen.findByRole('button', { name: 'Put on hold' }))
    await waitFor(() => expect(repo.setStatus).toHaveBeenCalledWith('p1', 'someday'))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Website/ })).toBeNull())
    expect((detailPane().getByLabelText('Project name') as HTMLInputElement).value).toBe('Taxes')
  })

  it('moves a project to Trash and Undo brings it back', async () => {
    const user = userEvent.setup()
    await mount('/projects/p2')
    await user.click(await screen.findByRole('button', { name: 'Move to Trash' }))
    await waitFor(() => expect(repo.trash).toHaveBeenCalledWith('p2'))
    expect(await screen.findByText('Moved “Taxes” to Trash')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(trashRepo.restore).toHaveBeenCalledWith('project', 'p2'))
  })
})

describe('week start', () => {
  const stamp = new Date(2026, 11, 2, 15, 30) // Wed 2 Dec 2026, local time

  it('asks for focus time since local Monday midnight, whatever the time zone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(stamp)
    await mount()
    await waitFor(() => expect(repo.detail).toHaveBeenCalled())
    expect(repo.detail.mock.calls[0][1]).toBe(periodStarts(stamp).week)
    expect(repo.detail.mock.calls[0][1]).toBe(new Date(2026, 10, 30).getTime())
  })
})