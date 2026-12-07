import { trashRepository } from '@/platform/trashRepository'

/** Everything in Trash. Filtering and search happen in the page. */
export async function trashLoader() {
  return { rows: await trashRepository.list({}), now: Date.now() }
}