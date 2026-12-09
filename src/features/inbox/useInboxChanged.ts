import { useEffect, useRef } from 'react'
import { useRevalidator } from 'react-router'
import { onInboxChanged } from '@/platform/events'

/** Reloads the route when the quick capture window adds to the inbox. */
export function useInboxChanged() {
  const revalidator = useRevalidator()
  const ref = useRef(revalidator)
  ref.current = revalidator

  useEffect(() => {
    let off: (() => void) | undefined
    let cancelled = false
    onInboxChanged(() => { void ref.current.revalidate() })
      .then((u) => (cancelled ? u() : (off = u)))
      .catch(() => {}) // not running inside Tauri (tests, browser preview)
    return () => {
      cancelled = true
      off?.()
    }
  }, [])
}