// Platform layer: everything that differs between Verse8 and a later YouTube Playables build lives here.
// Game code calls only these functions, never a platform SDK directly.
//
// Verse8 (now): progress follows the Verse8 account (Global User State, server/src/server.ts) with a copy in
// localStorage on this device; see `cloud` below.
// YouTube Playables (later): swap this file for the ytgame SDK (saveData/loadData, pause/resume, audio toggle).

import { Verse8Ads } from "@verse8/ads";

function safeLocal(): Storage | null {
  try {
    const s = window.localStorage;
    const k = "__probe__";
    s.setItem(k, "1");
    s.removeItem(k);
    return s;
  } catch {
    return null; // blocked in some iframes / private windows
  }
}

const memory = new Map<string, string>();
const local = safeLocal();

export const storage = {
  get(key: string): string | null {
    if (local) {
      try { return local.getItem(key); } catch { /* fall through */ }
    }
    return memory.get(key) ?? null;
  },
  set(key: string, value: string) {
    memory.set(key, value);
    if (local) {
      try { local.setItem(key, value); } catch { /* quota or blocked: memory copy still works this session */ }
    }
  },
};

// ---- account save (Verse8 Global User State) ----
// Only when Verse8 tells us who is playing (an `account` in the iframe address, or the editor's container): a guest
// in a plain browser would get a throwaway account, so the device copy is all they need. The SDK is loaded lazily
// (its own chunk) so it never slows the first frame. Nothing here throws: no server means the device copy alone.
type CloudSave = { save: string; rank: number };
type Remote = { remoteFunction(fn: string, args?: unknown[]): Promise<any> };
const CONNECT_MS = 5000, CALL_MS = 6000;
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
let remote: Promise<Remote | null> | null = null;
function server(): Promise<Remote | null> {
  remote ??= (async () => {
    try {
      const { GameServer } = await import("@agent8/gameserver");
      const s = GameServer.getInstance();
      if (!s.connected) await withTimeout(s.connect(), CONNECT_MS);
      return s.connected ? s : null;
    } catch (e) { console.warn("[cloud] no game server", e); return null; }
  })();
  const r = remote;
  r.then((s) => { if (!s && remote === r) remote = null; }); // try again next time
  return r;
}
let pending: CloudSave | null = null, sending = false, lastSent = 0, timer = 0;
const SEND_EVERY_MS = 15000; // a save at most every 15 s (and on hide): progress is lost only from the last few crushes
async function flush() {
  if (!pending || sending) return;
  sending = true;
  const data = pending; pending = null; lastSent = Date.now();
  try {
    const s = await server();
    if (!s) { pending ??= data; return; }
    await withTimeout(s.remoteFunction("saveProgress", [data.save, data.rank]), CALL_MS);
  } catch (e) { pending ??= data; console.warn("[cloud] save failed", e); }
  finally { sending = false; }
}
export const cloud = {
  enabled: (() => {
    try { return new URLSearchParams(location.search).has("account") || location.hostname.startsWith("agent8-container"); } catch { return false; }
  })(),
  /** The account's save, or null (new account, no server, or too slow). */
  async load(): Promise<CloudSave | null> {
    if (!cloud.enabled) return null;
    try {
      const s = await server();
      if (!s) return null;
      const r = await withTimeout(s.remoteFunction("loadProgress"), CALL_MS);
      return r && typeof r.save === "string" ? { save: r.save, rank: Number(r.rank) || 0 } : null;
    } catch (e) { console.warn("[cloud] load failed", e); return null; }
  },
  /** Queue this save for the account; sent at most every 15 s, or at once with `now` (page hidden). */
  save(save: string, rank: number, now = false) {
    if (!cloud.enabled) return;
    pending = { save, rank };
    clearTimeout(timer);
    const wait = now ? 0 : Math.max(0, SEND_EVERY_MS - (Date.now() - lastSent));
    timer = window.setTimeout(() => void flush(), wait);
  },
};

export function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

// Called when the page is hidden/shown so audio and the loop can pause.
export function onVisibilityChange(cb: (visible: boolean) => void) {
  document.addEventListener("visibilitychange", () => cb(document.visibilityState === "visible"));
}

// ---- ads ----
// Verse8: rewarded and interstitial ads go through @verse8/ads (it only relays to the Verse8 host page).
// show* always resolves; a reward is given only for status "rewarded". Calls must come from a tap or click.
// YouTube Playables (later): swap this block for the ytgame ads functions.
export type AdOutcome = "rewarded" | "dismissed" | "unavailable";
let adsOff = false;  // the platform said ads cannot be shown here: hide ad buttons for the rest of the session
let adBusy = false;  // the SDK shows one ad at a time
let hostAnswered = false; // the host has replied to at least one ad request this session
// Without a time limit a host that never answers (an iframe that is not the Verse8 shell) would leave the game
// waiting for ever. The limit covers the whole ad, so it must be longer than the longest ad.
const REWARDED_MS = 120_000, INTERSTITIAL_MS = 60_000;
/** A failed request: ads are off for the session if the platform says so, or if the host has never replied at all. */
const failed = (code: string) => {
  if (code === "unsupported_env" || (code === "timeout" && !hostAnswered)) adsOff = true;
  if (code !== "timeout") hostAnswered = true;
};
// Development only: ?ads=mock pretends every ad was watched, so the ad buttons can be tried on localhost.
const mockAds = import.meta.env.DEV && new URLSearchParams(location.search).get("ads") === "mock";
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const ads = {
  /** False once the platform has reported that ads are not supported here (known only after the first try). */
  usable: () => !adsOff,
  busy: () => adBusy,
  async rewarded(placementId: string): Promise<AdOutcome> {
    if (adsOff || adBusy) return "unavailable";
    adBusy = true;
    try {
      if (mockAds) { await pause(900); return "rewarded"; }
      const r = await Verse8Ads.showRewarded({ placementId, timeoutMs: REWARDED_MS });
      if (r.status === "failed") { failed(r.error.code); return "unavailable"; }
      hostAnswered = true;
      return r.status;
    } catch {
      return "unavailable";
    } finally {
      adBusy = false;
    }
  },
  /** Resolves when the ad is over or could not be shown; there is nothing to branch on. */
  async interstitial(placementId: string): Promise<void> {
    if (adsOff || adBusy) return;
    adBusy = true;
    try {
      if (mockAds) { await pause(700); return; }
      const r = await Verse8Ads.showInterstitial({ placementId, timeoutMs: INTERSTITIAL_MS });
      if (r.status === "failed") failed(r.error.code); else hostAnswered = true;
    } catch {
      /* no ad: carry on */
    } finally {
      adBusy = false;
    }
  },
};
