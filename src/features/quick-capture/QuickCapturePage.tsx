import { Paperclip, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from '@/app/i18n'
import { inputClass } from '@/features/inbox/ui'
import { errorMessage } from '@/features/shared/useRun'
import { useDragCursor } from '@/features/shared/useDragCursor'
import { cn } from '@/lib/utils'
import { onFilesDropped, pickFiles } from '@/platform/files'
import { quickCapture } from '@/platform/quickCapture'

/**
 * The small always-on-top capture window. Enter saves and closes, Shift+Enter adds a line,
 * Esc closes and keeps the draft. The first line becomes the title, the rest the note.
 */
export function QuickCapturePage() {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const { dragRegion, onMouseDown } = useDragCursor()

  const refocus = () => { box.current?.focus(); box.current?.select() }

  useEffect(() => {
    const html = document.documentElement.style.background
    const body = document.body.style.background
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    return () => {
      document.documentElement.style.background = html
      document.body.style.background = body
    }
  }, [])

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
    <div ref={dragRegion} data-tauri-drag-region onMouseDown={onMouseDown} className="box-border h-screen w-screen">
      <main
        onContextMenu={(event) => {
          event.preventDefault()
        }}
        className="flex h-full min-h-0 flex-col overflow-hidden rounded-[18px] border border-border bg-card text-foreground"
      >
        <header data-tauri-drag-region className="flex w-full items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div data-tauri-drag-region className="flex items-center gap-2">
            <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true">
              <path d="M8 5v18h5a9 9 0 0 0 0-18z" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
              <path d="M15 10.5v7M11.5 14h7" stroke="#D08A2E" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <h1 data-tauri-drag-region className="m-0 text-sm font-semibold">{t("quickCapture.title")}</h1>
          </div>
          <button
            type="button"
            aria-label={t("quickCapture.close")}
            title={t("common.close")}
            onClick={() => void quickCapture.hide()}
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 p-3">
          <textarea
            ref={box}
            autoFocus
            rows={2}
            aria-label={t("inbox.capture.label")}
            aria-describedby="qc-hint"
            placeholder={t("quickCapture.placeholder")}
            value={text}
            maxLength={21000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            className={cn(inputClass, 'min-h-0 min-w-0 flex-1 resize-none border-transparent bg-secondary/50 py-3', dragging && 'border-foreground ring-2 ring-foreground/20')}
          />
          <span id="qc-hint" className="sr-only">{t("quickCapture.keyboardHint")}</span>
        </div>

        {(error || dragging) && (
          <p role={error ? 'alert' : undefined} className={cn('m-0 px-4 pb-2 text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>
            {error ?? t("inbox.capture.dropFiles")}
          </p>
        )}

        <footer className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label={t("quickCapture.addFile")}
              title={t("quickCapture.addFile")}
              disabled={busy}
              onClick={() => void pickFiles().then(addFiles).catch(() => {})}
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <Paperclip size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <span className="truncate text-xs text-muted-foreground">{t("quickCapture.enterToSave")}</span>
          </div>
          <button type="button" disabled={busy || !text.trim()} onClick={save} className="min-h-9 shrink-0 cursor-pointer rounded-full border-0 bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50">
            {t("quickCapture.saveToInbox")}
          </button>
        </footer>
      </main>
    </div>
  )
}