# Structure — Hydraulic Press

- `index.html` HUD markup + Verse8 size script
- `src/main.ts` entry
- `src/game.ts` loop, press state machine (contact, squash or hold-then-break, payout, swap)
- `src/economy.ts` item table and rules (unit-tested in `economy.test.ts`)
- `src/effects.ts` shards, juice drops and splats, metal buckling
- `src/audio.ts` recorded clips only (lazy load, small LRU, motor and tension loops)
- `src/items/` 3D models: `kit.ts` helpers, one file per zone, `index.ts` merges them
- `src/scene.ts` renderer, press model, shared caches
- `src/icons.ts` collection icons
- `src/hud.ts` HUD, lever, next-zone button, collection book, settings, tutorial
- `src/i18n.ts` English/Korean strings
- `src/platform.ts` storage and device APIs (swap for other platforms)
- `public/sfx/` sound clips
