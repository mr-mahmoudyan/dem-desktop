import { ArrowLeft, CheckSquare, File, FolderKanban, Inbox, Repeat, StickyNote, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { useLoaderData, useNavigate } from 'react-router'
import { formattingLocale } from '@/app/language'
import { daysLeft, groupTrash } from '@/core/trash/logic'
import type { TrashDestination, TrashKind, TrashRow } from '@/core/trash/types'
import { Segmented, SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { trashRepository as repo } from '@/platform/trashRepository'
import type { trashLoader } from './trashRoute'

const ICONS: Record<TrashKind, LucideIcon> = { inbox: Inbox, task: CheckSquare, project: FolderKanban, note: StickyNote, habit: Repeat }
const DESTINATION_LABELS: Record<TrashDestination,
  'navigation.nextActions' | 'navigation.waiting' | 'navigation.maybeOneDay' | 'navigation.inbox' | 'navigation.projects' | 'navigation.reference' | 'navigation.habits'> = {
  'Next actions': 'navigation.nextActions',
  'Waiting for': 'navigation.waiting',
  'Maybe one day': 'navigation.maybeOneDay',
  Inbox: 'navigation.inbox',
  Projects: 'navigation.projects',
  Reference: 'navigation.reference',
  Habits: 'navigation.habits',
}
const KIND_LABEL_KEYS = {
  inbox: 'trash.kinds.inbox',
  task: 'trash.kinds.task',
  project: 'trash.kinds.project',
  note: 'trash.kinds.note',
  habit: 'trash.kinds.habit',
} as const
const FILTER_LABEL_KEYS = {
  all: 'trash.filters.all',
  inbox: 'trash.filters.inbox',
  task: 'trash.filters.task',
  project: 'trash.filters.project',
  note: 'trash.filters.note',
  habit: 'trash.filters.habit',
} as const
const FILTER_VALUES: Array<TrashKind | 'all'> = ['all', 'inbox', 'task', 'project', 'note', 'habit']
const key = (r: Pick<TrashRow, 'kind' | 'id'>) => `${r.kind}:${r.id}`

function Group(props: { title: string; rows: TrashRow[]; now: number; selected: string | null; onSelect: (k: string) => void; onRestore: (r: TrashRow) => void }) {
  const { t, i18n } = useTranslation()
  if (props.rows.length === 0) return null
  return (
    <section aria-label={props.title} className="flex flex-col gap-1">
      <h2 className="m-0 flex items-baseline gap-2 text-sm font-semibold">
        {props.title}
        <span className="text-xs font-normal text-muted-foreground">{t("trash.count", { count: props.rows.length })}</span>
      </h2>
      <ul className="m-0 flex list-none flex-col border-t border-border p-0">
        {props.rows.map((r) => {
          const Icon = ICONS[r.kind] ?? File
          const sel = key(r) === props.selected
          return (
            <li key={key(r)} className={cn('flex min-h-16 items-center gap-2 border px-3.5 py-2', sel ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border')}>
              <button type="button" aria-current={sel ? 'true' : undefined} onClick={() => props.onSelect(key(r))} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3.5 border-0 bg-transparent p-0 text-start">
                <Icon size={22} strokeWidth={1.6} aria-hidden="true" className="flex-none text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{r.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {t("trash.rowSubtitle", { kind: t(KIND_LABEL_KEYS[r.kind]), date: new Intl.DateTimeFormat(formattingLocale(i18n.language), { day: 'numeric', month: 'short' }).format(r.deletedAt) })}
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {daysLeft(r.expiresAt, props.now) === 0
                    ? t("trash.lessThanDay")
                    : t("trash.daysLeft", { count: daysLeft(r.expiresAt, props.now) })}
                </span>
              </button>
              <button type="button" className={outlineButton} aria-label={t("trash.restoreItem", { title: r.title })} onClick={() => props.onRestore(r)}>{t("trash.restore")}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function TrashPage() {
  const { t, i18n } = useTranslation()
  const { rows: all, now } = useLoaderData<typeof trashLoader>()
  const navigate = useNavigate()
  const { run, error } = useRun()

  const [kind, setKind] = useState<TrashKind | 'all'>('all')
  const [search, setSearch] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'empty' | 'delete' | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const q = search.trim().toLowerCase()
  const rows = all.filter((r) => (kind === 'all' || r.kind === kind) && (!q || r.title.toLowerCase().includes(q)))
  const selected = rows.find((r) => key(r) === selectedKey) ?? rows[0] ?? null
  const { soon, earlier } = groupTrash(rows, now)

  const nextKey = (r: TrashRow) => {
    const i = rows.findIndex((x) => key(x) === key(r))
    const n = rows[i + 1] ?? rows[i - 1]
    setSelectedKey(n ? key(n) : null)
  }
  const restore = async (r: TrashRow) => {
    nextKey(r)
    const res = await run(() => repo.restore(r.kind, r.id))
    if (res.ok) setMessage(t("trash.restored", { title: r.title, destination: t(DESTINATION_LABELS[r.restoresTo]) }))
  }
  const deleteNow = async (r: TrashRow) => {
    nextKey(r)
    setConfirm(null)
    await run(() => repo.deleteNow(r.kind, r.id))
  }
  const empty = async () => {
    setConfirm(null)
    const res = await run(() => repo.empty())
    if (res.ok) setMessage(t("trash.removedCount", { countLabel: t("trash.count", { count: res.value }) }))
  }
  const date = (value: number, withTime = false) => new Intl.DateTimeFormat(formattingLocale(i18n.language), {
    day: 'numeric', month: 'short', ...(withTime ? { year: 'numeric', hour: '2-digit', minute: '2-digit' } : {}),
  }).format(value)
  const filterOptions = FILTER_VALUES.map((value) => ({ value, label: t(FILTER_LABEL_KEYS[value]) }))

  return (
    <main className="flex min-w-0 flex-1">
      <section aria-label={t("trash.pageLabel")} className="relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-8">
        <button type="button" onClick={() => navigate('/inbox')} className="flex min-h-11 w-fit cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-sm text-muted-foreground">
          <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
          {t("trash.backToInbox")}
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[26px] font-semibold">{t("trash.title")}</h1>
            <p className="m-0 text-[13px] text-muted-foreground">{t("trash.retention")}</p>
          </div>
          {confirm === 'empty' ? (
            <div role="group" aria-label={t("trash.confirmEmpty")} className="flex items-center gap-2">
              <span className="text-sm">{t("trash.removeForGood", { countLabel: t("trash.count", { count: all.length }) })}</span>
              <button type="button" className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-4 text-sm font-semibold text-background" onClick={empty}>{t("trash.remove")}</button>
              <button type="button" className={outlineButton} onClick={() => setConfirm(null)}>{t("trash.cancel")}</button>
            </div>
          ) : (
            <button type="button" className={outlineButton} disabled={all.length === 0} onClick={() => setConfirm('empty')}>{t("trash.emptyTrash")}</button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input type="search" aria-label={t("trash.searchLabel")} placeholder={t("trash.search")} value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} min-w-[200px] flex-1`} />
          <Segmented<TrashKind | 'all'> label={t("trash.filter")} value={kind} options={filterOptions} onChange={(v) => { setKind(v); setSelectedKey(null) }} />
        </div>

        {rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {t(all.length === 0 ? "trash.empty" : "trash.noMatches")}
          </p>
        ) : (
          <>
            <Group title={t("trash.soon")} rows={soon} now={now} selected={selected ? key(selected) : null} onSelect={setSelectedKey} onRestore={restore} />
            <Group title={t("trash.earlier")} rows={earlier} now={now} selected={selected ? key(selected) : null} onSelect={setSelectedKey} onRestore={restore} />
          </>
        )}

        {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
        {message && <UndoBar message={message} onClose={() => setMessage(null)} />}
      </section>

      {selected && (
        <aside aria-label={t("trash.deletedItem")} className="flex w-[400px] flex-none flex-col gap-[18px] overflow-y-auto border-s border-border bg-card p-6">
          <div className="flex flex-col gap-1">
            <SectionLabel>{t("trash.deletedItem")}</SectionLabel>
            <h2 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{selected.title}</h2>
            <span className="text-sm text-muted-foreground">
              {selected.fromProject
                ? t("trash.detailSubtitle", { kind: t(KIND_LABEL_KEYS[selected.kind]), project: selected.fromProject })
                : t("trash.kindSubtitle", { kind: t(KIND_LABEL_KEYS[selected.kind]) })}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium">
              {daysLeft(selected.expiresAt, now) === 0
                ? t("trash.lessThanDay")
                : t("trash.daysLeft", { count: daysLeft(selected.expiresAt, now) })}
            </span>
            <span className="text-muted-foreground">{t("trash.removedOn", { date: date(selected.expiresAt) })}</span>
          </div>
          <dl className="m-0 flex flex-col">
            {[
              [t("trash.deleted"), date(selected.deletedAt, true)],
              [t("trash.from"), selected.fromProject ?? t(KIND_LABEL_KEYS[selected.kind])],
              [t("trash.restoresTo"), t(DESTINATION_LABELS[selected.restoresTo])],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="m-0 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {selected.notes && (
            <div className="flex flex-col gap-1.5">
              <SectionLabel>{t("trash.notes")}</SectionLabel>
              <p className="m-0 line-clamp-6 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{selected.notes}</p>
            </div>
          )}
          <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3.5">
            <button type="button" onClick={() => restore(selected)} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">{t("trash.restore")}</button>
            {confirm === 'delete' ? (
              <div role="group" aria-label={t("trash.confirmDelete")} className="flex items-center gap-2">
                <span className="flex-1 text-sm">{t("trash.deleteForGood")}</span>
                <button type="button" className={outlineButton} onClick={() => deleteNow(selected)}>{t("trash.delete")}</button>
                <button type="button" className={outlineButton} onClick={() => setConfirm(null)}>{t("trash.cancel")}</button>
              </div>
            ) : (
              <button type="button" className={cn(outlineButton, 'justify-center')} onClick={() => setConfirm('delete')}>{t("trash.deleteNow")}</button>
            )}
          </div>
        </aside>
      )}
    </main>
  )
}