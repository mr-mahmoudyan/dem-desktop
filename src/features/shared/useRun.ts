import { useCallback, useState } from 'react'
import { useRevalidator } from 'react-router'

/** Rust sends sanitized strings. Anything else gets a generic message. */
export const errorMessage = (e: unknown) => (typeof e === 'string' && e ? e : 'Something went wrong. Try again')

/** Runs a repository call, then reloads the route data. Keeps the last error for display. */
export function useRun() {
  const revalidator = useRevalidator()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> => {
      setBusy(true)
      setError(null)
      try {
        const value = await fn()
        await revalidator.revalidate()
        return { ok: true, value }
      } catch (e) {
        setError(errorMessage(e))
        return { ok: false }
      } finally {
        setBusy(false)
      }
    },
    [revalidator],
  )
  return { run, error, busy, clearError: () => setError(null) }
}