import { Paperclip } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { SectionLabel, inputClass } from './ui'

export function CaptureBar(props: {
  busy: boolean
  dragging: boolean
  error: string | null
  onText: (text: string) => void
  onPickFiles: () => void
}) {
  const [text, setText] = useState('')

  const submit = () => {
    const t = text.trim()
    if (!t || props.busy) return
    props.onText(t)
    setText('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <SectionLabel>Capture</SectionLabel>
      <div className="flex items-center gap-2">
        <input
          type="text"
          aria-label="Capture anything"
          aria-describedby={props.error ? 'capture-error' : undefined}
          placeholder="Capture anything, then press Enter"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          maxLength={1000}
          className={cn(inputClass, 'min-h-12 flex-1', props.dragging && 'border-foreground ring-2 ring-foreground/20')}
        />
        <button
          type="button"
          aria-label="Add file from device"
          title="Add file from device"
          onClick={props.onPickFiles}
          className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-xl border border-border bg-card"
        >
          <Paperclip size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      {props.dragging && <p className="m-0 text-xs text-muted-foreground">Drop files to add them to your inbox</p>}
      {props.error && (
        <p id="capture-error" role="alert" className="m-0 text-xs text-destructive">
          {props.error}
        </p>
      )}
    </div>
  )
}