// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrashRow } from '@/core/trash/types'
import zh from '@/locales/zh.json'
import { i18n } from '@/app/i18n'

const DAY = 86_400_000
const r = (kind: TrashRow['kind'], id: string, title: string, daysLeft: number, over: Partial<TrashRow> = {}): TrashRow => ({
  kind, id, title, fromProject: null, deletedAt: Date.now() - (14 - daysLeft) * DAY, expiresAt: Date.now() + daysLeft * DAY - 1000,
  restoresTo: kind === 'task' ? 'Next actions' : kind === 'note' ? 'Reference' : kind === 'inbox' ? 'Inbox' : 'Projects', notes: '', ...over,
})
let rows: TrashRow[] = []
const repo = vi.hoisted(() => ({ list: vi.fn(), restore: vi.fn(), deleteNow: vi.fn(), empty: vi.fn(), trashTask: vi.fn() }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: repo }))

import { TrashPage } from './TrashPage'
import { trashLoader } from './trashRoute'

function mount() {
  const router = createMemoryRouter(
    [{ path: '/trash', loader: trashLoader, Component: TrashPage }, { path: '/inbox', Component: () => <h1>Inbox page</h1> }],
    { initialEntries: ['/trash'] },
  )
  render(<RouterProvider router={router} />)
}

beforeEach(() => {
  rows = [
    r('task', 't1', 'Chase quote', 2, { fromProject: 'Website', notes: 'ask twice' }),
    r('inbox', 'i1', 'Random idea', 2),
    r('project', 'p1', 'Old project', 12),
    r('note', 'n1', 'Wifi codes', 12),
  ]
  repo.list.mockImplementation(async () => rows)
  repo.restore.mockImplementation(async (k: string, id: string) => { rows = rows.filter((x) => !(x.kind === k && x.id === id)) })
  repo.deleteNow.mockImplementation(async (k: string, id: string) => { rows = rows.filter((x) => !(x.kind === k && x.id === id)) })
  repo.empty.mockImplementation(async () => { const n = rows.length; rows = []; return n })
})
afterEach(async () => { cleanup(); vi.clearAllMocks(); await i18n.changeLanguage('en') })

describe('Trash page', () => {
  it('shows the explanation and groups by days left', async () => {
    mount()
    expect(await screen.findByText('Deleted items stay here for 14 days. After that they are removed for good.')).toBeTruthy()
    const soon = within(screen.getByRole('region', { name: 'Deleted for good soon' }))
    expect(soon.getByText('Chase quote')).toBeTruthy()
    expect(soon.getByText('2 items')).toBeTruthy()
    expect(soon.getAllByText('2 days left').length).toBe(2)
    const earlier = within(screen.getByRole('region', { name: 'Earlier' }))
    expect(earlier.getByText('Wifi codes')).toBeTruthy()
    expect(earlier.getAllByText('12 days left').length).toBe(2)
  })

  it('detail panel shows facts for the selected item', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('Chase quote', { selector: 'span' })
    let d = within(screen.getByRole('complementary'))
    expect(d.getByText('Task · from Website')).toBeTruthy()
    expect(d.getByText('Next actions')).toBeTruthy()
    expect(d.getByText('ask twice')).toBeTruthy()
    await user.click(screen.getByText('Wifi codes', { selector: 'span' }))
    d = within(screen.getByRole('complementary'))
    expect(d.getByText('Reference')).toBeTruthy()
  })

  it('filters by kind and searches by title', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('Chase quote', { selector: 'span' })
    await user.click(screen.getByRole('button', { name: 'Notes' }))
    expect(screen.queryByText('Chase quote', { selector: 'span' })).toBeNull()
    expect(screen.getByText('Wifi codes', { selector: 'span' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.type(screen.getByLabelText('Search trash'), 'IDEA')
    expect(screen.getByText('Random idea', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByText('Old project', { selector: 'span' })).toBeNull()
    await user.clear(screen.getByLabelText('Search trash'))
    await user.type(screen.getByLabelText('Search trash'), 'zzz')
    expect(screen.getByText(/Nothing matches/)).toBeTruthy()
  })

  it('shows and filters trashed habits', async () => {
    rows = [
      r('habit', 'h1', 'Morning routine', 4, { restoresTo: 'Habits' }),
      r('note', 'n1', 'Wifi codes', 4),
    ]
    const user = userEvent.setup()
    mount()

    expect(await screen.findByText('Morning routine', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText(/^Habit · deleted/)).toBeTruthy()
    expect(within(screen.getByRole('complementary')).getAllByText('Habit')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Habits' }))
    expect(screen.getByText('Morning routine', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByText('Wifi codes', { selector: 'span' })).toBeNull()
  })

  it('Restore tells where the item went', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('Chase quote', { selector: 'span' })
    await user.click(screen.getByRole('button', { name: 'Restore Chase quote' }))
    await waitFor(() => expect(repo.restore).toHaveBeenCalledWith('task', 't1'))
    expect((await screen.findByRole('status')).textContent).toContain('Restored “Chase quote” to Next actions')
    expect(screen.queryByText('Chase quote', { selector: 'span' })).toBeNull()
  })

  it('translates restore destinations in Chinese', async () => {
    i18n.addResourceBundle('zh', 'translation', zh)
    await i18n.changeLanguage('zh')
    mount()

    expect(await screen.findByText('下一步行动')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: '恢复 Chase quote' }))
    expect((await screen.findByRole('status')).textContent).toContain('已将“Chase quote”恢复至下一步行动')
  })

  it('Delete now needs a confirmation', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('Chase quote', { selector: 'span' })
    const d = within(screen.getByRole('complementary'))
    await user.click(d.getByRole('button', { name: 'Delete now' }))
    expect(repo.deleteNow).not.toHaveBeenCalled()
    await user.click(d.getByRole('button', { name: 'Cancel' }))
    expect(repo.deleteNow).not.toHaveBeenCalled()
    await user.click(d.getByRole('button', { name: 'Delete now' }))
    await user.click(within(screen.getByRole('group', { name: 'Confirm delete' })).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(repo.deleteNow).toHaveBeenCalledWith('task', 't1'))
  })

  it('Empty trash asks first, then removes everything', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByText('Chase quote', { selector: 'span' })
    await user.click(screen.getByRole('button', { name: 'Empty trash' }))
    const group = screen.getByRole('group', { name: 'Confirm empty trash' })
    expect(group.textContent).toContain('Remove 4 items for good?')
    await user.click(within(group).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(repo.empty).toHaveBeenCalled())
    expect(await screen.findByText('Trash is empty.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Empty trash' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('Back to Inbox navigates', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(await screen.findByRole('button', { name: 'Back to Inbox' }))
    expect(await screen.findByText('Inbox page')).toBeTruthy()
  })
})