import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  REPEAT_OPTIONS, ROUTINES, completion, daysFor, longestStreak, minutesText, monthGrid, parseMinutes, repeatKind, toStepInputs,
  type RepeatKind,
} from '@/core/habits/logic'
import type { Habit, HabitEdit, Routine, StepInput } from '@/core/habits/types'
import { SelectField } from '@/components/ui/select'
import { SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { cn } from '@/lib/utils'
import { DayPicker } from './DayPicker'
import { MonthDaySelect } from './MonthDaySelect'
import { ToggleSwitch } from '@/components/toggle-switch'

const CELL: Record<string, string> = {
  done: 'bg-foreground',
  missed: 'bg-border',
  off: 'bg-border/40',
  future: 'border border-border',
}

export function HabitAside(props: {
  habit: Habit
  today: string
  busy: boolean
  onSave: (edit: HabitEdit) => void
  onSetSteps: (steps: StepInput[]) => Promise<boolean>
  onTrash: () => void
}) {
  const h = props.habit
  const [title, setTitle] = useState(h.title)
  const [customOpen, setCustomOpen] = useState(false)
  const [monthlyOpen, setMonthlyOpen] = useState(h.frequency === 'monthly')
  const [monthDay, setMonthDay] = useState(h.monthDay ?? new Date().getDate())
  const [adding, setAdding] = useState(false)
  const [stepTitle, setStepTitle] = useState('')
  const [stepTime, setStepTime] = useState('')
  const [stepError, setStepError] = useState<string | null>(null)

  useEffect(() => {
    setMonthlyOpen(h.frequency === 'monthly')
    setMonthDay(h.monthDay ?? new Date().getDate())
  }, [h.frequency, h.monthDay])

  const kind = repeatKind(h.days, h.frequency)
  const edit = (patch: Partial<HabitEdit>) =>
    props.onSave({ title: h.title, routine: h.routine, frequency: h.frequency, days: h.days, monthDay: h.monthDay, reminder: h.reminder, ...patch })

  const commitTitle = () => {
    const t = title.trim()
    if (!t) return setTitle(h.title)
    if (t !== h.title) edit({ title: t })
  }

  async function addStep() {
    const name = stepTitle.trim()
    if (!name) return
    const minutes = parseMinutes(stepTime)
    if (minutes === undefined) return setStepError('Write the time in minutes, for example 10')
    if (await props.onSetSteps([...toStepInputs(h.steps), { title: name, minutes }])) {
      setStepTitle('')
      setStepTime('')
      setStepError(null)
      setAdding(false)
    }
  }

  const longest = longestStreak(h, props.today)
  const percent = completion(h, props.today)

  return (
    <aside aria-label="Habit details" className="flex w-[360px] flex-none flex-col gap-6 border-l border-border px-6 py-8">
      <input
        aria-label="Habit name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="m-0 min-h-11 w-full rounded-[10px] border border-transparent bg-transparent px-2 text-xl font-semibold hover:border-border focus:border-border"
      />

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Repeat
          <SelectField
            aria-label="Repeat"
            value={customOpen ? 'custom' : kind}
            onValueChange={(value) => {
              const k = value as RepeatKind
              setCustomOpen(k === 'custom')
              setMonthlyOpen(k === 'monthly')
              if (k === 'monthly') {
                edit({ frequency: 'monthly', monthDay })
              } else if (k !== 'custom') {
                edit({ frequency: 'weekly', days: daysFor(k), monthDay: null })
              } else {
                edit({ frequency: 'weekly' })
              }
            }}
            options={REPEAT_OPTIONS.map((r) => ({ value: r.value, label: r.label }))}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Routine
          <SelectField
            aria-label="Routine"
            value={h.routine}
            onValueChange={(value) => edit({ routine: value as Routine })}
            options={ROUTINES.map((r) => ({ value: r.value, label: r.label }))}
          />
        </label>
      </div>
      {monthlyOpen ? (
        <MonthDaySelect day={monthDay} onChange={(day) => {
          setMonthDay(day)
          edit({ monthDay: day })
        }} />
      ) : (kind === 'custom' || customOpen) && <DayPicker days={h.days} onChange={(days) => edit({ days })} />}

      <div className="flex flex-col gap-2">
        <SectionLabel>Steps, in order</SectionLabel>
        {h.steps.length > 0 && (
          <ol className="m-0 flex list-none flex-col border-t border-border p-0">
            {h.steps.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 border-b border-border py-1">
                <span aria-hidden="true" className="w-5 text-center text-sm text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">{s.title}</span>
                <span className="flex-none text-[13px] text-muted-foreground">{minutesText(s.minutes)}</span>
                <button
                  type="button"
                  aria-label={`Remove step ${s.title}`}
                  disabled={props.busy}
                  onClick={() => void props.onSetSteps(toStepInputs(h.steps.filter((x) => x.id !== s.id)))}
                  className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent"
                >
                  <X size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {adding ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                autoFocus
                aria-label="New step name"
                placeholder="Step name"
                value={stepTitle}
                onChange={(e) => setStepTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void addStep()
                  if (e.key === 'Escape') setAdding(false)
                }}
                className={cn(inputClass, 'min-w-0 flex-1')}
              />
              <input
                aria-label="New step time"
                placeholder="min"
                value={stepTime}
                onChange={(e) => setStepTime(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void addStep()}
                className={cn(inputClass, 'w-20 flex-none')}
              />
            </div>
            {stepError && <p role="alert" className="m-0 text-xs text-destructive">{stepError}</p>}
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={cn(inputClass, 'cursor-pointer border-dashed bg-transparent text-left text-muted-foreground')}>
            + Add step
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="font-medium">Reminder</div>
          <div className="text-xs text-muted-foreground">Gentle nudge at the usual time</div>
        </div>
        <ToggleSwitch label="Reminder" checked={h.reminder} onChange={(reminder) => edit({ reminder })} />
      </div>

      <div className="flex gap-10">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Longest streak</span>
          <span className="text-xl font-semibold">{longest} {longest === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Completion</span>
          <span className="text-xl font-semibold">{percent === null ? '—' : `${percent}%`}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <SectionLabel>This month</SectionLabel>
        <div role="img" aria-label="This month, one square per day" className="grid grid-cols-7 gap-1.5">
          {monthGrid(h, props.today).map((c, i) =>
            c.iso === null ? <span key={i} /> : <span key={c.iso} data-state={c.state} className={cn('aspect-square rounded-md', CELL[c.state])} />,
          )}
        </div>
      </div>

      <div className="mt-auto border-t border-border pt-6">
        <button type="button" disabled={props.busy} className={outlineButton} onClick={props.onTrash}>
          Move to Trash
        </button>
      </div>
    </aside>
  )
}