import { useState } from 'react'
import { useLoaderData, useSearchParams } from 'react-router'
import { useTranslation } from '@/app/i18n'
import { nextAfterRemoval } from '@/core/next-actions/logic'
import { followUpLabel, groupWaiting, initials, waitingFor } from '@/core/waiting/logic'
import type { WaitingEdit, WaitingFilter, WaitingRow } from '@/core/waiting/types'
import { Segmented, inputClass, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { trashRepository } from '@/platform/trashRepository'
import { waitingRepository as repo } from '@/platform/waitingRepository'
import { WaitingDetail } from './WaitingDetail'
import type { waitingLoader } from './waitingRoute'

function Rows(props: { rows: WaitingRow[]; today: string; selectedId: string | null; onSelect: (id: string) => void }) {
  const { t, i18n } = useTranslation()
  return (
    <ul className="m-0 flex list-none flex-col border-t border-border p-0">
      {props.rows.map((r) => {
        const selected = r.taskId === props.selectedId
        const since = waitingFor(r.askedOn, props.today, t)
        return (
          <li key={r.taskId}>
            <button
              type="button"
              aria-current={selected ? 'true' : undefined}
              onClick={() => props.onSelect(r.taskId)}
              className={cn('flex min-h-16 w-full cursor-pointer items-center gap-3.5 border px-3.5 py-2 text-start', selected ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border bg-transparent')}
            >
              <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-full bg-muted text-xs font-semibold">{initials(r.person)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{r.what}</span>
                <span className="truncate text-xs text-muted-foreground">{[r.person, since].filter(Boolean).join(' · ')}</span>
              </span>
              <span className={cn('whitespace-nowrap text-xs', r.overdue ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{followUpLabel(r, props.today, i18n.language, t)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function WaitingPage() {
  const { t } = useTranslation()
  const { filter, rows, dueCount, today, projects, tasks } = useLoaderData<typeof waitingLoader>()
  const [, setSearchParams] = useSearchParams()
  const { run, error, busy, clearError } = useRun()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newWhat, setNewWhat] = useState('')
  const [newPerson, setNewPerson] = useState('')
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null)

  const selected = rows.find((r) => r.taskId === selectedId) ?? rows[0] ?? null
  const pickNext = (id: string) => setSelectedId(nextAfterRemoval(rows.map((r) => ({ id: r.taskId })), id))

  const save = (id: string, edit: WaitingEdit) => run(() => repo.update(id, edit, today))
  const received = async (r: WaitingRow) => { pickNext(r.taskId); await run(() => repo.markReceived(r.taskId, today)) }
  const reopen = async (r: WaitingRow) => { pickNext(r.taskId); await run(() => repo.reopen(r.taskId, today)) }
  const snooze = async (r: WaitingRow, days: number) => { await run(() => repo.snooze(r.taskId, days, today)) }
  const del = async (r: WaitingRow) => {
    pickNext(r.taskId)
    const res = await run(() => trashRepository.trashTask(r.taskId))
    if (res.ok) setUndo({ id: r.taskId, title: r.what })
  }
  const undoDelete = async () => {
    if (!undo) return
    await run(() => trashRepository.restore('task', undo.id))
    setSelectedId(undo.id)
    setUndo(null)
  }
  const add = async () => {
    if (!newWhat.trim() || !newPerson.trim()) return
    const res = await run(() => repo.create({ what: newWhat.trim(), person: newPerson.trim(), askedOn: today }, today))
    if (res.ok) { setNewWhat(''); setNewPerson(''); setAdding(false) }
  }

  const groups = filter === 'received' ? null : groupWaiting(rows)

  return (
    <main className="flex min-w-0 flex-1">
      <section aria-label={t("waiting.title")} className="relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3.5">
            <h1 className="m-0 text-[26px] font-semibold">{t("waiting.title")}</h1>
            <span className="text-[13px] text-muted-foreground">{t("waiting.dueHeading", { count: dueCount })}</span>
          </div>
          <button type="button" className={outlineButton} onClick={() => { setAdding((v) => !v); clearError() }} aria-expanded={adding}>+ {t("waiting.add")}</button>
        </div>

        {adding && (
          <form onSubmit={(e) => { e.preventDefault(); void add() }} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
              {t("waiting.whatAsked")}
              <input autoFocus type="text" value={newWhat} maxLength={1000} onChange={(e) => setNewWhat(e.target.value)} className={inputClass} />
            </label>
            <label className="flex min-w-[160px] flex-col gap-1.5 text-xs text-muted-foreground">
              {t("waiting.whoWaitingFor")}
              <input type="text" value={newPerson} maxLength={200} onChange={(e) => setNewPerson(e.target.value)} className={inputClass} />
            </label>
            <button type="submit" disabled={busy} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-60">{t("waiting.add")}</button>
          </form>
        )}

        <Segmented<WaitingFilter>
          label={t("common.filter")}
          value={filter}
          options={[
            { value: 'all', label: t("common.all") },
            { value: 'overdue', label: t("waiting.overdue") },
            { value: 'received', label: t("waiting.received") },
          ]}
          onChange={(v) => { setSelectedId(null); setSearchParams(v === 'all' ? {} : { filter: v }, { replace: true }) }}
        />

        {rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {filter === 'received' ? t("waiting.emptyReceived") : filter === 'overdue' ? t("waiting.emptyOverdue") : t("waiting.empty")}
          </p>
        ) : groups ? (
          <>
            {groups.now.length > 0 && (
              <section aria-label={t("waiting.followUpNow")} className="flex flex-col gap-1">
                <h2 className="m-0 text-sm font-semibold">{t("waiting.followUpNow")}</h2>
                <Rows rows={groups.now} today={today} selectedId={selected?.taskId ?? null} onSelect={setSelectedId} />
              </section>
            )}
            {groups.later.length > 0 && (
              <section aria-label={t("waiting.waiting")} className="flex flex-col gap-1">
                <h2 className="m-0 text-sm font-semibold">{t("waiting.waiting")}</h2>
                <Rows rows={groups.later} today={today} selectedId={selected?.taskId ?? null} onSelect={setSelectedId} />
              </section>
            )}
          </>
        ) : (
          <Rows rows={rows} today={today} selectedId={selected?.taskId ?? null} onSelect={setSelectedId} />
        )}

        {error && !selected && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
        {undo && <UndoBar message={t("waiting.trashUndoMessage")} onUndo={undoDelete} onClose={() => setUndo(null)} />}
      </section>

      {selected && (
        <WaitingDetail
          key={selected.taskId}
          row={selected}
          projects={projects}
          tasks={tasks}
          today={today}
          error={error}
          onSave={(edit) => save(selected.taskId, edit)}
          onReceived={() => received(selected)}
          onReopen={() => reopen(selected)}
          onSnooze={(d) => snooze(selected, d)}
          onDelete={() => del(selected)}
        />
      )}
    </main>
  )
}
