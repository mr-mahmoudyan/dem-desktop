import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'

/** Native file picker. Returns absolute paths, or [] when cancelled. */
export async function pickFiles(): Promise<string[]> {
  const selected = await open({ multiple: true, directory: false })
  if (!selected) return []
  return Array.isArray(selected) ? selected : [selected]
}

/** Files dragged from the file manager onto the window. Returns an unsubscribe function. */
export function onFilesDropped(handlers: {
  onHover: (over: boolean) => void
  onDrop: (paths: string[]) => void
}): Promise<() => void> {
  return getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload
    if (p.type === 'enter' || p.type === 'over') handlers.onHover(true)
    else if (p.type === 'leave') handlers.onHover(false)
    else if (p.type === 'drop') {
      handlers.onHover(false)
      handlers.onDrop(p.paths)
    }
  })
}