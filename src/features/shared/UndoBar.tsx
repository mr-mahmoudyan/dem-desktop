import { X } from 'lucide-react'
import { useEffect } from 'react'

/** Bottom status bar with Undo and Dismiss. Closes itself after 8 s. */
export function UndoBar(props: { message: string; onUndo?: () => void; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(props.onClose, 8000)
    return () => clearTimeout(t)
  }, [props.message]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div role="status" className="absolute inset-x-8 bottom-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sm">
      <span className="min-w-0 truncate">{props.message}</span>
      <span className="flex flex-none items-center gap-1">
        {props.onUndo && (
          <button type="button" onClick={props.onUndo} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-semibold">Undo</button>
        )}
        <button type="button" aria-label="Dismiss" onClick={props.onClose} className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground">
          <X size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}