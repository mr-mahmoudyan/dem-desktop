import { Lightbulb, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { useLoaderData, useSearchParams } from 'react-router'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { inputClass, outlineButton } from '@/features/inbox/ui'
import { nextActionsRepository } from '@/platform/nextActionsRepository'
import { trashRepository } from '@/platform/trashRepository'
import type { maybeLoader } from './maybeRoute'

export function MaybePage() {
  const { t } = useTranslation()
  const { rows, search } = useLoaderData<typeof maybeLoader>()
  const [, setSearchParams] = useSearchParams()
  const { run, error } = useRun()
  const [text, setText] = useState(search)
  const [message, setMessage] = useState<{ text: string; undoId?: string } | null>(null)

  useEffect(() => {
    if (text === search) return
    const t = setTimeout(() => setSearchParams(text ? { q: text } : {}, { replace: true }), 200)
    return () => clearTimeout(t)
  }, [text])

  const move = async (id: string, title: string) => {
    const r = await run(() => nextActionsRepository.moveToNext(id))
    if (r.ok) setMessage({ text: t("maybeOneDay.movedToNext", { title }) })
  }
  const del = async (id: string) => {
    const r = await run(() => trashRepository.trashTask(id))
    if (r.ok) setMessage({ text: t("inbox.undoToast"), undoId: id })
  }
  const undo = async () => {
    if (!message?.undoId) return
    await run(() => trashRepository.restore('task', message.undoId!))
    setMessage(null)
  }

  return (
    <main className="flex min-w-0 flex-1">
      <section aria-label={t("maybeOneDay.title")} className="relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-8">
        <div className="flex items-baseline gap-3.5">
          <h1 className="m-0 text-[26px] font-semibold">{t("maybeOneDay.title")}</h1>
          <span className="text-[13px] text-muted-foreground">{t("maybeOneDay.count", { count: rows.length })}</span>
        </div>
        <input type="search" aria-label={t("maybeOneDay.search")} placeholder={t("maybeOneDay.search")} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} />

        {rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">
            {t(search ? "maybeOneDay.emptySearch" : "maybeOneDay.empty")}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col border-t border-border p-0">
            {rows.map((task) => (
              <li key={task.id} className="flex min-h-[72px] items-center gap-3.5 border-b border-border px-3.5 py-2">
                <Lightbulb size={22} strokeWidth={1.6} aria-hidden="true" className="flex-none text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{task.title}</span>
                  {task.projectTitle && <span className="truncate text-xs text-muted-foreground">{task.projectTitle}</span>}
                  {task.notes && <span className="truncate text-xs text-muted-foreground">{task.notes}</span>}
                </span>
                <button type="button" className={outlineButton} aria-label={t("maybeOneDay.moveTask", { title: task.title })} onClick={() => move(task.id, task.title)}>{t("maybeOneDay.moveToNext")}</button>
                <button type="button" aria-label={t("maybeOneDay.deleteTask", { title: task.title })} title={t("common.delete")} onClick={() => del(task.id)} className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-muted-foreground">
                  <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
        {message && <UndoBar message={message.text} onUndo={message.undoId ? undo : undefined} onClose={() => setMessage(null)} />}
      </section>
    </main>
  )
}