// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useLoaderData } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

const events = vi.hoisted(() => ({ cb: null as null | (() => void), off: vi.fn(), onInboxChanged: vi.fn() }))
vi.mock('@/platform/events', () => ({ onInboxChanged: events.onInboxChanged }))

import { useInboxChanged } from './useInboxChanged'

let loads = 0
function Page() {
  const n = useLoaderData() as number
  useInboxChanged()
  return <p>loaded {n} times</p>
}
const mount = () =>
  render(<RouterProvider router={createMemoryRouter([{ path: '/', loader: () => ++loads, Component: Page }])} />)

afterEach(() => { cleanup(); loads = 0; vi.clearAllMocks() })

describe('useInboxChanged', () => {
  it('reloads the route when the event fires, and unsubscribes on unmount', async () => {
    events.onInboxChanged.mockImplementation(async (cb: () => void) => { events.cb = cb; return events.off })
    const { unmount } = mount()
    expect(await screen.findByText('loaded 1 times')).toBeTruthy()
    await waitFor(() => expect(events.cb).not.toBeNull())
    events.cb!()
    expect(await screen.findByText('loaded 2 times')).toBeTruthy()
    unmount()
    await waitFor(() => expect(events.off).toHaveBeenCalled())
  })

  it('does nothing when events are not available', async () => {
    events.onInboxChanged.mockRejectedValue(new Error('no tauri'))
    mount()
    expect(await screen.findByText('loaded 1 times')).toBeTruthy()
  })

  it('unsubscribes even when the subscription resolves after unmount', async () => {
    let resolve!: (u: () => void) => void
    events.onInboxChanged.mockReturnValue(new Promise<() => void>((r) => { resolve = r }))
    const { unmount } = mount()
    await screen.findByText('loaded 1 times')
    unmount()
    resolve(events.off)
    await waitFor(() => expect(events.off).toHaveBeenCalled())
  })
})