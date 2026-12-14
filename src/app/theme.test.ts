// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const tauri = vi.hoisted(() => ({
  emit: vi.fn(),
  listen: vi.fn(),
  onTheme: null as null | ((event: { payload: unknown }) => void),
}))
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/event', () => ({ emit: tauri.emit, listen: tauri.listen }))

import { initTheme, setTheme } from './theme'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  tauri.emit.mockReset().mockResolvedValue(undefined)
  tauri.listen.mockReset().mockImplementation(async (_event: string, handler: typeof tauri.onTheme) => {
    tauri.onTheme = handler
    return () => undefined
  })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({ matches: false, addEventListener: vi.fn() })),
  })
})

describe('shared app theme', () => {
  it('initializes from the saved setting and syncs changes across windows', async () => {
    localStorage.setItem('dem-theme', 'dark')
    initTheme()
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    await Promise.resolve()
    setTheme('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(tauri.emit).toHaveBeenCalledWith('theme-setting-changed', 'light')

    tauri.onTheme?.({ payload: 'dark' })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
