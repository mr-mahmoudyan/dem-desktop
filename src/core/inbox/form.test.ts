import { describe, expect, it } from 'vitest'
import { buildClarifyInput, initialForm, outcomeOf, parseDue, parseEstimate, primaryLabel, quickInput } from './form'

describe('parseEstimate', () => {
  const v = (s: string) => parseEstimate(s)
  it('accepts common forms', () => {
    expect(v('')).toEqual({ ok: true, value: undefined })
    expect(v('25')).toEqual({ ok: true, value: 25 })
    expect(v(' 25 min ')).toEqual({ ok: true, value: 25 })
    expect(v('2h')).toEqual({ ok: true, value: 120 })
    expect(v('1h30')).toEqual({ ok: true, value: 90 })
    expect(v('1h 30m')).toEqual({ ok: true, value: 90 })
    expect(v('1.5h')).toEqual({ ok: true, value: 90 })
    expect(v('1,5 hours')).toEqual({ ok: true, value: 90 })
  })
  it('rejects junk and out of range', () => {
    for (const bad of ['abc', '0', '1441', '25x', '-5', '25 min later', '25h']) expect(v(bad).ok).toBe(false)
    expect(v('24h')).toEqual({ ok: true, value: 1440 })
  })
})

describe('parseDue', () => {
  const sun = new Date(2026, 11, 6) // Sunday 6 Dec 2026
  const v = (s: string, d = sun) => parseDue(s, d)
  it('relative words', () => {
    expect(v('')).toEqual({ ok: true, value: undefined })
    expect(v('Today')).toEqual({ ok: true, value: '2026-12-06' })
    expect(v('tomorrow')).toEqual({ ok: true, value: '2026-12-07' })
    expect(v('+3d')).toEqual({ ok: true, value: '2026-12-09' })
    expect(v('+30d')).toEqual({ ok: true, value: '2027-01-05' })
  })
  it('weekday is the next one, never today', () => {
    expect(v('mon')).toEqual({ ok: true, value: '2026-12-07' })
    expect(v('Friday')).toEqual({ ok: true, value: '2026-12-11' })
    expect(v('sun')).toEqual({ ok: true, value: '2026-12-13' })
  })
  it('month and year rollover', () => {
    expect(v('tomorrow', new Date(2026, 11, 31))).toEqual({ ok: true, value: '2027-01-01' })
    expect(v('+1d', new Date(2028, 1, 28))).toEqual({ ok: true, value: '2028-02-29' })
  })
  it('iso dates', () => {
    expect(v('2026-12-24')).toEqual({ ok: true, value: '2026-12-24' })
    for (const bad of ['2026-02-30', 'soon', '24.12.2026', '+99999d', '+3650d x']) expect(v(bad).ok).toBe(false)
  })
})

describe('outcome and labels', () => {
  it('project wins, then waiting for, else next action', () => {
    expect(outcomeOf({ isProject: true, waitingFor: 'Lena' })).toBe('project')
    expect(outcomeOf({ isProject: false, waitingFor: ' Lena ' })).toBe('waiting_for')
    expect(outcomeOf({ isProject: false, waitingFor: '  ' })).toBe('next_action')
    expect(primaryLabel({ isProject: false, waitingFor: '' })).toBe('Add to Next actions')
    expect(primaryLabel({ isProject: false, waitingFor: 'x' })).toBe('Add to Waiting for')
    expect(primaryLabel({ isProject: true, waitingFor: '' })).toBe('Create project')
  })
})

describe('buildClarifyInput', () => {
  const today = new Date(2026, 11, 6)
  const form = (over = {}) => ({ ...initialForm('Call dentist'), ...over })

  it('builds a next action with parsed fields', () => {
    const r = buildClarifyInput('i1', form({ estimate: '1h', due: 'tomorrow', projectId: 'p1', important: true }), today)
    expect(r).toEqual({
      ok: true,
      input: {
        id: 'i1', outcome: 'next_action', actionText: 'Call dentist', estimateMin: 60, dueDate: '2026-12-07',
        waitingFor: undefined, projectId: 'p1', important: true, urgent: false,
      },
    })
  })
  it('waiting for needs a person and keeps the name trimmed', () => {
    const bad = buildClarifyInput('i1', form({ waitingFor: '', isProject: false }), today)
    expect(bad.ok).toBe(true) // no person -> plain next action
    const ok = buildClarifyInput('i1', form({ waitingFor: ' Lena ' }), today)
    expect(ok.ok && ok.input).toMatchObject({ outcome: 'waiting_for', waitingFor: 'Lena' })
  })
  it('reports the wrong field', () => {
    expect(buildClarifyInput('i', form({ actionText: '  ' }), today)).toMatchObject({ ok: false, field: 'actionText' })
    expect(buildClarifyInput('i', form({ estimate: 'abc' }), today)).toMatchObject({ ok: false, field: 'estimateMin' })
    expect(buildClarifyInput('i', form({ due: 'soon' }), today)).toMatchObject({ ok: false, field: 'dueDate' })
  })
  it('project ignores organize fields', () => {
    const r = buildClarifyInput('i', form({ isProject: true, estimate: 'abc', due: 'soon', waitingFor: 'x' }), today)
    expect(r).toEqual({ ok: true, input: { id: 'i', outcome: 'project', actionText: 'Call dentist' } })
  })
  it('quick outcomes carry only id and outcome', () => {
    expect(quickInput('i', 'reference')).toEqual({ id: 'i', outcome: 'reference' })
  })
})