import { useEffect, useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { useLoaderData, useRevalidator, useSearchParams } from 'react-router'
import { editedLabel, noteTitle, sameScope, scopeToParam } from '@/core/reference/logic'
import type { Scope } from '@/core/reference/types'
import { inputClass, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { referenceRepository as repo } from '@/platform/referenceRepository'
import { trashRepository } from '@/platform/trashRepository'
import { NoteEditor } from './NoteEditor'
import type { referenceLoader } from './referenceRoute'

function NavItem(props: { label: string; count?: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-current={props.active ? 'true' : undefined} onClick={props.onClick} className={cn('flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border-0 px-3 text-start text-sm', props.active ? 'bg-card font-semibold' : 'bg-transparent')}>
      <span className="truncate">{props.label}</span>
      {props.count != null && <span className="text-xs text-muted-foreground">{props.count}</span>}
    </button>
  )
}

export function ReferencePage() {
  const { t } = useTranslation()
  const { notes, folders, tags, projects, scope, search } = useLoaderData<typeof referenceLoader>()
  const [, setSearchParams] = useSearchParams()
  const { run, error } = useRun()
  const revalidator = useRevalidator()
  const [now] = useState(() => Date.now())

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchText, setSearchText] = useState(search)
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [undo, setUndo] = useState<string | null>(null)

  const selected = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null
  const folder = scope.kind === 'folder' ? folders.find((f) => f.id === scope.value) : undefined

  function setParams(changes: Record<string, string | null>) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k))
      return next
    }, { replace: true })
  }
  const go = (s: Scope) => { setSelectedId(null); setParams({ scope: scopeToParam(s) }) }

  useEffect(() => {
    if (searchText === search) return
    const t = setTimeout(() => setParams({ q: searchText || null }), 200)
    return () => clearTimeout(t)
  }, [searchText])

  const newNote = async () => {
    const r = await run(() => repo.create({ title: '', body: '', folderId: folder?.id ?? null, projectId: null, pinned: false, tags: [] }))
    if (r.ok) setSelectedId(r.value.id)
  }
  const addFolder = async () => {
    const name = (newFolder ?? '').trim()
    if (!name) return
    const r = await run(() => repo.createFolder(name))
    if (r.ok) { setNewFolder(null); go({ kind: 'folder', value: r.value.id }) }
  }
  const rename = async () => {
    if (!folder || renaming == null || !renaming.trim()) return
    const r = await run(() => repo.renameFolder(folder.id, renaming))
    if (r.ok) setRenaming(null)
  }
  const removeFolder = async () => {
    if (!folder) return
    const r = await run(() => repo.deleteFolder(folder.id))
    if (r.ok) go({ kind: 'all' })
  }
  const trash = async () => {
    if (!selected) return
    const id = selected.id
    setSelectedId(null)
    const r = await run(() => repo.trash(id))
    if (r.ok) setUndo(id)
  }
  const undoTrash = async () => {
    if (!undo) return
    await run(() => trashRepository.restore('note', undo))
    setSelectedId(undo)
    setUndo(null)
  }

  return (
    <main className="flex min-w-0 flex-1">
      <nav aria-label={t("reference.title")} className="flex w-[240px] flex-none flex-col gap-1 overflow-y-auto border-e border-border p-4">
        <h1 className="m-0 mb-2 px-3 text-[22px] font-semibold">{t("reference.title")}</h1>
        <NavItem label={t("reference.allNotes")} active={scope.kind === 'all'} onClick={() => go({ kind: 'all' })} />
        <NavItem label={t("reference.pinned")} active={scope.kind === 'pinned'} onClick={() => go({ kind: 'pinned' })} />
        {folders.map((f) => <NavItem key={f.id} label={f.name} count={f.noteCount} active={sameScope(scope, { kind: 'folder', value: f.id })} onClick={() => go({ kind: 'folder', value: f.id })} />)}
        {tags.map((t) => <NavItem key={t.tag} label={`#${t.tag}`} count={t.count} active={sameScope(scope, { kind: 'tag', value: t.tag })} onClick={() => go({ kind: 'tag', value: t.tag })} />)}

        {newFolder == null ? (
          <button type="button" className={cn(outlineButton, 'mt-2 justify-center')} onClick={() => setNewFolder('')}>+ {t("reference.newFolder")}</button>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void addFolder() }} className="mt-2 flex flex-col gap-2">
            <input autoFocus aria-label={t("reference.folderName")} type="text" value={newFolder} maxLength={100} onChange={(e) => setNewFolder(e.target.value)} className={inputClass} />
            <div className="flex gap-2">
              <button type="submit" className={cn(outlineButton, 'flex-1 justify-center')}>{t("reference.add")}</button>
              <button type="button" className={cn(outlineButton, 'flex-1 justify-center')} onClick={() => setNewFolder(null)}>{t("reference.cancel")}</button>
            </div>
          </form>
        )}

        {folder && (
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
            {renaming == null ? (
              <>
                <button type="button" className={outlineButton} onClick={() => setRenaming(folder.name)}>{t("reference.renameFolder")}</button>
                <button type="button" className={outlineButton} onClick={() => void removeFolder()}>{t("reference.deleteFolder")}</button>
                <p className="m-0 text-xs text-muted-foreground">{t("reference.folderDeleteHint")}</p>
              </>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); void rename() }} className="flex flex-col gap-2">
                <input autoFocus aria-label={t("reference.newFolderName")} type="text" value={renaming} maxLength={100} onChange={(e) => setRenaming(e.target.value)} className={inputClass} />
                <div className="flex gap-2">
                  <button type="submit" className={cn(outlineButton, 'flex-1 justify-center')}>{t("reference.save")}</button>
                  <button type="button" className={cn(outlineButton, 'flex-1 justify-center')} onClick={() => setRenaming(null)}>{t("reference.cancel")}</button>
                </div>
              </form>
            )}
          </div>
        )}
      </nav>

      <section aria-label={t("reference.notes")} className="relative flex w-[320px] flex-none flex-col gap-3 overflow-y-auto border-e border-border p-4">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-semibold">{t("reference.notes")}</h2>
          <button type="button" className={outlineButton} onClick={() => void newNote()}>+ {t("reference.newNote")}</button>
        </div>
        <input type="search" aria-label={t("reference.searchNotes")} placeholder={t("reference.search")} value={searchText} onChange={(e) => setSearchText(e.target.value)} className={inputClass} />
        {notes.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">{t(search ? "reference.emptySearch" : "reference.empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {notes.map((n) => {
              const sel = n.id === selected?.id
              return (
                <li key={n.id}>
                  <button type="button" aria-current={sel ? 'true' : undefined} onClick={() => setSelectedId(n.id)} className={cn('flex min-h-[72px] w-full cursor-pointer flex-col items-start justify-center gap-0.5 border px-3 py-2 text-start', sel ? 'rounded-xl border-foreground bg-card' : 'rounded-none border-transparent border-b-border bg-transparent')}>
                    <span className="w-full truncate font-medium">{noteTitle(n)}</span>
                    {n.preview && <span className="w-full truncate text-xs text-muted-foreground">{n.preview}</span>}
                    <span className="text-xs text-muted-foreground">{editedLabel(n.updatedAt, now)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
      </section>

      {selected ? (
        <div className="relative flex min-w-0 flex-1">
          <NoteEditor key={selected.id} noteId={selected.id} folders={folders} projects={projects} onSaved={() => void revalidator.revalidate()} onDelete={() => void trash()} />
          {undo && <UndoBar message={t("inbox.undoToast")} onUndo={undoTrash} onClose={() => setUndo(null)} />}
        </div>
      ) : (
        <section aria-label={t("reference.note")} className="relative flex min-w-0 flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
          {t("reference.selectOrCreate")}
          {undo && <UndoBar message={t("inbox.undoToast")} onUndo={undoTrash} onClose={() => setUndo(null)} />}
        </section>
      )}
    </main>
  )
}