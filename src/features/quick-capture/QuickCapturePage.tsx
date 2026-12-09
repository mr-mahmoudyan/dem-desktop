import { Paperclip, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { inputClass } from '@/features/inbox/ui'
import { errorMessage } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { onFilesDropped, pickFiles } from '@/platform/files'
import { quickCapture } from '@/platform/quickCapture'

/**
 * The small always-on-top capture window. Enter saves and closes, Shift+Enter adds a line,
 * Esc closes and keeps the draft. The first line becomes the title, the rest the note.
 */
export function QuickCapturePage() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)

  const refocus = () => { box.current?.focus(); box.current?.select() }

  // shown again from the tray or the shortcut: focus the box, keep any draft
  useEffect(() => {
    let off: (() => void) | undefined
    let cancelled = false
    quickCapture.onOpened(() => { setError(null); refocus() }).then((u) => (cancelled ? u() : (off = u))).catch(() => {})
    return () => { cancelled = true; off?.() }
  }, [])

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      setText('')
      await quickCapture.hide()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    if (busy || !text.trim()) return
    void run(() => quickCapture.saveText(text))
  }
  const addFiles = (paths: string[]) => {
    if (busy || paths.length === 0) return
    void run(() => quickCapture.saveFiles(paths))
  }
  const addFilesRef = useRef(addFiles)
  addFilesRef.current = addFiles

  useEffect(() => {
    let off: (() => void) | undefined
    let cancelled = false
    onFilesDropped({ onHover: setDragging, onDrop: (p) => addFilesRef.current(p) })
      .then((u) => (cancelled ? u() : (off = u)))
      .catch(() => {})
    return () => { cancelled = true; off?.() }
  }, [])

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      void quickCapture.hide()
    } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      save()
    }
  }

  return (
    <main
      onContextMenu={(event) => event.preventDefault()}
      className="flex h-screen flex-col gap-3 border border-border bg-card p-4"
    >
      <header data-tauri-drag-region className="flex w-full items-center justify-between gap-2">
        {/* D with a plus: the capture mark. Amber is used for marks only. */}
        <div data-tauri-drag-region className="flex items-center gap-2">
          <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true">
            <path d="M8 5v18h5a9 9 0 0 0 0-18z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M15 10.5v7M11.5 14h7" stroke="#D08A2E" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <h1 data-tauri-drag-region className="m-0 text-sm font-semibold">DEM Quick capture</h1>
        </div>
        <button
          type="button"
          aria-label="Close quick capture"
          title="Close"
          onClick={() => void quickCapture.hide()}
          className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <textarea
        ref={box}
        autoFocus
        rows={2}
        aria-label="Capture anything"
        aria-describedby="qc-hint"
        placeholder="Capture anything"
        value={text}
        maxLength={21000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
        className={cn(inputClass, 'min-h-0 w-full flex-1 resize-none bg-background py-3', dragging && 'border-foreground ring-2 ring-foreground/20')}
      />
      <span id="qc-hint" className="sr-only">Enter saves. Shift and Enter add a line. Escape closes.</span>

      {error && <p role="alert" className="m-0 text-xs text-destructive">{error}</p>}
      {dragging && <p className="m-0 text-xs text-muted-foreground">Drop files to add them to your inbox</p>}

      {/* Voice, photo and screenshot buttons come later. */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Add file"
          title="Add file"
          disabled={busy}
          onClick={() => void pickFiles().then(addFiles).catch(() => {})}
          className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-card disabled:opacity-50"
        >
          <Paperclip size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <button type="button" disabled={busy || !text.trim()} onClick={save} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50">
        Save to Inbox
      </button>
    </main>
  )
}