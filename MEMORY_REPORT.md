# Memory report: Hydraulic Press

Date: 2026-11-27. Follows `MEMORY_AUDIT_GUIDE.md` (stages 0 to 6). Engine: three.js 0.160 + TypeScript on Vite, no
framework. Nothing here is committed or pushed yet.

## Answer to the question that started this

**400 sounds do not make the game heavy.** A clip is fetched and decoded only when its item is about to be pressed,
and at most 24 decoded item clips are kept (oldest goes first). Measured: the decoded-clip count stopped at 35
(11 always-loaded press sounds + 24 item clips) and stayed there. In memory that is about 15 MB however many clips
exist on disk: 24 clips x 2.4 s average x 48,000 samples x 4 bytes = 11 MB, plus 3.6 MB for the press sounds.
The 409 clip files are 12 MB on the server and only the ones a player meets are downloaded.

What did need fixing was textures, not sound (below).

## How it was measured

The game has no restart or scene change, so the guide's "restart 13 times" became 13 rounds of what a long session
repeats: open and close the collection book, hide and show the tab, switch language in Settings.

- `tools/memtest/run.mjs` starts the installed Chrome (headless) and drives it over the DevTools protocol. No package
  was installed (the guide asks before installing Playwright; this avoided the question).
- `tools/memtest/autoplay.js` plays by itself: lever, upgrades, zone-clear card, next zone.
- `tools/memtest/mem-probe.js` is the guide's probe (timers, frame callbacks, sound nodes, listeners).
- Every row is taken after a forced garbage collection, so rows are low points, not peaks.
- Run on a frozen copy of the source on its own dev server, so other work on the project could not reload the page.
- 5 minutes of play, a row every 30 seconds, then the 13 rounds. Results: `tools/memtest/result-before.json`,
  `tools/memtest/result-after.json`.
- Use: start a dev server, then
  `GAME_URL=http://127.0.0.1:5291/?ads=mock OUT=tools/memtest/result.json node tools/memtest/run.mjs`

Measurement code in the game: one development-only hook, `window.__memGame` at the end of `startGame()` in
`src/game.ts` (inside `if (import.meta.env.DEV)`), fed by `cacheSizes()` in `src/scene.ts` and `bufferCount()` in
`src/audio.ts`. Checked: the production build contains neither `__memGame` nor `__memProbe`.

## Found and fixed

### 1. Item textures were kept forever, and the collection book loaded all of them at once (fixed)

- Every item paints its own textures in code (`canvasTex` in `src/scene.ts`). They were cached for the whole
  session: a 2D canvas plus a copy on the graphics card for each one.
- Counted by running all 410 item builders: 617 canvases, 43.6 million pixels. That is 166 MB of canvas plus about
  222 MB on the graphics card, **about 390 MB** once every item has been seen.
- Normal play only climbs by 5 to 10 MB per zone. But the collection book draws an icon for every item, found or
  not, so **opening the book once** built all 400 items and walked the cache to that ceiling in a few seconds.
  On a phone that is where the browser closes the tab; iPhone Safari also has a hard limit on canvas memory.
- Measured before the fix: textures on the graphics card went from 26 to 353 and materials from 99 to 1,086 during
  the 13 rounds, and were still climbing when the run ended (the book was only open 1.5 s per round).

Fix (`src/scene.ts`, `src/icons.ts`, `src/game.ts`):
- A texture that no item has used for 24 spawns gives its pixels back (canvas emptied, graphics-card copy freed).
  The texture object itself is kept, so cached materials still point at it, and it is painted again the next time
  an item asks for it.
- Drawing an icon gives back everything only that icon needed (textures and materials) as soon as the icon is drawn.
- The press's own texture (hazard stripes) is never touched.
- Seen working: after the book drew all 400 icons, 1 texture held pixels (0.3 MB); the next item's textures came
  back and it looked the same as before.

### 2. Sound volume was re-scheduled every frame (fixed)

`sound.machine()` and `sound.strain()` are called every frame and each call queued new volume and pitch changes on
the audio clock, 120 to 240 a second, even when nothing had changed. While the audio is running the browser clears
them, but if it is suspended (tab hidden, an ad playing, iPhone interruption) they pile up. Now a change is queued
only when the press changes what it is doing, and never while the audio is not running (`src/audio.ts`).

### 3. Sounds could queue without limit while the audio was stopped (fixed)

`play()` started a new source every time, even when the audio context was not running, so a stuck context kept every
one of them (and their clips) waiting. Now at most 6 may wait; the counter resets as soon as the audio runs again
(`src/audio.ts`). Found by reading the code; not reproduced on a device.

## Before and after

Same script both times: 5 minutes of self-play (about 115 lever pulls, zones 1 to 3), then the 13 rounds. Low points
after forced garbage collection.

| | Before | After |
|---|---|---|
| Graphics-card textures, end of 5 min play | 26 | 13 |
| Graphics-card textures, after 13 rounds | 353 and still rising | 22 |
| Cached materials, after 13 rounds | 1,086 and still rising | 139 |
| Texture memory held by item textures, after 13 rounds | not measured before (about 390 MB at full catalogue) | 9.2 MB |
| JS heap, end of 5 min play | 9.4 MB | 8.6 MB |
| JS heap, after 13 rounds | 24.1 MB, rising every round | 17.7 MB, level over the last 4 rounds |
| Shader programs, after 13 rounds | 70 | 36 |
| Decoded sound clips | 35 (limit) | 35 (limit) |
| Timers (setInterval) | 3 throughout | 3 throughout |
| Frame callbacks per second | 58 to 61 | 59 to 61 |
| Audio contexts / WebGL contexts | 1 / 1 | 1 / 1 |
| Event listeners | 45 to 178, back to 45 to 48 at rest | 44 to 212, back to 44 to 48 at rest |
| Geometries | 22 to 62, no trend | 22 to 110, no trend |
| Sound sources playing | 2 to 6 | 1 to 5 |

Reading the numbers:
- During plain play nothing climbed in either run except what a new zone brings. Geometries, listeners, timers,
  frame callbacks and sound sources all return to the same low points: no leak per crush. (Listeners and geometries
  swing with what is on screen at the moment of the row: flying coins, shards, a row of three.)
- The JS heap still steps up once, by about 9 MB, the first time the collection book is opened: that is the 400
  icon images and about 3,300 page elements of the book, which are kept so the book opens instantly afterwards.
  It is a fixed size, and it was level over the last four rounds.

## Left as it is, and why

- **Materials stay cached** for items that were actually played (up to about 1,970 for the whole catalogue,
  roughly 24 MB of JS heap by the static count, not measured). Bounded, and far smaller than the textures were.
- **The collection book keeps its page elements** after the first open (fixed size, see above).
- **A returning item repaints its textures** if it has not been on the press for 24 spawns (guests from earlier
  zones). That costs a few milliseconds when the item appears. Not timed on a phone; if a hitch shows there,
  raise `KEEP_SPAWNS` in `src/scene.ts`.
- **First download size** is a separate matter from memory: the script is 1.38 MB (436 KB compressed) because all
  400 models are code in one file. Splitting it per zone would make the first screen load faster.

## Not verified

- No run on a real phone, and none on iPhone Safari (the canvas-memory limit there is the reason fix 1 matters most).
- The run covered zones 1 to 3 in 5 minutes, not a multi-hour session. The static count covers the full catalogue.
- Lost WebGL context (the browser taking the graphics card away) is not handled by the game, before or after.
- Chrome's headless mode was used; the numbers on a visible window may differ slightly, the trends should not.
- I cannot hear the game. Volume changes made the same day were set by number, not by ear.

## Files

- Changed for memory: `src/scene.ts`, `src/icons.ts`, `src/game.ts`, `src/audio.ts`.
- Measurement tools (not in the shipped build): `tools/memtest/`.
- Development-only hook: `window.__memGame` in `src/game.ts`.

## Re-measure, 2026-11-30 (after surprises, fever, press parts, worlds, music)

`tools/memtest/run.mjs`, 5 minutes of autoplay (zones 1 to 4) and 13 stress rounds, rows after a forced GC:
- JS heap 6.3 MB at start, then 10 to 12 MB and level through the rounds.
- Textures at most 33 (live canvas textures at most 12 MB), geometries and DOM nodes go back down every round.
- Decoded clips stop at 39 (the 11 press sounds, 4 surprise/fever clips, 24 item clips). The music is one
  streamed `<audio>` element (playingMedia 1), never decoded.
- No growth in timers, listeners, WebGL contexts or audio contexts. No leak found.

Draw calls per frame (counted on the WebGL context, press idle, desktop Chrome):
- No press parts: 61. All 10 parts before merging: 199. After merging each part's still meshes by material and
  taking shadows off small trim (`bake` in scene.ts): 103.
