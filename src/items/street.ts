// Zone 22: Street Food. Market snacks the way a stall hands them over: soft, saucy, some crisp.
// Shapes are custom surfaces with code-drawn skins; small pieces (seeds, noodles, flakes) are merged into one mesh per colour.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, sub, mat, gloss, gold, blobGeo, flute, taperTube, eyesAt, canvasTex, dustTex,
  type Builder, type G,
} from "./kit";

// ---------- helpers ----------
type Geo = THREE.BufferGeometry;
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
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
const tiled = (t: THREE.Texture, rx = 1, ry = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
/**
 * Surface from a function of (u, v) in 0..1, facing outward. `wrap` names the directions that close on themselves
 * ("u", "v" or "uv"): the normals are matched along that seam so no line shows.
 */
function surf(nu: number, nv: number, f: (u: number, v: number) => number[], wrap = "", uvf?: (u: number, v: number, p: number[]) => number[]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, p = f(u, v);
    pos.push(p[0], p[1], p[2]);
    if (uvf) { const q = uvf(u, v, p); uv.push(q[0], q[1]); } else uv.push(u, v);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(V3(0, 0, 0));
  let n = geo.attributes.normal as THREE.BufferAttribute, out = 0;
  for (let k = 0; k < n.count; k++) out += (pos[k * 3] - c.x) * n.getX(k) + (pos[k * 3 + 1] - c.y) * n.getY(k) + (pos[k * 3 + 2] - c.z) * n.getZ(k);
  if (out < 0) { // inside out: turn every triangle round
    for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
    geo.setIndex(idx); geo.computeVertexNormals(); n = geo.attributes.normal as THREE.BufferAttribute;
  }
  const join = (a: number, b: number) => {
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  };
  if (wrap.includes("v")) for (let i = 0; i <= nu; i++) join(i * W, i * W + nv);
  if (wrap.includes("u")) for (let j = 0; j <= nv; j++) join(j, nu * W + j);
  return geo;
}
/** Move a loose geometry into place (scale, rotate, then translate) before it is merged with others. */
function place<T extends Geo>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s)));
  return geo;
}
/** Many small pieces as one geometry (one mesh per colour keeps the mesh count low). */
function merge(list: Geo[]) {
  const mixed = list.some((q) => !q.index);
  return mergeGeometries(list.map((q) => {
    const o = mixed && q.index ? q.toNonIndexed() : q;
    for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") o.deleteAttribute(k);
    return o;
  }));
}
/** Uneven hand-made surface: pushes every vertex in or out along its normal. */
function lumpy<T extends Geo>(geo: T, amp: number, f: number, seed = 0): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const d = amp * (Math.sin(x * f + seed) * Math.sin(y * f * 1.13 + seed * 2.1) * Math.sin(z * f * 0.91 + seed * 3.3) + 0.5 * Math.sin(x * f * 2.3 + z * f * 1.7 + y * f * 1.9 + seed));
    pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** Round rope through the given points with rounded ends; `r` may change along it. */
function rope(pts: number[][], r: number | ((t: number) => number), tub = 40, rad = 6) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const rf = typeof r === "number" ? () => r : r, e = Math.min(0.25, rf(0.5) / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0005, rf(t) * cap);
  }, tub, rad);
}
/** Straight stick from a to b (radius r1 at a, r2 at b). */
function rod(a: number[], b: number[], r1: number, r2: number, seg = 8) {
  const A = V3(a[0], a[1], a[2]), B = V3(b[0], b[1], b[2]), d = B.clone().sub(A), len = d.length();
  const geo = new THREE.CylinderGeometry(r2, r1, len, seg);
  geo.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V3(1, 1, 1)));
  return geo;
}
/** Settle a tilted piece on the plate: move it so its lowest point is at y = 0. */
function rest<T extends THREE.Object3D>(o: T): T {
  o.updateMatrixWorld(true);
  o.position.y -= new THREE.Box3().setFromObject(o, true).min.y;
  o.updateMatrixWorld(true);
  return o;
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes; a tilted part would count as its whole turned box.
 */
function flatten(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    m.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); g.add(m); m.updateMatrix();
  }
  for (const c of [...g.children]) if (!(c as THREE.Mesh).isMesh) g.remove(c);
  g.updateMatrixWorld(true);
}
const ray = new THREE.Raycaster();
/** Googly eyes exactly where a ray from the front meets `target`, at the [x, y] spots given in item space. */
function eyesOn(g: THREE.Group, target: THREE.Object3D, r: number, xy: number[][]) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), dir = V3(0, 0, -1).transformDirection(g.matrixWorld), pts: number[][] = [];
  for (const [x, y] of xy) {
    ray.set(g.localToWorld(V3(x, y, 4)), dir);
    const hit = ray.intersectObject(target, true)[0];
    if (!hit || !hit.face) return; // nothing there: the game falls back to its own search
    const p = hit.point.clone().applyMatrix4(inv);
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv).lerp(V3(0, 0, 1), 0.45).normalize();
    pts.push([p.x, p.y, p.z, n.x, n.y, n.z]);
  }
  eyesAt(g, r, pts);
}
function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}

// ---------- shared skins ----------
/** Cooked short-grain rice: every grain drawn, the same grains in the colour and the bump map. */
function riceGrains(c: CanvasRenderingContext2D, w: number, h: number, bump: boolean) {
  const rnd = rng(77);
  c.fillStyle = bump ? "#a8a8a8" : "#e6dcc4"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 620; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 7 + rnd() * 3;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      c.save(); c.translate(x + ox, y + oy); c.rotate(a);
      c.beginPath(); c.ellipse(0, 0, l, l * 0.46, 0, 0, 7);
      c.fillStyle = bump ? "#e0e0e0" : "#fcf9ef"; c.fill();
      c.strokeStyle = bump ? "#8c8c8c" : "rgba(150,136,104,0.45)"; c.lineWidth = 1.2; c.stroke();
      c.restore();
    }
  }
}
const riceM = () => M("streetRice", {
  map: tiled(canvasTex("streetRiceTex", 256, 256, (c, w, h) => riceGrains(c, w, h, false))),
  bumpMap: tiled(canvasTex("streetRiceBump", 256, 256, (c, w, h) => riceGrains(c, w, h, true))), bumpScale: 0.6,
  roughness: 0.6, sheen: 0.4, sheenColor: 0xffffff, sheenRoughness: 0.6,
}, Phys);
/** Toasted seaweed: nearly black green with paler fibres. */
const noriM = () => M("streetNori", {
  map: tiled(canvasTex("streetNoriTex", 256, 256, (c, w, h) => {
    const rnd = rng(3);
    c.fillStyle = "#15231a"; c.fillRect(0, 0, w, h); c.lineCap = "round";
    for (let i = 0; i < 520; i++) {
      c.strokeStyle = i % 3 ? "#253d2c" : "#0b130e"; c.globalAlpha = 0.35 + rnd() * 0.4; c.lineWidth = 0.8 + rnd() * 1.6;
      const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = 5 + rnd() * 14;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    c.globalAlpha = 1;
  })), roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45, side: THREE.DoubleSide,
}, Phys);
const woodM = () => mat("streetWood", 0xd9a868, 0.7);
const seedGeo = (s: number) => { const q = new THREE.SphereGeometry(s, 7, 5); q.scale(1.5, 0.5, 0.85); return q; };

// ---------- dumplings ----------
const PLEATS = 9;
const dumplingTex = () => canvasTex("streetDumplingTex", 256, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h); // v runs round the dumpling: 0 and 1 = the pan side, 0.5 = the pleated crest
  const st: [number, string][] = [[0, "#96500f"], [0.14, "#b0641a"], [0.2, "#c98a3a"], [0.26, "#dfb878"], [0.32, "#e9cc98"], [0.42, "#efd9ae"], [0.5, "#f4e4c0"]];
  for (const [o, col] of st) { gr.addColorStop(o, col); if (o < 0.5) gr.addColorStop(1 - o, col); }
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.lineCap = "round";
  for (let k = 0; k < PLEATS; k++) { // the shadow in each fold
    const x = ((k + 0.75) / PLEATS) * w;
    c.strokeStyle = "rgba(176,132,70,0.55)"; c.lineWidth = 4; c.beginPath(); c.moveTo(x, h * 0.34); c.lineTo(x, h * 0.6); c.stroke();
  }
  c.globalAlpha = 0.22;
  for (let i = 0; i < 500; i++) { c.fillStyle = i % 2 ? "#fff8e6" : "#cfae72"; c.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
  c.globalAlpha = 1;
});
/** One crescent dumpling lying on its flat side: belly toward +z, tips curling back, a pleated crest along the top. */
function dumplingGeo(L: number, W: number, H: number, seed: number) {
  const bend = 1.2 + 0.15 * Math.sin(seed * 2.3), Ra = L / bend;
  return surf(100, 34, (uu, v) => {
    const u = 0.004 + uu * 0.992, ph = (u - 0.5) * bend, e = Math.sin(Math.PI * u);
    const sw = Math.pow(e, 0.6), sh = Math.pow(e, 0.42);
    const al = v * TAU, h = Math.max(0, ((1 - Math.cos(al)) / 2 - 0.05) / 0.95);
    const crest = sstep(0.5, 0.82, h), k = 1 - 0.8 * sstep(0.32, 0.7, h), wave = Math.sin(u * PLEATS * TAU);
    const a = (Math.sin(al) * k + crest * (0.2 * wave - 0.2)) * W * sw; // pleats wave side to side; the crest leans back
    const y = h * H * sh * (1 + 0.022 * crest * Math.cos(u * PLEATS * TAU * 2 + seed));
    return [Ra * Math.sin(ph) + Math.sin(ph) * a, y, Ra * (Math.cos(ph) - 1) + Math.cos(ph) * a];
  }, "v");
}

// ---------- cup noodles ----------
const cupTex = () => canvasTex("streetCupTex", 1024, 384, (c, w, h) => {
  c.fillStyle = "#fff0d0"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#e0221a"; c.fillRect(0, h * 0.03, w, h * 0.055);
  c.fillStyle = "#ffb41a"; c.fillRect(0, h * 0.105, w, h * 0.022);
  c.fillStyle = "#e0221a"; c.beginPath(); c.moveTo(0, h * 0.94); // the big band, wavy along its top edge
  for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.56 + Math.sin((x / w) * TAU * 6) * h * 0.035);
  c.lineTo(w, h * 0.94); c.closePath(); c.fill();
  c.fillStyle = "#ffb41a"; c.fillRect(0, h * 0.94, w, h * 0.03);
  c.fillStyle = "#fff8e6"; c.font = "900 54px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (const x of [0, w / 2, w]) c.fillText("NOODLES", x, h * 0.77);
});
const narutoTex = () => canvasTex("streetNarutoTex", 128, 128, (c, w) => {
  c.fillStyle = "#fff6ee"; c.fillRect(0, 0, w, w);
  c.strokeStyle = "#ff5f8f"; c.lineWidth = 9; c.lineCap = "round"; c.beginPath();
  for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 1.9, r = w * (0.04 + 0.27 * t); const x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.stroke();
});

// ---------- rice rolls ----------
const gimbapFaceTex = () => canvasTex("streetGimbapFace", 256, 256, (c, w, h) => {
  const rnd = rng(5), cx = w / 2, cy = h / 2;
  c.fillStyle = "#15231a"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#efe6d0"; c.beginPath(); c.arc(cx, cy, w * 0.455, 0, 7); c.fill();
  for (let i = 0; i < 240; i++) { // rice round the filling
    const a = rnd() * TAU, r = w * (0.2 + rnd() * 0.235);
    c.save(); c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.rotate(rnd() * 3.14);
    c.beginPath(); c.ellipse(0, 0, 9, 4.6, 0, 0, 7); c.fillStyle = "#fdfaf0"; c.fill();
    c.strokeStyle = "rgba(150,136,104,0.6)"; c.lineWidth = 1.2; c.stroke(); c.restore();
  }
  const bit = (x: number, y: number, bw: number, bh: number, r: number, col: string, rot = 0) => {
    c.save(); c.translate(cx, cy); c.scale(1.22, 1.22); c.translate(x, y); c.rotate(rot); rrect(c, -bw / 2, -bh / 2, bw, bh, r); c.fillStyle = col; c.fill();
    c.strokeStyle = "rgba(0,0,0,0.2)"; c.lineWidth = 2; c.stroke(); c.restore();
  };
  bit(-25, -20, 46, 42, 9, "#e8a800");        // pickled radish
  bit(27, -24, 48, 32, 7, "#f4c93a", 0.2);    // egg
  bit(27, 16, 42, 38, 9, "#e2506c", -0.1);    // ham
  bit(-30, 24, 36, 32, 11, "#e85a00", -0.3);  // carrot
  bit(2, 44, 26, 22, 10, "#7a4a1c");          // burdock
  c.fillStyle = "#1f7a22"; c.strokeStyle = "#145218"; c.lineWidth = 2;  // spinach
  for (const [x, y, a] of [[0, 0, 0.3], [6, -4, 1.4], [-4, 6, 2.2]]) { c.beginPath(); c.ellipse(cx + x, cy + y, 24, 11, a, 0, 7); c.fill(); c.stroke(); }
});

// ---------- rice ball ----------
const OA = 0.45, OD = 0.21, OP = 2.5, OFLAT = -0.27;
const oniR = (th: number) => OA * (1 + 0.19 * Math.cos(3 * (th - Math.PI / 2)));
/** Where the rice ball's surface is along a direction from its middle (a pillowy rounded triangle), `grow` further out. */
function oniAt(dx: number, dy: number, dz: number, grow = 0) {
  const t = 1 / Math.pow(Math.pow(Math.hypot(dx, dy) / oniR(Math.atan2(dy, dx)), OP) + Math.pow(Math.abs(dz) / OD, OP), 1 / OP) + grow;
  return oniSit(dx * t, dy * t, dz * t);
}
/** Flat base to stand on. */
const oniSit = (x: number, y: number, z: number) => [x, (y < OFLAT ? OFLAT + (y - OFLAT) * 0.12 : y) - OFLAT + 0.024, z];
const oniF = (x: number, y: number, z: number) => Math.pow(Math.hypot(x, y) / oniR(Math.atan2(y, x)), OP) + Math.pow(Math.abs(z) / OD, OP);

// ---------- takoyaki ----------
const takoTex = () => canvasTex("streetTakoTex", 256, 128, (c, w, h) => {
  const rnd = rng(11);
  c.fillStyle = "#cc8a32"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    c.fillStyle = i % 3 === 0 ? "#8f4f16" : i % 3 === 1 ? "#e6b25a" : "#b06c20"; c.globalAlpha = 0.3 + rnd() * 0.4;
    c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 14, 3 + rnd() * 8, rnd() * 3, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
});

// ---------- spring rolls ----------
function friedSkin(c: CanvasRenderingContext2D, w: number, h: number, bump: boolean) {
  const rnd = rng(17);
  c.fillStyle = bump ? "#808080" : "#d6902a"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { // soft light and dark patches from the fryer
    c.fillStyle = bump ? "#868686" : i % 2 ? "#b26c1a" : "#e8b450"; c.globalAlpha = 0.2 + rnd() * 0.25;
    c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 30, 6 + rnd() * 12, rnd() * 0.5, 0, 7); c.fill();
  }
  for (let i = 0; i < 150; i++) { // fine blisters in the wrapper
    const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 3.5;
    c.globalAlpha = bump ? 0.9 : 0.55;
    if (bump) { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "#e8e8e8"); gr.addColorStop(1, "#808080"); c.fillStyle = gr; }
    else c.fillStyle = i % 3 ? "#f0c468" : "#a05c16";
    c.beginPath(); c.ellipse(x, y, r * 1.4, r, 0, 0, 7); c.fill();
  }
  if (!bump) { // the darker toasted edge where the wrapper overlaps
    c.globalAlpha = 0.35; c.strokeStyle = "#8a4a10"; c.lineWidth = 3;
    for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(o, h * 0.2); c.lineTo(o + w, h * 0.8); c.stroke(); }
  }
  c.globalAlpha = 1;
}
const friedM = () => M("streetFried", {
  map: tiled(canvasTex("streetFriedTex", 256, 256, (c, w, h) => friedSkin(c, w, h, false)), 2, 1),
  bumpMap: tiled(canvasTex("streetFriedBump", 256, 256, (c, w, h) => friedSkin(c, w, h, true)), 2, 1), bumpScale: 1.6,
  roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35, emissive: 0x4a2600, emissiveIntensity: 0.25,
}, Phys);
const ROLL_CUT = 0.85; // how far the cut face leans (x per z)
const rollR = (r: number, u: number, v: number, seed: number) => {
  const k = Math.min(u, 1 - u) / 0.04, end = k >= 1 ? 1 : Math.pow(Math.sin((k * Math.PI) / 2), 0.3);
  const lap = (v + u * 0.6 + seed * 0.37) % 1; // the edge of the wrapper winds round the roll
  return r * end * (1 + 0.1 * lap + 0.025 * Math.sin(u * 23 + seed) * Math.sin(v * TAU * 3 + seed * 2));
};
/** Fried spring roll lying along x: blunt folded ends, the wrapper's edge as a low step spiralling round. */
function rollGeo(L: number, r: number, seed: number, cut = 0) { // cut: 1 = left half (cut end at +x), -1 = right half
  return surf(cut ? 30 : 46, 32, (uu, v) => {
    const u = cut ? uu * 0.66 : uu, a = v * TAU, rr = rollR(r, u, v, seed), z = Math.cos(a) * rr;
    let x = (u - 0.5) * L;
    if (cut) x = Math.min(x, -ROLL_CUT * z) * cut;
    return [x, Math.sin(a) * rr * 0.88, z];
  }, "v");
}
/** The slanted cut face of a halved roll (matches rollGeo with cut = true). */
function rollFaceGeo(r: number, seed: number, cut: number) {
  return surf(1, 32, (u, v) => {
    if (u === 0) return [0.004 * cut, 0, 0];
    const a = v * TAU, rr = rollR(r, 0.5, v, seed) * 0.985, z = Math.cos(a) * rr;
    return [(-ROLL_CUT * z + 0.004) * cut, Math.sin(a) * rr * 0.88, z];
  }, "", (u, v) => [0.5 + 0.5 * u * Math.cos(v * TAU), 0.5 + 0.5 * u * Math.sin(v * TAU)]);
}
const rollFillTex = () => canvasTex("streetRollFill", 128, 128, (c, w, h) => {
  const rnd = rng(23);
  c.fillStyle = "#c98428"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#f3e7b2"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.41, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(w / 2, h / 2, w * 0.4, 0, 7); c.clip(); c.lineCap = "round";
  const cols = ["#f47a16", "#58b33a", "#fffdf2", "#f47a16", "#9bd45a", "#8a5a2a", "#fffdf2"];
  for (let i = 0; i < 70; i++) { // shredded carrot, cabbage, glass noodles, mushroom
    c.strokeStyle = cols[i % cols.length]; c.lineWidth = 3 + rnd() * 4;
    const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = 8 + rnd() * 18;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + rnd() * 10, y + rnd() * 10, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  c.restore();
});

// ---------- tteokbokki ----------
const tteokTex = () => canvasTex("streetTteokTex", 64, 128, (c, w, h) => {
  const rnd = rng(41), gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#f8cc98"); gr.addColorStop(0.09, "#f08a48"); gr.addColorStop(0.2, "#e2481a"); gr.addColorStop(0.5, "#d83410"); gr.addColorStop(0.8, "#e2481a"); gr.addColorStop(0.91, "#f08a48"); gr.addColorStop(1, "#f8cc98");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? "#f2702a" : "#b01e0a"; c.globalAlpha = 0.3 + rnd() * 0.3; c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 10 + rnd() * 40); }
  c.globalAlpha = 0.8; c.fillStyle = "#8a1206";
  for (let i = 0; i < 60; i++) c.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
  c.globalAlpha = 1;
});
/** One rice cake stick along x, both ends sliced on the slant. */
function tteokGeo(L: number, r: number) {
  return surf(18, 18, (u, v) => {
    const k = Math.min(u, 1 - u) / 0.1, end = k >= 1 ? 1 : Math.pow(Math.sin((k * Math.PI) / 2), 0.3), a = v * TAU, z = Math.cos(a) * r * end;
    return [(u - 0.5) * L + 0.55 * z, Math.sin(a) * r * end, z];
  }, "v", (u, v) => [v, u]);
}
const eggFaceTex = () => canvasTex("streetEggFace", 128, 128, (c, w) => {
  c.fillStyle = "#fffaf0"; c.fillRect(0, 0, w, w);
  const gr = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w * 0.3); gr.addColorStop(0, "#ffb81a"); gr.addColorStop(0.8, "#f79a10"); gr.addColorStop(1, "#f2c860");
  c.fillStyle = gr; c.beginPath(); c.arc(w / 2, w / 2, w * 0.29, 0, 7); c.fill();
});

// ---------- sweet pancake ----------
const hotteokTex = () => canvasTex("streetHotteokTex", 256, 256, (c, w, h) => {
  const rnd = rng(9);
  c.fillStyle = "#d9a04c"; c.fillRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h / 2, w * 0.04, w / 2, h / 2, w * 0.445);
  gr.addColorStop(0, "#964a10"); gr.addColorStop(0.5, "#a65a14"); gr.addColorStop(0.78, "#be7a28"); gr.addColorStop(0.92, "#c98a34"); gr.addColorStop(1, "#d9a04c");
  c.fillStyle = gr; c.beginPath(); c.arc(w / 2, h / 2, w * 0.445, 0, 7); c.fill();
  for (let i = 0; i < 80; i++) { // patches where it touched the griddle
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * w * 0.36;
    c.fillStyle = i % 3 ? "#7a3c0c" : "#c88a36"; c.globalAlpha = 0.08 + rnd() * 0.14;
    c.beginPath(); c.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 10 + rnd() * 24, 8 + rnd() * 16, rnd() * 3, 0, 7); c.fill();
  }
  c.globalAlpha = 0.5; c.fillStyle = "#6e360a";
  for (let i = 0; i < 120; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * w * 0.4; c.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 2, 2); }
  c.globalAlpha = 1;
});
/** The inside of a torn pancake: pale dough above and below, a fat pocket of dark brown-sugar syrup with chopped nuts through the middle. */
const hotCutTex = () => canvasTex("streetHotCutTex", 512, 128, (c, w, h) => {
  const rnd = rng(41);
  c.fillStyle = "#f0d8a0"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) { c.globalAlpha = 0.4; c.fillStyle = i % 2 ? "#dcb873" : "#fff2cc"; const s = 2 + rnd() * 4; c.fillRect(rnd() * w, rnd() * h, s, s * 0.6); }
  c.globalAlpha = 0.55; c.fillStyle = "#c99a50"; // air holes in the dough
  for (let i = 0; i < 46; i++) { c.beginPath(); c.ellipse(rnd() * w, (i % 2 ? 0.13 : 0.87) * h + (rnd() - 0.5) * 0.1 * h, 3 + rnd() * 5, 1.5 + rnd() * 2.5, 0, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.fillStyle = "#b8742a"; c.fillRect(0, 0, w, h * 0.05); c.fillRect(0, h * 0.95, w, h * 0.05); // griddled skin
  const x0 = w * 0.06, x1 = w * 0.94;
  const edge = (x: number, s: number) => {
    const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
    return h * 0.5 + s * h * (0.235 + 0.035 * Math.sin(x * 0.045 + s * 1.3) + 0.02 * Math.sin(x * 0.11 + s * 2)) * Math.pow(Math.sin(Math.PI * t), 0.3);
  };
  const pocket = () => { c.beginPath(); c.moveTo(x0, h / 2); for (let x = x0; x <= x1; x += 4) c.lineTo(x, edge(x, -1)); for (let x = x1; x >= x0; x -= 4) c.lineTo(x, edge(x, 1)); c.closePath(); };
  c.lineJoin = "round"; c.strokeStyle = "#a45c16"; c.lineWidth = 7; pocket(); c.stroke(); // where the syrup soaked into the dough
  const gr = c.createLinearGradient(0, h * 0.25, 0, h * 0.75); gr.addColorStop(0, "#6e300a"); gr.addColorStop(0.5, "#5a2608"); gr.addColorStop(1, "#431a05");
  c.fillStyle = gr; pocket(); c.fill();
  c.save(); pocket(); c.clip();
  c.globalAlpha = 0.45; c.strokeStyle = "#c0701e"; c.lineCap = "round"; c.lineWidth = 4; // wet glints
  for (let i = 0; i < 7; i++) { const x = w * (0.1 + 0.12 * i) + rnd() * 20, y = h * (0.33 + rnd() * 0.08); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 16, y - 4, x + 30 + rnd() * 16, y + 1); c.stroke(); }
  c.globalAlpha = 1;
  for (let i = 0; i < 8; i++) { // chopped nuts and seeds
    const x = w * (0.13 + 0.105 * i) + (rnd() - 0.5) * 22, y = h * (0.5 + (rnd() - 0.5) * 0.24), a = rnd() * 3, rx = 8 + rnd() * 5, ry = 5.5 + rnd() * 3;
    c.fillStyle = "#96601e"; c.beginPath(); c.ellipse(x + 1, y + 2, rx + 1.5, ry + 1.5, a, 0, 7); c.fill();
    c.fillStyle = "#d2a25a"; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill();
    c.fillStyle = "#edc988"; c.beginPath(); c.ellipse(x - 2, y - 2, rx * 0.45, ry * 0.4, a, 0, 7); c.fill();
  }
  c.restore();
});
/** One griddled pancake: a fat disc with a wobbly outline, slightly puffed in the middle. Bottom at y = 0. */
const hotTop = (R: number, T: number, r: number) => { const k = Math.min(1, r / R); return (T / 2) * (1 + Math.sqrt(1 - k ** 5)) + 0.12 * T * (1 - k * k); };
const hotBot = (R: number, T: number, r: number) => (T / 2) * (1 - Math.sqrt(1 - Math.min(1, r / R) ** 5));
const hotRim = (R: number, a: number, seed: number) => R * (1 + 0.03 * Math.sin(2 * a + seed) + 0.02 * Math.sin(5 * a + seed * 2.3));
/** The ragged line a pancake is torn along: z for every x, `d` away from the middle. */
const hotTear = (x: number, d: number, seed: number) => d + 0.007 * Math.sin(x * 23 + seed) + 0.004 * Math.sin(x * 57 + seed * 2);
/** `tear` (a distance from the middle) keeps only the part behind the tear line: a torn piece whose open side faces +z. */
function hotteokGeo(R: number, T: number, seed: number, tear?: number) {
  return surf(26, 60, (u, v) => {
    const ph = Math.PI * u, a = v * TAU, k = Math.pow(Math.max(0, Math.sin(ph)), 0.4);
    const r = k * hotRim(R, a, seed), x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    if (tear !== undefined) z = Math.min(z, hotTear(x, tear, seed));
    return [x, (T / 2) * (1 - Math.cos(ph)) + (u > 0.5 ? 0.12 * T * (1 - k * k) : 0), z];
  }, "v", (_u, _v, p) => [p[0] / (2.2 * R) + 0.5, p[2] / (2.2 * R) + 0.5]);
}
/** The torn face of a piece made by hotteokGeo with `tear`: a ribbon exactly as tall as the pancake is along the tear. */
function hotCutGeo(R: number, T: number, seed: number, tear: number) {
  const c = Math.sqrt(R * R - tear * tear) * 1.06;
  return surf(48, 4, (u, v) => {
    const x = (u * 2 - 1) * c, z = hotTear(x, tear, seed), r = (Math.hypot(x, z) / hotRim(R, Math.atan2(z, x), seed)) * R;
    const lo = hotBot(R, T, r), hi = hotTop(R, T, r);
    return [x, (lo + hi) / 2 + (v - 0.5) * (hi - lo) * 0.97, z + 0.003];
  });
}

// ---------- fish bread ----------
const FL = 1.04, FX0 = -0.52;
const fishHalf = (u: number) => {
  const body = u < 0.8 ? 0.29 * Math.pow(Math.sin((Math.PI * u) / 0.8), 0.62) : 0, tail = u > 0.55 ? 0.08 + 0.18 * Math.pow(sstep(0.7, 1, u), 1.1) : 0;
  return Math.pow(body ** 4 + tail ** 4, 0.25);
};
const fishTop = (u: number) => fishHalf(u) + 0.05 * Math.exp(-(((u - 0.42) / 0.13) ** 2));
const fishBot = (u: number) => -fishHalf(u) * 0.95 - 0.03 * Math.exp(-(((u - 0.45) / 0.09) ** 2));
/** The pattern the mould presses into the cake: gill, scales, fins, tail rays (drawn for the colour and for the bump map). */
function fishDraw(c: CanvasRenderingContext2D, w: number, h: number, bump: boolean) {
  const X = (u: number) => u * w, Y = (y: number) => (1 - (y + 0.36) / 0.72) * h, rnd = rng(31);
  if (bump) { c.fillStyle = "#9c9c9c"; c.fillRect(0, 0, w, h); }
  else {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#b06a1a"); gr.addColorStop(0.3, "#cf8e34"); gr.addColorStop(0.65, "#d89a40"); gr.addColorStop(1, "#b06a1a");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = i % 2 ? "#a55f16" : "#ecba60"; c.globalAlpha = 0.14 + rnd() * 0.2;
      c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 5 + rnd() * 20, 4 + rnd() * 12, rnd() * 3, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
  c.lineCap = "round"; c.lineJoin = "round";
  const stroke = (path: () => void, lw = 5) => {
    if (bump) { c.strokeStyle = "#1c1c1c"; c.lineWidth = lw + 2; c.beginPath(); path(); c.stroke(); return; }
    c.save(); c.translate(1.5, 2.5); c.strokeStyle = "rgba(255,222,140,0.75)"; c.lineWidth = lw; c.beginPath(); path(); c.stroke(); c.restore();
    c.strokeStyle = "rgba(112,58,10,0.92)"; c.lineWidth = lw; c.beginPath(); path(); c.stroke();
  };
  stroke(() => { c.moveTo(X(0.345), Y(0.22)); c.quadraticCurveTo(X(0.43), Y(0), X(0.335), Y(-0.21)); }, 7);   // gill cover
  stroke(() => { c.moveTo(X(0.012), Y(-0.03)); c.quadraticCurveTo(X(0.05), Y(-0.075), X(0.085), Y(-0.045)); }, 5); // mouth
  const sr = (0.05 / 0.72) * h;
  for (let r = -3; r <= 3; r++) for (let k = 0; k < 6; k++) { // scales
    const u = 0.46 + k * 0.056 + (r & 1 ? 0.028 : 0), y = r * 0.062;
    if (u > 0.74 || Math.abs(y) + 0.055 > fishHalf(u)) continue;
    stroke(() => c.arc(X(u) - sr * 0.5, Y(y), sr, -1.15, 1.15), 4.5);
  }
  for (let k = -3; k <= 3; k++) stroke(() => { c.moveTo(X(0.81), Y(k * 0.022)); c.lineTo(X(0.965), Y(k * 0.07)); }, 4.5); // tail rays
  for (let k = 0; k < 7; k++) { const u = 0.31 + k * 0.038; stroke(() => { c.moveTo(X(u), Y(fishHalf(u) * 0.82)); c.lineTo(X(u + 0.014), Y(fishTop(u) - 0.014)); }, 4); } // back fin
  for (let k = 0; k < 4; k++) { const u = 0.41 + k * 0.034; stroke(() => { c.moveTo(X(u), Y(-fishHalf(u) * 0.8)); c.lineTo(X(u + 0.012), Y(fishBot(u) + 0.014)); }, 4); } // belly fin
}
/** Fish-shaped cake standing on its belly, head toward -x: a puffy lens with a forked tail. */
function fishGeo() {
  return surf(84, 44, (u, v) => {
    const al = v * TAU, ca = Math.cos(al), sa = Math.sin(al), yt = fishTop(u), yb = fishBot(u);
    const tz = (0.06 + (u < 0.8 ? 0.115 * Math.pow(Math.sin((Math.PI * u) / 0.8), 0.5) : 0)) * Math.pow(Math.min(1, u / 0.05), 0.5) * Math.sqrt(1 - sstep(0.94, 1, u));
    const x = FX0 + u * FL - 0.12 * sstep(0.84, 1, u) * (1 - Math.pow(Math.abs(ca), 1.6));
    return [x, Math.max(-0.288, (yt + yb) / 2 + ((yt - yb) / 2) * ca), tz * Math.sign(sa) * Math.pow(Math.abs(sa), 0.8)];
  }, "v", (_u, _v, p) => [(p[0] - FX0) / FL, (p[1] + 0.36) / 0.72]);
}

// ---------- lunch box ----------
function rrPath<T extends THREE.Path>(p: T, w: number, d: number, r: number): T {
  const x = w / 2, y = d / 2;
  p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
/** Solid rounded slab, w x d seen from above, y from 0 to h, with softened edges. */
function slab(w: number, d: number, r: number, h: number, bevel = 0.012) {
  const geo = new THREE.ExtrudeGeometry(rrPath(new THREE.Shape(), w - 2 * bevel, d - 2 * bevel, r - bevel),
    { depth: h - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, bevel, 0);
  return geo;
}
/** Rounded wall of thickness t all the way round, y from 0 to h. */
function wallRing(w: number, d: number, r: number, t: number, h: number) {
  const sh = rrPath(new THREE.Shape(), w, d, r); sh.holes.push(rrPath(new THREE.Path(), w - 2 * t, d - 2 * t, Math.max(0.005, r - t)));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}
const tamagoTex = () => canvasTex("streetTamagoTex", 128, 128, (c, w, h) => {
  c.fillStyle = "#c9861c"; c.fillRect(0, 0, w, h);
  rrect(c, 5, 5, w - 10, h - 10, 22); c.fillStyle = "#f8cd38"; c.fill();
  c.strokeStyle = "#d9981c"; c.lineWidth = 4;
  for (let i = 1; i <= 3; i++) { const o = 5 + i * 15; rrect(c, o, o, w - 2 * o - (i === 3 ? 14 : 0), h - 2 * o, 18 - i * 4); c.stroke(); }
});

export const street: Record<string, Builder> = {
  // Four plump pan-fried dumplings in a little heap: pale pleated crests, golden bottoms.
  dumplings(root) {
    const g = sub(root); g.scale.setScalar(0.9);
    const m = M("streetDumpling", { map: dumplingTex(), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }, Phys);
    // x, y, z, yaw, roll, pitch, size
    const spots = [[-0.3, 0, 0.07, 0.2, 0, 0, 1], [0.3, 0, 0.05, -0.25, 0, 0, 0.96], [0.02, 0, -0.27, 0.08, 0, 0, 1.03], [0.0, 0.2, -0.06, -0.08, 0.1, -0.1, 1]];
    let top: THREE.Mesh | null = null;
    spots.forEach(([x, y, z, yaw, roll, pitch, s], i) => {
      const d = add(g, dumplingGeo(0.6 * s, 0.135 * s, 0.3 * s, i), m, x, y, z); d.rotation.set(pitch, yaw, roll);
      if (i === 3) top = d;
    });
    eyesOn(root, top!, 0.056, [[-0.077, 0.3], [0.054, 0.3]]);
    flatten(root);
  },
  // Instant noodles in their paper cup: foil lid peeled half back, curly noodles heaped over the rim, chopsticks stuck in.
  cupnoodles(g) {
    const H = 0.72, rb = 0.25, rt = 0.36, y0 = 0.015, rimY = y0 + H;
    const white = mat("streetCupWhite", 0xfff3dc, 0.5);
    C(g, rt, rb, H, M("streetCup", { map: cupTex(), roughness: 0.55 }), 0, y0 + H / 2, 0, 56, 1, true).rotation.y = Math.PI; // label faces the front
    C(g, rb, rb - 0.012, y0 + 0.004, white, 0, (y0 + 0.004) / 2, 0, 40);
    add(g, new THREE.TorusGeometry(rt + 0.004, 0.02, 10, 56), white, 0, rimY, 0).rotation.x = Math.PI / 2;
    C(g, rt - 0.012, rt - 0.03, 0.12, mat("streetCupInside", 0xf0dfbc, 0.7, 0, { side: THREE.BackSide }), 0, rimY - 0.06, 0, 40, 1, true);
    const soupY = rimY - 0.07;
    add(g, new THREE.CircleGeometry(rt - 0.02, 40), M("streetBroth", { color: 0xe2701a, roughness: 0.12, emissive: 0x7a2c00, emissiveIntensity: 0.4 }), 0, soupY, 0).rotation.x = -Math.PI / 2;
    // the heap of noodles sits in the open front half
    const mx = 0.3, mz = 0.2, mh = 0.19, mcz = 0.12;
    const heapY = (x: number, z: number) => soupY - 0.01 + mh * Math.sqrt(Math.max(0, 1 - (x / mx) ** 2 - ((z - mcz) / mz) ** 2));
    const noodle = M("streetNoodle", { color: 0xf0bf3c, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0x6a4600, emissiveIntensity: 0.3 }, Phys);
    S(g, 1, mat("streetNoodleBed", 0xd9a02c, 0.6), 0, soupY - 0.01, mcz, mx, mh, mz, 28, 16);
    const rnd = rng(22), strands: Geo[] = [];
    for (let i = 0; i < 18; i++) {
      const a0 = rnd() * TAU, cx = (rnd() - 0.5) * 0.34, cz = mcz + (rnd() - 0.5) * 0.2, rr = 0.06 + rnd() * 0.09, turns = 0.7 + rnd() * 0.7, wob = 3 + Math.floor(rnd() * 3), pts: number[][] = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14, a = a0 + t * turns * TAU, r = rr * (1 + 0.35 * Math.sin(t * wob * TAU));
        let x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const d = Math.hypot(x / mx, (z - mcz) / mz); if (d > 0.9) { x *= 0.9 / d; z = mcz + ((z - mcz) * 0.9) / d; }
        pts.push([x, heapY(x, z) + 0.008 + 0.012 * Math.sin(t * 9 + i), z]);
      }
      strands.push(rope(pts, 0.018, 44, 6));
    }
    add(g, merge(strands), noodle);
    const greens: Geo[] = [], carrots: Geo[] = [], eggs: Geo[] = [];
    for (let i = 0; i < 20; i++) {
      const x = (rnd() - 0.5) * 0.44, z = mcz + (rnd() - 0.3) * 0.26, y = heapY(x, z) + 0.03;
      if (i % 3 === 0) greens.push(place(new THREE.TorusGeometry(0.02, 0.009, 5, 10), x, y, z, Math.PI / 2 + rnd() * 0.6, 0, rnd() * 3));
      else if (i % 3 === 1) carrots.push(place(new THREE.BoxGeometry(0.036, 0.03, 0.036), x, y, z, rnd(), rnd() * 3, rnd()));
      else eggs.push(place(new THREE.SphereGeometry(0.03, 8, 6), x, y, z, rnd(), rnd(), rnd()));
    }
    add(g, merge(greens), mat("streetScallion", 0x3fae3a, 0.5, 0, { emissive: 0x0c3a08, emissiveIntensity: 0.3 }));
    add(g, merge(carrots), mat("streetCarrotBit", 0xf46a14, 0.5));
    add(g, merge(eggs), mat("streetEggBit", 0xffd84a, 0.5));
    const swirl = M("streetNaruto", { map: narutoTex(), roughness: 0.5 }), nside = mat("streetNarutoSide", 0xfff6ee, 0.5);
    const naruto = add(g, flute(new THREE.CylinderGeometry(0.09, 0.09, 0.024, 36), 12, 0.045), [nside, swirl, swirl], -0.13, heapY(-0.13, 0.25) + 0.07, 0.25);
    naruto.rotation.set(1.05, 0, 0.2);
    // foil lid: still stuck to the back of the rim, the front half peeled up and back
    const R = rt + 0.014, z0 = -0.07, lidY = rimY + 0.022;
    const flap = (s: number) => { // where the peeled part goes, s = distance from the fold
      let y = 0, z = 0;
      for (let k = 0; k < 24; k++) { const ph = 1.85 * sstep(0, 0.17, ((k + 0.5) / 24) * s); y += (Math.sin(ph) * s) / 24; z += (Math.cos(ph) * s) / 24; }
      return [y, z];
    };
    add(g, surf(30, 18, (u, v) => {
      const z = -R + 2 * R * u, x = (v * 2 - 1) * Math.sqrt(Math.max(0, R * R - z * z));
      if (z <= z0) return [x, lidY, z];
      const [fy, fz] = flap(z - z0);
      return [x, lidY + fy, z0 + fz];
    }), M("streetFoil", { color: 0xc9d0d8, metalness: 0.85, roughness: 0.32, emissive: 0x22262c, emissiveIntensity: 0.4, side: THREE.DoubleSide }));
    add(g, merge([rod([0.06, soupY + 0.02, 0.2], [0.43, 1.13, 0.1], 0.011, 0.016), rod([0.1, soupY + 0.02, 0.24], [0.46, 1.1, 0.16], 0.011, 0.016)]), woodM());
    const ey = 0.5, er = rb + (rt - rb) * ((ey - y0) / H), ex = 0.105, ez = Math.sqrt(er * er - ex * ex);
    eyesAt(g, 0.085, [[-ex, ey, ez, -0.25, -0.1, 1], [ex, ey, ez, 0.25, -0.1, 1]]);
    flatten(g);
  },
  // Seaweed rice roll: three thick slices leaning on the uncut roll, showing the bright filling in white rice.
  ricerolls(g) {
    const R = 0.19, T = 0.125, nori = noriM(), face = M("streetGimbapFaceM", { map: gimbapFaceTex(), roughness: 0.7 });
    const grp = sub(g); grp.scale.setScalar(0.9);
    const logZ = -0.2;
    add(grp, new THREE.CylinderGeometry(R, R, 1.1, 44, 1), [nori, face, face], 0.0, R, logZ).rotation.set(0, 0.04, Math.PI / 2);
    const rnd = rng(8), seeds: Geo[] = [];
    for (let i = 0; i < 34; i++) { // toasted sesame on the roll
      const x = (rnd() - 0.5) * 0.98, a = -0.5 + rnd() * 1.5;
      seeds.push(place(seedGeo(0.013), x, R + Math.cos(a) * (R + 0.003), logZ + Math.sin(a) * (R + 0.003), a, rnd() * 3, 0));
    }
    add(grp, merge(seeds), mat("streetSesame", 0xf2dca0, 0.5));
    let mid: THREE.Mesh | null = null;
    [[-0.39, 0.115, 0.42, 0.14, 0.4], [0.0, 0.14, 0.52, -0.05, 2.1], [0.39, 0.12, 0.46, -0.16, 4.0]].forEach(([x, z, lean, yaw, spin], i) => {
      const h = sub(grp, x, 0, z); h.rotation.y = yaw;
      const s = add(h, new THREE.CylinderGeometry(R, R, T, 44, 1), [nori, face, face]); s.rotation.set(Math.PI / 2 - lean, spin, 0);
      rest(h);
      if (i === 1) mid = s;
    });
    eyesOn(g, mid!, 0.06, [[-0.072, 0.25], [0.066, 0.25]]);
    flatten(g);
    g.rotation.y = 0.14;
  },
  // One big triangular rice ball standing up, a strip of seaweed wrapped round its base, black sesame on top.
  riceball(g) {
    const rice = add(g, lumpy(surf(72, 44, (u, v) => {
      const lon = u * TAU, lat = (v - 0.5) * Math.PI, cl = Math.cos(lat);
      return oniAt(-cl * Math.sin(lon), Math.sin(lat), -cl * Math.cos(lon));
    }, "u", (u, v) => [u * 3, v * 1.3]), 0.006, 26, 2), riceM());
    const wN = 0.19;
    add(g, surf(10, 44, (u, v) => { // the seaweed strip: up the front, under the base, up the back
      const x = (u * 2 - 1) * wN, ps = (v * 2 - 1) * 1.78, dy = -Math.cos(ps), dz = Math.sin(ps);
      let lo = 0, hi = 0.9;
      for (let k = 0; k < 22; k++) { const t = (lo + hi) / 2; if (oniF(x, dy * t, dz * t) < 1) lo = t; else hi = t; }
      const t = lo + 0.013, p = oniSit(x, dy * t, dz * t);
      return [p[0], Math.max(0.002, p[1]), p[2]];
    }), noriM());
    const rnd = rng(4), seeds: Geo[] = [];
    for (let i = 0; i < 22; i++) {
      const d = V3((rnd() - 0.5) * 0.7, 0.55 + rnd() * 0.6, 0.55 + rnd() * 0.5).normalize(), p = oniAt(d.x, d.y, d.z, 0.004);
      seeds.push(place(seedGeo(0.014), p[0], p[1], p[2], 0.6 + rnd(), rnd() * 3, rnd()));
    }
    add(g, merge(seeds), mat("streetSesameBlack", 0x1c1a18, 0.45));
    eyesOn(g, rice, 0.082, [[-0.115, 0.46], [0.115, 0.46]]);
    flatten(g);
  },
  // Six octopus balls in a thin wooden boat: brown sauce, a zigzag of mayonnaise, seaweed flecks, curly fish flakes, one pick.
  takoyaki(root) {
    const g = sub(root), sc = 0.88; g.scale.setScalar(sc);
    const r = 0.165, rnd = rng(6);
    add(g, surf(28, 14, (u, v) => {
      const a = u * 2 - 1, b = v * 2 - 1;
      return [a * 0.6, 0.006 + 0.1 * Math.pow(Math.abs(b), 3) + 0.1 * Math.pow(Math.abs(a), 5), b * 0.35 * (1 - 0.2 * a ** 4) * (1 + 0.1 * Math.abs(b) ** 3)];
    }), M("streetBoat", { map: canvasTex("streetBoatTex", 256, 64, (c, w, h) => {
      c.fillStyle = "#dcae68"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { c.strokeStyle = i % 3 ? "#c4944c" : "#efd09a"; c.lineWidth = 0.8 + Math.random() * 1.6; const y = Math.random() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 3, w * 0.6, y - 3, w, y + 1); c.stroke(); }
    }), roughness: 0.75, side: THREE.DoubleSide }));
    const balls: Geo[] = [], caps: Geo[] = [], mayo: Geo[] = [], weed: Geo[] = [], flakes: Geo[] = [];
    const centres: number[][] = [];
    for (let i = 0; i < 6; i++) {
      const cx = (i % 3 - 1) * 0.338 + (rnd() - 0.5) * 0.02, cz = (i < 3 ? 0.172 : -0.172) + (rnd() - 0.5) * 0.02, cy = 0.02 + r + (i === 4 ? 0.012 : 0);
      centres.push([cx, cy, cz]);
      balls.push(place(lumpy(new THREE.SphereGeometry(r, 30, 20), 0.006, 14, i), cx, cy, cz, rnd() * 0.5, rnd() * 6, rnd() * 0.5));
      const sd = i * 1.9, yaw = rnd() * TAU;
      caps.push(place(surf(9, 30, (u, v) => { // sauce brushed over the top, running down unevenly
        const a = v * TAU, th = u * (0.95 + 0.22 * Math.sin(3 * a + sd) + 0.13 * Math.sin(5 * a + sd * 2)), R = r * 1.03;
        return [R * Math.sin(th) * Math.cos(a), R * Math.cos(th), R * Math.sin(th) * Math.sin(a)];
      }, "v"), cx, cy, cz));
      const zig: number[][] = [], R2 = r * 1.06;
      for (let k = 0; k <= 8; k++) { const x = (k / 8 - 0.5) * r * 1.35, z = (k % 2 ? 1 : -1) * r * 0.42; zig.push([x, Math.sqrt(R2 * R2 - x * x - z * z), z]); }
      mayo.push(place(rope(zig, 0.017, 36, 6), cx, cy, cz, 0, yaw, 0));
      for (let k = 0; k < 10; k++) {
        const th = 0.15 + rnd() * 0.75, a = rnd() * TAU, R3 = r * 1.04;
        weed.push(place(new THREE.BoxGeometry(0.022, 0.005, 0.014), cx + R3 * Math.sin(th) * Math.cos(a), cy + R3 * Math.cos(th), cz + R3 * Math.sin(th) * Math.sin(a), Math.sin(a) * th, rnd() * 3, -Math.cos(a) * th));
      }
      for (let k = 0; k < 3; k++) { // shaved fish flakes curling in the steam
        const a = yaw + k * 2.1 + rnd(), d = r * (0.15 + rnd() * 0.35), fs = k * 3 + i;
        const fl = surf(8, 3, (u, v) => {
          const an = u * (1.6 + 0.5 * Math.sin(fs)), rc = 0.045;
          return [(v - 0.5) * 0.05 * (1 + 0.35 * Math.sin(u * 6 + fs)) + 0.01 * Math.sin(u * 4 + fs), rc * Math.sin(an) * 1.3, rc * (1 - Math.cos(an))];
        });
        flakes.push(place(fl, cx + Math.cos(a) * d, cy + r * 0.98, cz + Math.sin(a) * d, (rnd() - 0.5) * 0.6, rnd() * TAU, (rnd() - 0.5) * 0.6));
      }
    }
    const ballMesh = add(g, merge(balls), M("streetTako", { map: takoTex(), roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5, emissive: 0x3a1c00, emissiveIntensity: 0.25 }, Phys));
    add(g, merge(caps), gloss("streetTakoSauce", 0x4d230c, 0.14, { emissive: 0x2a1000, emissiveIntensity: 0.5 }));
    add(g, merge(mayo), gloss("streetMayo", 0xfff4c8, 0.3, { emissive: 0x6a5a30, emissiveIntensity: 0.4 }));
    add(g, merge(weed), mat("streetAonori", 0x2f8a2c, 0.7, 0, { emissive: 0x0c3a08, emissiveIntensity: 0.3 }));
    add(g, merge(flakes), mat("streetBonito", 0xe2a472, 0.8, 0, { side: THREE.DoubleSide, emissive: 0x4a2a10, emissiveIntensity: 0.25 }));
    const c5 = centres[5];
    add(g, rod([c5[0] + 0.02, c5[1] + 0.05, c5[2]], [c5[0] + 0.13, c5[1] + 0.36, c5[2] - 0.04], 0.009, 0.007), woodM());
    const c1 = centres[1];
    eyesOn(root, ballMesh, 0.05, [[(c1[0] - 0.068) * sc, (c1[1] + 0.012) * sc], [(c1[0] + 0.068) * sc, (c1[1] + 0.012) * sc]]);
    flatten(root);
    root.rotation.y = 0.14;
  },
  // A stack of crisp fried spring rolls, blistered golden wrappers; the top one bitten in half so the filling shows.
  springrolls(g) {
    const L = 0.84, r = 0.108, m = friedM(), y1 = r * 0.98;
    // x, y, z, yaw
    const rolls = [[-0.02, y1, -0.28, 0.07], [0.03, y1, -0.05, -0.05], [0.0, y1 + r * 1.62, -0.165, 0.2]];
    let top: THREE.Mesh | null = null;
    rolls.forEach(([x, y, z, yaw], i) => { const o = add(g, rollGeo(L * (0.96 + 0.04 * i), r, i * 1.7), m, x, y, z); o.rotation.y = yaw; if (i === 2) top = o; });
    const fill = M("streetRollFillM", { map: rollFillTex(), roughness: 0.7, side: THREE.DoubleSide });
    // the fourth roll, cut in two on the slant and pulled apart: both cut faces toward the viewer
    for (const cut of [1, -1]) {
      const half = sub(g, -cut * 0.075, y1, 0.25 - (cut > 0 ? 0 : 0.03)); half.rotation.y = -cut * 0.3 + (cut > 0 ? 0 : 0.06);
      add(half, rollGeo(L, r, 7.3 + cut, cut), m);
      add(half, rollFaceGeo(r, 7.3 + cut, cut), fill);
    }
    eyesOn(g, top!, 0.066, [[-0.1, 0.28], [0.045, 0.28]]); // on the top roll, where they read in the wide shot
    flatten(g);
    g.rotation.y = 0.16;
  },
  // Chewy rice cakes heaped in a pool of glossy red chilli sauce, with fish cake, half an egg and scallions.
  tteokbokki(root) {
    const g = sub(root, 0, -0.022, 0); g.scale.setScalar(0.93); // no dish: the sauce pools straight on the press plate
    const sauce = gloss("streetTtSauce", 0xd22a12, 0.1, { emissive: 0x6a0c00, emissiveIntensity: 0.5 });
    add(g, blobGeo(0.43, 0.05, [[3, 0.04, 0.4], [5, 0.03, 1.2]]), sauce, 0, 0.024, 0).scale.z = 0.76;
    const tr = 0.07, tl = 0.36, tm = gloss("streetTteok", 0xffffff, 0.2, { map: tteokTex(), emissive: 0x5a0a00, emissiveIntensity: 0.4 });
    // x, y, z, yaw, tilt
    const cakes = [
      [-0.21, 0.1, 0.1, 0.3, 0], [0.2, 0.1, 0.12, -0.25, 0], [-0.02, 0.1, -0.06, 1.25, 0], [-0.25, 0.1, -0.12, -0.5, 0], [0.24, 0.1, -0.1, 0.65, 0], [0.0, 0.1, 0.22, 0.04, 0],
      [-0.12, 0.215, -0.02, -0.4, 0.12], [0.14, 0.215, -0.04, 0.5, -0.1], [0.0, 0.2, 0.13, 0.05, 0.05], [0.02, 0.31, -0.03, -0.15, 0.2],
    ];
    const tt: Geo[] = [], seeds: Geo[] = [], greens: Geo[] = [], rnd = rng(12);
    cakes.forEach(([x, y, z, yaw, tilt], i) => {
      tt.push(place(tteokGeo(tl, tr), x, y, z, 0, yaw + (i % 3 === 1 ? Math.PI : 0), i % 3 === 1 ? -tilt : tilt));
      const along = (d: number, up: number) => [x + Math.cos(yaw) * d, y + up + Math.sin(tilt) * d, z - Math.sin(yaw) * d];
      for (let k = 0; k < 3; k++) { const p = along((rnd() - 0.5) * 0.24, tr + 0.002); seeds.push(place(seedGeo(0.012), p[0], p[1], p[2] + (rnd() - 0.3) * 0.05, 0, rnd() * 3, 0)); }
      if (i > 4) { const p = along((rnd() - 0.5) * 0.2, tr + 0.012); greens.push(place(new THREE.CylinderGeometry(0.02, 0.02, 0.055, 8), p[0], p[1], p[2] + 0.02, 1.4, rnd() * 3, 0.4)); }
    });
    const cakeMesh = add(g, merge(tt), tm);
    for (const [x, z] of [[-0.36, 0.0], [0.38, 0.05], [0.1, -0.24], [-0.1, 0.28]]) greens.push(place(new THREE.CylinderGeometry(0.02, 0.02, 0.055, 8), x, 0.075, z, 1.5, rnd() * 3, 0.2));
    add(g, merge(seeds), mat("streetSesame", 0xf2dca0, 0.5));
    add(g, merge(greens), mat("streetScallion", 0x3fae3a, 0.5, 0, { emissive: 0x0c3a08, emissiveIntensity: 0.3 }));
    const cakeM = gloss("streetFishCake", 0xd9a04e, 0.4, { emissive: 0x5a2a00, emissiveIntensity: 0.25, side: THREE.DoubleSide });
    for (const [x, y, z, rx, ry, rz, sd] of [[-0.3, 0.14, 0.02, -0.9, 1.0, 0.2, 1], [0.33, 0.15, 0.0, -0.8, -0.9, -0.2, 2], [0.08, 0.2, -0.2, -1.1, 0.2, 0.1, 3], [0.16, 0.26, 0.1, -1.25, -0.3, 0.1, 4]]) {
      const sheet = surf(10, 10, (u, v) => { // a wavy triangle of fish cake
        const w = 1 - v, px = (u - 0.5) * 0.3 * w, py = (v - 0.4) * 0.26;
        return [px, py, 0.02 * Math.sin(px * 30 + sd) * Math.cos(py * 22 + sd) + 0.06 * px * px];
      });
      place(sheet, x, y, z, rx, ry, rz); sheet.computeBoundingBox();
      if (sheet.boundingBox!.min.y < 0.04) sheet.translate(0, 0.04 - sheet.boundingBox!.min.y, 0); // never through the dish
      add(g, sheet, cakeM);
    }
    const egg = sub(g, -0.2, 0.13, 0.27); egg.rotation.set(0.75, 0.25, 0.1); // half a boiled egg, yolk up and toward the front
    const shell = new THREE.SphereGeometry(0.105, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2); shell.scale(1.25, 0.8, 1);
    add(egg, shell, mat("streetEggWhite", 0xfffaf0, 0.35));
    const cutFace = add(egg, new THREE.CircleGeometry(0.105, 28), M("streetEggFaceM", { map: eggFaceTex(), roughness: 0.4 })); cutFace.rotation.x = -Math.PI / 2; cutFace.scale.set(1.25, 1, 1);
    add(g, rod([0.03, 0.34, -0.03], [0.2, 0.66, -0.1], 0.008, 0.006), woodM());
    eyesOn(root, cakeMesh, 0.05, [[-0.065, 0.2], [0.065, 0.2]]);
    flatten(root);
  },
  // Griddled sweet pancakes: three in a stack, one leaning on them, and one torn in two in front, so the dark
  // brown-sugar syrup and nuts inside show; a strand of syrup sags across the gap into a small puddle.
  hotteok(g) {
    const T = 0.12, m = M("streetHotteok", { map: hotteokTex(), roughness: 0.8, clearcoat: 0.1, clearcoatRoughness: 0.6, envMapIntensity: 0.5, emissive: 0x4a2200, emissiveIntensity: 0.35 }, Phys);
    [[-0.12, -0.265, 0.33], [-0.09, -0.275, 0.325], [-0.14, -0.26, 0.32]].forEach(([x, z, R], i) => { add(g, hotteokGeo(R, T, i * 2.1), m, x, i * 0.103, z).rotation.y = i * 1.3; });
    const R = 0.33, h = sub(g, 0.2, 0, 0.045); h.rotation.y = -0.22;
    const lean = sub(h); lean.rotation.x = 1.13;
    const disc = add(lean, hotteokGeo(R, T, 5), m); // its face stays clean: that is where the eyes go
    rest(h);
    // the torn one: two pieces side by side, opened like a book so both torn faces look at the viewer
    const tR = 0.24, tT = 0.125, phi = 0.22, gap = 0.07, zin = 0.47;
    const cutM = M("streetHotCutM", { map: hotCutTex(), roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.15, emissive: 0x2a1604, emissiveIntensity: 0.3, side: THREE.DoubleSide }, Phys);
    const syrup = gloss("streetHotSyrup", 0x5a2608, 0.07, { emissive: 0x3a1602, emissiveIntensity: 0.55 });
    const ends: THREE.Vector3[] = [], wet: Geo[] = [];
    for (const s of [-1, 1]) { // -1 = the bigger piece on the left, 1 = the smaller one on the right
      const d = -s * 0.03, seed = 7 + s, c = Math.sqrt(tR * tR - d * d), th = -s * phi, half = sub(g);
      const inner = V3(-s * c, 0, d).applyAxisAngle(UP, th); // the end of the torn face next to the gap
      half.rotation.y = th; half.position.set((s * gap) / 2 - inner.x, 0, zin - inner.z);
      add(half, hotteokGeo(tR, tT, seed, d), m);
      add(half, hotCutGeo(tR, tT, seed, d), cutM);
      const xl = -s * (c - 0.075); // where the strand of syrup leaves this face
      ends.push(V3(xl, tT * 0.5, hotTear(xl, d, seed) + 0.005).applyAxisAngle(UP, th).add(half.position));
      const xd = s < 0 ? -0.03 : 0.07, zd = hotTear(xd, d, seed); // one fat drip running down the face onto the plate
      const drip = [[xd, tT * 0.5, zd], [xd + 0.004, tT * 0.3, zd + 0.008], [xd + 0.002, 0.016, zd + 0.012]].map(([x, y, z]) => V3(x, y, z).applyAxisAngle(UP, th).add(half.position).toArray());
      wet.push(rope(drip, (t) => 0.009 + 0.008 * sstep(0.35, 1, t), 16, 10));
    }
    const [a, b] = ends, zs = zin + 0.05;
    wet.push(rope([[a.x, a.y, a.z], [a.x * 0.6, 0.03, a.z * 0.45 + zs * 0.55], [0, 0.026, zs], [b.x * 0.6, 0.03, b.z * 0.45 + zs * 0.55], [b.x, b.y, b.z]],
      (t) => 0.014 + 0.008 * Math.sin(t * Math.PI) ** 2, 28, 10)); // runs out of both pieces and down into the puddle between them
    add(g, merge(wet), syrup);
    add(g, blobGeo(0.11, 0.02, [[2, 0.12, 0.5], [3, 0.08, 1.7], [5, 0.04, 0.3]]), syrup, 0.005, 0, zin + 0.04).scale.z = 0.6;
    const nuts: Geo[] = [], rnd = rng(15);
    for (const [x, z] of [[-0.06, 0.03], [0.055, 0.05], [0.0, 0.085], [0.075, 0.015]]) nuts.push(place(new THREE.IcosahedronGeometry(0.014 + rnd() * 0.005, 0), x, 0.021, zin + z, rnd() * 3, rnd() * 3, rnd() * 3));
    add(g, merge(nuts), mat("streetNut", 0xd2a25a, 0.6));
    eyesOn(g, disc, 0.07, [[0.1, 0.49], [0.26, 0.5]]);
    flatten(g);
  },
  // Fish-shaped waffle cake standing on its belly: golden brown, scales, gill and tail rays pressed in by the mould.
  fishbread(g) {
    const m = M("streetFish", {
      map: canvasTex("streetFishTex", 512, 356, (c, w, h) => fishDraw(c, w, h, false)),
      bumpMap: canvasTex("streetFishBump", 512, 356, (c, w, h) => fishDraw(c, w, h, true)), bumpScale: 3,
      roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.5, emissive: 0x3a1c00, emissiveIntensity: 0.22,
    }, Phys);
    const fish = add(g, fishGeo(), m); fish.rotation.x = -0.09;
    rest(fish);
    eyesOn(g, fish, 0.062, [[-0.4, 0.365], [-0.265, 0.365]]);
    flatten(g);
  },
  // Zone finale: a two-tier lacquer lunch box. The open tier leans on the closed one: rice with a pickled plum, rolled omelette,
  // fried shrimp, broccoli, an octopus sausage and a cherry tomato, with a green grass divider.
  bento(g) {
    const W = 1.08, D = 0.56, H = 0.23, lowH = 0.145, dC = 0.4, tilt = Math.asin(lowH / dC), zF = 0.47;
    const red = gloss("streetBentoRed", 0xc4161c, 0.18, { emissive: 0x3a0004, emissiveIntensity: 0.4 });
    const black = gloss("streetBentoBlack", 0x1c1a1e, 0.2), gilt = gold("streetBentoGold");
    const low = sub(g, 0, 0, zF - dC * Math.cos(tilt) - D / 2 + 0.01); // the open tier rests on its front edge
    add(low, slab(W - 0.02, D - 0.02, 0.075, 0.1), red);
    add(low, slab(W + 0.012, D + 0.012, 0.085, 0.05), black, 0, 0.097, 0);
    add(low, wallRing(W - 0.014, D - 0.014, 0.08, 0.012, 0.016), gilt, 0, 0.06, 0);
    const top = sub(g, 0, 0, zF); top.rotation.x = tilt;
    const box = sub(top, 0, 0, -D / 2);
    const shell = add(box, wallRing(W, D, 0.08, 0.03, H), red);
    add(box, wallRing(W - 0.058, D - 0.058, 0.052, 0.008, H - 0.004), black, 0, 0.002, 0);
    add(box, slab(W - 0.03, D - 0.03, 0.07, 0.028, 0.006), black);
    add(box, wallRing(W + 0.008, D + 0.008, 0.084, 0.012, 0.02), gilt, 0, H - 0.036, 0);
    add(box, new THREE.BoxGeometry(0.02, 0.2, D - 0.06), black, 0.005, 0.125, 0);
    // rice with a pickled plum
    const rice = lumpy(new RoundedBoxGeometry(0.5, 0.225, 0.47, 8, 0.07), 0.007, 22, 1);
    add(box, rice, riceM(), -0.262, 0.14, 0);
    add(box, lumpy(new THREE.SphereGeometry(0.062, 20, 14), 0.004, 40, 3), gloss("streetUme", 0xc81e3c, 0.25, { emissive: 0x5a0010, emissiveIntensity: 0.4 }), -0.262, 0.262, 0.0).scale.y = 0.8;
    const rnd = rng(30), seeds: Geo[] = [];
    for (let i = 0; i < 26; i++) { const x = -0.262 + (rnd() - 0.5) * 0.38, z = (rnd() - 0.5) * 0.36; if (Math.hypot(x + 0.262, z) > 0.09) seeds.push(place(seedGeo(0.013), x, 0.258, z, 0, rnd() * 3, 0)); }
    add(box, merge(seeds), mat("streetSesameBlack", 0x1c1a18, 0.45));
    // a bed of shredded cabbage lifts the side dishes into view
    add(box, lumpy(new RoundedBoxGeometry(0.49, 0.12, 0.48, 6, 0.045), 0.008, 30, 5), M("streetCabbage", { map: dustTex("streetCabbageTex", "#b4dc66", ["#e4f6a8", "#8cc044"], 1800), roughness: 0.7 }), 0.265, 0.085, 0);
    add(box, surf(24, 6, (u, v) => [0.03 + 0.48 * u, 0.1 + 0.27 * v + 0.022 * Math.sin(u * 26) * v, -0.225 + 0.03 * v * Math.sin(u * 37 + 1) + 0.015 * v]),
      mat("streetLettuce", 0x86cc3c, 0.6, 0, { side: THREE.DoubleSide, emissive: 0x1c4a08, emissiveIntensity: 0.25 }));
    // broccoli
    const brocGreen = M("streetBroccoli", { map: dustTex("streetBroccoliTex", "#2c8a2a", ["#56b04a", "#1c6420"], 2600), roughness: 0.85, emissive: 0x0c3a08, emissiveIntensity: 0.25 });
    const florets: Geo[] = [];
    for (const [x, y, z, s] of [[0, 0.03, 0, 1.1], [-0.05, 0, 0.02, 0.9], [0.05, 0.005, 0.01, 0.9], [0, 0.0, 0.055, 0.85], [0.01, 0.0, -0.05, 0.9], [-0.03, 0.035, -0.02, 0.7], [0.035, 0.03, 0.035, 0.7]])
      florets.push(place(lumpy(new THREE.SphereGeometry(0.052 * s, 12, 9), 0.006, 60, x * 40), 0.1 + x, 0.27 + y, -0.1 + z));
    add(box, merge(florets), brocGreen);
    C(box, 0.03, 0.034, 0.1, mat("streetBroccoliStem", 0x9ccc5a, 0.7), 0.1, 0.19, -0.1, 10);
    // two breaded fried shrimp, red tails up against the back wall
    const bodies: Geo[] = [], tails: Geo[] = [];
    for (const [x0, sk] of [[0.24, 0.05], [0.365, -0.04]]) {
      bodies.push(lumpy(rope([[x0, 0.17, 0.05], [x0 + sk * 0.4, 0.25, -0.06], [x0 + sk, 0.335, -0.17]], (t) => 0.05 - 0.016 * t, 24, 12), 0.006, 70, x0 * 9));
      for (const s of [-1, 1]) { const q = new THREE.SphereGeometry(0.05, 10, 8); q.scale(0.42, 1, 0.16); q.translate(0, 0.04, 0); tails.push(place(q, x0 + sk, 0.345, -0.18, -0.85, 0, s * 0.38)); }
    }
    add(box, merge(bodies), M("streetPanko", { map: dustTex("streetPankoTex", "#d48c26", ["#f2c462", "#a85e16", "#e6a83e"], 3000), roughness: 0.8, emissive: 0x4a2600, emissiveIntensity: 0.25 }));
    add(box, merge(tails), gloss("streetShrimpTail", 0xf0421c, 0.3, { emissive: 0x6a1000, emissiveIntensity: 0.4 }));
    // octopus sausage
    const saus: Geo[] = [place(new THREE.CapsuleGeometry(0.05, 0.05, 6, 14), 0, 0.085, 0)];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3, c = Math.cos(a), s = Math.sin(a); saus.push(rope([[c * 0.03, 0.04, s * 0.03], [c * 0.065, 0.014, s * 0.065], [c * 0.095, 0.02, s * 0.095], [c * 0.105, 0.045, s * 0.105]], 0.016, 14, 6)); }
    add(box, merge(saus), gloss("streetSausage", 0xd8382a, 0.25, { emissive: 0x5a0c04, emissiveIntensity: 0.35 }), 0.455, 0.14, -0.04);
    // rolled omelette, two slices showing the layers
    const tface = M("streetTamago", { map: tamagoTex(), roughness: 0.55 }), tside = mat("streetTamagoSide", 0xf0b92c, 0.6);
    for (const [x, z, rz] of [[0.115, 0.15, -0.05], [0.292, 0.135, 0.08]]) {
      add(box, new RoundedBoxGeometry(0.165, 0.15, 0.075, 4, 0.03), [tside, tside, tside, tside, tface, tface], x, 0.215, z).rotation.set(-0.7, 0, rz);
    }
    // cherry tomato
    S(box, 0.06, gloss("streetTomato", 0xe02214, 0.12, { emissive: 0x4a0400, emissiveIntensity: 0.35 }), 0.455, 0.2, 0.165, 1, 0.94, 1, 20, 14);
    C(box, 0.03, 0.004, 0.014, mat("streetCalyx", 0x2c8a2a, 0.6), 0.455, 0.258, 0.165, 5);
    // the green plastic grass that keeps the dishes apart
    const grass = new THREE.Shape(); grass.moveTo(0, 0);
    for (let i = 0; i < 8; i++) { grass.lineTo(i * 0.046 + 0.008, 0.07); grass.lineTo(i * 0.046 + 0.023, 0.07 + 0.075 + (i % 2) * 0.012); grass.lineTo(i * 0.046 + 0.038, 0.07); }
    grass.lineTo(0.368, 0); grass.closePath();
    add(box, new THREE.ShapeGeometry(grass), gloss("streetGrass", 0x18a836, 0.35, { side: THREE.DoubleSide, emissive: 0x064a10, emissiveIntensity: 0.4 }), 0.03, 0.13, 0.04).rotation.x = -0.2;
    eyesOn(g, shell, 0.07, [[-0.11, 0.1], [0.11, 0.1]]);
    flatten(g);
    g.rotation.y = 0.18;
  },
};
