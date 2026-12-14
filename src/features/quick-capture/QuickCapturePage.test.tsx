// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const qc = vi.hoisted(() => ({ saveText: vi.fn(), saveFiles: vi.fn(), hide: vi.fn(), onOpened: vi.fn(), opened: null as null | (() => void) }))
const files = vi.hoisted(() => ({ pickFiles: vi.fn(), onFilesDropped: vi.fn(), drop: null as null | ((p: string[]) => void), hover: null as null | ((o: boolean) => void) }))
vi.mock('@/platform/quickCapture', () => ({ quickCapture: qc }))
vi.mock('@/platform/files', () => ({ pickFiles: files.pickFiles, onFilesDropped: files.onFilesDropped }))

import { QuickCapturePage } from './QuickCapturePage'

beforeEach(() => {
  qc.saveText.mockResolvedValue(undefined)
  qc.saveFiles.mockResolvedValue(1)
  qc.hide.mockResolvedValue(undefined)
  qc.onOpened.mockImplementation(async (cb: () => void) => { qc.opened = cb; return () => { } })
  files.pickFiles.mockResolvedValue([])
  files.onFilesDropped.mockImplementation(async (h: { onHover: (o: boolean) => void; onDrop: (p: string[]) => void }) => { files.drop = h.onDrop; files.hover = h.onHover; return () => { } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Quick capture window', () => {
  it('matches the design: titled "DEM Quick capture", a two-line box, an Add file icon and a Save button', () => {
    render(<QuickCapturePage />)
    expect(screen.getByRole('heading', { name: 'DEM Quick capture' })).toBeTruthy()
    expect(screen.getByRole('banner').hasAttribute('data-tauri-drag-region')).toBe(true)
    const dragRegion = document.querySelector('[data-tauri-drag-region]') as HTMLElement
    expect(dragRegion.style.cursor).toBe('')
    fireEvent.mouseDown(dragRegion, { button: 0 })
    expect(dragRegion.style.cursor).toBe('grabbing')
    fireEvent.mouseUp(window, { button: 0 })
    expect(dragRegion.style.cursor).toBe('')
    expect(screen.getByRole('button', { name: 'Close quick capture' })).toBeTruthy()
    expect((screen.getByLabelText('Capture anything') as HTMLTextAreaElement).rows).toBe(2)
    expect(screen.getByRole('button', { name: 'Add file' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save to Inbox' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Record voice' })).toBeNull() // later
    expect(screen.getByLabelText('Capture anything').getAttribute('aria-describedby')).toBe('qc-hint')
    expect(document.getElementById('qc-hint')?.textContent).toMatch(/Enter saves/)
  })

  it('prevents the browser context menu in the quick capture window', () => {
    render(<QuickCapturePage />)
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    screen.getByLabelText('Capture anything').dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('the close button hides the window without clearing the draft', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything') as HTMLTextAreaElement
    await user.type(box, 'A draft')
    await user.click(screen.getByRole('button', { name: 'Close quick capture' }))
    expect(qc.hide).toHaveBeenCalledTimes(1)
    expect(box.value).toBe('A draft')
  })

  it('Enter saves the text, clears the box and closes the window', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything') as HTMLTextAreaElement
    expect(document.activeElement).toBe(box)
    await user.type(box, 'Call the dentist{Enter}')
    await waitFor(() => expect(qc.saveText).toHaveBeenCalledWith('Call the dentist'))
    await waitFor(() => expect(qc.hide).toHaveBeenCalledTimes(1))
    expect(box.value).toBe('')
  })

  it('Shift+Enter adds a line; the whole text is sent', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything')
    await user.type(box, 'Title{Shift>}{Enter}{/Shift}details{Enter}')
    await waitFor(() => expect(qc.saveText).toHaveBeenCalledWith('Title\ndetails'))
  })

  it('does not save an empty or blank box', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    await user.type(screen.getByLabelText('Capture anything'), '   {Enter}')
    expect(qc.saveText).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Save to Inbox' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('Esc closes the window and keeps the draft', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything') as HTMLTextAreaElement
    await user.type(box, 'half a thought{Escape}')
    expect(qc.hide).toHaveBeenCalledTimes(1)
    expect(qc.saveText).not.toHaveBeenCalled()
    expect(box.value).toBe('half a thought')
  })

  it('the button saves too', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    await user.type(screen.getByLabelText('Capture anything'), 'Buy milk')
    await user.click(screen.getByRole('button', { name: 'Save to Inbox' }))
    await waitFor(() => expect(qc.saveText).toHaveBeenCalledWith('Buy milk'))
  })

  it('a failed save shows the error, keeps the text and stays open', async () => {
    const user = userEvent.setup()
    qc.saveText.mockRejectedValueOnce('The first line is too long')
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything') as HTMLTextAreaElement
    await user.type(box, 'x{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('The first line is too long')
    expect(box.value).toBe('x')
    expect(qc.hide).not.toHaveBeenCalled()
    await user.type(box, '{Enter}') // retry works
    await waitFor(() => expect(qc.hide).toHaveBeenCalled())
  })

  it('Add file picks files and sends their paths', async () => {
    const user = userEvent.setup()
    files.pickFiles.mockResolvedValueOnce(['/tmp/a.pdf', '/tmp/b.png'])
    render(<QuickCapturePage />)
    await user.click(screen.getByRole('button', { name: 'Add file' }))
    await waitFor(() => expect(qc.saveFiles).toHaveBeenCalledWith(['/tmp/a.pdf', '/tmp/b.png']))
    await waitFor(() => expect(qc.hide).toHaveBeenCalled())
  })

  it('cancelling the file picker does nothing', async () => {
    const user = userEvent.setup()
    render(<QuickCapturePage />)
    await user.click(screen.getByRole('button', { name: 'Add file' }))
    await waitFor(() => expect(files.pickFiles).toHaveBeenCalled())
    expect(qc.saveFiles).not.toHaveBeenCalled()
  })

  it('files dropped on the window are added, with a hint while dragging', async () => {
    render(<QuickCapturePage />)
    await waitFor(() => expect(files.drop).not.toBeNull())
    files.hover!(true)
    expect(await screen.findByText('Drop files to add them to your inbox')).toBeTruthy()
    files.hover!(false)
    files.drop!(['/tmp/x.txt'])
    await waitFor(() => expect(qc.saveFiles).toHaveBeenCalledWith(['/tmp/x.txt']))
  })

  it('a file error is shown', async () => {
    const user = userEvent.setup()
    files.pickFiles.mockResolvedValueOnce(['/tmp/huge.bin'])
    qc.saveFiles.mockRejectedValueOnce('File is too large (200 MB max)')
    render(<QuickCapturePage />)
    await user.click(screen.getByRole('button', { name: 'Add file' }))
    expect((await screen.findByRole('alert')).textContent).toBe('File is too large (200 MB max)')
    expect(qc.hide).not.toHaveBeenCalled()
  })

  it('shown again: clears the error and focuses the box, keeping the draft', async () => {
    const user = userEvent.setup()
    qc.saveText.mockRejectedValueOnce('Could not save. Try again')
    render(<QuickCapturePage />)
    const box = screen.getByLabelText('Capture anything') as HTMLTextAreaElement
    await user.type(box, 'draft{Enter}')
    await screen.findByRole('alert')
      ; (document.activeElement as HTMLElement).blur()
    await waitFor(() => expect(qc.opened).not.toBeNull())
    qc.opened!()
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(document.activeElement).toBe(box)
    expect(box.value).toBe('draft')
  })
})