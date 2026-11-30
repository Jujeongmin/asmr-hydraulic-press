// Close-up screenshots of chosen items standing on the plate, as the player sees them before pulling the lever.
// Use: node tools/qa/snap.mjs <outDir> <id> [<id> ...]      (needs a dev server; GAME_URL to change it)
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const [dir, ...ids] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.PORT ?? 9370);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(dir, { recursive: true });
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "snap-"))}`,
  "--mute-audio", "--window-size=420,900", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
await cdp("Page.enable"); await cdp("Runtime.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
for (const id of ids) {
  await cdp("Page.navigate", { url: `${BASE}?preview=${id}` }); await sleep(2600);
  const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 80, clip: { x: 50, y: 400, width: 290, height: 220, scale: 1 } });
  writeFileSync(join(dir, id + ".jpg"), Buffer.from(data, "base64"));
}
ws.close(); chrome.kill();
