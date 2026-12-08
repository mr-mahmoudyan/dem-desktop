import type { LoaderFunctionArgs } from 'react-router'
import { scopeFromParam } from '@/core/reference/logic'
import { projectRepository } from '@/platform/tauri/projects'
import { referenceRepository as repo } from '@/platform/referenceRepository'

export interface Option {
  id: string
  name: string
}

export async function referenceLoader({ request }: LoaderFunctionArgs) {
  const p = new URL(request.url).searchParams
  const scope = scopeFromParam(p.get('scope'))
  const search = p.get('q') ?? ''
  const [notes, folders, tags, projects] = await Promise.all([
    repo.list({ scope, search }),
    repo.folders(),
    repo.tags(),
    projectRepository.list(),
  ])
  const options: Option[] = projects.map((x) => ({ id: x.id, name: x.title })) // Project has `title`
  return { notes, folders, tags, projects: options, scope, search }
}