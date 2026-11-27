// Platform layer: everything that differs between Verse8 and a later YouTube Playables build lives here.
// Game code calls only these functions, never a platform SDK directly.
//
// Verse8 (now): progress is kept in localStorage on this device.
// TODO(server save): move progress to Verse8 Global User State so it follows the account.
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
