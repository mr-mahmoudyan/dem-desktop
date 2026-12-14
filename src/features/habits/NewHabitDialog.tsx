import { X } from 'lucide-react'
import { useState } from 'react'
import { REPEAT_OPTIONS, ROUTINES, daysFor, parseMinutes, repeatKind, stepsSummary, type RepeatKind } from '@/core/habits/logic'
import type { Frequency, NewHabit, Routine } from '@/core/habits/types'
import { Field, inputClass, outlineButton } from '@/features/inbox/ui'
import { cn } from '@/lib/utils'
import { DayPicker } from './DayPicker'
import { MonthDaySelect } from './MonthDaySelect'
import { ToggleSwitch } from '@/components/toggle-switch'

interface Row {
  title: string
  time: string
}

export function NewHabitDialog(props: { error: string | null; onCreate: (input: NewHabit) => Promise<boolean>; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [routine, setRoutine] = useState<Routine>('anytime')
  const [frequency, setFrequency] = useState<Frequency>('weekly')
  const [days, setDays] = useState<number[]>(daysFor('every'))
  const [monthDay, setMonthDay] = useState(new Date().getDate())
  const [reminder, setReminder] = useState(false)
  const [rows, setRows] = useState<Row[]>([{ title: '', time: '' }])
  const [problem, setProblem] = useState<string | null>(null)

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  // For the footer: only steps with a name count, and times that do not parse count as none.
  const named = rows.filter((r) => r.title.trim())
  const summary = stepsSummary(named.map((r) => ({ minutes: parseMinutes(r.time) ?? null })))

  async function submit() {
    const name = title.trim()
    if (!name) return setProblem('Write a name first')
    const steps: NewHabit['steps'] = []
    for (const [i, r] of rows.entries()) {
      if (!r.title.trim()) continue
      const minutes = parseMinutes(r.time)
      if (minutes === undefined) return setProblem(`Step ${i + 1}: write the time in minutes, for example 10`)
      steps.push({ title: r.title.trim(), minutes })
    }
    setProblem(null)
    await props.onCreate({ title: name, routine, frequency, days, monthDay: frequency === 'monthly' ? monthDay : null, reminder, steps })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-6"
      onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}
      onKeyDown={(e) => e.key === 'Escape' && props.onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-habit-title"
        className="flex max-h-full w-[560px] max-w-full flex-col gap-5 overflow-auto rounded-2xl border border-border bg-background p-7"
      >
        <div>
          <h2 id="new-habit-title" className="m-0 text-xl font-semibold">New habit</h2>
          <p className="m-0 mt-1 text-sm text-muted-foreground">Steps are done in order. A habit can have one step or many.</p>
        </div>

        <Field label="Habit name" id="habit-name">
          <input id="habit-name" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Routine" id="habit-routine">
            <select id="habit-routine" value={routine} onChange={(e) => setRoutine(e.target.value as Routine)} className={inputClass}>
              {ROUTINES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
          <Field label="Repeat" id="habit-repeat">
            <select
              id="habit-repeat"
              value={repeatKind(days, frequency)}
              onChange={(e) => {
                const kind = e.target.value as RepeatKind
                setFrequency(kind === 'monthly' ? 'monthly' : 'weekly')
                if (kind !== 'custom' && kind !== 'monthly') setDays(daysFor(kind))
              }}
              className={inputClass}
            >
              {REPEAT_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
        </div>

        {frequency === 'monthly' ? <MonthDaySelect day={monthDay} onChange={setMonthDay} /> : <DayPicker days={days} onChange={setDays} />}

        <div className="flex flex-col gap-2">
          <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Steps</span>
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <span aria-hidden="true" className="w-5 text-center text-sm text-muted-foreground">{i + 1}</span>
              <input aria-label={`Step ${i + 1} name`} placeholder="Step name" value={r.title} onChange={(e) => setRow(i, { title: e.target.value })} className={cn(inputClass, 'flex-1')} />
              <input aria-label={`Step ${i + 1} time`} placeholder="min" value={r.time} onChange={(e) => setRow(i, { time: e.target.value })} className={cn(inputClass, 'w-24 flex-none')} />
              <button
                type="button"
                aria-label={`Remove step ${i + 1}`}
                onClick={() => setRows((rs) => (rs.length === 1 ? [{ title: '', time: '' }] : rs.filter((_, j) => j !== i)))}
                className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent"
              >
                <X size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button type="button" className={cn(inputClass, 'cursor-pointer border-dashed bg-transparent text-left text-muted-foreground')} onClick={() => setRows((rs) => [...rs, { title: '', time: '' }])}>
            + Add step
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-medium">Reminder</div>
            <div className="text-xs text-muted-foreground">Gentle nudge at the usual time</div>
          </div>
          <ToggleSwitch label="Reminder" checked={reminder} onChange={setReminder} />
        </div>

        {(problem || props.error) && (
          <p role="alert" className="m-0 text-sm text-destructive">{problem ?? props.error}</p>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
          <span className="text-sm text-muted-foreground">{summary}</span>
          <div className="flex gap-3">
            <button type="button" className={outlineButton} onClick={props.onClose}>Cancel</button>
            <button
              type="button"
              onClick={() => void submit()}
              className="min-h-12 cursor-pointer rounded-full border-0 bg-foreground px-6 text-[15px] font-semibold text-background"
            >
              Create habit
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}