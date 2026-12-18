import { useState, type DragEvent } from 'react'
import { useTranslation } from '@/app/i18n'
import { SelectField } from '@/components/ui/select'
import { MATRIX_QUADRANTS, chipEstimate, groupByQuadrant } from '@/core/next-actions/logic'
import type { Quadrant, TaskRow } from '@/core/next-actions/types'
import { cn } from '@/lib/utils'

// columns: important | not important. rows: urgent | not urgent
const MOVE_OPTIONS: Quadrant[] = ['do_first', 'delegate', 'schedule', 'let_go', 'unsorted']
const QUADRANT_LABEL_KEYS = {
  do_first: 'nextActions.quadrants.do_first',
  delegate: 'nextActions.quadrants.delegate',
  schedule: 'nextActions.quadrants.schedule',
  let_go: 'nextActions.quadrants.let_go',
  unsorted: 'nextActions.quadrants.unsorted',
} as const
const QUADRANT_HINT_KEYS = {
  do_first: 'nextActions.quadrantHints.do_first',
  delegate: 'nextActions.quadrantHints.delegate',
  schedule: 'nextActions.quadrantHints.schedule',
  let_go: 'nextActions.quadrantHints.let_go',
} as const

function Chip(props: { task: TaskRow; onMove: (id: string, q: Quadrant) => void }) {
  const { t } = useTranslation()
  const { task } = props
  return (
    <li
      draggable
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData('text/plain', task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      className="flex min-h-11 cursor-grab items-center gap-2 rounded-[10px] border border-border bg-background px-3 py-1.5"
    >
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{task.title}</span>
      {task.estimateMin != null && <span className="text-xs text-muted-foreground">{chipEstimate(task.estimateMin)}</span>}
      <SelectField
        aria-label={t("nextActions.moveTask", { title: task.title })}
        value={task.quadrant}
        onValueChange={(value) => props.onMove(task.id, value as Quadrant)}
        className="min-h-9 w-[104px] px-1.5 text-xs"
        options={MOVE_OPTIONS.map((q) => ({ value: q, label: t(QUADRANT_LABEL_KEYS[q]) }))}
      />
    </li>
  )
}

function Drop(props: { quadrant: Quadrant; onMove: (id: string, q: Quadrant) => void; className?: string; children: React.ReactNode; label: string }) {
  const [over, setOver] = useState(false)
  return (
    <section
      aria-label={props.label}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const id = e.dataTransfer.getData('text/plain')
        if (id) props.onMove(id, props.quadrant)
      }}
      className={cn('flex flex-col gap-2.5 rounded-xl border border-border p-4', over && 'border-foreground bg-card', props.className)}
    >
      {props.children}
    </section>
  )
}

export function MatrixView(props: { rows: TaskRow[]; onMove: (id: string, q: Quadrant) => void }) {
  const { t } = useTranslation()
  const g = groupByQuadrant(props.rows)
  const rows: { label: string; ids: Quadrant[] }[] = [
    { label: t("nextActions.urgent"), ids: ['do_first', 'delegate'] },
    { label: t("nextActions.notUrgent"), ids: ['schedule', 'let_go'] },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-[72px_1fr_1fr] gap-x-4 gap-y-3 text-xs text-muted-foreground">
        <span />
        <span>{t("nextActions.important")}</span>
        <span>{t("nextActions.notImportant")}</span>
      </div>
      <div className="grid grid-cols-[72px_1fr_1fr] gap-4">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <span className="self-center text-xs text-muted-foreground">{row.label}</span>
            {row.ids.map((id) => {
              const q = MATRIX_QUADRANTS.find((m) => m.id === id)!
              return (
                <Drop key={q.id} quadrant={q.id} onMove={props.onMove} label={t(QUADRANT_LABEL_KEYS[q.id])} className="min-h-[160px]">
                  <header className="flex flex-col">
                    <h3 className="m-0 text-sm font-semibold">{t(QUADRANT_LABEL_KEYS[q.id])}</h3>
                      <span className="text-xs text-muted-foreground">
                        {q.id === 'unsorted' ? t("nextActions.quadrants.unsorted") : t(QUADRANT_HINT_KEYS[q.id])}
                      </span>
                  </header>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {g[q.id].map((t) => <Chip key={t.id} task={t} onMove={props.onMove} />)}
                  </ul>
                </Drop>
              )
            })}
          </div>
        ))}
      </div>
      <Drop quadrant="unsorted" onMove={props.onMove} label={t("nextActions.unsorted")} className="border-dashed">
        <header className="flex items-baseline gap-3">
          <h3 className="m-0 text-sm font-semibold">{t("nextActions.unsorted")}</h3>
          <span className="text-xs text-muted-foreground">{t("nextActions.dragHint")}</span>
        </header>
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
          {g.unsorted.map((t) => <Chip key={t.id} task={t} onMove={props.onMove} />)}
        </ul>
      </Drop>
    </div>
  )
}