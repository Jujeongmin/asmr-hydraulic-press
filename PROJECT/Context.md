# Context — Hydraulic Press

ASMR hydraulic press toy: pull a lever, the press crushes an item the way the real thing would, with a recorded
sound for that item. Gold opens new zones of items. English by default, Korean in Settings.

## Tech Stack
- Vite + TypeScript (no React), three.js 0.160
- Web Audio playing recorded clips from `public/sfx` (no synthesized sound)
- `@agent8/gameserver` installed, not wired yet (progress is device-local)

## Critical Memory
- Read `CLAUDE.md` first: it holds the owner's design rules, deploy steps and code structure.
- Keep the `GAME_SIZE_RESPONSE` script in `index.html`, `base: "./"`, `.agent8.lock`, `.env`.
- Rename files in `public/` when their content changes (deploy cache).
