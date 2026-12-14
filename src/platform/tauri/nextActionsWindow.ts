import { invoke } from '@tauri-apps/api/core'
import { ROUTES } from '@/app/routes'

export const nextActionsWindow = {
  show: () => invoke<void>('show_next_actions_window'),
  hide: () => invoke<void>('hide_next_actions_window'),
  openMain: () => invoke<void>('open_main_at', { path: ROUTES.next }),
}
