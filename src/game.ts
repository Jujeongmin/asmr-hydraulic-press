// Game loop: lever -> the press comes down -> the item crushes the way the real thing would -> gold -> next item.
// Soft things squash continuously from the moment of contact; brittle piles crunch down into crumbs; things that
// resist hold for their natural time (with a recorded tension loop) and then break all at once.
// Around that sits the show: a camera that pushes in and drifts round the item, googly eyes that panic, coins
// that fly to the counter, juice on the lens. None of it changes how an item crushes.
// Renderer sync happens here in requestAnimationFrame; the HUD is touched only when values change.
import * as THREE from "three";
import { sound } from "./audio";
import { createPressCam } from "./camera";
import { AD, canFreeUpgrade, canInterstitial, clearBonus, goldMul, newAdState, noteAd, noteFreeUpgrade, speedMul, startGolden, tickGolden } from "./adrules";
import { createAdUi } from "./adui";
import { createBackdrop } from "./backdrop";
import { colourOf, createEffects, crumple, surfaceShares } from "./effects";
import {
  CHEST, DAILY, zoneCleared, FEVER_DRAIN_EVERY, FEVER_IDLE, tickFever, ITEMS, ZONES, buy, crushTime, endsWorld, roundScale, startsWorld, worldOf, drainFever, feverLevel, feverMachine, inFever, cost, dailyFor, dateKey, deserialize, grantLevel, isFound, itemStars, maxLevel, pressParts, starProgress, nextPrice, nextSpawn, openNext, recordBreak,
  clearSeconds, pace, resists, reward, serialize, speed, swapSeconds, zoneItems, type ItemDef, type Progress, type Spawn, type UpgradeKey,
  progressRank, pokeClip,
} from "./economy";
import { createEyes, type Eyes, type Mood } from "./eyes";
import { createHud, type Badge } from "./hud";
import { getLang, short, t, worldLabel, worldName, zoneName, type TextKey } from "./i18n";
import { createIconBaker } from "./icons";
import { BUILDERS } from "./items";
import { installDebugKeys } from "./debugkeys";
import { createJuice } from "./juice";
import { ads, cloud, onVisibilityChange, storage, vibrate } from "./platform";
import { M, REST, SHARED, buildForPlay, buildWorld, cacheSizes, claimTextures, createRenderer, trimTextures } from "./scene";

export const SAVE_KEY = "hydraulic-press-v1";
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// How flat each kind ends up, and how far it spreads sideways while being squashed.
const FLAT = { soft: 0.14, liquid: 0.08, metal: 0.22, crumb: 0.1 };
/** A hinged item spends this share of its press closing before it crumples. */
const HINGE_SHARE = 0.35;
const SPREAD = { soft: 0.75, liquid: 1.0, metal: 0.35, crumb: 0.45 };
// How an item settles after hopping onto the plate: [squash on landing, wobble speed, how fast it dies away].
const WOBBLE = { soft: [0.16, 20, 5], liquid: [0.2, 17, 3.6], hard: [0.05, 44, 15], metal: [0.03, 50, 18] };
// How a poked item rocks away from the finger: [lean in radians, rock speed, how fast it dies away].
const ROCK = { soft: [0.14, 16, 4.5], liquid: [0.16, 13, 3.6], hard: [0.05, 30, 9], metal: [0.035, 36, 11] };

// The comic word and its colour when something gives way.
const wordOf = (d: ItemDef): TextKey =>
  d.powder || d.air ? "boom" : d.burst || d.mat === "liquid" ? "splat" : d.mat === "soft" ? "squish" : d.mat === "metal" ? "clang"
    : d.crumble ? "crunch" : d.strain === "glass" ? "crash" : d.strain === "plastic" ? "crack" : "crunch";
const WORD_COLOR: Partial<Record<TextKey, number>> = {
  boom: 0xe5372b, splat: 0x2f9bff, squish: 0xff4fa3, clang: 0x5b7aa8, crunch: 0xff8a1f, crash: 0x20b8d8, crack: 0x8a52e8,
};

/** An item pressed flat from the top: every vertex is kept in the item's own space, and whatever is above the head is
 *  pushed down to it and out to the sides; whatever is lower stays as it is until the head gets there. Before this the
 *  whole item was squashed as one (scale y), so a low piece in front (the hotteok halves) flattened without being
 *  touched (owner, 2026-11-30). */
type PressFlat = { parts: { geo: THREE.BufferGeometry; orig: Float32Array; m: THREE.Matrix4; inv: THREE.Matrix4 }[]; cx: number; cz: number; spread: number; lastH: number };
type Live = {
  s: Spawn; slot: THREE.Group; g: THREE.Group; h: number; w: number;
  t: number;        // 0..1: progress of the squash, or of the hold before it breaks
  hit: number;      // full presses survived so far (only the toughest items need more than one)
  sy: number; xz: number;
  dents: number;    // metal and crumbly things: buckling steps applied so far
  oozed: number;    // juice: progress at the last spurt
  squirted: number; // pump bottle: progress at the last squirt from the spout
  puddle: THREE.Mesh | null; puddleR: number;
  eyes: Eyes[];     // one pair per copy on the plate (empty once they have popped off)
  row: { c: THREE.Object3D; base: THREE.Vector3 }[] | null; // a row of copies: each one squashes in place (null: one item)
  flat: PressFlat | null;   // soft and juicy single items: pressed flat from the top instead of squashed as a whole
  outer: number; cw: number; // centre of the outermost copy (0 for one item) and the width of one copy
  smug: number;     // seconds left of looking pleased with itself (after surviving a press)
  wob: number;      // seconds since it landed on the plate (-1: settled)
  poke: number;     // seconds since a finger poked it (-1: not poked); it rocks away from the finger
  pokeX: number; pokeZ: number; // which way it rocks (unit, in the plate's frame)
  pokes: number; pokeIdle: number; // pokes in a row, and seconds since the last one (it gets cross, then sulks)
  sulk: boolean; turn: number;     // sulking: turned its back on the player (turn = how far round, radians)
  hopY: number; hopV: number;      // a poked ball or toy hops: height and speed
  shiver: number; shiverAmp: number; shiverF: number; // glass and tin buzz for a moment when tapped
  dent: Dent | null;               // a fingertip dent in something soft, filling back in
};
/** A finger dent in an item that is pressed flat from the top (it has its vertices kept, see PressFlat). */
type Dent = { kind: "squish" | "jelly" | "powder"; t: number; depth: number; n: number;
  parts: { geo: THREE.BufferGeometry; orig: Float32Array; idx: Uint32Array; w: Float32Array; dl: THREE.Vector3 }[] };

/** Resolves once the shaders are compiled and the first frame is drawn (main.ts keeps the loading screen up until then). */
export let gameReady: Promise<void> = Promise.resolve();
let warmZoneShaders: (zone: number) => void = () => {};
export function startGame(stage: HTMLElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = createRenderer(stage);
  } catch (e) {
    stage.innerHTML = `<p class="err">${t("noGL")}</p>`;
    throw e;
  }
  const { scene, press, setTier, setGolden, follow, shine, tickShine, setParts, tickParts, setSpeedLook } = buildWorld(renderer);
  const fx = createEffects(scene);
  const icons = createIconBaker(renderer, scene.environment);
  const backdrop = createBackdrop(scene); // the zone's wall behind the press, its items on two shelves
  // near 0.3 (was 0.1): three times the depth precision; far 100 (was 200): the sky dome is 70 across the studio
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 100);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cam = createPressCam(camera, reduceMotion);
  const juice = createJuice(reduceMotion);

  // ?preview=<itemId> shows one item over and over; ?sheet shows every item as an icon grid. Neither saves.
  const params = new URLSearchParams(location.search);
  const previewDef = [...ITEMS, ...DAILY, CHEST].find((o) => o.id === params.get("preview"));
  // ?preview=<id>&surprise=coins|jump|chest: the item glows and gives that surprise (art and effect review)
  const previewSurprise = (["coins", "jump", "chest"] as const).find((k) => k === params.get("surprise"));
  const reviewMode = !!previewDef || params.has("sheet");

  const P: Progress = deserialize(storage.get(SAVE_KEY));
  // the device copy at once, the account copy at most every 15 s (at once when the page is hidden)
  const save = (now = false) => {
    if (reviewMode) return;
    P.lastSeen = Date.now();
    const s = serialize(P);
    storage.set(SAVE_KEY, s); cloud.save(s, progressRank(P), now);
  };
  const next = (prevId?: string): Spawn =>
    previewDef ? { def: previewDef, cycle: Math.max(0, Number(params.get("round") ?? 1) - 1), value: 1, kind: previewDef === CHEST ? "chest" : previewDef.zone >= 0 ? "world" : "daily", count: params.has("x3") ? 3 : 1,
      ...(previewSurprise ? { surprise: previewSurprise } : {}) } : nextSpawn(P, prevId, undefined, undefined, pinned);
  // an item of an earlier zone picked in the book keeps coming until "this zone" is tapped (not saved: a session thing)
  let pinned: ItemDef | null = null;
  /** Bring the next item in now, if the press is idle (otherwise the pick simply applies to the next item). */
  const swapNowIfIdle = () => { if (phase === "ready" && !holding && !paused && !adui.resultOpen()) { startSwap(); } };
  const look = () => {
    setTier(P.zone + P.cycle * ZONES);
    if (!params.has("sheet")) backdrop.show(P.zone, zoneItems(P.zone), (d) => isFound(P, d), (d) => icons.bakeLater(d));
    prepareNext();
  };
  /** Once the next zone can be opened, its place is built ahead, spread over frames (backdrop.ts), so opening it is smooth. */
  const prepareNext = () => {
    if (params.has("sheet") || previewDef || !zoneCleared(P)) return;
    const z = (P.zone + 1) % ZONES;
    backdrop.prepare(z, zoneItems(z), async (d) => { await pressIdle(); return icons.bakeLater(d); });
  };
  /** Resolves when the press stands waiting for a tap: work that may cost a frame (an icon of the next zone) is done
   *  then, never in the middle of a crush. */
  const pressIdle = async () => { while (phase !== "ready" || holding || paused || document.hidden) await new Promise((r) => setTimeout(r, 120)); };
  const warmZone = () => sound.prefetch([...zoneItems(P.zone).map((o) => o.sfx), dailyFor(dateKey()).sfx, CHEST.sfx]);

  // ---- state ----
  let phase: "ready" | "broken" | "swap" = "ready";
  let phaseT = 0, contact = false, holding = false, slamMul = 1;
  let hitstop = 0, slowmo = 0, stampSide = 1;
  let sweatT = 0; // seconds to the next drop of sweat while the press comes down
  let idle = 0, drainT = 0, rainT = 0; // fever: seconds since the lever was last used, drain and coin-rain clocks
  let rev = 0; // 1..0: the press revs (a quick pump of the head) after a Speed upgrade
  /** An upgrade was bought: the press flashes, sparks or coins pop out of the button, a comic word. Speed also revs the press. */
  function celebrate(key: UpgradeKey) {
    const spd = key === "spd";
    shine(spd ? 0x7fe8ff : 0xffc928);
    setParts(pressParts(P.spd, P.inc), true); // a new level may bolt a new part onto the press (it pops in)
    setSpeedLook(P.spd);
    if (spd && !holding && phase === "ready") rev = 1;
    const b = document.getElementById(spd ? "upSpd" : "upInc")!.getBoundingClientRect();
    juice.burst(b.left + b.width / 2, b.top + b.height / 2, !spd, spd ? 16 : 12);
    const at = screenOf(0, REST + 0.3);
    juice.rays(at.x, at.y);
    stampSide = -stampSide;
    juice.stamp(t(spd ? "speedUp" : "goldUp"), at.x + stampSide * innerWidth * 0.12, at.y + innerHeight * 0.08, spd ? 0x2f9bff : 0xffb300);
    if (!spd) fx.coinFountain(14, 0.1, 0.7);
    vibrate(25);
  }
  /** Gold was spent: a red "-N" by the counter and a few coins flying from the counter into the button that took them. */
  function spent(amount: number, buttonId: string) {
    const m = hud.moneyTarget().getBoundingClientRect(), btn = document.getElementById(buttonId)!;
    hud.popup("-" + short(amount), m.left + m.width / 2, m.bottom + 18, false, "spend");
    juice.coins(m.left + 16, m.top + m.height / 2, btn, 6, () => {});
  }
  let headY = REST;
  let cur: Live, old: Live | null = null;

  const hud = createHud({
    onFirstGesture: () => sound.init(),
    onBuy(key: UpgradeKey) {
      const price = cost[key](P);
      if (paused || !buy(P, key)) return false;
      // holding the button buys again and again (hud.ts): the show plays at most every 0.3 s, the parts still pop in
      const quick = nowS() - lastBuyAt < 0.3;
      if (!quick) spent(price, key === "spd" ? "upSpd" : "upInc");
      lastBuyAt = nowS();
      save(); hud.refresh(P);
      if (quick) setParts(pressParts(P.spd, P.inc), true);
      else { sound.upgrade(); celebrate(key); }
      return true;
    },
    onNext() {
      if (paused) return false;                               // an ad is playing
      if (P.bonus > 0) { openClearCard(); return false; }     // the bonus of this zone is still waiting
      const price = nextPrice(P);
      const r = openNext(P);
      if (!r) return false;
      spent(price, "nextBtn");
      save(); warmZone(); hud.refresh(P);
      const arrive = () => {
        look(); sound.upgrade(); warmZoneShaders(r.zone);
        if (startsWorld(r.zone)) { // a new world: a new studio mood, and a big title
          const title = (r.newCycle ? worldName(P.cycle) + " " : "") + worldLabel(worldOf(r.zone));
          juice.rays(innerWidth / 2, innerHeight * 0.34);
          juice.stamp(title + "!", innerWidth / 2, innerHeight * 0.3, 0xffb300);
          juice.confetti(innerWidth / 2, innerHeight * 0.34, 110);
          sound.fx("fever-start", 0.8);
          setTimeout(() => hud.toast(zoneName(r.zone) + " " + t("zoneOpen"), true), 900);
        } else {
          hud.toast((r.newCycle ? worldName(P.cycle) + " " : "") + zoneName(r.zone) + " " + t("zoneOpen"), true);
          juice.confetti(innerWidth / 2, innerHeight * 0.34, 50);
        }
        if (!reviewMode) adui.offerGolden();
      };
      // the one place an interstitial may show: between two zones, with the press idle, and only if no ad ran recently
      if (!reviewMode && !holding && phase === "ready" && ads.usable() && canInterstitial(adState, nowS())) {
        noteAd(adState, nowS(), "interstitial");
        paused = true; adui.busy(true); sound.suspend();
        ads.interstitial("zone-open").then(() => {
          noteAd(adState, nowS(), "interstitial"); // the gap counts from the end of the ad
          paused = false; adui.busy(false); last = performance.now();
          if (running) sound.resume();
          adsGone(); arrive();
        });
      } else arrive();
      return true;
    },
    // not right after a purchase: the button must never turn into an ad button under the finger
    // and only on one button at a time (the cheaper upgrade), so the row never turns into a wall of ads
    freeOk: (key) => !reviewMode && ads.usable() && P[key] < maxLevel[key] && canFreeUpgrade(adState, nowS(), P.cycle * ZONES + P.zone) && nowS() - lastBuyAt > 2
      && key === (P.spd < maxLevel.spd && cost.spd(P) <= cost.inc(P) ? "spd" : "inc"),
    async onFree(key) {
      if (!(await watch("free-upgrade"))) return;
      if (grantLevel(P, key)) { noteFreeUpgrade(adState, P.cycle * ZONES + P.zone); save(); hud.refresh(P); sound.upgrade(); celebrate(key); }
    },
    canPull: () => !holding && phase === "ready" && !paused && !adui.resultOpen(),
    quick: () => inFever(P) && !reviewMode,
    canQueue: () => phase !== "ready" && !paused, // after a crush, a tap is kept for the item that is coming in
    onPull(mul) { holding = true; slamMul = mul; sound.lever(true); if (!inFever(P)) cam.toItem(cur.w, cur.h); }, // fever: the wide shot stays, no swinging in and out every half second
    onLangChange() { hud.applyLang(P); adui.applyLang(); },
    icon: (def, cycle) => icons.bake(def, cycle),
    iconLater: (def) => icons.bakeLater(def),
    onPick(def) { pinned = def; hud.showPin(true); swapNowIfIdle(); },
    onUnpin() { pinned = null; hud.showPin(false); swapNowIfIdle(); },
  });
  // ---- ads: always the player's choice, never in the way (rules in adrules.ts, SDK in platform.ts) ----
  const nowS = () => performance.now() / 1000;
  const adState = newAdState(nowS());
  let paused = false;       // an ad is on screen: the game and its sound wait
  let lastBuyAt = -Infinity;
  /** Zone clear: the bonus (kept in the save until it is claimed), plain or tripled by an ad. */
  const openClearCard = () => {
    if (P.bonus > 0 && !adui.resultOpen()) adui.openResult((endsWorld(P.zone) ? worldLabel(worldOf(P.zone)) : zoneName(P.zone)) + " " + t("cleared"), P.bonus);
  };
  /** Gold arrives as coins flying from (x, y) to the counter; the number rises as they land. */
  function payGold(gain: number, x: number, y: number, n: number) {
    if (gain <= 0) return;
    if (reviewMode) { juice.coins(x, y, hud.moneyTarget(), n, () => {}); return; }
    P.money += gain;
    hud.holdGold(gain);
    let left = gain;
    juice.coins(x, y, hud.moneyTarget(), n, (i) => {
      const part = i === n - 1 ? left : Math.min(left, Math.floor(gain / n));
      left -= part;
      hud.landGold(part);
    });
    save(); hud.refresh(P);
  }
  const adsGone = () => { if (!ads.usable()) { adui.hideAds(); hud.refresh(P); } };
  /** Play a rewarded ad. Call it straight from a tap. True only if it was watched to the end. */
  async function watch(placement: string): Promise<boolean> {
    if (paused || ads.busy()) return false;
    paused = true; adui.busy(true); sound.suspend();
    const out = await ads.rewarded(placement);
    paused = false; adui.busy(false); last = performance.now();
    if (running) sound.resume();
    if (out !== "unavailable") noteAd(adState, nowS(), "rewarded");
    if (out === "rewarded") return true;
    hud.toast(t(out === "dismissed" ? "adFull" : "adNone"));
    adsGone();
    return false;
  }
  const adui = createAdUi({
    onClaim() {
      const b = P.bonus; P.bonus = 0;
      adui.closeResult();
      payGold(b, innerWidth / 2, innerHeight / 2, 10);
    },
    async onTriple() {
      if (!(await watch("zone-clear-x3"))) return; // the plain Claim button is still there
      const b = P.bonus * AD.clearAdMul; P.bonus = 0;
      adui.closeResult();
      payGold(b, innerWidth / 2, innerHeight / 2, 16);
      juice.confetti(innerWidth / 2, innerHeight / 2, 40);
    },
    async onGolden() {
      adui.hideGoldenOffer();
      if (!(await watch("golden-press"))) return;
      startGolden(adState);
      sound.upgrade();
      juice.confetti(innerWidth / 2, innerHeight * 0.4, 30);
    },
  });


  const big = (s: Spawn) => !!s.def.boss || s.kind === "daily";
  // mostly the colour of the item itself, with a lighter tint of it for highlights (no plain white balls)
  const juiceOf = (s: Spawn): number[] => {
    const j = s.def.juice ?? 0xffffff;
    const light = new THREE.Color(j).lerp(new THREE.Color(0xffffff), 0.45).getHex();
    return [j, j, j, light];
  };
  const titleOf = (s: Spawn) => () =>
    (s.kind === "world" && s.cycle > 0 ? worldName(s.cycle) + " " : "") + s.def.names[getLang()] + ((s.count ?? 1) > 1 ? " ×" + s.count : "");

  function spawn(s: Spawn, x = 0): Live {
    // The item is built, measured and given its eyes with its slot at the middle of the plate, and only then moved out
    // to where it hops in from. Some builders read world positions (localToWorld) and then bake world matrices into
    // their geometry (fruit.ts flatten): built at x = 3.4, those items kept the 3.4 and sat off the plate (owner, 2026-11-30).
    const slot = new THREE.Group();
    const g = new THREE.Group();
    slot.add(g); scene.add(slot); slot.updateMatrixWorld(true);
    const copies: THREE.Object3D[] = [];
    const n = s.count ?? 1;
    buildForPlay(() => { // the textures this item uses count as in use from here (scene.ts)
      if (n > 1) for (let i = 0; i < n; i++) { const c = new THREE.Group(); BUILDERS[s.def.id](c); g.add(c); copies.push(c); }
      else { BUILDERS[s.def.id](g); copies.push(g); }
      claimTextures(g);
    });
    // replay rounds (★2 ...): the item comes bigger, as far as the plate and the head allow
    const grow = s.kind === "world" ? roundScale(s.cycle) : 1;
    if (n === 1 && grow > 1) {
      g.updateMatrixWorld(true);
      const b0 = new THREE.Box3().setFromObject(g), sz = b0.getSize(new THREE.Vector3());
      const fit = Math.min(grow, (REST - 0.35) / Math.max(0.01, b0.max.y), 2.7 / Math.max(0.01, sz.x), 1.8 / Math.max(0.01, sz.z));
      if (fit > 1.001) { // the parts go into a scaled holder: the game owns the scale of g itself (it squashes it)
        const body = new THREE.Group();
        while (g.children.length) body.add(g.children[0]);
        if (g.userData.eyes) { body.userData.eyes = g.userData.eyes; delete g.userData.eyes; } // eye spots are in the parts' frame
        body.scale.setScalar(fit); g.add(body);
      }
    }
    if (n > 1) { // a row of copies side by side, shrunk so the row still fits the plate
      copies[0].updateMatrixWorld(true);
      const b1 = new THREE.Box3().setFromObject(copies[0]), w1 = b1.max.x - b1.min.x;
      const k = Math.min(0.8 * grow, 2.3 / (n * w1 + 0.2), (REST - 0.35) / Math.max(0.01, b1.max.y)), step = w1 * k + 0.06, mid = ((b1.min.x + b1.max.x) / 2) * k;
      copies.forEach((c, i) => {
        c.scale.multiplyScalar(k);
        c.position.set((i - (n - 1) / 2) * step - mid, 0, i % 2 ? -0.05 : 0.04); // a little out of line, like things set down by hand
      });
    }
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    // each copy squashes about its own spot, so its eyes ride about that spot too
    const eyes = copies.map((c) => createEyes(slot, g, c === g ? bb : new THREE.Box3().setFromObject(c), c, c === g ? undefined : c.position));
    for (const e of eyes) e.tick(0, "idle", 0, 1, 1);
    sound.prepare(s.def.sfx);
    const w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    let row: Live["row"] = null, outer = 0, cw = w;
    if (n > 1) {
      row = copies.map((c) => ({ c, base: c.scale.clone() }));
      const bs = copies.map((c) => new THREE.Box3().setFromObject(c));
      cw = Math.max(...bs.map((b) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z)));
      outer = Math.max(...bs.map((b) => Math.abs((b.min.x + b.max.x) / 2 - (bb.min.x + bb.max.x) / 2)));
    }
    const d = s.def;
    // everything that gives way under the head (not the tough ones that hold out and break) is pressed from the top,
    // so a straw or a bow gives way before the cup or the box under it (owner, 2026-11-30)
    const flat = n === 1 && !resists(d) && !g.userData.hinge ? makeFlat(g, bb, SPREAD[d.crumble ? "crumb" : (d.mat as "soft" | "liquid" | "metal")]) : null;
    slot.position.x = x; // now out to where it hops in from
    return {
      s, slot, g, h: bb.max.y, w, t: 0, hit: 0, sy: 1, xz: 1, dents: 0, oozed: 0, squirted: 0,
      puddle: null, puddleR: 0, eyes, smug: 0, wob: -1, poke: -1, pokeX: 0, pokeZ: 0, row, outer, cw, flat,
      pokes: 0, pokeIdle: 0, sulk: false, turn: 0, hopY: 0, hopV: 0, shiver: 0, shiverAmp: 0, shiverF: 0, dent: null,
    };
  }
  /** Keep every vertex of the item (in the item's own space) so it can be pressed flat from the top (PressFlat). A
   *  geometry used twice, or a shared one, gets its own copy first: its vertices are about to be moved. */
  function makeFlat(g: THREE.Object3D, bb: THREE.Box3, spread: number): PressFlat {
    g.updateMatrixWorld(true);
    const toItem = g.matrixWorld.clone().invert(), used = new Set<THREE.BufferGeometry>();
    const parts: PressFlat["parts"] = [];
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry.userData.shared || used.has(mesh.geometry)) { mesh.geometry = mesh.geometry.clone(); mesh.geometry.userData = {}; }
      const geo = mesh.geometry;
      used.add(geo);
      const m = toItem.clone().multiply(mesh.matrixWorld);
      parts.push({ geo, orig: Float32Array.from(geo.attributes.position.array as ArrayLike<number>), m, inv: m.clone().invert() });
    });
    return { parts, cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2, spread, lastH: Infinity };
  }
  /** Where a point of the item (its own space) is with the head at height H. Below the knee (half of H) nothing moves;
   *  from the knee up to the top of the item everything is packed evenly into knee..H and pushed out to the sides by
   *  how far it came down. Packing evenly keeps every layer in its order with a gap: pushing everything above H to H
   *  laid lids, ribbons and bands on one plane, and they flickered (the giant gift, owner 2026-11-30). */
  function flatPoint(f: PressFlat, h: number, H: number, p: THREE.Vector3) {
    if (H >= h - 1e-6) return p;
    const knee = H * 0.5;
    if (p.y <= knee) return p;
    const y = knee + ((H - knee) * (p.y - knee)) / Math.max(1e-6, h - knee);
    const k = 1 + (f.spread * (p.y - y)) / Math.max(0.05, h);
    p.y = y;
    p.x = f.cx + (p.x - f.cx) * k; p.z = f.cz + (p.z - f.cz) * k;
    return p;
  }
  const flatV = new THREE.Vector3();
  /** Dents for metal and crumbly items. A pressed-flat item takes them in its kept shape, then is pressed again. */
  function crumpleItem(o: Live, amp: number, seed: number) {
    if (!o.flat) { crumple(o.g, amp, seed); return; }
    // dents only where the head has reached (around the press level and above); a part lower down (the green battery
    // under the others) stays smooth until the head gets to it (owner, 2026-11-30)
    const H = o.h * o.sy, from = H * 0.5 - o.h * 0.06, to = H * 0.5 + o.h * 0.06;
    const pre = o.flat.parts.map((q) => Float32Array.from(q.orig));
    for (const q of o.flat.parts) (q.geo.attributes.position.array as Float32Array).set(q.orig);
    crumple(o.g, amp, seed);
    o.flat.parts.forEach((q, k) => {
      const now = q.geo.attributes.position.array as Float32Array, was = pre[k];
      for (let i = 0; i < was.length; i += 3) {
        const y = flatV.set(was[i], was[i + 1], was[i + 2]).applyMatrix4(q.m).y;
        const w = y <= from ? 0 : y >= to ? 1 : (y - from) / (to - from);
        q.orig[i] = was[i] + (now[i] - was[i]) * w; q.orig[i + 1] = was[i + 1] + (now[i + 1] - was[i + 1]) * w; q.orig[i + 2] = was[i + 2] + (now[i + 2] - was[i + 2]) * w;
      }
    });
    o.flat.lastH = Infinity; pressFlat(o);
  }
  function pressFlat(o: Live) {
    const f = o.flat!, H = o.h * o.sy;
    if (Math.abs(H - f.lastH) < 1e-4) return;
    f.lastH = H;
    for (const q of f.parts) {
      const pos = q.geo.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, src = q.orig;
      for (let i = 0; i < src.length; i += 3) {
        flatV.set(src[i], src[i + 1], src[i + 2]).applyMatrix4(q.m);
        flatPoint(f, o.h, H, flatV).applyMatrix4(q.inv);
        a[i] = flatV.x; a[i + 1] = flatV.y; a[i + 2] = flatV.z;
      }
      pos.needsUpdate = true;
      q.geo.computeVertexNormals();
    }
  }
  function disposeSlot(o: Live) {
    scene.remove(o.slot);
    // per-item geometries are ours to free; materials/textures/shared geometries (eyes too) are caches: keep
    o.slot.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
    trimTextures(); // canvas textures no recent item used give their pixels back
  }
  /** An item with a surprise inside (or a treasure chest) glows from the moment it is on its way to the plate. */
  const glowing = (s: Spawn) => !!s.surprise || s.kind === "chest";
  function show(o: Live) {
    const s = o.s;
    fx.glow(glowing(s), o.w, o.h);
    const badge: Badge = s.kind === "daily" ? "today" : s.kind === "chest" ? null : !isFound(P, s.def) ? "new" : null;
    hud.showItem(titleOf(s), badge);
    hud.stars(s.kind === "world" ? { n: itemStars(P, s.def), next: starProgress(P, s.def) } : null);
    hud.meter(0);
  }
  function puddle(o: Live, radius: number) {
    if (!o.puddle) {
      const j = juiceOf(o.s)[0];
      o.puddle = new THREE.Mesh(SHARED.disc, M("@puddle" + j, { color: j, roughness: 0.1, transparent: true, opacity: 0.9 }));
      o.puddle.rotation.x = -Math.PI / 2; o.puddle.position.y = 0.006; o.puddle.scale.setScalar(0.01); o.puddle.receiveShadow = true;
      o.slot.add(o.puddle);
    }
    o.puddleR = Math.max(o.puddleR, radius);
  }
  const tmpS = new THREE.Vector3();
  /** Squash the item to o.xz / o.sy: one item about the plate centre, a row copy by copy in place (never out past the pillars). */
  function shape(o: Live) {
    if (o.flat) { pressFlat(o); return; } // pressed from the top: the item keeps its size, its vertices move
    if (!o.row) { o.g.scale.set(o.xz, o.sy, o.xz); return; }
    for (const q of o.row) q.c.scale.copy(q.base).multiply(tmpS.set(o.xz, o.sy, o.xz));
  }
  /** How far out from the plate centre the item reaches right now (spray, puddle, shock ring, camera). */
  const rimOf = (o: Live) => o.outer + o.cw * 0.5 * o.xz;
  const tmpV = new THREE.Vector3();
  /** Where a point on the press is on screen right now, kept away from the edges so labels stay readable. */
  function screenOf(x: number, y: number) {
    tmpV.set(x, y, 0).project(camera);
    return { x: clamp((tmpV.x + 1) / 2, 0.14, 0.86) * innerWidth, y: clamp((1 - tmpV.y) / 2, 0.22, 0.78) * innerHeight };
  }
  /** The eyes shoot off toward the camera, bounce and roll away. */
  function popEyes(o: Live) {
    if (!o.eyes.length) return;
    const toCam = tmpV.copy(camera.position).setY(0).normalize();
    for (const e of o.eyes.flatMap((pair) => pair.release(scene))) {
      fx.toss(e, new THREE.Vector3(toCam.x * rand(2.4, 4.2) + rand(-1.4, 1.4), rand(3.2, 5.4), toCam.z * rand(2.4, 4.2) + rand(-0.8, 0.8)), e.scale.x * 0.5);
    }
    o.eyes = [];
  }
  /** A few of the item's own colours (for the bits that fly at the screen). */
  /** The colours the bits flying at the lens are drawn in: the item's biggest parts first, repeated by size. */
  function tonesOf(o: Live): number[] {
    const parts = surfaceShares(o.g).map((q) => ({ c: colourOf(q.m as THREE.MeshStandardMaterial), w: q.w })).sort((a, b) => b.w - a.w);
    const total = parts.reduce((a, q) => a + q.w, 0), out: number[] = [];
    for (const q of parts.slice(0, 5)) for (let k = 0, n = Math.max(1, Math.round((8 * q.w) / total)); k < n; k++) out.push(q.c);
    return out.length ? out : [0xffffff];
  }
  /** The show at the moment something gives way: camera kick, shock ring, flash, juice on the lens, a comic word. */
  function impact(o: Live, strength: number, flashy: boolean) {
    const d = o.s.def, isBig = big(o.s), at = screenOf(0, Math.max(0.25, o.h * o.sy * 0.5));
    cam.kick(strength); cam.reveal(rimOf(o) * 2);
    fx.ring(Math.max(0.35, rimOf(o)));
    backdrop.startle(isBig ? 1.4 : 1); // the items on the shelves jump with fright
    if (flashy || isBig) juice.flash(at.x, at.y, isBig ? 0.75 : 0.4);
    if (isBig) { juice.rays(at.x, at.y); juice.confetti(at.x, at.y, 26); }
    else if (d.confetti) juice.confetti(at.x, at.y, 40);
    // everything that gives way reaches the screen: juice for the juicy, flying bits for the brittle
    // the lens gets properly dirty and stays so for ~10 s, so there is something to wipe (owner, 2026-12-07)
    const splat = d.burst ? juice.lens(d.juice ?? 0xffffff, isBig ? 14 : 10)
      : d.mat === "liquid" ? juice.lens(d.juice ?? 0xffffff, isBig ? 9 : 6)
      : d.juice !== undefined ? juice.lens(d.juice, (flashy ? 5 : 3) + (isBig ? 3 : 0)) : null;
    if (splat) hud.wipeHint(splat); // the first time: a hand shows how to wipe it
    // crumbs and powder stick too (never glass: bits of glass on the lens would read as the screen cracking)
    if (d.dust) juice.crumbs(tonesOf(o), isBig ? 8 : 5, true);
    else if (d.crumble) juice.crumbs(tonesOf(o), isBig ? 18 : 12);
    else if (flashy && d.strain === "crunch" && !d.juice) juice.crumbs(tonesOf(o), isBig ? 10 : 6);
    if ((flashy || d.crumble) && !d.dust) { // pressed powder slumps: no hard bits at the screen
      // glass and candy throw more of their own bits at the screen; the lens itself never cracks (owner: it reads as the screen breaking)
      juice.debris(at.x, at.y, tonesOf(o), d.crumble ? 10 : (isBig ? 24 : 15) + (d.strain === "glass" ? 10 : 0));
    }
    stampSide = -stampSide;
    const word = wordOf(d);
    juice.stamp(t(word), at.x + stampSide * innerWidth * 0.2, at.y - innerHeight * 0.1, WORD_COLOR[word] ?? 0xff8a1f);
  }

  // ---- the press touches the item ----
  function onContact(o: Live) {
    contact = true;
    o.wob = -1; o.slot.scale.set(1, 1, 1); o.slot.position.set(0, 0, 0); o.slot.rotation.set(0, 0, 0);
    endDent(o); o.turn = 0; o.sulk = false; o.pokes = 0; o.hopY = o.hopV = o.shiver = 0;
    const d = o.s.def;
    if (resists(d) || d.mat === "metal") { sound.contact(); cam.shake(0.03); }
    // soft things start giving way (and sounding) the moment they are touched
    if (!resists(d)) sound.crush(d.sfx, false, crushTime(P, d.time));
  }

  // ---- soft / liquid / metal / crumbly: squash continuously, like the real thing ----
  function squash(o: Live, r: number) {
    const d = o.s.def, m = d.crumble ? "crumb" : (d.mat as "soft" | "liquid" | "metal");
    // a hinged item (the stapler, items/desk.ts) first closes under the head, then crumples
    const hinge = !o.row ? (o.g.userData.hinge as { obj: THREE.Object3D; open: number; closed: number; drop: number } | undefined) : undefined;
    if (hinge) {
      const close = Math.min(1, r / HINGE_SHARE), rest = Math.max(0, (r - HINGE_SHARE) / (1 - HINGE_SHARE));
      hinge.obj.rotation.z = hinge.open + (hinge.closed - hinge.open) * close;
      o.sy = (1 - hinge.drop * close) * (1 - (1 - FLAT[m]) * rest);
      r = rest; // the crumpling below runs over what is left of the press
    } else o.sy = 1 - (1 - FLAT[m]) * r;
    o.xz = 1 + SPREAD[m] * Math.pow(1 - o.sy, 0.8);
    shape(o);
    // a pump bottle (shampoo, items/bath.ts) squirts out of its spout as it is squeezed
    const nozzle = !o.row ? (o.g.userData.nozzle as { at: number[]; dir: number[] } | undefined) : undefined;
    if (nozzle && r > 0.08 && r - o.squirted > 0.05) {
      o.squirted = r;
      const at = (o.flat ? flatPoint(o.flat, o.h, o.h * o.sy, tmpV.set(nozzle.at[0], nozzle.at[1], nozzle.at[2])) : tmpV.set(nozzle.at[0] * o.xz, nozzle.at[1] * o.sy, nozzle.at[2] * o.xz))
        .applyQuaternion(o.g.quaternion).add(o.slot.position);
      const dir = new THREE.Vector3(nozzle.dir[0], nozzle.dir[1], nozzle.dir[2]).applyQuaternion(o.g.quaternion).normalize();
      fx.jet(juiceOf(o.s), 7, at, dir, 1.6 + r * 1.6);
    }
    const rim = rimOf(o);
    if (m === "metal" || m === "crumb") {
      const want = Math.floor(r * (m === "metal" ? 4 : 6));
      while (o.dents < want) {
        crumpleItem(o, m === "metal" ? 0.035 : 0.03, o.dents); o.dents++;
        if (m === "crumb") fx.shatter(o.g, o.w * o.xz, o.h * o.sy, { crumbs: true, count: 7 }); // bits break off as it crunches down
      }
      o.g.position.x = rand(-0.005, 0.005);
    }
    if ((m === "liquid" || d.juice) && r > 0.15 && r - o.oozed > 0.06) { // juice squirts out sideways as it is squeezed
      o.oozed = r;
      fx.spray(juiceOf(o.s), m === "liquid" ? 12 : 4, 0.4 + r * 0.6, o.h * o.sy * 0.4, { radius: rim, up: 0.6 });
    }
    if (m === "liquid") puddle(o, rim * (0.5 + 0.7 * r));
    if (r > 0.72) popEyes(o);
  }
  function finishSquash(o: Live) {
    const d = o.s.def, rim = rimOf(o), isBig = big(o.s);
    if (d.mat === "liquid") { fx.spray(juiceOf(o.s), isBig ? 120 : 70, isBig ? 1.3 : 1.0, 0.08, { radius: rim, up: 0.9 }); puddle(o, rim * 1.25); }
    else if (d.juice) fx.spray(juiceOf(o.s), 26, 0.7, 0.08, { radius: rim, up: 0.8 });
    if (d.crumble) { // what is left of the pile falls apart into crumbs
      fx.shatter(o.g, o.w * o.xz, 0.12, { crumbs: true, count: d.dust ? 70 : 46 });
      if (d.dust) fx.spray(tonesOf(o), 90, 0.55, 0.1, { radius: rim, up: 0.6, size: 0.35 }); // a soft puff of powder, low and slow
      o.g.visible = false;
    }
    popEyes(o);
    if (isBig) slowmo = 0.3;
    impact(o, isBig ? 0.8 : 0.35, false);
    done(o);
  }

  // ---- hard things and juicy shells: hold, strain, then break all at once ----
  function tension(o: Live, r: number) {
    const d = o.s.def;
    if (d.air) { o.sy = 1 - 0.45 * r; o.xz = 1 + 0.3 * r; }              // a ball gives way at once and flattens till it pops
    else if (d.burst) { o.sy = 1 - 0.22 * r; o.xz = 1 + 0.16 * r; }
    // tough things give a little under the head so the press is seen pressing: at 2% a round one (jawbreaker, giant
    // cabbage) looked untouched from the low close-up camera, as if it broke by itself (owner, 2026-11-30)
    else { o.sy = 1 - 0.08 * r; o.xz = 1 + 0.035 * r; }
    shape(o);
    const jit = (d.burst || d.air ? 0.006 : 0.02) * r * r * (1 + o.hit * 0.6);
    o.g.position.x = rand(-jit, jit); o.g.position.z = rand(-jit, jit);
    if (d.time > 1.5) cam.shake(0.02 * r * (1 + o.hit * 0.5)); // the whole press shudders against the tough ones
    sound.strain(d.strain ?? null, Math.min(1, r * (0.7 + o.hit * 0.3)));
  }
  /** The item survives a full press: the press gives up and lifts, and the lever is ready for another go. */
  function bounce(o: Live) {
    o.hit++; o.t = 0;
    sound.strain(null); sound.contact(); sound.lever(false);
    o.g.position.set(0, 0, 0); o.sy = 1; o.xz = 1; shape(o);
    o.smug = 1.6;
    vibrate(60);
    holding = false; contact = false;
    hud.resetLever();
    const sp = screenOf(0, o.h + 0.3);
    hud.popup("!?", sp.x, sp.y, true);
    cam.kick(0.6); cam.home(2.4);
  }
  function doBreak(o: Live) {
    const d = o.s.def, isBig = big(o.s), jc = juiceOf(o.s);
    sound.strain(null);
    o.g.position.set(0, 0, 0);
    popEyes(o);
    fx.shatter(o.g, o.w, o.h * o.sy, { big: isBig, powder: d.powder, count: d.air ? 16 : undefined }); // a popped ball: a few torn pieces of skin
    o.g.visible = false;
    if (d.air) fx.ring(o.row ? rimOf(o) * 1.2 : o.w * 0.9);
    if (d.confetti) fx.spray([0xff3d7f, 0xffd23f, 0x2fd17a, 0x2f9bff, 0xb06bff], 150, 1.6, o.h * 0.5, { up: 1.8, size: 0.55 });
    if (d.burst) { // like a watermelon in a press: a fountain of juice, mist, and a wide splat
      fx.spray(jc, Math.round(clamp(60 + 160 * o.w, 80, 250)), 1.5, o.h * 0.4, { up: 1.7, radius: o.w * 0.4 });
      fx.spray(jc, 80, 2.2, o.h * 0.5, { up: 1.2, size: 0.45 });
      puddle(o, o.w * 1.05);
    } else if (d.juice) fx.spray(jc, isBig ? 130 : 85, 1.25, o.h * 0.3, { up: 1.4, radius: o.w * 0.35 });
    if (d.powder) fx.spray([0xffffff, 0xdff4ff], 160, 1.9, o.h * 0.4, { up: 1.3, size: 0.4 }); // glass dust
    sound.crush(d.sfx, isBig);
    vibrate(isBig ? [60, 40, 120] : 35);
    hitstop = isBig ? 0.16 : 0.06; slowmo = isBig ? 0.55 : d.burst ? 0.22 : 0.12;
    impact(o, isBig ? 1 : 0.6, true);
    done(o);
  }

  // ---- payout, collection, zone progress ----
  function done(o: Live) {
    const s = o.s;
    phase = "broken"; phaseT = 0;
    let gain = 0;
    gain = reward(P, s);
    gain *= goldMul(adState); // golden press
    fx.glow(false);
    const sur = s.surprise, rich = sur === "coins" || s.kind === "chest";
    const showy = big(s) || rich;
    sound.coins(showy);
    if (!resists(s.def)) vibrate(20);
    const at = screenOf(0, 0.35);
    if (sur || s.kind === "chest") { // the surprise comes out: light, a chime, and what was inside
      sound.fx("surprise-reveal");
      juice.flash(at.x, at.y, 0.7); juice.rays(at.x, at.y);
      vibrate([30, 30, 60]);
    }
    if (rich) { // a fountain of real coins out of the item, then they fly to the counter
      fx.coinFountain(s.kind === "chest" ? 85 : 45, 0.3, s.kind === "chest" ? 1.35 : 1.05);
      sound.fountain();
      if (s.kind === "chest") juice.confetti(at.x, at.y, 40);
    }
    payGold(gain, at.x, at.y, rich ? 22 : showy ? 14 : 6);
    setTimeout(() => hud.popup("+" + short(gain), at.x, at.y - 46, showy), 60);
    if (sur === "chest") { // a chest drops onto the plate next
      stampSide = -stampSide;
      setTimeout(() => juice.stamp(t("treasure"), at.x + stampSide * innerWidth * 0.2, at.y - innerHeight * 0.16, 0xffb300), 250);
    }
    if (!reviewMode) {
      const res = recordBreak(P, s);
      // every crush of an item fills its next star
      if (s.kind === "world") {
        hud.stars({ n: itemStars(P, s.def), next: starProgress(P, s.def) }, res.star);
        if (res.star > 1) setTimeout(() => hud.popup("★", at.x, at.y - 96, true), 200);
      }
      if (res.arrived) hud.bumpNext(); // a new item has just arrived: it is next on the plate
      if (res.jumped) setTimeout(() => juice.star(at.x, at.y, hud.nextTarget(), () => hud.bumpNext()), 150); // the Next bar jumps
      // every crush goes into the lever; a full lever starts a fever
      idle = 0; drainT = 0;
      hud.fever(feverLevel(P), inFever(P)); hud.bumpLever();
      if (res.feverStart) {
        sound.fx("fever-start", 0.8);
        stampSide = -stampSide;
        setTimeout(() => juice.stamp(t("fever"), innerWidth / 2, innerHeight * 0.3, 0xff3d7f), 350);
        juice.confetti(innerWidth / 2, innerHeight * 0.34, 50);
      }
      // zone finished: a bonus waits in the result card (it opens once the mess is cleared away)
      if (res.cleared) {
        P.bonus = clearBonus(nextPrice(P)); juice.confetti(innerWidth / 2, innerHeight * 0.34, 60);
        if (endsWorld(P.zone)) { // the last finale of a world: the biggest moment of the run so far
          setTimeout(() => juice.stamp(t("worldClear"), innerWidth / 2, innerHeight * 0.28, 0xffb300), 300);
          juice.rays(innerWidth / 2, innerHeight * 0.34); juice.confetti(innerWidth / 2, innerHeight * 0.3, 120);
          vibrate([60, 40, 60, 40, 160]);
        }
      }
      // a newly found item: its picture flies into the collection book
      if (res.firstTime) backdrop.found(P.zone, zoneItems(P.zone), s.def, (d) => icons.bakeLater(d)); // its shelf slot lights up
      prepareNext();
      if (res.firstTime) { const ready = icons.bakeLater(s.def); setTimeout(() => void ready.then((url) => juice.flyIcon(url, at.x, at.y, hud.dexTarget(), () => hud.bumpDex())), 380); }
    }
    save(); hud.refresh(P);
  }
  function startSwap() {
    phase = "swap"; phaseT = 0;
    holding = false; // the next item needs a new lever pull
    old = cur;
    cur = spawn(next(old.s.def.id), 3.4);
    if (cur.s.kind === "chest") cur.slot.position.set(0, 5.5, 0); // it will fall from above (see the swap)
    show(cur);
    cam.home();
    openClearCard();
    save();
  }

  // ---- boot ----
  look();
  cur = spawn(next());
  show(cur);
  hud.applyLang(P);
  adui.applyLang();
  hud.fever(reviewMode ? 0 : feverLevel(P), !reviewMode && inFever(P));
  setParts(pressParts(P.spd, P.inc), false); // the press shows every part its levels have earned
  setSpeedLook(P.spd);
  sound.preload();
  warmZone();
  if (reviewMode) adui.hideAds(); // art review pages never offer ads
  if (P.bonus > 0) setTimeout(openClearCard, 900); // a bonus left unclaimed last time
  save();

  let running = true, rafId = 0;
  let last = performance.now();
  onVisibilityChange((visible) => {
    running = visible;
    if (visible) {
      last = performance.now();
      if (!paused) sound.resume(); // an ad may still be playing
      cancelAnimationFrame(rafId); rafId = requestAnimationFrame(frame); // never two loops
    } else { save(true); sound.suspend(); }
  });
  setInterval(() => { if (running) save(); }, 20000);

  function frame(now: number) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (paused) { last = now; return; } // an ad is on screen
    const rdt = Math.min(0.05, (now - last) / 1000); last = now;
    // pc: how fast the machine works around the crush (Speed upgrade, golden press). The crush itself is never rushed.
    if (!adui.resultOpen()) tickGolden(adState, rdt); // the golden minute only runs while the player can play
    const boost = speedMul(adState) * feverMachine(P), pressSpeed = speed(P) * boost, pc = pace(P) * boost;
    sound.pace(Math.min(pc, pace(P) * speedMul(adState))); // the motor follows the machine (not the fever rush, which would squeal)
    if (inFever(P)) { hitstop = Math.min(hitstop, 0.03); slowmo = Math.min(slowmo, 0.04); } // fever: no lingering, the next one is waiting
    // fever: the head only lifts a hand's width above the next item instead of all the way up, so each slam is instant
    const liftTo = inFever(P) ? Math.min(REST, cur.h + 0.6) : REST;
    adui.golden(adState.golden); setGolden(adState.golden > 0);
    let dt = rdt;
    if (hitstop > 0) { hitstop -= rdt; dt = rdt * 0.04; }
    else if (slowmo > 0) { slowmo -= rdt; dt = rdt * 0.35; }

    const prevHead = headY;
    const o = cur;
    if (phase === "ready") {
      if (holding) {
        if (!contact) {
          headY = Math.max(o.h, headY - pressSpeed * slamMul * dt);
          if (!reduceMotion) { // it sees the press coming: shakes harder the closer it gets, rocks, and sweats (owner: sillier)
            const near = clamp(1 - (headY - o.h) / Math.max(0.3, REST - o.h), 0, 1), a = 0.01 + 0.035 * near;
            o.slot.position.x = rand(-a, a);
            o.slot.rotation.z = (Math.random() - 0.5) * 0.09 * near;
            sweatT -= dt;
            if (sweatT <= 0 && !inFever(P) && !o.row) {
              sweatT = 0.14;
              const side = Math.random() < 0.5 ? -1 : 1;
              fx.sweat(side * o.w * rand(0.25, 0.4), o.h * rand(0.7, 0.95), o.w * 0.3, side);
            }
          }
          if (headY <= o.h + 1e-4) onContact(o);
        } else {
          const d = o.s.def;
          o.t = Math.min(1, o.t + dt / crushTime(P, d.time)); // fever: everything gives way at once
          const hits = inFever(P) ? 1 : d.hits ?? 1;
          cam.track(Math.min(1, (o.hit + o.t) / hits), o.h * o.sy, rimOf(o) * 2);
          if (resists(d)) {
            tension(o, o.t);
            if (o.t >= 1) { if (o.hit + 1 < hits) bounce(o); else doBreak(o); }
          } else { squash(o, o.t); if (o.t >= 1) finishSquash(o); }
          if (o.g.visible) headY = o.h * o.sy; // the head rides the top of whatever is left
          hud.meter(Math.min(1, (o.hit + o.t) / hits));
        }
      } else headY = headY > liftTo ? Math.max(liftTo, headY - (2.2 + pressSpeed) * dt) : Math.min(liftTo, headY + (2.2 + pressSpeed) * dt);
    } else if (phase === "broken") {
      phaseT += dt;
      const top = o.g.visible ? o.h * o.sy : 0;
      // a short follow-through, then the head goes straight back up (owner: it used to linger after the close-up)
      if (phaseT < (o.g.visible ? 0.12 : 0.18)) headY = Math.max(top, headY - 9 * dt);
      else headY = Math.min(liftTo, headY + 12 * pc * dt);
      if (phaseT > clearSeconds(pc, big(o.s))) startSwap();
    } else {
      phaseT += dt;
      headY = Math.min(Math.max(liftTo, old ? old.h * old.sy + 0.1 : 0), headY + 12 * pc * dt); // never down onto what is being swept off
      const tt = clamp(phaseT / swapSeconds(pc), 0, 1);
      old!.slot.position.x = -3.8 * tt * tt;                 // what is left gets swept off
      const drop = cur.s.kind === "chest";
      if (drop) { // a treasure chest falls from the sky once the plate is clear
        const f = clamp((tt - 0.4) / 0.6, 0, 1);
        cur.slot.position.set(0, 5.5 * (1 - f * f), 0);
      } else {
        cur.slot.position.x = 3.4 * (1 - tt) * (1 - tt);       // the next one hops in: one arc, then a small bounce
        cur.slot.position.y = tt < 0.72 ? 0.42 * Math.sin((tt / 0.72) * Math.PI) : 0.1 * Math.sin(((tt - 0.72) / 0.28) * Math.PI);
      }
      if (tt >= 1 && drop) { cam.kick(0.5); fx.ring(cur.w * 0.8); sound.contact(); vibrate(40); }
      if (tt >= 1) {
        disposeSlot(old!); old = null; phase = "ready"; contact = false;
        cur.slot.position.set(0, 0, 0); cur.wob = 0;
        hud.resetLever(); sound.lever(false);
      }
    }

    // settling wobble after the hop (jelly keeps wobbling, a cookie just taps down)
    if (o.wob >= 0 && !reduceMotion) {
      o.wob += rdt * (holding ? 3 : 1);
      const [amp, freq, decay] = WOBBLE[o.s.def.mat], env = Math.exp(-decay * o.wob), k = amp * env * Math.cos(freq * o.wob);
      o.slot.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
      if (env < 0.02) { o.wob = -1; o.slot.scale.set(1, 1, 1); }
    }
    tickToy(o, rdt);
    // poked: it rocks away from the finger and springs back (the press coming down takes over at once)
    if (o.poke >= 0) {
      o.poke += rdt;
      const [lean, freq, decay] = ROCK[o.s.def.mat], env = Math.exp(-decay * o.poke), a = lean * env * Math.sin(freq * o.poke);
      if (holding || phase !== "ready" || env < 0.02) { o.poke = -1; o.slot.rotation.x = 0; if (!holding) o.slot.rotation.z = 0; }
      else { o.slot.rotation.z = -o.pokeX * a; o.slot.rotation.x = o.pokeZ * a; }
    }
    // eyes: calm while waiting, alarmed when the press starts down, bulging while squeezed
    if (o.smug > 0) o.smug -= rdt;
    const mood: Mood = phase !== "ready" ? "idle" : holding ? (contact ? "squeeze" : "alarm") : o.smug > 0 ? "smug" : "idle";
    const eyeMap = (q: Live) => (q.flat ? (p: THREE.Vector3) => flatPoint(q.flat!, q.h, q.h * q.sy, p) : undefined);
    for (const e of o.eyes) e.tick(rdt, mood, o.t, o.xz, o.sy, eyeMap(o));
    if (old) for (const e of old.eyes) e.tick(rdt, "idle", 0, old.xz, old.sy, eyeMap(old));

    for (const it of old ? [cur, old] : [cur]) {
      if (it.puddle) { // grows toward puddleR (kept in scale.z, which a flat disc ignores), never past the plate (2.9 x 1.9)
        const r = it.puddle.scale.z + (it.puddleR - it.puddle.scale.z) * (1 - Math.exp(-dt * 6));
        it.puddle.scale.set(Math.min(r, 1.42), Math.min(r, 0.93), r);
      }
    }

    fx.glowAt(cur.slot.position.x, cur.slot.position.y);
    tickShine(rdt);
    if (rev > 0) { // Speed upgrade: the head gives one quick pump down and back
      rev = Math.max(0, rev - rdt / 0.4);
      if (phase === "ready" && !holding) headY = Math.min(headY, liftTo - 0.55 * Math.sin(Math.PI * (1 - rev)));
    }
    // fever gauge: left alone for a while, the lever slowly empties (a running fever never does)
    if (!reviewMode && phase === "ready" && !holding && !paused && !adui.resultOpen()) {
      idle += rdt;
      if (idle > FEVER_IDLE && P.fever > 0 && !inFever(P) && (drainT += rdt) >= FEVER_DRAIN_EVERY) {
        drainT = 0; drainFever(P); hud.fever(feverLevel(P), false);
      }
    } else { idle = 0; drainT = 0; }
    if (inFever(P) && !reviewMode) for (rainT += rdt; rainT > 0.16; rainT -= 0.16) juice.rain();
    // the fever clock: runs while the game can be played (not under an ad or the zone card; the loop stops when hidden)
    if (!reviewMode && inFever(P) && !paused && !adui.resultOpen()) {
      const ended = tickFever(P, rdt);
      hud.fever(feverLevel(P), inFever(P));
      if (ended) { sound.fx("fever-end", 0.6); save(); }
    }

    press.place(headY);
    tickParts(rdt, headY, holding && contact && phase === "ready");
    fx.update(dt);
    backdrop.tick(rdt);
    sound.machine(Math.abs(headY - prevHead) > 1e-4, holding && contact && phase === "ready");

    cam.update(rdt);
    const close = cam.closeness();
    follow(camera, cam.focus, close);
    juice.vignette(close);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    cam.resize(w, h); // leaves the camera on the wide shot, so the lever can be bolted beside the pillar
    tmpV.set(1.8, -0.1, 0).project(camera);
    hud.placeLever(((tmpV.x + 1) / 2) * w, ((1 - tmpV.y) / 2) * h, w, h);
  }
  addEventListener("resize", resize);
  resize();

  // ---- the toy between crushes: poke the waiting item, wipe juice off the lens with a finger ----
  // Poked, every item answers the way its material would (owner, 2026-12-07): a marshmallow keeps the fingertip dent
  // and fills back in slowly, jelly dents and bounces back, a bath bomb keeps a fingerprint, a ball hops, glass and tin
  // buzz, chips drop a few crumbs. Poked again and again it glares, gets cross (anger marks) and at last turns its back
  // and sulks until it is left alone, or the press comes (then it spins round in alarm).
  const ANGRY_AT = 4, MARK_AT = 5, SULK_AT = 9;
  function poke(o: Live, point: THREE.Vector3, dir: THREE.Vector3) {
    const d = o.s.def, clip = pokeClip(d), kind = clip.slice(5);
    o.pokes++; o.pokeIdle = 0;
    sound.poke(clip); vibrate(8);
    const mark = () => { const at = screenOf(o.w * 0.42, o.h * 1.02); juice.anger(at.x, at.y - 20); };
    if (o.sulk) { // its back is turned: it only shudders, and is crosser still
      if (!reduceMotion) { o.shiver = 0.25; o.shiverAmp = 0.02; o.shiverF = 40; }
      if (o.pokes % 2) mark();
      return;
    }
    // rock away from the finger: from where it was touched, out from the middle (a touch dead centre pushes it back)
    const local = o.slot.worldToLocal(point.clone());
    let px = -local.x, pz = -local.z - 0.5;
    const n = Math.hypot(px, pz) || 1; px /= n; pz /= n;
    o.poke = 0; o.pokeX = px; o.pokeZ = pz;
    if (!reduceMotion) o.wob = 0; // and a jiggle: jelly keeps going, a cookie just taps
    if (o.pokes < ANGRY_AT) for (const ey of o.eyes) ey.poke();
    else for (const ey of o.eyes) ey.glare(Math.min(1, (o.pokes - ANGRY_AT + 1) / 3));
    if (o.pokes >= MARK_AT) mark();
    if (o.pokes >= SULK_AT) { o.sulk = true; o.hopV = Math.max(o.hopV, 1.3); return; } // a huff, and it turns its back
    // the material's own answer
    const tipY = Math.max(0.05, local.y);
    if (kind === "squish" || kind === "jelly" || kind === "powder") startDent(o, point, dir, kind);
    if (reduceMotion) return;
    if (kind === "rubber") o.hopV = 2.8;
    else if (kind === "plastic") o.hopV = 1.1;
    else if (kind === "taut") o.hopV = 0.6;
    else if (kind === "glass") { o.shiver = 0.4; o.shiverAmp = 0.012; o.shiverF = 75; }
    else if (kind === "metal") { o.shiver = 0.5; o.shiverAmp = 0.009; o.shiverF = 48; }
    else if (kind === "crisp") { o.shiver = 0.15; o.shiverAmp = 0.006; o.shiverF = 60; fx.spray(tonesOf(o), 8, 0.22, tipY, { radius: o.w * 0.3, up: 0.7, size: 0.35 }); }
    if (kind === "powder") fx.spray(tonesOf(o), 12, 0.18, tipY, { radius: o.w * 0.3, up: 0.5, size: 0.45 });
  }
  const dentM3 = new THREE.Matrix3(), dentV = new THREE.Vector3(), dentInv = new THREE.Matrix4();
  /** Push the vertices round the fingertip in along the finger (a soft fall-off), to be filled back in by tickToy. */
  function startDent(o: Live, point: THREE.Vector3, dir: THREE.Vector3, kind: Dent["kind"]) {
    if (!o.flat) return;
    endDent(o);
    o.g.updateMatrixWorld(true);
    dentInv.copy(o.g.matrixWorld).invert();
    const p = point.clone().applyMatrix4(dentInv);
    const into = dir.clone().transformDirection(dentInv); into.y -= 0.35; into.normalize(); // in, and a little down
    const sig = clamp(o.w * 0.13, 0.05, 0.15), k = -1 / (2 * sig * sig);
    const parts: Dent["parts"] = [];
    for (const q of o.flat.parts) {
      const idx: number[] = [], w: number[] = [];
      for (let i = 0; i < q.orig.length; i += 3) {
        const d2 = dentV.set(q.orig[i], q.orig[i + 1], q.orig[i + 2]).applyMatrix4(q.m).distanceToSquared(p);
        const f = Math.exp(d2 * k);
        if (f > 0.02) { idx.push(i); w.push(f); }
      }
      if (idx.length) parts.push({ geo: q.geo, orig: q.orig, idx: Uint32Array.from(idx), w: Float32Array.from(w),
        dl: into.clone().applyMatrix3(dentM3.setFromMatrix4(q.inv)) });
    }
    if (parts.length) o.dent = { kind, t: 0, n: 0, parts, depth: sig * (kind === "squish" ? 0.85 : kind === "jelly" ? 0.55 : 0.4) };
  }
  /** How deep the dent is t seconds after the poke (0..1); a bath bomb keeps its fingerprint. */
  function dentShape(kind: Dent["kind"], t: number) {
    const inn = Math.min(1, t / 0.07);
    if (kind === "squish") return t < 0.35 ? inn : Math.exp(-(t - 0.35) / 0.45); // memory foam: holds, then fills slowly
    if (kind === "jelly") return inn * Math.exp(-t * 6) * Math.cos(t * 24);   // springs back past flat and settles
    return inn;
  }
  function writeDent(o: Live, f: number, normals: boolean) {
    const d = o.dent!;
    for (const q of d.parts) {
      const pos = q.geo.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, s = d.depth * f;
      for (let j = 0; j < q.idx.length; j++) {
        const i = q.idx[j], m = s * q.w[j];
        a[i] = q.orig[i] + q.dl.x * m; a[i + 1] = q.orig[i + 1] + q.dl.y * m; a[i + 2] = q.orig[i + 2] + q.dl.z * m;
      }
      pos.needsUpdate = true;
      if (normals) q.geo.computeVertexNormals();
    }
  }
  /** Fill the dent back in at once (the press is coming, or another poke): the item is back to its kept shape. */
  function endDent(o: Live) {
    if (!o.dent) return;
    if (o.dent.kind === "powder") { // the fingerprint stays: baked into the kept shape
      writeDent(o, 1, true);
      for (const q of o.dent.parts) q.orig.set(q.geo.attributes.position.array as Float32Array);
    } else writeDent(o, 0, true);
    o.dent = null;
    if (o.flat) o.flat.lastH = Infinity; // the press redraws from the kept shape
  }
  /** Hops, shivers, dents and sulking, every frame. Anything the press needs is handed back as soon as it starts. */
  function tickToy(o: Live, rdt: number) {
    if (phase !== "ready" || holding) {
      if (o.turn) { o.turn += (0 - o.turn) * (1 - Math.exp(-rdt * 25)); if (Math.abs(o.turn) < 0.01) o.turn = 0; o.slot.rotation.y = o.turn; }
      o.sulk = false; o.pokes = 0; o.hopY = o.hopV = o.shiver = 0;
      endDent(o);
      return;
    }
    o.pokeIdle += rdt;
    if (o.sulk ? o.pokeIdle > 3.2 : o.pokes > 0 && o.pokeIdle > 2.2) { // left alone: it gets over it
      o.sulk = false; o.pokes = 0;
      for (const ey of o.eyes) ey.glare(0);
    }
    const goal = o.sulk ? Math.PI : 0;
    if (o.turn !== goal) {
      o.turn += (goal - o.turn) * (1 - Math.exp(-rdt * 6));
      if (Math.abs(goal - o.turn) < 0.005) o.turn = goal;
      o.slot.rotation.y = o.turn;
    }
    if (o.hopV || o.hopY) { // up, and down with a bounce or two
      o.hopV -= 14 * rdt; o.hopY += o.hopV * rdt;
      if (o.hopY <= 0) { o.hopY = 0; if (o.hopV < -0.9) { o.hopV = -o.hopV * 0.42; if (!reduceMotion) o.wob = 0; } else o.hopV = 0; }
      o.slot.position.y = o.hopY;
    }
    if (o.shiver > 0) {
      o.shiver = Math.max(0, o.shiver - rdt);
      o.slot.position.x = o.shiver ? o.shiverAmp * Math.min(1, o.shiver * 4) * Math.sin(o.shiver * o.shiverF * 6.28) : 0;
    }
    if (o.dent) {
      const d = o.dent; d.t += rdt; d.n++;
      const f = dentShape(d.kind, d.t), over = d.kind === "powder" ? d.t > 0.12 : d.kind === "squish" ? d.t > 0.4 && f < 0.02 : d.t > 0.8;
      if (over) endDent(o); else writeDent(o, f, d.n % 2 === 1 || d.t < 0.1);
    }
  }

  const pokeRay = new THREE.Raycaster(), pokeNdc = new THREE.Vector2();
  let finger: { x: number; y: number } | null = null, wipeSoundAt = 0;
  stage.addEventListener("pointerdown", (e) => {
    finger = { x: e.clientX, y: e.clientY };
    const o = cur;
    if (phase !== "ready" || holding || paused || adui.resultOpen() || !o.g.visible) return;
    const r = renderer.domElement.getBoundingClientRect();
    pokeNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pokeRay.setFromCamera(pokeNdc, camera);
    const hit = pokeRay.intersectObject(o.g, true)[0];
    if (!hit) return;
    poke(o, hit.point, pokeRay.ray.direction);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!finger) return;
    const from = finger; finger = { x: e.clientX, y: e.clientY };
    if (!juice.hasSplats() || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 2) return;
    if (juice.wipe(from.x, from.y, e.clientX, e.clientY) > 0) {
      hud.wiped();
      if (performance.now() - wipeSoundAt > 120) { wipeSoundAt = performance.now(); sound.wipe(); }
    }
  });
  const lift = () => { finger = null; };
  addEventListener("pointerup", lift); addEventListener("pointercancel", lift);
  if (!reviewMode) hud.startTutorial(P);
  installDebugKeys(P, SAVE_KEY, !reviewMode); // N / G / A / M / R test shortcuts (also in the shipped build for now, see debugkeys.ts)

  if (params.has("sheet")) { // art review: every item as a large icon
    const only = params.get("sheet"); // ?sheet=7 shows just zone 7, larger
    const bigIcons = createIconBaker(renderer, scene.environment, only ? 320 : 220);
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;z-index:99;overflow:auto;background:#d9d6cf;display:grid;grid-template-columns:repeat(" + (only ? 4 : 5) + ",1fr);gap:4px;padding:8px";
    for (const def of only ? ITEMS.filter((o) => String(o.zone) === only) : [...ITEMS, ...DAILY, CHEST]) {
      const cell = document.createElement("div");
      cell.style.cssText = "background:#ece9e2;border-radius:8px;text-align:center;font:11px sans-serif;color:#333";
      const img = document.createElement("img"); img.style.width = "100%"; img.src = bigIcons.bake(def, 0);
      cell.append(img, document.createTextNode(def.id));
      wrap.appendChild(cell);
    }
    document.body.appendChild(wrap);
    bigIcons.dispose();
  }
  // Shaders are compiled the first time something is drawn with them, and on a phone that froze the game 0.1-0.4 s at
  // each first effect and each new kind of item material (tools/perf/firstminute.mjs). So the items of a zone are built
  // once out of sight and everything is compiled in parallel (compileAsync) before it is needed: at the start behind the
  // loading screen (with one frame drawn, so the shadow shaders compile too), and in the background when a zone opens.
  async function warmItems(defs: ItemDef[], atStart: boolean) {
    const g = new THREE.Group();
    if (!atStart) g.visible = false; // compiled all the same (compile walks hidden objects too)
    scene.add(g);
    for (const d of defs) {
      if (!atStart) await new Promise((r) => setTimeout(r, 150)); // one item at a time, between frames
      buildForPlay(() => { const c = new THREE.Group(); BUILDERS[d.id](c); claimTextures(c); g.add(c); });
    }
    await Promise.race([renderer.compileAsync(scene, camera).catch(() => undefined), new Promise((r) => setTimeout(r, 4000))]);
    if (atStart) renderer.render(scene, camera); // still behind the loading screen
    scene.remove(g);
    g.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
  }
  warmZoneShaders = (zone) => void warmItems(zoneItems(zone), false);
  gameReady = (reviewMode ? Promise.resolve() : warmItems([...zoneItems(P.zone), dailyFor(dateKey()), CHEST], true)).catch(() => undefined).then(() => { rafId = requestAnimationFrame(frame); });

  if (import.meta.env.DEV) { // z-fighting audit (src/zfight.ts): items, and the press and studio as they stand
    (window as any).__zfight = async (ids?: string[], eps?: number) => (await import("./zfight")).scanItems(ids, false, eps);
    (window as any).__zfightScene = async () => (await import("./zfight")).scanObject(scene);
    (window as any).__scene = scene;
    (window as any).__wall = (z: number) => backdrop.show(z, zoneItems(z), () => true, (d) => icons.bakeLater(d)); // look at any zone's wall
    (window as any).__prepWall = (z: number, noIcons = false) => backdrop.prepare(z, zoneItems(z), (d) => noIcons ? Promise.resolve("") : icons.bakeLater(d)); // build it ahead
    (window as any).__zfightTable = async () => {
      const { table, left } = (await import("./zfight")).fixTable();
      const text = Object.entries(table).map(([id, rows]) => `  ${JSON.stringify(id)}: ${JSON.stringify(rows)},`).join(String.fromCharCode(10));
      return { text, items: Object.keys(table).length, left: Object.fromEntries(Object.entries(left).map(([k, v]) => [k, v.map((f) => `${f.a} | ${f.b} x${f.tris} gap ${f.gap.toExponential(1)}`)])) };
    };
  }
  if (import.meta.env.DEV) { // textures of the item on the plate that are empty (a white item): must always be []
    (window as any).__blankTex = () => {
      const out: string[] = [];
      cur.g.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const mat of m ? (Array.isArray(m) ? m : [m]) : []) for (const k of ["map", "bumpMap", "roughnessMap", "normalMap"]) {
          const t = (mat as any)[k] as THREE.Texture | null;
          const img = t?.image as HTMLCanvasElement | undefined;
          if (img && "width" in img && (img.width === 0 || img.height === 0)) out.push(cur.s.def.id + ":" + k);
        }
      });
      return out;
    };
  }
  if (import.meta.env.DEV) { // shader programs in use (tools/perf/firstminute.mjs reports which ones appear after the start)
    (window as any).__programs = () => (renderer.info.programs ?? []).map((p: any) => p.id + " " + p.name + " " + String(p.cacheKey));
  }
  if (import.meta.env.DEV) { // memory audit hook (tools/memtest), development server only: counts that must stay level
    (window as any).__memGame = () => ({
      textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length ?? 0,
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      sceneChildren: scene.children.length, ...cacheSizes(), audioBuffers: sound.bufferCount(), phase,
      zone: P.cycle * ZONES + P.zone, crushes: Object.values(P.counts).reduce((a, b) => a + b, 0),
    });
    // quality sweep hook (tools/qa/measure.mjs): how the item on the plate sits, and whether its eyes can be seen
    (window as any).__itemInfo = () => {
      cur.slot.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(cur.g, true), ray = new THREE.Raycaster(), p = new THREE.Vector3(), dir = new THREE.Vector3();
      let meshes = 0, tris = 0;
      cur.g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; });
      const eyes = cur.slot.children.filter((c) => c !== cur.g && c !== cur.puddle).map((e) => {
        e.getWorldPosition(p);
        const r = e.getWorldScale(new THREE.Vector3()).x, dist = p.distanceTo(camera.position);
        ray.set(camera.position, dir.copy(p).sub(camera.position).normalize());
        const hit = ray.intersectObject(cur.g, true)[0];
        const sp = p.clone().project(camera);
        // which way the eye faces, against the surface under it and against the camera (degrees)
        const face = new THREE.Vector3(0, 0, 1).applyQuaternion(e.getWorldQuaternion(new THREE.Quaternion())).normalize();
        ray.set(p.clone().addScaledVector(face, r * 3), face.clone().negate());
        const under = ray.intersectObject(cur.g, true)[0];
        const sn = under?.face ? under.face.normal.clone().transformDirection(under.object.matrixWorld) : null;
        const tilt = sn ? Math.round((Math.acos(Math.min(1, Math.abs(sn.dot(face)))) * 180) / Math.PI) : null;
        const view = Math.round((Math.acos(Math.min(1, face.dot(camera.position.clone().sub(p).normalize()))) * 180) / Math.PI);
        return { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), r: +r.toFixed(3), tilt, view,
          hidden: !!hit && hit.distance < dist - r * 1.2,                      // something of the item is in front of the eye
          gap: hit ? +(hit.distance - dist).toFixed(3) : null,                  // > r: the eye floats in front of nothing
          onScreen: Math.abs(sp.x) < 1 && Math.abs(sp.y) < 1 };
      });
      const f = (n: number) => +n.toFixed(3);
      return { id: cur.s.def.id, min: [f(b.min.x), f(b.min.y), f(b.min.z)], max: [f(b.max.x), f(b.max.y), f(b.max.z)], meshes, tris: Math.round(tris), eyes };
    };
  }
}
