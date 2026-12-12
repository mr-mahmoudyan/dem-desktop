import { inputClass } from '@/features/inbox/ui'

export function MonthDaySelect(props: { day: number; onChange: (day: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      Day of month
      <select
        aria-label="Day of month"
        value={props.day}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className={inputClass}
      >
        {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
          <option key={day} value={day}>{day}</option>
        ))}
      </select>
      <span className="text-xs">Uses the last day in shorter months.</span>
    </label>
  )
}
