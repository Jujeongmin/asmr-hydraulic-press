# Hydraulic Press (Verse8)

An ASMR hydraulic press toy. Pull a lever, the press comes down, and the item crushes the way the real thing
would, with a recorded sound for that item. Gold opens new zones of items. Target: YouTube Playables later.

## Design rules (from the owner; do not drift)
- **ASMR first, growth second.** Every item crushes in its own natural time. Pudding, marshmallow, mochi and
  other soft things give way the moment the press touches them; they must never "resist". Only really tough
  things (gems, Prince Rupert's drop) hold out. There is no power stat and nothing gets harder because of numbers.
- **Sound is never synthesized in code.** No oscillators, noise buffers or generated reverb. Every sound is a
  recorded clip in `public/sfx` (made with PixelLab). A missing clip means silence, not a synth fallback.
  Each item should have a clip that matches the real material.
- Reference is real hydraulic press footage: juicy things spray up and out like a fountain and leave splats;
  brittle things burst; plastic and metal fold. Check new effects against footage, not imagination.
- Players are as young as 10: very little text, big numbers and icons, nothing to lose, intuitive at a glance.
- Tone: comic and a little cheeky (the owner's reference is the Playable "Twerk Race"): bright studio colours,
  googly eyes on every item that panic and pop off, a camera that pushes in on the item, coins flying to the
  counter, juice on the lens. Slapstick with objects only: no blood, no realistic people or animals getting hurt.
- YouTube Playables policy (checked 2026-11-27): content must follow the Community Guidelines, MUST NOT be
  "made for kids" or target kids specifically, and must suit a general audience (13+). Never describe the game
  as a kids' game in titles, descriptions or thumbnails.
- No serving plates, saucers or boards under an item: it sits straight on the press plate (containers that are the
  item itself, like a bowl, a jar or an egg cup, are fine).
- The first-run hint on the lever shows a tap, not a pull (the lever answers both).
- No BOSS label in the UI. Item names stay on one line (the HUD shrinks the type to fit).
- Brittle piles (chips, cookies, macarons) crunch down into crumbs (`crumble`); they do not explode.
- Items keep their real look in every world (no gold/ice re-skins of food). Later worlds are marked ★2, ★3.
- Models should look made with care (rounded shapes, saturated colour, surface texture, small details). Made-up
  items are welcome. No real brands or characters.
- Reasons to come back, without attendance rewards: collection silhouettes, a daily special, delivery boxes
  earned while away (1 per hour, up to 8).
- The catalogue has 400 items in 40 zones plus 9 daily specials; every item has its own recorded clip
  (`public/sfx/crush-<id>.mp3`). New zones: a file in `src/items/`, rows in `economy.ts`, names in `i18n.ts`.
- Pacing: what keeps a player going is something new arriving all the time, not a longer wait. A zone hands out
  its ten items one by one (three at the start, each further one after 2 to 30 crushes, the finale last) and the
  Next button always shows the next arrival as a silhouette with a filling bar. Stars (1, 5, 15 crushes) pay x2
  and x3. 30% of spawns are guests from earlier zones, paid at the current zone's rate. One spawn in ten of a
  well-known item is a row of three (x3 gold). Gate, Speed price, zone-clear bonus, delivery boxes and the daily
  special all come from one curve in `economy.ts`, so upgrades and ads cannot skip the arrivals.
  A pacing bot in `economy.test.ts` fails if the first world (no ads) leaves 3.5 to 6 hours, if zone 1 takes
  over 2.5 minutes or any zone over 25. Never slow or harden the crush itself to stretch playtime.
- Break effects reach the screen for every kind of item: juice on the lens for anything juicy, flying bits
  for anything brittle. The lens itself never cracks, not even for glass: a cracked lens reads as the screen
  breaking, not the item (owner, 2026-11-27). Glass and candy throw extra bits instead.
- The press itself stays quiet (motor loop and contact thud well under the item's clip); the item is the ASMR.
- No "gold" word next to the counter; the coin icon is enough.
- Speed upgrade: 20 levels; it speeds up everything around the crush (travel, lift, clearing, next item), never
  the crush itself. It must stay worth buying (tested in `economy.test.ts`).
- Ads (rules in `src/adrules.ts`): rewarded ads are always opt-in, labelled AD, and never block play: zone-clear
  bonus x3, golden press (60 s of x3 gold, faster press), a free upgrade level when gold is short, delivery box
  x2. One interstitial slot only: when the next zone opens, never in the first 2 minutes, 3 minutes after any ad.
  Checked against the Verse8 ads docs and the YouTube Playables monetization requirements (2026-11-27).
- English by default, Korean in Settings. Do not show material words (soft/hard) or weights in the UI.

## Deploy
- This folder (Desktop/hydraulic-press, the game at its top level) is the **Verse8 original**. Remote `origin` = `gitlab.verse8.io/anjshdkdl99/game-pb52`, branch `develop`.
- The owner's process: **pushing to `develop` deploys.** Run the checklist below first.
- Not verified from here: the Verse8 MCP tool reports this clone as "unattached" and says a push alone does not
  deploy. Ask the owner before running `verse8_attach` (it installs hooks and changes the commit workflow).
- The access token lives only in `.git/config` (remote URL). Never write it in docs, commits or chat.
- A YouTube Playables build will be a separate port folder with no Verse8 remote; only `src/platform.ts` should
  need swapping (plus bundling the web fonts).

## Do not delete
- `.agent8.lock`, `.env` (Verse8 project identity)
- The `GAME_SIZE_RESPONSE` script in `index.html` (the Verse8 iframe asks for the game size)
- `base: "./"` in `vite.config.ts`
- Do not add the template's Tailwind/PostCSS config back.

## Before every push
1. `npm test` and `npm run typecheck`
2. `npm run build`, then check `dist/index.html` still contains `GAME_SIZE_RESPONSE`
3. `git ls-files -o -i --exclude-standard` shows no runtime asset ignored by git
4. Changing a file in `public/` (e.g. a sound): give it a **new file name** (`-v2`); the deploy server caches by name.

## Dev
- `npm run dev` (port 5291 by default). The preview launcher uses port 8771; if the page looks stale, check that
  no dev server from an old copy of the project still holds the port.
- The UI language follows the browser (Korean or English) until the player picks one in Settings.
- `?preview=<itemId>&x3` shows the row-of-three serving.
- `?preview=<itemId>` shows one item over and over; `?sheet` shows every item as an icon grid. Neither saves.
- Safe-area insets are not used (the game runs inside the Verse8 iframe).

## Structure
- `src/economy.ts` pure rules: item table (how each item breaks, how long it takes, its clip), zones, gold,
  daily item, delivery boxes, save format. Tested in `economy.test.ts` (also checks every item has a model).
- `src/game.ts` loop and press state machine: contact, continuous squash or hold-then-break, payout, swap.
- `src/effects.ts` shards and crumbs, juice (one InstancedMesh of drops that turn into splats), metal buckling,
  thrown eyes, shock ring.
- `src/camera.ts` the press cam: wide shot at rest, pushes in and drifts round the item, kicks on impact.
- `src/eyes.ts` googly eyes: placed by a ray from the front (or `kit.eyesAt` spots), moods, pop-off.
- `src/juice.ts` DOM effects over the 3D view: flying coins, lens splats, flash, rays, comic words, confetti.
- `src/adrules.ts` pure ad rules (tested); `src/adui.ts` result card, golden press offer, crate button;
  the SDK call itself lives in `src/platform.ts` (`ads`). `?ads=mock` on the dev server pretends ads were watched.
- `src/audio.ts` recorded clips only: lazy loading with a small LRU, motor loop, tension loops.
- `src/items/kit.ts` model helpers and code-drawn textures; `src/items/<zone>.ts` one file per zone; `index.ts` merges them.
- `src/scene.ts` renderer, press model, per-zone studio colours (sky dome + fog), shared caches (see Memory rules).
- `src/icons.ts` collection icons baked once on the main renderer.
- `src/hud.ts` DOM HUD, lever (tap or pull down), next-zone button, collection book, settings, tutorial.
- `src/i18n.ts` strings. `src/platform.ts` storage/vibrate/visibility (progress is device-local for now;
  moving it to Verse8 Global User State is a TODO).

## Memory rules
- Follow `~/.claude/web-game-memory-checklist.md`. Per-item geometry is disposed when the item leaves.
  Materials and `SHARED` geometries are cached for the session.
- Canvas textures (`canvasTex` in `scene.ts`) are cached but only recent ones hold pixels: one that no item used for
  24 spawns is emptied in place and painted again on its next use; an icon bake gives back what only it needed.
  So: always get textures through `canvasTex` and materials through `M` inside the builder, every time it runs;
  never keep one in a module-level variable. Build items for play inside `buildForPlay`, for icons inside `buildForIcon`.
- Sounds: decoded clips are capped (11 press sounds + 24 item clips). Details and numbers: `MEMORY_REPORT.md`.
  Re-measure with `tools/memtest/run.mjs` (drives the installed Chrome; needs a dev server; not in the build).
