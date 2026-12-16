// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { todayIso } from '@/core/waiting/logic'
import type { FollowUp, WaitingRow } from '@/core/waiting/types'

const today = todayIso(Date.now())
const iso = (offset: number) => {
  const d = new Date(); d.setDate(d.getDate() + offset)
  return todayIso(d.getTime())
}
const w = (id: string, what: string, over: Partial<WaitingRow> = {}): WaitingRow => ({
  taskId: id, what, notes: '', person: 'Lena Fischer', channel: 'email', askedOn: iso(-12), followUpOn: iso(5), projectId: null, projectTitle: null,
  blocksTaskId: null, blocksTaskTitle: null, receivedAt: null, followUpCount: 0, followUpNow: false, overdue: false, ...over,
})

let rows: WaitingRow[] = []
let log: FollowUp[] = []
const repo = vi.hoisted(() => ({
  list: vi.fn(), dueCount: vi.fn(), create: vi.fn(), update: vi.fn(), markReceived: vi.fn(), reopen: vi.fn(), snooze: vi.fn(),
  followUps: vi.fn(), logFollowUp: vi.fn(), deleteFollowUp: vi.fn(),
}))
const trash = vi.hoisted(() => ({ trashTask: vi.fn(), restore: vi.fn() }))
vi.mock('@/platform/waitingRepository', () => ({ waitingRepository: repo }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: trash }))
vi.mock('@/platform/nextActionsRepository', () => ({ nextActionsRepository: { list: async () => [{ id: 't9', title: 'Launch page' }] } }))
vi.mock('@/platform/tauri/projects', () => ({ projectRepository: { list: async () => [{ id: 'p1', title: 'Website' }] } }))

import { WaitingPage } from './WaitingPage'
import { waitingLoader } from './waitingRoute'

function mount(url = '/waiting') {
  const router = createMemoryRouter([{ path: '/waiting', loader: waitingLoader, Component: WaitingPage }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  return router
}

async function chooseOption(user: UserEvent, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => {
  rows = [
    w('a', 'Send the quote', { followUpOn: today, followUpNow: true }),
    w('b', 'Sign the contract', { person: 'Omar', followUpOn: iso(-2), followUpNow: true, overdue: true }),
    w('c', 'Reply to proposal', { person: 'Ann', followUpOn: iso(5) }),
    w('r', 'Old thing', { receivedAt: Date.now() - 86_400_000, askedOn: iso(-30) }),
  ]
  log = [{ id: 'f1', taskId: 'a', note: 'Emailed her', happenedOn: iso(-3) }]
  repo.list.mockImplementation(async (q: { filter?: string }) => {
    if (q.filter === 'received') return rows.filter((r) => r.receivedAt != null)
    const open = rows.filter((r) => r.receivedAt == null)
    return q.filter === 'overdue' ? open.filter((r) => r.overdue) : open
  })
  repo.dueCount.mockImplementation(async () => rows.filter((r) => r.followUpNow && r.receivedAt == null).length)
  repo.followUps.mockImplementation(async (id: string) => log.filter((f) => f.taskId === id))
  repo.logFollowUp.mockImplementation(async (taskId: string, note: string, happenedOn: string) => { log = [{ id: 'n1', taskId, note, happenedOn }, ...log] })
  repo.markReceived.mockImplementation(async (id: string) => { rows = rows.map((r) => (r.taskId === id ? { ...r, receivedAt: Date.now(), followUpNow: false, overdue: false } : r)) })
  repo.reopen.mockImplementation(async (id: string) => { rows = rows.map((r) => (r.taskId === id ? { ...r, receivedAt: null } : r)) })
  repo.snooze.mockImplementation(async () => undefined)
  repo.update.mockImplementation(async (id: string, e: { what: string; person: string; channel: WaitingRow['channel']; askedOn: string | null; followUpOn: string | null; projectId: string | null; blocksTaskId: string | null; note: string }) => {
    rows = rows.map((r) => (r.taskId === id ? { ...r, what: e.what, person: e.person, channel: e.channel, askedOn: e.askedOn, followUpOn: e.followUpOn, projectId: e.projectId, blocksTaskId: e.blocksTaskId, notes: e.note } : r))
  })
  repo.create.mockImplementation(async (i: { what: string; person: string }) => { rows = [...rows, w('new', i.what, { person: i.person })] })
  trash.trashTask.mockImplementation(async (id: string) => { rows = rows.filter((r) => r.taskId !== id) })
  trash.restore.mockImplementation(async () => { rows = [w('a', 'Send the quote', { followUpOn: today, followUpNow: true }), ...rows] })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Waiting for page', () => {
  it('splits Follow up now from Waiting and shows the heading', async () => {
    mount()
    expect(await screen.findByText('2 need a follow-up today')).toBeTruthy()
    const now = within(screen.getByRole('region', { name: 'Follow up now' }))
    expect(now.getByText('Send the quote')).toBeTruthy()
    expect(now.getByText('Sign the contract')).toBeTruthy()
    expect(now.getByText('Follow up today')).toBeTruthy()
    expect(now.getByText('Overdue 2 days')).toBeTruthy()
    const later = within(screen.getByRole('region', { name: 'Waiting' }))
    expect(later.getByText('Reply to proposal')).toBeTruthy()
    expect(later.getByText('Ann · waiting 12 days')).toBeTruthy()
    expect(screen.queryByText('Old thing')).toBeNull()
  })

  it('overdue and received filters go through the URL', async () => {
    const user = userEvent.setup()
    const router = mount()
    await screen.findByText('2 need a follow-up today')
    await user.click(screen.getByRole('button', { name: 'Overdue' }))
    await waitFor(() => expect(repo.list).toHaveBeenLastCalledWith({ filter: 'overdue' }, today))
    expect(router.state.location.search).toBe('?filter=overdue')
    await user.click(screen.getByRole('button', { name: 'Received' }))
    expect(await screen.findByText('Old thing')).toBeTruthy()
    const detail = within(screen.getByRole('complementary'))
    expect(detail.getByRole('button', { name: 'Back to waiting' })).toBeTruthy()
    expect(detail.queryByRole('button', { name: 'Snooze' })).toBeNull()
    await user.click(detail.getByRole('button', { name: 'Back to waiting' }))
    await waitFor(() => expect(repo.reopen).toHaveBeenCalledWith('r', today))
  })

  it('shows the first item in the detail panel with its follow-up log', async () => {
    mount()
    await screen.findByText('2 need a follow-up today')
    const d = within(screen.getByRole('complementary'))
    expect((d.getByLabelText('What you asked for') as HTMLInputElement).value).toBe('Send the quote')
    expect((d.getByLabelText('Waiting for') as HTMLInputElement).value).toBe('Lena Fischer')
    expect(await d.findByText('Emailed her')).toBeTruthy()
    expect(d.getByText('LF')).toBeTruthy()
  })

  it('Mark as received moves on to the next item', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    await user.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Mark as received' }))
    await waitFor(() => expect(repo.markReceived).toHaveBeenCalledWith('a', today))
    await waitFor(() => expect((within(screen.getByRole('complementary')).getByLabelText('What you asked for') as HTMLInputElement).value).toBe('Sign the contract'))
  })

  it('Snooze offers choices and sends the days', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    const d = within(screen.getByRole('complementary'))
    await user.click(d.getByRole('button', { name: 'Snooze' }))
    await user.click(d.getByRole('button', { name: 'In 3 days' }))
    await waitFor(() => expect(repo.snooze).toHaveBeenCalledWith('a', 3, today))
  })

  it('saves edits on blur with parsed dates, and refuses an empty person', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    const d = within(screen.getByRole('complementary'))
    const follow = d.getByLabelText('Follow up on')
    await user.clear(follow)
    await user.type(follow, 'tomorrow')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalled())
    const [id, edit, t] = repo.update.mock.calls[repo.update.mock.calls.length - 1]!
    expect([id, t, edit.followUpOn, edit.person, edit.what]).toEqual(['a', today, iso(1), 'Lena Fischer', 'Send the quote'])
    const person = d.getByLabelText('Waiting for')
    await user.clear(person)
    await user.tab()
    expect(await d.findByText('Who are you waiting for?')).toBeTruthy()
    expect(repo.update).toHaveBeenCalledTimes(1)
  })

  it('changing the channel or the blocked task saves immediately', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    const d = within(screen.getByRole('complementary'))
    await chooseOption(user, d.getByLabelText('Channel'), 'Phone')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('a', expect.objectContaining({ channel: 'phone' }), today))
    await chooseOption(user, d.getByLabelText('Blocks this task'), 'Launch page')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('a', expect.objectContaining({ blocksTaskId: 't9' }), today))
  })

  it('logs a follow-up and shows it', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    const d = within(screen.getByRole('complementary'))
    await user.click(d.getByRole('button', { name: '+ Log a follow-up' }))
    await user.type(d.getByLabelText('What happened'), 'Called, no answer{Enter}')
    await waitFor(() => expect(repo.logFollowUp).toHaveBeenCalledWith('a', 'Called, no answer', today))
    expect(await d.findByText('Called, no answer')).toBeTruthy()
  })

  it('Delete moves to Trash with Undo', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    await user.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(trash.trashTask).toHaveBeenCalledWith('a'))
    const bar = await screen.findByRole('status')
    expect(bar.textContent).toContain('Removed for good in 14 days')
    await user.click(within(bar).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(trash.restore).toHaveBeenCalledWith('task', 'a'))
    expect(await screen.findByText('Send the quote', { selector: 'span' })).toBeTruthy()
  })

  it('+ Add creates an item and needs both fields', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('2 need a follow-up today')
    await user.click(screen.getByRole('button', { name: '+ Add' }))
    await user.type(screen.getByLabelText('What did you ask for?'), 'Invoice')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(repo.create).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Who are you waiting for?'), 'Sam')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(repo.create).toHaveBeenCalledWith({ what: 'Invoice', person: 'Sam', askedOn: today }, today))
    expect(await screen.findByText('Invoice', { selector: 'span' })).toBeTruthy()
  })

  it('empty states', async () => {
    rows = []
    mount()
    expect(await screen.findByText('Nothing to follow up today')).toBeTruthy()
    expect(screen.getByText(/Nothing to wait for/)).toBeTruthy()
  })
})