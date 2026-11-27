// Game loop: press state machine (ready -> broken -> swap), deformation, rewards, zones, return hooks.
// Renderer sync happens here in requestAnimationFrame; the HUD is touched only when values change.
import * as THREE from "three";
import { sound } from "./audio";
import { createEffects, crumple } from "./effects";
import {
  CRATE, DAILY, ITEMS,
  buy, collectAway, crateGold, deserialize, isFound, itemKg, nextSpawn, power, recordBreak, reward, serialize, speed,
  type Progress, type Spawn, type UpgradeKey,
} from "./economy";
import { createHud, type Badge } from "./hud";
import { getLang, short, t, unitLabel, variantName, zoneName } from "./i18n";
import { createIconBaker } from "./icons";
import { BUILDERS } from "./items3d";
import { onVisibilityChange, storage, vibrate } from "./platform";
import { M, REST, SHARED, VARIANT_JUICE, buildWorld, createRenderer, fitCamera, variantFor, withVariant } from "./scene";

const SAVE_KEY = "hydraulic-press-v1";
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Live = {
  s: Spawn; slot: THREE.Group; g: THREE.Group; h: number; w: number;
  dmg: number; sy: number; xz: number; tsy: number; txz: number; puddle: THREE.Mesh | null;
};

export function startGame(stage: HTMLElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = createRenderer(stage);
  } catch (e) {
    stage.innerHTML = `<p class="err">${t("noGL")}</p>`;
    throw e;
  }
  const { scene, press, setTier } = buildWorld(renderer);
  const fx = createEffects(scene);
  const icons = createIconBaker(renderer, scene.environment);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const camBase = new THREE.Vector3();
  const camTarget = new THREE.Vector3(0, 1.45, 0);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ?preview=<itemId> (optionally &cycle=N) shows one item over and over without touching the save.
  const params = new URLSearchParams(location.search);
  const previewDef = [...ITEMS, ...DAILY, CRATE].find((o) => o.id === params.get("preview"));
  const previewCycle = Math.max(0, Number(params.get("cycle")) || 0);
  const previewSpawn = (): Spawn => ({ def: previewDef!, cycle: previewCycle, hp: power(P) * 1.5, value: 1, kind: previewDef!.zone >= 0 ? "world" : "daily" });

  const P: Progress = deserialize(storage.get(SAVE_KEY));
  const save = () => { if (previewDef) return; P.lastSeen = Date.now(); storage.set(SAVE_KEY, serialize(P)); };
  const arrived = previewDef ? 0 : collectAway(P, Date.now());
  const next = (prevId?: string) => (previewDef ? previewSpawn() : nextSpawn(P, prevId));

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
      if (key === "pow") setTier(Math.floor((P.pow - 1) / 10));
      return true;
    },
    canPull: () => !holding && phase === "ready",
    onPull(mul) { holding = true; slamMul = mul; sound.lever(true); },
    onLangChange() { hud.applyLang(P); },
    icon: (def, cycle) => icons.bake(def, cycle),
  });

  const juiceOf = (s: Spawn): number[] => {
    const v = variantFor(s.cycle);
    if (v) return [VARIANT_JUICE[v], 0xffffff];
    const j = s.def.juice ?? 0xffffff;
    if (s.def.id === "gapple" || s.def.id === "gmelon") return [j, 0xffffff, j];
    return [j, j, 0xffffff];
  };
  const titleOf = (s: Spawn) => () => {
    const vn = s.kind === "world" ? variantName(s.cycle) : "";
    return (vn ? vn + " " : "") + s.def.names[getLang()];
  };
  const metaOf = (s: Spawn) => () => (s.kind === "world" ? unitLabel(itemKg(s.def, s.cycle)) : "");

  function spawn(s: Spawn, x = 0): Live {
    const slot = new THREE.Group(); slot.position.x = x;
    const g = new THREE.Group();
    withVariant(s.kind === "world" ? variantFor(s.cycle) : "", () => BUILDERS[s.def.id](g));
    slot.add(g); scene.add(slot);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    return { s, slot, g, h: bb.max.y, w: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), dmg: 0, sy: 1, xz: 1, tsy: 1, txz: 1, puddle: null };
  }
  function disposeSlot(o: Live) {
    scene.remove(o.slot);
    // per-item geometries are ours to free; materials/textures/shared geometries are caches (keep)
    o.slot.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
  }
  function show(o: Live) {
    const s = o.s;
    const badge: Badge = s.kind === "daily" ? "today" : s.kind === "crate" ? null : s.def.boss ? "boss" : !isFound(P, s.def) ? "new" : null;
    hud.showItem(s.kind === "crate" ? () => t("crate") : titleOf(s), metaOf(s), badge);
    hud.meter(0);
  }

  function applyPreDeform(o: Live, r: number) {
    const m = o.s.def.mat;
    if (m === "soft") { o.sy = 1 - 0.42 * r; o.xz = 1 + 0.3 * r; }
    else if (m === "liquid") { o.sy = 1 - 0.28 * r; o.xz = 1 + 0.22 * r; }
    else if (m === "metal") { o.sy = 1 - 0.13 * r; o.xz = 1 + 0.05 * r; }
    else { o.sy = 1 - 0.015 * r; o.xz = 1; }
    o.g.scale.set(o.xz, o.sy, o.xz);
    const jit = (m === "hard" ? 0.025 : m === "metal" ? 0.012 : 0.004) * r;
    o.g.position.x = rand(-jit, jit); o.g.position.z = rand(-jit, jit);
  }

  function screenOf(x: number, y: number) {
    const v = new THREE.Vector3(x, y, 0).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  function doBreak(o: Live) {
    const s = o.s, d = s.def, m = d.mat;
    const big = !!d.boss || s.kind === "daily";
    phase = "broken"; phaseT = 0;
    o.g.position.set(0, 0, 0);
    if (m === "hard") {
      fx.shatter(o.g, o.w, o.h * o.sy, big); o.g.visible = false; o.tsy = 0; o.txz = 1;
      if (d.juice || variantFor(s.cycle)) fx.spray(juiceOf(s), big ? 70 : 40, 0.9, o.h * 0.3); // glass fruit juice
    } else if (m === "soft") {
      o.tsy = 0.16; o.txz = 1.65;
      if (d.juice) fx.spray(juiceOf(s), 30, 0.7, o.h * 0.3);
    } else if (m === "liquid") {
      o.tsy = 0.1; o.txz = 1.85;
      const j = juiceOf(s);
      fx.spray(j, big ? 110 : 60, big ? 1.2 : 0.9, o.h * 0.25);
      o.puddle = new THREE.Mesh(SHARED.disc, M("@puddle" + j[0], { color: j[0], roughness: 0.1, transparent: true, opacity: 0.9 }));
      o.puddle.rotation.x = -Math.PI / 2; o.puddle.position.y = 0.006; o.puddle.scale.setScalar(0.01); o.puddle.receiveShadow = true;
      o.slot.add(o.puddle);
    } else { o.tsy = 0.24; o.txz = 1.3; crumple(o.g, 0.07); }
    sound.crush(d.snd, big, d.sfx);
    vibrate(big ? [60, 40, 120] : 35);
    shake = reduceMotion ? 0.03 : big ? 0.28 : 0.12;
    hitstop = big ? 0.16 : 0.06; slowmo = big ? 0.55 : 0;

    let gain = 0, jackpot = false;
    if (s.kind === "crate") { const c = crateGold(P); gain = c.gold; jackpot = c.jackpot; }
    else gain = reward(P, s);
    P.money += gain;
    sound.coins(big || jackpot);
    const sp = screenOf(0, Math.max(o.h * 0.5, 0.6) + 0.9);
    setTimeout(() => hud.popup("+" + short(gain), sp.x, sp.y, big || jackpot), 60);
    if (jackpot) hud.toast(t("jackpot"), true);

    const res = recordBreak(P, s);
    if (res.newCycle) hud.toast(variantName(P.cycle) + "!", true);
    else if (res.zoneOpened !== null) hud.toast(zoneName(res.zoneOpened) + " " + t("zoneOpen"), true);
    else if (res.firstTime) hud.toast(t("isNew") + "! " + titleOf(s)());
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
  setTier(Math.floor((P.pow - 1) / 10));
  cur = spawn(next());
  show(cur);
  hud.applyLang(P);
  sound.preload();
  if (arrived > 0) setTimeout(() => hud.toast("×" + arrived + " " + t("cratesArrived"), true), 600);
  save();

  let running = true;
  let last = performance.now();
  onVisibilityChange((visible) => {
    running = visible;
    if (visible) {
      const add = collectAway(P, Date.now());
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
    let ratio = 0;
    if (phase === "ready") {
      const top = o.h * o.sy;
      if (holding) {
        headY = Math.max(top, headY - speed(P) * slamMul * dt);
        if (headY <= top + 1e-4) {
          if (!contact) { contact = true; sound.contact(); shake = Math.max(shake, reduceMotion ? 0 : 0.035); }
          o.dmg += power(P) * dt;
        }
      } else {
        headY = Math.min(REST, headY + (2.2 + speed(P)) * dt);
        if (headY > top + 0.01) contact = false;
      }
      ratio = clamp(o.dmg / o.s.hp, 0, 1);
      applyPreDeform(o, ratio);
      if (contact && holding) {
        headY = o.h * o.sy;
        const rate = (o.s.def.mat === "hard" ? 26 : o.s.def.mat === "metal" ? 9 : 7) * (0.3 + ratio);
        if (Math.random() < rate * rdt) sound.crackTick(o.s.def.mat, ratio, o.s.def.snd);
      }
      hud.meter(ratio);
      if (o.dmg >= o.s.hp) doBreak(o);
    } else if (phase === "broken") {
      phaseT += dt;
      const k = 1 - Math.exp(-dt * 28);
      o.sy += (o.tsy - o.sy) * k; o.xz += (o.txz - o.xz) * k;
      if (o.g.visible) o.g.scale.set(o.xz, Math.max(o.sy, 0.001), o.xz);
      if (o.puddle) o.puddle.scale.setScalar(o.puddle.scale.x + (o.w * 0.95 - o.puddle.scale.x) * (1 - Math.exp(-dt * 5)));
      const top = o.g.visible ? o.h * o.sy : 0;
      if (phaseT < 0.55 && holding) headY = Math.max(top, headY - 9 * dt);
      else headY = Math.min(REST, headY + 6 * dt);
      headY = Math.max(headY, top);
      if (phaseT > (o.s.def.boss || o.s.kind === "daily" ? 1.5 : 0.9)) startSwap();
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

    press.place(headY);
    fx.update(dt);
    sound.machine(Math.abs(headY - prevHead) > 1e-4, holding && phase === "ready", contact && phase === "ready", ratio, cur.s.def.mat);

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
    const p = screenOf(1.8, -0.1);
    hud.placeLever(p.x, p.y, w, h);
  }
  addEventListener("resize", resize);
  resize();
  if (!previewDef) hud.startTutorial(P);
  requestAnimationFrame(frame);
}
