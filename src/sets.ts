// 3D shop sets behind the press, one look per zone (owner, 2026-11-30: "every zone a different place", a 3D set
// rather than a painted wall). Two stalls, one on each side of the press, built from rounded shapes in the item
// style and lit like the items, then merged into one mesh per material: about ten draw calls for the whole set.
// A set's geometry belongs to it and is disposed when the zone changes; materials come from the shared `M` cache
// ("@set" keys, one per colour). The zone's ten items stand on the shelves (backdrop.ts draws them).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { M } from "./scene";
import { starShape } from "./items/kit";

/** World places of the zone's ten items on a set: x, y of the shelf top, z. Twenty: left stall, then right. */
export type Slot = { x: number; y: number; z: number };
export type BuiltSet = { group: THREE.Group; slots: Slot[]; dispose(): void };

/** The roof over each stall. a: main colour, b: second colour (stripes, fringe, leaves), trim: bars and edges. */
export type Roof =
  | { kind: "awning"; a: number; b: number }        // striped canopy sloping to the front, scalloped edge
  | { kind: "board"; a: number; trim: number }      // a flat shop sign board (no writing)
  | { kind: "valance"; a: number; trim: number }    // a theatre curtain valance with tassels
  | { kind: "icicles"; a: number }                  // a snowy roof with icicles
  | { kind: "pipes"; a: number; trim: number }      // two pipes with joint rings
  | { kind: "thatch"; a: number; b: number }        // a straw roof with a fringe
  | { kind: "leaves"; a: number; b: number };       // big drooping leaves
/** What hangs under the roof's front edge. */
export type Hang =
  | { kind: "bulbs"; c: number }
  | { kind: "lanterns"; c: number[] }
  | { kind: "balloons"; c: number[] }
  | { kind: "stars"; c: number }
  | { kind: "none" };
export type Front = "planks" | "panel" | "drawers" | "stripes" | "tiles" | "logs";
export type ShopLook = {
  post: number; round?: boolean; metal?: boolean;   // posts: colour, round poles instead of square ones, metal finish
  roof: Roof; hang: Hang;
  shelf: number; counter: number;                   // upper shelf and counter top; counter body
  front: Front; fb: number; trim?: number;           // counter front: style, its colour, knobs / rivets
};

/** Collects pieces, then merges them per material. */
class Pieces {
  private byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    g.applyMatrix4(this.m4.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    let list = this.byMat.get(mat);
    if (!list) this.byMat.set(mat, (list = []));
    list.push(g);
  }
  /** Rounded box (w x h x d), centred at x, y, z. */
  rb(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) {
    this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), mat, x, y, z, rx, 0, rz);
  }
  ball(r: number, mat: THREE.Material, x: number, y: number, z: number, sy = 1, seg = 12) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6)));
    if (sy !== 1) g.scale(1, sy, 1);
    this.add(g, mat, x, y, z);
  }
  /** A cylinder along x (pipes, logs, bars). */
  rod(r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, seg = 14) {
    this.add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z, 0, 0, Math.PI / 2);
  }
  /** One merged mesh per material, one at a time (a step each). */
  *merged(): Generator<THREE.Mesh> {
    for (const [mat, list] of this.byMat) {
      const geo = mergeGeometries(list, false)!;
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true; // the press throws its shadow onto the stalls
      yield mesh;
    }
  }
}

const paint = (c: number, metal = false) =>
  M(`@set${metal ? "m" : ""}_${c.toString(16)}`, metal ? { color: c, roughness: 0.32, metalness: 0.6 } : { color: c, roughness: 0.7 });
const shade = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();
const glow = (c: number) => M(`@setglow_${c.toString(16)}`, { color: 0xffffff, emissive: c, emissiveIntensity: 0.9, roughness: 0.4 });

const X0 = 2.35, X1 = 10.65, XC = 6.5, W = X1 - X0; // a stall spans X0..X1 from the middle (the press is within 1.95)
const ZF = -2.25, ZB = -3.35;                       // front and back posts
const EDGE_Y = 4.12, EDGE_Z = -1.9;                 // the roof's front edge

function roof(p: Pieces, s: number, r: Roof) {
  const xc = s * XC, slope = Math.atan2(0.6, 1.55);
  const n = 17, sw = (W + 0.5) / n, sx = (i: number) => s * (X0 - 0.25 + sw * (i + 0.5));
  switch (r.kind) {
    case "awning": {
      for (let i = 0; i < n; i++) {
        const m = paint(i % 2 ? r.b : r.a);
        p.rb(sw + 0.004, 0.07, 1.68, 0.03, m, sx(i), 4.47, -2.68, slope);
        p.add(new THREE.CylinderGeometry(sw / 2, sw / 2, 0.06, 14, 1, false, Math.PI / 2, Math.PI), m, sx(i), EDGE_Y, EDGE_Z, -Math.PI / 2);
      }
      p.rb(W + 0.55, 0.12, 0.1, 0.04, paint(r.a), xc, EDGE_Y + 0.02, EDGE_Z + 0.04);
      break;
    }
    case "board": {
      p.rb(W + 0.5, 0.1, 1.6, 0.04, paint(shade(r.a, 0.8)), xc, 4.68, -2.68);
      p.rb(W + 0.45, 0.62, 0.14, 0.06, paint(r.a), xc, 4.3, EDGE_Z);
      for (const y of [4.0, 4.6]) p.rb(W + 0.55, 0.08, 0.2, 0.03, paint(r.trim), xc, y, EDGE_Z);
      for (let i = 0; i < 6; i++) p.ball(0.08, paint(r.trim), s * (X0 + 0.6 + i * (W - 1.2) / 5), 4.3, EDGE_Z + 0.08, 0.6, 10);
      break;
    }
    case "valance": {
      p.rb(W + 0.5, 0.1, 1.6, 0.04, paint(shade(r.a, 0.75)), xc, 4.68, -2.68);
      p.rod(0.07, W + 0.7, paint(r.trim, true), xc, 4.6, EDGE_Z + 0.02);
      const m = paint(r.a), k = 9, fw = (W + 0.5) / k;
      for (let i = 0; i < k; i++) {
        const x = s * (X0 - 0.25 + fw * (i + 0.5));
        p.rb(fw + 0.01, 0.36, 0.1, 0.04, m, x, 4.38, EDGE_Z - 0.02);
        p.add(new THREE.CylinderGeometry(fw / 2, fw / 2, 0.1, 16, 1, false, Math.PI / 2, Math.PI), m, x, 4.2, EDGE_Z - 0.02, -Math.PI / 2);
        p.ball(0.06, paint(r.trim, true), x, 4.2 - fw / 2 - 0.04, EDGE_Z - 0.02, 1.3, 8);
      }
      break;
    }
    case "icicles": {
      const m = paint(r.a);
      p.rb(W + 0.6, 0.22, 1.7, 0.1, m, xc, 4.5, -2.68, slope * 0.6);
      for (let i = 0; i < 12; i++) p.ball(0.2 + (i % 3) * 0.04, m, s * (X0 - 0.1 + i * (W + 0.2) / 11), 4.48, EDGE_Z - 0.05, 0.55, 10);
      const ice = M("@setIce", { color: 0xd6f3ff, roughness: 0.15, metalness: 0.1, emissive: 0x2a5a7a, emissiveIntensity: 0.25 });
      for (let i = 0; i < 26; i++) {
        const h = 0.18 + ((i * 7) % 5) * 0.06;
        p.add(new THREE.ConeGeometry(0.05, h, 6), ice, s * (X0 + 0.1 + i * (W - 0.2) / 25), 4.32 - h / 2, EDGE_Z, Math.PI);
      }
      break;
    }
    case "pipes": {
      p.rb(W + 0.5, 0.1, 1.6, 0.04, paint(0x9aa3ac, true), xc, 4.68, -2.68);
      for (const [y, rr] of [[4.12, 0.11], [4.42, 0.08]]) {
        p.rod(rr, W + 0.6, paint(r.a, true), xc, y, EDGE_Z + 0.02);
        for (let i = 0; i < 6; i++) p.rod(rr + 0.035, 0.12, paint(r.trim, true), s * (X0 + 0.4 + i * (W - 0.8) / 5), y, EDGE_Z + 0.02);
      }
      for (let i = 0; i < 2; i++) p.ball(0.16, paint(r.trim, true), s * (X0 + 1.6 + i * (W - 3.2)), 4.12, EDGE_Z + 0.18, 0.35, 16); // valve wheels
      break;
    }
    case "thatch": {
      p.rb(W + 0.7, 0.16, 1.75, 0.06, paint(r.a), xc, 4.5, -2.68, slope);
      const m = paint(r.b);
      for (let i = 0; i < 44; i++) {
        const h = 0.34 + ((i * 5) % 4) * 0.05;
        p.rb(0.13, h, 0.05, 0.02, m, s * (X0 - 0.3 + i * (W + 0.6) / 43), EDGE_Y + 0.08 - h / 2, EDGE_Z - 0.02 - (i % 2) * 0.03);
      }
      break;
    }
    case "leaves": {
      p.rb(W + 0.4, 0.1, 1.6, 0.04, paint(shade(r.a, 0.7)), xc, 4.62, -2.7, slope * 0.5);
      for (let i = 0; i < 11; i++) {
        const x = s * (X0 - 0.2 + i * (W + 0.4) / 10), m = paint(i % 2 ? r.b : r.a);
        const leaf = new THREE.SphereGeometry(0.5, 12, 8); leaf.scale(0.55, 0.16, 1);
        p.add(leaf, m, x, 4.35, -2.1, -0.55, 0, (i % 2 ? 1 : -1) * 0.25);
      }
      break;
    }
  }
}

function hang(p: Pieces, s: number, h: Hang) {
  if (h.kind === "none") return;
  const n = h.kind === "bulbs" ? 16 : h.kind === "stars" ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = s * (X0 + 0.25 + t * (W - 0.5)), droop = Math.sin(t * Math.PI) * 0.2;
    if (h.kind === "bulbs") p.ball(0.07, glow(h.c), x, 3.8 - droop, -1.98, 1, 6);
    else if (h.kind === "lanterns") { p.ball(0.16, glow(h.c[i % h.c.length]), x, 3.62 - droop, -2.0, 1.15, 12); p.rb(0.012, 0.3, 0.012, 0.005, paint(0x3a3a3a), x, 3.95 - droop, -2.0); }
    else if (h.kind === "balloons") { p.ball(0.2, M(`@setBal_${h.c[i % h.c.length].toString(16)}`, { color: h.c[i % h.c.length], roughness: 0.25 }), x, 3.55 - droop, -2.0, 1.2, 14); p.rb(0.01, 0.4, 0.01, 0.004, paint(0xffffff), x, 3.95 - droop, -2.0); }
    else if (h.kind === "stars") {
      const g = new THREE.ExtrudeGeometry(starShape(0.16, 0.07), { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025);
      p.add(g, glow(h.c), x, 3.65 - droop, -2.0, 0, 0, i * 0.4);
      p.rb(0.01, 0.28, 0.01, 0.004, paint(0x3a3a3a), x, 3.95 - droop, -2.0);
    }
  }
}

function front(p: Pieces, s: number, L: ShopLook) {
  const xc = s * XC, z = -2.33, fm = paint(L.fb), tm = paint(L.trim ?? 0xffd23a, true);
  switch (L.front) {
    case "planks": for (const y of [-0.35, 0.3]) p.rb(W - 0.36, 0.08, 1.03, 0.03, fm, xc, y, -2.85); break;
    case "panel": for (let i = 0; i < 3; i++) {
      const x = s * (X0 + 0.3 + (i + 0.5) * (W - 0.6) / 3);
      p.rb((W - 0.6) / 3 - 0.2, 1.1, 0.06, 0.05, fm, x, 0.0, z);
      for (const [dx, dy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.ball(0.05, tm, x + dx * ((W - 0.6) / 6 - 0.22), dy * 0.44, z + 0.04, 0.6, 8);
    } break;
    case "drawers": for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const x = s * (X0 + 0.3 + (i + 0.5) * (W - 0.6) / 4), y = -0.33 + j * 0.66;
      p.rb((W - 0.6) / 4 - 0.14, 0.54, 0.06, 0.05, fm, x, y, z);
      p.ball(0.06, tm, x, y, z + 0.06, 0.7, 10);
    } break;
    case "stripes": for (let i = 0; i < 12; i++) if (i % 2 === 0) p.rb((W - 0.4) / 12, 1.5, 0.04, 0.02, fm, s * (X0 + 0.2 + (i + 0.5) * (W - 0.4) / 12), 0.05, z - 0.01); break;
    case "tiles": for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) p.rb((W - 0.5) / 8 - 0.07, 0.42, 0.04, 0.03, fm, s * (X0 + 0.25 + (i + 0.5) * (W - 0.5) / 8), -0.45 + j * 0.47, z - 0.01); break;
    case "logs": for (let j = 0; j < 3; j++) {
      p.rod(0.24, W - 0.25, fm, xc, -0.5 + j * 0.48, -2.22, 16);
      for (const e of [-1, 1]) p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), paint(shade(L.fb, 1.35)), xc + e * (W - 0.25) / 2, -0.5 + j * 0.48, -2.22, 0, 0, Math.PI / 2);
    } break;
  }
}

function stallBody(p: Pieces, s: number, L: ShopLook, slots: Slot[]) {
  const xc = s * XC, post = paint(L.post, L.metal);
  for (const x of [X0, X1]) for (const z of [ZF, ZB]) {
    if (L.round) p.add(new THREE.CylinderGeometry(0.1, 0.1, 5.5, 12), post, s * x, 1.95, z);
    else p.rb(0.2, 5.5, 0.2, 0.06, post, s * x, 1.95, z);
  }
  // upper shelf on three brackets; the counter (its top is the lower shelf)
  const sh = paint(L.shelf, L.metal);
  p.rb(W - 0.25, 0.12, 0.72, 0.04, sh, xc, 2.69, -2.95);
  for (const x of [X0 + 1.4, XC, X1 - 1.4]) p.rb(0.1, 0.3, 0.5, 0.03, sh, s * x, 2.48, -3.05);
  p.rb(W - 0.3, 1.62, 1.0, 0.05, paint(L.counter), xc, 0.05, -2.85);
  p.rb(W - 0.05, 0.12, 1.16, 0.04, sh, xc, 0.92, -2.82);
  const xs = [3.15, 4.8, 6.5, 8.2, 9.85].map((x) => s * x);
  for (const x of xs) slots.push({ x, y: 2.75, z: -2.92 });
  for (const x of xs) slots.push({ x, y: 0.98, z: -2.9 });
}

/** A set built in small steps (each yield is a good place to wait for the next frame): about 2 ms each on a
 *  slow phone instead of 30-50 ms in one go. `buildShop` runs it all at once. */
export function* shopSteps(L: ShopLook): Generator<void, BuiltSet> {
  const p = new Pieces(), slots: Slot[] = [];
  for (const s of [-1, 1]) { // slots: the left stall's ten, then the right one's
    stallBody(p, s, L, slots); yield;
    front(p, s, L); yield;
    roof(p, s, L.roof); yield;
    hang(p, s, L.hang); yield;
  }
  const group = new THREE.Group();
  for (const mesh of p.merged()) { group.add(mesh); yield; }
  return {
    group, slots,
    dispose() { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); group.removeFromParent(); },
  };
}
export function buildShop(L: ShopLook): BuiltSet {
  const it = shopSteps(L);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
