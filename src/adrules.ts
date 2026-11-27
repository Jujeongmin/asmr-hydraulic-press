// Pure rules for ads (no SDK, no DOM), so they can be unit-tested.
// Interstitials: only when a new zone opens, never early in a session, never close to another ad.
// Rewarded ads are always the player's choice and never block progress:
//   - zone clear: the bonus gold is tripled
//   - golden press: 60 seconds of triple gold and a faster press (how items crush never changes)
//   - a free upgrade level when the player cannot afford one
//   - a delivery box pays double
// Times are seconds on one session clock, except the golden press, which counts play time only.

export const AD = {
  firstInterstitialAfter: 120, // no interstitial in the first two minutes
  gap: 180,                    // at least three minutes between an interstitial and any ad before it
  goldenSeconds: 60,
  goldenGold: 3,
  goldenSpeed: 1.5,
  clearBonusShare: 0.2,        // zone-clear bonus = 20% of the price of the next zone
  clearAdMul: 3,
  crateAdMul: 2,
  freeUpgradeGap: 180,
  firstFreeUpgradeAfter: 90,   // a new session plays for a while before any ad button shows on the upgrades
  offerSeconds: 20,            // how long the golden press offer stays on screen
};

export type AdState = {
  start: number; lastAd: number; lastFree: number;
  golden: number; // seconds of golden press left, counted only while the player can play
};
export const newAdState = (now: number): AdState => ({ start: now, lastAd: -Infinity, golden: 0, lastFree: -Infinity });

/** An interstitial may show at a zone change only if the session is not new and no ad ran recently. */
export const canInterstitial = (s: AdState, now: number) => now - s.start >= AD.firstInterstitialAfter && now - s.lastAd >= AD.gap;
/** Any ad the player actually saw (interstitial or rewarded, finished or not) restarts the gap. */
export const noteAd = (s: AdState, now: number) => { s.lastAd = now; };

export const goldenOn = (s: AdState) => s.golden > 0;
/** Watching again while it runs adds another minute. */
export const startGolden = (s: AdState) => { s.golden += AD.goldenSeconds; };
/** Call with the time that passed while the player could actually play (not during an ad, a card or a hidden tab). */
export const tickGolden = (s: AdState, dt: number) => { if (s.golden > 0) s.golden = Math.max(0, s.golden - dt); };
export const goldMul = (s: AdState) => (goldenOn(s) ? AD.goldenGold : 1);
export const speedMul = (s: AdState) => (goldenOn(s) ? AD.goldenSpeed : 1);

export const canFreeUpgrade = (s: AdState, now: number) => now - s.start >= AD.firstFreeUpgradeAfter && now - s.lastFree >= AD.freeUpgradeGap;
export const noteFreeUpgrade = (s: AdState, now: number) => { s.lastFree = now; };

/** Bonus gold for clearing a zone, from the price of the zone that comes next. */
export const clearBonus = (nextPrice: number) => Math.max(1, Math.round(nextPrice * AD.clearBonusShare));
