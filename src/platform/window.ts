import { getCurrentWindow } from "@tauri-apps/api/window";

/** Fullscreen for deep focus. Best effort: a desktop that refuses it still gets the screen. */
export async function setFullscreen(on: boolean): Promise<void> {
  try {
    await getCurrentWindow().setFullscreen(on);
  } catch {
    /* not available (for example in the browser) */
  }
}