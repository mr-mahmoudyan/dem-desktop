// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/core/settings/logic'
import { getSettings, replaceSettings } from './settingsStore'
const settingsRepo = vi.hoisted(() => ({
  set: vi.fn(),
  all: vi.fn(),
  onChanged: vi.fn(),
}))
vi.mock('@/platform/settingsRepository', () => ({ settingsRepository: settingsRepo }))

import { initTheme, setTheme } from './theme'

beforeEach(() => {
  localStorage.clear()
  replaceSettings(DEFAULT_SETTINGS)
  document.documentElement.classList.remove('dark')
  settingsRepo.set.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({ matches: false, addEventListener: vi.fn() })),
  })
})

describe('shared app theme', () => {
  it('initializes from the saved setting and syncs changes across windows', async () => {
    replaceSettings({ ...DEFAULT_SETTINGS, 'appearance.theme': 'dark' })
    initTheme()
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    await setTheme('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(settingsRepo.set).toHaveBeenCalledWith('appearance.theme', 'light')
    expect(getSettings()['appearance.theme']).toBe('light')

    replaceSettings({ ...getSettings(), 'appearance.theme': 'dark' })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
