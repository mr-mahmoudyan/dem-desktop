// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskRow } from '@/core/next-actions/types'

const repo = vi.hoisted(() => ({ list: vi.fn() }))
const floatingWindow = vi.hoisted(() => ({ openMain: vi.fn(), hide: vi.fn() }))
vi.mock('@/platform/nextActionsRepository', () => ({ nextActionsRepository: repo }))
vi.mock('@/platform/tauri/nextActionsWindow', () => ({ nextActionsWindow: floatingWindow }))

import { FloatingNextActions } from './FloatingNextActions'

const task: TaskRow = {
  id: 'a',
  title: 'Write launch copy',
  notes: '',
  status: 'next',
  projectId: 'p1',
  projectTitle: 'Website',
  dueDate: null,
  estimateMin: 25,
  quadrant: 'do_first',
  completedAt: null,
  createdAt: 1,
  subtaskTotal: 0,
  subtaskDone: 0,
  focusedMs: 0,
  sessions: 0,
}

beforeEach(() => {
  repo.list.mockReset()
  repo.list.mockResolvedValue([task])
  floatingWindow.openMain.mockResolvedValue(undefined)
  floatingWindow.hide.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('floating next actions', () => {
  it('shows task titles without extra project and estimate details', async () => {
    render(<FloatingNextActions />)
    expect(await screen.findByText('Write launch copy')).toBeTruthy()
    const dragRegion = document.querySelector('[data-tauri-drag-region]') as HTMLElement
    expect(dragRegion.style.cursor).toBe('')
    fireEvent.mouseDown(dragRegion, { button: 0 })
    expect(dragRegion.style.cursor).toBe('grabbing')
    fireEvent.mouseUp(window, { button: 0 })
    expect(dragRegion.style.cursor).toBe('')
    expect(screen.queryByText('Website · 25 min')).toBeNull()
    expect(repo.list).toHaveBeenCalledOnce()
  })

  it('suppresses the browser context menu on right-click', async () => {
    render(<FloatingNextActions />)
    await screen.findByText('Write launch copy')
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    document.querySelector('[data-tauri-drag-region]')?.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('keeps task titles on one line and opens task details with a back button', async () => {
    const title = 'Write the complete launch announcement and prepare the final review draft'
    repo.list.mockResolvedValueOnce([{ ...task, title, notes: 'Review the final draft' }])
    const user = userEvent.setup()
    render(<FloatingNextActions />)

    const button = await screen.findByRole('button', { name: `Show task details: ${title}` })
    expect(button.className).toContain('truncate')
    expect(button.className).toContain('whitespace-nowrap')
    await user.click(button)

    expect(screen.getByRole('heading', { name: 'Task details' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(screen.getByText('Website')).toBeTruthy()
    expect(screen.getByText('25 min')).toBeTruthy()
    expect(screen.getByText('Review the final draft')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Back to next actions' }))
    expect(screen.getByRole('heading', { name: 'Next actions' })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Show task details: ${title}` })).toBeTruthy()
  })

  it('shows an empty state and retries a failed load', async () => {
    repo.list.mockResolvedValueOnce([]).mockRejectedValueOnce('Database unavailable').mockResolvedValueOnce([task])
    const user = userEvent.setup()
    render(<FloatingNextActions />)
    expect(await screen.findByText('No next actions yet.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Refresh tasks' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Database unavailable')

    await user.click(screen.getByRole('button', { name: 'Refresh tasks' }))
    expect(await screen.findByText('Write launch copy')).toBeTruthy()
  })

  it('opens the Next Actions page and hides the floating window', async () => {
    const user = userEvent.setup()
    render(<FloatingNextActions />)
    await screen.findByText('Write launch copy')
    await user.click(screen.getByRole('button', { name: 'Open Next Actions' }))
    await waitFor(() => {
      expect(floatingWindow.openMain).toHaveBeenCalledOnce()
      expect(floatingWindow.hide).toHaveBeenCalledOnce()
    })
  })

  it('hides the floating window with its close button', async () => {
    const user = userEvent.setup()
    render(<FloatingNextActions />)
    await screen.findByText('Write launch copy')
    await user.click(screen.getByRole('button', { name: 'Close floating task list' }))
    expect(floatingWindow.hide).toHaveBeenCalledOnce()
  })
})
