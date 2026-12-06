import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Pill group with aria-pressed buttons (All/Text/..., Yes/No). */
export function Segmented<T extends string>(props: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={props.label} className="inline-flex gap-0.5 rounded-full bg-muted p-1">
      {props.options.map((o) => {
        const on = o.value === props.value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => props.onChange(o.value)}
            className={cn(
              'min-h-11 cursor-pointer rounded-full border px-3.5 text-sm',
              on ? 'border-border bg-card font-semibold' : 'border-transparent text-muted-foreground',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export const outlineButton =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-transparent px-4 text-sm disabled:cursor-default disabled:opacity-50'

export const inputClass =
  'min-h-11 w-full rounded-[10px] border border-border bg-card px-3.5 text-sm placeholder:text-muted-foreground'

export function Field(props: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="text-xs text-muted-foreground">
        {props.label}
      </label>
      {props.children}
      {props.error && (
        <p id={`${props.id}-error`} role="alert" className="text-xs text-destructive">
          {props.error}
        </p>
      )}
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="m-0 text-xs font-normal uppercase tracking-[0.12em] text-muted-foreground">{children}</h3>
}