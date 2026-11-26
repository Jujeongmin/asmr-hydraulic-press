# Hydraulic Press (Verse8)

Pull a lever, the press crushes an item with real-sounding SFX, earn coins, upgrade, unlock tougher items.

## Deploy
- This folder is the **Verse8 original**. Remote `origin` = `gitlab.verse8.io/anjshdkdl99/game-pb52`, branch `develop`.
- **Pushing to `develop` deploys automatically.** Run the checklist below first.
- The access token lives only in `.git/config` (remote URL). Never write it in docs, commits or chat.
- A YouTube Playables build will be a separate port folder with no Verse8 remote; only `src/platform.ts` should need swapping.

## Do not delete
- `.agent8.lock`, `.env` (Verse8 project identity)
- The `GAME_SIZE_RESPONSE` script in `index.html` (Verse8 iframe asks for the game size)
- `base: "./"` in `vite.config.ts`
- Do not add the template's Tailwind/PostCSS config back.

## Before every push
1. `npm test` and `npm run typecheck`
2. `npm run build`, then check `dist/index.html` still contains `GAME_SIZE_RESPONSE`
3. `git ls-files -o -i --exclude-standard` shows no runtime asset ignored by git
4. Changing a file in `public/` (e.g. a sound): give it a **new file name** (`-v2`); the deploy server caches by name.

## Dev
- `npm run dev` on port **5291**.
- Safe-area insets are not used (game runs inside the Verse8 iframe).

## Structure
- `src/economy.ts` pure rules: item table (real-world crush order), upgrade costs, item picking, save format. Tested in `economy.test.ts`.
- `src/game.ts` loop and press state machine (ready -> broken -> swap).
- `src/scene.ts` renderer, press model, shared material/texture caches (never disposed).
- `src/items3d.ts` procedural item models (per-item geometry, disposed on removal).
- `src/effects.ts` shards, juice drops (one InstancedMesh), metal crumple.
- `src/audio.ts` recorded clips in `public/sfx` (PixelLab, normalized mono mp3) with synth fallback.
- `src/hud.ts` DOM HUD, lever (tap or pull down), settings.
- `src/i18n.ts` English default, Korean in Settings.
- `src/platform.ts` storage/vibrate/visibility. Progress is local to the device for now; moving it to Verse8 Global User State is a TODO.

## Rules
- Items must stay in a believable crush order (a rubber duck is weaker than a glass bottle). Made-up items are allowed.
- Sounds: realistic by default; reward items get the same sound heavier/longer, never cartoon effects.
- Do not show material type words (soft/hard) in the UI.
- Follow `~/.claude/web-game-memory-checklist.md` for three.js/WebAudio changes.
