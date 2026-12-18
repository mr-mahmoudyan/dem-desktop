import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from '@/app/i18n'
import { clockLabel, finishedAtLabel, formatFocus, formatMinutes, groupDone } from '@/core/next-actions/logic'
import type { TaskRow } from '@/core/next-actions/types'
import { cn } from '@/lib/utils'
import { SectionLabel, outlineButton } from '@/features/inbox/ui'

export function DoneView(props: {
  rows: TaskRow[]
  now: number
  selectedId: string | null
  onSelect: (id: string) => void
  onReopen: (task: TaskRow) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-5">
      {groupDone(props.rows, props.now).map((g) => (
        <section key={g.key} aria-label={g.label} className="flex flex-col gap-1">
          <h3 className="m-0 flex items-baseline gap-2 text-sm font-semibold">
            {g.label}
            <span className="text-xs font-normal text-muted-foreground">{g.rows.length} · {formatFocus(g.focusedMs)}</span>
          </h3>
          <ul className="m-0 flex list-none flex-col border-t border-border p-0">
            {g.rows.map((task) => {
              const selected = task.id === props.selectedId
              return (
                <li key={task.id} className={cn('flex min-h-[64px] items-center gap-2 border px-3.5 py-2', selected ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border')}>
                  <button type="button" aria-current={selected ? 'true' : undefined} onClick={() => props.onSelect(task.id)} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3.5 border-0 bg-transparent p-0 text-start">
                    <CheckCircle2 size={22} strokeWidth={1.6} aria-hidden="true" className="flex-none text-muted-foreground" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{task.title}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {[task.projectTitle, t("nextActions.focusedSummary", { time: formatFocus(task.focusedMs) })].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {task.completedAt != null && <span className="text-xs text-muted-foreground">{clockLabel(task.completedAt)}</span>}
                  </button>
                  <button type="button" className={outlineButton} aria-label={t("nextActions.reopenTask", { title: task.title })} onClick={() => props.onReopen(task)}>{t("nextActions.details.reopen")}</button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function DoneDetail(props: { task: TaskRow; onReopen: () => void; onGoToProject: () => void }) {
  const { t } = useTranslation()
  const { task } = props
  const Row = ({ k, v }: { k: string; v: string }) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  )
  return (
    <aside aria-label={t("nextActions.finishedPanel")} className="flex w-[400px] flex-none flex-col gap-[18px] border-s border-border bg-card p-6">
      <div className="flex flex-col gap-1">
        <SectionLabel>{t("nextActions.finishedLabel")}</SectionLabel>
        <h2 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{task.title}</h2>
        {task.projectTitle && <span className="text-sm text-muted-foreground">{task.projectTitle}</span>}
      </div>
      <div className="flex flex-col">
        {task.completedAt != null && <Row k={t("nextActions.finishedLabel")} v={finishedAtLabel(task.completedAt)} />}
        <Row k={t("projects.details.timeFocused")} v={task.focusedMs > 0 ? formatFocus(task.focusedMs) : t("nextActions.zeroFocus")} />
        <Row k={t("nextActions.sessions")} v={String(task.sessions)} />
        <Row k={t("nextActions.details.estimate")} v={task.estimateMin ? formatMinutes(task.estimateMin) : t("nextActions.none")} />
      </div>
      {task.notes && (
        <div className="flex flex-col gap-1.5">
          <SectionLabel>{t("nextActions.details.notes")}</SectionLabel>
          <p className="m-0 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{task.notes}</p>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3.5">
        <button type="button" onClick={props.onReopen} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">{t("nextActions.details.reopen")}</button>
        {task.projectTitle && (
          <button type="button" onClick={props.onGoToProject} className={outlineButton + ' justify-center'}>{t("nextActions.goToProject", { title: task.projectTitle })}</button>
        )}
      </div>
    </aside>
  )
}