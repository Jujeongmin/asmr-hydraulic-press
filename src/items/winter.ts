// Zone 30: Winter Holiday. Glass ornaments shatter, cookies crumble, wool squashes.
// Everything is shown the way it sits in a holiday shop window: knitted things stuffed and standing, cookies upright.
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, B, RB, lathe, sub, mat, gloss, gold, soft, glassShell, pillowCyl, flute,
  taperTube, starShape, planarUV, eyesAt, canvasTex, dustTex, swirlTex, type Builder, type G,
} from "./kit";

const TAU = Math.PI * 2;
const UP = V3(0, 1, 0);
type Ctx = CanvasRenderingContext2D;

// ---------- local helpers ----------
/** Repeatable random numbers, so an item looks the same every time it spawns. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Move a loose geometry into place (rotate, then translate) before it is merged with others. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Point a loose geometry's +y along `dir` and move its origin to `at`. */
function aimed<T extends THREE.BufferGeometry>(geo: T, at: THREE.Vector3, dir: THREE.Vector3): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), V3(1, 1, 1)));
  return geo;
}
/** Many small pieces as one geometry (indexed and non-indexed pieces may be mixed). */
const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q)));
/** One mesh per colour. */
function batch(g: G, lists: THREE.BufferGeometry[][], mats: THREE.Material[]) {
  lists.forEach((list, i) => { if (list.length) add(g, join(list), mats[i]); });
}
/** Round rope through the given points with rounded ends; `ridges` adds soft beads along it (piped icing). */
function rope(pts: number[][], r: number, ridges = 0, tub = 48, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, r * cap * (1 + (ridges ? 0.13 * Math.sin(t * TAU * ridges) : 0)));
  }, tub, rad);
}
/** Short straight bar with round ends between two points. */
const bar = (a: number[], b: number[], r: number) => rope([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], r, 0, 10, 6);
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
/** Googly eye spots given in the space of a part (`src`), stored on the item itself. Call before flatten. */
function eyesFrom(g: THREE.Group, src: THREE.Object3D, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  eyesAt(g, r, pts.map((q) => {
    const p = src.localToWorld(V3(q[0], q[1], q[2])), n = V3(q[3] ?? 0, q[4] ?? 0, q[5] ?? 1).transformDirection(src.matrixWorld);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
/** Lift a part so its lowest point rests on the plate. */
function settle(part: THREE.Object3D) {
  part.updateMatrixWorld(true);
  part.position.y -= new THREE.Box3().setFromObject(part, true).min.y;
  part.updateMatrixWorld(true);
}
/** Make the normals match along the u seam of a grid (rows x W vertices), so no line shows where the surface closes. */
function closeSeam(geo: THREE.BufferGeometry, rows: number, W: number) {
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) {
    const a = i * W, b = a + W - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
/**
 * Surface of revolution whose radius and height may change with the angle (branch tips, drooping skirts).
 * f(t, a) -> [radius, height]; t runs 0 (bottom) .. 1 (top), a is the angle from the front (+z) toward +x. The seam is at the back.
 */
function revolve(rows: number, seg: number, f: (t: number, a: number) => number[], uRep = 1, vRep = 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const t = i / rows, a = -Math.PI + (j / seg) * TAU, [r, y] = f(t, a);
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push((j / seg) * uRep, t * vRep);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  closeSeam(geo, rows, W);
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (const [i, s] of [[0, -1], [rows, 1]]) if (f(i / rows, 0)[0] < 1e-3) for (let j = 0; j <= seg; j++) n.setXYZ(i * W + j, 0, s, 0);
  return geo;
}
/** Hand-packed ball: a sphere with soft lumps (snowball, tuft of beard). Smooth all the way round. */
function lumpyBall(r: number, seed: number, amp = 0.06, f = 4.5, ws = 40, hs = 28) {
  const geo = new THREE.SphereGeometry(1, ws, hs);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.7, b = seed * 2.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 1 + amp * Math.sin(f * x + a) * Math.sin(f * y + b) * Math.sin(f * z + a * 0.6)
      + amp * 0.45 * Math.sin(2.3 * f * x + b) * Math.sin(2.1 * f * y + a) * Math.sin(2.6 * f * z + b);
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  geo.computeVertexNormals();
  closeSeam(geo, hs, ws + 1);
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= ws; j++) { n.setXYZ(j, 0, 1, 0); n.setXYZ(hs * (ws + 1) + j, 0, -1, 0); }
  return geo;
}
/** Fleecy surface: push every point out along its normal by a soft noise (the normals stay smooth). */
function fluff<T extends THREE.BufferGeometry>(geo: T, amp: number, f: number, seed = 1): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = amp * (Math.sin(f * x + seed) * Math.sin(f * y + seed * 2.3) * Math.sin(f * z + seed * 0.7)
      + 0.5 * Math.sin(2.2 * f * x + seed * 3.1) * Math.sin(1.9 * f * y) * Math.sin(2.4 * f * z + seed));
    pos.setXYZ(i, x + nor.getX(i) * k, y + nor.getY(i) * k, z + nor.getZ(i) * k);
  }
  return geo;
}
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
/** Points of a quadratic curve from p0 to p1 (p0 itself left out). */
const quad = (p0: number[], c: number[], p1: number[], n: number) =>
  Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]; });
/**
 * A flat outline cut out of thick dough or stuffed felt: `depth` thick (centred on z = 0) with rounded edges.
 * uv = [x0, y0, w, h]: the texture is laid over the front (w may be negative to mirror it). `tri` also wraps it round the sides.
 */
function slab(outline: number[][], depth: number, bevel: number, uv: number[], tri = false) {
  const pts: THREE.Vector2[] = [];
  for (const [x, y] of outline) { const l = pts[pts.length - 1]; if (!l || Math.hypot(l.x - x, l.y - y) > 1e-3) pts.push(new THREE.Vector2(x, y)); }
  if (pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-3) pts.pop();
  const inner = Math.max(0.002, depth - 2 * bevel);
  const ex = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: inner, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, steps: 1 });
  ex.translate(0, 0, -inner / 2); ex.deleteAttribute("normal"); ex.deleteAttribute("uv");
  const geo = mergeVertices(ex, 1e-4); geo.computeVertexNormals();
  const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute, st = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    let a = pos.getX(i), b = pos.getY(i);
    if (tri && Math.abs(nor.getZ(i)) < 0.5) { if (Math.abs(nor.getX(i)) > Math.abs(nor.getY(i))) a = pos.getZ(i); else b = pos.getZ(i); }
    st[i * 2] = (a - uv[0]) / uv[2]; st[i * 2 + 1] = (b - uv[1]) / uv[3];
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(st, 2));
  return geo;
}
/** Zigzag from a to b on the plane z (piped icing): n waves, `amp` to each side. */
function wave(a: number[], b: number[], n: number, amp: number, z: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), pts: number[][] = [];
  for (let i = 0; i <= n * 2; i++) {
    const t = i / (n * 2), k = i % 2 ? (i % 4 === 1 ? 1 : -1) : 0;
    pts.push([a[0] + dx * t - (dy / l) * amp * k, a[1] + dy * t + (dx / l) * amp * k, z]);
  }
  return pts;
}
/** Where a ball of radius r comes to rest on top of other balls ([centre, radius] each). */
function restOn(balls: [THREE.Vector3, number][], r: number) {
  const p = V3(0, 0, 0);
  for (const [c] of balls) p.addScaledVector(c, 1 / balls.length);
  p.y += 1;
  for (let k = 0; k < 200; k++) for (const [c, cr] of balls) p.sub(c).setLength(cr + r).add(c);
  return p;
}
/** One candy cane standing along +y from its foot, hook curling toward +x. */
function caneGeo(L: number, R: number, r: number) {
  const pts: number[][] = [[0, 0, 0], [0, L * 0.35, 0], [0, L * 0.7, 0]];
  for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push([R + Math.cos(a) * R, L + Math.sin(a) * R, 0]); }
  pts.push([2 * R, L - R * 0.45, 0]);
  return rope(pts, r, 0, 72, 12);
}
/** Ribbon bow loop: a teardrop along +x, thin at the knot (origin), fat at the far end. */
function bowLoop(L: number, H: number, T: number) {
  const ws = 20, hs = 12, geo = new THREE.SphereGeometry(1, ws, hs);
  geo.rotateZ(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 1) / 2, k = 0.3 + 0.7 * Math.sin((Math.min(1, u * 1.25) * Math.PI) / 2);
    pos.setXYZ(i, u * L, pos.getY(i) * H * k, pos.getZ(i) * T * k);
  }
  geo.computeVertexNormals(); closeSeam(geo, hs, ws + 1);
  return geo;
}
/** Holly leaf outline along +x from its base: spiky edges. */
function hollyOutline(L: number, W: number) {
  const xs = [0, 0.14, 0.3, 0.46, 0.62, 0.78, 0.9, 1], ws = [0.12, 1, 0.5, 1, 0.5, 0.85, 0.35, 0];
  const top = xs.map((x, i) => [x * L, ws[i] * W]);
  return [...top, ...top.slice(0, -1).reverse().map(([x, y]) => [x, -y])];
}
/** Sugar gumdrop: a little dome, bottom at y = 0. */
const gumdropGeo = (s: number) =>
  new THREE.LatheGeometry([[0, 0], [0.045, 0], [0.052, 0.014], [0.045, 0.05], [0.027, 0.076], [0, 0.084]].map(([x, y]) => new THREE.Vector2(x * s, y * s)), 20);

// ---------- shared looks ----------
const icing = () => mat("winterIcing", 0xfff6e8, 0.42, 0, { emissive: 0x6e665a, emissiveIntensity: 0.35 });
const gingerTex = () => {
  const t = canvasTex("winterGingerTex", 256, 256, (c, w, h) => {
    c.fillStyle = "#a2541c"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1700; i++) {
      c.globalAlpha = 0.3 + Math.random() * 0.3; c.fillStyle = i % 3 ? "#7c3c10" : "#c9803a";
      const s = 1 + Math.random() * 2.2; c.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    c.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const ginger = () => M("winterGinger", { map: gingerTex(), roughness: 0.82, emissive: 0x3a1804, emissiveIntensity: 0.4 });
const CANDY = [0xe3142a, 0x1fa648, 0xffc21a, 0x1b84f5];
const candyMats = () => CANDY.map((c, i) => gloss("winterCandy" + i, c, 0.18, { emissive: c, emissiveIntensity: 0.14 }));
/** Red and white diagonal stripes that tile, so they wind round a tube as a spiral. */
function caneMat() {
  const tex = canvasTex("winterCaneTex", 128, 128, (c, w, h) => {
    c.fillStyle = "#fff8f0"; c.fillRect(0, 0, w, h);
    const band = (x0: number, bw: number) => {
      c.fillStyle = "#e3142a";
      for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(x0 + o, 0); c.lineTo(x0 + o + bw, 0); c.lineTo(x0 + o + bw + w, h); c.lineTo(x0 + o + w, h); c.closePath(); c.fill(); }
    };
    band(0, 30); band(64, 30); band(42, 7); band(106, 7);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  return M("winterCane", { map: tex, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys);
}
/** Knitted look: rows of little V stitches drawn over whatever colours are already there. */
function knit(c: Ctx, w: number, h: number, step: number) {
  c.lineCap = "round"; c.lineWidth = step * 0.26;
  for (let y = -step; y < h + step; y += step) for (let x = 0; x < w + step; x += step) {
    c.strokeStyle = "rgba(0,0,0,0.2)"; c.beginPath(); c.moveTo(x, y); c.lineTo(x + step / 2, y + step * 0.8); c.lineTo(x + step, y); c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.15)"; c.beginPath(); c.moveTo(x + step * 0.14, y - step * 0.2); c.lineTo(x + step / 2, y + step * 0.45); c.stroke();
  }
}
/** Six-armed snowflake. */
function flake(c: Ctx, x: number, y: number, r: number, col: string, lw: number) {
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6, dx = Math.cos(a), dy = Math.sin(a);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * r, y + dy * r); c.stroke();
    for (const s of [-1, 1]) {
      const b = a + s * 0.75;
      c.beginPath(); c.moveTo(x + dx * r * 0.58, y + dy * r * 0.58); c.lineTo(x + dx * r * 0.58 + Math.cos(b) * r * 0.32, y + dy * r * 0.58 + Math.sin(b) * r * 0.32); c.stroke();
    }
  }
}
const firTex = () => {
  const t = canvasTex("winterFirTex", 256, 256, (c, w, h) => {
    c.fillStyle = "#156c30"; c.fillRect(0, 0, w, h); c.lineCap = "round";
    for (let i = 0; i < 950; i++) {
      c.strokeStyle = i % 3 === 0 ? "#0b4a20" : i % 3 === 1 ? "#33a650" : "#1f8a3c"; c.globalAlpha = 0.5 + Math.random() * 0.4; c.lineWidth = 1 + Math.random() * 1.6;
      const x = Math.random() * w, y = Math.random() * h, a = Math.PI / 2 + (Math.random() - 0.5) * 1.4, l = 8 + Math.random() * 12;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    c.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const fir = () => M("winterFir", { map: firTex(), roughness: 0.75, emissive: 0x0b3a18, emissiveIntensity: 0.45 });
const snow = () => M("winterSnow", {
  map: dustTex("winterSnowTex", "#cbd9ef", ["#ffffff", "#9fbbe4", "#eaf2ff"], 2600), bumpMap: dustTex("winterSnowBump", "#808080", ["#ffffff", "#2c2c2c"], 2600), bumpScale: 1.3,
  roughness: 0.95, emissive: 0x7f9cc4, emissiveIntensity: 0.14,
});
const fleece = () => soft("winterFleece", dustTex("winterFleeceTex", "#f1ede4", ["#ffffff", "#d6cfc0", "#fffaf0"], 2200));

/** Gingerbread man outline: 0.94 wide, 1.0 tall, feet on y = 0. */
function manOutline() {
  const R: number[][] = [[0, 0.25], ...quad([0, 0.25], [0.09, 0.2], [0.13, 0.1], 6), ...arc(0.23, 0.1, 0.1, Math.PI, TAU, 12),
    ...quad([0.33, 0.1], [0.3, 0.27], [0.175, 0.37], 6), ...quad([0.175, 0.37], [0.16, 0.44], [0.25, 0.446], 5),
    ...arc(0.385, 0.532, 0.086, -Math.PI / 2, Math.PI / 2, 10), ...quad([0.385, 0.618], [0.17, 0.6], [0.09, 0.622], 5), ...arc(0, 0.8, 0.2, -1.1, Math.PI / 2, 16)];
  return [...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
}

export const winter: Record<string, Builder> = {
  // Four glass tree ornaments in a little heap: painted bands and snowflakes, gold caps with hanging loops.
  baubles(g) {
    const cap = gold("winterCapGold");
    const skin = (key: string, draw: (c: Ctx, w: number, h: number) => void) => {
      const t = canvasTex(key + "Tex", 512, 256, draw);
      return M(key, { map: t, roughness: 0.13, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 }, Phys);
    };
    const dots = (c: Ctx, w: number, y: number, n: number, r: number) => { for (let i = 0; i < n; i++) { c.beginPath(); c.arc((i + 0.5) * (w / n), y, r, 0, 7); c.fill(); } };
    const red = skin("winterBallRed", (c, w, h) => {
      c.fillStyle = "#cf101e"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#fff6e6"; c.lineWidth = 8; c.lineJoin = "round"; c.beginPath();
      for (let i = 0; i <= 32; i++) { const x = (i / 32) * w, y = h / 2 + (i % 2 ? -16 : 16); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      c.fillStyle = "#ffcf40"; c.fillRect(0, h / 2 - 42, w, 6); c.fillRect(0, h / 2 + 36, w, 6);
      c.fillStyle = "#fff6e6"; dots(c, w, h / 2 - 62, 16, 6); dots(c, w, h / 2 + 62, 16, 6);
    });
    const teal = skin("winterBallTeal", (c, w, h) => {
      c.fillStyle = "#0c8a98"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) flake(c, (i + 0.5) * (w / 6), h / 2, 30, "#f4fbff", 5);
      c.fillStyle = "#f4fbff"; dots(c, w, h / 2 - 62, 12, 5); dots(c, w, h / 2 + 62, 12, 5);
    });
    const amber = skin("winterBallGold", (c, w, h) => {
      c.fillStyle = "#e9a40c"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#c8141e"; c.fillRect(0, h * 0.4, w, h * 0.2);
      c.fillStyle = "#fff6e6"; c.fillRect(0, h * 0.4 - 6, w, 6); c.fillRect(0, h * 0.6, w, 6); dots(c, w, h / 2, 14, 7);
    });
    const green = skin("winterBallGreen", (c, w, h) => {
      c.fillStyle = "#14903a"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffd24a"; for (let i = 0; i < 16; i++) c.fillRect((i + 0.5) * (w / 16) - 2, 0, 4, h);
      c.fillStyle = "#e3142a"; dots(c, w, h / 2, 16, 8);
    });
    const bA = V3(-0.25, 0.3, 0.14), bB = V3(0.3, 0.25, 0.08), bC = V3(0.01, 0.22, -0.3), top = restOn([[bA, 0.3], [bB, 0.25], [bC, 0.22]], 0.17);
    const ball = (c: THREE.Vector3, r: number, m: THREE.Material, rx: number, rz: number) => {
      const p = sub(g, c.x, c.y, c.z); p.rotation.set(rx, 0, rz);
      add(p, new THREE.SphereGeometry(r, 48, 32), m);
      add(p, flute(new THREE.CylinderGeometry(r * 0.2, r * 0.25, r * 0.2, 24, 1), 12, 0.07), cap, 0, r * 1.06, 0);
      add(p, new THREE.TorusGeometry(r * 0.1, r * 0.024, 8, 20), cap, 0, r * 1.23, 0);
    };
    ball(bA, 0.3, red, 0.3, 0.5); ball(bB, 0.25, teal, 0.2, -0.7); ball(bC, 0.22, amber, -0.6, 0.2); ball(top, 0.17, green, 0.1, -0.3);
    const eye = (nx: number, ny: number, nz: number) => { const n = V3(nx, ny, nz).normalize(); return [bA.x + n.x * 0.3, bA.y + n.y * 0.3, bA.z + n.z * 0.3, n.x, n.y, n.z]; };
    eyesAt(g, 0.075, [eye(-0.3, 0.12, 0.95), eye(0.22, 0.12, 0.95)]);
    flatten(g);
  },
  // Classic gingerbread man cookie standing up: piped icing cuffs and smile, gumdrop buttons, a red candy bow tie.
  gingerbread(g) {
    const D = 0.15, zf = D / 2, ice: THREE.BufferGeometry[] = [];
    add(g, slab(manOutline(), D, 0.035, [-0.5, 0, 1, 1]), ginger());
    for (const s of [-1, 1]) {
      ice.push(rope(wave([s * 0.33, 0.478], [s * 0.33, 0.585], 3, 0.02, zf + 0.006), 0.014, 0, 40, 8));
      ice.push(rope(wave([s * 0.13, 0.15], [s * 0.3, 0.162], 4, 0.02, zf + 0.006), 0.014, 0, 40, 8));
    }
    const smile: number[][] = [];
    for (let i = 0; i <= 10; i++) { const a = ((215 + i * 11) * Math.PI) / 180; smile.push([Math.cos(a) * 0.1, 0.835 + Math.sin(a) * 0.1, zf + 0.005]); }
    ice.push(rope(smile, 0.013, 0, 40, 8));
    add(g, join(ice), icing());
    const [red, green] = candyMats();
    S(g, 0.042, green, 0, 0.5, zf, 1, 1, 0.75, 16, 12); S(g, 0.042, red, 0, 0.385, zf, 1, 1, 0.75, 16, 12);
    for (const s of [-1, 1]) {
      const wing = add(g, new THREE.ConeGeometry(0.042, 0.085, 14), red, s * 0.048, 0.618, zf + 0.008);
      wing.rotation.z = (s * Math.PI) / 2; wing.scale.set(1, 1, 0.45);
    }
    S(g, 0.022, red, 0, 0.618, zf + 0.012, 1, 1, 0.8, 12, 8);
    const blush = mat("winterBlush", 0xf0705a, 0.7, 0, { emissive: 0x5a1408, emissiveIntensity: 0.3 });
    for (const s of [-1, 1]) S(g, 0.03, blush, s * 0.135, 0.785, zf - 0.004, 1, 0.7, 0.3, 12, 8);
    eyesAt(g, 0.055, [[-0.075, 0.855, zf + 0.002], [0.075, 0.855, zf + 0.002]]);
    flatten(g);
  },
  // Stuffed Christmas stocking standing on its sole: red knit with a green toe and heel, a fleecy white cuff,
  // and a candy cane and a wrapped present poking out of the top.
  stocking(g) {
    const o = [[-0.3, 0.9], ...arc(-0.15, 0.17, 0.17, Math.PI, 1.5 * Math.PI, 10), ...arc(0.36, 0.155, 0.155, 1.5 * Math.PI, TAU + 1.4, 16),
      ...quad([0.386, 0.308], [0.1, 0.36], [0.085, 0.56], 8), [0.08, 0.9]].map(([x, y]) => [x - 0.1, y]);
    const tex = canvasTex("winterStockingTex", 512, 512, (c, w, h) => {
      const X = (x: number) => (x + 0.5) * w, Y = (y: number) => (1 - y) * h;
      c.fillStyle = "#b80d18"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#15883a";
      c.beginPath(); c.arc(X(0.33), Y(0.13), 0.21 * w, 0, 7); c.fill();
      c.beginPath(); c.arc(X(-0.37), Y(0.1), 0.17 * w, 0, 7); c.fill();
      c.fillStyle = "#fff4e2"; c.fillRect(0, Y(0.545), w, 0.035 * h); c.fillRect(0, Y(0.445), w, 0.02 * h);
      c.fillStyle = "#15883a"; c.fillRect(0, Y(0.5), w, 0.025 * h);
      knit(c, w, h, 12);
    });
    const wool = M("winterStocking", { map: tex, roughness: 0.9, sheen: 0.3, sheenColor: 0xff7070, sheenRoughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05 }, Phys);
    add(g, slab(o, 0.28, 0.08, [-0.5, 0, 1, 1]), wool);
    add(g, fluff(new RoundedBoxGeometry(0.47, 0.24, 0.4, 8, 0.11), 0.014, 13, 2), fleece(), -0.21, 0.9, 0);
    add(g, new THREE.TorusGeometry(0.05, 0.014, 8, 20), mat("winterStockingLoop", 0xc5111d, 0.8), -0.465, 0.96, 0);
    add(g, caneGeo(0.25, 0.06, 0.03), caneMat(), -0.31, 0.86, 0.03).rotation.set(0, Math.PI, -0.18);
    const gift = sub(g, -0.11, 1.035, 0.0); gift.rotation.set(0.25, 0.5, -0.3);
    RB(gift, 0.19, 0.19, 0.19, 0.025, gloss("winterGift", 0x16963c, 0.3, { emissive: 0x06401a, emissiveIntensity: 0.35 }), 0, 0, 0);
    const ribbon = gold("winterRibbon");
    RB(gift, 0.196, 0.196, 0.045, 0.01, ribbon, 0, 0, 0, 2); RB(gift, 0.045, 0.196, 0.196, 0.01, ribbon, 0, 0, 0, 2);
    eyesAt(g, 0.06, [[-0.275, 0.665, 0.142, -0.15, 0, 1], [-0.145, 0.665, 0.142, 0.15, 0, 1]]);
    flatten(g);
  },
  // Tabletop Christmas tree in a red pot: three drooping tiers of branches, a ball on every tip, fairy lights, a gold star.
  minitree(g) {
    const pot = gloss("winterPot", 0xc8121e, 0.25, { emissive: 0x52060a, emissiveIntensity: 0.35 }), needles = fir(), rnd = rng(5);
    lathe(g, [[0, 0.002], [0.165, 0.002], [0.185, 0.02], [0.225, 0.19], [0.25, 0.195], [0.255, 0.235], [0.235, 0.25], [0.2, 0.235], [0, 0.235]], pot, 40);
    add(g, new THREE.TorusGeometry(0.252, 0.014, 8, 40), gold("winterTrim"), 0, 0.215, 0).rotation.x = Math.PI / 2;
    C(g, 0.05, 0.06, 0.12, mat("winterTrunk", 0x6a4020, 0.85), 0, 0.28, 0, 12);
    const tier = (R: number, h: number, yb: number, n: number, ph: number) => (t: number, a: number) => {
      const wob = Math.cos(n * (a + ph)), rim = R * (1 + 0.13 * wob), rimY = yb - 0.045 * wob;
      if (t < 0.12) { const u = t / 0.12; return [rim * u, rimY + (yb + 0.05 - rimY) * (1 - u)]; }
      const k = 1 - (t - 0.12) / 0.88;
      return [R * Math.pow(k, 0.85) * (1 + 0.13 * wob * k * k), yb + h * (1 - k) - 0.045 * wob * k * k];
    };
    const specs = [[0.45, 0.4, 0.28, 9, 0], [0.36, 0.36, 0.54, 8, 0.35], [0.26, 0.32, 0.76, 7, 0.1]];
    const fs = specs.map(([R, h, yb, n, ph]) => tier(R, h, yb, n, ph));
    fs.forEach((f) => add(g, revolve(30, 72, f, 6, 2), needles));
    // a ball hanging from every branch tip
    const cols = [gloss("winterTreeRed", 0xe3142a, 0.15, { emissive: 0xe3142a, emissiveIntensity: 0.15 }), gold("winterTreeGold"), gloss("winterTreeBlue", 0x1b84f5, 0.15, { emissive: 0x1b84f5, emissiveIntensity: 0.15 })];
    const balls: THREE.BufferGeometry[][] = [[], [], []];
    specs.forEach(([R, , yb, n, ph], ti) => {
      for (let j = 0; j < n; j++) {
        const a = -ph + (j / n) * TAU, rr = R * 1.13 - 0.015, br = 0.042 - ti * 0.004;
        if (ti === 1 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6) continue; // not in front of the eyes
        balls[(j + ti) % 3].push(new THREE.SphereGeometry(br, 16, 12).translate(Math.sin(a) * rr, yb - 0.045 - br * 0.75, Math.cos(a) * rr));
      }
    });
    batch(g, balls, cols);
    const lights: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 30; i++) {
      const ti = i % 3, s = 0.1 + rnd() * (ti === 2 ? 0.6 : 0.4), a = rnd() * TAU - Math.PI;
      if (ti === 0 && Math.abs(a) < 0.6) continue; // keep the face clear
      const [r, y] = fs[ti](0.12 + 0.88 * s, a);
      lights.push(new THREE.SphereGeometry(0.017, 8, 6).translate(Math.sin(a) * r, y + 0.004, Math.cos(a) * r));
    }
    add(g, join(lights), M("winterLight", { color: 0xfff2b0, emissive: 0xffd24a, emissiveIntensity: 1.6, roughness: 0.4 }));
    const star = new THREE.ExtrudeGeometry(starShape(0.1, 0.045), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
    star.translate(0, 0, -0.015);
    add(g, star, gold("winterStar", { emissive: 0x8a5a00, emissiveIntensity: 0.8 }), 0, 1.085, 0);
    const eye = (a: number) => {
      const [r, y] = fs[0](0.12 + 0.88 * 0.3, a), n = V3(Math.sin(a) * 0.88, 0.47, Math.cos(a) * 0.88).normalize();
      return [Math.sin(a) * r + n.x * 0.012, y + n.y * 0.012, Math.cos(a) * r + n.z * 0.012, n.x, n.y, n.z];
    };
    eyesAt(g, 0.065, [eye(-0.26), eye(0.26)]);
    flatten(g);
  },
  // Wooden nutcracker soldier on his stand: tall black hat with gold bands, white hair and beard, toothy jaw,
  // red jacket with gold epaulettes, blue trousers, black boots, and the lever at the back.
  nutcracker(g) {
    const red = gloss("winterNutRed", 0xc8121e, 0.3, { emissive: 0x52060a, emissiveIntensity: 0.3 });
    const blue = gloss("winterNutBlue", 0x1b4fb8, 0.3, { emissive: 0x08204f, emissiveIntensity: 0.3 });
    const black = gloss("winterNutBlack", 0x17171c, 0.25);
    const skin = mat("winterNutSkin", 0xf0b088, 0.55, 0, { emissive: 0x5a2a14, emissiveIntensity: 0.3 });
    const hair = soft("winterNutHair", dustTex("winterNutHairTex", "#f3efe6", ["#ffffff", "#d8d0c2"], 1800));
    const brass = gold("winterNutGold");
    add(g, pillowCyl(0.28, 0.07, 0.02, 0), gloss("winterNutBase", 0x136b38, 0.3, { emissive: 0x06301a, emissiveIntensity: 0.3 }));
    for (const s of [-1, 1]) {
      add(g, pillowCyl(0.074, 0.15, 0.02, 0), black, s * 0.088, 0.065, 0);
      S(g, 0.066, black, s * 0.088, 0.108, 0.05, 1, 0.6, 1.35, 16, 12);
      add(g, pillowCyl(0.066, 0.2, 0.01, 0), blue, s * 0.088, 0.2, 0);
      add(g, pillowCyl(0.056, 0.27, 0.025, 0), red, s * 0.268, 0.385, 0);
      C(g, 0.06, 0.06, 0.045, brass, s * 0.268, 0.42, 0, 20);
      S(g, 0.052, skin, s * 0.268, 0.37, 0, 1, 1, 1, 16, 12);
      S(g, 0.078, brass, s * 0.262, 0.662, 0, 1.15, 0.45, 1.15, 20, 12);
      add(g, lumpyBall(0.07, 3 + s, 0.08, 6, 20, 14), hair, s * 0.155, 0.75, -0.01).scale.set(0.75, 1.35, 1);
      add(g, rope([[s * 0.012, 0.782, 0.168], [s * 0.06, 0.772, 0.16], [s * 0.11, 0.782, 0.135], [s * 0.142, 0.806, 0.1]], 0.02, 0, 24, 8), black);
    }
    lathe(g, [[0, 0.37], [0.2, 0.37], [0.212, 0.385], [0.2, 0.5], [0.212, 0.63], [0.195, 0.67], [0.1, 0.7], [0, 0.7]], red, 40);
    C(g, 0.207, 0.205, 0.05, black, 0, 0.475, 0, 40);
    RB(g, 0.075, 0.065, 0.02, 0.012, brass, 0, 0.475, 0.205, 2);
    S(g, 0.022, brass, 0, 0.545, 0.206, 1, 1, 0.7, 12, 8); S(g, 0.022, brass, 0, 0.415, 0.207, 1, 1, 0.7, 12, 8);
    add(g, pillowCyl(0.165, 0.25, 0.05, 0.02), skin, 0, 0.68, 0);
    S(g, 0.16, hair, 0, 0.78, -0.045, 1.08, 0.85, 0.9, 24, 16);
    add(g, lumpyBall(0.1, 5, 0.07, 6, 24, 16), hair, 0, 0.635, 0.135).scale.set(1.25, 1, 0.6);
    const teeth = canvasTex("winterNutTeeth", 128, 64, (c, w, h) => {
      c.fillStyle = "#fffdf6"; c.fillRect(0, 0, w, h); c.strokeStyle = "#3a1a12"; c.lineWidth = 8; c.strokeRect(0, 0, w, h);
      c.lineWidth = 4; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2);
      for (let i = 1; i < 5; i++) { c.moveTo((i * w) / 5, 0); c.lineTo((i * w) / 5, h); }
      c.stroke();
    });
    RB(g, 0.125, 0.05, 0.03, 0.01, M("winterNutTeethM", { map: teeth, roughness: 0.4, emissive: 0xffffff, emissiveMap: teeth, emissiveIntensity: 0.2 }), 0, 0.735, 0.156, 2);
    S(g, 0.03, mat("winterNutNose", 0xe88a68, 0.5, 0, { emissive: 0x5a2010, emissiveIntensity: 0.3 }), 0, 0.808, 0.17, 1, 1, 1, 14, 10);
    lathe(g, [[0, 0.925], [0.174, 0.925], [0.178, 0.94], [0.19, 1.13], [0.176, 1.15], [0, 1.15]], black, 40);
    C(g, 0.205, 0.205, 0.014, black, 0, 0.928, 0.035, 32);
    add(g, new THREE.TorusGeometry(0.18, 0.015, 8, 40), brass, 0, 0.955, 0).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.189, 0.012, 8, 40), brass, 0, 1.125, 0).rotation.x = Math.PI / 2;
    add(g, new THREE.ExtrudeGeometry(starShape(0.045, 0.02), { depth: 0.012, bevelEnabled: false }), brass, 0, 1.04, 0.178);
    S(g, 0.035, brass, 0, 1.165, 0, 1, 1, 1, 16, 12);
    RB(g, 0.05, 0.36, 0.04, 0.015, red, 0, 0.52, -0.27, 2).rotation.x = 0.46;
    eyesAt(g, 0.048, [[-0.068, 0.865, 0.152, -0.4, 0, 0.92], [0.068, 0.865, 0.152, 0.4, 0, 0.92]]);
    flatten(g);
  },
  // A pair of stuffed blue knitted mittens standing on their ribbed cuffs, a snowflake on each, joined by a cord.
  mittens(g) {
    const tex = canvasTex("winterMittenTex", 256, 256, (c, w, h) => {
      const X = (x: number) => ((x + 0.25) / 0.65) * w, Y = (y: number) => (1 - (y - 0.1) / 0.8) * h;
      c.fillStyle = "#1a5fc4"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#f4f8ff"; c.fillRect(0, Y(0.37), w, 5); c.fillRect(0, Y(0.25), w, 5);
      c.strokeStyle = "#f4f8ff"; c.lineWidth = 5; c.lineJoin = "round"; c.beginPath();
      for (let i = 0; i <= 16; i++) { const x = (i / 16) * w, y = Y(i % 2 ? 0.335 : 0.275); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      flake(c, X(0), Y(0.5), 32, "#f4f8ff", 5);
      knit(c, w, h, 8);
    });
    const wool = M("winterMitten", { map: tex, roughness: 0.9, sheen: 0.6, sheenColor: 0xa8c8ff, sheenRoughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);
    const cream = M("winterCuff", { color: 0xe4d9c2, roughness: 0.9, sheen: 0.5, sheenColor: 0xffffff, emissive: 0x5a5448, emissiveIntensity: 0.2 }, Phys);
    const pair = sub(g); pair.scale.setScalar(0.94);
    // s = 1: thumb on the +x side, s = -1: mirrored
    const mitten = (s: number, x: number, y: number, z: number, ry: number, rz: number) => {
      const p = sub(pair, x, y, z); p.rotation.set(0, ry, rz);
      const o = [[-0.165, 0.14], [0.165, 0.14], [0.19, 0.29], ...arc(0.3, 0.53, 0.068, -0.7, 2.442, 10), [0.19, 0.505], ...arc(0, 0.66, 0.19, 0, Math.PI, 20), [-0.19, 0.3]].map(([px, py]) => [px * s, py]);
      add(p, slab(o, 0.24, 0.055, [-0.25 * s, 0.1, 0.65 * s, 0.8]), wool);
      const cuff = flute(pillowCyl(0.172, 0.21, 0.05, 0.02, 48), 14, 0.05); cuff.scale(1, 1, 0.74);
      add(p, cuff, cream);
      return p;
    };
    mitten(-1, -0.215, 0, -0.03, 0.22, 0);
    const front = mitten(1, 0.235, 0.012, 0.05, -0.12, 0.07);
    add(pair, rope([[-0.2, 0.07, 0.1], [-0.17, 0.02, 0.22], [-0.05, 0.012, 0.33], [0.1, 0.012, 0.34], [0.2, 0.025, 0.27], [0.235, 0.08, 0.17]], 0.012, 0, 48, 6), cream);
    eyesFrom(g, front, 0.062, [[-0.075, 0.68, 0.122], [0.075, 0.68, 0.122]]);
    flatten(g);
  },
  // Fir wreath standing on its edge: bushy needles all the way round, red berries, gold balls and a big red bow at the bottom.
  wreath(g) {
    const w = sub(g), R = 0.33, r = 0.115, rnd = rng(11);
    const dark = fir(), light = mat("winterFirLight", 0x278a3c, 0.7, 0, { emissive: 0x0f4a1e, emissiveIntensity: 0.45 });
    add(w, new THREE.TorusGeometry(R, r, 16, 56), dark);
    const eyes = [-1, 1].map((s) => [s * R * Math.sin(0.29), R * Math.cos(0.29), r + 0.004, s * 0.12, 0.1, 1]);
    const tufts: THREE.BufferGeometry[][] = [[], []], N = 210;
    for (let i = 0; i < N; i++) {
      const ph = (i / N) * TAU + rnd() * 0.06, th = rnd() * TAU; // round the ring, round the tube
      const rad = V3(Math.cos(ph), Math.sin(ph), 0), tan = V3(-Math.sin(ph), Math.cos(ph), 0);
      const out = rad.clone().multiplyScalar(Math.cos(th)).add(V3(0, 0, Math.sin(th)));
      const base = rad.clone().multiplyScalar(R).addScaledVector(out, r * 0.8);
      const dir = out.clone().addScaledVector(tan, 0.8 + rnd() * 0.6).normalize(), len = 0.12 + rnd() * 0.07;
      const tip = base.clone().addScaledVector(dir, len);
      // keep the two eye spots clear
      if (Math.max(base.z, tip.z) > 0.03 && eyes.some((e) => Math.hypot(base.x - e[0], base.y - e[1]) < 0.105 || Math.hypot(tip.x - e[0], tip.y - e[1]) < 0.105)) continue;
      const cone = new THREE.ConeGeometry(0.03 + rnd() * 0.012, len, 5, 1); cone.translate(0, len / 2, 0);
      tufts[i % 2].push(aimed(cone, base, dir));
    }
    batch(w, tufts, [dark, light]);
    const berry = gloss("winterBerry", 0xd3121f, 0.25, { emissive: 0x5a0408, emissiveIntensity: 0.35 });
    const berries: THREE.BufferGeometry[] = [], balls: THREE.BufferGeometry[] = [];
    const at = (deg: number, k = 1) => V3(Math.cos((deg * Math.PI) / 180) * R * k, Math.sin((deg * Math.PI) / 180) * R * k, 0);
    for (const deg of [15, 165, 225, 315]) {
      const p = at(deg);
      for (const [dx, dy] of [[0, 0.034], [-0.032, -0.02], [0.032, -0.02]]) berries.push(new THREE.SphereGeometry(0.034, 14, 10).translate(p.x + dx, p.y + dy, r + 0.03));
    }
    for (const deg of [-12, 192, 42, 138]) { const p = at(deg, 1.04); balls.push(new THREE.SphereGeometry(0.052, 18, 12).translate(p.x, p.y, r + 0.035)); }
    add(w, join(berries), berry); add(w, join(balls), gold("winterWreathGold"));
    // the bow
    const bz = r + 0.05, tail = () => slab([[-0.028, 0], [0.028, 0], [0.055, -0.2], [0, -0.16], [-0.055, -0.2]], 0.02, 0.006, [0, 0, 1, 1]);
    add(w, join([
      place(bowLoop(0.27, 0.115, 0.06), 0.015, -R, bz, 0, 0, 0.32), place(bowLoop(0.27, 0.115, 0.06), -0.015, -R, bz, 0, 0, Math.PI - 0.32),
      place(tail(), 0.02, -R - 0.01, bz - 0.015, 0, 0, 0.55), place(tail(), -0.02, -R - 0.01, bz - 0.015, 0, 0, -0.55),
    ]), berry);
    S(w, 0.055, berry, 0, -R, bz + 0.01, 1.1, 0.9, 0.75, 16, 12);
    settle(w);
    eyesFrom(g, w, 0.07, eyes);
    flatten(g);
  },
  // Red holiday lantern: four glass panes, a pillar candle burning inside, pyramid roof with a brass ring, a sprig of holly.
  candlelantern(g) {
    const red = gloss("winterLanternRed", 0xc8121e, 0.25, { emissive: 0x52060a, emissiveIntensity: 0.35 }), brass = gold("winterBrass");
    RB(g, 0.58, 0.07, 0.58, 0.03, red, 0, 0.035, 0);
    RB(g, 0.5, 0.06, 0.5, 0.02, red, 0, 0.095, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) RB(g, 0.05, 0.6, 0.05, 0.015, red, sx * 0.225, 0.41, sz * 0.225, 2);
    RB(g, 0.5, 0.06, 0.5, 0.02, red, 0, 0.72, 0);
    // candle and flame
    const wax = mat("winterWax", 0xfff1d6, 0.5, 0, { emissive: 0xffc070, emissiveIntensity: 0.45 });
    add(g, pillowCyl(0.085, 0.26, 0.02, 0), wax, 0, 0.125, 0);
    S(g, 0.018, wax, 0.07, 0.35, 0.045, 1, 2, 1, 10, 8); S(g, 0.016, wax, -0.05, 0.36, 0.066, 1, 1.6, 1, 10, 8); S(g, 0.016, wax, -0.075, 0.345, -0.03, 1, 2.2, 1, 10, 8);
    C(g, 0.006, 0.006, 0.03, mat("winterWick", 0x2a2018, 0.8), 0, 0.4, 0, 6);
    lathe(g, [[0, 0.405], [0.03, 0.43], [0.036, 0.455], [0.02, 0.5], [0, 0.535]], M("winterFlame", { color: 0xffb020, emissive: 0xff8a00, emissiveIntensity: 1.6, roughness: 0.4 }), 16);
    S(g, 0.13, M("winterGlow", { color: 0xffd060, transparent: true, opacity: 0.2, depthWrite: false, emissive: 0xffb030, emissiveIntensity: 1 }), 0, 0.46, 0, 1, 1, 1, 20, 14);
    B(g, 0.43, 0.56, 0.43, glassShell("winterLanternGlass", 0xfff1c9, 0.2), 0, 0.41, 0);
    // roof, cap and carrying ring
    RB(g, 0.6, 0.03, 0.6, 0.012, brass, 0, 0.757, 0, 2);
    const roof = new THREE.ConeGeometry(0.42, 0.2, 4, 1).toNonIndexed(); roof.computeVertexNormals(); roof.rotateY(Math.PI / 4);
    add(g, roof, red, 0, 0.87, 0);
    C(g, 0.06, 0.08, 0.06, brass, 0, 0.975, 0, 20); S(g, 0.035, brass, 0, 1.02, 0, 1, 1, 1, 16, 12);
    add(g, new THREE.TorusGeometry(0.07, 0.013, 8, 28), brass, 0, 1.11, 0);
    // holly on the front
    const leaf = () => slab(hollyOutline(0.15, 0.042), 0.014, 0.004, [0, 0, 1, 1]);
    add(g, join([place(leaf(), 0.012, 0.728, 0.262, 0, 0, -0.3), place(leaf(), -0.012, 0.728, 0.262, 0, 0, Math.PI + 0.3)]), gloss("winterHolly", 0x178a3a, 0.3, { emissive: 0x06401a, emissiveIntensity: 0.35 }));
    const berry = gloss("winterBerry", 0xd3121f, 0.25, { emissive: 0x5a0408, emissiveIntensity: 0.35 });
    for (const [x, y] of [[0, 0.74], [-0.022, 0.706], [0.024, 0.71]]) S(g, 0.023, berry, x, y, 0.275, 1, 1, 1, 12, 8);
    eyesAt(g, 0.068, [[-0.085, 0.585, 0.217], [0.085, 0.585, 0.217]]);
    flatten(g);
  },
  // Snowball fight ammo: hand-packed lumpy snowballs stacked in a loose pyramid, one rolled off, crumbs of snow around.
  snowballs(g) {
    type Ball = [THREE.Vector3, number];
    const sn = snow(), rnd = rng(3), dx = -0.08, s = 0.285;
    const ball = (c: THREE.Vector3, rad: number, seed: number) => add(g, lumpyBall(rad, seed, 0.035, 4.5, 32, 22), sn, c.x, c.y, c.z).rotation.set(seed, seed * 2.1, 0);
    // bottom layer: a loose triangle of six, like a rack of billiard balls; then three in the pockets, then one on top
    const low = [[-1, 1], [0, 1], [1, 1], [-0.5, 0], [0.5, 0], [0, -1]].map(([i, k]): Ball => {
      const rad = 0.145 + rnd() * 0.014;
      return [V3(dx + i * s + (rnd() - 0.5) * 0.02, rad * 0.98, k * s * 0.87 + (rnd() - 0.5) * 0.02), rad];
    });
    const on = (from: Ball[], idx: number[], rad: number): Ball => [restOn(idx.map((i) => from[i]), rad - 0.008), rad];
    const mid = [on(low, [0, 1, 3], 0.15), on(low, [1, 2, 4], 0.146), on(low, [3, 4, 5], 0.152)], top = on(mid, [0, 1, 2], 0.15);
    [...low, ...mid, top].forEach(([c, rad], i) => ball(c, rad, i + 1));
    ball(V3(dx + 0.52, 0.125, 0.06), 0.128, 14);
    const crumbs: THREE.BufferGeometry[] = [];
    [[0.33, 0.3, 0.035], [0.42, 0.25, 0.024], [0.5, -0.12, 0.03], [-0.5, -0.05, 0.028]]
      .forEach(([x, z, rad], i) => crumbs.push(place(lumpyBall(rad, i + 11, 0.12, 5, 12, 8).scale(1, 0.7, 1), x, rad * 0.6, z, 0, i, 0)));
    add(g, join(crumbs), sn);
    const [tc, tr] = top;
    const eye = (nx: number, ny: number, nz: number) => { const n = V3(nx, ny, nz).normalize(); return [tc.x + n.x * tr, tc.y + n.y * tr, tc.z + n.z * tr, n.x, n.y, n.z]; };
    eyesAt(g, 0.056, [eye(-0.38, 0.05, 0.92), eye(0.38, 0.05, 0.92)]);
    flatten(g);
  },
  // Finale: a whole gingerbread house. Scalloped icing roof studded with candy, gumdrops along the ridge, icicles on the eaves,
  // a red candy door between two candy canes, glowing sugar windows, a peppermint over the door and a snowy chimney.
  gingerhouse(g) {
    const w = 0.44, hW = 0.5, hA = 1.02, D = 0.62, zf = D / 2, t = 0.07, L = 0.78, Dz = D + 0.16, a = Math.atan2(hA - hW, w), rnd = rng(31);
    const h = sub(g); h.scale.setScalar(0.95);
    const ux = Math.cos(a), uy = -Math.sin(a), nx = Math.sin(a), ny = Math.cos(a);
    const gb = ginger(), candy = candyMats(), ice: THREE.BufferGeometry[] = [], sweets: THREE.BufferGeometry[][] = [[], [], [], []];
    add(h, slab([[-w, 0], [w, 0], [w, hW], [0, hA], [-w, hW]], D, 0.02, [-0.5, 0, 0.8, 0.8], true), gb);
    // a point on the roof: s down the slope from the ridge, h above the top face, on the left (sd = -1) or right (1) side
    const onRoof = (sd: number, s: number, h: number, z: number) => V3(sd * (ux * s + nx * (t + h)), hA + uy * s + ny * (t + h), z);
    const xyz = (p: THREE.Vector3) => [p.x, p.y, p.z];
    const roofTex = canvasTex("winterRoofTex", 512, 512, (c, W, H) => {
      c.fillStyle = "#8e4517"; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 2600; i++) { c.globalAlpha = 0.35; c.fillStyle = i % 3 ? "#6c300c" : "#b56c2c"; c.fillRect(Math.random() * W, Math.random() * H, 2.5, 2.5); }
      c.globalAlpha = 1; c.strokeStyle = "#fff6e8"; c.lineWidth = 10; c.lineCap = "round";
      const sx = W / 5, sy = H / 6;
      for (let i = 0; i < 5; i++) for (let j = -1; j <= 6; j++) { c.beginPath(); c.ellipse(i * sx, (j + 0.5 + (i % 2) * 0.5) * sy, sx * 0.95, sy / 2, 0, -Math.PI / 2, Math.PI / 2); c.stroke(); }
      c.fillStyle = "#fff6e8"; c.beginPath(); c.moveTo(0, 0);
      for (let y = 0; y <= H; y += 8) c.lineTo(W * 0.085 + Math.sin(y * 0.074) * W * 0.022, y);
      c.lineTo(0, H); c.fill();
    });
    const roofSlab = (sd: number) => {
      const geo = new RoundedBoxGeometry(L, t, Dz, 3, 0.03), pos = geo.attributes.position as THREE.BufferAttribute, st = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) st.setXY(i, (sd * pos.getX(i)) / L + 0.5, pos.getZ(i) / Dz + 0.5);
      const c = onRoof(sd, L / 2 - 0.03, -t / 2, 0);
      return place(geo, c.x, c.y, 0, 0, 0, -sd * a);
    };
    add(h, join([roofSlab(-1), roofSlab(1)]), M("winterRoof", { map: roofTex, roughness: 0.75, emissive: 0xffffff, emissiveMap: roofTex, emissiveIntensity: 0.15 }));
    for (const sd of [-1, 1]) {
      // a sweet in the middle of every other roof tile
      for (let i = 1; i <= 3; i++) for (let j = 0; j < 6; j++) {
        const v = (j + 0.5 + (i % 2) * 0.5) / 6, s = ((i + 0.5) / 5) * L - 0.03, z = (0.5 - v) * Dz;
        if ((i + j) % 2 || v > 0.97 || (sd > 0 && Math.abs(z + 0.12) < 0.13 && s < 0.47)) continue;
        const p = onRoof(sd, s, 0.002, z);
        sweets[(i * 2 + j + (sd > 0 ? 1 : 0)) % 4].push(place(new THREE.SphereGeometry(0.036, 12, 8).scale(1, 0.6, 1), p.x, p.y, p.z, 0, 0, -sd * a));
      }
      // piped icing along the gable edges and the eaves, with icicles
      for (const z of [-Dz / 2, Dz / 2]) ice.push(rope([-0.01, L * 0.45, L - 0.045].map((s) => xyz(onRoof(sd, s, -t / 2 + 0.012, z))), 0.04, 16, 40, 8));
      const e = onRoof(sd, L - 0.035, -t / 2, 0);
      ice.push(rope([[e.x, e.y, -Dz / 2 + 0.01], [e.x, e.y, 0], [e.x, e.y, Dz / 2 - 0.01]], 0.04, 0, 30, 8));
      for (let k = 0; k < 9; k++) {
        const len = 0.05 + rnd() * 0.07, drip = new THREE.ConeGeometry(0.027, len, 8, 1);
        drip.rotateX(Math.PI); ice.push(drip.translate(e.x, e.y - 0.02 - len / 2, -0.38 + k * 0.095));
      }
    }
    ice.push(rope([[0, hA + 0.058, -Dz / 2 + 0.01], [0, hA + 0.058, 0], [0, hA + 0.058, Dz / 2 - 0.01]], 0.052, 12, 48, 10));
    [-0.33, -0.165, 0, 0.165, 0.33].forEach((z, i) => sweets[i % 2].push(gumdropGeo(0.9).translate(0, hA + 0.095, z)));
    // front wall: door, canes, windows, peppermint
    add(h, slab([[-0.1, 0], [0.1, 0], ...arc(0, 0.2, 0.1, 0, Math.PI, 12)], 0.05, 0.012, [0, 0, 1, 1]), candy[0], 0, 0, zf + 0.01);
    ice.push(rope([[-0.107, 0.01], [-0.107, 0.1], ...arc(0, 0.2, 0.107, Math.PI, 0, 10), [0.107, 0.1], [0.107, 0.01]].map(([x, y]) => [x, y, zf + 0.022]), 0.02, 22, 64, 8));
    S(h, 0.02, candy[2], 0.055, 0.14, zf + 0.038, 1, 1, 1, 12, 8);
    add(h, join([place(caneGeo(0.19, 0.045, 0.022), 0.168, 0.004, zf + 0.026), place(caneGeo(0.19, 0.045, 0.022), -0.168, 0.004, zf + 0.026, 0, Math.PI, 0)]), caneMat());
    const panes: THREE.BufferGeometry[] = [], zw = zf + 0.016;
    for (const sd of [-1, 1]) {
      const x = sd * 0.31, y = 0.4, hw = 0.06, hh = 0.065;
      panes.push(new RoundedBoxGeometry(hw * 2, hh * 2, 0.02, 2, 0.008).translate(x, y, zf + 0.004));
      panes.push(new RoundedBoxGeometry(0.02, 0.16, 0.2, 2, 0.008).translate(sd * (w + 0.004), 0.26, 0));
      for (const [p, q] of [[[x - hw, y - hh], [x + hw, y - hh]], [[x + hw, y - hh], [x + hw, y + hh]], [[x + hw, y + hh], [x - hw, y + hh]], [[x - hw, y + hh], [x - hw, y - hh]], [[x, y - hh], [x, y + hh]], [[x - hw, y], [x + hw, y]]])
        ice.push(bar([p[0], p[1], zw], [q[0], q[1], zw], 0.013));
      const xs = sd * (w + 0.016);
      for (const [p, q] of [[[0.26 - 0.08, -0.1], [0.26 - 0.08, 0.1]], [[0.26 + 0.08, -0.1], [0.26 + 0.08, 0.1]], [[0.26 - 0.08, -0.1], [0.26 + 0.08, -0.1]], [[0.26 - 0.08, 0.1], [0.26 + 0.08, 0.1]]])
        ice.push(bar([xs, p[0], p[1]], [xs, q[0], q[1]], 0.013));
    }
    add(h, join(panes), M("winterWindow", { color: 0xffd23a, emissive: 0xffa800, emissiveIntensity: 0.9, roughness: 0.3 }));
    const mint = planarUV(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 28), 0.116); mint.rotateX(Math.PI / 2);
    add(h, mint, M("winterMint", { map: swirlTex("winterMintTex", "#e3142a", "#fff8f0", 6, 0.5), roughness: 0.2, clearcoat: 1 }, Phys), 0, 0.47, zf + 0.012);
    S(h, 0.036, candy[2], 0, 0.88, zf + 0.008, 1, 1, 0.6, 14, 10);
    // gumdrops along the foot of the walls
    [[-w - 0.09, zf - 0.04], [w + 0.085, zf - 0.05], [w + 0.15, 0.1], [w + 0.155, -0.08], [-w - 0.15, 0.12], [-w - 0.155, -0.07], [w + 0.145, -0.26], [-w - 0.15, -0.25]]
      .forEach(([x, z], i) => sweets[(i * 3 + 2) % 4].push(gumdropGeo(1).translate(x, 0, z)));
    batch(h, sweets, candy);
    add(h, join(ice), icing());
    // chimney with a cap of snow
    const ch = onRoof(1, 0.3, 0, -0.12);
    RB(h, 0.13, 0.26, 0.13, 0.02, gb, ch.x, ch.y + 0.07, ch.z);
    add(h, lumpyBall(0.09, 4, 0.08, 5, 20, 14), icing(), ch.x, ch.y + 0.2, ch.z).scale.set(1, 0.5, 1);
    eyesFrom(g, h, 0.075, [[-0.095, 0.69, zf + 0.003], [0.095, 0.69, zf + 0.003]]);
    flatten(g);
  },
};
