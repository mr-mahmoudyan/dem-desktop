# DEM

**Time. Energy. Clarity.**

DEM is a personal productivity and life-management app for the desktop, Linux first. It brings capture, clarifying, task and project management, focus sessions, time tracking, habits, notes, and reviews into one calm, local-first system.

The name is inspired by the Kurdish word *dem*. Check linguistic claims with reliable Kurdish-language sources and specify the dialect before publishing them.

> **Status:** Early development. Desktop first, Linux first. Features are still being built and verified on real machines.

## What works today

- App shell with sidebar, routing, and light/dark/system theme
- Local SQLite database with migrations and data layers for tasks and projects
- **Pomodoro:** 25/5/15 minute sessions, a long break after every fourth focus session, pause, reset, skip, and auto-start of the next session
- Session state is stored in the database; end-of-session chime and notification are handled in Rust
- Inbox: text and file capture, filters, search, clarify flow, and Trash link
- Quick capture: always-on-top window, top-bar icon, and `dem --capture` command
- Next actions: List, Matrix (Eisenhower), and Done views, with task details and subtasks
- Waiting for, Maybe one day, Reference (notes, folders, tags, attachments), and Trash (14-day retention)
- System tray, always-on-top floating timer, hide-on-close while a session runs, and single-instance handling

Not built yet: Break and Deep focus screens, Mini timer popover, Projects, Habits, Settings, Profile, Calendar, Review, Reports, Assistant, accounts, and billing. Voice, photo, and screenshot capture are planned for later.

Still to verify on a real machine: tray menus, chime and notifications while the window is hidden, quick capture window and icon, file drag-and-drop, and visual comparisons with the design.

## Principles

- **Free your resources.** Time, energy, and mental capacity are limited. DEM helps you spend them on purpose.
- **Discipline creates freedom.** Organizing commitments gives your mind space.
- **Calm by design.** One accent color, quiet surfaces, no gamification, no vanity metrics.
- **Local-first.** Your data stays on your device.

## Tech stack

- [Tauri 2](https://tauri.app) (Rust) for the desktop shell and database layer
- SQLite via `rusqlite`, accessed only from Rust through narrow commands
- React, TypeScript, and Vite
- React Router in data mode
- Tailwind CSS v4 and shadcn/ui
- pnpm

## Requirements (Linux)

- Node.js (LTS) and pnpm
- Rust (via [rustup](https://rustup.rs))
- System packages (Debian/Ubuntu):

```bash
sudo apt update
sudo apt install build-essential pkg-config libwebkit2gtk-4.1-dev libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev libasound2-dev
```

For other distributions, see the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

## Getting started

```bash
git clone git@github.com:mr-mahmoudyan/dem-desktop.git
cd dem-desktop
pnpm install
pnpm tauri dev
```

The first run compiles the Rust side and may take a few minutes.

If the window is blank on Wayland (common with NVIDIA), try:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 pnpm tauri dev
```

## Scripts and checks

| Command | Description |
| --- | --- |
| `pnpm tauri dev` | Run the desktop app in development |
| `pnpm dev` | Run the frontend in a browser (without the desktop database) |
| `pnpm build` | Type-check and build the frontend |
| `pnpm test` | Run the TypeScript unit and page tests |
| `cd src-tauri && cargo test` | Run the Rust tests |
| `pnpm tauri build` | Build a release bundle |

Before committing, run `pnpm build`, `pnpm test`, and `cd src-tauri && cargo test`. Date logic uses local time, so it is also useful to run `TZ=Asia/Tokyo pnpm test`.

## Project structure

```text
src/
  app/          App shell, routing, theme
  components/   Shared UI, icons, and logo
  core/         Domain types, repository interfaces, pure logic and tests
  features/     Feature pages and components
  platform/     Adapters to Tauri commands, events, dialogs, and plugins
src-tauri/
  migrations/   Append-only SQL migrations
  src/db/       SQLite access, organized by entity
  src/commands/ Tauri commands exposed to the UI
```

Keep `src/core` and `src/features` free of Tauri imports. Platform-specific behavior goes through `src/platform`.

## Data and conventions

- The database is opened from Rust only, never from the webview. On Linux it is at `~/.local/share/tech.reyun.dem/dem.db`.
- Migrations are append-only. Never edit a migration that has shipped; add the next numbered migration.
- IDs are UUIDv7 generated on the client so records can sync later.
- Timestamps are Unix milliseconds in UTC. Due dates and other calendar dates are `"YYYY-MM-DD"` strings in the user's local time.
- Deletes are soft (`deleted_at`). Trash retains items for 14 days, then a background pass removes them permanently, including their files.
- Rust functions take `now` (and IDs) as parameters so they can be tested without a clock.
- Errors sent to the UI are short, sanitized strings; details are logged in Rust.
- Writes involving multiple rows use one transaction. Clarifying an Inbox item creates the destination record and updates the item together, or neither.
- Pure logic belongs in `src/core`, with tests alongside it; features own their pages.

The data model includes tasks (next, waiting, someday, or done), projects, subtasks, focus sessions, settings, Inbox items, notes, folders, tags, and attachments. Files live alongside the database in the app data folder, under `inbox_files/` and `note_files/`.

## Quick capture

Capture from the top-bar icon (D with a plus), the Quick capture item in the Pomodoro tray menu, or `dem --capture`.

To bind a key in GNOME, open **Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts** and add `dem --capture` as the command (use the full path to the binary while developing). For example, bind it to Super+Shift+Space.

In the window, Enter saves, Shift+Enter adds a line, and Esc closes while keeping the draft. The first line is the title and the rest is the note. Add files with the button or by dragging them into the window.

## Linux desktop notes

- GNOME may hide tray icons unless an AppIndicator extension is installed. Linux tray icons open a menu rather than reacting to a direct click; the desktop environment controls their placement.
- On Wayland, global shortcuts inside the app are not reliable. Use a GNOME custom shortcut as described above.
- The app uses XWayland (`GDK_BACKEND=x11`) for always-on-top floating and quick-capture windows on supported GNOME setups.
- The chime is played from Rust because a hidden webview cannot reliably start audio. Building needs `libasound2-dev`.
- With a session running, closing the main window hides it and the session continues. Starting DEM again brings the main window back. Without a running session, the app quits.

## Design

The UI follows the "DEM - Desktop" design: light and dark themes, DM Sans for text, Fraunces Light for timer numerals, and one amber accent for progress and marks.

| Token | Light | Dark |
| --- | --- | --- |
| Ground | `#F4F2ED` | `#17191E` |
| Surface | `#FBFAF7` | `#202329` |
| Sunken | `#E9E5DA` | `#2B2E36` |
| Line | `#E4E0D6` | `#363A43` |
| Ink | `#1B1D22` | `#F4F2ED` |
| Muted | `#5E6168` | `#A9ACB3` |
| Mark | `#D08A2E` | `#D08A2E` |

The first-version sidebar includes Inbox, Waiting for, Next actions, Projects, Maybe one day, Reference, Pomodoro, Habits, Profile, and Settings. Assistant, Calendar, Review, and Reports remain hidden for now; Trash has a route but no sidebar link.

## Known gaps

- Starting focus from a task still needs `setFocusTarget` in `src/features/next-actions/startFocus.ts` wired to the Pomodoro focus target.
- The focus target and theme are stored in localStorage and should move to the `setting` table.
- The Pomodoro panel should show the real subtasks from the `subtask` table.
- The Inbox's "Hide clarify panel" preference is not persisted yet.
- Recurrence is deferred until Habits and Calendar.
- Attachments can be added and removed but not opened yet.
- A Projects page is needed for the "Go to project" links, which point to `/projects/:id`.

## Roadmap

1. ✅ Project foundation, design tokens, app shell
2. ✅ Local database and core data layers
3. ✅ Pomodoro timer, tray, floating timer, and quick capture foundations
4. ✅ Inbox, Next actions, Waiting for, Maybe one day, Reference, and Trash
5. Break and Deep focus screens, and Mini timer popover
6. Projects
7. Habits
8. Settings and Profile
9. Calendar, Review, and Reports
10. Hosted-plan features (accounts, billing, Assistant)

## Contributing

Contribution guidelines will be added once the first version is stable.

## License

To be decided.
