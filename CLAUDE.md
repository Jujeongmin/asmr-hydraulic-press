# Hydraulic Press (Verse8)

ASMR hydraulic press: pull a lever, crush squishies, snacks, glass fruit, keycaps and treasure with real-sounding SFX, earn gold, upgrade, open zones. Endless: after zone 5 the world repeats in a new material (Golden, Icy, ...). No rebirth.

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
- `src/economy.ts` pure rules: 5 zones x 10 items (boss last), material worlds, daily item, delivery boxes, upgrade costs, save format. Tested in `economy.test.ts`. Balance was tuned with a greedy pacing sim: zone 1 opens ~5 min, world 2 ~26 min.
- `src/icons.ts` collection icons baked once into a render target on the main renderer.
- `src/game.ts` loop and press state machine (ready -> broken -> swap).
- `src/scene.ts` renderer, press model, shared material/texture caches (never disposed).
- `src/items3d.ts` procedural item models (per-item geometry, disposed on removal).
- `src/effects.ts` shards, juice drops (one InstancedMesh), metal crumple.
- `src/audio.ts` recorded clips in `public/sfx` (PixelLab, normalized mono mp3) with synth fallback.
- `src/hud.ts` DOM HUD, lever (tap or pull down), settings.
- `src/i18n.ts` English default, Korean in Settings.
- `src/platform.ts` storage/vibrate/visibility. Progress is local to the device for now; moving it to Verse8 Global User State is a TODO.

## Rules
- Players are as young as 10: very little text, big numbers and icons, nothing to lose.
- Return hooks: collection silhouettes, daily item, delivery boxes (1/hour away, max 8). No attendance rewards.
- Items must stay in a believable crush order (a rubber duck is weaker than a glass bottle). Made-up items are allowed.
- Sounds: realistic by default; reward items get the same sound heavier/longer, never cartoon effects.
- Do not show material type words (soft/hard) in the UI.
- Follow `~/.claude/web-game-memory-checklist.md` for three.js/WebAudio changes.
