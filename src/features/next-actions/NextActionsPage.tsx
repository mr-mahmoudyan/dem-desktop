import { ListTodo, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { SelectField } from '@/components/ui/select'
import { useFetcher, useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { LIST_FILTERS, nextAfterRemoval } from '@/core/next-actions/logic'
import type { DoneRange, NextView, Quadrant, TaskEdit, TaskRow } from '@/core/next-actions/types'
import { Segmented, inputClass } from '@/features/inbox/ui'
import { nextActionsWindow } from '@/platform/tauri/nextActionsWindow'
import { DoneDetail, DoneView } from './DoneView'
import { ListView } from './ListView'
import { MatrixView } from './MatrixView'
import { TaskDetail } from './TaskDetail'
import { nextActionsLoader, type NextActionData, type NextIntent } from './nextActionsRoute'
import { POMODORO_PATH, setFocusTarget } from './startFocus'

type Toast = { kind: 'finished'; id: string; title: string }

export function NextActionsPage() {
  const { t } = useTranslation()
  const { view, rows, totalOpen, projects, summary, filters } = useLoaderData<typeof nextActionsLoader>()
  const [, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const act = useFetcher<NextActionData>()
  const save = useFetcher<NextActionData>()
  const submit = (f: typeof act, body: NextIntent) =>
    f.submit(body as unknown as Parameters<typeof f.submit>[0], { method: 'post', encType: 'application/json' })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const [windowError, setWindowError] = useState<string | null>(null)
  const [searchText, setSearchText] = useState(filters.search)
  const [now] = useState(() => Date.now())

  const selected = rows.find((r) => r.id === selectedId) ?? (view === 'matrix' ? null : (rows[0] ?? null))

  function setParams(changes: Record<string, string | null>) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k))
      return next
    }, { replace: true })
  }

  useEffect(() => {
    if (searchText === filters.search) return
    const t = setTimeout(() => setParams({ q: searchText || null }), 200)
    return () => clearTimeout(t)
  }, [searchText])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  // ---- actions
  const finish = (task: TaskRow) => {
    setSelectedId(nextAfterRemoval(rows, task.id))
    setToast({ kind: 'finished', id: task.id, title: task.title })
    submit(act, { intent: 'finish', id: task.id })
  }
  const undoFinish = () => {
    if (!toast) return
    submit(act, { intent: 'reopen', id: toast.id })
    setToast(null)
  }
  const reopen = (task: TaskRow) => {
    setSelectedId(nextAfterRemoval(rows, task.id))
    submit(act, { intent: 'reopen', id: task.id })
  }
  const start = (task: TaskRow) => {
    setStartError(null)
    try {
      setFocusTarget(task)
      navigate(POMODORO_PATH)
    } catch {
      setStartError(t("nextActions.couldNotStart"))
    }
  }
  const backToInbox = (task: TaskRow) => {
    setSelectedId(nextAfterRemoval(rows, task.id))
    submit(act, { intent: 'back-to-inbox', id: task.id })
  }
  const move = (id: string, quadrant: Quadrant) => submit(act, { intent: 'set-quadrant', id, quadrant })
  const update = (id: string, edit: TaskEdit) => submit(save, { intent: 'update', id, edit })
  const openFloatingTasks = () => {
    setWindowError(null)
    void nextActionsWindow.show().catch(() => setWindowError(t("nextActions.couldNotOpenList")))
  }

  const actError = act.data && !act.data.ok ? act.data.error : startError
  const saveError = save.data && !save.data.ok ? save.data.error : null

  const heading =
    view === 'done' ? summary : view === 'matrix' ? t("nextActions.sortDescription") : t("nextActions.toDo", { count: totalOpen })
  const empty =
    view === 'done'
      ? t("nextActions.emptyDone")
      : filters.search || filters.projectId || filters.quadrant
        ? t("nextActions.emptyFiltered")
        : t("nextActions.emptyList")
  const views: { value: NextView; label: string }[] = ['list', 'matrix', 'done'].map((value) => ({
    value: value as NextView,
    label: t(value === 'list' ? 'nextActions.views.list' : value === 'matrix' ? 'nextActions.views.matrix' : 'nextActions.views.done'),
  }))
  const ranges: { value: DoneRange; label: string }[] = ['today', 'week', 'month', 'all'].map((value) => ({
    value: value as DoneRange,
    label: t(value === 'today' ? 'nextActions.ranges.today' : value === 'week' ? 'nextActions.ranges.week' : value === 'month' ? 'nextActions.ranges.month' : 'nextActions.ranges.all'),
  }))

  return (
    <main className="flex min-h-full min-w-0 flex-1">
      <section aria-label={t("nextActions.pageLabel")} className="relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-3.5">
            <h1 className="m-0 text-[26px] font-semibold">{t("nextActions.title")}</h1>
            <span className="text-[13px] text-muted-foreground">{heading}</span>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={openFloatingTasks} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium">
              <ListTodo size={16} aria-hidden="true" />
              {t("nextActions.floatList")}
            </button>
            <Segmented<NextView> label={t("nextActions.view")} value={view} options={views} onChange={(v) => { setSelectedId(null); setParams({ view: v === 'list' ? null : v }) }} />
          </div>
        </div>

        {windowError && <p role="alert" className="m-0 text-sm text-destructive">{windowError}</p>}

        {view !== 'matrix' && (
          <div className="flex flex-wrap items-center gap-3">
            <input type="search" aria-label={t("nextActions.search")} placeholder={t("nextActions.search")} value={searchText} onChange={(e) => setSearchText(e.target.value)} className={`${inputClass} min-w-[200px] flex-1`} />
            {view === 'list' ? (
              <Segmented<Quadrant | 'all'> label={t("nextActions.filter")} value={filters.quadrant ?? 'all'} options={LIST_FILTERS.map((o) => ({ ...o, label: t(`nextActions.quadrants.${o.value}`) }))} onChange={(v) => setParams({ quadrant: v === 'all' ? null : v })} />
            ) : (
              <Segmented<DoneRange> label={t("nextActions.period")} value={filters.range} options={ranges} onChange={(v) => setParams({ range: v === 'today' ? null : v })} />
            )}
            <SelectField
              aria-label={t("nextActions.project")}
              value={filters.projectId}
              placeholder={t("nextActions.allProjects")}
              onValueChange={(value) => setParams({ project: value || null })}
              className="w-[180px]"
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </div>
        )}

        {view === 'matrix' ? (
          <MatrixView rows={rows} onMove={move} />
        ) : rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">{empty}</p>
        ) : view === 'list' ? (
          <ListView rows={rows} selectedId={selected?.id ?? null} onSelect={setSelectedId} onStart={start} onFinish={finish} />
        ) : (
          <DoneView rows={rows} now={now} selectedId={selected?.id ?? null} onSelect={setSelectedId} onReopen={reopen} />
        )}

        {actError && <p role="alert" className="m-0 text-sm text-destructive">{actError}</p>}

        {toast && (
          <div role="status" className="absolute inset-x-8 bottom-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sm">
            <span className="min-w-0 truncate">{t("nextActions.finished", { title: toast.title })}</span>
            <span className="flex flex-none items-center gap-1">
              <button type="button" onClick={undoFinish} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-semibold">{t("nextActions.undo")}</button>
              <button type="button" aria-label={t("nextActions.dismiss")} onClick={() => setToast(null)} className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground">
                <X size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </span>
          </div>
        )}
      </section>

      {view === 'list' && selected && (
        <TaskDetail
          key={selected.id}
          task={selected}
          projects={projects}
          error={saveError}
          onSave={(edit) => update(selected.id, edit)}
          onStart={() => start(selected)}
          onFinish={() => finish(selected)}
          onBackToInbox={() => backToInbox(selected)}
        />
      )}
      {view === 'done' && selected && (
        <DoneDetail
          key={selected.id}
          task={selected}
          onReopen={() => reopen(selected)}
          onGoToProject={() => selected.projectId && navigate(`/projects/${selected.projectId}`)} // ADAPT: Projects step
        />
      )}
    </main>
  )
}