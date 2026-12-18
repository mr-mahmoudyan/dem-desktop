import { Paperclip, Pin, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { SelectField } from '@/components/ui/select'
import { applyFormat, formatBytes, parseTags, sameNote, tagsToText, type Format } from '@/core/reference/logic'
import type { NoteDetail, NoteEdit } from '@/core/reference/types'
import { SectionLabel, inputClass, outlineButton } from '@/features/inbox/ui'
import { errorMessage } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { pickFiles } from '@/platform/files'
import { referenceRepository as repo } from '@/platform/referenceRepository'
import type { Option } from './referenceRoute'

const SAVE_DELAY_MS = 600
const TOOLS: { kind: Format; text: string }[] = [
  { kind: 'bold', text: 'B' },
  { kind: 'italic', text: 'I' },
  { kind: 'list', text: '•' },
  { kind: 'link', text: '↗' },
]

const toEdit = (d: NoteDetail): NoteEdit => ({ title: d.title, body: d.body, folderId: d.folderId, projectId: d.projectId, pinned: d.pinned, tags: d.tags })

/** Render with key={noteId}. Saves 600 ms after typing stops, and when a field loses focus. */
export function NoteEditor(props: {
  noteId: string
  folders: { id: string; name: string }[]
  projects: Option[]
  onSaved: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const { noteId } = props
  const [detail, setDetail] = useState<NoteDetail | null>(null)
  const [form, setForm] = useState<NoteEdit | null>(null)
  const [tagText, setTagText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const saved = useRef<NoteEdit | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const pendingSel = useRef<[number, number] | null>(null)
  const latest = useRef<NoteEdit | null>(null)

  useEffect(() => {
    let alive = true
    repo.get(noteId).then((d) => {
      if (!alive) return
      setDetail(d)
      setForm(toEdit(d))
      setTagText(tagsToText(d.tags))
      saved.current = toEdit(d)
      latest.current = toEdit(d)
    }).catch((e) => alive && setError(errorMessage(e)))
    return () => { alive = false }
  }, [noteId])

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const edit = latest.current
    if (!edit || (saved.current && sameNote(edit, saved.current))) return
    try {
      setError(null)
      const d = await repo.update(noteId, edit)
      saved.current = toEdit(d)
      setDetail(d)
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [noteId, props])

  // save pending edits when switching notes
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => { void flushRef.current() }, [])

  const change = (patch: Partial<NoteEdit>) => {
    setForm((f) => {
      if (!f) return f
      const next = { ...f, ...patch }
      latest.current = next
      return next
    })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY_MS)
  }
  const changeNow = (patch: Partial<NoteEdit>) => { change(patch); void Promise.resolve().then(() => flushRef.current()) }

  // restore the textarea selection after a toolbar action re-renders the text
  useEffect(() => {
    if (pendingSel.current && bodyRef.current) {
      bodyRef.current.setSelectionRange(...pendingSel.current)
      bodyRef.current.focus()
      pendingSel.current = null
    }
  })

  const format = (kind: Format) => {
    const el = bodyRef.current
    if (!el || !form) return
    const r = applyFormat(form.body, el.selectionStart, el.selectionEnd, kind)
    pendingSel.current = [r.start, r.end]
    change({ body: r.text })
  }

  const attach = async () => {
    try {
      setError(null)
      const paths = await pickFiles()
      for (const p of paths) await repo.attach(noteId, p)
      if (paths.length) setDetail(await repo.get(noteId))
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  const detach = async (id: string) => {
    try { await repo.detach(id); setDetail(await repo.get(noteId)); props.onSaved() } catch (e) { setError(errorMessage(e)) }
  }

  if (!form || !detail) {
    return <section aria-label={t("reference.note")} className="flex min-w-0 flex-1 p-8">{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</section>
  }

  return (
    <section aria-label={t("reference.note")} className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-8">
      <div className="flex items-center gap-2">
        <input type="text" aria-label={t("reference.editor.title")} placeholder={t("reference.editor.titlePlaceholder")} value={form.title} maxLength={1000} onChange={(e) => change({ title: e.target.value })} onBlur={() => void flush()} className={cn(inputClass, 'flex-1 text-lg font-semibold')} />
        <button type="button" aria-label={t(form.pinned ? "reference.editor.unpin" : "reference.editor.pin")} aria-pressed={form.pinned} onClick={() => changeNow({ pinned: !form.pinned })} className={cn('flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-border', form.pinned ? 'bg-foreground text-background' : 'bg-card')}>
          <Pin size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button type="button" aria-label={t("reference.editor.delete")} title={t("reference.delete")} onClick={props.onDelete} className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-border bg-card">
          <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div role="toolbar" aria-label={t("reference.editor.format")} className="flex gap-1">
        {TOOLS.map((tool) => (
          <button key={tool.kind} type="button" aria-label={t(`reference.editor.formats.${tool.kind}`)} onClick={() => format(tool.kind)} className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border border-border bg-card text-sm font-semibold">{tool.text}</button>
        ))}
      </div>

      <textarea ref={bodyRef} aria-label={t("reference.editor.body")} rows={14} value={form.body} maxLength={20000} onChange={(e) => change({ body: e.target.value })} onBlur={() => void flush()} placeholder={t("reference.editor.bodyPlaceholder")} className={cn(inputClass, 'min-h-[260px] resize-y py-3 leading-relaxed')} />

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {t("reference.editor.folder")}
          <SelectField
            aria-label={t("reference.editor.folder")}
            value={form.folderId ?? ''}
            placeholder={t("reference.editor.noFolder")}
            onValueChange={(value) => changeNow({ folderId: value || null })}
            options={props.folders.map((f) => ({ value: f.id, label: f.name }))}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {t("reference.editor.linkedTo")}
          <SelectField
            aria-label={t("reference.editor.linkedTo")}
            value={form.projectId ?? ''}
            placeholder={t("reference.editor.noProject")}
            onValueChange={(value) => changeNow({ projectId: value || null })}
            options={props.projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        {t("reference.editor.tags")}
        <input type="text" placeholder={t("reference.editor.tagsPlaceholder")} value={tagText} onChange={(e) => { setTagText(e.target.value); change({ tags: parseTags(e.target.value) }) }} onBlur={() => { setTagText(tagsToText(form.tags)); void flush() }} className={inputClass} />
      </label>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <SectionLabel>{t("reference.editor.files")}</SectionLabel>
          <button type="button" className={outlineButton} onClick={() => void attach()}>
            <Paperclip size={16} strokeWidth={1.8} aria-hidden="true" />
            + {t("reference.editor.attach")}
          </button>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          {detail.attachments.map((a) => (
            <li key={a.id} className="flex min-h-11 items-center gap-2 border-b border-border py-1 text-sm">
              <span className="min-w-0 flex-1 truncate">{a.fileName}</span>
              <span className="flex-none text-xs text-muted-foreground">{formatBytes(a.fileSize)}</span>
              <button type="button" aria-label={t("reference.editor.removeAttachment", { name: a.fileName })} onClick={() => void detach(a.id)} className="flex size-9 flex-none cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground">
                <X size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
    </section>
  )
}