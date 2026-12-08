import type { LoaderFunctionArgs } from 'react-router'
import { todayIso } from '@/core/waiting/logic'
import type { WaitingFilter } from '@/core/waiting/types'
import { nextActionsRepository } from '@/platform/nextActionsRepository'
import { projectRepository } from '@/platform/tauri/projects'
import { waitingRepository } from '@/platform/waitingRepository'

const FILTERS: WaitingFilter[] = ['all', 'overdue', 'received']

export interface Option {
  id: string
  name: string
}

export async function waitingLoader({ request }: LoaderFunctionArgs) {
  const p = new URL(request.url).searchParams
  const filter = FILTERS.find((f) => f === p.get('filter')) ?? 'all'
  const today = todayIso(Date.now())
  const [rows, dueCount, projects, tasks] = await Promise.all([
    waitingRepository.list({ filter }, today),
    waitingRepository.dueCount(today),
    projectRepository.list(),
    nextActionsRepository.list({}), // candidates for "Blocks this task"
  ])
  const projectOptions: Option[] = projects.map((x) => ({ id: x.id, name: x.title })) // Project has `title`
  const taskOptions: Option[] = tasks.map((t) => ({ id: t.id, name: t.title }))
  return { filter, rows, dueCount, today, projects: projectOptions, tasks: taskOptions }
}