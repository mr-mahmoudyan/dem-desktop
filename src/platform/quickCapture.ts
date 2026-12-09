import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

export const quickCapture = {
  saveText: (text: string) => invoke<void>('quick_capture_text', { text }),
  /** Resolves with how many files were added; rejects with the first error (the others are still added). */
  saveFiles: (paths: string[]) => invoke<number>('quick_capture_files', { paths }),
  hide: () => invoke<void>('hide_quick_capture'),
  /** The window was shown again (tray item or shortcut). Returns an unsubscribe function. */
  onOpened: (cb: () => void): Promise<() => void> => listen('quick-capture-opened', () => cb()),
}