// Googly eyes: two stick-on eyes on the front of every item. They look around while the item waits, stare up in
// alarm when the press starts down, bulge and drift apart while it is squeezed, and fly off when it gives way.
// The eyes ride on the item but keep their own round shape. Geometries and materials are shared (never disposed).
import * as THREE from "three";
import { M } from "./scene";

const BALL = new THREE.SphereGeometry(1, 20, 14);
const DISC = new THREE.CircleGeometry(1, 24);
for (const g of [BALL, DISC]) g.userData.shared = true;

export type Mood = "idle" | "alarm" | "squeeze" | "smug";
type Spot = { p: THREE.Vector3; n: THREE.Vector3 };
type Eye = { root: THREE.Group; pupil: THREE.Mesh; at: THREE.Vector3; n: THREE.Vector3; px: number; py: number; side: number };

const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), BACK = new THREE.Vector3(0, 0, -1);
const ray = new THREE.Raycaster();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), bx = new THREE.Vector3(), by = new THREE.Vector3(), m4 = new THREE.Matrix4();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const jit = (a: number) => (Math.random() - 0.5) * 2 * a;

function makeEye() {
  const root = new THREE.Group();
  const rim = new THREE.Mesh(DISC, M("@eyeRim", { color: 0x16130f, roughness: 0.6, side: THREE.DoubleSide }));
  rim.scale.setScalar(1.15); rim.position.z = 0.03;
  const white = new THREE.Mesh(BALL, M("@eyeWhite", { color: 0xffffff, roughness: 0.22, emissive: 0x9a9a9a, emissiveIntensity: 0.6 }));
  white.scale.set(1, 1, 0.45); white.position.z = 0.06; white.castShadow = true;
  const pupil = new THREE.Mesh(BALL, M("@eyePupil", { color: 0x0d0d12, roughness: 0.18 }));
  const glint = new THREE.Mesh(BALL, M("@eyeGlint", { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1 }));
  glint.scale.setScalar(0.28); glint.position.set(0.3, 0.36, 0.75); pupil.add(glint);
  root.add(rim, white, pupil);
  return { root, pupil };
}

/** Where two eyes fit: spots given by the model (kit.eyesAt), or found by looking at the model from the front. */
function findSpots(g: THREE.Object3D, box: THREE.Box3, scope: THREE.Object3D): { r: number; spots: Spot[] } {
  let marked: THREE.Object3D | null = null;
  scope.traverse((o) => { if (!marked && o.userData.eyes) marked = o; });
  const toLocal = m4.copy(g.matrixWorld).invert();
  if (marked) {
    const src = marked as THREE.Object3D, e = src.userData.eyes as { r: number; pts: number[][] };
    return { r: e.r * src.getWorldScale(v2).x, spots: e.pts.map((q) => ({ // spots are given in the frame of the part that carries them
      p: g.worldToLocal(src.localToWorld(new THREE.Vector3(q[0], q[1], q[2]))),
      n: (q.length > 5 ? new THREE.Vector3(q[3], q[4], q[5]) : Z.clone()).transformDirection(src.matrixWorld).transformDirection(toLocal),
    })) };
  }
  const w = Math.max(box.max.x - box.min.x, 0.2), h = Math.max(box.max.y - box.min.y, 0.1), mid = (box.min.x + box.max.x) / 2;
  const r = clamp(0.1 * Math.min(w, h * 1.4) + 0.025, 0.06, 0.13), gap = r * 1.12;
  let best: Spot[] | null = null, bestScore = -1e9;
  search: for (const fy of [0.6, 0.48, 0.72, 0.36]) for (const fx of [0, -0.16, 0.16, -0.3, 0.3]) {
    const cx = mid + fx * w, y = box.min.y + fy * h, hits: THREE.Intersection[] = [];
    for (const s of [-1, 1]) {
      ray.set(v1.set(cx + s * gap, y, box.max.z + 1), BACK);
      const hit = ray.intersectObject(scope, true)[0];
      if (hit && hit.face) hits.push(hit);
    }
    if (hits.length < 2) continue;
    const ns = hits.map((hit) => { const n = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld); return n.z < 0 ? n.negate() : n; });
    const score = (hits[0].object === hits[1].object ? 2 : 0) - Math.abs(hits[0].point.z - hits[1].point.z) * 5
      + Math.min(ns[0].z, ns[1].z) * 2 - Math.abs(fx) - Math.abs(fy - 0.6) * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = hits.map((hit, i) => ({ p: hit.point.clone().applyMatrix4(toLocal), n: ns[i].lerp(Z, 0.3).normalize().transformDirection(toLocal) }));
    }
    if (bestScore > 3.2) break search; // both eyes on one front-facing surface near the middle: good enough
  }
  if (!best) { // nothing to hit (odd shapes): float them on the front of the bounding box
    best = [-1, 1].map((s) => ({ p: new THREE.Vector3(mid + s * gap, box.min.y + h * 0.6, box.max.z).applyMatrix4(toLocal), n: Z.clone().transformDirection(toLocal) }));
  }
  return { r, spots: best };
}

/**
 * Stick two eyes on item `g`. They are added to `parent` (the item's unscaled holder), not to the item itself,
 * so squashing the item moves them without flattening them. `box` is the bounding box in world space of the
 * part that gets the eyes: `scope`, which is the whole item unless several copies share one plate.
 * `pivot` (in the frame of `g`) is the point that part squashes about: a copy in a row squashes in place.
 */
export function createEyes(parent: THREE.Object3D, g: THREE.Object3D, box: THREE.Box3, scope: THREE.Object3D = g, pivot?: THREE.Vector3) {
  const { r, spots } = findSpots(g, box, scope);
  const pv = new THREE.Vector3(pivot?.x ?? 0, 0, pivot?.z ?? 0);
  const eyes: Eye[] = spots.map((s, i) => {
    const e = makeEye();
    parent.add(e.root);
    return { ...e, at: s.p, n: s.n, px: 0, py: 0, side: i ? 1 : -1 };
  });
  let grow = 1, blink = 0, nextBlink = 0.8 + Math.random() * 3, lookT = 0, lx = 0, ly = 0;
  let poked = 0; // seconds left of the reaction to a finger poke: squeezed shut, then wide open
  let glare = 0, glareGoal = 0; // poked again and again: narrowed, cross eyes (0..1)
  const POKE = 0.7, SHUT = 0.14;

  return {
    /** k = how far the squeeze has gone (0..1); xz and sy = how squashed the item is right now. */
    /** `map`: for an item pressed flat from the top (game.ts pressFlat), where a point of the item is now; otherwise the
     *  eyes ride a plain squash by xz / sy about the pivot. */
    tick(rdt: number, mood: Mood, k: number, xz: number, sy: number, map?: (p: THREE.Vector3) => THREE.Vector3) {
      poked = mood === "idle" || mood === "smug" ? Math.max(0, poked - rdt) : 0;
      if (mood !== "idle" && mood !== "smug") glareGoal = 0; // the press is coming: no time to be cross
      glare += (glareGoal - glare) * (1 - Math.exp(-rdt * 10));
      const shut = poked > POKE - SHUT, wide = poked > 0 && !shut && glare < 0.3;
      const goalGrow = mood === "squeeze" ? 1.2 + 0.8 * k : mood === "alarm" ? 1.2 : wide ? 1.4 : 1;
      grow += (goalGrow - grow) * (1 - Math.exp(-rdt * 14));
      if (mood === "idle" || mood === "smug") {
        nextBlink -= rdt;
        if (nextBlink <= 0) { blink = 0.13; nextBlink = 1.5 + Math.random() * 3.5; }
        lookT -= rdt;
        if (lookT <= 0) { lookT = 0.6 + Math.random() * 1.6; const a = Math.random() * 6.28, d = Math.random() * 0.3; lx = Math.cos(a) * d; ly = Math.sin(a) * d * 0.7; }
      }
      blink = Math.max(0, blink - rdt);
      const lid = shut ? 0.1 : wide ? 1 : blink > 0 ? 0.12 : mood === "smug" ? 0.5 : 1 - 0.55 * glare;
      const pupilSize = mood === "squeeze" ? 0.8 - 0.4 * k : mood === "alarm" ? 0.78 : wide ? 0.62 : 1;
      const rate = 1 - Math.exp(-rdt * (mood === "idle" ? 7 : 20));
      for (const e of eyes) {
        // ride on the item surface as it squashes; lean out a little as the eye bulges
        v2.copy(e.n).applyQuaternion(g.quaternion);
        if (map) map(e.root.position.copy(e.at)); else e.root.position.copy(e.at).sub(pv).multiply(v1.set(xz, sy, xz)).add(pv);
        e.root.position.applyQuaternion(g.quaternion).add(g.position).addScaledVector(v2, (grow - 1) * r * 0.35);
        bx.crossVectors(UP, v2); if (bx.lengthSq() < 1e-4) bx.set(1, 0, 0); bx.normalize();
        by.crossVectors(v2, bx);
        e.root.quaternion.setFromRotationMatrix(m4.makeBasis(bx, by, v2));
        let tx = lx, ty = ly;
        if (mood === "alarm") { tx = jit(0.03); ty = 0.42 + jit(0.03); }                                   // staring up at the press
        else if (mood === "squeeze") { tx = e.side * 0.3 * k + jit(0.05); ty = 0.42 * (1 - k) * (1 - k) + e.side * 0.14 * k + jit(0.05); } // drifting apart
        else if (wide) { tx = jit(0.06); ty = 0.08 + jit(0.06); }
        else if (glare > 0.1 && (mood === "idle" || mood === "smug")) { tx = -e.side * 0.12 * glare; ty = -0.05; } // cross: a glare straight at the finger                                       // poked: wide-eyed, a little wobbly
        else if (mood === "smug") { tx = 0; ty = -0.12; }
        e.px += (tx - e.px) * rate; e.py += (ty - e.py) * rate;
        const d2 = Math.min(0.9, e.px * e.px + e.py * e.py);
        e.pupil.position.set(e.px, e.py, 0.45 * Math.sqrt(1 - d2));
        e.pupil.scale.set(0.5 * pupilSize, 0.5 * pupilSize, 0.2);
        const s = r * grow;
        e.root.scale.set(s, s * lid, s);
      }
    },
    /** A finger poked the item: the eyes squeeze shut, then pop wide open. */
    poke() { poked = POKE; nextBlink = Math.max(nextBlink, POKE + 0.5); },
    /** Poked too often: 0 = calm, 1 = glaring. */
    glare(k: number) { glareGoal = k; },
    /** Let go of both eyes so they can be thrown: they keep their place in the world under `scene`. */
    release(scene: THREE.Object3D) {
      for (const e of eyes) scene.attach(e.root);
      return eyes.map((e) => e.root);
    },
  };
}
export type Eyes = ReturnType<typeof createEyes>;
