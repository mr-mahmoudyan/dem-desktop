import { Circle, Play } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import type { TaskRow } from '@/core/next-actions/types'
import { cn } from '@/lib/utils'
import { outlineButton } from '@/features/inbox/ui'

export function ListView(props: {
  rows: TaskRow[]
  selectedId: string | null
  onSelect: (id: string) => void
  onStart: (task: TaskRow) => void
  onFinish: (task: TaskRow) => void
}) {
  const ref = useRef<HTMLUListElement>(null)

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    if (!(e.target as HTMLElement).dataset.select) return
    const i = props.rows.findIndex((r) => r.id === props.selectedId)
    const next = props.rows[i + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    e.preventDefault()
    props.onSelect(next.id)
    ref.current?.querySelector<HTMLButtonElement>(`[data-select="${CSS.escape(next.id)}"]`)?.focus()
  }

  return (
    <ul ref={ref} onKeyDown={onKey} className="m-0 flex list-none flex-col border-t border-border p-0">
      {props.rows.map((t) => {
        const selected = t.id === props.selectedId
        return (
          <li
            key={t.id}
            className={cn(
              'flex min-h-[72px] items-center gap-2 border px-3.5 py-2',
              selected ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border',
            )}
          >
            <button
              type="button"
              data-select={t.id}
              aria-current={selected ? 'true' : undefined}
              onClick={() => props.onSelect(t.id)}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3.5 border-0 bg-transparent p-0 text-left"
            >
              <Circle size={22} strokeWidth={1.6} aria-hidden="true" className="flex-none text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{t.title}</span>
                {t.projectTitle && <span className="truncate text-xs text-muted-foreground">{t.projectTitle}</span>}
                {t.notes && <span className="truncate text-xs text-muted-foreground">{t.notes}</span>}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Start ${t.title}`}
              title="Start focus"
              onClick={() => props.onStart(t)}
              className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-border bg-card"
            >
              <Play size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button type="button" className={outlineButton} onClick={() => props.onFinish(t)} aria-label={`Finish ${t.title}`}>
              Finish
            </button>
          </li>
        )
      })}
    </ul>
  )
}