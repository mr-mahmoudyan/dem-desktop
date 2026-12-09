// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InboxItem } from '@/core/inbox/types'

const mk = (id: string, title: string, over: Partial<InboxItem> = {}): InboxItem => ({
  id, kind: 'text', title, note: null, fileName: null, fileMime: null, fileSize: null, durationMs: null,
  status: 'inbox', outcome: null, targetId: null, capturedAt: Date.now() - 5 * 60_000, clarifiedAt: null, deletedAt: null, ...over,
})

let items: InboxItem[] = []
const repo = vi.hoisted(() => ({
  list: vi.fn(), countOpen: vi.fn(), captureText: vi.fn(), captureFile: vi.fn(),
  clarify: vi.fn(), trash: vi.fn(), restore: vi.fn(),
}))
vi.mock('@/platform/inboxRepository', () => ({ inboxRepository: repo }))
vi.mock('@/platform/tauri/projects', () => ({ projectRepository: { list: async () => [{ id: 'p1', title: 'Website' }] } }))
vi.mock('@/platform/files', () => ({ pickFiles: async () => [], onFilesDropped: async () => () => {} }))
vi.mock('@/platform/events', () => ({ onInboxChanged: async () => () => {} }))

import { InboxPage } from './InboxPage'
import { inboxAction, inboxLoader } from './inboxRoute'

function mount() {
  const router = createMemoryRouter(
    [
      { path: '/inbox', loader: inboxLoader, action: inboxAction, Component: InboxPage },
      { path: '/trash', Component: () => <h1>Trash page</h1> },
    ],
    { initialEntries: ['/inbox'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  items = [mk('a', 'Call dentist'), mk('b', 'Buy milk'), mk('c', 'Plan trip')]
  repo.list.mockImplementation(async () => items)
  repo.countOpen.mockImplementation(async () => items.length)
  repo.clarify.mockImplementation(async (i: { id: string }) => { items = items.filter((x) => x.id !== i.id); return items[0] })
  repo.trash.mockImplementation(async (id: string) => { items = items.filter((x) => x.id !== id) })
  repo.restore.mockImplementation(async () => { items = [mk('a', 'Call dentist'), ...items] })
  repo.captureText.mockImplementation(async (t: string) => { items = [mk('n', t), ...items]; return items[0] })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('InboxPage', () => {
  it('lists items, shows the count and selects the first', async () => {
    mount()
    expect(await screen.findByText('3 to clarify')).toBeTruthy()
    const first = screen.getByRole('button', { name: /Call dentist/ })
    expect(first.getAttribute('aria-current')).toBe('true')
    const panel = within(screen.getByRole('complementary'))
    expect(panel.getByText('Call dentist', { selector: 'span' })).toBeTruthy()
    expect((panel.getByLabelText('Next action and context') as HTMLTextAreaElement).value).toBe('Call dentist')
  })

  it('captures text on Enter and clears the input', async () => {
    const user = userEvent.setup()
    mount()
    const input = await screen.findByLabelText('Capture anything')
    await user.type(input, 'Book flights{Enter}')
    await waitFor(() => expect(repo.captureText).toHaveBeenCalledWith('Book flights'))
    expect((input as HTMLInputElement).value).toBe('')
    expect(await screen.findByText('4 to clarify')).toBeTruthy()
  })

  it('clarifies a next action with parsed fields and moves to the next item', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.type(screen.getByLabelText('Estimate'), '1h30')
    await user.type(screen.getByLabelText('Due'), '2026-12-24')
    await user.click(screen.getByRole('button', { name: 'Important' }))
    await user.click(screen.getByRole('button', { name: 'Add to Next actions' }))
    await waitFor(() => expect(repo.clarify).toHaveBeenCalledTimes(1))
    expect(repo.clarify.mock.calls[0][0]).toMatchObject({
      id: 'a', outcome: 'next_action', actionText: 'Call dentist', estimateMin: 90, dueDate: '2026-12-24', important: true, urgent: false,
    })
    await waitFor(() => expect(screen.getByRole('button', { name: /Buy milk/ }).getAttribute('aria-current')).toBe('true'))
    expect(screen.queryByRole('button', { name: /Call dentist/ })).toBeNull()
  })

  it('switches the primary button to Waiting for when a person is entered', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.type(screen.getByLabelText('Waiting for'), 'Lena')
    await user.click(screen.getByRole('button', { name: 'Add to Waiting for' }))
    await waitFor(() => expect(repo.clarify).toHaveBeenCalled())
    expect(repo.clarify.mock.calls[0][0]).toMatchObject({ outcome: 'waiting_for', waitingFor: 'Lena' })
  })

  it('shows a field error and sends nothing for a bad date', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.type(screen.getByLabelText('Due'), 'soon')
    await user.click(screen.getByRole('button', { name: 'Add to Next actions' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/today, tomorrow/)
    expect(repo.clarify).not.toHaveBeenCalled()
  })

  it('quick outcomes send only id and outcome', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.click(screen.getByRole('button', { name: 'Reference' }))
    await waitFor(() => expect(repo.clarify).toHaveBeenCalledWith({ id: 'a', outcome: 'reference' }))
  })

  it('project mode hides organize fields', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.click(screen.getByRole('button', { name: /Make it a project/ }))
    expect(screen.queryByLabelText('Estimate')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Create project' }))
    await waitFor(() => expect(repo.clarify).toHaveBeenCalledWith({ id: 'a', outcome: 'project', actionText: 'Call dentist' }))
  })

  it('trash shows the undo bar and undo restores', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.click(within(screen.getByRole('complementary')).getAllByRole('button', { name: 'Trash' })[0])
    await waitFor(() => expect(repo.trash).toHaveBeenCalledWith('a'))
    const bar = await screen.findByRole('status')
    expect(bar.textContent).toMatch(/Removed for good in 14 days/)
    await user.click(within(bar).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(repo.restore).toHaveBeenCalledWith('a'))
    expect(await screen.findByRole('button', { name: /Call dentist/ })).toBeTruthy()
  })

  it('Skip wraps through the list; hiding the panel removes it', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    const panel = () => screen.getByRole('complementary')
    await user.click(within(panel()).getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('button', { name: /Buy milk/ }).getAttribute('aria-current')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Hide clarify panel', pressed: true }))
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('Trash header button opens the Trash page', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('3 to clarify')
    await user.click(screen.getAllByRole('button', { name: 'Trash' })[0])
    expect(await screen.findByText('Trash page')).toBeTruthy()
  })

  it('shows the empty state and search/filter reach the repository', async () => {
    const user = userEvent.setup()
    items = []
    const router = mount()
    expect(await screen.findByText(/Your inbox is empty/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'File' }))
    await waitFor(() => expect(repo.list).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'file' })))
    expect(router.state.location.search).toBe('?type=file')
    expect(await screen.findByText(/Nothing matches/)).toBeTruthy()
  })
})