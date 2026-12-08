import { capturedLabel, formatBytes } from '../inbox/logic'
import type { NoteEdit, NoteRow, Scope } from './types'

export type Format = 'bold' | 'italic' | 'list' | 'link'
export interface Edited { text: string; start: number; end: number }

const wrap = (text: string, start: number, end: number, mark: string): Edited => {
  const sel = text.slice(start, end)
  const before = text.slice(Math.max(0, start - mark.length), start)
  const after = text.slice(end, end + mark.length)
  if (before === mark && after === mark) { // already wrapped outside the selection: unwrap
    return { text: text.slice(0, start - mark.length) + sel + text.slice(end + mark.length), start: start - mark.length, end: end - mark.length }
  }
  if (sel.length >= mark.length * 2 && sel.startsWith(mark) && sel.endsWith(mark)) { // wrapped inside
    const inner = sel.slice(mark.length, sel.length - mark.length)
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length }
  }
  return { text: text.slice(0, start) + mark + sel + mark + text.slice(end), start: start + mark.length, end: end + mark.length }
}

/** Markdown shortcuts for the editor toolbar. Selection is [start, end) in the text. */
export function applyFormat(text: string, start: number, end: number, kind: Format): Edited {
  if (kind === 'bold') return wrap(text, start, end, '**')
  if (kind === 'italic') return wrap(text, start, end, '_')
  if (kind === 'link') {
    const label = text.slice(start, end) || 'text'
    const insert = `[${label}](url)`
    const urlStart = start + label.length + 3
    return { text: text.slice(0, start) + insert + text.slice(end), start: urlStart, end: urlStart + 3 }
  }
  // list: toggle "- " on every line the selection touches
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const nl = text.indexOf('\n', end)
  const lineEnd = nl === -1 ? text.length : nl
  const lines = text.slice(lineStart, lineEnd).split('\n')
  const allListed = lines.every((l) => l.startsWith('- '))
  const next = lines.map((l) => (allListed ? l.slice(2) : l.startsWith('- ') ? l : `- ${l}`))
  const joined = next.join('\n')
  return { text: text.slice(0, lineStart) + joined + text.slice(lineEnd), start: lineStart, end: lineStart + joined.length }
}

/** "home, #Router ,home" -> ["home", "router"] */
export function parseTags(input: string): string[] {
  const out: string[] = []
  for (const raw of input.split(',')) {
    const t = raw.trim().replace(/^#+/, '').trim().toLowerCase()
    if (t && !out.includes(t)) out.push(t)
  }
  return out
}
export const tagsToText = (tags: string[]) => tags.join(', ')

export const noteTitle = (n: Pick<NoteRow, 'title'>) => n.title.trim() || 'Untitled note'

/** "Edited 5 min ago", "Edited today, 14:30", "Edited 1 Dec" */
export function editedLabel(updatedAt: number, now: number): string {
  const l = capturedLabel(updatedAt, now)
  return `Edited ${l.charAt(0).toLowerCase()}${l.slice(1)}`
}

export { formatBytes }

export function scopeToParam(s: Scope): string | null {
  switch (s.kind) {
    case 'all': return null
    case 'pinned': return 'pinned'
    case 'folder': return `folder:${s.value}`
    case 'tag': return `tag:${s.value}`
  }
}
export function scopeFromParam(p: string | null): Scope {
  if (p === 'pinned') return { kind: 'pinned' }
  if (p?.startsWith('folder:') && p.length > 7) return { kind: 'folder', value: p.slice(7) }
  if (p?.startsWith('tag:') && p.length > 4) return { kind: 'tag', value: p.slice(4) }
  return { kind: 'all' }
}
export const sameScope = (a: Scope, b: Scope) => scopeToParam(a) === scopeToParam(b)

export const sameNote = (a: NoteEdit, b: NoteEdit) =>
  a.title === b.title && a.body === b.body && a.folderId === b.folderId && a.projectId === b.projectId &&
  a.pinned === b.pinned && a.tags.length === b.tags.length && a.tags.every((t, i) => t === b.tags[i])