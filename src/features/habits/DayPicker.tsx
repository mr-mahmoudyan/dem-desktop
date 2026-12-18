import { useTranslation } from '@/app/i18n'
import { toggleDay } from '@/core/habits/logic'
import { cn } from '@/lib/utils'

const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

export function DayPicker(props: { days: number[]; onChange: (days: number[]) => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t("waiting.calendar.days")} className="flex gap-1.5">
      {WEEKDAY_KEYS.map((day, i) => {
        const on = props.days.includes(i)
        return (
          <button
            key={day}
            type="button"
            aria-label={t(`waiting.calendar.weekdays.short.${day}`)}
            aria-pressed={on}
            onClick={() => props.onChange(toggleDay(props.days, i))}
            className={cn(
              'size-10 cursor-pointer rounded-full border text-sm font-semibold',
              on ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground',
            )}
          >
            {t(`waiting.calendar.weekdays.initial.${day}`)}
          </button>
        )
      })}
    </div>
  )
}