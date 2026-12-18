import { SelectField } from '@/components/ui/select'
import { useTranslation } from '@/app/i18n'

export function MonthDaySelect(props: { day: number; onChange: (day: number) => void }) {
  const { t } = useTranslation()
  return (
    <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      {t("waiting.habits.dayOfMonth")}
      <SelectField
        aria-label={t("waiting.habits.dayOfMonth")}
        value={String(props.day)}
        onValueChange={(value) => props.onChange(Number(value))}
        options={Array.from({ length: 31 }, (_, i) => {
          const day = i + 1
          return { value: String(day), label: day }
        })}
      />
      <span className="text-xs">{t("waiting.habits.shortMonthHint")}</span>
    </label>
  )
}
