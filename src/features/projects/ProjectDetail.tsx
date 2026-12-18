import { Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { nextTaskId, statusActions } from '@/core/projects/logic'
import type { ProjectDetail as Detail, ProjectEdit, ProjectStatus, ProjectTask } from '@/core/projects/types'
import { formatHm } from '@/core/time'
import { SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { cn } from '@/lib/utils'

export function ProjectDetail(props: {
  detail: Detail
  busy: boolean
  onSave: (edit: ProjectEdit) => void
  onStart: () => void
  onStartTask: (task: ProjectTask) => void
  onToggle: (task: ProjectTask) => void
  onAddTask: (title: string) => Promise<boolean>
  onSetStatus: (status: ProjectStatus) => void
  onTrash: () => void
}) {
  const { t } = useTranslation()
  const d = props.detail
  const [title, setTitle] = useState(d.title)
  const [outcome, setOutcome] = useState(d.outcome)
  const [newTask, setNewTask] = useState('')
  const nextId = nextTaskId(d.tasks)

  // Saves on blur. An empty name is not allowed, so it snaps back.
  const commit = () => {
    const t = title.trim()
    const o = outcome.trim()
    if (!t) return setTitle(d.title)
    if (t === d.title && o === d.outcome) return
    props.onSave({ title: t, outcome: o })
  }

  const submitTask = async () => {
    const t = newTask.trim()
    if (!t) return
    if (await props.onAddTask(t)) setNewTask('')
  }

  return (
    <section aria-label={t("projects.details.panelLabel")} className="flex min-w-0 max-w-[820px] flex-1 flex-col gap-7 px-12 py-8">
      <div className="flex items-center justify-between gap-4">
        <input
          aria-label={t("projects.details.name")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="m-0 min-h-11 min-w-0 flex-1 rounded-[10px] border border-transparent bg-transparent px-2 text-2xl font-semibold hover:border-border focus:border-border"
        />
        <button
          type="button"
          onClick={props.onStart}
          className="inline-flex min-h-12 flex-none cursor-pointer items-center gap-2.5 rounded-full border-0 bg-foreground px-7 text-[15px] font-semibold text-background"
        >
          <Play size={16} strokeWidth={1.8} aria-hidden="true" />
          {t("projects.details.startFocus")}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="project-outcome" className="m-0 text-xs font-normal uppercase tracking-[0.12em] text-muted-foreground">
          {t("projects.details.desiredOutcome")}
        </label>
        <textarea
          id="project-outcome"
          rows={2}
          placeholder={t("projects.details.outcomePlaceholder")}
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          onBlur={commit}
          className={cn(inputClass, 'resize-none py-3')}
        />
      </div>

      <div className="flex gap-10">
        <Stat label={t("projects.details.timeFocused")} value={formatHm(d.focusedMs)} />
        <Stat label={t("projects.details.thisWeek")} value={formatHm(d.weekMs)} />
      </div>

      <div className="flex flex-col gap-2">
        <SectionLabel>{t("projects.details.subtasks")}</SectionLabel>
        {d.tasks.length > 0 && (
          <ul className="m-0 flex list-none flex-col border-t border-border p-0">
            {d.tasks.map((task) => (
              <li key={task.id} className="flex items-center gap-2 border-b border-border px-2 py-0.5">
                <label className="flex size-11 flex-none cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    aria-label={t("projects.details.completeTask", { title: task.title })}
                    checked={task.done}
                    disabled={props.busy}
                    onChange={() => props.onToggle(task)}
                    className="size-5 accent-foreground"
                  />
                </label>
                <span className={cn('min-w-0 flex-1', task.id === nextId ? 'font-medium' : 'font-normal')}>
                  {task.title}
                  {task.id === nextId && (
                    <span className="ms-2 rounded-full border border-foreground px-2 py-0.5 text-xs font-semibold">{t("projects.details.next")}</span>
                  )}
                </span>
                <span className="flex-none text-[13px] text-muted-foreground">{formatHm(task.focusedMs)}</span>
                <button
                  type="button"
                  aria-label={t("projects.details.startTaskFocus", { title: task.title })}
                  onClick={() => props.onStartTask(task)}
                  className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-border bg-card"
                >
                  <Play size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          type="text"
          aria-label={t("projects.details.addSubtask")}
          placeholder={t("projects.details.addSubtaskPlaceholder")}
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void submitTask()}
          className={cn(inputClass, 'mt-1.5 border-dashed bg-transparent')}
        />
      </div>

      <div className="mt-auto flex flex-wrap gap-3 border-t border-border pt-6">
        {statusActions(d.status).map((a) => (
          <button key={a.to} type="button" disabled={props.busy} className={outlineButton} onClick={() => props.onSetStatus(a.to)}>
            {t(`projects.actions.${d.status === 'active' ? a.to === 'someday' ? 'putOnHold' : 'markDone' : d.status === 'someday' ? a.to === 'active' ? 'makeActive' : 'markDone' : 'reopen'}`)}
          </button>
        ))}
        <button type="button" disabled={props.busy} className={outlineButton} onClick={props.onTrash}>
          {t("projects.actions.moveToTrash")}
        </button>
      </div>
    </section>
  )
}

function Stat(props: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{props.label}</span>
      <span className="text-xl font-semibold">{props.value}</span>
    </div>
  )
}