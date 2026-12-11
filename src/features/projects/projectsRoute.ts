import type { LoaderFunctionArgs } from 'react-router'
import { parseStatus } from '@/core/projects/logic'
import type { ProjectDetail, ProjectStatus } from '@/core/projects/types'
import { periodStarts } from '@/core/time'
import { projectsRepository as repo } from '@/platform/projectsRepository'

/**
 * /projects/:projectId?status=...
 * The tab comes from ?status, else from the project in the URL (so "Go to project" lands on the right tab),
 * else Active. A project that is not in the shown tab, or is gone, gives way to the first one in the tab.
 */
export async function projectsLoader({ request, params }: LoaderFunctionArgs) {
  const sinceWeek = periodStarts(new Date()).week
  const explicit = parseStatus(new URL(request.url).searchParams.get('status'))

  let detail: ProjectDetail | null = null
  if (params.projectId) detail = await repo.detail(params.projectId, sinceWeek).catch(() => null)

  const status: ProjectStatus = explicit ?? detail?.status ?? 'active'
  const rows = await repo.rows(status)
  if (detail && detail.status !== status) detail = null
  if (!detail && rows[0]) detail = await repo.detail(rows[0].id, sinceWeek)

  return { status, rows, detail }
}