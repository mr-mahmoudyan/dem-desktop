import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ListTodo, RefreshCw, X } from 'lucide-react'
import { useTranslation } from '@/app/i18n'
import type { TaskRow } from '@/core/next-actions/types'
import { formatFocus, formatMinutes } from '@/core/next-actions/logic'
import { nextActionsRepository } from '@/platform/nextActionsRepository'
import { nextActionsWindow } from '@/platform/tauri/nextActionsWindow'
import { useDragCursor } from '@/features/shared/useDragCursor'

const errorMessage = (error: unknown, fallback: string) =>
  typeof error === 'string' && error ? error : fallback

export function FloatingNextActions() {
  const { t } = useTranslation()
  const { dragRegion, onMouseDown } = useDragCursor()
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setTasks(await nextActionsRepository.list())
    } catch (reason) {
      setError(errorMessage(reason, t("nextActions.floating.couldNotLoad")))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void refresh()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void nextActionsWindow.hide()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [refresh])

  const openNextActions = async () => {
    try {
      await nextActionsWindow.openMain()
      await nextActionsWindow.hide()
    } catch (reason) {
      setError(errorMessage(reason, t("nextActions.floating.couldNotLoad")))
    }
  }

  return (
    <div
      ref={dragRegion}
      data-tauri-drag-region
      onMouseDown={onMouseDown}
      onContextMenu={(event) => {
        event.preventDefault()
      }}
      className="box-border h-screen w-screen px-[15px] pb-[14px] pt-3"
    >
      <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-[18px] border border-border bg-card text-foreground">
        <header data-tauri-drag-region className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            {selectedTask ? (
              <>
                <button
                  type="button"
                  aria-label={t("nextActions.floating.back")}
                  onClick={() => setSelectedTaskId(null)}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                </button>
                <h1 className="m-0 text-sm font-semibold">{t("nextActions.floating.taskDetails")}</h1>
              </>
            ) : (
              <>
                <ListTodo size={17} aria-hidden="true" />
                <h1 className="m-0 text-sm font-semibold">{t("nextActions.floating.title")}</h1>
                <span className="text-xs text-muted-foreground">{tasks.length}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t("nextActions.floating.refresh")}
              onClick={() => void refresh()}
              disabled={loading}
              className="flex size-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-50"
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t("nextActions.floating.close")}
              onClick={() => void nextActionsWindow.hide()}
              className="flex size-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div aria-label={selectedTask ? t("nextActions.floating.taskDetails") : t("nextActions.floating.taskList")} className="min-h-0 flex-1 overflow-y-auto p-3">
          {selectedTask ? (
            <section aria-label={t("nextActions.floating.detailsFor", { title: selectedTask.title })} className="flex flex-col gap-4 p-1">
              <div>
                <h2 className="m-0 break-words text-base font-semibold">{selectedTask.title}</h2>
                {selectedTask.projectTitle && <p className="mb-0 mt-1 text-sm text-muted-foreground">{selectedTask.projectTitle}</p>}
              </div>
              <dl className="m-0 flex flex-col divide-y divide-border text-sm">
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-muted-foreground">{t("nextActions.floating.due")}</dt>
                  <dd className="m-0 font-medium">{selectedTask.dueDate ?? t("nextActions.floating.notSet")}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-muted-foreground">{t("nextActions.floating.estimate")}</dt>
                  <dd className="m-0 font-medium">{selectedTask.estimateMin == null ? t("nextActions.floating.notSet") : formatMinutes(selectedTask.estimateMin)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-muted-foreground">{t("nextActions.floating.subtasks")}</dt>
                  <dd className="m-0 font-medium">{t("nextActions.floating.subtasksComplete", { done: selectedTask.subtaskDone, total: selectedTask.subtaskTotal })}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-muted-foreground">{t("projects.details.timeFocused")}</dt>
                  <dd className="m-0 font-medium">{formatFocus(selectedTask.focusedMs)}</dd>
                </div>
              </dl>
              {selectedTask.notes && (
                <div>
                  <h3 className="m-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("nextActions.details.notes")}</h3>
                  <p className="mb-0 mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{selectedTask.notes}</p>
                </div>
              )}
            </section>
          ) : loading && tasks.length === 0 ? (
            <p className="m-0 p-3 text-sm text-muted-foreground">{t("nextActions.floating.loading")}</p>
          ) : error ? (
            <div className="flex flex-col gap-3 p-3">
              <p role="alert" className="m-0 text-sm text-destructive">{error}</p>
              <button type="button" onClick={() => void refresh()} className="self-start text-sm font-medium underline">
                {t("nextActions.floating.tryAgain")}
              </button>
            </div>
          ) : tasks.length === 0 ? (
            <p className="m-0 p-3 text-sm text-muted-foreground">{t("nextActions.floating.empty")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {tasks.map((task) => (
                <li key={task.id} className="rounded-lg hover:bg-muted">
                  <button
                    type="button"
                    aria-label={t("nextActions.floating.showDetails", { title: task.title })}
                    onClick={() => setSelectedTaskId(task.id)}
                    className="w-full cursor-pointer truncate whitespace-nowrap border-0 bg-transparent px-3 py-2.5 text-start text-sm font-medium"
                  >
                    {task.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-border p-3">
          <button
            type="button"
            onClick={() => void openNextActions()}
            className="min-h-10 w-full cursor-pointer rounded-full border-0 bg-foreground px-4 text-sm font-semibold text-background"
          >
            {t("nextActions.floating.open")}
          </button>
        </footer>
      </section>
    </div>
  )
}
