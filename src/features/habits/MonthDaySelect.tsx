import { SelectField } from '@/components/ui/select'

export function MonthDaySelect(props: { day: number; onChange: (day: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      Day of month
      <SelectField
        aria-label="Day of month"
        value={String(props.day)}
        onValueChange={(value) => props.onChange(Number(value))}
        options={Array.from({ length: 31 }, (_, i) => {
          const day = i + 1
          return { value: String(day), label: day }
        })}
      />
      <span className="text-xs">Uses the last day in shorter months.</span>
    </label>
  )
}
