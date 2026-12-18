import { Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { SelectField } from '@/components/ui/select'
import { parseDue } from '@/core/inbox/form'
import { CHANNELS, SNOOZE_CHOICES, initials, todayIso } from '@/core/waiting/logic'
import type { Channel, FollowUp, WaitingEdit, WaitingRow } from '@/core/waiting/types'
import { Field, SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { errorMessage } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { waitingRepository as repo } from '@/platform/waitingRepository'
import type { Option } from './waitingRoute'

type FieldKey = 'what' | 'person' | 'followUp' | 'asked'
const SNOOZE_LABEL_KEYS = {
  1: 'waiting.snoozeChoices.1',
  3: 'waiting.snoozeChoices.3',
  7: 'waiting.snoozeChoices.7',
} as const

/** Render with key={row.taskId}. Saves when a field loses focus. */
export function WaitingDetail(props: {
  row: WaitingRow
  projects: Option[]
  tasks: Option[]
  today: string
  error: string | null
  onSave: (edit: WaitingEdit) => void
  onReceived: () => void
  onReopen: () => void
  onSnooze: (days: number) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const { row } = props
  const received = row.receivedAt != null
  const [what, setWhat] = useState(row.what)
  const [person, setPerson] = useState(row.person)
  const [channel, setChannel] = useState<Channel | ''>(row.channel ?? '')
  const [followUp, setFollowUp] = useState(row.followUpOn ?? '')
  const [asked, setAsked] = useState(row.askedOn ?? '')
  const [projectId, setProjectId] = useState(row.projectId ?? '')
  const [blocks, setBlocks] = useState(row.blocksTaskId ?? '')
  const [note, setNote] = useState(row.notes)
  const [fieldError, setFieldError] = useState<{ field: FieldKey; message: string } | null>(null)
  const [snoozing, setSnoozing] = useState(false)
  // last edit handed to onSave: stops a second blur re-saving the same values before the reload lands
  const lastSaved = useRef<WaitingEdit | null>(null)
  useEffect(() => { if (props.error) lastSaved.current = null }, [props.error]) // a failed save may be retried

  const err = (f: FieldKey) => (fieldError?.field === f ? fieldError.message : undefined)
  const dateHint = t("waiting.dateHint")

  const commit = (over: Partial<{ channel: Channel | ''; projectId: string; blocks: string }> = {}) => {
    const fu = parseDue(followUp, new Date())
    if (!fu.ok) return setFieldError({ field: 'followUp', message: dateHint })
    const as = parseDue(asked, new Date())
    if (!as.ok) return setFieldError({ field: 'asked', message: dateHint })
    if (!what.trim()) return setFieldError({ field: 'what', message: t("waiting.whatAsked") })
    if (!person.trim()) return setFieldError({ field: 'person', message: t("waiting.whoWaitingFor") })
    setFieldError(null)
    const edit: WaitingEdit = {
      what: what.trim(),
      person: person.trim(),
      channel: ((over.channel ?? channel) || null) as Channel | null,
      askedOn: as.value ?? null,
      followUpOn: fu.value ?? null,
      projectId: (over.projectId ?? projectId) || null,
      blocksTaskId: (over.blocks ?? blocks) || null,
      note,
    }
    setFollowUp(edit.followUpOn ?? '')
    setAsked(edit.askedOn ?? '')
    const base: WaitingEdit = lastSaved.current ?? {
      what: row.what, person: row.person, channel: row.channel, askedOn: row.askedOn, followUpOn: row.followUpOn,
      projectId: row.projectId, blocksTaskId: row.blocksTaskId, note: row.notes,
    }
    const same = (Object.keys(edit) as (keyof WaitingEdit)[]).every((k) => edit[k] === base[k])
    if (!same) {
      lastSaved.current = edit
      props.onSave(edit)
    }
  }

  // ---- follow-up log
  const [log, setLog] = useState<FollowUp[]>([])
  const [logError, setLogError] = useState<string | null>(null)
  const [logging, setLogging] = useState(false)
  const [logText, setLogText] = useState('')
  const reload = useCallback(async () => setLog(await repo.followUps(row.taskId)), [row.taskId])
  useEffect(() => {
    let alive = true
    repo.followUps(row.taskId).then((l) => alive && setLog(l)).catch((e) => alive && setLogError(errorMessage(e)))
    return () => { alive = false }
  }, [row.taskId])

  const addLog = async () => {
    const t = logText.trim()
    if (!t) return
    try {
      setLogError(null)
      await repo.logFollowUp(row.taskId, t, todayIso(Date.now()))
      setLogText('')
      setLogging(false)
      await reload()
    } catch (e) {
      setLogError(errorMessage(e))
    }
  }
  const removeLog = async (id: string) => {
    try { await repo.deleteFollowUp(id); await reload() } catch (e) { setLogError(errorMessage(e)) }
  }

  return (
    <aside aria-label={t("waiting.details")} className="flex w-[400px] flex-none flex-col gap-[18px] overflow-y-auto border-s border-border bg-card p-6">
      <Field id="w-what" label={t("waiting.whatAskedLabel")} error={err('what')}>
        <input id="w-what" type="text" value={what} maxLength={1000} onChange={(e) => setWhat(e.target.value)} onBlur={() => commit()} aria-invalid={!!err('what')} className={cn(inputClass, 'font-semibold')} />
      </Field>

      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-muted text-sm font-semibold">{initials(person)}</span>
        <div className="min-w-0 flex-1">
          <Field id="w-person" label={t("navigation.waiting")} error={err('person')}>
            <input id="w-person" type="text" value={person} maxLength={200} onChange={(e) => setPerson(e.target.value)} onBlur={() => commit()} aria-invalid={!!err('person')} className={inputClass} />
          </Field>
        </div>
      </div>

      <Field id="w-channel" label={t("waiting.channel")}>
        <SelectField
          id="w-channel"
          value={channel}
          placeholder={t("waiting.noPreference")}
          onValueChange={(value) => {
            const next = value as Channel | ''
            setChannel(next)
            commit({ channel: next })
          }}
          options={CHANNELS.map((c) => ({ value: c.value, label: t(`waiting.channels.${c.value}`) }))}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="w-follow" label={t("waiting.followUpOn")} error={err('followUp')}>
          <input id="w-follow" type="text" placeholder={t("waiting.datePlaceholder")} value={followUp} onChange={(e) => setFollowUp(e.target.value)} onBlur={() => commit()} aria-invalid={!!err('followUp')} className={inputClass} />
        </Field>
        <Field id="w-asked" label={t("waiting.askedOn")} error={err('asked')}>
          <input id="w-asked" type="text" placeholder={t("waiting.askedDatePlaceholder")} value={asked} onChange={(e) => setAsked(e.target.value)} onBlur={() => commit()} aria-invalid={!!err('asked')} className={inputClass} />
        </Field>
      </div>

      <Field id="w-project" label={t("pomodoro.project")}>
        <SelectField
          id="w-project"
          value={projectId}
          placeholder={t("pomodoro.noProject")}
          onValueChange={(value) => { setProjectId(value); commit({ projectId: value }) }}
          options={props.projects.map((p) => ({ value: p.id, label: p.name }))}
        />
      </Field>

      <Field id="w-blocks" label={t("waiting.blocksThisTask")}>
        <SelectField
          id="w-blocks"
          value={blocks}
          placeholder={t("waiting.nothing")}
          onValueChange={(value) => { setBlocks(value); commit({ blocks: value }) }}
          options={props.tasks.map((t) => ({ value: t.id, label: t.name }))}
        />
      </Field>

      <Field id="w-note" label={t("waiting.note")}>
        <textarea id="w-note" rows={3} value={note} maxLength={20000} onChange={(e) => setNote(e.target.value)} onBlur={() => commit()} placeholder={t("waiting.notePlaceholder")} className={cn(inputClass, 'resize-none py-3')} />
      </Field>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <SectionLabel>{t("waiting.followUps")}</SectionLabel>
          {!received && !logging && (
            <button type="button" onClick={() => setLogging(true)} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 text-sm font-semibold">+ {t("waiting.logFollowUp")}</button>
          )}
        </div>
        {logging && (
          <div className="flex gap-2">
            <input
              type="text"
              aria-label={t("waiting.whatHappened")}
              placeholder={t("waiting.whatHappenedPlaceholder")}
              value={logText}
              maxLength={500}
              autoFocus
              onChange={(e) => setLogText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void addLog() } }}
              className={inputClass}
            />
            <button type="button" className={outlineButton} onClick={() => void addLog()}>{t("common.save")}</button>
          </div>
        )}
        <ul className="m-0 flex list-none flex-col p-0">
          {log.map((f) => (
            <li key={f.id} className="flex min-h-11 items-center gap-2 border-b border-border py-1.5 text-sm">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.note}</span>
              <span className="flex-none text-xs text-muted-foreground">{f.happenedOn}</span>
              <button type="button" aria-label={t("waiting.removeFollowUp", { note: f.note })} onClick={() => void removeLog(f.id)} className="flex size-9 flex-none cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground">
                <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {logError && <p role="alert" className="m-0 text-xs text-destructive">{logError}</p>}
      </div>

      {props.error && <p role="alert" className="m-0 text-sm text-destructive">{props.error}</p>}

      <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3.5">
        {received ? (
          <button type="button" onClick={props.onReopen} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">{t("waiting.backToWaiting")}</button>
        ) : (
          <div className="flex gap-2.5">
            <button type="button" onClick={props.onReceived} className="min-h-11 flex-1 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">{t("waiting.markReceived")}</button>
            <button type="button" aria-expanded={snoozing} onClick={() => setSnoozing((v) => !v)} className={cn(outlineButton, 'flex-1 justify-center')}>{t("waiting.snooze")}</button>
          </div>
        )}
        {snoozing && !received && (
          <div role="group" aria-label={t("waiting.snoozeUntil")} className="flex gap-2">
            {SNOOZE_CHOICES.map((s) => (
              <button key={s.days} type="button" className={cn(outlineButton, 'flex-1 justify-center')} onClick={() => { setSnoozing(false); props.onSnooze(s.days) }}>{t(SNOOZE_LABEL_KEYS[s.days as keyof typeof SNOOZE_LABEL_KEYS])}</button>
            ))}
          </div>
        )}
        <button type="button" onClick={props.onDelete} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 border-0 bg-transparent text-sm text-muted-foreground">
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
          {t("common.delete")}
        </button>
      </div>
    </aside>
  )
}