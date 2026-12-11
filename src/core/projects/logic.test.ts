import { describe, expect, it } from 'vitest'
import { nextTaskId, parseStatus, progressPercent, progressText, statusActions } from './logic'
import type { ProjectTask } from './types'

const task = (id: string, done: boolean): ProjectTask => ({ id, title: id, done, focusedMs: 0, createdAt: 1 })

describe('progress', () => {
  it('rounds to whole percents and never divides by zero', () => {
    expect(progressPercent({ taskTotal: 5, taskDone: 2 })).toBe(40)
    expect(progressPercent({ taskTotal: 3, taskDone: 1 })).toBe(33)
    expect(progressPercent({ taskTotal: 0, taskDone: 0 })).toBe(0)
    expect(progressPercent({ taskTotal: 2, taskDone: 5 })).toBe(100)
  })

  it('uses the copy from the design', () => {
    expect(progressText({ taskTotal: 5, taskDone: 2 })).toBe('2 of 5 subtasks done')
    expect(progressText({ taskTotal: 1, taskDone: 0 })).toBe('0 of 1 subtask done')
    expect(progressText({ taskTotal: 0, taskDone: 0 })).toBe('No subtasks yet')
  })
})

describe('nextTaskId', () => {
  it('is the first unfinished task, skipping finished ones', () => {
    expect(nextTaskId([task('a', true), task('b', false), task('c', false)])).toBe('b')
  })
  it('is null when everything is done or there are no tasks', () => {
    expect(nextTaskId([task('a', true)])).toBeNull()
    expect(nextTaskId([])).toBeNull()
  })
})

describe('status', () => {
  it('only accepts known statuses', () => {
    expect(parseStatus('someday')).toBe('someday')
    expect(parseStatus('hold')).toBeUndefined()
    expect(parseStatus(null)).toBeUndefined()
  })
  it('offers a way out of every status', () => {
    expect(statusActions('active').map((a) => a.to)).toEqual(['someday', 'done'])
    expect(statusActions('someday').map((a) => a.to)).toEqual(['active', 'done'])
    expect(statusActions('done').map((a) => a.to)).toEqual(['active'])
  })
})