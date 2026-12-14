// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const bridge = vi.hoisted(() => ({ sendCommand: vi.fn(), hideMini: vi.fn() }))
vi.mock('@/platform', () => ({ timerBridge: bridge }))
vi.mock('./useTimerSnapshot', () => ({ useTimerSnapshot: () => ({ snapshot: null, remaining: 60_000 }) }))

import { MiniTimer } from './MiniTimer'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('floating timer', () => {
  it('centers the countdown and closes without affecting the timer', async () => {
    const user = userEvent.setup()
    render(<MiniTimer />)

    const countdown = screen.getByText('01:00')
    expect(countdown.className).toContain('text-center')
    expect(countdown.parentElement?.className).toContain('bg-card')
    const dragRegion = countdown.parentElement as HTMLElement
    expect(dragRegion.style.cursor).toBe('')
    fireEvent.mouseDown(dragRegion, { button: 0 })
    expect(dragRegion.style.cursor).toBe('grabbing')
    fireEvent.mouseUp(window, { button: 0 })
    expect(dragRegion.style.cursor).toBe('')

    const playButton = screen.getByRole('button', { name: 'Start' })
    const closeButton = screen.getByRole('button', { name: 'Close floating timer' })
    expect(playButton.className).toBe(closeButton.className)
    expect(playButton.className).toContain('size-8')
    expect(playButton.className).toContain('bg-secondary')
    fireEvent.mouseDown(playButton, { button: 0 })
    expect(dragRegion.style.cursor).toBe('')
    expect(playButton.parentElement?.className).toContain('ml-4')

    await user.click(closeButton)
    expect(bridge.hideMini).toHaveBeenCalledOnce()
    expect(bridge.sendCommand).not.toHaveBeenCalled()
  })

  it('suppresses the browser context menu on right-click', () => {
    render(<MiniTimer />)
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    screen.getByText('01:00').parentElement?.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})
