# Context — Hydraulic Press

3D hydraulic press toy game. The player pulls a lever; the press crushes an item (tomato, rubber duck, ... safe, diamond) with realistic recorded sounds, pays coins, and the player upgrades Power / Speed / Income to unlock tougher items. English by default, Korean in Settings.

## Tech Stack
- Vite + TypeScript (no React), three.js 0.160
- Web Audio (recorded clips in `public/sfx`, synth fallback)
- `@agent8/gameserver` installed, not wired yet (progress is device-local)

## Critical Memory
- Keep `GAME_SIZE_RESPONSE` script in `index.html`, `base: "./"`, `.agent8.lock`, `.env`.
- Rename files in `public/` when their content changes (deploy cache).
