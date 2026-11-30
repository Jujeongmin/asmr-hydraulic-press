// Three frames of every item for a visual check: standing on the plate, under the press, and just after it breaks.
// Writes <dir>/z<zone>-<id>-{1,2,3}.jpg. Needs a dev server (window.__memGame is development only).
// Use: node tools/qa/frames.mjs <dir> [zone ...]          GAME_URL and WORKERS can be set.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { TAP_LEVER, itemIds, open, sleep } from "./chrome.mjs";

const BASE = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const WORKERS = Number(process.env.WORKERS ?? 4);
const [dir, ...zones] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(",") : null; // ONLY=<id,id> takes just those items
const todo = itemIds().filter((x) => (!zones.length || zones.includes(String(x.zone))) && (!only || only.includes(x.id)));
let next = 0, done = 0;
await Promise.all(Array.from({ length: Math.min(WORKERS, todo.length) }, async (_, w) => {
  const b = await open(Number(process.env.PORT ?? 9380) + w, { width: 390, height: 760, scale: 1 });
  while (next < todo.length) {
    const { id, zone } = todo[next++], name = (n) => join(dir, `z${String(zone).padStart(2, "0")}-${id}-${n}.jpg`);
    try {
      await b.go(`${BASE}?preview=${id}`);
      let phase = null;
      for (let i = 0; i < 100 && phase !== "ready"; i++) { await sleep(100); try { phase = await b.js("window.__memGame ? window.__memGame().phase : null"); } catch { /* navigating */ } }
      await sleep(1500); await b.shot(name(1));
      await b.js(TAP_LEVER);
      let pressed = false; const t0 = Date.now();
      while (Date.now() - t0 < 30_000) {
        phase = await b.js("window.__memGame().phase");
        if (phase !== "ready") break;
        if (!pressed && Date.now() - t0 > 1000) { await b.shot(name(2)); pressed = true; }
        await b.js(TAP_LEVER); await sleep(60);
      }
      if (!pressed) await b.shot(name(2));
      await sleep(260); await b.shot(name(3));
    } catch (e) { console.log("failed", id, e.message); }
    if (++done % 40 === 0) console.log(`${done}/${todo.length}`);
  }
  b.close();
}));
console.log("done", done);
