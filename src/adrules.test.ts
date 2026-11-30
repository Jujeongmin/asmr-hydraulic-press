import { describe, expect, it } from "vitest";
import { AD, canFreeUpgrade, canInterstitial, clearBonus, goldMul, newAdState, noteAd, noteFreeUpgrade, speedMul, startGolden, tickGolden } from "./adrules";
import { grantLevel, maxLevel, newProgress, SPD_EVEN } from "./economy";

describe("interstitials", () => {
  it("never in the first two minutes", () => {
    const s = newAdState(50); // the session clock does not start at zero
    expect(canInterstitial(s, 50 + AD.firstInterstitialAfter - 1)).toBe(false);
    expect(canInterstitial(s, 50 + AD.firstInterstitialAfter)).toBe(true);
  });
  it("keeps three minutes after an interstitial, one minute after a rewarded ad", () => {
    const s = newAdState(0);
    noteAd(s, 300, "interstitial");
    expect(canInterstitial(s, 300 + AD.gap - 1)).toBe(false);
    expect(canInterstitial(s, 300 + AD.gap)).toBe(true);
    const r = newAdState(0);
    noteAd(r, 300, "rewarded");
    expect(AD.afterRewarded).toBeLessThan(AD.gap);
    expect(canInterstitial(r, 300 + AD.afterRewarded - 1)).toBe(false);
    expect(canInterstitial(r, 300 + AD.afterRewarded)).toBe(true); // not three minutes: rewarded ads have their own clock
  });
});

describe("rewarded", () => {
  it("golden press: triple gold and a faster press for a minute, stacking when watched again", () => {
    const s = newAdState(0);
    expect(goldMul(s)).toBe(1);
    startGolden(s);
    tickGolden(s, AD.goldenSeconds - 1);
    expect(goldMul(s)).toBe(AD.goldenGold);
    expect(speedMul(s)).toBe(AD.goldenSpeed);
    tickGolden(s, 5); // only play time is passed in, so an ad or a hidden tab never eats the minute
    expect(goldMul(s)).toBe(1);
    expect(s.golden).toBe(0);
    startGolden(s); startGolden(s);
    expect(s.golden).toBe(2 * AD.goldenSeconds);
  });
  it("a free level is always a level up: neither upgrade has a top", () => {
    const p = newProgress();
    expect(grantLevel(p, "inc")).toBe(true);
    expect(p.inc).toBe(2);
    p.spd = SPD_EVEN;
    expect(grantLevel(p, "spd")).toBe(true);
    expect(p.spd).toBe(SPD_EVEN + 1);
    expect(maxLevel.spd).toBe(Infinity);
  });
  it("free upgrade: not in the first minute and a half, then once per zone", () => {
    const s = newAdState(0);
    expect(canFreeUpgrade(s, AD.firstFreeUpgradeAfter - 1, 0)).toBe(false);
    expect(canFreeUpgrade(s, AD.firstFreeUpgradeAfter, 0)).toBe(true);
    noteFreeUpgrade(s, 0);
    expect(canFreeUpgrade(s, 99999, 0)).toBe(false); // however long the player stays in the zone
    expect(canFreeUpgrade(s, 99999, 1)).toBe(true);
  });
  it("zone-clear bonus is three tenths of the next price, at least 1; the ad never pays more than the gate itself", () => {
    expect(clearBonus(1000)).toBe(300);
    expect(AD.clearBonusShare * AD.clearAdMul).toBeLessThan(1);
    expect(clearBonus(1)).toBe(1);
  });
});
