import type { LoaderFunctionArgs } from 'react-router'
import { nextActionsRepository } from '@/platform/nextActionsRepository'

export async function maybeLoader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams.get('q') ?? ''
  const rows = await nextActionsRepository.listSomeday({ search })
  return { rows, search }
}