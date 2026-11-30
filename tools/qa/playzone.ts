// Plays one zone by itself and reports page errors and stalls: a save is made for ZONE (everything before it crushed,
// all ten items here), Chrome plays it like tools/memtest/autoplay.js for SECONDS, and the page is watched for errors
// and for the game loop stopping (the swap of items never finishing, as when an item sat off the plate).
// Use (dev server running): npx vite-node tools/qa/playzone.ts      Env: GAME_URL, ZONE (0-based), SECONDS, W, H
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as E from "../../src/economy";

const URL = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const ZONE = Number(process.env.ZONE ?? 5), SECONDS = Number(process.env.SECONDS ?? 90);
const W = Number(process.env.W ?? 1280), H = Number(process.env.H ?? 800);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9336;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const P = E.newProgress();
for (let z = 0; z < ZONE; z++) for (const o of E.zoneItems(z)) { const k = E.foundKey(0, o.id); P.found.add(k); P.counts[k] = 1; }
Object.assign(P, { zone: ZONE, open: E.PER_ZONE, cleared: ZONE, spd: 6, inc: 10, money: 0 });
for (const o of E.zoneItems(ZONE)) { const k = E.foundKey(0, o.id); P.found.add(k); P.counts[k] = 2; } // known: rows of three can come
const SAVE = E.serialize(P);

const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "hp-zone-"))}`,
  "--window-position=-2400,0", `--window-size=${W + 40},${H + 120}`, "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion",
  "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let target: { webSocketDebuggerUrl: string } | undefined;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t: { type: string }) => t.type === "page"); } catch { /* not up */ } }
if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map<number, [(v: any) => void, (e: Error) => void]>();
ws.onmessage = (ev) => { const m = JSON.parse(String(ev.data)); if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id)!; waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
const cdp = (method: string, params: object = {}) => new Promise<any>((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression: string) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await cdp("Page.enable"); await cdp("Runtime.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  localStorage.setItem("hydraulic-press-v1", ${JSON.stringify(SAVE)}); localStorage.setItem("hydraulic-press-tutorial", "2"); localStorage.setItem("hydraulic-press-lang", "ko");
  window.__errs = [];
  addEventListener("error", (e) => __errs.push(String(e.message) + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno + "\\n" + (e.error && e.error.stack || "")));
  addEventListener("unhandledrejection", (e) => __errs.push("rejection: " + String(e.reason && (e.reason.stack || e.reason))));
  window.__frames = 0; (function f() { __frames++; requestAnimationFrame(f); })();
` });
await cdp("Page.navigate", { url: URL });
await sleep(5000);
await evaluate(readFileSync("tools/memtest/autoplay.js", "utf8"));
const stalls: string[] = [], offPlate: string[] = [];
let lastPhase = "", samePhase = 0, items = new Set<string>();
for (let t = 0; t < SECONDS; t += 1) {
  await sleep(1000);
  const s = await evaluate(`({ phase: window.__memGame && window.__memGame().phase, item: document.getElementById("objName").textContent, x: window.__itemInfo ? window.__itemInfo() : null, errs: __errs.length })`);
  items.add(s.item);
  const blank: string[] = await evaluate("window.__blankTex ? window.__blankTex() : []");
  if (blank.length) offPlate.push(`${t}s: EMPTY TEXTURE ${blank.join(",")}`);
  if (s.phase === "ready" && s.x) { // the item waiting for the press must sit on the plate, not where it hopped in from
    const cx = (s.x.min[0] + s.x.max[0]) / 2;
    if (Math.abs(cx) > 0.9) offPlate.push(`${t}s: ${s.x.id} at x=${cx.toFixed(2)}`);
  }
  if (s.phase === lastPhase && s.phase === "swap") { if (++samePhase >= 3) stalls.push(`${t}s: stuck in swap with ${s.item}`); } else samePhase = 0;
  lastPhase = s.phase;
}
const errs: string[] = await evaluate("__errs");
console.log(JSON.stringify({ zone: ZONE, seconds: SECONDS, pulls: await evaluate("window.__auto && window.__auto.pulls"), items: [...items], stalls: stalls.slice(0, 5), offPlate: offPlate.slice(0, 5), errors: errs.length }));
for (const e of errs.slice(0, 5)) console.log("ERROR " + e.slice(0, 900));
ws.close(); chrome.kill();
