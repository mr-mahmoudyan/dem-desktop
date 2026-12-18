import type { TrashRow } from './types'

const DAY = 86_400_000

/** A row at or below this many days left goes under "Deleted for good soon". */
export const SOON_DAYS = 3

export const daysLeft = (expiresAt: number, now: number) => Math.max(0, Math.ceil((expiresAt - now) / DAY))

export function groupTrash(rows: TrashRow[], now: number): { soon: TrashRow[]; earlier: TrashRow[] } {
  const soon: TrashRow[] = []
  const earlier: TrashRow[] = []
  for (const r of rows) (daysLeft(r.expiresAt, now) <= SOON_DAYS ? soon : earlier).push(r)
  return { soon, earlier }
}