import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SelectField } from '@/components/ui/select'
import { useFetcher, useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { nextSelection, skipSelection } from '@/core/inbox/logic'
import type { ClarifyInput, InboxKind } from '@/core/inbox/types'
import { onFilesDropped, pickFiles } from '@/platform/files'
import { CaptureBar } from './CaptureBar'
import { ClarifyPanel } from './ClarifyPanel'
import { InboxList } from './InboxList'
import { inboxLoader, type InboxActionData, type InboxIntent } from './inboxRoute'
import { Segmented, inputClass, outlineButton } from './ui'
import { useInboxChanged } from './useInboxChanged'

type TypeFilter = 'all' | InboxKind

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'text', label: 'Text' },
  { value: 'voice', label: 'Voice' },
  { value: 'image', label: 'Image' },
  { value: 'file', label: 'File' },
]
// Voice and photo capture come later; hide their filters until they exist.
const VISIBLE_TYPES = TYPE_OPTIONS.filter((o) => o.value !== 'voice')

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}

export function InboxPage() {
  const { items, openCount, projects, query } = useLoaderData<typeof inboxLoader>()
  const [, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const now = useNow(60_000)
  useInboxChanged() // the quick capture window adds items from outside this page

  const capture = useFetcher<InboxActionData>()
  const clarify = useFetcher<InboxActionData>()
  const trash = useFetcher<InboxActionData>()
  // InboxIntent is plain JSON; the cast only bridges React Router's index-signature type.
  const send = (f: typeof capture, body: InboxIntent) =>
    f.submit(body as unknown as Parameters<typeof f.submit>[0], { method: 'post', encType: 'application/json' })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(true) // TODO(Settings step): persist in `setting` table
  const [dragging, setDragging] = useState(false)
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null)
  const [searchText, setSearchText] = useState(query.search)

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null

  // ---- search: debounce into the URL, the loader does the rest
  useEffect(() => {
    if (searchText === query.search) return
    const t = setTimeout(() => setParams({ q: searchText || null }), 200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText])

  function setParams(changes: Record<string, string | null>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k))
        return next
      },
      { replace: true },
    )
  }

  // ---- capture
  const addFiles = (paths: string[]) => {
    if (paths.length > 0) send(capture, { intent: 'capture-files', paths })
  }
  const addFilesRef = useRef(addFiles)
  addFilesRef.current = addFiles

  useEffect(() => {
    let off: (() => void) | undefined
    let cancelled = false
    onFilesDropped({ onHover: setDragging, onDrop: (p) => addFilesRef.current(p) })
      .then((u) => (cancelled ? u() : (off = u)))
      .catch(() => {}) // not running inside Tauri (tests, browser preview)
    return () => {
      cancelled = true
      off?.()
    }
  }, [])

  // ---- clarify / trash
  const advance = () => setSelectedId(nextSelection(items, selected?.id ?? null))

  const doClarify = (input: ClarifyInput) => {
    advance()
    send(clarify, { intent: 'clarify', input })
  }
  const doTrash = () => {
    if (!selected) return
    advance()
    setUndo({ id: selected.id, title: selected.title })
    send(trash, { intent: 'trash', id: selected.id })
  }
  const doUndo = () => {
    if (!undo) return
    send(trash, { intent: 'restore', id: undo.id })
    setSelectedId(undo.id)
    setUndo(null)
  }
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(t)
  }, [undo])

  const captureError = capture.data && !capture.data.ok ? capture.data.error : null
  const clarifyError = clarify.data && !clarify.data.ok ? clarify.data.error : null
  const trashError = trash.data && !trash.data.ok ? trash.data.error : null
  const filtering = !!query.kind || query.search.trim() !== ''

  return (
    <main className="flex min-h-full min-w-0 flex-1">
      <section aria-label="Capture and inbox" className="relative flex min-w-0 flex-1 flex-col gap-5 p-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3.5">
            <h1 className="m-0 text-[26px] font-semibold">Inbox</h1>
            <span className="text-[13px] text-muted-foreground">{openCount} to clarify</span>
          </div>
          <div className="flex gap-2">
            <button type="button" className={outlineButton} onClick={() => navigate('/trash')}>
              <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
              Trash
            </button>
            <button type="button" aria-pressed={panelOpen} className={outlineButton} onClick={() => setPanelOpen((v) => !v)}>
              {panelOpen ? 'Hide clarify panel' : 'Show clarify panel'}
            </button>
          </div>
        </div>

        <CaptureBar
          busy={capture.state !== 'idle'}
          dragging={dragging}
          error={captureError}
          onText={(text) => send(capture, { intent: 'capture-text', text })}
          onPickFiles={() => pickFiles().then(addFiles).catch(() => {})}
        />

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Search inbox"
            placeholder="Search inbox"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className={`${inputClass} min-w-[220px] flex-1`}
          />
          <Segmented<TypeFilter>
            label="Filter by type"
            value={query.kind ?? 'all'}
            options={VISIBLE_TYPES}
            onChange={(v) => setParams({ type: v === 'all' ? null : v })}
          />
          <SelectField
            aria-label="Sort"
            value={query.sort}
            onValueChange={(value) => setParams({ sort: value === 'oldest' ? 'oldest' : null })}
            className="w-[150px]"
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
            ]}
          />
        </div>

        {items.length > 0 ? (
          <InboxList items={items} selectedId={selected?.id ?? null} now={now} onSelect={setSelectedId} />
        ) : (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {filtering ? 'Nothing matches. Clear the search or filter.' : 'Your inbox is empty. Capture anything above.'}
          </p>
        )}

        {(undo || trashError) && (
          <div
            role="status"
            className="absolute inset-x-8 bottom-6 flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sm"
          >
            <span>{trashError ?? 'Moved to Trash. Removed for good in 14 days.'}</span>
            {undo && (
              <button type="button" onClick={doUndo} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-semibold">
                Undo
              </button>
            )}
          </div>
        )}
      </section>

      {panelOpen && selected && (
        <ClarifyPanel
          key={selected.id}
          item={selected}
          projects={projects}
          busy={clarify.state !== 'idle'}
          error={clarifyError}
          onClarify={doClarify}
          onTrash={doTrash}
          onSkip={() => setSelectedId(skipSelection(items, selected.id))}
          onHide={() => setPanelOpen(false)}
        />
      )}
    </main>
  )
}