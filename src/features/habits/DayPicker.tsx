import { DAY_INITIALS, DAY_LABELS, toggleDay } from '@/core/habits/logic'
import { cn } from '@/lib/utils'

export function DayPicker(props: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div role="group" aria-label="Days" className="flex gap-1.5">
      {DAY_LABELS.map((label, i) => {
        const on = props.days.includes(i)
        return (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-pressed={on}
            onClick={() => props.onChange(toggleDay(props.days, i))}
            className={cn(
              'size-10 cursor-pointer rounded-full border text-sm font-semibold',
              on ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground',
            )}
          >
            {DAY_INITIALS[i]}
          </button>
        )
      })}
    </div>
  )
}