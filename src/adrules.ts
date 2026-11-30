// Pure rules for ads (no SDK, no DOM), so they can be unit-tested.
// Interstitials: only when a new zone opens, never early in a session, and on their own clock (owner, 2026-11-30):
// three minutes after the last interstitial, one minute after a rewarded ad. Rewarded ads have no cooldown between
// them (each is the player's choice and has its own once-per-zone rule).
// Rewarded ads are always the player's choice and never block progress:
//   - zone clear: the bonus gold is tripled (30% of the next gate becomes 90%)
//   - golden press: 60 seconds of triple gold and a faster press (how items crush never changes)
//   - a free upgrade level when the player cannot afford one (once per zone)
// Times are seconds on one session clock, except the golden press, which counts play time only.

export const AD = {
  firstInterstitialAfter: 120, // no interstitial in the first two minutes
  gap: 180,                    // at least three minutes between two interstitials
  afterRewarded: 60,           // and one minute after a rewarded ad
  goldenSeconds: 60,
  goldenGold: 3,
  goldenSpeed: 1.5,
  clearBonusShare: 0.3,        // zone-clear bonus = 30% of the price of the next zone (90% with the ad)
  clearAdMul: 3,
  firstFreeUpgradeAfter: 90,   // a new session plays for a while before any ad button shows on the upgrades
  offerSeconds: 20,            // how long the golden press offer stays on screen
};

export type AdState = {
  start: number; lastInterstitial: number; lastRewarded: number;
  lastFreeZone: number; // the zone (counted across worlds) in which the free upgrade was last taken
  golden: number; // seconds of golden press left, counted only while the player can play
};
export const newAdState = (now: number): AdState => ({ start: now, lastInterstitial: -Infinity, lastRewarded: -Infinity, golden: 0, lastFreeZone: -1 });

/** An interstitial may show at a zone change only if the session is not new, the last interstitial is three minutes
 *  back and the last rewarded ad one minute back. */
export const canInterstitial = (s: AdState, now: number) =>
  now - s.start >= AD.firstInterstitialAfter && now - s.lastInterstitial >= AD.gap && now - s.lastRewarded >= AD.afterRewarded;
/** An ad the player actually saw (finished or not) starts its own clock. */
export const noteAd = (s: AdState, now: number, kind: "interstitial" | "rewarded") => {
  if (kind === "interstitial") s.lastInterstitial = now; else s.lastRewarded = now;
};

export const goldenOn = (s: AdState) => s.golden > 0;
/** Watching again while it runs adds another minute. */
export const startGolden = (s: AdState) => { s.golden += AD.goldenSeconds; };
/** Call with the time that passed while the player could actually play (not during an ad, a card or a hidden tab). */
export const tickGolden = (s: AdState, dt: number) => { if (s.golden > 0) s.golden = Math.max(0, s.golden - dt); };
export const goldMul = (s: AdState) => (goldenOn(s) ? AD.goldenGold : 1);
export const speedMul = (s: AdState) => (goldenOn(s) ? AD.goldenSpeed : 1);

/** One free level per zone: over a world of hours, more than that would hand out the whole Speed track. */
export const canFreeUpgrade = (s: AdState, now: number, zoneNo: number) => now - s.start >= AD.firstFreeUpgradeAfter && s.lastFreeZone !== zoneNo;
export const noteFreeUpgrade = (s: AdState, zoneNo: number) => { s.lastFreeZone = zoneNo; };

/** Bonus gold for clearing a zone, from the price of the zone that comes next (an ad triples it). */
export const clearBonus = (nextPrice: number) => Math.max(1, Math.round(nextPrice * AD.clearBonusShare));
