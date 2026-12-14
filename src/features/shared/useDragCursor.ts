import { useEffect, useRef, type MouseEvent } from 'react'

export function useDragCursor() {
  const dragRegion = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const resetCursor = () => {
      if (dragRegion.current) dragRegion.current.style.cursor = ''
    }

    window.addEventListener('mouseup', resetCursor, true)
    return () => window.removeEventListener('mouseup', resetCursor, true)
  }, [])

  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button, input, textarea, select, a, [role="button"]')) return
    if (dragRegion.current) dragRegion.current.style.cursor = 'grabbing'
  }

  return { dragRegion, onMouseDown }
}
