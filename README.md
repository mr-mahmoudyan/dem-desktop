# DEM

**Time. Energy. Clarity.**

DEM is a personal productivity system for managing time, energy, attention, and commitments. It brings Getting Things Done (GTD), tasks, projects, calendar, focus sessions, time tracking, habits, notes, and reviews into one calm, local-first app.

The name is inspired by the Kurdish word *dem*, which relates to time, a moment, and breath.

> **Status:** early development. Desktop first, Linux first. Nothing here is stable yet.

## What works today

- App shell with sidebar, routing, and light/dark/system theme
- Local SQLite database with migrations (tasks, projects, focus sessions)
- **Pomodoro:** 25/5/15 minute sessions, a long break after every 4th focus session, pause, reset, skip, and auto-start of the next session
- Sessions survive the app being closed or killed: the end time is stored, so the timer resumes with the correct time left
- Sound and desktop notification when a session ends
- Choose a project and task to focus on, with time per task, per project, and per day, week, and month
- System tray icon and menu, plus an always-on-top floating timer
- Closing the window keeps a running session going in the background

Everything else in the design (Inbox, Next actions, Waiting for, Projects, Habits, Reference, Trash, and the rest) is still to come.

## Principles

- **Free your resources.** Time, energy, and mental capacity are limited. DEM helps you spend them on purpose.
- **Discipline creates freedom.** Organizing commitments gives your mind space.
- **Calm by design.** One accent color, quiet surfaces, no gamification, no vanity metrics.
- **Local-first.** Your data stays on your device.

## Tech stack

- [Tauri 2](https://tauri.app) (Rust) for the desktop shell and the database layer
- SQLite via `rusqlite`; the webview never gets raw SQL access, only narrow commands
- React, TypeScript, and Vite
- Tailwind CSS v4 and shadcn/ui

## Requirements (Linux)

- Node.js (LTS) and pnpm
- Rust (via [rustup](https://rustup.rs))
- System packages (Debian/Ubuntu):

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

For other distributions, see the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

## Getting started

```bash
git clone git@github.com:mr-mahmoudyan/dem-desktop.git
cd dem
pnpm install
pnpm tauri dev
```

The first run compiles the Rust side and takes a few minutes.

If the window is blank on Wayland (common with NVIDIA), try:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 pnpm tauri dev
```

## Scripts

| Command | Description |
| --- | --- |
| `pnpm tauri dev` | Run the desktop app in development |
| `pnpm dev` | Run the frontend only, in the browser (no database) |
| `pnpm build` | Type-check and build the frontend |
| `pnpm test` | Run the TypeScript unit tests |
| `cd src-tauri && cargo test` | Run the Rust tests (database and timer logic) |
| `pnpm tauri build` | Build a release bundle |
| `pnpm tauri icon icons/app-icon-dark.png` | Regenerate the app icons |

## Project structure

```
src/
  app/          App shell, routing, theme
  components/   Shared UI (shadcn/ui, icons, logo)
  core/         Domain types, repository interfaces, timer and time logic (no Tauri imports)
  features/     Feature modules (pomodoro, mini timer, settings, ...)
  platform/     Adapters to the desktop shell (database commands, events, notifications, sound)
src-tauri/
  migrations/   Append-only SQL migrations
  src/db/       SQLite access, one module per entity
  src/commands/ Tauri commands exposed to the UI
  src/tray.rs   Tray icon, tray menu, floating timer window
```

Keep `core/` and `features/` free of Tauri imports. Anything platform-specific goes through `platform/`.

## Your data

DEM stores everything in one SQLite file on your device. On Linux it is at `~/.local/share/tech.reyun.dem/dem.db`. Migrations only ever add; a database from a newer version of DEM is refused rather than damaged.

## Linux desktop notes

- **Tray icon:** Linux tray icons show a menu, not a click popover. Whether the time text next to the icon is displayed depends on your desktop environment; the first line of the menu always shows it.
- **GNOME:** stock GNOME hides tray icons unless an AppIndicator extension is installed. The floating timer works without it, and starting DEM again brings the main window back.
- **Closing the window:** with a session running, the window hides and the session continues. With nothing running, the app quits.

## Design

The UI follows the "DEM - Desktop" design: light and dark themes, DM Sans for text, Fraunces Light for timer numerals, and a single amber mark used only for progress.

| Token | Light | Dark |
| --- | --- | --- |
| Ground | `#F4F2ED` | `#17191E` |
| Surface | `#FBFAF7` | `#202329` |
| Sunken | `#E9E5DA` | `#2B2E36` |
| Line | `#E4E0D6` | `#363A43` |
| Ink | `#1B1D22` | `#F4F2ED` |
| Muted | `#5E6168` | `#A9ACB3` |
| Mark | `#D08A2E` | `#D08A2E` |

## Roadmap

1. ✅ Project foundation, design tokens, app shell
2. ✅ Local database
3. ✅ Pomodoro timer, project and task focus, time totals
4. ✅ Tray icon, floating timer, keep-running in the background
5. Inbox and quick capture
6. Next actions, Waiting for, Reference, Trash
7. Break and Deep focus screens
8. Projects, Habits
9. Settings, Profile
10. Sync, Review, Reports (version 2)

## Contributing

Contribution guidelines will be added once the first version is stable.

## License

To be decided.