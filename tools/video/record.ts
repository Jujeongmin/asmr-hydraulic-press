// Records a short gameplay clip for store pages: a square 720x720 video with the game's own sound.
// Drives the installed Chrome over the DevTools protocol (no extra packages), like tools/memtest/run.mjs.
// It plays a prepared save (fruit zone, a press with many parts bolted on, fever two crushes away):
// two normal crushes, then the fever starts and the lever is mashed until the fever ends.
// Frames come from Page.startScreencast; the sound is tapped where the game's audio graph meets the speakers
// (a MediaStreamDestination next to the AudioDestination) and recorded with MediaRecorder.
// Use (with a release build served, so the test menu is not in the picture):
//   npm run build && npx vite preview --port 8790 --strictPort
//   npx vite-node tools/video/record.ts            -> store/video/gameplay-720.mp4
// Env: GAME_URL, OUT, ZONE (0-based zone to film, default 5 = fruit), SIZE (default 720), CHROME.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as E from "../../src/economy";

const URL = process.env.GAME_URL ?? "http://127.0.0.1:8790/";
const OUT = process.env.OUT ?? "store/video/gameplay-720.mp4";
const ZONE = Number(process.env.ZONE ?? 5);
const SIZE = Number(process.env.SIZE ?? 720);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9334;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- the save: everything before ZONE crushed once, all ten items of ZONE here, a well-built press ----
const P = E.newProgress();
for (let z = 0; z < ZONE; z++) for (const o of E.zoneItems(z)) { const k = E.foundKey(0, o.id); P.found.add(k); P.counts[k] = 1; }
for (const o of E.zoneItems(ZONE)) { const k = E.foundKey(0, o.id); P.found.add(k); P.counts[k] = 2; }
Object.assign(P, { zone: ZONE, cycle: 0, open: E.PER_ZONE, arrive: 0, cleared: ZONE, bonus: 0, spd: 10, inc: 22 });
P.money = Math.round(E.nextPrice(P) * 0.4);
P.fever = E.FEVER_FILL - 3; // warm-up crush, one filmed crush, and the next one starts the fever
P.daily = new Date().toISOString().slice(0, 10); P.spawns = 1; // keep the daily special out of the shot
P.lastSeen = Date.now();
const SAVE = E.serialize(P);

const work = mkdtempSync(join(tmpdir(), "hp-video-"));
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, "profile")}`,
  "--window-position=-2400,0", "--window-size=900,900", "--autoplay-policy=no-user-gesture-required",
  "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
  "--disable-features=CalculateNativeWinOcclusion", "--lang=en-US", "--no-first-run", "--no-default-browser-check", "about:blank",
], { stdio: "ignore" });

let target: { webSocketDebuggerUrl: string } | undefined;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t: { type: string }) => t.type === "page"); } catch { /* not up yet */ }
}
if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const waiting = new Map<number, [(v: any) => void, (e: Error) => void]>();
const frames: { ts: number; file: string }[] = [];
let framing = false;
ws.onmessage = (ev) => {
  const m = JSON.parse(String(ev.data));
  if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id)!; waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); return; }
  if (m.method === "Page.screencastFrame") {
    const { data, metadata, sessionId } = m.params;
    if (framing) { const file = join(work, `f${String(frames.length).padStart(5, "0")}.jpg`); writeFileSync(file, Buffer.from(data, "base64")); frames.push({ ts: metadata.timestamp, file }); }
    ws.send(JSON.stringify({ id: ++seq, method: "Page.screencastFrameAck", params: { sessionId } }));
  }
};
const cdp = (method: string, params: object = {}) => new Promise<any>((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression: string) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await cdp("Page.enable"); await cdp("Runtime.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: SIZE, height: SIZE, deviceScaleFactor: 1, mobile: false });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try {
  localStorage.setItem("hydraulic-press-v1", ${JSON.stringify(SAVE)});
  localStorage.setItem("hydraulic-press-tutorial", "2"); localStorage.setItem("hydraulic-press-lang", "en");
} catch {}
(() => { // tap the game's sound where it reaches the speakers
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = connect.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && !window.__tap) { const md = this.context.createMediaStreamDestination(); connect.call(this, md); window.__tap = md.stream; }
    return r;
  };
})();` });
let lever = { x: 0, y: 0 };
const tap = async () => {
  for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x: lever.x, y: lever.y, button: "left", clickCount: 1 });
};
const free = () => evaluate(`!document.getElementById("lever").classList.contains("locked")`);
const waitFree = async (max = 8000) => { const t = Date.now(); while (!(await free()) && Date.now() - t < max) await sleep(40); };

// The film opens on a juicy item of the zone (not a guest from an earlier zone): reload until the item after the
// warm-up crush is one of them. The warm-up's first tap also unlocks the sound and starts the music.
const juicy = new Set(E.zoneItems(ZONE).filter((o) => o.mat === "liquid").map((o) => o.names.en));
for (let tries = 0; tries < 12; tries++) {
  await cdp("Page.navigate", { url: URL });
  await sleep(5000);
  lever = await evaluate(`(() => { const r = document.getElementById("lever").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 40 }; })()`);
  await tap(); await sleep(400); await waitFree(); await sleep(1500);
  const name: string = await evaluate(`document.getElementById("objName").textContent`);
  if (juicy.has(name) || !juicy.size) { console.log("opening on", name); break; }
}

// ---- record ----
await evaluate(`(() => { window.__chunks = []; const r = new MediaRecorder(window.__tap, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 160000 });
  r.ondataavailable = (e) => window.__chunks.push(e.data); r.onstart = () => { window.__audioStart = Date.now() / 1000; }; window.__rec = r; r.start(); })()`);
framing = true;
await cdp("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: SIZE, maxHeight: SIZE, everyNthFrame: 1 });
await sleep(700);
await tap(); await sleep(300); await waitFree(); await sleep(350); // crush 1
await tap(); await sleep(300); await waitFree(); await sleep(250); // crush 2: the fever starts
const fevT = Date.now();
while (Date.now() - fevT < 6000 && (await evaluate(`document.getElementById("lever").classList.contains("fever")`))) { await tap(); await sleep(170); } // mash
await sleep(1300);
await cdp("Page.stopScreencast"); framing = false;
const audio64: string = await evaluate(`new Promise((res) => { const r = window.__rec; r.onstop = () => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.readAsDataURL(new Blob(window.__chunks, { type: "audio/webm" })); }; r.stop(); })`);
const audioStart: number = await evaluate("window.__audioStart");
ws.close(); chrome.kill();

// ---- encode: frames at their real times -> constant 30 fps, the recorded sound lined up with them ----
writeFileSync(join(work, "audio.webm"), Buffer.from(audio64, "base64"));
const t0 = frames[0].ts, list: string[] = [];
frames.forEach((f, i) => { list.push(`file '${f.file.replace(/\\/g, "/")}'`); list.push(`duration ${((frames[i + 1]?.ts ?? f.ts + 1 / 30) - f.ts).toFixed(4)}`); });
list.push(`file '${frames[frames.length - 1].file.replace(/\\/g, "/")}'`);
writeFileSync(join(work, "frames.txt"), list.join("\n"));
const offset = t0 - audioStart; // seconds of sound recorded before the first frame
const dur = Math.min(15, frames[frames.length - 1].ts - t0);
mkdirSync(join(OUT, ".."), { recursive: true });
const ff = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(work, "frames.txt"),
  ...(offset >= 0 ? ["-ss", offset.toFixed(3)] : ["-itsoffset", (-offset).toFixed(3)]), "-i", join(work, "audio.webm"),
  "-map", "0:v", "-map", "1:a", "-t", dur.toFixed(2),
  "-vf", `fps=30,scale=${SIZE}:${SIZE}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", "20",
  "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", OUT], { stdio: "inherit" });
console.log(JSON.stringify({ frames: frames.length, seconds: +dur.toFixed(2), audioOffset: +offset.toFixed(3), ffmpeg: ff.status, out: OUT }));
rmSync(work, { recursive: true, force: true });
