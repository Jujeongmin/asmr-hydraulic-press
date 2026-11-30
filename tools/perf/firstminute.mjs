// First-minute hitch finder: a new player's first minute on a phone-like CPU.
// Drives the installed Chrome over CDP (off-screen window, real GPU), starts from an empty save, throttles the CPU
// (default 4x, roughly a mid-range phone), plays like tools/memtest/autoplay.js, and records:
//   - every frame longer than 50 ms (from requestAnimationFrame) and every long task,
//   - a sampling CPU profile; for each long frame it prints the functions that took the time.
// Use: GAME_URL=http://127.0.0.1:8771/ SECONDS=60 THROTTLE=4 node tools/perf/firstminute.mjs   (a dev server: readable names)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const SECONDS = Number(process.env.SECONDS ?? 60);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const OUT = process.env.OUT ?? "";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "hp-perf-"))}`,
  "--window-position=-2400,0", "--window-size=420,900", "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
  "--disable-features=CalculateNativeWinOcclusion", "--no-first-run", "--no-default-browser-check", "about:blank",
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

await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Profiler.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
await cdp("Profiler.setSamplingInterval", { interval: 500 });
// frame clock + long tasks, from the very first script
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  localStorage.clear();
  window.__perf = { t0: performance.now(), frames: [], long: [], marks: [] };
  (function loop(prev) { requestAnimationFrame((t) => { const dt = t - prev; if (dt > 50) __perf.frames.push([Math.round(prev), Math.round(dt)]); loop(t); }); })(performance.now());
  __perf.errors = []; addEventListener("error", (e) => __perf.errors.push(String(e.message) + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno));
  addEventListener("unhandledrejection", (e) => __perf.errors.push("rejection: " + String(e.reason && (e.reason.stack || e.reason))));
  __perf.progs = []; const seenProg = new Set();
  setInterval(() => { if (!window.__programs) return; for (const n of window.__programs()) if (!seenProg.has(n)) { seenProg.add(n); __perf.progs.push([Math.round(performance.now()), n]); } }, 100);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __perf.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch {}
` });
// open the origin first, so the game loads in the same renderer process the profiler is attached to
await cdp("Page.navigate", { url: new globalThis.URL("package.json", URL).href }); await sleep(800);
await cdp("Profiler.start");
const profAt = Date.now(); // epoch ms of the profile's start, to line its clock up with the page's
await cdp("Page.navigate", { url: URL });
await sleep(4000);
await evaluate(readFileSync("tools/memtest/autoplay.js", "utf8"));
await sleep(SECONDS * 1000);
const { profile } = await cdp("Profiler.stop");
const perf = await evaluate("({ frames: __perf.frames, long: __perf.long, progs: __perf.progs, errors: __perf.errors, phase: window.__memGame && window.__memGame().phase, ready: window.__readyAt, timeOrigin: performance.timeOrigin, pulls: window.__auto && window.__auto.pulls })");
ws.close(); chrome.kill();

// ---- attribute each long frame to functions (self time of samples inside it, grouped by function+file) ----
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const label = (n) => { const f = n.callFrame; const file = (f.url.split("/").pop() || "").split("?")[0]; return `${f.functionName || "(anon)"} ${file}:${f.lineNumber + 1}`; };
// sample times in profile clock (µs) -> page performance.now() (ms): profile.startTime is on the same monotonic clock base as timeOrigin in µs
// sample time -> page time (ms since the game page's timeOrigin), through the epoch: good to a few ms
const times = []; let t = profile.startTime; for (const d of profile.timeDeltas) { t += d; times.push((t - profile.startTime) / 1000 + profAt - perf.timeOrigin); }
const report = [];
for (const [start, dur] of perf.frames.filter(([s]) => s > 300)) {
  const lo = start, hi = start + dur, self = new Map(), incl = new Map();
  profile.samples.forEach((id, i) => {
    const tm = times[i]; if (tm < lo || tm > hi) return;
    const n = nodes.get(id); if (!n) return;
    const k = label(n); if (n.callFrame.functionName === "(idle)" || n.callFrame.functionName === "(program)") return;
    self.set(k, (self.get(k) ?? 0) + 0.5);
    const seen = new Set(); let p = id;
    while (p != null) { const pn = nodes.get(p); const pk = label(pn); if (!seen.has(pk) && /\/src\//.test(pn.callFrame.url)) { seen.add(pk); incl.set(pk, (incl.get(pk) ?? 0) + 0.5); } p = parent.get(p); }
  });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}ms`);
  report.push({ at: +(start / 1000).toFixed(2), ms: dur, ourCode: top(incl, 6), self: top(self, 4) });
}
const sum = { seconds: SECONDS, throttle: THROTTLE, pulls: perf.pulls, longFrames: perf.frames.length, over100: perf.frames.filter(([, d]) => d > 100).length,
  worst: Math.max(0, ...perf.frames.map(([, d]) => d)), longTasks: perf.long.length };
console.log(JSON.stringify(sum));
for (const r of report.filter((r) => r.ms > 80)) console.log(`\n@${r.at}s ${r.ms}ms\n  ours: ${r.ourCode.join(" | ")}\n  self: ${r.self.join(" | ")}`);
if (OUT) writeFileSync(OUT, JSON.stringify({ sum, report, frames: perf.frames, long: perf.long, progs: perf.progs }, null, 1));
// shader programs that first appeared after the first two seconds (each one is a compile the player may feel)
for (const [t, n] of perf.progs ?? []) if (t > 2500) console.log(`program @${(t / 1000).toFixed(1)}s  ${n.slice(0, 160)}`);
for (const e of perf.errors ?? []) console.log("ERROR " + e.slice(0, 400));
console.log("phase at the end: " + perf.phase);
