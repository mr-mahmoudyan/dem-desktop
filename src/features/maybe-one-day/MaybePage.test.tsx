// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskRow } from '@/core/next-actions/types'

const t = (id: string, title: string, over: Partial<TaskRow> = {}): TaskRow => ({
  id, title, notes: '', status: 'someday', projectId: null, projectTitle: null, dueDate: null, estimateMin: null, quadrant: 'unsorted',
  completedAt: null, createdAt: 1, subtaskTotal: 0, subtaskDone: 0, focusedMs: 0, sessions: 0, ...over,
})
let rows: TaskRow[] = []
const repo = vi.hoisted(() => ({ listSomeday: vi.fn(), moveToNext: vi.fn() }))
const trash = vi.hoisted(() => ({ trashTask: vi.fn(), restore: vi.fn() }))
vi.mock('@/platform/nextActionsRepository', () => ({ nextActionsRepository: repo }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: trash }))

import { MaybePage } from './MaybePage'
import { maybeLoader } from './maybeRoute'

function mount(url = '/maybe') {
  const router = createMemoryRouter([{ path: '/maybe', loader: maybeLoader, Component: MaybePage }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  rows = [t('a', 'Learn pottery', { notes: 'evening class' }), t('b', 'Write a book', { projectTitle: 'Side' })]
  repo.listSomeday.mockImplementation(async () => rows)
  repo.moveToNext.mockImplementation(async (id: string) => { rows = rows.filter((r) => r.id !== id) })
  trash.trashTask.mockImplementation(async (id: string) => { rows = rows.filter((r) => r.id !== id) })
  trash.restore.mockImplementation(async () => { rows = [t('a', 'Learn pottery'), ...rows] })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Maybe one day', () => {
  it('lists ideas with their count', async () => {
    mount()
    expect(await screen.findByText('2 for later')).toBeTruthy()
    expect(screen.getByText('evening class')).toBeTruthy()
    expect(screen.getByText('Side')).toBeTruthy()
  })
  it('moves an idea to Next actions', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 for later')
    await user.click(screen.getByRole('button', { name: 'Move Learn pottery to Next actions' }))
    await waitFor(() => expect(repo.moveToNext).toHaveBeenCalledWith('a'))
    expect((await screen.findByRole('status')).textContent).toContain('Moved “Learn pottery” to Next actions')
    expect(await screen.findByText('1 for later')).toBeTruthy()
  })
  it('deletes with Undo', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 for later')
    await user.click(screen.getByRole('button', { name: 'Delete Learn pottery' }))
    await waitFor(() => expect(trash.trashTask).toHaveBeenCalledWith('a'))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(trash.restore).toHaveBeenCalledWith('task', 'a'))
    expect(await screen.findByText('2 for later')).toBeTruthy()
  })
  it('search goes to the URL and the repository; empty states differ', async () => {
    const user = userEvent.setup()
    const router = mount()
    await screen.findByText('2 for later')
    await user.type(screen.getByLabelText('Search'), 'pot')
    await waitFor(() => expect(repo.listSomeday).toHaveBeenLastCalledWith({ search: 'pot' }))
    expect(router.state.location.search).toBe('?q=pot')
    rows = []
    await user.type(screen.getByLabelText('Search'), 'x')
    expect(await screen.findByText('Nothing matches your search.')).toBeTruthy()
  })
  it('empty state without a search', async () => {
    rows = []
    mount()
    expect(await screen.findByText(/Nothing here yet/)).toBeTruthy()
  })
})