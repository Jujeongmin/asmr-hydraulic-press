// Zone 33: Dress Up. Accessories crack, shoes and bags squash.
// Everything is posed the way it sits on a shop counter: sunglasses open, the watch buckled into a loop,
// the lipstick wound up beside its cap, the jewellery box open and overflowing.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, gloss, gold, silver, glassShell, glassCore, gem, taper, taperTube,
  pillowCyl, eyesAt, canvasTex, dustTex, diamondTex, labelTex, type Builder,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Move a loose geometry into place (rotate, then translate) before it is merged with others. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Round cord through the given points with rounded ends. `r` may change along the length (t = 0..1). */
function rope(pts: number[][], r: number | ((t: number) => number), tub = 64, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const rr = typeof r === "number" ? () => r : r, e = Math.min(0.2, rr(0) / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, rr(t) * cap);
  }, tub, rad);
}
/** Closed loop of cord through the given points (padded collars, rims). */
const ringTube = (pts: number[][], r: number, tub = 48, rad = 8) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)), true), tub, r, rad, true);
/** Stretch the texture once over the front of a flat extruded shape (extrusions come with raw x/y as uv). */
function fitUV<T extends THREE.BufferGeometry>(geo: T): T {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  uv.needsUpdate = true;
  return geo;
}
/** Thin curved sheet with a little thickness: f(u, v) is the top surface, the underside sits `thick` below it. Use a double-sided material. */
function slab(nu: number, nv: number, f: (u: number, v: number) => number[], thick: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = nv + 1;
  for (const dy of [0, thick]) {
    const base = pos.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [x, y, z] = f(i / nu, j / nv); pos.push(x, y - dy, z); uv.push(i / nu, j / nv); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const wall = (line: number[][]) => { // the cut edge, with its own corners so it shades as an edge
    const base = pos.length / 3;
    line.forEach(([x, y, z], k) => { pos.push(x, y, z, x, y - thick, z); uv.push(k / (line.length - 1), 1, k / (line.length - 1), 1); });
    for (let k = 0; k < line.length - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  };
  const row = (n: number, at: (k: number) => number[]) => Array.from({ length: n + 1 }, (_, k) => at(k / n));
  wall(row(nu, (u) => f(u, 0))); wall(row(nu, (u) => f(u, 1))); wall(row(nv, (v) => f(0, v))); wall(row(nv, (v) => f(1, v)));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Turn a point (and its outward direction) built inside a turned child group into the item's own space, for eyesAt. */
function eyeSpot(p: THREE.Vector3, n: THREE.Vector3, ry: number, off: THREE.Vector3) {
  const q = p.clone().applyAxisAngle(UP, ry).add(off), m = n.clone().normalize().applyAxisAngle(UP, ry);
  return [q.x, q.y, q.z, m.x, m.y, m.z];
}
const leatherMat = (key: string, base: string, dark: string, light: string, extra: Record<string, unknown> = {}) =>
  M(key, { map: dustTex(key + "Tex", base, [dark, light], 2600), roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4, ...extra }, Phys);
/** Pearl: warm cream with a pink-green shimmer, a little self-light so it does not wash out under the studio lamps. */
const pearlMat = () => M("fashionPearl", { color: 0xdacabd, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.6, sheenColor: 0xffb7d0, sheenRoughness: 0.3,
  iridescence: 0.6, iridescenceIOR: 1.5, emissive: 0x4a3a3a, emissiveIntensity: 0.12 }, Phys);
/** Pearls strung along a path, each touching the next; `size(t)` lets them grow toward the middle of the strand. */
function strand(pts: number[][], size: (t: number) => number, seg = 16) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z))), L = curve.getLength(), parts: THREE.BufferGeometry[] = [], at: THREE.Vector3[] = [];
  let s = size(0);
  while (s < L - size(1) * 0.5) {
    const r = size(s / L), p = curve.getPointAt(Math.min(1, s / L)); if (p.y < r) p.y = r; // never sinks into the plate
    parts.push(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).translate(p.x, p.y, p.z)); at.push(p);
    s += r + size(Math.min(1, (s + 2 * r) / L)) * 1.0;
  }
  return { geo: mergeGeometries(parts), at };
}

/** Turn a loose geometry built along +y so it points along `dir`, then move it to `p` (before it is merged with others). */
function aim<T extends THREE.BufferGeometry>(geo: T, p: THREE.Vector3, dir: THREE.Vector3): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), V3(1, 1, 1)));
  return geo;
}

// pearl necklace: the strand is laid out once (plain numbers, no GPU resources) and reused by every spawn
type Bead = { x: number; y: number; z: number; r: number };
const NK_A = 0.5, NK_B = 0.32, NK_Z = -0.075, NK_RB = 0.04, NK_RF = 0.066, NK_ROW = NK_RB + 0.003;
/** Graduated pearls: small at the back, large at the front centre. */
const pearlSize = (z: number) => NK_RB + (NK_RF - NK_RB) * Math.pow(Math.max(0, Math.min(1, (z - NK_Z) / NK_B / 2 + 0.5)), 1.6);
/**
 * The string seen from above, as a fine polyline measured by length. It leaves the clasp on the right, runs once round the oval,
 * and the spare length is folded along the back: out along the outside, then home again on top of the two rows, down to the clasp.
 */
function necklacePath(turn: number) {
  const pts: number[][] = [], rad = Math.PI / 180;
  const at = (deg: number, o: number) => { const c = Math.cos(deg * rad), s = Math.sin(deg * rad), n = Math.hypot(NK_B * c, NK_A * s); return [NK_A * c + (o * NK_B * c) / n, NK_Z + NK_B * s + (o * NK_A * s) / n]; };
  const fold = (deg: number, dir: number, from: number, to: number) => { // half circle from one row to another, bulging along the oval
    const c = Math.cos(deg * rad), s = Math.sin(deg * rad), n = Math.hypot(NK_A * s, NK_B * c), R = Math.abs(to - from) / 2;
    for (let i = 1; i < 12; i++) { const f = (i / 12) * Math.PI, [x, z] = at(deg, (from + to) / 2 - (Math.cos(f) * (to - from)) / 2); pts.push([x - (NK_A * s / n) * dir * Math.sin(f) * R, z + (NK_B * c / n) * dir * Math.sin(f) * R]); }
  };
  for (let d = 0; d <= 300; d++) pts.push(at(d, 0));
  fold(300, 1, 0, 2 * NK_ROW);
  for (let d = 300; d >= turn; d--) pts.push(at(d, 2 * NK_ROW));
  fold(turn, -1, 2 * NK_ROW, 0);
  for (let d = turn; d <= 322; d++) pts.push(at(d, NK_ROW * sstep(turn, turn + 14, d) * (1 - sstep(300, 318, d))));
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { length: len[len.length - 1], at(s: number) {
    let lo = 0, hi = len.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
    const f = Math.max(0, Math.min(1, (s - len[lo]) / (len[hi] - len[lo] || 1)));
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
  } };
}
/** Drop the pearls one after another along the path: each touches the one before and rests on the plate or on pearls laid earlier. */
function layNecklace(s0: number, turn: number, stop = 1) {
  const path = necklacePath(turn), end = path.length * stop, beads: Bead[] = [], spacers: number[][] = [];
  const at = (s: number): Bead => {
    const [x, z] = path.at(s), r = pearlSize(z); let y = r;
    for (let j = 0; j < beads.length - 1; j++) { // the pearl just before is a neighbour on the string, not a support
      const q = beads[j], d2 = (x - q.x) ** 2 + (z - q.z) ** 2, R = r + q.r - 0.004;
      if (d2 < R * R) y = Math.max(y, q.y + Math.sqrt(R * R - d2));
    }
    return { x, y, z, r };
  };
  const front = (b: Bead) => b.z > NK_Z + NK_B * 0.3; // gold spacers sit between the pearls of the front arc
  beads.push(at(s0));
  for (let s = s0; ;) {
    const prev = beads[beads.length - 1];
    const over = (ss: number) => { const b = at(ss); return Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z) - prev.r - b.r - (front(prev) && front(b) ? 0.03 : 0.002); };
    let lo = s, hi = s;
    do { lo = hi; hi += 0.01; } while (hi <= end && over(hi) < 0);
    if (hi > end) break;
    for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (over(mid) < 0) lo = mid; else hi = mid; }
    const b = at(hi);
    if (front(prev) && front(b)) { const f = (prev.r + 0.015) / (prev.r + b.r + 0.03); spacers.push([prev.x + (b.x - prev.x) * f, prev.y + (b.y - prev.y) * f, prev.z + (b.z - prev.z) * f, b.x - prev.x, b.y - prev.y, b.z - prev.z]); }
    beads.push(b); s = hi;
  }
  return { beads, spacers };
}
let necklace: (ReturnType<typeof layNecklace> & { mid: number }) | null = null;
/** Pick the start so that a gap of the front arc falls dead centre (the pendant hangs there), then size the fold so both ends meet at the clasp. */
function fitNecklace() {
  if (necklace) return necklace;
  const centre = (n: { spacers: number[][] }) => n.spacers.reduce((best, s, i) => (Math.abs(s[0]) < Math.abs(n.spacers[best][0]) ? i : best), 0);
  let s0 = 0, off = 1e9;
  for (let i = 0; i < 40; i++) { const n = layNecklace(i * 0.003, 248, 0.4), e = Math.abs(n.spacers[centre(n)][0]); if (e < off) { off = e; s0 = i * 0.003; } }
  let fit = layNecklace(s0, 248), miss = 1e9;
  for (let turn = 236; turn <= 262; turn++) {
    const n = layNecklace(s0, turn), a = n.beads[0], b = n.beads[n.beads.length - 1];
    const e = Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - a.r - b.r - 0.15);
    if (e < miss) { miss = e; fit = n; }
  }
  return (necklace = { ...fit, mid: centre(fit) });
}

// sneakers
const SHOE_L = 0.82;
/** Half the width of the shoe at t (0 = back of the heel, 1 = tip of the toe): round heel, slim waist, wide ball, round toe. */
const shoeHW = (t: number) => {
  const base = 0.128 + 0.047 * sstep(0.35, 0.72, t) - 0.01 * Math.sin(Math.PI * Math.min(1, t / 0.5));
  const heel = t < 0.14 ? Math.sqrt(Math.max(0, 1 - ((0.14 - t) / 0.14) ** 2)) : 1;
  const toe = t > 0.78 ? Math.sqrt(Math.max(0, 1 - ((t - 0.78) / 0.22) ** 2)) : 1;
  return base * heel * toe;
};
/** Height of the upper above the sole: level round the ankle, sloping down under the laces to a low toe box. */
const shoeH = (t: number) => {
  const h = 0.32 + (0.135 - 0.32) * sstep(0.34, 0.8, t);
  return h * (t > 0.86 ? 0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1);
};
/** Skin of the shoe between t0 and t1: an arch over the foot from one edge of the sole to the other. */
function shoeLoft(t0: number, t1: number, grow = 0, nt = 44, na = 22) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = na + 1;
  for (let i = 0; i <= nt; i++) {
    const t = t0 + ((t1 - t0) * i) / nt, w = shoeHW(t) + grow, h = shoeH(t) + grow;
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      pos.push((t - 0.5) * SHOE_L, h * Math.pow(s, 0.6), w * Math.sign(c) * Math.pow(Math.abs(c), 0.55));
      uv.push(t * 14, (j / na) * 7);
    }
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Footprint of the sole, `grow` wider than the foot all round. */
function soleShape(grow: number) {
  const top: THREE.Vector2[] = [], bot: THREE.Vector2[] = [];
  for (let i = 0; i <= 44; i++) { const t = i / 44, w = shoeHW(t) * 1.05 + grow, px = (t - 0.5) * (SHOE_L + 2 * grow); top.push(V2(px, w)); bot.unshift(V2(px, -w)); }
  return new THREE.Shape([...top, ...bot]);
}

// sunglasses
/** Outline of one lens: a rounded rectangle that narrows a little toward the bottom, centred on the origin. */
function lensOutline(w: number, h: number, n = 56) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 0.6), y = Math.sign(s) * Math.pow(Math.abs(s), 0.6);
    pts.push(V2(x * (w / 2) * (1 - 0.07 * (1 - y)), y * (h / 2)));
  }
  return pts;
}

export const fashion: Record<string, Builder> = {
  // Chunky sunglasses standing open on the plate: bright yellow frame, dark mirrored lenses (the googly eyes sit on the lenses).
  sunglasses(g) {
    const k = 1, root = sub(g, 0, 0, 0.06); root.scale.setScalar(k);
    g.rotation.y = 0.3; // turned a little, so the arms show
    const frameM = gloss("fashionShadeFrame", 0xffb400, 0.2, { emissive: 0x7a3c00, emissiveIntensity: 0.35 });
    const lensTex = canvasTex("fashionShadeLensTex", 128, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#14183c"); gr.addColorStop(0.55, "#3b2a80"); gr.addColorStop(1, "#c93f95");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.2; c.fillStyle = "#ffffff"; // a glint running across
      c.beginPath(); c.moveTo(w * 0.08, h * 0.6); c.lineTo(w * 0.45, 0); c.lineTo(w * 0.72, 0); c.lineTo(w * 0.2, h * 0.8); c.closePath(); c.fill();
      c.globalAlpha = 1;
    });
    const lensM = M("fashionShadeLens", { map: lensTex, roughness: 0.08, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveMap: lensTex, emissiveIntensity: 0.22 }, Phys);
    const tilt = 0.14, cy = 0.213, lx = 0.265;
    const front = sub(root, 0, 0, 0.32); front.rotation.x = -tilt;
    for (const s of [-1, 1]) {
      const rim = new THREE.Shape(lensOutline(0.44, 0.37)); rim.holes.push(new THREE.Path(lensOutline(0.345, 0.275)));
      const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 3 }); rg.translate(0, 0, -0.025);
      add(front, rg, frameM, s * lx, cy, 0);
      const lg = fitUV(new THREE.ExtrudeGeometry(new THREE.Shape(lensOutline(0.36, 0.29)), { depth: 0.016, bevelEnabled: false })); lg.translate(0, 0, -0.008);
      add(front, lg, lensM, s * lx, cy, 0);
      RB(front, 0.08, 0.125, 0.09, 0.028, frameM, s * 0.487, cy + 0.1, -0.03);            // the hinge block at the corner
      add(front, mergeGeometries([new THREE.SphereGeometry(0.015, 10, 8).translate(s * 0.452, cy + 0.125, 0.036), new THREE.SphereGeometry(0.015, 10, 8).translate(s * 0.452, cy + 0.085, 0.036)]), silver()); // rivets
      // the arm: back from the hinge, then down behind the ear to rest on the plate
      add(root, rope([[s * 0.49, 0.315, 0.25], [s * 0.495, 0.315, 0.02], [s * 0.487, 0.31, -0.2], [s * 0.478, 0.22, -0.36], [s * 0.472, 0.04, -0.44]],
        (t) => 0.037 - 0.012 * sstep(0, 0.6, t) + 0.01 * sstep(0.8, 1, t), 56, 10), frameM);
    }
    add(front, rope([[-0.085, cy + 0.045, 0], [-0.04, cy + 0.095, 0.01], [0.04, cy + 0.095, 0.01], [0.085, cy + 0.045, 0]], 0.03, 24, 10), frameM); // bridge
    const ey = k * ((cy + 0.004) * Math.cos(tilt) + 0.012 * Math.sin(tilt)), ez = 0.06 + k * (0.32 - (cy + 0.004) * Math.sin(tilt) + 0.012 * Math.cos(tilt));
    eyesAt(g, 0.086, [[-lx * k, ey, ez, 0, Math.sin(tilt), Math.cos(tilt)], [lx * k, ey, ez, 0, Math.sin(tilt), Math.cos(tilt)]]);
  },
  // Wristwatch buckled into a loop and stood up like on a display: tan leather strap, gold case, deep blue dial.
  // The hands droop to twenty past eight under the googly eyes.
  wristwatch(g) {
    const A = 0.4, Bv = 0.52, cy = 0.495, th = 0.05, W = 0.36;
    const loop = (a: number, b: number, floor: number) => Array.from({ length: 80 }, (_, i) => { const t = (i / 80) * TAU; return V2(a * Math.cos(t), Math.max(floor, cy + b * Math.sin(t))); });
    const band = new THREE.Shape(loop(A, Bv, 0.012)); band.holes.push(new THREE.Path(loop(A - th, Bv - th, th)));
    const sg = new THREE.ExtrudeGeometry(band, { depth: W, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 2 });
    sg.translate(0, 0, -W / 2); sg.rotateY(-Math.PI / 2); // the loop now stands across the plate: front of the loop at +z
    const strapM = M("fashionWatchStrap", { color: 0xb5601f, roughness: 0.6, sheen: 0.5, sheenColor: 0xffc890, sheenRoughness: 0.5, emissive: 0x3a1800, emissiveIntensity: 0.3 }, Phys);
    add(g, sg, strapM);
    // cream stitching along both edges, punched holes on the strap below the case
    const seam = new THREE.Shape(loop(A + 0.017, Bv + 0.017, 0)); seam.holes.push(new THREE.Path(loop(A + 0.004, Bv + 0.004, 0)));
    add(g, mergeGeometries([-1, 1].map((s) => new THREE.ExtrudeGeometry(seam, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007).rotateY(-Math.PI / 2).translate(s * (W / 2 - 0.035), 0, 0))), M("fashionWatchStitch", { color: 0xffe9c4, roughness: 0.7 }));
    add(g, mergeGeometries([-0.52, -0.68, -0.84].map((t) => new THREE.SphereGeometry(0.022, 10, 8).scale(1, 1, 1).translate(0, cy + (Bv + 0.012) * Math.sin(t), (A + 0.012) * Math.cos(t)))), M("fashionWatchHole", { color: 0x4a2408, roughness: 0.9 }));
    const au = gold();
    // buckle and keeper at the back of the loop
    add(g, new THREE.TorusGeometry(0.21, 0.022, 8, 4).rotateZ(Math.PI / 4), au, 0, cy - 0.05, -A - 0.012).scale.set(1, 0.5, 1);
    RB(g, W + 0.07, 0.06, 0.03, 0.012, strapM, 0, cy + 0.2, -A * 0.9 - 0.012);
    // the case, facing forward and a little up
    const a0 = 0.13, tilt = 0.14, fs = 0.8;
    const face = sub(g, 0, cy + Bv * Math.sin(a0), A * Math.cos(a0) - 0.012); face.rotation.x = -tilt; face.scale.setScalar(fs);
    const caseGeo = new THREE.LatheGeometry([[0, -0.03], [0.29, -0.03], [0.332, -0.01], [0.345, 0.03], [0.345, 0.075], [0.328, 0.11], [0.305, 0.122], [0.288, 0.116], [0.283, 0.098], [0, 0.098]].map(([x, y]) => V2(x, y)), 56);
    caseGeo.rotateX(Math.PI / 2);
    add(face, caseGeo, au);
    const dial = canvasTex("fashionWatchDial", 256, 256, (c, w) => {
      const gr = c.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2);
      gr.addColorStop(0, "#2c4cb0"); gr.addColorStop(1, "#131d55");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.translate(w / 2, w / 2);
      for (let i = 0; i < 60; i++) {
        const big = i % 5 === 0, quarter = i % 15 === 0, len = quarter ? 30 : big ? 20 : 8, wd = quarter ? 10 : big ? 6 : 2;
        c.save(); c.rotate((i / 60) * TAU); c.fillStyle = big ? "#ffd766" : "#a9baf0"; c.fillRect(-wd / 2, -w * 0.47, wd, len); c.restore();
      }
    });
    add(face, new THREE.CircleGeometry(0.284, 56), M("fashionWatchFace", { map: dial, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveMap: dial, emissiveIntensity: 0.25 }, Phys), 0, 0, 0.1);
    const handM = M("fashionWatchHand", { color: 0xfff1cc, roughness: 0.3, emissive: 0x8a7440, emissiveIntensity: 0.6 });
    for (const [len, wd, ang] of [[0.13, 0.034, 2.094], [0.2, 0.024, -2.094]]) {
      const h = sub(face, 0, 0, 0.106); h.rotation.z = ang;
      RB(h, wd, len, 0.01, 0.005, handM, 0, len / 2 - 0.02, 0, 2);
    }
    S(face, 0.026, au, 0, 0, 0.11, 1, 1, 0.5, 14, 10);
    const crown = C(face, 0.05, 0.05, 0.07, au, 0.375, 0, 0.045, 14); crown.rotation.z = Math.PI / 2;
    add(face, mergeGeometries([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => new RoundedBoxGeometry(0.075, 0.15, 0.075, 3, 0.025).translate(sx * 0.165, sy * 0.33, 0.0))), au); // lugs
    const n = [0, Math.sin(tilt), Math.cos(tilt)];
    const spot = (x: number) => { const p = V3(x, 0.092, 0.104).multiplyScalar(fs).applyAxisAngle(V3(1, 0, 0), -tilt).add(face.position); return [p.x, p.y, p.z, ...n]; };
    eyesAt(g, 0.07, [spot(-0.115), spot(0.115)]);
  },
  // Perfume: a heavy pink glass bottle full of scent, gold collar, and an old-fashioned squeeze bulb with a tassel.
  perfume(g) {
    const b = sub(g, -0.09, 0, 0);
    const glass = glassShell("fashionPerfumeGlass", 0xffb9d6, 0.36), juice = glassCore("fashionPerfumeJuice", 0xff4f9a), au = gold();
    const inner = taper(new RoundedBoxGeometry(0.5, 0.39, 0.19, 4, 0.07), 0.9); inner.translate(0, 0.265, 0);
    add(b, inner, juice);
    const outer = taper(new RoundedBoxGeometry(0.64, 0.56, 0.31, 5, 0.1), 0.86); outer.translate(0, 0.28, 0);
    add(b, outer, glass);
    // neck, collar and spray head
    lathe(b, [[0, 0.54], [0.15, 0.54], [0.16, 0.56], [0.15, 0.585], [0.1, 0.6], [0.095, 0.66], [0.11, 0.665], [0.11, 0.69], [0.085, 0.695], [0.085, 0.77], [0.07, 0.79], [0, 0.79]], au, 32);
    const nozzle = C(b, 0.018, 0.03, 0.1, au, -0.12, 0.735, 0, 12); nozzle.rotation.z = Math.PI / 2;
    // hose and squeeze bulb, hanging by the shoulder of the bottle
    const net = diamondTex("fashionPerfumeNet", "#e0306f", "#ff86b4");
    const bulbM = M("fashionPerfumeBulb", { map: net, roughness: 0.75, sheen: 0.6, sheenColor: 0xffc0d8, emissive: 0x500a22, emissiveIntensity: 0.35 }, Phys);
    const cordM = M("fashionPerfumeCord", { color: 0xd92a6a, roughness: 0.7, emissive: 0x500a22, emissiveIntensity: 0.3 });
    add(b, rope([[0.06, 0.735, 0], [0.2, 0.775, 0.015], [0.33, 0.72, 0.035], [0.405, 0.6, 0.05], [0.415, 0.52, 0.05]], 0.024, 40, 10), cordM);
    S(b, 0.118, bulbM, 0.42, 0.43, 0.05, 1, 1.16, 1, 28, 20);
    C(b, 0.045, 0.05, 0.03, au, 0.415, 0.555, 0.05, 20);
    S(b, 0.03, au, 0.42, 0.285, 0.05, 1, 1, 1, 14, 10);
    C(b, 0.022, 0.05, 0.16, cordM, 0.42, 0.185, 0.05, 16);   // tassel
    C(b, 0.03, 0.03, 0.022, au, 0.42, 0.25, 0.05, 16);
    // little paper label low on the front, under the eyes
    const zf = (y: number) => 0.155 * (1 - 0.14 * (y / 0.56));
    RB(b, 0.3, 0.115, 0.012, 0.006, au, 0, 0.15, zf(0.15) + 0.002, 2);
    add(b, new THREE.PlaneGeometry(0.265, 0.082), M("fashionPerfumeLabel", { map: labelTex("fashionPerfumeLabelTex", "ROSE", "#fff3e6", "#c2255c", "#f2a1bf"), roughness: 0.6 }), 0, 0.15, zf(0.15) + 0.0098);
    eyesAt(g, 0.082, [[-0.2, 0.37, zf(0.37) + 0.004, 0, 0.08, 1], [0.02, 0.37, zf(0.37) + 0.004, 0, 0.08, 1]]);
  },
  // Lipstick wound all the way up: glossy black case with gold bands, gold sleeve, a slanted red bullet. The cap lies beside it.
  lipstick(g) {
    const black = gloss("fashionLipCase", 0x231f2e, 0.16, { emissive: 0x0c0a14, emissiveIntensity: 0.5 }), au = gold();
    const red = gloss("fashionLipRed", 0xdc1040, 0.3, { emissive: 0x6a0018, emissiveIntensity: 0.45 });
    const tx = -0.27, t = sub(g, tx, 0, 0);
    add(t, pillowCyl(0.17, 0.42, 0.03, 0), black);
    C(t, 0.175, 0.175, 0.045, au, 0, 0.05, 0, 40); C(t, 0.175, 0.175, 0.03, au, 0, 0.4, 0, 40);
    lathe(t, [[0, 0.41], [0.14, 0.41], [0.14, 0.6], [0.146, 0.605], [0.146, 0.635], [0.12, 0.64], [0, 0.64]], au, 40);
    // the bullet: a rounded stick whose top is sliced at a slant
    const bullet = pillowCyl(0.112, 0.36, 0.04, 0, 44); bullet.rotateY(Math.PI);
    const pos = bullet.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setY(i, y - sstep(0.1, 0.36, y) * 0.17 * (pos.getX(i) / 0.112 + 1) * 0.5); }
    bullet.computeVertexNormals();
    add(t, bullet, red, 0, 0.62, 0);
    // the cap, on its side
    const cap = sub(g, 0.22, 0.186, 0.1); cap.rotation.set(0, 0.55, Math.PI / 2);
    add(cap, pillowCyl(0.186, 0.44, 0.035, 0), black, 0, -0.22, 0);
    C(cap, 0.19, 0.19, 0.04, au, 0, 0.2, 0, 40);
    add(cap, new THREE.CircleGeometry(0.155, 32), M("fashionLipInside", { color: 0x120f18, roughness: 0.8 }), 0, 0.2215, 0).rotation.x = -Math.PI / 2;
    const a = 0.46, ex = Math.sin(a) * 0.171, ez = Math.cos(a) * 0.171;
    eyesAt(g, 0.068, [[tx - ex, 0.24, ez, -Math.sin(a), 0, Math.cos(a)], [tx + ex, 0.24, ez, Math.sin(a), 0, Math.cos(a)]]);
  },
  // A pair of red canvas sneakers: white rubber sole and toe cap, white laces tied in a bow, padded collar.
  sneakers(g) {
    const weave = canvasTex("fashionCanvasTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#d81f2c"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 4) { c.fillStyle = "rgba(255,190,170,0.16)"; c.fillRect(i, 0, 1, h); c.fillStyle = "rgba(90,0,10,0.2)"; c.fillRect(0, i + 2, w, 1); }
    });
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    const canvasM = M("fashionCanvas", { map: weave, roughness: 0.85, emissive: 0x4a0408, emissiveIntensity: 0.35 });
    const rubber = gloss("fashionRubber", 0xf7f3ea, 0.4, { clearcoat: 0.4 });
    const stripeM = M("fashionSoleStripe", { color: 0x1c2f78, roughness: 0.5 });
    const laceM = M("fashionLace", { color: 0xfbf8f0, roughness: 0.8 });
    const darkM = M("fashionShoeInside", { color: 0x2a1a22, roughness: 0.9 });
    const y0 = 0.09, x = (t: number) => (t - 0.5) * SHOE_L, eyes: number[][] = [];
    const one = (px: number, pz: number, ry: number, withEyes: boolean) => {
      const s = sub(g, px, 0, pz); s.rotation.y = ry;
      const sole = new THREE.ExtrudeGeometry(soleShape(0.014), { depth: 0.075, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
      sole.rotateX(-Math.PI / 2); add(s, sole, rubber, 0, 0.012, 0);
      const stripe = new THREE.ExtrudeGeometry(soleShape(0.027), { depth: 0.014, bevelEnabled: false });
      stripe.rotateX(-Math.PI / 2); add(s, stripe, stripeM, 0, 0.05, 0);
      add(s, shoeLoft(0, 1), canvasM, 0, y0, 0);
      add(s, shoeLoft(0.8, 1, 0.007, 14), rubber, 0, y0, 0);                                  // toe cap
      // the opening: padded collar round a dark inside, tongue standing at the front of it
      const cx = x(0.2), top = y0 + shoeH(0.2);
      add(s, ringTube(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [cx + Math.cos(a) * 0.132, top - 0.004, Math.sin(a) * 0.082]; }), 0.03), canvasM);
      const hole = add(s, new THREE.CircleGeometry(1, 32), darkM, cx, top + 0.008, 0); hole.rotation.x = -Math.PI / 2; hole.scale.set(0.125, 0.074, 1);
      RB(s, 0.15, 0.05, 0.14, 0.025, canvasM, x(0.37) + 0.01, y0 + 0.365, 0).rotation.z = 2.0;
      // laces: crossed pairs down the front, a bow at the top
      const lace: THREE.BufferGeometry[] = [];
      for (const t of [0.44, 0.5, 0.56, 0.62, 0.68]) for (const k of [-1, 1]) {
        lace.push(new THREE.CylinderGeometry(0.014, 0.014, shoeHW(t) * 1.05, 8).rotateX(Math.PI / 2).rotateY(k * 0.45).translate(x(t), y0 + shoeH(t) + 0.006, 0));
      }
      const by = y0 + shoeH(0.41) + 0.03, bx = x(0.41);
      for (const k of [-1, 1]) {
        lace.push(place(new THREE.TorusGeometry(0.04, 0.012, 6, 16), bx, by + 0.012, k * 0.05, Math.PI / 2 - 0.5, 0, 0).scale(1, 1, 1.25));
        lace.push(place(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), bx + 0.035, by - 0.02, k * 0.075, 0.9 * k, 0, 0.5));
      }
      lace.push(new THREE.SphereGeometry(0.022, 10, 8).translate(bx, by, 0));
      add(s, mergeGeometries(lace), laceM);
      // metal air holes low on the side, a pull loop at the heel
      const side = (t: number, yr: number) => { const sn = Math.pow(yr / shoeH(t), 1 / 0.6); return shoeHW(t) * Math.pow(Math.sqrt(Math.max(0, 1 - sn * sn)), 0.55); };
      const vents: THREE.BufferGeometry[] = [];
      for (const t of [0.55, 0.61]) for (const k of [-1, 1]) vents.push(place(new THREE.TorusGeometry(0.013, 0.006, 6, 12), x(t), y0 + 0.055, k * (side(t, 0.055) + 0.002), 0, 0, 0));
      add(s, mergeGeometries(vents), silver());
      add(s, new THREE.TorusGeometry(0.03, 0.011, 6, 14), laceM, x(0.035), top + 0.02, 0);
      if (withEyes) for (const t of [0.23, 0.41]) eyes.push(eyeSpot(V3(x(t), y0 + 0.185, side(t, 0.185) + 0.003), V3(0, 0.3, 1), ry, V3(px, 0, pz)));
    };
    one(-0.09, 0.19, -0.1, true);
    one(0.1, -0.19, 0.16, false); // the other one stands just behind, its toe showing past the first
    eyesAt(g, 0.075, eyes);
  },
  // Structured leather handbag in emerald green: flap with cream piping and a gold turn-lock, one arched handle on gold rings, a tassel charm.
  handbag(g) {
    const leather = leatherMat("fashionBagLeather", "#0f9c6d", "#0a7a54", "#35bd8d", { emissive: 0x03301f, emissiveIntensity: 0.4 });
    const dark = leatherMat("fashionBagDark", "#0a7550", "#075a3d", "#1f9a70", { emissive: 0x03301f, emissiveIntensity: 0.3 });
    const cream = M("fashionBagPiping", { color: 0xfff0cf, roughness: 0.6 }), au = gold();
    const W = 0.92, H = 0.58, D = 0.37, k = (y: number) => 1 - 0.16 * (y / H); // the bag narrows toward the top
    const body = taper(new RoundedBoxGeometry(W, H, D, 5, 0.075), 0.84); body.translate(0, H / 2, 0);
    add(g, body, leather);
    const fy = 0.295, fh = 0.315, fw = W * k(fy) + 0.036, fd = D * k(fy) + 0.036, ft = (W * k(fy + fh) + 0.036) / fw;
    const flap = taper(new RoundedBoxGeometry(fw, fh, fd, 5, 0.065), ft); flap.translate(0, fy + fh / 2, 0);
    add(g, flap, dark);
    add(g, new RoundedBoxGeometry(fw + 0.006, 0.02, fd + 0.006, 3, 0.01), cream, 0, fy + 0.004, 0);          // piping along the edge of the flap
    // tab and turn-lock
    const zf = fd / 2;
    RB(g, 0.15, 0.2, 0.03, 0.015, dark, 0, 0.275, zf + 0.004, 3);
    RB(g, 0.1, 0.075, 0.02, 0.01, au, 0, 0.225, zf + 0.022, 3);
    RB(g, 0.022, 0.05, 0.02, 0.008, au, 0, 0.225, zf + 0.036, 2);
    // handle: an arch of rolled leather on two gold rings
    const hr = 0.25, hy = fy + fh;
    const handle = add(g, new THREE.TorusGeometry(hr, 0.033, 12, 44, Math.PI), dark, 0, hy + 0.045, -0.01); handle.scale.set(1, 1.2, 1); handle.rotation.x = -0.1;
    for (const s of [-1, 1]) {
      add(g, new THREE.TorusGeometry(0.045, 0.013, 8, 20), au, s * hr, hy + 0.04, -0.01).rotation.y = Math.PI / 2;
      RB(g, 0.075, 0.03, 0.11, 0.012, dark, s * hr, hy + 0.004, -0.01, 2);
    }
    // tassel charm hanging from the left ring, down the front of the flap
    const tz = zf * ft + 0.03;
    add(g, rope([[-hr, hy + 0.03, 0.02], [-hr - 0.04, hy + 0.01, tz * 0.7], [-hr - 0.06, hy - 0.06, tz + 0.005], [-hr - 0.06, hy - 0.1, tz + 0.012]], 0.009, 20, 6), au);
    S(g, 0.028, au, -hr - 0.06, hy - 0.115, tz + 0.014, 1, 1, 1, 14, 10);
    C(g, 0.02, 0.042, 0.15, cream, -hr - 0.06, hy - 0.2, tz + 0.02, 16);
    const ez = (fd / 2) * (1 + (ft - 1) * 0.52) + 0.004;
    eyesAt(g, 0.085, [[-0.14, fy + fh * 0.52, ez, 0, 0.12, 1], [0.14, fy + fh * 0.52, ez, 0, 0.12, 1]]);
  },
  // Baseball cap turned a little to the side: six blue panels with stitched seams and air holes, a button on top, a curved red brim.
  ballcap(g) {
    const ry = -0.5, CS = 1.12, off = V3(0.1, 0, -0.14), cap = sub(g, off.x, off.y, off.z); cap.rotation.y = ry; cap.scale.setScalar(CS);
    const RX = 0.43, RY = 0.425, RZ = 0.47;
    // the two front panels stand a little taller and straighter than the rest
    const crownPt = (ux: number, uy: number, uz: number) => { const f = Math.max(0, uz); return V3(ux * RX, uy * RY * (1 + 0.07 * f), uz * RZ * (1 + 0.06 * f * (1 - uy))); };
    const tex = canvasTex("fashionCapTex", 768, 256, (c, w, h) => {
      c.fillStyle = "#1668e0"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.1; c.fillStyle = i % 2 ? "#5aa0ff" : "#0c48a8"; c.fillRect(Math.random() * w, Math.random() * h, 3, 1); } // twill
      c.globalAlpha = 1;
      for (let s = 0; s < 6; s++) {
        const sx = ((0.25 + s / 6) % 1) * w;
        c.fillStyle = "#0b3f9a"; c.fillRect(sx - 2, 0, 4, h);
        c.fillStyle = "#9cc6ff"; for (let y = 4; y < h; y += 12) { c.fillRect(sx - 8, y, 2, 7); c.fillRect(sx + 6, y, 2, 7); }
        const ex = ((0.25 + (s + 0.5) / 6) % 1) * w; // an air hole in the middle of each panel
        c.fillStyle = "#9cc6ff"; c.beginPath(); c.arc(ex, h * 0.34, 8, 0, 7); c.fill();
        c.fillStyle = "#082a66"; c.beginPath(); c.arc(ex, h * 0.34, 4.5, 0, 7); c.fill();
      }
      c.fillStyle = "#0b3f9a"; c.fillRect(0, h - 12, w, 12);
    });
    const crown = new THREE.SphereGeometry(1, 56, 22, 0, TAU, 0, Math.PI / 2), pos = crown.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const p = crownPt(pos.getX(i), pos.getY(i), pos.getZ(i)); pos.setXYZ(i, p.x, p.y, p.z); }
    add(cap, crown, M("fashionCap", { map: tex, roughness: 0.8, emissive: 0x061f55, emissiveIntensity: 0.4, side: THREE.DoubleSide }));
    S(cap, 0.045, M("fashionCapButton", { color: 0xe3202e, roughness: 0.7, emissive: 0x4a0408, emissiveIntensity: 0.3 }), 0, RY * 1.0 + 0.004, 0, 1, 0.5, 1, 16, 10);
    // brim: arched across, resting on its two corners
    const brimTex = canvasTex("fashionCapBrimTex", 128, 64, (c, w, h) => {
      c.fillStyle = "#e3202e"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff8f8f"; for (const y of [0.3, 0.48, 0.66, 0.84]) for (let px = 0; px < w; px += 6) c.fillRect(px, y * h, 4, 1.5);
    });
    const fm = 1.27, thick = 0.022;
    const brim = slab(40, 10, (u, v) => {
      const a = (u * 2 - 1) * fm, ext = 0.36 * Math.pow(Math.cos((a * Math.PI) / 2 / fm), 0.45) * v;
      const px = RX * 0.965 * Math.sin(a) + Math.sin(a) * ext * 0.3, pz = RZ * 0.965 * Math.cos(a) + ext * (0.72 + 0.28 * Math.cos(a));
      return [px, 0.016 + thick + 0.06 * (1 - (px / RX) ** 2) - 0.022 * v, pz];
    }, thick);
    add(cap, brim, M("fashionCapBrim", { map: brimTex, roughness: 0.75, emissive: 0x4a0408, emissiveIntensity: 0.3, side: THREE.DoubleSide }));
    const spot = (ux: number) => { const uy = 0.5, uz = Math.sqrt(1 - ux * ux - uy * uy); return eyeSpot(crownPt(ux, uy, uz).multiplyScalar(CS), V3(ux / RX, uy / RY, uz / RZ), ry, off); };
    eyesAt(g, 0.095, [spot(-0.05), spot(0.48)]); // round toward the viewer: the cap is turned, the eyes are not
  },
  // A long pearl necklace laid down as a loop: graduated pearls with gold spacers round the front, a big drop pearl hanging at the
  // front centre, the spare length folded along the back, and a gold barrel clasp on the right where the two ends meet.
  pearls(g) {
    const nk = fitNecklace(), { beads, spacers } = nk, au = gold();
    const bail = V3(spacers[nk.mid][0], spacers[nk.mid][1], spacers[nk.mid][2]);
    const PR = 0.115, drop = V3(bail.x, PR, bail.z + 0.168), up = bail.clone().sub(drop).normalize();
    const pearl: THREE.BufferGeometry[] = beads.map((b) => new THREE.SphereGeometry(b.r, 20, 14).translate(b.x, b.y, b.z));
    pearl.push(new THREE.SphereGeometry(PR, 32, 22).translate(drop.x, drop.y, drop.z));
    add(g, mergeGeometries(pearl), pearlMat());
    // gold rondelles between the pearls of the front arc
    const metal: THREE.BufferGeometry[] = spacers.filter((_, i) => i !== nk.mid).map(([x, y, z, dx, dy, dz]) => aim(new THREE.SphereGeometry(0.036, 16, 10).scale(1, 0.33, 1), V3(x, y, z), V3(dx, dy, dz)));
    // pendant: a ring round the string, a bell cap with a rolled rim on the drop pearl
    metal.push(aim(new THREE.TorusGeometry(0.032, 0.011, 8, 20).rotateX(Math.PI / 2), bail, V3(1, 0, 0)));
    metal.push(aim(new THREE.CylinderGeometry(0.016, 0.06, 0.058, 24), drop.clone().addScaledVector(up, 0.123), up));
    metal.push(aim(new THREE.TorusGeometry(0.06, 0.009, 8, 24).rotateX(Math.PI / 2), drop.clone().addScaledVector(up, 0.097), up));
    // clasp between the two ends: a barrel with two bands on the last pearl, a ring on the first
    const a = beads[0], b = beads[beads.length - 1], A = V3(a.x, a.y, a.z), Z = V3(b.x, b.y, b.z), e = A.clone().sub(Z), gap = e.length() - a.r - b.r;
    e.y = 0; e.normalize();
    const len = Math.max(0.08, Math.min(0.13, gap - 0.05)), mid = Z.clone().addScaledVector(e, b.r + 0.008 + len / 2); mid.y = 0.043;
    metal.push(aim(new THREE.CapsuleGeometry(0.034, len - 0.068, 6, 18), mid, e));
    for (const s of [-1, 1]) metal.push(aim(new THREE.TorusGeometry(0.035, 0.007, 6, 20).rotateX(Math.PI / 2), mid.clone().addScaledVector(e, s * len * 0.2), e));
    const ring = A.clone().addScaledVector(e, -(a.r + 0.018)); ring.y = 0.03;
    metal.push(aim(new THREE.TorusGeometry(0.028, 0.009, 6, 18).rotateX(Math.PI / 2), ring, V3(e.x * 0.5, 1, e.z * 0.5)));
    add(g, mergeGeometries(metal), au);
    // the googly eyes sit on the drop pearl
    eyesAt(g, 0.052, [-1, 1].map((s) => [drop.x + s * PR * 0.5, drop.y + PR * 0.3, drop.z + PR * 0.81, s * 0.5, 0.3, 0.81]));
  },
  // Hot pink hair dryer standing on the end of its handle: fat barrel, dark nozzle, vent at the back, two switches, the cord curled on the plate.
  hairdryer(g) {
    const off = V3(0.02, 0, -0.04), d = sub(g, off.x, off.y, off.z), by = 0.83;
    const pink = gloss("fashionDryerBody", 0xff2e8e, 0.2, { emissive: 0x7a0038, emissiveIntensity: 0.4 });
    const dark = M("fashionDryerDark", { color: 0x2d2b3a, roughness: 0.45, side: THREE.DoubleSide }), ag = silver();
    // barrel: turned upright, then laid along x with the back at +x and the mouth at -x
    const prof = [[0, 0], [0.17, 0], [0.215, 0.025], [0.243, 0.09], [0.25, 0.18], [0.245, 0.28], [0.222, 0.4], [0.186, 0.52], [0.163, 0.62], [0.157, 0.67], [0, 0.67]];
    const rad = (ax: number) => { for (let i = 1; i < prof.length; i++) if (ax <= prof[i][1] && prof[i][1] > prof[i - 1][1]) return prof[i - 1][0] + ((prof[i][0] - prof[i - 1][0]) * (ax - prof[i - 1][1])) / (prof[i][1] - prof[i - 1][1]); return 0.16; };
    add(d, new THREE.LatheGeometry(prof.map(([px, py]) => V2(px, py)), 48).rotateZ(Math.PI / 2), pink, 0.43, by, 0);
    const vent = canvasTex("fashionDryerVent", 128, 128, (c, w) => {
      c.fillStyle = "#23222e"; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#c9ced8"; c.lineWidth = 4;
      for (const k of [0.16, 0.26, 0.36, 0.46]) { c.beginPath(); c.arc(w / 2, w / 2, w * k, 0, 7); c.stroke(); }
      c.fillStyle = "#c9ced8"; c.beginPath(); c.arc(w / 2, w / 2, w * 0.07, 0, 7); c.fill();
    });
    add(d, new THREE.CircleGeometry(0.168, 40), M("fashionDryerVentM", { map: vent, roughness: 0.4, metalness: 0.3 }), 0.4315, by, 0).rotation.y = Math.PI / 2;
    C(d, 0.162, 0.162, 0.045, ag, -0.25, by, 0, 36).rotation.z = Math.PI / 2;
    // nozzle: round where it clips on, squeezed to a wide slot at the mouth
    const noz = new THREE.CylinderGeometry(1, 1, 1, 36, 6, true).rotateY(Math.PI), np = noz.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < np.count; i++) {
      const t = np.getY(i) + 0.5, k = sstep(0, 1, t);
      np.setXYZ(i, -0.265 - t * 0.23, np.getX(i) * (0.152 - 0.082 * k), np.getZ(i) * (0.152 + 0.05 * k));
    }
    noz.computeVertexNormals();
    add(d, noz, dark, 0, by, 0);
    add(d, new THREE.CircleGeometry(0.15, 28), M("fashionDryerGlow", { color: 0x3a1408, roughness: 0.8, emissive: 0xff5a10, emissiveIntensity: 0.5 }), -0.27, by, 0).rotation.y = -Math.PI / 2;
    // handle, leaning back a little, with two switches on its front edge
    const h = sub(d, 0.2, 0.012, 0); h.rotation.z = 0.14;
    add(h, new RoundedBoxGeometry(0.17, 0.72, 0.16, 5, 0.07).translate(0, 0.36, 0), pink);
    RB(h, 0.03, 0.1, 0.07, 0.012, M("fashionDryerSwitchA", { color: 0xfff6ea, roughness: 0.4 }), -0.086, 0.47, 0, 2);
    RB(h, 0.03, 0.075, 0.07, 0.012, M("fashionDryerSwitchB", { color: 0x3fe0c0, roughness: 0.4, emissive: 0x0a6a58, emissiveIntensity: 0.4 }), -0.086, 0.355, 0, 2);
    C(d, 0.082, 0.09, 0.04, dark, 0.2, 0.02, 0, 28);
    // cord and plug
    add(d, rope([[0.27, 0.035, 0.01], [0.38, 0.022, 0.04], [0.36, 0.022, 0.15], [0.2, 0.022, 0.2], [0.04, 0.022, 0.16], [-0.06, 0.03, 0.14]], 0.02, 80, 8), dark);
    RB(d, 0.12, 0.06, 0.085, 0.02, dark, -0.11, 0.032, 0.135, 3).rotation.y = 0.15;
    add(d, mergeGeometries([-1, 1].map((k) => new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6).rotateZ(Math.PI / 2).translate(-0.06, 0, k * 0.022).rotateY(0.15).translate(-0.11, 0.034, 0.135))), ag);
    const spot = (ax: number) => { const rr = rad(ax); return eyeSpot(V3(0.43 - ax, by + 0.05, Math.sqrt(rr * rr - 0.0025) + 0.003), V3(0.1, 0.2, 1), 0, off); };
    eyesAt(g, 0.09, [spot(0.44), spot(0.215)]);
  },
  // The finale: a royal purple jewellery box standing open, a mirror in the lid, velvet inside and treasure spilling over the edge.
  jewelrybox(g) {
    const bx = sub(g, 0, 0, 0.06), au = gold();
    g.rotation.y = 0.3; // a three-quarter view shows the side and the depth of the lid
    const purple = M("fashionBox", { map: diamondTex("fashionBoxQuilt", "#5a2cc0", "#8a60ee"), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0x1c0a55, emissiveIntensity: 0.45 }, Phys);
    const drawerM = gloss("fashionBoxDrawer", 0x7a48e6, 0.3, { emissive: 0x1c0a55, emissiveIntensity: 0.4 });
    const velvet = M("fashionBoxVelvet", { color: 0xd4145a, roughness: 0.95, sheen: 1, sheenColor: 0xff9ac0, emissive: 0x4a0420, emissiveIntensity: 0.4 }, Phys);
    const darkM = M("fashionBoxKeyhole", { color: 0x1a1020, roughness: 0.8 });
    const jewel = (key: string, color: number) => M(key, { color, roughness: 0.04, flatShading: true, clearcoat: 1, emissive: color, emissiveIntensity: 0.3 }, Phys);
    const W = 1.04, D = 0.6, y0 = 0.05, y1 = 0.47, zf = D / 2, q = zf / 0.33, corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    add(bx, mergeGeometries(corners.map(([sx, sz]) => new THREE.SphereGeometry(0.055, 14, 10).translate(sx * (W / 2 - 0.07), 0.052, sz * (zf - 0.07)))), au);   // ball feet
    RB(bx, W, y1 - y0, D, 0.04, purple, 0, (y0 + y1) / 2, 0);
    RB(bx, W + 0.03, 0.04, D + 0.03, 0.015, au, 0, y0 + 0.03, 0, 2);
    RB(bx, W + 0.03, 0.035, D + 0.03, 0.015, au, 0, y1 - 0.012, 0, 2);
    add(bx, mergeGeometries(corners.map(([sx, sz]) => new RoundedBoxGeometry(0.06, y1 - y0 - 0.03, 0.06, 2, 0.02).translate(sx * (W / 2 - 0.012), (y0 + y1) / 2, sz * (zf - 0.012)))), au);
    // drawer with two knobs, keyhole plate between the eyes
    RB(bx, 0.78, 0.115, 0.03, 0.014, drawerM, 0, 0.168, zf + 0.004, 2);
    add(bx, mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.03, 14, 10).translate(s * 0.2, 0.168, zf + 0.036))), au);
    RB(bx, 0.085, 0.115, 0.016, 0.008, au, 0, 0.335, zf + 0.004, 2);
    S(bx, 0.017, darkM, 0, 0.352, zf + 0.012, 1, 1, 0.3, 12, 8); RB(bx, 0.013, 0.045, 0.004, 0.001, darkM, 0, 0.325, zf + 0.0125, 1);
    // velvet cushion the jewels lie on
    RB(bx, W - 0.09, 0.09, D - 0.09, 0.04, velvet, 0, y1, 0, 4);
    const yc = y1 + 0.045;
    // lid, standing open: quilted outside, velvet and a gold-framed mirror inside
    const lid = sub(bx, 0, y1 + 0.012, -zf); lid.rotation.x = -1.75;
    RB(lid, W, 0.1, D, 0.035, purple, 0, 0.05, D / 2);
    RB(lid, W + 0.03, 0.03, D + 0.03, 0.012, au, 0, 0.014, D / 2, 2);
    RB(lid, W - 0.1, 0.02, D - 0.1, 0.008, velvet, 0, -0.004, D / 2, 2);
    RB(lid, 0.76, 0.02, 0.44, 0.008, au, 0, -0.012, D / 2, 2);
    const glassTex = canvasTex("fashionBoxMirror", 128, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#bfe6ff"); gr.addColorStop(0.5, "#7fc0f0"); gr.addColorStop(1, "#d8f1ff");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.55; c.fillStyle = "#ffffff";
      for (const [a, b] of [[0.18, 0.3], [0.36, 0.41]]) { c.beginPath(); c.moveTo(w * a, h); c.lineTo(w * b, h); c.lineTo(w * (b + 0.45), 0); c.lineTo(w * (a + 0.45), 0); c.closePath(); c.fill(); }
      c.globalAlpha = 1;
    });
    RB(lid, 0.69, 0.02, 0.37, 0.006, M("fashionBoxMirrorM", { map: glassTex, roughness: 0.08, metalness: 0.35, emissive: 0xffffff, emissiveMap: glassTex, emissiveIntensity: 0.35 }), 0, -0.019, D / 2, 2);
    // two rings standing in the velvet
    [[-0.3, -0.07, 0.4, "fashionGemRed", 0xff1f4f], [-0.13, -0.17, -0.5, "fashionGemBlue", 0x2f7bff]].forEach(([x, z, ry, key, col]) => {
      const r = sub(bx, x as number, yc + 0.045, (z as number) * q); r.rotation.y = ry as number;
      add(r, new THREE.TorusGeometry(0.065, 0.017, 10, 28), au);
      add(r, new THREE.OctahedronGeometry(0.048), jewel(key as string, col as number), 0, 0.092, 0).scale.set(1, 0.75, 1);
    });
    // big loose gems
    const loose = (x: number, z: number, s: number, rx: number, ry: number, rz: number, key: string, col: number, cut: "brilliant" | "emerald") => {
      const o = sub(bx, x, yc - 0.012, z * q); o.scale.setScalar(s); o.rotation.set(rx, ry, rz); gem(o, key, col, cut);
    };
    loose(0.1, 0.04, 0.25, 0.45, 0.3, 0.35, "fashionGemRuby", 0xff1f4f, "brilliant");
    loose(0.33, -0.13, 0.27, -0.3, 0.6, -0.25, "fashionGemEmerald", 0x16c76a, "emerald");
    loose(-0.1, 0.16, 0.17, 0.6, 0, -0.4, "fashionGemSapphire", 0x2f7bff, "brilliant");
    loose(-0.36, 0.14, 0.15, 0.5, 1, 0.5, "fashionGemTopaz", 0xffb21f, "brilliant");
    const bangle = add(bx, new THREE.TorusGeometry(0.12, 0.024, 10, 36), au, 0.19, yc + 0.1, -0.21 * q); bangle.rotation.x = -0.45;
    // pearls looped over the front edge, a gold chain with a ruby drop over the other side
    add(bx, strand([[-0.05, 0.545, 0.05], [0.12, 0.55, 0.18], [0.25, 0.54, 0.3], [0.3, 0.5, 0.375], [0.33, 0.38, 0.378], [0.385, 0.3, 0.378], [0.44, 0.38, 0.378], [0.465, 0.5, 0.372], [0.45, 0.545, 0.26], [0.4, 0.548, 0.1]].map(([x, y, z]) => [x, y, z * q]), () => 0.03, 12).geo, pearlMat());
    add(bx, rope([[-0.25, 0.54, 0.12], [-0.36, 0.53, 0.27], [-0.4, 0.49, 0.36], [-0.41, 0.4, 0.362], [-0.4, 0.33, 0.362]].map(([x, y, z]) => [x, y, z * q]), 0.011, 32, 6), au);
    add(bx, new THREE.OctahedronGeometry(0.045), jewel("fashionGemRed", 0xff1f4f), -0.4, 0.285, 0.372 * q).scale.set(0.8, 1.2, 0.6);
    eyesAt(g, 0.08, [[-0.15, 0.335, 0.06 + zf + 0.003], [0.15, 0.335, 0.06 + zf + 0.003]]);
  },
};
