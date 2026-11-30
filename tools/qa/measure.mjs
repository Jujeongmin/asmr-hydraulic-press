// Measures every item as it sits on the plate (?preview=<id>): size against the plate and the press opening,
// floating or sunk, how many parts and triangles, and whether both googly eyes are on screen and not buried.
// Needs a dev server (window.__itemInfo is development only). No packages are installed.
// ONLY=<id,id> measures just those items. Use: GAME_URL=http://127.0.0.1:8771/ OUT=tools/qa/measure-result.json WORKERS=4 node tools/qa/measure.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const OUT = process.env.OUT ?? "tools/qa/measure-result.json";
const WORKERS = Number(process.env.WORKERS ?? 4);
const PORT0 = Number(process.env.PORT ?? 9360); // first debugging port
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = [...readFileSync("src/economy.ts", "utf8").matchAll(/^\s*I\("([a-z0-9]+)", (-?\d+),/gm)].map((m) => ({ id: m[1], zone: Number(m[2]) }));
if (process.env.ONLY) { const only = process.env.ONLY.split(","); ids.splice(0, ids.length, ...ids.filter((x) => only.includes(x.id))); } // ONLY=a,b measures just those
const PLATE_X = 1.45, PLATE_Z = 0.95, OPENING = 2.55; // half plate size and the height under the raised head (scene.ts, effects.ts)

async function browser(port) {
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "measure-"))}`,
    "--mute-audio", "--window-size=420,860", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const waiting = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
  const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  await cdp("Page.enable"); await cdp("Runtime.enable");
  return { cdp, evaluate, close() { ws.close(); chrome.kill(); } };
}

function judge(m) {
  const notes = [], w = m.max[0] - m.min[0], d = m.max[2] - m.min[2], h = m.max[1] - m.min[1];
  if (m.min[1] > 0.03) notes.push(`floats ${m.min[1]} above the plate`);
  if (m.min[1] < -0.03) notes.push(`sinks ${-m.min[1]} into the plate`);
  if (m.max[0] > PLATE_X || m.min[0] < -PLATE_X) notes.push(`wider than the plate (${m.min[0]}..${m.max[0]})`);
  if (m.max[2] > PLATE_Z || m.min[2] < -PLATE_Z) notes.push(`deeper than the plate (${m.min[2]}..${m.max[2]})`);
  if (m.max[1] > OPENING - 0.15) notes.push(`too tall for the opening (${m.max[1]})`);
  if (Math.max(w, h) < 0.45) notes.push(`very small (${w.toFixed(2)} x ${h.toFixed(2)})`);
  if (m.eyes.length !== 2) notes.push(`${m.eyes.length} eyes`);
  m.eyes.forEach((e, i) => {
    if (e.hidden) notes.push(`eye ${i} hidden behind the item (${e.gap})`);
    if (!e.onScreen) notes.push(`eye ${i} off screen`);
    if (e.gap === null || e.gap > e.r * 2.5) notes.push(`eye ${i} floats in the air (${e.gap})`);
    if (e.y - e.r < -0.01) notes.push(`eye ${i} below the plate`);
    if (e.tilt !== null && e.tilt > 30) notes.push(`eye ${i} tilted ${e.tilt} deg off the surface under it`);
    if (e.view > 70) notes.push(`eye ${i} turned ${e.view} deg away from the camera`);
  });
  if (m.meshes > 220) notes.push(`${m.meshes} parts (each is a draw call)`);
  if (m.tris > 250000) notes.push(`${m.tris} triangles`);
  return notes;
}

const results = []; let next = 0;
await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
  const b = await browser(PORT0 + w);
  while (next < ids.length) {
    const item = ids[next++]; let m = null;
    try {
      await b.cdp("Page.navigate", { url: `${BASE}?preview=${item.id}` });
      for (let i = 0; i < 100 && !m; i++) { await sleep(100); try { m = await b.evaluate(`window.__itemInfo && window.__memGame().phase === "ready" ? window.__itemInfo() : null`); } catch { /* navigating */ } }
      if (m) { await sleep(600); m = await b.evaluate("window.__itemInfo()"); } // let the camera settle on its wide shot
    } catch (e) { /* reported below */ }
    results.push(m ? { ...item, ...m, notes: judge(m) } : { ...item, notes: ["could not be measured"] });
  }
  b.close();
}));
results.sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id));
writeFileSync(OUT, JSON.stringify(results, null, 1));
const bad = results.filter((r) => r.notes.length);
for (const r of bad) console.log(`zone ${r.zone} ${r.id}: ${r.notes.join("; ")}`);
console.log(`done: ${results.length} items, ${bad.length} with notes -> ${OUT}`);
