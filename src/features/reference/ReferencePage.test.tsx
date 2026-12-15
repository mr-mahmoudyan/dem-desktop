// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Folder, NoteDetail, NoteEdit, NoteQuery } from '@/core/reference/types'

const note = (id: string, title: string, over: Partial<NoteDetail> = {}): NoteDetail => ({
  id, title, preview: 'preview of ' + title, folderId: null, projectId: null, projectTitle: null, pinned: false, tags: [], attachmentCount: 0,
  updatedAt: Date.now() - 5 * 60_000, body: 'body of ' + title, attachments: [], ...over,
})
let notes: NoteDetail[] = []
let folders: Folder[] = []
const repo = vi.hoisted(() => ({
  list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), trash: vi.fn(), folders: vi.fn(), createFolder: vi.fn(), renameFolder: vi.fn(),
  deleteFolder: vi.fn(), tags: vi.fn(), attach: vi.fn(), detach: vi.fn(),
}))
const trash = vi.hoisted(() => ({ restore: vi.fn() }))
const files = vi.hoisted(() => ({ pickFiles: vi.fn() }))
vi.mock('@/platform/referenceRepository', () => ({ referenceRepository: repo }))
vi.mock('@/platform/trashRepository', () => ({ trashRepository: trash }))
vi.mock('@/platform/files', () => ({ pickFiles: files.pickFiles, onFilesDropped: async () => () => {} }))
vi.mock('@/platform/tauri/projects', () => ({ projectRepository: { list: async () => [{ id: 'p1', title: 'Website' }] } }))

import { ReferencePage } from './ReferencePage'
import { referenceLoader } from './referenceRoute'

function mount(url = '/reference') {
  const router = createMemoryRouter([{ path: '/reference', loader: referenceLoader, Component: ReferencePage }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  return router
}

async function chooseOption(user: UserEvent, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => {
  notes = [
    note('a', 'Wifi codes', { tags: ['home'], folderId: 'f1', pinned: true }),
    note('b', 'Passport', { attachments: [{ id: 'x1', fileName: 'scan.pdf', fileMime: 'application/pdf', fileSize: 2048 }], attachmentCount: 1 }),
  ]
  folders = [{ id: 'f1', name: 'Home', noteCount: 1 }]
  repo.list.mockImplementation(async (q: NoteQuery) => {
    let r = notes
    if (q.scope?.kind === 'pinned') r = r.filter((n) => n.pinned)
    if (q.scope?.kind === 'folder') r = r.filter((n) => n.folderId === (q.scope as { value: string }).value)
    if (q.search) r = r.filter((n) => n.title.toLowerCase().includes(q.search!.toLowerCase()))
    return r
  })
  repo.get.mockImplementation(async (id: string) => notes.find((n) => n.id === id)!)
  repo.folders.mockImplementation(async () => folders)
  repo.tags.mockImplementation(async () => [{ tag: 'home', count: 1 }])
  repo.update.mockImplementation(async (id: string, e: NoteEdit) => {
    notes = notes.map((n) => (n.id === id ? { ...n, ...e, preview: e.body.slice(0, 20) } : n))
    return notes.find((n) => n.id === id)!
  })
  repo.create.mockImplementation(async (e: NoteEdit) => { const n = note('new', e.title, { ...e, body: '' }); notes = [n, ...notes]; return n })
  repo.trash.mockImplementation(async (id: string) => { notes = notes.filter((n) => n.id !== id) })
  repo.createFolder.mockImplementation(async (name: string) => { const f = { id: 'f2', name, noteCount: 0 }; folders = [...folders, f]; return f })
  repo.renameFolder.mockImplementation(async (id: string, name: string) => { folders = folders.map((f) => (f.id === id ? { ...f, name } : f)) })
  repo.deleteFolder.mockImplementation(async (id: string) => { folders = folders.filter((f) => f.id !== id) })
  repo.attach.mockImplementation(async (noteId: string, path: string) => {
    const a = { id: 'att', fileName: path.split('/').pop()!, fileMime: 'text/plain', fileSize: 10 }
    notes = notes.map((n) => (n.id === noteId ? { ...n, attachments: [...n.attachments, a], attachmentCount: n.attachmentCount + 1 } : n))
    return a
  })
  repo.detach.mockImplementation(async () => { notes = notes.map((n) => ({ ...n, attachments: [], attachmentCount: 0 })) })
  trash.restore.mockImplementation(async () => { notes = [note('b', 'Passport'), ...notes] })
  files.pickFiles.mockResolvedValue([])
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Reference page', () => {
  it('lists folders, tags and notes, and opens the first note', async () => {
    mount()
    const nav = within(await screen.findByRole('navigation', { name: 'Reference' }))
    expect(nav.getByRole('button', { name: 'All notes' })).toBeTruthy()
    expect(nav.getByRole('button', { name: /Home/ })).toBeTruthy()
    expect(nav.getByRole('button', { name: /#home/ })).toBeTruthy()
    const list = within(screen.getByRole('region', { name: 'Notes' }))
    expect(list.getByText('Wifi codes')).toBeTruthy()
    expect(list.getByText('preview of Passport')).toBeTruthy()
    expect(list.getAllByText('Edited 5 min ago').length).toBe(2)
    expect(((await screen.findByLabelText('Note title')) as HTMLInputElement).value).toBe('Wifi codes')
    expect((screen.getByLabelText('Note body') as HTMLTextAreaElement).value).toBe('body of Wifi codes')
  })

  it('scope and search go through the URL', async () => {
    const user = userEvent.setup()
    const router = mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: 'Pinned' }))
    await waitFor(() => expect(repo.list).toHaveBeenLastCalledWith(expect.objectContaining({ scope: { kind: 'pinned' } })))
    expect(router.state.location.search).toBe('?scope=pinned')
    expect(screen.queryByText('Passport', { selector: 'span' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Home/ }))
    expect(router.state.location.search).toBe('?scope=folder%3Af1')
    await user.click(screen.getByRole('button', { name: 'All notes' }))
    await user.type(screen.getByLabelText('Search notes'), 'pass')
    await waitFor(() => expect(repo.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'pass' })))
  })

  it('autosaves the body shortly after typing stops', async () => {
    const user = userEvent.setup()
    mount()
    const body = await screen.findByLabelText('Note body')
    await user.type(body, ' more')
    expect(repo.update).not.toHaveBeenCalled()
    await waitFor(() => expect(repo.update).toHaveBeenCalledTimes(1), { timeout: 2000 })
    expect(repo.update.mock.calls[0][0]).toBe('a')
    expect(repo.update.mock.calls[0][1]).toMatchObject({ body: 'body of Wifi codes more', title: 'Wifi codes', pinned: true })
  })

  it('saves at once when a field loses focus, and not when nothing changed', async () => {
    const user = userEvent.setup()
    mount()
    const title = await screen.findByLabelText('Note title')
    await user.click(title)
    await user.tab()
    expect(repo.update).not.toHaveBeenCalled()
    await user.type(title, '!')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenCalledWith('a', expect.objectContaining({ title: 'Wifi codes!' })))
  })

  it('toolbar wraps the selection in markdown', async () => {
    const user = userEvent.setup()
    mount()
    const body = (await screen.findByLabelText('Note body')) as HTMLTextAreaElement
    body.focus()
    body.setSelectionRange(8, 18) // "Wifi codes"
    await user.click(screen.getByRole('button', { name: 'Bold' }))
    expect(body.value).toBe('body of **Wifi codes**')
    body.setSelectionRange(0, 4)
    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(body.value.startsWith('- body of')).toBe(true)
  })

  it('pin, folder, project and tags are saved', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: 'Unpin note' }))
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('a', expect.objectContaining({ pinned: false })))
    await chooseOption(user, screen.getByLabelText('Linked to'), 'Website')
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('a', expect.objectContaining({ projectId: 'p1' })))
    const tags = screen.getByLabelText('Tags')
    await user.clear(tags)
    await user.type(tags, '#Home, router')
    await user.tab()
    await waitFor(() => expect(repo.update).toHaveBeenLastCalledWith('a', expect.objectContaining({ tags: ['home', 'router'] })))
  })

  it('+ New note creates a note inside the open folder and selects it', async () => {
    const user = userEvent.setup()
    mount('/reference?scope=folder%3Af1')
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: '+ New note' }))
    await waitFor(() => expect(repo.create).toHaveBeenCalledWith({ title: '', body: '', folderId: 'f1', projectId: null, pinned: false, tags: [] }))
    await waitFor(() => expect((screen.getByLabelText('Note title') as HTMLInputElement).value).toBe(''))
  })

  it('+ New folder, rename and delete', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: '+ New folder' }))
    await user.type(screen.getByLabelText('Folder name'), 'Work')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(repo.createFolder).toHaveBeenCalledWith('Work'))
    await user.click(await screen.findByRole('button', { name: 'Rename folder' }))
    const input = screen.getByLabelText('New folder name')
    await user.clear(input)
    await user.type(input, 'Office{Enter}')
    await waitFor(() => expect(repo.renameFolder).toHaveBeenCalledWith('f2', 'Office'))
    await user.click(await screen.findByRole('button', { name: 'Delete folder' }))
    await waitFor(() => expect(repo.deleteFolder).toHaveBeenCalledWith('f2'))
  })

  it('attaches and removes files', async () => {
    const user = userEvent.setup()
    files.pickFiles.mockResolvedValueOnce(['/tmp/lease.txt'])
    mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: '+ Attach file' }))
    await waitFor(() => expect(repo.attach).toHaveBeenCalledWith('a', '/tmp/lease.txt'))
    expect(await screen.findByText('lease.txt')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Remove lease.txt' }))
    await waitFor(() => expect(repo.detach).toHaveBeenCalledWith('att'))
  })

  it('shows existing attachments with their size', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByText('Passport', { selector: 'span' }))
    expect(await screen.findByText('scan.pdf')).toBeTruthy()
    expect(screen.getByText('2.0 KB')).toBeTruthy()
  })

  it('Delete note moves it to Trash with Undo', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByLabelText('Note title')
    await user.click(screen.getByRole('button', { name: 'Delete note' }))
    await waitFor(() => expect(repo.trash).toHaveBeenCalledWith('a'))
    const bar = await screen.findByRole('status')
    await user.click(within(bar).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(trash.restore).toHaveBeenCalledWith('note', 'a'))
  })

  it('empty states', async () => {
    notes = []
    mount()
    expect(await screen.findByText('No notes here yet.')).toBeTruthy()
    expect(screen.getByText('Select a note or create a new one.')).toBeTruthy()
  })

  it('a failed save shows the error', async () => {
    const user = userEvent.setup()
    repo.update.mockRejectedValueOnce('The note is too long')
    mount()
    const title = await screen.findByLabelText('Note title')
    await user.type(title, '!')
    await user.tab()
    expect((await screen.findByRole('alert')).textContent).toBe('The note is too long')
    fireEvent.blur(title)
  })
})