# Project Context — Kilo

## Tech Stack
- Zero-build static PWA: Vanilla HTML5, CSS3, ES Modules (no Node/npm/bundler)
- Storage: IndexedDB (`kilo-db`, v1) — 100% local, offline-first
- Offline: Service Worker (`sw.js`, cache-first `kilo-v6`) + `manifest.webmanifest`
- Hosting: GitHub Pages (`https://smugger23.github.io/Kilo/`) — all paths must be relative (`./`)

## Folder Structure
- `index.html` — App shell, bottom nav, rest-timer bar, modal `<dialog>`
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA metadata, offline cache, icons
- `css/styles.css` — OLED dark design system (`#09090B` bg, `#6366F1` indigo, `#34D399` emerald)
- `js/app.js` — Boot, IndexedDB hydration, router, modal/toast helpers
- `js/db.js` — IndexedDB wrapper, JSON export/import validation, storage estimate
- `js/seed.js` — Starter Upper/Lower split, ~66 exercises, sheet setups & Day-0 baseline
- `js/analytics.js` — Beat-last, PRs, e1RM, weekly muscle volume, split rotation
- `js/timer.js` — Timestamp-based rest timer (`endsAt` persisted in `activeSession`)
- `js/image.js` — Client-side machine photo compression (`<= 800px` WebP/JPEG)
- `js/utils.js` — Escaping, kg/decimal formatting, date helpers, IDs
- `js/components/charts.js` — Pure SVG line chart & horizontal volume bars
- `js/views/` — `workout.js`, `splits.js`, `progress.js`, `settings.js`

## Commands
- Local preview: `python -m http.server 8080` (open `http://localhost:8080`)
- No build step or test runner required.

## Conventions & Rules
- Use relative `./` paths everywhere for GitHub Pages `/Kilo/` subpath compatibility.
- Escape all user-entered strings with `esc()` before inserting into HTML.
- Persist `activeSession` (including `timer`) on every tap/edit in `workout.js`.
- Units are `kg` only; preserve decimals (`8.75`, `77.5`). No rep ranges; working sets only.
- Exclude `isBaseline: true` sessions from weekly volume and split rotation.
- Optional 2-in-1 split slots use `altExerciseId` (at most 1 alt; auto-picks most recently logged).
- Active cards auto-collapse when done, support tapping title for history/PR peek, and store per-session `sessionNote`.
- Bump `CACHE_NAME` in `sw.js` whenever cached assets change.
