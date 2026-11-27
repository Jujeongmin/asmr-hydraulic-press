// DOM for the rewarded-ad moments: the zone-clear result card, the golden press offer and its countdown,
// the "double" button on a delivery box. It only shows and hides things and reports taps; the rules live in
// adrules.ts and the game decides what happens. Every ad is the player's choice and nothing here blocks play.
import { AD } from "./adrules";
import { short, t } from "./i18n";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export type AdUiHandlers = { onClaim: () => void; onTriple: () => void; onGolden: () => void; onCrate: () => void };

export function createAdUi(h: AdUiHandlers) {
  const el = {
    result: $("result"), title: $("resultTitle"), sub: $("resultSub"), gold: $("resultGold"),
    ad: $<HTMLButtonElement>("resultAd"), adGold: $("resultAdGold"), claim: $<HTMLButtonElement>("resultClaim"),
    golden: $("golden"), goldenT: $("goldenT"), offer: $<HTMLButtonElement>("goldenOffer"), offerT: $("goldenOfferT"),
    crate: $<HTMLButtonElement>("crateAd"),
  };
  let adsShown = true, offerTimer = 0, crateTimer = 0, shownSeconds = -1;
  const tap = (b: HTMLElement, fn: () => void) => {
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
  };
  tap(el.claim, h.onClaim); tap(el.ad, h.onTriple); tap(el.offer, h.onGolden); tap(el.crate, h.onCrate);
  let armed = true, busyNow = false; // the card ignores taps for a moment after it appears (no accidental ad)
  const lock = () => { const off = busyNow || !armed; el.ad.disabled = off; el.claim.disabled = off; el.offer.disabled = busyNow; el.crate.disabled = busyNow; };
  addEventListener("keydown", (e) => { if (e.code === "Escape" && !el.result.hidden && armed && !busyNow) h.onClaim(); });

  const api = {
    applyLang() {
      el.claim.textContent = t("claim"); el.offerT.textContent = t("goldenPress"); el.sub.textContent = t("bonus");
      for (const tag of document.querySelectorAll("[data-ad]")) tag.textContent = t("ad"); // every ad button says it is an ad
    },
    /** Zone clear: the bonus, a plain claim button, and (if ads work here) a button that triples it. */
    openResult(title: string, bonus: number) {
      el.title.textContent = title;
      el.gold.textContent = short(bonus);
      el.adGold.textContent = "+" + short(bonus * AD.clearAdMul);
      el.ad.hidden = !adsShown;
      $("book").hidden = true; $("sheet").hidden = true; // one dialog at a time
      el.result.hidden = false;
      armed = false; lock();
      window.setTimeout(() => { armed = true; lock(); if (!el.result.hidden) el.claim.focus(); }, 700);
    },
    closeResult() { el.result.hidden = true; },
    resultOpen: () => !el.result.hidden,
    /** While an ad is loading or playing, no button here can be pressed twice. */
    busy(on: boolean) { busyNow = on; lock(); },
    /** The golden press offer pops in for a while, then leaves by itself. */
    offerGolden() {
      if (!adsShown) return;
      el.offer.hidden = false;
      clearTimeout(offerTimer);
      offerTimer = window.setTimeout(() => { el.offer.hidden = true; }, AD.offerSeconds * 1000);
    },
    hideGoldenOffer() { clearTimeout(offerTimer); el.offer.hidden = true; },
    /** Countdown under the gold counter while the golden press runs (0 hides it). Touches the DOM once a second. */
    golden(secondsLeft: number) {
      const s = Math.ceil(secondsLeft);
      if (s === shownSeconds) return;
      shownSeconds = s;
      el.golden.hidden = s <= 0;
      el.goldenT.textContent = String(s);
    },
    /** "Double it" next to the gold a delivery box just paid; it leaves after a few seconds. */
    offerCrate(x: number, y: number) {
      if (!adsShown) return;
      el.crate.style.left = x + "px"; el.crate.style.top = y + "px";
      el.crate.hidden = false;
      clearTimeout(crateTimer);
      crateTimer = window.setTimeout(() => { el.crate.hidden = true; }, 6000);
    },
    hideCrate() { clearTimeout(crateTimer); el.crate.hidden = true; },
    /** The platform cannot show ads here: take every ad button away for the rest of the session. */
    hideAds() { adsShown = false; el.ad.hidden = true; api.hideGoldenOffer(); api.hideCrate(); },
    adsShown: () => adsShown,
  };
  return api;
}
export type AdUi = ReturnType<typeof createAdUi>;
