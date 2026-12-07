import { useCallback, useEffect, useState } from 'react'
import type { Subtask } from '@/core/next-actions/types'
import { nextActionsRepository as repo } from '@/platform/nextActionsRepository'

const message = (e: unknown) => (typeof e === 'string' && e ? e : 'Something went wrong. Try again')

export function useSubtasks(taskId: string) {
  const [items, setItems] = useState<Subtask[]>([])
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setItems(await repo.subtasks(taskId))
  }, [taskId])

  useEffect(() => {
    let alive = true
    repo.subtasks(taskId).then((s) => alive && setItems(s)).catch((e) => alive && setError(message(e)))
    return () => { alive = false }
  }, [taskId])

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      await reload()
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }, [reload])

  return {
    items,
    error,
    add: (title: string) => run(() => repo.addSubtask(taskId, title)),
    toggle: (id: string, done: boolean) => run(() => repo.setSubtaskDone(id, done)),
    remove: (id: string) => run(() => repo.deleteSubtask(id)),
  }
}