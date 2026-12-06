import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import type { ClarifyInput, InboxKind, InboxSort } from '@/core/inbox/types'
import { inboxRepository } from '@/platform/inboxRepository'
import { projectRepository } from '@/platform/tauri/projects'

const KINDS: InboxKind[] = ['text', 'voice', 'image', 'file']

export interface ProjectOption {
  id: string
  name: string
}

export async function inboxLoader({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams
  const type = params.get('type')
  const kind = KINDS.find((k) => k === type)
  const search = params.get('q') ?? ''
  const sort: InboxSort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'

  const [items, openCount, projects] = await Promise.all([
    inboxRepository.list({ kind, search, sort }),
    inboxRepository.countOpen(),
    projectRepository.list(),
  ])
  const options: ProjectOption[] = projects.map((p) => ({ id: p.id, name: p.title }))
  return { items, openCount, projects: options, query: { kind, search, sort } }
}

export type InboxIntent =
  | { intent: 'capture-text'; text: string }
  | { intent: 'capture-files'; paths: string[] }
  | { intent: 'clarify'; input: ClarifyInput }
  | { intent: 'trash'; id: string }
  | { intent: 'restore'; id: string }

export type InboxActionData = { ok: true } | { ok: false; error: string }

// Rust already sends sanitized strings. Anything else gets a generic message.
const message = (e: unknown) => (typeof e === 'string' && e ? e : 'Something went wrong. Try again')

export async function inboxAction({ request }: ActionFunctionArgs): Promise<InboxActionData> {
  const body = (await request.json()) as InboxIntent
  try {
    switch (body.intent) {
      case 'capture-text':
        await inboxRepository.captureText(body.text)
        break
      case 'capture-files': {
        let failed: string | null = null
        for (const path of body.paths) {
          try {
            await inboxRepository.captureFile(path)
          } catch (e) {
            failed ??= message(e)
          }
        }
        if (failed) return { ok: false, error: failed }
        break
      }
      case 'clarify':
        await inboxRepository.clarify(body.input)
        break
      case 'trash':
        await inboxRepository.trash(body.id)
        break
      case 'restore':
        await inboxRepository.restore(body.id)
        break
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: message(e) }
  }
}