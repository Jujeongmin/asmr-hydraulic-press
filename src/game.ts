// Game loop: press state machine (ready -> broken -> swap), deformation, rewards.
// Renderer sync happens here in requestAnimationFrame; the HUD is touched only when values change.
import * as THREE from "three";
import { sound } from "./audio";
import { createEffects, crumple } from "./effects";
import { ITEMS, buy, deserialize, pickNext, power, reward, serialize, speed, type ItemDef, type UpgradeKey } from "./economy";
import { createHud } from "./hud";
import { getLang, t } from "./i18n";
import { BUILDERS } from "./items3d";
import { onVisibilityChange, storage, vibrate } from "./platform";
import { M, REST, SHARED, buildWorld, createRenderer, fitCamera } from "./scene";

const SAVE_KEY = "hydraulic-press-v1";
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Live = {
  def: ItemDef; slot: THREE.Group; g: THREE.Group; h: number; w: number;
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
  const { scene, press } = buildWorld(renderer);
  const fx = createEffects(scene);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const camBase = new THREE.Vector3();
  const camTarget = new THREE.Vector3(0, 1.45, 0);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const P = deserialize(storage.get(SAVE_KEY));
  const save = () => storage.set(SAVE_KEY, serialize(P));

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
    canPull: () => !holding && phase === "ready",
    onPull(mul) {
      holding = true; slamMul = mul;
      sound.lever(true); // the clack lands as the lever locks at the bottom
    },
    onLangChange() { hud.applyLang(P); },
  });

  function spawn(def: ItemDef, x = 0): Live {
    const slot = new THREE.Group(); slot.position.x = x;
    const g = new THREE.Group(); BUILDERS[def.id](g); slot.add(g); scene.add(slot);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    return { def, slot, g, h: bb.max.y, w: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), dmg: 0, sy: 1, xz: 1, tsy: 1, txz: 1, puddle: null };
  }
  function disposeSlot(o: Live) {
    scene.remove(o.slot);
    // per-item geometries are ours to free; materials/textures/shared geometries are caches (keep)
    o.slot.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    });
  }
  function show(o: Live) { hud.showItem(o.def, !P.found.has(o.def.id)); hud.meter(0); }

  function applyPreDeform(o: Live, r: number) {
    const m = o.def.mat;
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
    const d = o.def, big = !!d.big, m = d.mat;
    phase = "broken"; phaseT = 0;
    o.g.position.set(0, 0, 0);
    if (m === "hard") { o.g.visible = false; fx.shatter(o.g, o.w, o.h * o.sy, big); o.tsy = 0; o.txz = 1; }
    else if (m === "soft") { o.tsy = 0.16; o.txz = 1.65; if (d.juice) fx.spray(d.juice, 30, 0.7, o.h * 0.3); }
    else if (m === "liquid") {
      o.tsy = 0.1; o.txz = 1.85;
      const bigSplash = d.id === "melon";
      fx.spray(d.juice!, bigSplash ? 110 : 60, bigSplash ? 1.2 : 0.9, o.h * 0.25);
      o.puddle = new THREE.Mesh(SHARED.disc, M("puddle" + d.juice, { color: d.juice, roughness: 0.1, transparent: true, opacity: 0.9 }));
      o.puddle.rotation.x = -Math.PI / 2; o.puddle.position.y = 0.006; o.puddle.scale.setScalar(0.01); o.puddle.receiveShadow = true;
      o.slot.add(o.puddle);
    } else { o.tsy = 0.24; o.txz = 1.3; crumple(o.g, 0.07); }
    sound.crush(d.snd, big, d.sfx); sound.coins(big);
    vibrate(big ? [60, 40, 120] : 35);
    shake = reduceMotion ? 0.03 : big ? 0.28 : 0.12;
    hitstop = big ? 0.16 : 0.06; slowmo = big ? 0.55 : 0;
    const gain = reward(P, d);
    P.money += gain;
    const sp = screenOf(0, Math.max(o.h * 0.5, 0.6) + 0.9);
    setTimeout(() => hud.popup("+" + hud.fmt(gain), sp.x, sp.y, big), 60);
    if (!P.found.has(d.id)) { P.found.add(d.id); hud.toast(t("found") + d.names[getLang()]); }
    save(); hud.refresh(P);
  }

  function startSwap() {
    phase = "swap"; phaseT = 0;
    holding = false; // the next item needs a new lever pull
    old = cur;
    cur = spawn(pickNext(P, old.def.id), 3.4);
    show(cur);
  }

  // ---- boot ----
  cur = spawn(P.found.size ? pickNext(P) : ITEMS[0]);
  show(cur);
  hud.applyLang(P);
  sound.preload();

  let running = true;
  onVisibilityChange((visible) => {
    running = visible;
    if (visible) { last = performance.now(); sound.resume(); requestAnimationFrame(frame); } else sound.suspend();
  });

  let last = performance.now();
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
      ratio = clamp(o.dmg / o.def.hp, 0, 1);
      applyPreDeform(o, ratio);
      if (contact && holding) {
        headY = o.h * o.sy; // ride the squashed top
        const rate = (o.def.mat === "hard" ? 26 : o.def.mat === "metal" ? 9 : 7) * (0.3 + ratio);
        if (Math.random() < rate * rdt) sound.crackTick(o.def.mat, ratio, o.def.snd);
      }
      hud.meter(ratio);
      if (o.dmg >= o.def.hp) doBreak(o);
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
      if (phaseT > (o.def.big ? 1.5 : 0.9)) startSwap();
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
    sound.machine(Math.abs(headY - prevHead) > 1e-4, holding && phase === "ready", contact && phase === "ready", ratio, cur.def.mat);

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
    const p = screenOf(1.8, -0.1); // right pillar at plate height
    hud.placeLever(p.x, p.y, w, h);
  }
  addEventListener("resize", resize);
  resize();
  hud.startTutorial(P); // after resize so the spotlight lands on the placed lever
  requestAnimationFrame(frame);
}
