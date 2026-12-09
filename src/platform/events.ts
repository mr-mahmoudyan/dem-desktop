import { listen } from '@tauri-apps/api/event'

/** Another window (quick capture) added something to the inbox. Returns an unsubscribe function. */
export function onInboxChanged(cb: () => void): Promise<() => void> {
  return listen('inbox-changed', () => cb())
}