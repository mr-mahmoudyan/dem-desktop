// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/platform/settingsRepository', () => ({
  settingsRepository: { all: vi.fn(), set: vi.fn().mockResolvedValue(''), onChanged: vi.fn() },
}))

import { getSettings, replaceSettings } from '@/app/settingsStore'
import { DEFAULT_SETTINGS } from '@/core/settings/logic'
import { setFocusTarget } from './startFocus'

describe('setFocusTarget', () => {
  beforeEach(() => replaceSettings(DEFAULT_SETTINGS))
  afterEach(() => replaceSettings(DEFAULT_SETTINGS))

  it('stores the task and project in the Pomodoro target format', () => {
    setFocusTarget({ id: 'task-1', title: 'Write copy', projectId: 'project-1', projectTitle: 'Website' })

    expect(JSON.parse(getSettings()['focus.target'] || 'null')).toEqual({
      projectId: 'project-1',
      projectTitle: 'Website',
      taskId: 'task-1',
      taskTitle: 'Write copy',
    })
  })
})