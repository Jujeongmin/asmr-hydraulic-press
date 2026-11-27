// Game loop: lever -> the press comes down -> the item crushes the way the real thing would -> gold -> next item.
// Soft things squash continuously from the moment of contact. Things that resist hold for their natural time
// (with a recorded tension loop) and then break all at once. No stat changes how an item crushes.
// Renderer sync happens here in requestAnimationFrame; the HUD is touched only when values change.
import * as THREE from "three";
import { sound } from "./audio";
import { createEffects, crumple } from "./effects";
import {
  CRATE, DAILY, ITEMS, ZONES, buy, collectAway, crateGold, dailyFor, dateKey, deserialize, isFound, nextSpawn, openNext, recordBreak,
  resists, reward, serialize, speed, zoneItems, type Progress, type Spawn, type UpgradeKey,
} from "./economy";
import { createHud, type Badge } from "./hud";
import { getLang, short, t, worldName, zoneName } from "./i18n";
import { createIconBaker } from "./icons";
import { BUILDERS } from "./items";
import { onVisibilityChange, storage, vibrate } from "./platform";
import { M, REST, SHARED, buildWorld, createRenderer, fitCamera } from "./scene";

const SAVE_KEY = "hydraulic-press-v1";
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// How flat each kind ends up, and how far it spreads sideways while being squashed.
const FLAT = { soft: 0.14, liquid: 0.08, metal: 0.22 };
const SPREAD = { soft: 0.75, liquid: 1.0, metal: 0.35 };

type Live = {
  s: Spawn; slot: THREE.Group; g: THREE.Group; h: number; w: number;
  t: number;        // 0..1: progress of the squash, or of the hold before it breaks
  hit: number;      // full presses survived so far (only the toughest items need more than one)
  sy: number; xz: number;
  dents: number;    // metal: buckling steps applied so far
  oozed: number;    // juice: progress at the last spurt
  puddle: THREE.Mesh | null; puddleR: number;
};

export function startGame(stage: HTMLElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = createRenderer(stage);
  } catch (e) {
    stage.innerHTML = `<p class="err">${t("noGL")}</p>`;
    throw e;
  }
  const { scene, press, setTier, setWorld } = buildWorld(renderer);
  const fx = createEffects(scene);
  const icons = createIconBaker(renderer, scene.environment);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const camBase = new THREE.Vector3();
  const camTarget = new THREE.Vector3(0, 1.45, 0);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ?preview=<itemId> shows one item over and over; ?sheet shows every item as an icon grid. Neither saves.
  const params = new URLSearchParams(location.search);
  const previewDef = [...ITEMS, ...DAILY, CRATE].find((o) => o.id === params.get("preview"));
  const reviewMode = !!previewDef || params.has("sheet");

  const P: Progress = deserialize(storage.get(SAVE_KEY));
  const save = () => { if (reviewMode) return; P.lastSeen = Date.now(); storage.set(SAVE_KEY, serialize(P)); };
  const arrived = reviewMode ? 0 : collectAway(P, Date.now());
  const next = (prevId?: string): Spawn =>
    previewDef ? { def: previewDef, cycle: 0, value: 1, kind: previewDef.zone >= 0 ? "world" : "daily" } : nextSpawn(P, prevId);
  const look = () => { setTier(P.zone + P.cycle * ZONES); setWorld(P.cycle); };
  const warmZone = () => sound.prefetch([...zoneItems(P.zone).map((o) => o.sfx), dailyFor(dateKey()).sfx, CRATE.sfx]);

  // ---- state ----
  let phase: "ready" | "broken" | "swap" = "ready";
  let phaseT = 0, contact = false, holding = false, slamMul = 1;
  let shake = 0, hitstop = 0, slowmo = 0;
  let headY = REST;
  let cur: Live, old: Live | null = null;

  const hud = createHud({
    onFirstGesture: () => sound.init(),
    onBuy(key: UpgradeKey) {
      if (!buy(P, key)) return false;
      save(); hud.refresh(P); sound.upgrade();
      return true;
    },
    onNext() {
      const r = openNext(P);
      if (!r) return false;
      save(); look(); warmZone(); sound.upgrade();
      hud.toast((r.newCycle ? worldName(P.cycle) + " " : "") + zoneName(r.zone) + " " + t("zoneOpen"), true);
      hud.refresh(P);
      return true;
    },
    canPull: () => !holding && phase === "ready",
    onPull(mul) { holding = true; slamMul = mul; sound.lever(true); },
    onLangChange() { hud.applyLang(P); },
    icon: (def, cycle) => icons.bake(def, cycle),
  });

  const big = (s: Spawn) => !!s.def.boss || s.kind === "daily";
  // mostly the item's own colour, with a lighter tint of it for highlights (no plain white balls)
  const juiceOf = (s: Spawn): number[] => {
    const j = s.def.juice ?? 0xffffff;
    const light = new THREE.Color(j).lerp(new THREE.Color(0xffffff), 0.45).getHex();
    return [j, j, j, light];
  };
  const titleOf = (s: Spawn) => () => (s.kind === "world" && s.cycle > 0 ? worldName(s.cycle) + " " : "") + s.def.names[getLang()];

  function spawn(s: Spawn, x = 0): Live {
    const slot = new THREE.Group(); slot.position.x = x;
    const g = new THREE.Group();
    BUILDERS[s.def.id](g);
    slot.add(g); scene.add(slot);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    sound.prepare(s.def.sfx);
    return { s, slot, g, h: bb.max.y, w: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), t: 0, hit: 0, sy: 1, xz: 1, dents: 0, oozed: 0, puddle: null, puddleR: 0 };
  }
  function disposeSlot(o: Live) {
    scene.remove(o.slot);
    // per-item geometries are ours to free; materials/textures/shared geometries are caches (keep)
    o.slot.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
  }
  function show(o: Live) {
    const s = o.s;
    const badge: Badge = s.kind === "daily" ? "today" : s.kind === "crate" ? null : s.def.boss ? "boss" : !isFound(P, s.def) ? "new" : null;
    hud.showItem(titleOf(s), badge);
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
  function screenOf(x: number, y: number) {
    const v = new THREE.Vector3(x, y, 0).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  // ---- the press touches the item ----
  function onContact(o: Live) {
    contact = true;
    const d = o.s.def;
    if (resists(d) || d.mat === "metal") { sound.contact(); shake = Math.max(shake, reduceMotion ? 0 : 0.03); }
    // soft things start giving way (and sounding) the moment they are touched
    if (!resists(d)) sound.crush(d.sfx, false, d.time);
  }

  // ---- soft / liquid / metal: squash continuously, like the real thing ----
  function squash(o: Live, r: number) {
    const d = o.s.def, m = d.mat as "soft" | "liquid" | "metal";
    o.sy = 1 - (1 - FLAT[m]) * r;
    o.xz = 1 + SPREAD[m] * Math.pow(1 - o.sy, 0.8);
    o.g.scale.set(o.xz, o.sy, o.xz);
    const rim = o.w * 0.5 * o.xz;
    if (m === "metal") {
      const want = Math.floor(r * 4);
      while (o.dents < want) { crumple(o.g, 0.035, o.dents); o.dents++; }
      o.g.position.x = rand(-0.005, 0.005);
    }
    if ((m === "liquid" || d.juice) && r > 0.15 && r - o.oozed > 0.06) { // juice squirts out sideways as it is squeezed
      o.oozed = r;
      fx.spray(juiceOf(o.s), m === "liquid" ? 12 : 4, 0.4 + r * 0.6, o.h * o.sy * 0.4, { radius: rim, up: 0.6 });
    }
    if (m === "liquid") puddle(o, rim * (0.5 + 0.7 * r));
  }
  function finishSquash(o: Live) {
    const d = o.s.def, rim = o.w * 0.5 * o.xz;
    if (d.mat === "liquid") { fx.spray(juiceOf(o.s), big(o.s) ? 120 : 70, big(o.s) ? 1.3 : 1.0, 0.08, { radius: rim, up: 0.9 }); puddle(o, rim * 1.25); }
    else if (d.juice) fx.spray(juiceOf(o.s), 26, 0.7, 0.08, { radius: rim, up: 0.8 });
    shake = Math.max(shake, reduceMotion ? 0.02 : big(o.s) ? 0.16 : 0.05);
    if (big(o.s)) slowmo = 0.3;
    done(o);
  }

  // ---- hard things and juicy shells: hold, strain, then break all at once ----
  function tension(o: Live, r: number) {
    const d = o.s.def;
    if (d.burst) { o.sy = 1 - 0.22 * r; o.xz = 1 + 0.16 * r; } else { o.sy = 1 - 0.02 * r; o.xz = 1; }
    o.g.scale.set(o.xz, o.sy, o.xz);
    const jit = (d.burst ? 0.006 : 0.02) * r * r * (1 + o.hit * 0.6);
    o.g.position.x = rand(-jit, jit); o.g.position.z = rand(-jit, jit);
    if (!reduceMotion && d.time > 1.5) shake = Math.max(shake, 0.02 * r * (1 + o.hit * 0.5)); // the whole press shudders against the tough ones
    sound.strain(d.strain ?? null, Math.min(1, r * (0.7 + o.hit * 0.3)));
  }
  /** The item survives a full press: the press gives up and lifts, and the lever is ready for another go. */
  function bounce(o: Live) {
    o.hit++; o.t = 0;
    sound.strain(null); sound.contact(); sound.lever(false);
    o.g.scale.set(1, 1, 1); o.g.position.set(0, 0, 0); o.sy = 1; o.xz = 1;
    shake = reduceMotion ? 0.03 : 0.2;
    vibrate(60);
    holding = false; contact = false;
    hud.resetLever();
    const sp = screenOf(0, o.h + 0.5);
    hud.popup("!?", sp.x, sp.y, true);
  }
  function doBreak(o: Live) {
    const d = o.s.def, isBig = big(o.s), juice = juiceOf(o.s);
    sound.strain(null);
    o.g.position.set(0, 0, 0);
    fx.shatter(o.g, o.w, o.h * o.sy, { big: isBig, powder: d.powder });
    o.g.visible = false;
    if (d.burst) { // like a watermelon in a press: a fountain of juice, mist, and a wide splat
      fx.spray(juice, Math.round(clamp(60 + 160 * o.w, 80, 250)), 1.5, o.h * 0.4, { up: 1.7, radius: o.w * 0.4 });
      fx.spray(juice, 80, 2.2, o.h * 0.5, { up: 1.2, size: 0.45 });
      puddle(o, o.w * 1.05);
    } else if (d.juice) fx.spray(juice, isBig ? 90 : 55, 1.0, o.h * 0.3, { up: 1.2, radius: o.w * 0.35 });
    if (d.powder) fx.spray([0xffffff, 0xdff4ff], 160, 1.9, o.h * 0.4, { up: 1.3, size: 0.4 }); // glass dust
    sound.crush(d.sfx, isBig);
    vibrate(isBig ? [60, 40, 120] : 35);
    shake = reduceMotion ? 0.03 : isBig ? 0.28 : 0.12;
    hitstop = isBig ? 0.16 : 0.06; slowmo = isBig ? 0.55 : 0;
    done(o);
  }

  // ---- payout, collection, zone progress ----
  function done(o: Live) {
    const s = o.s;
    phase = "broken"; phaseT = 0;
    let gain = 0, jackpot = false;
    if (s.kind === "crate") { const c = crateGold(P); gain = c.gold; jackpot = c.jackpot; }
    else gain = reward(P, s);
    if (!reviewMode) P.money += gain;
    sound.coins(big(s) || jackpot);
    if (!resists(s.def)) vibrate(20);
    const sp = screenOf(0, 1.5);
    setTimeout(() => hud.popup("+" + short(gain), sp.x, sp.y, big(s) || jackpot), 60);
    if (jackpot) hud.toast(t("jackpot"), true);
    if (!reviewMode) {
      const res = recordBreak(P, s);
      if (res.cleared) hud.toast(zoneName(P.zone) + " " + t("cleared"), true);
      else if (res.firstTime) hud.toast(t("isNew") + "! " + titleOf(s)());
    }
    save(); hud.refresh(P);
  }
  function startSwap() {
    phase = "swap"; phaseT = 0;
    holding = false; // the next item needs a new lever pull
    old = cur;
    cur = spawn(next(old.s.def.id), 3.4);
    show(cur);
    save();
  }

  // ---- boot ----
  look();
  cur = spawn(next());
  show(cur);
  hud.applyLang(P);
  sound.preload();
  warmZone();
  if (arrived > 0) setTimeout(() => hud.toast("×" + arrived + " " + t("cratesArrived"), true), 600);
  save();

  let running = true;
  let last = performance.now();
  onVisibilityChange((visible) => {
    running = visible;
    if (visible) {
      const add = reviewMode ? 0 : collectAway(P, Date.now());
      if (add > 0) hud.toast("×" + add + " " + t("cratesArrived"), true);
      last = performance.now(); sound.resume(); requestAnimationFrame(frame);
    } else { save(); sound.suspend(); }
  });
  setInterval(() => { if (running) save(); }, 20000); // keeps lastSeen fresh for delivery boxes

  function frame(now: number) {
    if (!running) return;
    requestAnimationFrame(frame);
    const rdt = Math.min(0.05, (now - last) / 1000); last = now;
    let dt = rdt;
    if (hitstop > 0) { hitstop -= rdt; dt = rdt * 0.04; }
    else if (slowmo > 0) { slowmo -= rdt; dt = rdt * 0.35; }

    const prevHead = headY;
    const o = cur;
    if (phase === "ready") {
      if (holding) {
        if (!contact) {
          headY = Math.max(o.h, headY - speed(P) * slamMul * dt);
          if (headY <= o.h + 1e-4) onContact(o);
        } else {
          const d = o.s.def;
          o.t = Math.min(1, o.t + dt / d.time);
          const hits = d.hits ?? 1;
          if (resists(d)) {
            tension(o, o.t);
            if (o.t >= 1) { if (o.hit + 1 < hits) bounce(o); else doBreak(o); }
          } else { squash(o, o.t); if (o.t >= 1) finishSquash(o); }
          if (o.g.visible) headY = o.h * o.sy; // the head rides the top of whatever is left
          hud.meter(Math.min(1, (o.hit + o.t) / hits));
        }
      } else headY = Math.min(REST, headY + (2.2 + speed(P)) * dt);
    } else if (phase === "broken") {
      phaseT += dt;
      const top = o.g.visible ? o.h * o.sy : 0;
      if (phaseT < (o.g.visible ? 0.35 : 0.5)) headY = Math.max(top, headY - 9 * dt); // follow through, then lift
      else headY = Math.min(REST, headY + 6 * dt);
      if (phaseT > (big(o.s) ? 1.6 : 1.0)) startSwap();
    } else {
      phaseT += dt;
      headY = Math.min(REST, headY + 6 * dt);
      const tt = clamp(phaseT / 0.5, 0, 1), e = 1 - Math.pow(1 - tt, 3);
      old!.slot.position.x = -3.6 * e;
      cur.slot.position.x = 3.4 * (1 - e);
      if (tt >= 1) {
        disposeSlot(old!); old = null; phase = "ready"; contact = false;
        hud.resetLever(); sound.lever(false);
      }
    }
    for (const it of old ? [cur, old] : [cur]) {
      if (it.puddle) it.puddle.scale.setScalar(it.puddle.scale.x + (it.puddleR - it.puddle.scale.x) * (1 - Math.exp(-dt * 6)));
    }

    press.place(headY);
    fx.update(dt);
    sound.machine(Math.abs(headY - prevHead) > 1e-4, holding && contact && phase === "ready");

    shake *= Math.exp(-rdt * 9);
    camera.position.set(camBase.x + rand(-shake, shake), camBase.y + rand(-shake, shake), camBase.z);
    camera.lookAt(camTarget);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    fitCamera(camera, camBase, w, h);
    camera.position.copy(camBase); camera.lookAt(camTarget); camera.updateMatrixWorld();
    const p = screenOf(1.8, -0.1); // beside the right pillar, at plate height
    hud.placeLever(p.x, p.y, w, h);
  }
  addEventListener("resize", resize);
  resize();
  if (!reviewMode) hud.startTutorial(P);

  if (params.has("sheet")) { // art review: every item as a large icon
    const bigIcons = createIconBaker(renderer, scene.environment, 220);
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;z-index:99;overflow:auto;background:#d9d6cf;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:8px";
    for (const def of [...ITEMS, ...DAILY, CRATE]) {
      const cell = document.createElement("div");
      cell.style.cssText = "background:#ece9e2;border-radius:8px;text-align:center;font:11px sans-serif;color:#333";
      const img = document.createElement("img"); img.style.width = "100%"; img.src = bigIcons.bake(def, 0);
      cell.append(img, document.createTextNode(def.id));
      wrap.appendChild(cell);
    }
    document.body.appendChild(wrap);
    bigIcons.dispose();
  }
  requestAnimationFrame(frame);
}
