// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { setFocusTarget } from './startFocus'

describe('setFocusTarget', () => {
  afterEach(() => localStorage.clear())

  it('stores the task and project in the Pomodoro target format', () => {
    setFocusTarget({ id: 'task-1', title: 'Write copy', projectId: 'project-1', projectTitle: 'Website' })

    expect(JSON.parse(localStorage.getItem('dem-focus-target') ?? 'null')).toEqual({
      projectId: 'project-1',
      projectTitle: 'Website',
      taskId: 'task-1',
      taskTitle: 'Write copy',
    })
  })
})
