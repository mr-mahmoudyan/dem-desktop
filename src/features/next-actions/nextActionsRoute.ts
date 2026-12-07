import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import { doneSummary, sinceFor, startOfDay } from '@/core/next-actions/logic'
import type { DoneRange, NextView, Quadrant, TaskEdit } from '@/core/next-actions/types'
import { nextActionsRepository as repo } from '@/platform/nextActionsRepository'
import { projectRepository } from '@/platform/tauri/projects'

export interface ProjectOption {
  id: string
  name: string
}

const VIEWS: NextView[] = ['list', 'matrix', 'done']
const FILTERS: Quadrant[] = ['do_first', 'schedule', 'delegate']
const RANGES: DoneRange[] = ['today', 'week', 'month', 'all']

export async function nextActionsLoader({ request }: LoaderFunctionArgs) {
  const p = new URL(request.url).searchParams
  const view = VIEWS.find((v) => v === p.get('view')) ?? 'list'
  const search = p.get('q') ?? ''
  const projectId = p.get('project') || undefined
  const quadrant = FILTERS.find((q) => q === p.get('quadrant'))
  const range = RANGES.find((r) => r === p.get('range')) ?? 'today'
  const now = Date.now()

  const [projects, totalOpen] = await Promise.all([projectRepository.list(), repo.count()])
  const options: ProjectOption[] = projects.map((x) => ({ id: x.id, name: x.title })) // Project has `title`

  let rows
  let summary = ''
  if (view === 'done') {
    const [shown, today] = await Promise.all([
      repo.listDone({ search, projectId, since: sinceFor(range, now) }),
      repo.listDone({ since: startOfDay(now) }), // header ignores the filters
    ])
    rows = shown
    summary = doneSummary(today, now)
  } else {
    rows = await repo.list({ search, projectId, quadrant: view === 'list' ? quadrant : undefined })
  }
  return { view, rows, totalOpen, projects: options, summary, filters: { search, projectId: projectId ?? '', quadrant, range } }
}

export type NextIntent =
  | { intent: 'finish'; id: string }
  | { intent: 'reopen'; id: string }
  | { intent: 'set-quadrant'; id: string; quadrant: Quadrant }
  | { intent: 'update'; id: string; edit: TaskEdit }
  | { intent: 'back-to-inbox'; id: string }

export type NextActionData = { ok: true } | { ok: false; error: string }

const message = (e: unknown) => (typeof e === 'string' && e ? e : 'Something went wrong. Try again')

export async function nextActionsAction({ request }: ActionFunctionArgs): Promise<NextActionData> {
  const body = (await request.json()) as NextIntent
  try {
    switch (body.intent) {
      case 'finish': await repo.finish(body.id); break
      case 'reopen': await repo.reopen(body.id); break
      case 'set-quadrant': await repo.setQuadrant(body.id, body.quadrant); break
      case 'update': await repo.update(body.id, body.edit); break
      case 'back-to-inbox': await repo.backToInbox(body.id); break
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: message(e) }
  }
}