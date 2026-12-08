import { describe, expect, it } from 'vitest'
import { applyFormat, editedLabel, noteTitle, parseTags, sameNote, scopeFromParam, scopeToParam, tagsToText } from './logic'

describe('applyFormat', () => {
  it('bold wraps a selection and keeps it selected', () => {
    const r = applyFormat('hello world', 6, 11, 'bold')
    expect(r).toEqual({ text: 'hello **world**', start: 8, end: 13 })
  })
  it('bold with no selection leaves the caret between the marks', () => {
    expect(applyFormat('ab', 1, 1, 'bold')).toEqual({ text: 'a****b', start: 3, end: 3 })
  })
  it('bold toggles off, both when marks surround the selection and when they are inside it', () => {
    expect(applyFormat('hello **world**', 8, 13, 'bold')).toEqual({ text: 'hello world', start: 6, end: 11 })
    expect(applyFormat('hello **world**', 6, 15, 'bold')).toEqual({ text: 'hello world', start: 6, end: 11 })
  })
  it('italic uses underscores', () => {
    expect(applyFormat('a b', 2, 3, 'italic').text).toBe('a _b_')
  })
  it('link turns the selection into the label and selects the url', () => {
    const r = applyFormat('see docs here', 4, 8, 'link')
    expect(r.text).toBe('see [docs](url) here')
    expect(r.text.slice(r.start, r.end)).toBe('url')
    const e = applyFormat('x', 1, 1, 'link')
    expect(e.text).toBe('x[text](url)')
  })
  it('list prefixes every touched line and toggles off', () => {
    const t = 'one\ntwo\nthree'
    const on = applyFormat(t, 2, 6, 'list')
    expect(on.text).toBe('- one\n- two\nthree')
    expect(applyFormat(on.text, on.start, on.end, 'list').text).toBe('one\ntwo\nthree')
    expect(applyFormat('a\n- b', 0, 5, 'list').text).toBe('- a\n- b') // mixed: add where missing
    expect(applyFormat('', 0, 0, 'list').text).toBe('- ')
  })
})

describe('tags, titles, labels', () => {
  it('parseTags normalises', () => {
    expect(parseTags('home, #Router ,home,, ')).toEqual(['home', 'router'])
    expect(parseTags('')).toEqual([])
    expect(tagsToText(['a', 'b'])).toBe('a, b')
  })
  it('noteTitle', () => {
    expect(noteTitle({ title: '  ' })).toBe('Untitled note')
    expect(noteTitle({ title: 'Wifi' })).toBe('Wifi')
  })
  it('editedLabel', () => {
    const now = new Date(2026, 11, 6, 15, 0).getTime()
    expect(editedLabel(now - 10_000, now)).toBe('Edited just now')
    expect(editedLabel(now - 5 * 60_000, now)).toBe('Edited 5 min ago')
    expect(editedLabel(new Date(2026, 11, 6, 9, 5).getTime(), now)).toBe('Edited today, 09:05')
    expect(editedLabel(new Date(2026, 11, 1, 9, 5).getTime(), now)).toBe('Edited 1 Dec')
  })
  it('scope params round trip', () => {
    for (const s of [{ kind: 'all' }, { kind: 'pinned' }, { kind: 'folder', value: 'f1' }, { kind: 'tag', value: 'home' }] as const) {
      expect(scopeFromParam(scopeToParam(s))).toEqual(s)
    }
    expect(scopeFromParam('folder:')).toEqual({ kind: 'all' })
    expect(scopeFromParam('junk')).toEqual({ kind: 'all' })
  })
  it('sameNote', () => {
    const n = { title: 'a', body: 'b', folderId: null, projectId: null, pinned: false, tags: ['x'] }
    expect(sameNote(n, { ...n, tags: ['x'] })).toBe(true)
    expect(sameNote(n, { ...n, tags: ['y'] })).toBe(false)
    expect(sameNote(n, { ...n, pinned: true })).toBe(false)
  })
})