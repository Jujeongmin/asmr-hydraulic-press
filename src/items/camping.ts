// Zone 34: Campsite. camp gear: tin folds, glass pops, soft things squash.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, soft, glassShell, pillowCyl, flute, eyesAt, canvasTex, diamondTex,
  type Builder, type G,
} from "./kit";

const PI = Math.PI, TAU = PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ----- shared looks (always fetched inside a builder: the material cache is keyed per world) -----
const steel = () => M("campingSteel", { color: 0xdfe4ea, metalness: 0.75, roughness: 0.26, emissive: 0x2c3036, emissiveIntensity: 0.5 });
const brass = () => M("campingBrass", { color: 0xf2b632, metalness: 0.72, roughness: 0.3, emissive: 0x5a3600, emissiveIntensity: 0.55 });
const rubber = () => mat("campingRubber", 0x25282e, 0.62);
const tiled = (t: THREE.Texture, rx: number, ry: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };

// ---------- local helpers ----------
/** Move a loose geometry into place (rotate, then translate) before it is merged with others. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
const tube = (pts: number[][], closed = false) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)), closed, "centripetal");
/** Straight round bar from a to b (loose geometry, for merging). */
function barGeo(a: number[], b: number[], r: number, seg = 8) {
  const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), len = d.length();
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  geo.applyMatrix4(new THREE.Matrix4().compose(A.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize()), V3(1, 1, 1)));
  return geo;
}
/** Give vertices that share a position one shared normal (hides the seam of a reshaped lathe or grid). */
function weld<T extends THREE.BufferGeometry>(geo: T): T {
  const p = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute;
  const sum = new Map<string, number[]>(), key = (i: number) => Math.round(p.getX(i) * 2e3) + "," + Math.round(p.getY(i) * 2e3) + "," + Math.round(p.getZ(i) * 2e3);
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) || [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(k, s); }
  for (let i = 0; i < p.count; i++) { const s = sum.get(key(i))!, l = Math.hypot(s[0], s[1], s[2]) || 1; n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); }
  return geo;
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box:
 * the press would stop in thin air above it. After this the measured outline is the real one.
 */
function flatten(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    m.geometry.applyMatrix4(m.matrixWorld);
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); g.add(m); m.updateMatrix();
  }
  for (const c of [...g.children]) if (!(c as THREE.Mesh).isMesh) g.remove(c);
  g.updateMatrixWorld(true);
}
/** Settle a tilted piece on the plate: move `grp` so its lowest point is at y = 0. */
function rest(grp: THREE.Object3D) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(grp, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** An eye spot given in the space of a part (point and outward direction), turned into item space. The item itself must not be turned. */
function spot(o: THREE.Object3D, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  o.updateWorldMatrix(true, false);
  const p = o.localToWorld(V3(x, y, z)), n = V3(nx, ny, nz).transformDirection(o.matrixWorld);
  return [p.x, p.y, p.z, n.x, n.y, n.z];
}
/** Two eye spots on an upright round body of radius r: centred at angle `ang` (0 = straight ahead, + = toward +x), `gap` apart. */
function cylEyes(r: number, y: number, gap: number, ang = 0, cx = 0, cz = 0, ny = 0) {
  const d = Math.asin(Math.min(0.99, gap / 2 / r));
  return [-1, 1].map((s) => { const a = ang + s * d, nx = Math.sin(a), nz = Math.cos(a); return [cx + nx * r, y, cz + nz * r, nx, ny, nz]; });
}

// ---------- firewood ----------
/**
 * One log lying along z, centred on its axis: lumpy outline, bark round the side, sawn ends.
 * `half` = split log: only the upper half of the round, with a flat split face underneath (at y = 0).
 * Returns loose geometries per look so all logs can be merged into three meshes.
 */
function logParts(r: number, len: number, seed: number, half = false) {
  const p1 = hash(seed) * TAU, p2 = hash(seed + 1) * TAU, p3 = hash(seed + 2) * TAU;
  const rad = (a: number) => r * (1 + 0.05 * Math.sin(2 * a + p1) + 0.035 * Math.sin(3 * a + p2) + 0.018 * Math.sin(7 * a + p3));
  const n = half ? 20 : 32, rows = 4, W = n + 1, span = half ? PI : TAU, L = len / 2;
  const mk = (pos: number[], uv: number[], idx: number[]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  };
  // bark
  let pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= n; j++) {
    const a = (j / n) * span, z = -L + (len * i) / rows, k = rad(a) * (1 + 0.02 * Math.sin(z * 11 + seed + a * 3));
    pos.push(Math.cos(a) * k, Math.sin(a) * k, z); uv.push((j / n) * (half ? 1 : 2), i / rows);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const bark = mk(pos, uv, idx);
  if (!half) weld(bark);
  // sawn ends
  pos = []; uv = []; idx = [];
  const cy = half ? r * 0.42 : 0;
  for (const s of [1, -1]) {
    const o = pos.length / 3;
    pos.push(0, cy, s * L); uv.push(0.5, 0.5 + cy / (2.3 * r));
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * span, k = rad(a) * (1 + 0.02 * Math.sin(s * L * 11 + seed + a * 3));
      pos.push(Math.cos(a) * k, Math.sin(a) * k, s * L); uv.push(0.5 + (Math.cos(a) * k) / (2.3 * r), 0.5 + (Math.sin(a) * k) / (2.3 * r));
    }
    for (let j = 0; j < n; j++) idx.push(o, ...(s > 0 ? [o + 1 + j, o + 2 + j] : [o + 2 + j, o + 1 + j]));
    if (half) idx.push(o, ...(s > 0 ? [o + 1 + n, o + 1] : [o + 1, o + 1 + n]));
  }
  const ends = mk(pos, uv, idx);
  // split face
  let face: THREE.BufferGeometry | null = null;
  if (half) { const x0 = -rad(PI), x1 = rad(0); face = mk([x0, 0, -L, x1, 0, -L, x0, 0, L, x1, 0, L], [0, 0, 1, 0, 0, 1, 1, 1], [0, 1, 2, 1, 3, 2]); }
  return { bark, ends, face };
}
/** Where a round of radius r comes to rest in the dip between two others ([x, y, r] each): the upper crossing of the two reach circles. */
function nest(a: number[], b: number[], r: number) {
  const R1 = a[2] + r, R2 = b[2] + r, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
  const k = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, R1 * R1 - k * k));
  return [a[0] + (dx * k - dy * h) / d, a[1] + (dy * k + dx * h) / d, r];
}
const barkTex = () => tiled(canvasTex("campingBark", 256, 256, (c, w, h) => {
  c.fillStyle = "#4a2c16"; c.fillRect(0, 0, w, h); c.lineCap = "round";
  for (let i = 0; i < 150; i++) { // furrows running along the log
    c.strokeStyle = ["#2a1709", "#6b4525", "#38200f", "#7d5330"][i % 4]; c.globalAlpha = 0.45 + Math.random() * 0.4; c.lineWidth = 1.5 + Math.random() * 4;
    const x = Math.random() * w, y = Math.random() * h, l = 30 + Math.random() * 90;
    c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + (Math.random() - 0.5) * 12, y + l * 0.3, x + (Math.random() - 0.5) * 12, y + l * 0.7, x + (Math.random() - 0.5) * 8, y + l); c.stroke();
  }
  c.globalAlpha = 1;
}), 2, 1);
const logEndTex = () => canvasTex("campingLogEnd", 256, 256, (c, w, h) => {
  c.fillStyle = "#e9b765"; c.fillRect(0, 0, w, h);
  const cx = w * 0.47, cy = h * 0.53;
  for (let r = 6, i = 0; r < w * 0.6; r += 7 + Math.random() * 5, i++) {
    c.strokeStyle = i % 2 ? "#b87a34" : "#cf9448"; c.lineWidth = 2 + Math.random() * 2.5; c.globalAlpha = 0.9;
    c.beginPath(); c.ellipse(cx, cy, r, r * 0.93, 0.4, 0, 7); c.stroke();
  }
  c.globalAlpha = 0.85; c.strokeStyle = "#6e4117"; c.lineCap = "round";
  for (let i = 0; i < 6; i++) { // drying cracks running out from the heart
    const a = i * 1.05 + 0.3, r0 = 5 + (i % 3) * 12, r1 = r0 + 34 + (i % 4) * 18;
    c.lineWidth = 1.5 + (i % 2); c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a + 0.06) * r1, cy + Math.sin(a + 0.06) * r1); c.stroke();
  }
  c.globalAlpha = 1; c.fillStyle = "#7a4a1c"; c.beginPath(); c.arc(cx, cy, 5, 0, 7); c.fill();
  c.strokeStyle = "#5a3a20"; c.lineWidth = 16; c.beginPath(); c.arc(w / 2, h / 2, w * 0.445, 0, 7); c.stroke(); // bark seen edge-on
});

// ---------- skins ----------
/** Red tartan: bands cross in both directions, darker where they overlap, like woven cloth. Tiles. */
const plaidTex = () => canvasTex("campingPlaid", 256, 256, (c, w, h) => {
  c.fillStyle = "#c9142c"; c.fillRect(0, 0, w, h);
  const band = (p: number, wd: number, col: string, al: number) => { c.globalAlpha = al; c.fillStyle = col; c.fillRect(p, 0, wd, h); c.fillRect(0, p, w, wd); };
  band(18, 62, "#0d3a2a", 0.62); band(150, 40, "#111318", 0.6); band(42, 14, "#12204a", 0.5);
  band(118, 5, "#ffd43a", 0.95); band(222, 5, "#fff6e0", 0.9); band(168, 4, "#c9142c", 0.9);
  c.globalAlpha = 0.07; c.strokeStyle = "#000000"; c.lineWidth = 1;
  for (let i = -h; i < w; i += 4) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); } // twill
  c.globalAlpha = 1;
});
/** Speckled enamel: a deep colour with white flecks of every size. */
const enamelTex = () => canvasTex("campingEnamel", 256, 256, (c, w, h) => {
  c.fillStyle = "#1747b8"; c.fillRect(0, 0, w, h); c.fillStyle = "#f4f8ff";
  for (let i = 0; i < 520; i++) {
    c.globalAlpha = 0.65 + Math.random() * 0.35;
    const r = i % 9 ? 0.7 + Math.random() * 1.6 : 2 + Math.random() * 2.2, x = Math.random() * w, y = Math.random() * h;
    for (const ox of [-w, 0, w]) { c.beginPath(); c.ellipse(x + ox, y, r * 0.8, r * 1.2, Math.random() * 3, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1;
});
/** Graham cracker top: baked darker toward the edges, rows of docking holes, a score line to snap it along. */
const grahamTex = () => canvasTex("campingGraham", 256, 256, (c, w, h) => {
  c.fillStyle = "#cf9440"; c.fillRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.72);
  gr.addColorStop(0, "rgba(232,180,96,0.9)"); gr.addColorStop(1, "rgba(150,88,30,0.9)");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1800; i++) { c.globalAlpha = 0.3; c.fillStyle = i % 2 ? "#a86a28" : "#f2cc8c"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  c.globalAlpha = 0.55; c.strokeStyle = "#8a5420"; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w / 2, h - 6); c.stroke();
  c.globalAlpha = 0.85; c.fillStyle = "#7a4716";
  for (const hx of [0, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(hx * (w / 2) + 30 + i * 34, 32 + j * 48, 4.5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
});
/** Toasted marshmallow skin (u = round the puff, v = bottom to top): creamy, with golden and a few dark toasted patches. */
const toastTex = () => canvasTex("campingToast", 512, 256, (c, w, h) => {
  c.fillStyle = "#f8e6c2"; c.fillRect(0, 0, w, h);
  const blot = (x: number, y: number, r: number, col: string) => {
    for (const ox of [-w, 0, w]) {
      const gr = c.createRadialGradient(x + ox, y, 0, x + ox, y, r); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(200,130,50,0)");
      c.fillStyle = gr; c.beginPath(); c.ellipse(x + ox, y, r * 1.5, r, 0, 0, 7); c.fill();
    }
  };
  for (let i = 0; i < 46; i++) blot(Math.random() * w, h * (0.1 + Math.random() * 0.6), 22 + Math.random() * 34, "rgba(196,112,30,0.62)");
  for (let i = 0; i < 16; i++) blot(Math.random() * w, h * (0.2 + Math.random() * 0.4), 10 + Math.random() * 18, "rgba(110,54,12,0.7)");
});
/** Rolled-up end of a sleeping bag: shell and lining wound round each other. */
const rollTex = () => canvasTex("campingRollEnd", 256, 256, (c, w) => {
  c.fillStyle = "#12a39a"; c.fillRect(0, 0, w, w); c.lineCap = "round";
  const spiral = (lw: number, col: string, off: number) => {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
    for (let t = 0; t <= 5.6 * TAU; t += 0.05) { const r = 6 + off + (t / TAU) * 22, x = w / 2 + Math.cos(t) * r, y = w / 2 + Math.sin(t) * r; if (t) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
  };
  spiral(12, "#f0641a", 0); spiral(2, "rgba(60,20,0,0.45)", 6.5); spiral(2, "rgba(0,50,50,0.4)", -6.5);
  c.strokeStyle = "#f0641a"; c.lineWidth = 14; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 5, 0, 7); c.stroke();
});
/** Sleeping bag shell (v runs along the roll): ripstop nylon with a stitched seam at each of the six baffles. */
const shellTex = () => canvasTex("campingShell", 128, 512, (c, w, h) => {
  c.fillStyle = "#f0641a"; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.1; c.strokeStyle = "#7a2a00"; c.lineWidth = 1;
  for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); }
  for (let i = 0; i < h; i += 8) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
  for (let k = 1; k < 6; k++) {
    const y = h - (k / 6) * h;
    c.globalAlpha = 0.5; c.fillStyle = "#a83a06"; c.fillRect(0, y - 5, w, 10);
    c.globalAlpha = 0.9; c.fillStyle = "#ffd9a8"; for (let x = 2; x < w; x += 10) c.fillRect(x, y - 1, 6, 2);
  }
  c.globalAlpha = 1;
});

export const camping: Record<string, Builder> = {
  // Yellow torch lying on its side, head turned toward us so the lit lens shows: black knurled grip, slide switch, lanyard ring.
  flashlight(g) {
    const turn = sub(g); turn.rotation.y = -0.5;
    const f = sub(turn);
    const yel = gloss("campingTorchYellow", 0xf5b000, 0.24, { emissive: 0x7a4a00, emissiveIntensity: 0.32 });
    const blk = rubber(), st = steel();
    const grip = M("campingTorchGrip", { map: tiled(diamondTex("campingTorchKnurl", "#4b515c", "#101216"), 5, 1), roughness: 0.7 });
    const lensTex = canvasTex("campingTorchLens", 256, 256, (c, w) => {
      const m = w / 2, gr = c.createRadialGradient(m, m, 0, m, m, m);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.2, "#fff7c4"); gr.addColorStop(0.55, "#ffd84a"); gr.addColorStop(0.88, "#f5a81a"); gr.addColorStop(1, "#b8700c");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#ffffff"; c.globalAlpha = 0.28; c.lineWidth = 2; // reflector facets
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.beginPath(); c.moveTo(m + Math.cos(a) * 30, m + Math.sin(a) * 30); c.lineTo(m + Math.cos(a) * 122, m + Math.sin(a) * 122); c.stroke(); }
      c.globalAlpha = 0.5; c.strokeStyle = "#c98a10"; c.lineWidth = 3; c.beginPath(); c.arc(m, m, 30, 0, 7); c.stroke();
      c.globalAlpha = 1;
    });
    const lens = M("campingTorchLensM", { map: lensTex, emissive: 0xffffff, emissiveMap: lensTex, emissiveIntensity: 0.9, roughness: 0.15 });
    // built standing on its tail (y = 0), head up
    lathe(f, [[0, 0.01], [0.07, 0], [0.108, 0.008], [0.128, 0.03], [0.13, 0.1], [0.118, 0.11]], blk, 32);
    lathe(f, [[0.116, 0.1], [0.116, 0.64], [0.126, 0.69], [0.16, 0.77], [0.208, 0.86], [0.24, 0.93]], yel, 40);
    lathe(f, [[0.118, 0.15], [0.125, 0.16], [0.125, 0.44], [0.118, 0.45]], grip, 40);
    add(f, new THREE.TorusGeometry(0.12, 0.011, 8, 36), st, 0, 0.655, 0).rotation.x = PI / 2;
    lathe(f, [[0.238, 0.92], [0.254, 0.932], [0.257, 0.96], [0.257, 1.04], [0.247, 1.06], [0.226, 1.066], [0.216, 1.05]], blk, 44);
    add(f, new THREE.CircleGeometry(0.218, 44).rotateX(-PI / 2), lens, 0, 1.05, 0);
    // slide switch on the side that ends up on top
    RB(f, 0.03, 0.17, 0.075, 0.012, blk, -0.12, 0.55, 0);
    RB(f, 0.03, 0.055, 0.05, 0.012, mat("campingTorchSwitch", 0xe8341c, 0.4), -0.136, 0.575, 0);
    // lanyard ring through a lug on the tail
    RB(f, 0.03, 0.04, 0.02, 0.006, blk, 0, -0.008, 0);
    add(f, new THREE.TorusGeometry(0.04, 0.007, 8, 24), st, 0, -0.04, 0);
    // lay it down: it rests on the wide rim of the head and on the tail cap
    f.rotation.z = -PI / 2 + Math.atan((0.257 - 0.13) / 1.0);
    f.position.x = -0.55;
    rest(f);
    const eyes = [0.22, 0.385].map((t) => spot(f, -0.42 * 0.127, t, 0.906 * 0.127, -0.42, 0, 0.906)); // on the black grip, looking a little up
    flatten(g);
    eyesAt(g, 0.062, eyes);
  },
  // Red hurricane lantern: fuel tank, brass burner with its wick wheel, a glowing flame in a glass globe behind wire guards,
  // the two side tubes up to the chimney and a wire carrying handle.
  camplantern(g) {
    const red = gloss("campingLanternRed", 0xd81e2c, 0.22, { emissive: 0x5a0508, emissiveIntensity: 0.32 });
    const br = brass(), st = steel();
    lathe(g, [[0, 0], [0.29, 0], [0.335, 0.015], [0.35, 0.05], [0.35, 0.19], [0.33, 0.24], [0.27, 0.275], [0.19, 0.29], [0.165, 0.29]], red, 48);
    add(g, new THREE.TorusGeometry(0.35, 0.012, 8, 48), red, 0, 0.12, 0).rotation.x = PI / 2;
    lathe(g, [[0.165, 0.285], [0.2, 0.29], [0.2, 0.33], [0.225, 0.34], [0.225, 0.375], [0.19, 0.39], [0.15, 0.39]], br, 36);
    // wick wheel on its spindle, filler cap on the tank shoulder
    add(g, barGeo([0.2, 0.335, 0.06], [0.33, 0.335, 0.1], 0.011), st);
    const wheel = add(g, flute(new THREE.CylinderGeometry(0.042, 0.042, 0.022, 20), 10, 0.08), br, 0.335, 0.335, 0.102); wheel.rotation.set(0, -0.3, PI / 2);
    const cap = C(g, 0.042, 0.048, 0.04, br, -0.2, 0.275, 0.16, 16); cap.rotation.set(0.35, 0, 0.42);
    // the flame
    C(g, 0.035, 0.04, 0.05, br, 0, 0.41, 0, 14);
    lathe(g, [[0, 0.43], [0.045, 0.455], [0.062, 0.5], [0.05, 0.56], [0.02, 0.63], [0, 0.67]], M("campingFlame", { color: 0xffc22e, emissive: 0xff8a12, emissiveIntensity: 1.3, roughness: 0.5 }), 20);
    // globe
    const prof = [[0.17, 0.385], [0.2, 0.41], [0.265, 0.48], [0.29, 0.56], [0.28, 0.64], [0.23, 0.72], [0.185, 0.77], [0.175, 0.79]];
    lathe(g, prof, glassShell("campingLanternGlass", 0xdff3ff, 0.26), 48);
    add(g, mergeGeometries([0.25, 0.75, 1.25, 1.75].map((k) => {
      const a = k * PI;
      return new THREE.TubeGeometry(tube(prof.map(([r, y]) => [(r + 0.014) * Math.sin(a), y, (r + 0.014) * Math.cos(a)])), 24, 0.008, 6);
    })), st);
    // chimney
    lathe(g, [[0.165, 0.78], [0.225, 0.785], [0.237, 0.8], [0.237, 0.83], [0.2, 0.85], [0.15, 0.88], [0.14, 0.9], [0.14, 0.95], [0.2, 0.955], [0.212, 0.97], [0.2, 0.985], [0.1, 1.0], [0, 1.005]], red, 40);
    for (const s of [-1, 1]) {
      add(g, new THREE.TubeGeometry(tube([[s * 0.28, 0.2, 0], [s * 0.385, 0.3, 0], [s * 0.4, 0.5, 0], [s * 0.4, 0.72, 0], [s * 0.36, 0.86, 0], [s * 0.25, 0.925, 0], [s * 0.12, 0.925, 0]]), 40, 0.034, 12), red);
      S(g, 0.03, st, s * 0.425, 0.78, 0, 0.6, 1, 1, 12, 8);
    }
    // wire handle, swung a little back
    const bail = sub(g, 0, 0.78, 0); bail.rotation.x = -0.3;
    const arc: number[][] = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI; arc.push([0.43 * Math.cos(a), 0.35 * Math.sin(a), 0]); }
    add(bail, new THREE.TubeGeometry(tube(arc), 48, 0.011, 8), st);
    eyesAt(g, 0.075, cylEyes(0.288, 0.57, 0.2, 0.1, 0, 0, 0.1));
  },
  // Tartan vacuum flask: steel foot and shoulder, cream cup screwed on top, black carrying handle.
  thermos(g) {
    const st = steel(), blk = rubber(), R = 0.24;
    const cream = gloss("campingThermosCup", 0xf0dfba, 0.3, { emissive: 0x3a2c10, emissiveIntensity: 0.25 });
    const plaid = M("campingThermosBody", { map: tiled(plaidTex(), 5, 2), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 }, Phys);
    lathe(g, [[0, 0], [R - 0.03, 0], [R - 0.004, 0.012], [R + 0.005, 0.03], [R + 0.005, 0.085], [R, 0.09]], st, 48);
    add(g, new THREE.CylinderGeometry(R, R, 0.6, 48, 1, true), plaid, 0, 0.385, 0);
    C(g, R + 0.005, R + 0.005, 0.035, st, 0, 0.24, 0, 48, 1, true);
    lathe(g, [[R, 0.68], [R + 0.005, 0.685], [R + 0.005, 0.725], [R - 0.012, 0.755], [0.205, 0.8], [0.19, 0.83], [0.19, 0.86]], st, 48);
    // the cup: a ribbed grip at its base, a little handle
    add(g, flute(new THREE.CylinderGeometry(0.208, 0.21, 0.07, 56, 1, true), 28, 0.018), cream, 0, 0.88, 0);
    lathe(g, [[0.19, 0.84], [0.205, 0.845], [0.205, 0.915], [0.198, 0.92], [0.192, 1.1], [0.178, 1.135], [0.14, 1.15], [0, 1.154]], cream, 48);
    add(g, new THREE.TubeGeometry(tube([[0.185, 1.075, 0], [0.265, 1.075, 0], [0.285, 1.01, 0], [0.26, 0.955, 0], [0.19, 0.95, 0]]), 24, 0.017, 10), cream).scale.z = 1.5;
    // carrying handle between the two steel bands
    add(g, new THREE.TubeGeometry(tube([[R - 0.01, 0.705, 0], [R + 0.07, 0.71, 0], [R + 0.15, 0.64, 0], [R + 0.165, 0.47, 0], [R + 0.14, 0.3, 0], [R + 0.06, 0.24, 0], [R - 0.01, 0.24, 0]]), 40, 0.028, 12), blk).scale.z = 1.5;
    eyesAt(g, 0.078, cylEyes(R + 0.002, 0.5, 0.2, 0.42));
    g.rotation.y = -0.4;
  },
  // Brass pocket compass propped open on its lid: cream dial with a star rose, red and white needle, crown and bow on top.
  compass(g) {
    const br = brass(), st = steel(), R = 0.42, T = 0.125, th = PI / 3;
    const dialTex = canvasTex("campingCompassDial", 512, 512, (c, w) => {
      const m = w / 2, gr = c.createRadialGradient(m, m, 20, m, m, m);
      gr.addColorStop(0, "#f0d898"); gr.addColorStop(1, "#d6ae5e");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#2b2118";
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU, len = i % 18 === 0 ? 36 : i % 2 === 0 ? 22 : 13;
        c.lineWidth = i % 6 === 0 ? 5 : 2.5; c.beginPath(); c.moveTo(m + Math.cos(a) * (m - 10), m + Math.sin(a) * (m - 10)); c.lineTo(m + Math.cos(a) * (m - 10 - len), m + Math.sin(a) * (m - 10 - len)); c.stroke();
      }
      const ray = (a: number, tip: number, wide: number, c1: string, c2: string) => { // one two-tone point of the rose
        for (const s of [-1, 1]) {
          c.fillStyle = s < 0 ? c1 : c2; c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.cos(a) * tip, m + Math.sin(a) * tip);
          c.lineTo(m + Math.cos(a + s * PI / 4) * wide, m + Math.sin(a + s * PI / 4) * wide); c.closePath(); c.fill();
        }
      };
      for (let k = 0; k < 4; k++) ray(k * PI / 2 + PI / 4, 92, 30, "#d9a93a", "#f0cf7a");
      for (let k = 0; k < 4; k++) ray(k * PI / 2, 138, 34, "#1d3d6b", "#7f9fc8");
      c.font = "bold 62px serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#c8102e"; c.fillText("N", m, m - 176);
      c.fillStyle = "#2b2118"; c.fillText("S", m, m + 180); c.fillText("E", m + 178, m + 2); c.fillText("W", m - 176, m + 2);
    });
    const dial = M("campingCompassDialM", { map: dialTex, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 0.4 }, Phys);
    // the case, built lying on its back (dial up, north toward -z), then leant back on its lower edge
    const b = sub(g, 0, R * Math.sin(th), 0.17); b.rotation.x = th;
    lathe(b, [[0, 0], [0.37, 0], [0.405, 0.015], [R, 0.045], [R, 0.09], [0.408, 0.118], [0.39, T], [0.372, T], [0.366, 0.1]], br, 56);
    add(b, new THREE.CircleGeometry(0.368, 56).rotateX(-PI / 2), dial, 0, 0.101, 0);
    const needle = sub(b, 0, 0.116, 0); needle.rotation.y = -1.92; // red end points right and a little down, under the eyes
    const half = () => { const geo = new THREE.ConeGeometry(0.04, 0.27, 4); geo.translate(0, 0.135, 0); geo.scale(1, 1, 0.22); return geo; };
    add(needle, half(), mat("campingNeedleRed", 0xe01e2e, 0.35, 0, { emissive: 0x5a0508, emissiveIntensity: 0.4 })).rotation.x = -PI / 2;
    add(needle, half(), mat("campingNeedleWhite", 0xf4f6f8, 0.35)).rotation.x = PI / 2;
    S(needle, 0.028, br, 0, 0.004, 0, 1, 0.6, 1, 14, 10);
    // crown and bow
    C(b, 0.036, 0.036, 0.07, br, 0, 0.062, -R - 0.03, 14).rotation.x = PI / 2;
    add(b, flute(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20), 10, 0.07), br, 0, 0.062, -R - 0.075).rotation.x = PI / 2;
    add(b, new THREE.TorusGeometry(0.075, 0.014, 8, 28).rotateX(PI / 2), br, 0, 0.062, -R - 0.15);
    // the lid, swung right round on its hinge to stand as a prop behind
    const top = 2 * R * Math.sin(th), back = b.position.z - R * Math.cos(th), a = Math.acos(top / (2 * R) * 0.999);
    const lid = sub(g, 0, top - R * Math.cos(a), back - R * Math.sin(a));
    lid.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(0, Math.sin(a), -Math.cos(a)));
    lathe(lid, [[0, 0.004], [0.3, 0], [0.31, 0.006], [0.33, 0.006], [0.34, 0], [0.4, 0.008], [R, 0.022], [R, 0.04], [0.4, 0.05], [0, 0.05]], br, 56);
    C(g, 0.022, 0.022, 0.16, st, 0, top + 0.004, back - 0.008, 12).rotation.z = PI / 2;
    eyesAt(b, 0.075, [-1, 1].map((s) => [s * 0.125, T, -0.12, 0, 1, 0])); // spots and directions are in the frame of the case
    g.rotation.y = -0.25;
  },
  // One fat s'more: graham cracker, a slab of chocolate starting to run, a toasted marshmallow bulging out all round, cracker lid askew.
  smores(g) {
    const gm = M("campingGrahamTop", { map: grahamTex(), roughness: 0.85 }), gs = mat("campingGrahamSide", 0xc0823a, 0.9);
    const choc = gloss("campingChoc", 0x4d2411, 0.22, { emissive: 0x200a00, emissiveIntensity: 0.35 });
    const cracker = (y: number, rx: number, ry: number, rz: number, x = 0, z = 0) => {
      const o = add(g, new RoundedBoxGeometry(0.8, 0.075, 0.8, 3, 0.018), [gs, gs, gm, gm, gs, gs], x, y, z); o.rotation.set(rx, ry, rz); return o;
    };
    cracker(0.0375, 0, 0.07, 0);
    // chocolate: a square slab, soft at the edges where it has started to run
    add(g, new RoundedBoxGeometry(0.7, 0.085, 0.68, 4, 0.04), choc, 0.01, 0.112, 0).rotation.y = -0.09;
    for (const [x, z, s] of [[0.2, 0.33, 1], [-0.33, 0.12, 0.8], [0.34, -0.1, 0.9], [-0.1, 0.345, 0.7], [-0.25, -0.33, 0.9]]) S(g, 0.075 * s, choc, x, 0.095, z, 1.3, 0.75, 1.3, 16, 10);
    // marshmallow: squashed, sagging wider at the bottom, lumpy round the edge
    const mh = 0.27, geo = pillowCyl(0.36, mh, mh * 0.46, 0.1, 64);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), t = pos.getY(i) / mh, a = Math.atan2(z, x);
      const k = (1 + 0.05 * Math.sin(2 * a + 0.7) + 0.035 * Math.sin(3 * a + 2) + 0.02 * Math.sin(5 * a)) * (1 + 0.13 * (1 - t) * (1 - t));
      pos.setX(i, x * k); pos.setZ(i, z * k);
    }
    geo.computeVertexNormals(); weld(geo);
    add(g, geo, soft("campingMallow", toastTex(), 0xfff0d0), 0, 0.15, 0.01);
    cracker(0.15 + mh + 0.03, -0.05, 0.32, 0.07, 0.02, -0.01);
    flatten(g);
    // on the marshmallow, which bulges out in front
    eyesAt(g, 0.075, [[-0.11, 0.3, 0.392, -0.2, 0.1, 0.97], [0.11, 0.3, 0.392, 0.2, 0.1, 0.97]]);
  },
  // Blue speckled enamel camp mug: dark rolled rim, white inside, strap handle.
  tinmug(g) {
    const m = sub(g, -0.11, 0, 0);
    const blue = gloss("campingMugBlue", 0xffffff, 0.2, { map: tiled(enamelTex(), 4, 1), emissive: 0x0a1c5a, emissiveIntensity: 0.35 });
    const plain = gloss("campingMugPlain", 0x1747b8, 0.2, { emissive: 0x0a1c5a, emissiveIntensity: 0.35 });
    const navy = gloss("campingMugRim", 0x0e1730, 0.2);
    const white = M("campingMugInside", { color: 0xf1ede2, roughness: 0.25, side: THREE.DoubleSide });
    lathe(m, [[0, 0], [0.29, 0], [0.325, 0.012], [0.338, 0.04], [0.343, 0.15], [0.349, 0.27], [0.355, 0.38], [0.36, 0.49], [0.366, 0.61]], blue, 56);
    lathe(m, [[0.362, 0.61], [0.356, 0.49], [0.345, 0.27], [0.336, 0.08], [0.3, 0.05], [0, 0.045]], white, 56);
    add(m, new THREE.TorusGeometry(0.365, 0.017, 10, 56), navy, 0, 0.612, 0).rotation.x = PI / 2;
    const h = add(m, new THREE.TubeGeometry(tube([[0.345, 0.5, 0], [0.46, 0.525, 0], [0.565, 0.45, 0], [0.585, 0.31, 0], [0.51, 0.175, 0], [0.335, 0.125, 0]]), 40, 0.028, 12), plain);
    h.scale.z = 1.8;
    eyesAt(g, 0.085, cylEyes(0.353, 0.34, 0.22, 0.5, -0.11, 0, 0.04));
    g.rotation.y = -0.45;
  },
  // Porro binoculars standing on their big lenses, the way they sit on a shelf: a wide prism box on each fat barrel,
  // eyepieces set closer together on top, hinge and focus wheel between. Green armour, black rubber, orange trim.
  binoculars(g) {
    const blk = rubber(), st = steel();
    const pebble = canvasTex("campingBinoPebble", 128, 128, (c, w, h) => {
      c.fillStyle = "#2f7334"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.35; c.fillStyle = i % 2 ? "#1f5a26" : "#4a9446"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    });
    const green = M("campingBinoGreen", { map: tiled(pebble, 3, 2), roughness: 0.7, emissive: 0x0c2a0c, emissiveIntensity: 0.2 });
    const ring = gloss("campingBinoRing", 0xff7a14, 0.3, { emissive: 0x6a2a00, emissiveIntensity: 0.4 });
    const glass = gloss("campingBinoGlass", 0x2f5fd0, 0.04, { emissive: 0x1a3a9a, emissiveIntensity: 0.55 });
    for (const s of [-1, 1]) {
      const o = sub(g, s * 0.28, 0, 0);
      lathe(o, [[0.15, 0], [0.2, 0], [0.213, 0.015], [0.213, 0.1], [0.2, 0.11]], blk, 40); // rubber end round the big lens
      lathe(o, [[0.198, 0.1], [0.189, 0.47]], green, 40);                                  // barrel
      add(o, new THREE.TorusGeometry(0.193, 0.012, 8, 40), ring, 0, 0.415, 0).rotation.x = PI / 2;
      RB(g, 0.45, 0.3, 0.385, 0.1, green, s * 0.252, 0.59, 0, 5);                          // prism box
      const e = sub(g, s * 0.152, 0, 0);
      lathe(e, [[0.085, 0.72], [0.085, 0.83], [0.098, 0.85], [0.115, 0.945], [0.106, 0.965], [0.085, 0.96], [0.074, 0.94]], blk, 32); // eyepiece and eyecup
      add(e, new THREE.CircleGeometry(0.076, 28).rotateX(-PI / 2), glass, 0, 0.94, 0);
      add(e, new THREE.TorusGeometry(0.087, 0.009, 8, 32), ring, 0, 0.745, 0).rotation.x = PI / 2;
      add(g, new THREE.TorusGeometry(0.03, 0.008, 6, 16), st, s * 0.485, 0.63, 0);         // strap lug
    }
    // hinge: a shaft between the two halves, held by a bridge plate from each side
    C(g, 0.04, 0.04, 0.36, blk, 0, 0.6, 0, 20);
    RB(g, 0.2, 0.05, 0.16, 0.02, blk, 0, 0.5, 0); RB(g, 0.2, 0.05, 0.16, 0.02, blk, 0, 0.69, 0);
    add(g, flute(new THREE.CylinderGeometry(0.062, 0.062, 0.075, 28), 14, 0.06), blk, 0, 0.82, 0);
    C(g, 0.03, 0.03, 0.02, st, 0, 0.865, 0, 16);
    eyesAt(g, 0.09, [[-0.28, 0.25, 0.196, 0, 0, 1], [0.28, 0.25, 0.196, 0, 0, 1]]); // one on each barrel
    g.rotation.y = 0.18;
  },
  // Rolled-up sleeping bag: puffy orange baffles, teal lining spiralling in at the ends, two webbing straps with buckles.
  sleepingbag(g) {
    const turn = sub(g); turn.rotation.y = -0.38;
    const L = 0.92, N = 96, pts: number[][] = [];
    const rAt = (t: number) => {
      const ph = t * 6, puff = Math.pow(Math.abs(Math.sin(PI * ph)), 0.55);
      const sq = Math.exp(-(((ph - 2) / 0.4) ** 2)) + Math.exp(-(((ph - 4) / 0.4) ** 2)); // squeezed in under the two straps
      const e = Math.min(t, 1 - t) * L, end = e < 0.07 ? 0.86 + 0.14 * Math.sqrt(1 - (1 - e / 0.07) ** 2) : 1;
      return ((0.3 + 0.045 * puff) * (1 - sq) + 0.292 * sq) * end;
    };
    for (let i = 0; i <= N; i++) pts.push([rAt(i / N), (i / N) * L]);
    const r = sub(turn, -L / 2, 0.345, 0); r.rotation.z = -PI / 2; // built standing (axis y), then laid along x: -x of the roll is up, +z is the front
    const shell = M("campingBagShell", { map: shellTex(), roughness: 0.62, sheen: 0.6, sheenColor: 0xffc9a0, sheenRoughness: 0.5, emissive: 0x4a1500, emissiveIntensity: 0.3 }, Phys);
    lathe(r, pts, shell, 56);
    const end = M("campingBagEnd", { map: rollTex(), roughness: 0.75 });
    add(r, new THREE.CircleGeometry(rAt(0) + 0.002, 48).rotateX(PI / 2), end, 0, 0.004, 0);
    add(r, new THREE.CircleGeometry(rAt(1) + 0.002, 48).rotateX(-PI / 2), end, 0, L - 0.004, 0);
    // straps pulled tight into the roll, each with a side-release buckle
    const web = mat("campingBagStrap", 0x1b2440, 0.8), clip = gloss("campingBagClip", 0x2b2f38, 0.35), an = 0.7;
    for (const k of [2, 4]) {
      const y = (k / 6) * L, rs = rAt(k / 6) + 0.012;
      C(r, rs, rs, 0.055, web, 0, y, 0, 48, 1, true);
      const bk = sub(r, -Math.cos(an) * (rs + 0.012), y, Math.sin(an) * (rs + 0.012)); bk.rotation.y = -(PI - an);
      RB(bk, 0.03, 0.075, 0.1, 0.012, clip, 0, 0, 0);
      RB(bk, 0.012, 0.045, 0.05, 0.005, mat("campingBagClipIn", 0x8a93a3, 0.4), 0.014, 0, 0.012);
    }
    eyesAt(g, 0.078, [2.5, 3.5].map((ph) => spot(r, -0.5 * 0.346, (ph / 6) * L, 0.866 * 0.346, -0.5, 0, 0.866)));
  },
  // A bundle of firewood tied with twine: five round logs with bark and pale sawn ends, a split one on top.
  firewood(g) {
    const p = sub(g); p.rotation.y = 0.3;
    const A = [-0.31, 0.155, 0.155], B = [0.01, 0.165, 0.165], Cc = [0.325, 0.15, 0.15]; // bottom row: [x, y, radius]
    const D = nest(A, B, 0.15), E = nest(B, Cc, 0.152);
    const tilt = Math.atan2(E[1] + E[2] - D[1] - D[2], E[0] - D[0]);
    const F = [(D[0] + E[0]) / 2, (D[1] + D[2] + E[1] + E[2]) / 2, 0.195];                // split log: flat side down on the two below
    const rows: [number[], number, number, number, boolean][] = [ // [spot, length, shift along z, turn, split]
      [A, 0.74, -0.01, 0.03, false], [B, 0.78, 0.02, -0.02, false], [Cc, 0.72, -0.02, 0.04, false],
      [D, 0.76, 0, -0.03, false], [E, 0.72, 0.02, 0.02, false], [F, 0.7, -0.01, 0.05, true],
    ];
    const bark: THREE.BufferGeometry[] = [], ends: THREE.BufferGeometry[] = [], faces: THREE.BufferGeometry[] = [];
    rows.forEach(([c, len, dz, yaw, split], i) => {
      const parts = logParts(c[2], len, i * 3.7 + 1, split), roll = split ? tilt : hash(i + 9) * TAU;
      bark.push(place(parts.bark, c[0], c[1], dz, 0, yaw, roll)); ends.push(place(parts.ends, c[0], c[1], dz, 0, yaw, roll));
      if (parts.face) faces.push(place(parts.face, c[0], c[1], dz, 0, yaw, roll));
    });
    const endTex = logEndTex();
    add(p, mergeGeometries(bark), M("campingBarkM", { map: barkTex(), roughness: 0.95 }));
    add(p, mergeGeometries(ends), M("campingLogEndM", { map: endTex, roughness: 0.85, emissive: 0xffffff, emissiveMap: endTex, emissiveIntensity: 0.1 }));
    add(p, mergeGeometries(faces), mat("campingSplit", 0xe2ad5c, 0.85));
    // twine pulled tight round the whole bundle, twice, with a knot on top
    const rounds = [A, B, Cc, D, E, F], hull: number[][] = [];
    for (let k = 0; k < 120; k++) {
      const a = (k / 120) * TAU, ux = Math.cos(a), uy = Math.sin(a);
      let best = rounds[0], bs = -9;
      for (const c of rounds) { const s = c[0] * ux + c[1] * uy + c[2]; if (s > bs) { bs = s; best = c; } }
      const q = [best[0] + ux * (best[2] + 0.014), Math.max(0.013, best[1] + uy * (best[2] + 0.014))];
      const last = hull[hull.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.004) hull.push(q);
    }
    const twine: THREE.BufferGeometry[] = [-0.17, 0.19].map((z) => new THREE.TubeGeometry(tube(hull.map(([x, y]) => [x, y, z]), true), 200, 0.013, 6, true));
    const ky = F[1] + F[2] + 0.02;
    twine.push(place(new THREE.SphereGeometry(0.03, 10, 8), F[0], ky, 0.19), barGeo([F[0], ky, 0.19], [F[0] - 0.09, ky - 0.035, 0.26], 0.011, 6), barGeo([F[0], ky, 0.19], [F[0] + 0.08, ky - 0.03, 0.27], 0.011, 6));
    add(p, mergeGeometries(twine), mat("campingTwine", 0xdcb56a, 0.95));
    // one eye on the sawn end of each log in the middle row
    eyesAt(p, 0.088, [[D[0], D[1], 0.385, 0, 0, 1], [E[0], E[1], 0.385, 0, 0, 1]]);
  },
  // Two-burner suitcase stove (zone finale): green enamel case, lid up as a windscreen with its two side flaps,
  // both burners lit under a steel grate, the red fuel tank hung on the front with its pump, valve wheel and feed pipe.
  campstove(g) {
    const s = sub(g, 0, 0, -0.02);
    const green = gloss("campingStoveGreen", 0x1f8a3c, 0.25, { emissive: 0x06300f, emissiveIntensity: 0.4 });
    const green2 = gloss("campingStoveGreen2", 0x2aa84c, 0.3, { emissive: 0x06300f, emissiveIntensity: 0.4 });
    const red = gloss("campingStoveRed", 0xd81e2c, 0.22, { emissive: 0x5a0508, emissiveIntensity: 0.32 });
    const st = steel(), br = brass(), blk = rubber();
    const hob = M("campingStoveHob", { color: 0x3a4048, metalness: 0.5, roughness: 0.5 });
    // case
    RB(s, 1.16, 0.2, 0.58, 0.035, green, 0, 0.13, 0, 4);
    add(s, mergeGeometries([[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]].map(([x, z]) => place(new THREE.CylinderGeometry(0.035, 0.03, 0.034, 12), x, 0.017, z))), blk);
    RB(s, 1.06, 0.02, 0.48, 0.008, hob, 0, 0.228, 0, 2);
    // burners and their rings of blue flame
    const heads: THREE.BufferGeometry[] = [], flames: THREE.BufferGeometry[] = [];
    for (const x of [-0.27, 0.27]) {
      heads.push(place(new THREE.LatheGeometry([[0, 0.236], [0.105, 0.236], [0.115, 0.25], [0.115, 0.268], [0.09, 0.284], [0.06, 0.29], [0, 0.29]].map(([a, b]) => new THREE.Vector2(a, b)), 28), x, 0, 0.02));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU, len = 0.07 + 0.02 * hash(i + x * 10);
        flames.push(place(new THREE.ConeGeometry(0.018, len, 6), x + Math.sin(a) * 0.115, 0.275 + len * 0.42, 0.02 + Math.cos(a) * 0.115, 0.5 * Math.cos(a), 0, -0.5 * Math.sin(a)));
      }
    }
    add(s, mergeGeometries(heads), br);
    add(s, mergeGeometries(flames), M("campingStoveFlame", { color: 0x4ab8ff, emissive: 0x1a7dff, emissiveIntensity: 1.5, roughness: 0.6 }));
    // grate
    const gy = 0.352, bars: THREE.BufferGeometry[] = [];
    for (const z of [-0.2, -0.1, 0, 0.1, 0.2]) bars.push(barGeo([-0.53, gy, z + 0.02], [0.53, gy, z + 0.02], 0.011));
    for (const x of [-0.53, 0, 0.53]) bars.push(barGeo([x, gy - 0.012, -0.19], [x, gy - 0.012, 0.23], 0.011));
    for (const x of [-0.53, 0.53]) for (const z of [-0.18, 0.22]) bars.push(barGeo([x, 0.23, z], [x, gy - 0.012, z], 0.011));
    add(s, mergeGeometries(bars), st);
    // lid, leaning a little back; the pressed panel inside it is the stove's face
    const lean = 0.14, lid = sub(s, 0, 0.228, -0.29); lid.rotation.x = -lean;
    RB(lid, 1.16, 0.58, 0.07, 0.035, green, 0, 0.29, -0.035, 4);
    RB(lid, 0.98, 0.42, 0.03, 0.014, green2, 0, 0.3, -0.006, 3);
    RB(lid, 0.09, 0.06, 0.02, 0.006, st, 0, 0.56, 0.002);
    add(s, mergeGeometries([-0.4, 0.4].map((x) => barGeo([x - 0.07, 0.232, -0.3], [x + 0.07, 0.232, -0.3], 0.016))), st); // hinges
    // side flaps
    const flap = new THREE.Shape(); flap.moveTo(0, 0); flap.lineTo(0.37, 0.004); flap.lineTo(0.37, 0.25); flap.lineTo(0.2, 0.5); flap.lineTo(-0.07, 0.5); flap.closePath();
    for (const k of [-1, 1]) {
      const f = add(s, new THREE.ExtrudeGeometry(flap, { depth: 0.012, bevelEnabled: false }).rotateY(-PI / 2), green2, k * 0.572 + 0.006, 0.232, -0.29);
      f.rotation.y = k * 0.16;
    }
    // fuel tank on the front: pump at the left end, valve and wheel at the right, feed pipe up and over to the burner
    const tz = 0.385, ty = 0.125;
    const tank = lathe(s, [[0, 0], [0.05, 0.004], [0.078, 0.025], [0.086, 0.055], [0.086, 0.345], [0.078, 0.375], [0.05, 0.396], [0, 0.4]], red, 28);
    tank.rotation.z = -PI / 2; tank.position.set(-0.47, ty, tz);
    add(s, mergeGeometries([barGeo([-0.53, ty, tz], [-0.47, ty, tz], 0.02, 12), place(new THREE.SphereGeometry(0.032, 14, 10), -0.545, ty, tz),
      place(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 14), -0.3, ty + 0.07, tz + 0.058, 0.7, 0, 0), barGeo([-0.07, ty, tz], [0.0, ty, tz], 0.03, 12)]), br);
    const hooks: THREE.BufferGeometry[] = [];
    for (const x of [-0.39, -0.15]) hooks.push(place(new THREE.CylinderGeometry(0.089, 0.089, 0.03, 28, 1, true), x, ty, tz, 0, 0, PI / 2), new THREE.BoxGeometry(0.03, 0.13, 0.012).translate(x, 0.185, 0.297), new THREE.BoxGeometry(0.03, 0.012, 0.1).translate(x, 0.214, 0.34));
    hooks.push(new THREE.TubeGeometry(tube([[0.0, ty + 0.02, tz], [0.02, 0.27, 0.36], [0.07, 0.32, 0.27], [0.16, 0.3, 0.12], [0.2, 0.262, 0.06]]), 28, 0.012, 8));
    add(s, mergeGeometries(hooks), st);
    const wheel = add(s, flute(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 24), 8, 0.09), blk, 0.0, ty, tz + 0.05); wheel.rotation.x = PI / 2;
    C(s, 0.022, 0.022, 0.012, st, 0.0, ty, tz + 0.068, 12).rotation.x = PI / 2;
    // second burner's knob and a blank name plate on the front
    const knob = add(s, flute(new THREE.CylinderGeometry(0.052, 0.058, 0.04, 24), 8, 0.07), red, 0.4, 0.13, 0.305); knob.rotation.x = PI / 2;
    RB(s, 0.2, 0.07, 0.012, 0.005, st, 0.19, 0.13, 0.291);
    eyesAt(lid, 0.1, [-1, 1].map((k) => [k * 0.15, 0.36, 0.011, 0, 0, 1]));
  },
};
