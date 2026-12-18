import { Check } from 'lucide-react'
import { useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { useTranslation } from '@/app/i18n'
import { ROUTES } from '@/app/routes'
import {
  currentStreak, formatWeekRange, groupByRoutine, isScheduled,
} from '@/core/habits/logic'
import type { Habit, HabitEdit, NewHabit, StepInput } from '@/core/habits/types'
import { SectionLabel, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { habitsRepository as repo } from '@/platform/habitsRepository'
import { trashRepository } from '@/platform/trashRepository'
import { HabitAside } from './HabitAside'
import { NewHabitDialog } from './NewHabitDialog'
import { habitsLoader } from './habitsRoute'

const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

function formatWeekRangeLocalized(days: string[], locale: string): string {
  if (locale === 'en') return formatWeekRange(days)
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const start = new Date(`${days[0]}T12:00:00`)
  const end = new Date(`${days[days.length - 1]}T12:00:00`)
  return `${formatter.format(start)}–${formatter.format(end)}`
}

export function HabitsPage() {
  const { t } = useTranslation()
  const language = document.documentElement.lang || 'en'
  const { habits, today, week, selectedId } = useLoaderData<typeof habitsLoader>()
  const navigate = useNavigate()
  const { run, error, busy } = useRun()
  const [creating, setCreating] = useState(false)
  const [undo, setUndo] = useState<{ message: string; onUndo: () => void } | null>(null)

  const selected = habits.find((h) => h.id === selectedId) ?? null

  async function create(input: NewHabit) {
    const r = await run(() => repo.create(input))
    if (r.ok) {
      setCreating(false)
      navigate(`${ROUTES.habits}/${r.value.id}`)
    }
    return r.ok
  }

  async function trash(h: Habit) {
    const r = await run(() => repo.trash(h.id))
    if (r.ok) {
      setUndo({
        message: t("waiting.habits.movedToTrash", { title: h.title }),
        onUndo: () => {
          setUndo(null)
          void run(() => trashRepository.restore('habit', h.id))
        },
      })
    }
  }

  return (
    <main className="flex min-h-full min-w-0 flex-1">
      <section aria-label={t("waiting.habits.title")} className="relative flex min-w-0 flex-1 flex-col gap-5 px-8 py-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="m-0 text-[26px] font-semibold">{t("waiting.habits.title")}</h1>
            <p className="m-0 mt-0.5 text-sm text-muted-foreground">{formatWeekRangeLocalized(week, language)}</p>
          </div>
          <button type="button" className={outlineButton} onClick={() => setCreating(true)}>
            + {t("waiting.habits.newHabit")}
          </button>
        </div>

        {error && !creating && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}

        {habits.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {t("waiting.habits.empty")}
          </p>
        ) : (
          <>
            <div aria-hidden="true" className="flex justify-end gap-1.5 px-4 text-xs text-muted-foreground">
              {WEEKDAY_KEYS.map((day) => (
                <span key={day} className="w-10 text-center">{t(`waiting.calendar.weekdays.initial.${day}`)}</span>
              ))}
            </div>
            {groupByRoutine(habits).map((g) => (
              <div key={g.routine} className="flex flex-col gap-2.5">
                <SectionLabel>{t(`waiting.habits.routines.${g.routine}`)}</SectionLabel>
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {g.habits.map((h) => (
                    <li
                      key={h.id}
                      className={cn('flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5', h.id === selectedId ? 'border-foreground' : 'border-border')}
                    >
                      <button
                        type="button"
                        aria-current={h.id === selectedId ? 'true' : undefined}
                        onClick={() => navigate(`${ROUTES.habits}/${h.id}`)}
                        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center gap-0.5 border-0 bg-transparent p-0 text-start"
                      >
                        <span className="truncate font-semibold">{h.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {t("waiting.habits.stepsCount", { count: h.steps.length })} · {t("waiting.habits.streakDays", { count: currentStreak(h, today) })}
                        </span>
                      </button>
                      <div className="flex flex-none gap-1.5">
                        {week.map((iso, i) => {
                          const done = h.checks.includes(iso)
                          const scheduled = isScheduled(h, iso)
                          const future = iso > today
                          const dayKey = WEEKDAY_KEYS[i]
                          const label = t(`waiting.calendar.weekdays.short.${dayKey}`)
                          const state = done ? t("waiting.habits.done") : scheduled ? t("waiting.habits.notDone") : t("waiting.habits.notScheduled")
                          return (
                            <button
                              key={iso}
                              type="button"
                              aria-label={t("waiting.habits.dayState", { day: label, state })}
                              aria-pressed={done}
                              disabled={busy || future || (!scheduled && !done)}
                              onClick={() => void run(() => repo.check(h.id, iso, !done, today))}
                              className={cn(
                                'flex size-10 items-center justify-center rounded-full border',
                                done ? 'border-foreground bg-foreground text-background' : 'border-border bg-card',
                                future || (!scheduled && !done) ? 'cursor-default opacity-40' : 'cursor-pointer',
                              )}
                            >
                              {done && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                            </button>
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
        {undo && <UndoBar message={undo.message} onUndo={undo.onUndo} onClose={() => setUndo(null)} />}
      </section>

      {selected && (
        <HabitAside
          key={selected.id}
          habit={selected}
          today={today}
          busy={busy}
          onSave={(edit: HabitEdit) => void run(() => repo.update(selected.id, edit))}
          onSetSteps={async (steps: StepInput[]) => (await run(() => repo.setSteps(selected.id, steps))).ok}
          onTrash={() => void trash(selected)}
        />
      )}

      {creating && <NewHabitDialog error={error} onCreate={create} onClose={() => setCreating(false)} />}
    </main>
  )
}