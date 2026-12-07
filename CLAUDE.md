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
- Comic words (SQUISH!, CRUNCH!) are drawn above the HUD, never behind it.
- No BOSS label in the UI. Item names stay on one line (the HUD shrinks the type to fit).
- Brittle piles (chips, cookies, macarons) crunch down into crumbs (`crumble`); they do not explode. Pressed powder
  (bath bomb, sand castle: `crumble` + `dust`) slumps into a heap with a low puff of powder; nothing hard hits the screen.
- Items are built with their slot at the middle of the plate and only then moved out to hop in (game.ts `spawn`):
  some builders bake world matrices into geometry, and built off to the side they sat off the plate (2026-11-30).
  `tools/qa/playzone.ts` plays a zone and flags any item waiting off the plate.
- Worlds (owner, 2026-11-30): the 40 zones are 4 worlds of 10 zones (100 items each). Each world has its own studio
  mood (day, sunset, night with stars, candy; `WORLD_SKIES` in scene.ts); finishing a world's 10th zone is a
  "WORLD CLEAR!" moment, opening the next shows a big "WORLD 2!" title; the book groups zones by world.
  After world 4 the whole run repeats as rounds ★2, ★3 ...: same items, keeping their real look (no gold/ice
  re-skins of food), but bigger every round (1.3x, 1.45x ... 1.75x, `roundScale`, shrunk to fit plate and head).
  `?preview=<id>&round=3` shows an item at round ★3.
- Models should look made with care (rounded shapes, saturated colour, surface texture, small details). Made-up
  items are welcome. No real brands or characters.
- Reasons to come back, without attendance rewards: collection silhouettes, a daily special, surprises and fever.
  **Nothing is paid for time away** (owner, 2026-11-30: delivery boxes were removed; do not add idle/offline rewards).
  Also turned down (2026-11-30): a "tomorrow's special" teaser, and an album of collectable press heads.
- The catalogue has 400 items in 40 zones plus 9 daily specials; every item has its own recorded clip
  (`public/sfx/crush-<id>.mp3`). New zones: a file in `src/items/`, rows in `economy.ts`, names in `i18n.ts`.
- Pacing (owner, 2026-11-30, replacing one-by-one arrivals): a zone's ten items are all there from the start and come
  in random order, each new one once before any repeat, the finale last. The Next button shows a silhouette of the next
  zone's first item and the zone's Next bar, which fills with crushes in steps (the old arrival gaps, so a zone lasts
  as long as before; no step more than 80 crushes); the next zone opens when the bar is full, the finale is crushed and
  the gate is paid. Only the current zone's
  items come onto the plate (owner, 2026-11-30: guests from earlier zones were removed). One spawn in ten of a well-known item is a row of
  three (x3 gold). Chests and the daily special also move the Next bar. Gate, Speed price, zone-clear bonus
  (30% of the next gate), treasure chest (15%), the daily special (30%) all come from one curve in `economy.ts`, so
  upgrades and ads cannot skip the arrivals. The first gate is half price; Speed reaches 20 around zone 35 and goes on (no top level).
  A pacing bot in `economy.test.ts` fails if the first world (no ads) leaves 5 to 6 hours (now 5.1; owner, 2026-11-30: four worlds should last 5 to 6 hours, so a 10-30 minute
  player is busy for a week or two), if zone 1
  takes over 2.5 minutes for a careful player or one who buys every upgrade, or any zone over 25. Never slow or
  harden the crush itself to stretch playtime. Re-run `npx vite-node tools/qa/leveldesign.ts` (per-zone telemetry)
  before changing these numbers.
- Surprises and fever (owner, 2026-11-30: "there must be dopamine, and it must be intuitive"). About 1 item in 8
  carries a surprise and glows gold before the crush: coin fountain (x3, 85%), Next-bar jump (10%, never during
  fever), treasure chest that falls onto the plate next (5%). The lever is the fever gauge (the upright FEVER tube above the
  lever): every crush fills it (40), idle drains it slowly; full = a 5 s fever where every item carries a surprise, coin rain,
  rainbow lever. The fill is counted in crushes; the fever itself lasts a time, so mashing gets more out of it and never
  ends it sooner (owner, 2026-11-30; 20 to fill / 8 crushes until then; 40 / 5 s keeps the first world at 5.2 h). Its
  clock stops under an ad, the zone card or a hidden page. Not a gold multiplier (that is the golden press ad). In fever the press
  goes flat out (owner: "tap, splat, tap, splat"): it hovers just above the item, every crush takes 0.1 s (tough
  items too, in one press), the machine runs 10x, taps made while it is busy are kept, the lever does not dim.
  This is the one deliberate exception to "the crush is never sped up". Design: `docs/superpowers/specs/2026-11-30-surprise-fever-design.md`. Press evolution is in (below).
- Background music: `public/bgm/bgm-calm.mp3` (PixelLab "Cat Trio cafe theme (loop)", intro + one loop pass,
  looped by hand at 53.847 s / 117.11 s in `audio.ts`), streamed through an `<audio>` element at low volume (0.12; every
  clip goes through an SFX bus at 1.5, raised on 2026-11-30 because players found the sounds too quiet next to the music).
  Item clips sit near -20 LUFS (2026-11-30: 48 clips under -23 LUFS were lifted with gentle compression + gain, never made
  quieter; dalgona, chips and the three glass fruits got a short crumble/tinkle tail from library clips). Keep new clips there.
  Generated for this game on tier 2 (2026-11-30, after players' notes): chocolate-v4, creme-brulee-v3 (crust crackle
  then custard, no dish), lemon-v3 (instant pop and squirt), coconut-v3 (crack on the break), kineticsand-v3 (dry sand),
  bathbomb-v2 (powdery crumble); then chips-v3, toffee-v3 (dalgona), glass-fruit-v3,
  glass-grapes-v3, glass-juicy-v3 in place of the earlier library mixes. Leading silence trimmed so the first sound lands on the break; about -17 LUFS.
  Surprise/fever clips were taken from the owner's PixelLab library. The owner has a tier 2 plan since 2026-11-30, so
  new clips can be generated (`create_sound_effect`; ask for the first sound to start at once for items that break):
  `surprise-reveal` (gacha capsule pop), `coins-fountain` (coin shower), `fever-start` (sparkle burst),
  `fever-end` (soft night chime).
- Break effects reach the screen for every kind of item: juice on the lens for anything juicy, flying bits
  for anything brittle. The lens itself never cracks, not even for glass: a cracked lens reads as the screen
  breaking, not the item (owner, 2026-11-27). Glass and candy throw extra bits instead.
- Buying an upgrade is a show: the whole press flashes (cyan for Speed, gold for Gold), sparks or coins pop out of
  the button, a comic word (FASTER! / MORE GOLD!), Speed also makes the head pump once (`celebrate` in game.ts).
- The lever panel never moves when pressed (owner); it only dims, and in fever it stays bright. Its knob travels down on
  a pull and springs straight back up once the press starts (owner, 2026-12-01: it stayed down through the crush, so a
  kept tap fired with the knob never seen rising); a tap kept for the next item pumps the knob; in fever every tap pumps the knob half way down and back up in 0.1 s (owner, 2026-11-30: mashing must show the lever working).
- First-run hints: "Tap!" on the lever, then "Upgrade!" on whichever upgrade is affordable first (Speed, at the 3rd crush).
  The Next button wiggles when tapped before it is ready; the crush meter under the name fades while nothing is crushed.
- After a crush the head goes straight back up, and a tap made while the next item comes in is kept: the press comes
  down the moment it lands (owner: the press used to linger after the close-up). Item timing is unchanged.
- Upgrade buttons: a tap buys one level, holding keeps buying (faster the longer it is held); the show plays at most
  every 0.3 s. The collection book: tapping any found item pins it (it keeps coming, paid at its own value,
  crushes still fill the Next bar; any found item of another zone, so the test menu's "whole collection found"
  opens all of them) until "↩ back to my zone" (원래 구역으로) under the item name is tapped. Not saved. The book reopens where it was scrolled to.
- Pressing (owner, 2026-11-30): everything that gives way is pressed from the top (game.ts `makeFlat`/`pressFlat`):
  below half the head's height nothing moves, above it the item is packed evenly up to the head and pushed out to the
  sides, so a straw, a bow or a standing pancake gives way before the cup, box or pieces under it, and lids and ribbons
  keep their order (no flicker). Metal and crumbly items take their dents in the kept shape. Tough items that hold out
  and rows of three still squash as a whole. Camera near plane 0.3 for depth precision.
- Backdrop (owner, 2026-11-30: "every zone a different place"; a painted AI picture was tried and turned down as not
  fitting, a 2D code-drawn stall was too flat): every zone has a 3D shop set behind the press (`src/sets.ts` `buildShop`,
  looks in `PLACES` in `src/backdrop.ts`: roof kind (awning, board, valance, icicles, pipes, thatch, leaves), what hangs
  under it, counter front, colours, the wall pattern behind and the table surface the press stands on). The zone's 10
  items stand on the stalls' shelves as cut-outs from one atlas: dark silhouettes until found, colour after the first
  crush. No crates or props under the items (owner). Sets are merged per material (about +11 draw calls, ~+17k
  triangles); only the zone on screen is built, leaving it disposes the geometry and the table texture (checked: 80
  zone changes, textures and geometries back to the start). Owner asked about baking sets to 2D for weight: kept 3D for
  the depth when the camera pushes in; bake only if real phones struggle. Dev: `__wall(zone)` shows any zone's place.
  Opening a zone must not hitch (owner, 2026-11-30): once the Next button can open the next zone, its set is built ahead
  a few ms per frame (`shopSteps`, `backdrop.prepare`), its wall and table painted, and its 10 shelf icons baked one
  at a time only while the press waits for a tap (~50 ms each on a slow phone, so never during a crush). Opening then
  swaps it in (~2 ms). Measure with `npx vite-node tools/perf/zoneopen.ts` (4x slower CPU; CLEARED=0 compares
  without preparing).
- Rendering (z-fighting audit, 2026-11-30): two parts whose faces lie on the same plane flicker. Builders run through
  `applyZFix` (items/index.ts) with the table `src/items/zfix.ts`: listed parts are pushed out along their normals by
  1.5 mm per step, the top step also wins by polygonOffset (one material copy per material). **After changing a
  builder, regenerate the table**: on the dev server `(await __zfightTable()).text` into zfix.ts; `await __zfight(ids,
  0.0005)` lists what still fights, `await __zfightScene()` checks the press. Audit result: 96 items / 5021 overlapping
  triangles before, 24 items / ~560 after (left: rounded parts touching along a line, and the 9 top-step ones that
  win by polygonOffset). New decorations: keep 2 mm off the surface they sit on, never the same size as the body.
  Camera near 0.3 / far 100, sun shadow bias -0.0005 + normalBias 0.02, canvas textures at max anisotropy (up to 8).
- Slapstick around the crush (owner, 2026-12-01: "it needs to be sillier"; none of it slows the crush): while the press
  comes down the item shakes harder the closer the head gets, rocks and throws off sweat drops (`fx.sweat`, a pool of 10);
  when something gives way the items on the shelves jump with fright (`backdrop.startle`). Turned down (owner, 2026-12-01):
  a flattened item sticking to the head as it lifts and dropping back off.
- Toy between crushes (owner, 2026-12-07): tapping the waiting item pokes it (game.ts `ROCK`): it rocks away from the
  finger, jiggles by its material, the eyes squeeze shut then pop wide (`eyes.poke`). The poke sound is one of 10 recorded
  clips by material (`pokeClip` in economy.ts: jelly, squish, taut, crisp, powder, rubber, hard, glass, plastic, metal;
  tested). Dragging a finger over the lens smears off what it crosses (`juice.wipe`, `lens-wipe` clip).
  The lens gets properly dirty so there is something to wipe (owner): juicy items throw 6-14 splats, crumbly and
  crunchy ones stick crumbs, powder sticks smudges (never glass bits: they would read as a cracked screen); everything
  clings ~10 s, then slides off by itself (at most 36 at once). The first juice shows a hand wiping it with "Wipe!"
  until the player has wiped once (`hydraulic-press-wiped`). No reward for either: they are toys, never required.
  Each material answers a poke its own way (game.ts `poke`/`tickToy`): soft keeps a fingertip dent that fills back in
  slowly (memory foam), jelly dents and springs back, powder keeps the fingerprint (baked into the kept shape), balls hop
  and bounce, plastic and taut fruit hop a little, glass and tin buzz, chips drop crumbs, powder puffs. Dents move the
  PressFlat vertices and are always handed back (`endDent`) before the press touches. Poked 4+ times in a row it glares,
  from 5 anger marks pop up (`juice.anger`), at 9 it turns its back and sulks until left alone ~3 s or the press comes
  (then it spins round). A wipe leaves no streak or line behind (owner, 2026-12-07: tried a streak, the line looked odd); the splats just smear away.
- Item details: a hinged item (`g.userData.hinge`, the stapler) closes before it crumples; a pump bottle
  (`g.userData.nozzle`, shampoo) squirts from its spout (`fx.jet`). Tough items flatten 8% while they hold out, so
  the head is seen pressing round ones.
- Spending gold is visible: prices on Speed, Gold and Next carry a coin icon, and every purchase shows a red "-N"
  under the counter with coins flying into the button (owner did not know Next costs gold).
- Press evolution (owner chose this over a bigger buy moment): parts bolt onto the press at Speed 3/6/10/15/20 (twin
  pistons, glowing hydraulic lines, exhaust stacks that puff steam on the lift, a chasing light bar, a turbo fan) and
  Gold 5/12/22/35/50 (rivets, gold trim, a pressure gauge whose needle works, a star on the base, gems on the beam).
  `PRESS_TIERS` in economy.ts, parts in scene.ts (`setParts`, `tickParts`); a new part pops in when bought. Looks only.
- The press itself stays quiet (motor loop and contact thud well under the item's clip); the item is the ASMR.
- No "gold" word next to the counter; the coin icon is enough.
- Speed upgrade: no top level (owner, 2026-11-30). Levels 1-20 each take the same slice, after that every level takes
  10% less than the one before, towards half a second of machine time per crush; it speeds up everything around the crush (travel, lift, clearing, next item), never
  the crush itself. Every level takes off the same slice, so the start stays calm for players who come for the
  sounds (owner, 2026-11-30: a front-loaded curve felt too fast early); tested in `economy.test.ts`. It also sounds: the motor's pitch follows the machine's pace (the white afterimages of the head were
  removed on 2026-11-30: over the ram they looked like the press shimmering).
- Ads (rules in `src/adrules.ts`): rewarded ads are always opt-in, labelled AD, and never block play: zone-clear
  bonus x3, golden press (60 s of x3 gold, faster press), a free upgrade level when gold is short. One interstitial slot only: when the next zone opens, never in the first 2 minutes, 3 minutes after the last
  interstitial and 1 minute after a rewarded ad (separate clocks, owner 2026-11-30); rewarded ads have no cooldown between them.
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
- `server/` and the `copy-server-dist` plugin in `vite.config.ts` (the account save ships as `dist/server.js`).

## Before every push
1. `npm test` and `npm run typecheck`
2. `npm run build`, then check `dist/index.html` still contains `GAME_SIZE_RESPONSE`
3. `git ls-files -o -i --exclude-standard` shows no runtime asset ignored by git
4. Changing a file in `public/` (e.g. a sound): give it a **new file name** (`-v2`); the deploy server caches by name.

## Dev
- `npm run dev` (port 5291 by default). The preview launcher uses port 8771; if the page looks stale, check that
  no dev server from an old copy of the project still holds the port.
- The UI language follows the browser (Korean or English) until the player picks one in Settings.
- Test menu (`src/debugkeys.ts`): D key, ` key or the small TEST button bottom-left. Jump to any zone (grouped by world) of round ★1 or ★2,
  Next bar full, gold, Speed max, Gold levels, all stars, fever one crush away, chest next, reset. Quick keys N (next zone), A, M.
  Dev server only: the owner had it taken out of the shipped build on 2026-11-30 (`DEBUG_IN_BUILD = false`).
  Set it back to `true` only when the owner asks to test on Verse8 again.
- Store gameplay video: `npm run build`, `npx vite preview --port 8790 --strictPort`, then
  `GAME_URL=http://localhost:8790/ npx vite-node tools/video/record.ts` writes `store/video/gameplay-720.mp4` (720x720,
  ~12 s, game sound, opens on a juicy fruit, ends in a fever; drives the installed Chrome off-screen; not committed).
- `?preview=<itemId>&x3` shows the row-of-three serving; `&surprise=coins|jump|chest` makes it glow and give that surprise.
- `?preview=<itemId>` shows one item over and over; `?sheet` shows every item as an icon grid. Neither saves.
- Safe-area insets are not used (the game runs inside the Verse8 iframe).

## Structure
- `src/economy.ts` pure rules: item table (how each item breaks, how long it takes, its clip), zones, gold,
  daily item, surprises and fever, save format. Tested in `economy.test.ts` (also checks every item has a model).
- `src/game.ts` loop and press state machine: contact, continuous squash or hold-then-break, payout, swap.
- `src/effects.ts` shards and crumbs, juice (one InstancedMesh of drops that turn into splats), metal buckling,
  thrown eyes, shock ring.
- `src/camera.ts` the press cam: wide shot at rest, pushes in and drifts round the item, kicks on impact.
- `src/eyes.ts` googly eyes: placed by a ray from the front (or `kit.eyesAt` spots), moods, pop-off.
- `src/juice.ts` DOM effects over the 3D view: flying coins, lens splats, flash, rays, comic words, confetti.
- `src/adrules.ts` pure ad rules (tested); `src/adui.ts` result card, golden press offer;
  the SDK call itself lives in `src/platform.ts` (`ads`). `?ads=mock` on the dev server pretends ads were watched.
- `src/audio.ts` recorded clips only: lazy loading with a small LRU, motor loop, tension loops.
- `src/items/kit.ts` model helpers and code-drawn textures; `src/items/<zone>.ts` one file per zone; `index.ts` merges them.
- `src/scene.ts` renderer, press model, per-zone studio colours (sky dome + fog), shared caches (see Memory rules).
- `src/icons.ts` collection icons baked once on the main renderer.
- `src/hud.ts` DOM HUD, lever (tap or pull down), next-zone button, collection book, settings, tutorial.
- `src/i18n.ts` strings. `src/platform.ts` storage/vibrate/visibility and `cloud` (the account save).
- Account save (2026-11-30): `server/src/server.ts` (`saveProgress(save, rank)`, `loadProgress()`; Global User State, the
  save string in one field). Only when Verse8 passes an `account` (a guest in a plain browser keeps the device copy).
  `main.ts` waits up to 2.5 s behind the loading screen for the account's save and takes it if `progressRank` is higher;
  the server refuses a lower rank, so an old device never overwrites a newer save. Sent at most every 15 s and on hide.
  `npm run build` compiles the server (`bunx @agent8/gameserver-node build`) and `copy-server-dist` (vite.config.ts) puts
  it in `dist/server.js`, like cat-trio. `npm test` runs the server tests too (`server/`, needs `npm install` there once).
- Settings: Music and Sounds sliders (`hydraulic-press-vol-*` on the device) on top of BGM_GAIN / SFX_GAIN.

## Memory rules
- Follow `~/.claude/web-game-memory-checklist.md`. Per-item geometry is disposed when the item leaves.
  Materials and `SHARED` geometries are cached for the session.
- Canvas textures (`canvasTex` in `scene.ts`) are cached but only recent ones hold pixels: one that no item used for
  24 spawns is emptied in place and painted again on its next use; an icon bake gives back what only it needed.
  So: always get textures through `canvasTex` and materials through `M` inside the builder, every time it runs;
  never keep one in a module-level variable. Build items for play inside `buildForPlay`, for icons inside `buildForIcon`.
- First minute on a phone (2026-11-30): shaders compile behind the loading screen (`warmItems` in game.ts builds the
  zone's items, the daily and the chest out of sight and runs `compileAsync`; again in the background when a zone opens),
  icons for the Next button and the book fly are drawn with `bakeLater` (parallel compile + pixel buffer readback, no
  stall). Measure with `tools/perf/firstminute.mjs` (CPU 4x slower, a new save, reports frames over 50 ms and the code in them).
- Sounds: decoded clips are capped (11 press sounds + 24 item clips). Details and numbers: `MEMORY_REPORT.md`.
  Re-measure with `tools/memtest/run.mjs` (drives the installed Chrome; needs a dev server; not in the build).
