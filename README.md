# DEM

**Time. Energy. Clarity.**

DEM is a personal productivity system for managing time, energy, attention, and commitments. It brings Getting Things Done (GTD), tasks, projects, calendar, focus sessions, time tracking, habits, notes, and reviews into one calm, local-first app.

The name is inspired by the Kurdish word *dem*, which relates to time, a moment, and breath.

> **Status:** early development. Desktop first, Linux first. Nothing here is stable yet.

## Principles

- **Free your resources.** Time, energy, and mental capacity are limited. DEM helps you spend them on purpose.
- **Discipline creates freedom.** Organizing commitments gives your mind space.
- **Calm by design.** One accent color, quiet surfaces, no gamification, no vanity metrics.
- **Local-first.** Your data lives on your device. All local functionality is free.

## Tech stack

- [Tauri 2](https://tauri.app) (Rust) for the desktop shell
- React, TypeScript, and Vite
- Tailwind CSS v4 and shadcn/ui
- SQLite for local storage (planned)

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
git clone <repository-url>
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
| `pnpm dev` | Run the frontend only, in the browser |
| `pnpm build` | Type-check and build the frontend |
| `pnpm tauri build` | Build a release bundle |

## Project structure

```
src/
  app/          App shell, routing, layout
  features/     Feature modules (inbox, pomodoro, ...)
  core/         Domain logic and types (no Tauri imports)
  platform/     Platform adapters (Tauri now; web and mobile later)
src-tauri/      Rust side of the desktop app
```

Keep `core/` and `features/` free of Tauri imports. Anything platform-specific (storage, notifications, tray, window control) goes through `platform/`.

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

1. Project foundation and design tokens
2. App shell: sidebar, layout, routing
3. Local database
4. Inbox
5. Pomodoro and focus sessions
6. Tasks, projects, calendar, time tracking, habits, notes, reviews

## Contributing

Contribution guidelines will be added once the first version is stable.

## License

To be decided.