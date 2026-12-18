import { useState } from 'react'
import { useTranslation } from '@/app/i18n'
import { useLoaderData, useNavigate } from 'react-router'
import { ROUTES } from '@/app/routes'
import { progressPercent } from '@/core/projects/logic'
import type { ProjectEdit, ProjectStatus, ProjectTask } from '@/core/projects/types'
import { formatHm } from '@/core/time'
import { Segmented, inputClass, outlineButton } from '@/features/inbox/ui'
import { UndoBar } from '@/features/shared/UndoBar'
import { useRun } from '@/features/shared/useRun'
import { cn } from '@/lib/utils'
import { nextActionsRepository as tasksRepo } from '@/platform/nextActionsRepository'
import { projectsRepository as repo } from '@/platform/projectsRepository'
import { trashRepository } from '@/platform/trashRepository'
import { ProjectDetail } from './ProjectDetail'
import { focusOnProject, focusOnTask } from './startFocus'
import { projectsLoader } from './projectsRoute'

export function ProjectsPage() {
  const { t } = useTranslation()
  const { status, rows, detail } = useLoaderData<typeof projectsLoader>()
  const navigate = useNavigate()
  const { run, error, busy } = useRun()

  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [undo, setUndo] = useState<{ message: string; onUndo: () => void } | null>(null)

  const openTab = (s: ProjectStatus) => navigate(s === 'active' ? ROUTES.projects : `${ROUTES.projects}?status=${s}`)
  const open = (id: string) => navigate(`${ROUTES.projects}/${id}?status=${status}`)

  async function create() {
    const title = name.trim()
    if (!title) return
    const r = await run(() => repo.create(title))
    if (r.ok) {
      setName('')
      setAdding(false)
      navigate(`${ROUTES.projects}/${r.value.id}`)
    }
  }

  async function addTask(title: string) {
    if (!detail) return false
    return (await run(() => repo.addTask(detail.id, title))).ok
  }

  async function trash() {
    if (!detail) return
    const { id, title } = detail
    const r = await run(() => repo.trash(id))
    if (r.ok) {
      setUndo({
        message: t("projects.movedToTrash", { title }),
        onUndo: () => {
          setUndo(null)
          void run(() => trashRepository.restore('project', id))
        },
      })
    }
  }

  const startFocus = (go: () => void) => {
    go()
    navigate(ROUTES.pomodoro)
  }
  const statusOptions = (['active', 'someday', 'done'] as ProjectStatus[]).map((value) => ({
    value,
    label: t(`projects.statusOptions.${value}`),
  }))

  return (
    <main className="flex min-h-full min-w-0 flex-1">
      <section aria-label={t("projects.pageLabel")} className="flex w-[440px] flex-none flex-col gap-5 border-e border-border px-6 py-8">
        <div className="flex items-center justify-between">
          <h1 className="m-0 text-[26px] font-semibold">{t("projects.title")}</h1>
          <button type="button" className={outlineButton} onClick={() => setAdding(true)}>
            + {t("projects.newProject")}
          </button>
        </div>

        <div>
          <Segmented<ProjectStatus> label={t("projects.status")} value={status} options={statusOptions} onChange={openTab} />
        </div>

        {adding && (
          <input
            autoFocus
            aria-label={t("projects.newProjectName")}
            placeholder={t("projects.projectName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create()
              if (e.key === 'Escape') {
                setAdding(false)
                setName('')
              }
            }}
            className={inputClass}
          />
        )}

        {error && (
          <p role="alert" className="m-0 text-sm text-destructive">
            {error}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="m-0 border-t border-border pt-6 text-sm text-muted-foreground">{t(`projects.empty.${status}`)}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {rows.map((p) => {
              const selected = p.id === detail?.id
              const percent = progressPercent(p)
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => open(p.id)}
                    className={cn(
                      'flex w-full cursor-pointer flex-col gap-2.5 rounded-xl border bg-card px-4 py-3.5 text-start',
                      selected ? 'border-foreground' : 'border-border',
                    )}
                  >
                    <span className="flex justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{p.title}</span>
                      <span className="flex-none text-xs text-muted-foreground">{formatHm(p.focusedMs)}</span>
                    </span>
                    <span
                      role="progressbar"
                      aria-label={t("projects.progressLabel", { title: p.title })}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="block h-1 rounded-sm bg-border"
                    >
                      <span className="block h-full rounded-sm bg-foreground" style={{ width: `${percent}%` }} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {p.taskTotal === 0
                        ? t("projects.noSubtasks")
                        : t("projects.progress", { count: p.taskTotal, done: p.taskDone, total: p.taskTotal })}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="relative flex min-w-0 flex-1">
        {detail ? (
          <ProjectDetail
            key={detail.id}
            detail={detail}
            busy={busy}
            onSave={(edit: ProjectEdit) => void run(() => repo.update(detail.id, edit))}
            onStart={() =>
              startFocus(() => {
                const next = detail.tasks.find((t) => !t.done) ?? null
                focusOnProject(detail, next)
              })
            }
            onStartTask={(t: ProjectTask) => startFocus(() => focusOnTask(detail, t))}
            onToggle={(t: ProjectTask) => void run(() => (t.done ? tasksRepo.reopen(t.id) : tasksRepo.finish(t.id)))}
            onAddTask={addTask}
            onSetStatus={(s) => void run(() => repo.setStatus(detail.id, s))}
            onTrash={() => void trash()}
          />
        ) : (
          <p className="m-0 p-12 text-sm text-muted-foreground">{t("projects.selectProject")}</p>
        )}
        {undo && <UndoBar message={undo.message} onUndo={undo.onUndo} onClose={() => setUndo(null)} />}
      </div>
    </main>
  )
}