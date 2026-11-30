// Starts the installed Chrome without a window and talks to it over the DevTools protocol (no packages needed).
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Every item id with its zone, read from the item table. */
export const itemIds = () => [...readFileSync("src/economy.ts", "utf8").matchAll(/^\s*I\("([a-z0-9]+)", (-?\d+),/gm)].map((m) => ({ id: m[1], zone: Number(m[2]) }));
export const TAP_LEVER = `(() => { const el = document.getElementById("lever"); if (!el || el.classList.contains("locked")) return false; const r = el.getBoundingClientRect();
  for (const t of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(t, { clientX: r.x + r.width / 2, clientY: r.y + 20, pointerId: 7, bubbles: true })); return true; })()`;

export async function open(port, { width = 390, height = 844, scale = 1 } = {}) {
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "qa-"))}`,
    "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=420,900", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  if (!target) { chrome.kill(); throw new Error("Chrome did not start"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const waiting = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && waiting.has(m.id)) { const [res, rej] = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
  const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: true });
  return {
    cdp, js,
    go: (url) => cdp("Page.navigate", { url }),
    async shot(file, clip) { const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 78, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); writeFileSync(file, Buffer.from(data, "base64")); },
    close() { ws.close(); chrome.kill(); },
  };
}
