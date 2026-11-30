// Zone-open smoothness: a save whose zone is cleared (the Next button can open the next one), played on a slow CPU
// (THROTTLE, default 4x) while the next zone's place is prepared ahead, then the Next button is tapped. Reports the
// frames over 50 ms while playing (and what the press was doing) and in the 3 s after opening.
// Use (dev server running): npx vite-node tools/perf/zoneopen.ts     Env: GAME_URL, ZONE (0-based), SECONDS, THROTTLE
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as E from "../../src/economy";

const URL = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const ZONE = Number(process.env.ZONE ?? 5), SECONDS = Number(process.env.SECONDS ?? 25), THROTTLE = Number(process.env.THROTTLE ?? 4);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9337;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const P = E.newProgress();
for (let z = 0; z <= ZONE; z++) for (const o of E.zoneItems(z)) { const k = E.foundKey(0, o.id); P.found.add(k); P.counts[k] = 2; }
Object.assign(P, { zone: ZONE, open: process.env.CLEARED === "0" ? 3 : E.PER_ZONE, cleared: ZONE, spd: 6, inc: 10, money: 1e12 }); // CLEARED=0: nothing is prepared (a comparison)
const SAVE = E.serialize(P);

const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "hp-open-"))}`,
  "--window-position=-2400,0", "--window-size=1320,920", "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion",
  "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let target: { webSocketDebuggerUrl: string } | undefined;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t: { type: string }) => t.type === "page"); } catch { /* not up */ } }
if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map<number, (v: any) => void>();
ws.onmessage = (ev) => { const m = JSON.parse(String(ev.data)); if (m.id && waiting.has(m.id)) { waiting.get(m.id)!(m.result); waiting.delete(m.id); } };
const cdp = (method: string, params: object = {}) => new Promise<any>((res) => { const id = ++seq; waiting.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression: string) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await cdp("Page.enable"); await cdp("Runtime.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  localStorage.setItem("hydraulic-press-v1", ${JSON.stringify(SAVE)}); localStorage.setItem("hydraulic-press-tutorial", "2");
  window.__long = []; (function () { let last = performance.now(); const f = () => { const n = performance.now(), d = n - last; last = n;
    if (d > 50 && window.__memGame) window.__long.push([Math.round(n), Math.round(d), window.__memGame().phase]); requestAnimationFrame(f); }; requestAnimationFrame(f); })();
` });
await cdp("Page.navigate", { url: URL });
await sleep(6000);
await cdp("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
await evaluate("window.__long.length = 0");
await evaluate(readFileSync("tools/memtest/autoplay.js", "utf8"));
await sleep(SECONDS * 1000);
const playing = await evaluate("window.__long.splice(0)");
await evaluate("window.__auto && window.__auto.stop && window.__auto.stop()");
const t0 = await evaluate(`(() => { document.getElementById("nextBtn").click(); return performance.now(); })()`);
await sleep(3000);
const opening = (await evaluate("window.__long.splice(0)")).map(([t, d, ph]: number[]) => [Math.round(t - t0), d, ph]);
console.log(JSON.stringify({ zone: ZONE, throttle: THROTTLE, playSeconds: SECONDS, longWhilePlaying: playing.map(([, d, ph]: any[]) => `${d}ms ${ph}`), longAfterNext: opening.map(([t, d]: number[]) => `+${t}ms ${d}ms`), zoneNow: await evaluate("__memGame().zone") }));
ws.close(); chrome.kill();
