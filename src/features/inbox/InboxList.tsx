import { AlignLeft, File as FileIcon, Image as ImageIcon, Mic, type LucideIcon } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { capturedLabel, kindLabel } from '@/core/inbox/logic'
import type { InboxItem, InboxKind } from '@/core/inbox/types'
import { cn } from '@/lib/utils'

const ICONS: Record<InboxKind, LucideIcon> = { text: AlignLeft, voice: Mic, image: ImageIcon, file: FileIcon }

export function InboxList(props: {
  items: InboxItem[]
  selectedId: string | null
  now: number
  onSelect: (id: string) => void
}) {
  const listRef = useRef<HTMLUListElement>(null)

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const i = props.items.findIndex((x) => x.id === props.selectedId)
    const next = props.items[i + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    e.preventDefault()
    props.onSelect(next.id)
    listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${CSS.escape(next.id)}"]`)?.focus()
  }

  return (
    <ul ref={listRef} onKeyDown={onKey} className="m-0 flex list-none flex-col border-t border-border p-0">
      {props.items.map((item) => {
        const Icon = ICONS[item.kind]
        const selected = item.id === props.selectedId
        return (
          <li key={item.id}>
            <button
              type="button"
              data-id={item.id}
              aria-current={selected ? 'true' : undefined}
              onClick={() => props.onSelect(item.id)}
              className={cn(
                'flex min-h-16 w-full cursor-pointer items-center gap-3.5 border px-3.5 py-2 text-start',
                selected
                  ? 'rounded-xl border-foreground bg-card'
                  : 'rounded-none border-transparent border-b-border bg-transparent',
              )}
            >
              <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-muted">
                <Icon size={20} strokeWidth={1.8} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{item.title}</span>
                <span className="text-xs text-muted-foreground">{capturedLabel(item.capturedAt, props.now)}</span>
              </span>
              <span className="whitespace-nowrap text-xs text-muted-foreground">{kindLabel(item)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}