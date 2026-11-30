// Phone, landscape, small and desktop screenshots of every screen, taken in the installed Chrome (no packages).
// Use: GAME_URL=http://127.0.0.1:8771/ DIR=tools/qa/shots node tools/qa/shots.mjs
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.GAME_URL ?? "http://127.0.0.1:8771/";
const DIR = process.env.DIR ?? "tools/qa/shots";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9350;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(DIR, { recursive: true });

const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "shots-"))}`,
  "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=420,900", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map(); const errors = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
const size = (width, height, mobile = true) => cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
const shot = async (name) => { const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 72 }); writeFileSync(join(DIR, name + ".jpg"), Buffer.from(data, "base64")); console.log(name); };
const click = (id) => js(`document.getElementById("${id}").click()`);
const tap = () => js(`(() => { const el = document.getElementById("lever"); const r = el.getBoundingClientRect(); for (const t of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(t, { clientX: r.x + r.width / 2, clientY: r.y + 20, pointerId: 7, bubbles: true })); })()`);
await cdp("Page.enable"); await cdp("Runtime.enable");

await size(390, 844);
await cdp("Page.navigate", { url: BASE + "?ads=mock" }); await sleep(3500);
await shot("p1-first-run");
await tap(); await sleep(900); await shot("p2-pressing");
for (let i = 0; i < 40; i++) { await tap(); await sleep(400); }
await shot("p3-play");
await click("dexBtn"); await sleep(3500); await shot("p4-book");
await click("bookClose"); await sleep(300);
await click("gear"); await sleep(400); await shot("p5-settings");
await click("langKo"); await sleep(300); await click("sheetClose"); await sleep(500); await shot("p6-korean");
await size(844, 390); await sleep(900); await shot("l1-landscape");
await click("dexBtn"); await sleep(1200); await shot("l2-landscape-book"); await click("bookClose");
await size(320, 568); await sleep(900); await shot("s1-small");
await size(1440, 900, false); await sleep(900); await shot("d1-desktop");
// the zone-clear card: keep playing on a phone screen until it shows (zone 1 takes under 2.5 minutes)
await size(390, 844); await sleep(500);
for (let i = 0; i < 500; i++) {
  if (await js(`!document.getElementById("result").hidden`)) break;
  await js(`(() => { for (const id of ["upInc", "upSpd"]) { const b = document.getElementById(id); if (b && !b.disabled) { b.click(); break; } } })()`);
  await tap(); await sleep(400);
}
await sleep(1200); await shot("p7-zone-clear");
console.log("errors:", JSON.stringify(errors));
ws.close(); chrome.kill();
