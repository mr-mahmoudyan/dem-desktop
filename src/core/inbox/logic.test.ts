import { describe, expect, it } from 'vitest'
import { capturedLabel, formatBytes, isValidDueDate, kindLabel, nextSelection, skipSelection, validateClarify } from './logic'
import type { InboxItem } from './types'

const at = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
const item = (id: string) => ({ id }) as InboxItem

describe('capturedLabel', () => {
  const now = at(2026, 12, 6, 15, 0)
  it('relative under an hour', () => {
    expect(capturedLabel(now - 20_000, now)).toBe('Just now')
    expect(capturedLabel(now - 5 * 60_000, now)).toBe('5 min ago')
  })
  it('today, yesterday, older', () => {
    expect(capturedLabel(at(2026, 12, 6, 9, 5), now)).toBe('Today, 09:05')
    expect(capturedLabel(at(2026, 12, 5, 23, 59), now)).toBe('Yesterday, 23:59')
    expect(capturedLabel(at(2026, 12, 1, 10, 0), now)).toBe('1 Dec')
  })
  it('crossing midnight is yesterday even when under 24h', () => {
    expect(capturedLabel(at(2026, 12, 5, 16, 0), at(2026, 12, 6, 1, 0))).toBe('Yesterday, 16:00')
  })
})

describe('labels', () => {
  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB')
  })
  it('kind labels', () => {
    expect(kindLabel({ kind: 'text', fileSize: null, durationMs: null })).toBe('Text')
    expect(kindLabel({ kind: 'file', fileSize: 2048, durationMs: null })).toBe('File · 2.0 KB')
    expect(kindLabel({ kind: 'voice', fileSize: null, durationMs: 24_000 })).toBe('Voice · 0:24')
    expect(kindLabel({ kind: 'voice', fileSize: null, durationMs: 83_400 })).toBe('Voice · 1:23')
  })
})

describe('validation', () => {
  it('due dates', () => {
    expect(isValidDueDate('2028-02-29')).toBe(true)
    for (const bad of ['2026-02-29', '2026-13-01', '26-12-06', '', '2026-1-6']) expect(isValidDueDate(bad)).toBe(false)
  })
  it('requires text and waiting-for person', () => {
    expect(validateClarify({ outcome: 'next_action', actionText: ' ' })?.field).toBe('actionText')
    expect(validateClarify({ outcome: 'waiting_for', actionText: 'Quote' })?.field).toBe('waitingFor')
    expect(validateClarify({ outcome: 'waiting_for', actionText: 'Quote', waitingFor: 'Lena' })).toBeNull()
    expect(validateClarify({ outcome: 'reference' })).toBeNull()
  })
  it('checks date and estimate', () => {
    expect(validateClarify({ outcome: 'next_action', actionText: 'x', dueDate: '2026-02-30' })?.field).toBe('dueDate')
    expect(validateClarify({ outcome: 'next_action', actionText: 'x', estimateMin: 0 })?.field).toBe('estimateMin')
    expect(validateClarify({ outcome: 'next_action', actionText: 'x', estimateMin: 25.5 })?.field).toBe('estimateMin')
    expect(validateClarify({ outcome: 'next_action', actionText: 'x', estimateMin: 25, dueDate: '2026-12-24' })).toBeNull()
  })
})

describe('nextSelection', () => {
  const list = [item('a'), item('b'), item('c')]
  it('picks following, else previous, else null', () => {
    expect(nextSelection(list, 'a')).toBe('b')
    expect(nextSelection(list, 'c')).toBe('b')
    expect(nextSelection([item('a')], 'a')).toBeNull()
    expect(nextSelection([], null)).toBeNull()
    expect(nextSelection(list, null)).toBe('a')
    expect(nextSelection(list, 'zzz')).toBe('a')
  })
})

describe('skipSelection', () => {
  const list = [item('a'), item('b'), item('c')]
  it('wraps and stays with one item', () => {
    expect(skipSelection(list, 'a')).toBe('b')
    expect(skipSelection(list, 'c')).toBe('a')
    expect(skipSelection([item('a')], 'a')).toBe('a')
    expect(skipSelection([], null)).toBeNull()
    expect(skipSelection(list, null)).toBe('a')
  })
})
