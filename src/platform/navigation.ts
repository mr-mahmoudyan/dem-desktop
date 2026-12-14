import { listen, type UnlistenFn } from "@tauri-apps/api/event";

/** Other windows (the floating timer's menu, the popover) ask the main window to open a page. */
export const navigation = {
  onNavigate: (handler: (path: string) => void): Promise<UnlistenFn> =>
    listen<string>("navigate", (event) => handler(event.payload)),
};