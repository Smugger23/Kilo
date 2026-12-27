# Kilo

A personal, offline-first Android gym tracker PWA. Everything stays on your phone in IndexedDB—no accounts, no cloud, no tracking.

## Features

- **OLED Dark UI**: Low-glare `#09090B` theme built for late-night gym sessions with large one-handed `−` / `+` steppers.
- **Real-Time Auto-Save**: Every tap, edit, and running rest timer is persisted straight to IndexedDB so Android backgrounding never loses a set.
- **Machine Adjustments & Photos**: Flexible key-value setup fields (e.g., `Seat: 5`, `Back: 5`, `Height: 14`), notes, and auto-compressed machine photos shown right at the top of each exercise.
- **Upper / Lower Rotation**: Auto-suggests the next workout day based on your last session, with quick switching, mid-workout swapping (*Just for today* or *Update split*), and an editable exercise library.
- **Working Sets & Decimal kg**: Supports weighted lifts (down to `0.25 kg` decimals), bodyweight (`BW`), weighted bodyweight (`+kg`), and assisted (`-kg`).
- **Beat-Last & PR Highlights**: Inline `Last:` cues turn emerald green when you beat your previous session, plus automatic `PR` badges.
- **Per-Exercise Rest Timer**: Heavy (`5:00`), Normal (`3:00`), or Custom presets with an auto-start toggle, `-30s`/`+30s`/`Skip`, vibration, and optional chime.
- **Progress & History**: Per-exercise SVG trend charts (Weight / e1RM), PR cards, editable workout calendar, and weekly sets per muscle group.
- **Local Backups**: JSON export/import (including photos) with storage usage readout and gentle backup reminders.

## Install on Android

1. Open **[https://smugger23.github.io/Kilo/](https://smugger23.github.io/Kilo/)** in Chrome on Android.
2. Tap the **Menu (⋮)** button in Chrome.
3. Tap **Install app** (or **Add to Home screen**).
4. Open **Kilo** from your home screen—it now works 100% offline.

## Local Preview

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
