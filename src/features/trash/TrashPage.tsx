import { ArrowLeft, CheckSquare, File, FolderKanban, Inbox, Repeat, StickyNote, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { KIND_LABEL, TRASH_FILTERS, countLabel, daysLeft, daysLeftLabel, detailSubtitle, fullDate, groupTrash, rowSubtitle, shortDate } from '@/core/trash/logic'
import type { TrashKind, TrashRow } from '@/core/trash/types'
import { Segmented, SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { trashRepository as repo } from '@/platform/trashRepository'
import type { trashLoader } from './trashRoute'

const ICONS: Record<TrashKind, LucideIcon> = { inbox: Inbox, task: CheckSquare, project: FolderKanban, note: StickyNote, habit: Repeat }
const key = (r: Pick<TrashRow, 'kind' | 'id'>) => `${r.kind}:${r.id}`

function Group(props: { title: string; rows: TrashRow[]; now: number; selected: string | null; onSelect: (k: string) => void; onRestore: (r: TrashRow) => void }) {
  if (props.rows.length === 0) return null
  return (
    <section aria-label={props.title} className="flex flex-col gap-1">
      <h2 className="m-0 flex items-baseline gap-2 text-sm font-semibold">
        {props.title}
        <span className="text-xs font-normal text-muted-foreground">{countLabel(props.rows.length)}</span>
      </h2>
      <ul className="m-0 flex list-none flex-col border-t border-border p-0">
        {props.rows.map((r) => {
          const Icon = ICONS[r.kind] ?? File
          const sel = key(r) === props.selected
          return (
            <li key={key(r)} className={cn('flex min-h-16 items-center gap-2 border px-3.5 py-2', sel ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border')}>
              <button type="button" aria-current={sel ? 'true' : undefined} onClick={() => props.onSelect(key(r))} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3.5 border-0 bg-transparent p-0 text-left">
                <Icon size={22} strokeWidth={1.6} aria-hidden="true" className="flex-none text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{r.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{rowSubtitle(r)}</span>
                </span>
                <span className="whitespace-nowrap text-xs text-muted-foreground">{daysLeftLabel(daysLeft(r.expiresAt, props.now))}</span>
              </button>
              <button type="button" className={outlineButton} aria-label={`Restore ${r.title}`} onClick={() => props.onRestore(r)}>Restore</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function TrashPage() {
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
    if (res.ok) setMessage(`Restored “${r.title}” to ${r.restoresTo}`)
  }
  const deleteNow = async (r: TrashRow) => {
    nextKey(r)
    setConfirm(null)
    await run(() => repo.deleteNow(r.kind, r.id))
  }
  const empty = async () => {
    setConfirm(null)
    const res = await run(() => repo.empty())
    if (res.ok) setMessage(`Removed ${countLabel(res.value)} for good`)
  }

  return (
    <main className="flex min-w-0 flex-1">
      <section aria-label="Trash" className="relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-8">
        <button type="button" onClick={() => navigate('/inbox')} className="flex min-h-11 w-fit cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-sm text-muted-foreground">
          <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
          Back to Inbox
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[26px] font-semibold">Trash</h1>
            <p className="m-0 text-[13px] text-muted-foreground">Deleted items stay here for 14 days. After that they are removed for good.</p>
          </div>
          {confirm === 'empty' ? (
            <div role="group" aria-label="Confirm empty trash" className="flex items-center gap-2">
              <span className="text-sm">Remove {countLabel(all.length)} for good?</span>
              <button type="button" className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-4 text-sm font-semibold text-background" onClick={empty}>Remove</button>
              <button type="button" className={outlineButton} onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          ) : (
            <button type="button" className={outlineButton} disabled={all.length === 0} onClick={() => setConfirm('empty')}>Empty trash</button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input type="search" aria-label="Search trash" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} min-w-[200px] flex-1`} />
          <Segmented<TrashKind | 'all'> label="Filter" value={kind} options={TRASH_FILTERS} onChange={(v) => { setKind(v); setSelectedKey(null) }} />
        </div>

        {rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {all.length === 0 ? 'Trash is empty.' : 'Nothing matches. Clear the search or filter.'}
          </p>
        ) : (
          <>
            <Group title="Deleted for good soon" rows={soon} now={now} selected={selected ? key(selected) : null} onSelect={setSelectedKey} onRestore={restore} />
            <Group title="Earlier" rows={earlier} now={now} selected={selected ? key(selected) : null} onSelect={setSelectedKey} onRestore={restore} />
          </>
        )}

        {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
        {message && <UndoBar message={message} onClose={() => setMessage(null)} />}
      </section>

      {selected && (
        <aside aria-label="Deleted item" className="flex w-[400px] flex-none flex-col gap-[18px] overflow-y-auto border-l border-border bg-card p-6">
          <div className="flex flex-col gap-1">
            <SectionLabel>Deleted item</SectionLabel>
            <h2 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{selected.title}</h2>
            <span className="text-sm text-muted-foreground">{detailSubtitle(selected)}</span>
          </div>
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium">{daysLeftLabel(daysLeft(selected.expiresAt, now))}</span>
            <span className="text-muted-foreground">Removed for good on {shortDate(selected.expiresAt)}</span>
          </div>
          <dl className="m-0 flex flex-col">
            {[
              ['Deleted', fullDate(selected.deletedAt)],
              ['From', selected.fromProject ?? KIND_LABEL[selected.kind]],
              ['Restores to', selected.restoresTo],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="m-0 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {selected.notes && (
            <div className="flex flex-col gap-1.5">
              <SectionLabel>Notes</SectionLabel>
              <p className="m-0 line-clamp-6 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{selected.notes}</p>
            </div>
          )}
          <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3.5">
            <button type="button" onClick={() => restore(selected)} className="min-h-11 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">Restore</button>
            {confirm === 'delete' ? (
              <div role="group" aria-label="Confirm delete" className="flex items-center gap-2">
                <span className="flex-1 text-sm">Delete for good?</span>
                <button type="button" className={outlineButton} onClick={() => deleteNow(selected)}>Delete</button>
                <button type="button" className={outlineButton} onClick={() => setConfirm(null)}>Cancel</button>
              </div>
            ) : (
              <button type="button" className={cn(outlineButton, 'justify-center')} onClick={() => setConfirm('delete')}>Delete now</button>
            )}
          </div>
        </aside>
      )}
    </main>
  )
}