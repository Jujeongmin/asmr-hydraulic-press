// Crushes every item once (?preview=<id>) in the installed Chrome and reports anything that went wrong:
// script errors, failed requests (a missing clip), an item that never breaks, a long frame when it appears.
// Needs a dev server (the page must expose window.__memGame, development only). No packages are installed.
// Use: GAME_URL=http://127.0.0.1:8771/ OUT=tools/qa/sweep-result.json WORKERS=4 node tools/qa/sweep.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const OUT = process.env.OUT ?? "tools/qa/sweep-result.json";
const WORKERS = Number(process.env.WORKERS ?? 4);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = readFileSync("src/economy.ts", "utf8");
const ids = [...src.matchAll(/^\s*I\("([a-z0-9]+)", (-?\d+),/gm)].map((m) => ({ id: m[1], zone: Number(m[2]) }));
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const todo = ids.filter((x) => !only || only.includes(x.id));

async function browser(port) {
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "sweep-"))}`,
    "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=420,860", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const waiting = new Map(); const events = [];
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) events.push(m); };
  const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Network.enable"); await cdp("Log.enable");
  return { cdp, evaluate, events, close() { ws.close(); chrome.kill(); } };
}

const TAP = `(() => { const el = document.getElementById("lever"); if (!el || el.classList.contains("locked")) return false; const r = el.getBoundingClientRect();
  for (const t of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(t, { clientX: r.x + r.width / 2, clientY: r.y + 20, pointerId: 7, bubbles: true })); return true; })()`;
const FRAMES = `(() => { window.__f = { max: 0, last: performance.now() }; const tick = (t) => { const d = t - window.__f.last; if (d > window.__f.max) window.__f.max = d; window.__f.last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

async function crushOne(b, item) {
  const r = { ...item, ok: false, taps: 0, breakMs: null, appearFrameMs: null, breakFrameMs: null, errors: [], failed: [] };
  b.events.length = 0;
  const t0 = Date.now();
  await b.cdp("Page.navigate", { url: `${BASE}?preview=${item.id}` });
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) { await sleep(100); try { ready = (await b.evaluate("window.__memGame ? window.__memGame().phase : null")) === "ready"; } catch { /* navigating */ } }
  if (!ready) { r.errors.push("game did not start"); return collect(b, r); }
  r.loadMs = Date.now() - t0;
  await b.evaluate(FRAMES); await sleep(700);
  r.appearFrameMs = Math.round(await b.evaluate("window.__f.max")); await b.evaluate("window.__f.max = 0");
  const t1 = Date.now(); let phase = "ready";
  while (Date.now() - t1 < 30_000) {
    phase = await b.evaluate("window.__memGame().phase");
    if (phase !== "ready") break;
    if (await b.evaluate(TAP)) r.taps++;
    await sleep(120);
  }
  if (phase === "ready") { r.errors.push("never broke in 30 s"); return collect(b, r); }
  r.breakMs = Date.now() - t1;
  for (let i = 0; i < 120 && phase !== "ready"; i++) { await sleep(100); phase = await b.evaluate("window.__memGame().phase"); }
  if (phase !== "ready") r.errors.push("next item never arrived");
  r.breakFrameMs = Math.round(await b.evaluate("window.__f.max"));
  r.mem = await b.evaluate("(({ textures, geometries, liveTextures, liveTextureMB }) => ({ textures, geometries, liveTextures, liveTextureMB }))(window.__memGame())");
  r.ok = r.errors.length === 0;
  return collect(b, r);
}
function collect(b, r) {
  for (const e of b.events) {
    if (e.method === "Runtime.exceptionThrown") r.errors.push("exception: " + (e.params.exceptionDetails.exception?.description ?? e.params.exceptionDetails.text).slice(0, 300));
    if (e.method === "Runtime.consoleAPICalled" && e.params.type === "error") r.errors.push("console.error: " + e.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    if (e.method === "Log.entryAdded" && e.params.entry.level === "error" && !/vibrate/.test(e.params.entry.text) && !/favicon/.test(e.params.entry.url ?? "")) r.errors.push("log: " + e.params.entry.text.slice(0, 200) + " " + (e.params.entry.url ?? ""));
    if (e.method === "Network.responseReceived" && e.params.response.status >= 400 && !/favicon/.test(e.params.response.url)) r.failed.push(e.params.response.status + " " + e.params.response.url.split("/").pop());
    if (e.method === "Network.loadingFailed" && !e.params.canceled) r.failed.push("failed " + e.params.errorText);
  }
  if (r.errors.length || r.failed.length) r.ok = false;
  return r;
}

const results = []; let next = 0;
await Promise.all(Array.from({ length: Math.min(WORKERS, todo.length) }, async (_, w) => {
  const b = await browser(9340 + w);
  while (next < todo.length) {
    const item = todo[next++];
    let r; try { r = await crushOne(b, item); } catch (e) { r = { ...item, ok: false, errors: ["runner: " + e.message], failed: [] }; }
    results.push(r);
    if (!r.ok) console.log("PROBLEM", JSON.stringify(r));
    if (results.length % 40 === 0) console.log(`${results.length}/${todo.length}`);
  }
  b.close();
}));
results.sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id));
writeFileSync(OUT, JSON.stringify(results, null, 1));
const bad = results.filter((r) => !r.ok);
const slow = [...results].filter((r) => r.appearFrameMs != null).sort((a, b) => b.appearFrameMs - a.appearFrameMs).slice(0, 8).map((r) => `${r.id} ${r.appearFrameMs}ms`);
console.log(`done: ${results.length} items, ${bad.length} with problems -> ${OUT}`);
console.log("longest frame when the item appears:", slow.join(", "));
