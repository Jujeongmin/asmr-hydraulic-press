// Memory run: drives the installed Chrome over the DevTools protocol (no extra packages), lets the game play
// itself, and writes one row every 30 seconds after a forced garbage collection (so rows are the low points).
// The game has no restart, so the "restart" part of the guide is replaced by 13 stress rounds that do what a
// long session does again and again: open and close the collection book, hide and show the tab, switch language.
// Use: GAME_URL=http://127.0.0.1:8772/?ads=mock PLAY_MS=300000 OUT=tools/memtest/result-before.json node tools/memtest/run.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL = process.env.GAME_URL ?? "http://127.0.0.1:8772/?ads=mock";
const PLAY_MS = Number(process.env.PLAY_MS ?? 5 * 60_000);
const OUT = process.env.OUT ?? "tools/memtest/result-before.json";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ROUNDS = Number(process.env.ROUNDS ?? 13);
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "memtest-"))}`,
  "--enable-precise-memory-info", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=420,860",
  "--no-first-run", "--no-default-browser-check", "about:blank",
], { stdio: "ignore" });

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ }
}
if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Performance.enable");
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync("tools/memtest/mem-probe.js", "utf8") });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("hydraulic-press-tutorial", "2"); } catch {}` }); // skip the tutorial

const rows = []; const t0 = Date.now();
async function snap(label) {
  await cdp("HeapProfiler.collectGarbage"); await sleep(500);
  const m = Object.fromEntries((await cdp("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  const probe = await evaluate("window.__memProbe ? window.__memProbe.snapshot() : null");
  const game = await evaluate("window.__memGame ? window.__memGame() : null");
  const row = { label, sec: Math.round((Date.now() - t0) / 1000), heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), jsListeners: m.JSEventListeners, nodes: m.Nodes, documents: m.Documents, ...probe, game };
  rows.push(row); console.log(JSON.stringify(row));
}
const hide = `(() => { let s = "hidden"; Object.defineProperty(document, "visibilityState", { get: () => s, configurable: true }); window.__vis = (v) => { s = v; document.dispatchEvent(new Event("visibilitychange")); }; })()`;

await cdp("Page.navigate", { url: URL });
await sleep(6000);
await evaluate(readFileSync("tools/memtest/autoplay.js", "utf8"));
await snap("start");

// 1) continuous play, a row every 30 seconds
for (let t = 0; t < PLAY_MS; t += 30_000) { await sleep(Math.min(30_000, PLAY_MS - t)); await snap(`play ${Math.round((t + 30_000) / 1000)}s`); }

// 2) stress rounds in place of restarts (compare round 1 with round 13)
await evaluate(hide);
for (let i = 1; i <= ROUNDS; i++) {
  await evaluate(`document.getElementById("dexBtn").click()`); await sleep(1500);
  await evaluate(`document.getElementById("bookClose").click()`);
  await evaluate(`window.__vis("hidden")`); await sleep(700); await evaluate(`window.__vis("visible")`);
  await evaluate(`document.getElementById("gear").click()`); await sleep(300);
  await evaluate(`document.getElementById(${i % 2 ? '"langKo"' : '"langEn"'}).click()`); await sleep(300);
  await evaluate(`document.getElementById("sheetClose").click()`);
  await sleep(3000);
  await snap(`round ${i}`);
}
const pulls = await evaluate("window.__auto.pulls");
writeFileSync(OUT, JSON.stringify({ url: URL, playMs: PLAY_MS, pulls, chrome: "headless=new", rows }, null, 2));
console.log("pulls", pulls, "->", OUT);
ws.close(); chrome.kill();
