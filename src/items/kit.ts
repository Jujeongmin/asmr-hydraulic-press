// Shared building blocks for item models.
// Every builder puts the item's bottom at y = 0 and stays within ~1.4 wide / ~1.3 tall so it fits the press.
// Geometries are created per spawn (disposed with the item); materials and textures are shared caches.
// All textures are drawn in code on a canvas (no image files).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { M, canvasTex } from "../scene";

export { THREE, RoundedBoxGeometry, M, canvasTex };
export type G = THREE.Object3D;
export type Builder = (g: THREE.Group) => void;
export const Phys = THREE.MeshPhysicalMaterial as any;
type Mat = THREE.Material | THREE.Material[];
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------- meshes ----------
export function add(g: G, geo: THREE.BufferGeometry, m: Mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh); return mesh;
}
export const S = (g: G, r: number, m: Mat, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 32, hs = 24) => {
  const o = add(g, new THREE.SphereGeometry(r, ws, hs), m, x, y, z); o.scale.set(sx, sy, sz); return o;
};
export const C = (g: G, rt: number, rb: number, h: number, m: Mat, x: number, y: number, z: number, seg = 32, hseg = 1, open = false) =>
  add(g, new THREE.CylinderGeometry(rt, rb, h, seg, hseg, open), m, x, y, z);
export const B = (g: G, w: number, h: number, d: number, m: Mat, x: number, y: number, z: number) =>
  add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const RB = (g: G, w: number, h: number, d: number, r: number, m: Mat, x: number, y: number, z: number, seg = 4) =>
  add(g, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999), m, x, y, z);
export const lathe = (g: G, pts: number[][], m: Mat, seg = 40) => add(g, new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg), m);
export const sub = (g: G, x = 0, y = 0, z = 0) => { const s = new THREE.Group(); s.position.set(x, y, z); g.add(s); return s; };

// ---------- materials ----------
export const mat = (key: string, color: number, roughness = 0.5, metalness = 0, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness, metalness, ...extra });
/** Glossy coated surface (candy, glazed chocolate, toy plastic). */
export const gloss = (key: string, color: number, roughness = 0.22, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness, clearcoat: 1, clearcoatRoughness: 0.12, ...extra }, Phys);
/** Bright gold / silver that stay readable in a dim room (a little self-light). */
export const gold = (key = "gold", extra: Record<string, unknown> = {}) =>
  M(key, { color: 0xffc93c, metalness: 0.72, roughness: 0.27, emissive: 0x5a3a00, emissiveIntensity: 0.6, ...extra });
export const silver = (key = "silver", extra: Record<string, unknown> = {}) =>
  M(key, { color: 0xf2f5f8, metalness: 0.72, roughness: 0.23, emissive: 0x2c3036, emissiveIntensity: 0.55, ...extra });
/** Soft powdery food (marshmallow, mochi, bread). */
export const soft = (key: string, map: THREE.Texture, sheen = 0xffffff) =>
  M(key, { map, roughness: 0.85, metalness: 0, sheen: 0.35, sheenColor: sheen, sheenRoughness: 0.8 }, Phys);
/** Clear tinted glass shell: see-through, bright rim, no depth write so the core inside stays visible. */
export const glassShell = (key: string, color: number, opacity = 0.3, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness: 0.04, metalness: 0, transparent: true, opacity, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.16,
    emissive: color, emissiveIntensity: 0.12, side: THREE.DoubleSide, ...extra }, Phys);
/** Glowing coloured heart inside a glass shell (opaque so it shows through). */
export const glassCore = (key: string, color: number) => M(key, { color, roughness: 0.3, emissive: color, emissiveIntensity: 0.4 });
export const jelly = (key: string, color: number, opacity = 0.6) =>
  M(key, { color, roughness: 0.06, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.04, emissive: color, emissiveIntensity: 0.18 }, Phys);

// ---------- geometry ----------
/** Rounded cylinder profile (pillow): rounded top/bottom edges and a slight belly; bottom at y = 0. */
export function pillowProfile(r: number, h: number, fillet: number, belly = 0.04) {
  const f = Math.min(fillet, h / 2 - 1e-3, r - 1e-3);
  const pts: THREE.Vector2[] = [V2(0, 0)];
  const N = 8;
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * (Math.PI / 2); pts.push(V2(r - f + Math.cos(a) * f, f + Math.sin(a) * f)); }
  for (let i = 1; i < 6; i++) { const t = i / 6; pts.push(V2(r + Math.sin(t * Math.PI) * belly * r, f + t * (h - 2 * f))); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push(V2(r - f + Math.cos(a) * f, h - f + Math.sin(a) * f)); }
  pts.push(V2(0, h));
  return pts;
}
export const pillowCyl = (r: number, h: number, fillet: number, belly = 0.04, seg = 48) => new THREE.LatheGeometry(pillowProfile(r, h, fillet, belly), seg);
/** Soft dome that sags out at the bottom like a mochi resting on a plate. */
export function domeGeo(r: number, h: number, seg = 48) {
  const pts: THREE.Vector2[] = [V2(0, 0)];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = (t * Math.PI) / 2;
    const sag = Math.exp(-t * 7) * 0.12 * r;
    pts.push(V2(Math.max(0.0001, Math.cos(a) * r + sag - (t < 0.06 ? (0.06 - t) * 1.5 * r : 0)), Math.sin(a) * h));
  }
  pts.push(V2(0, h));
  return new THREE.LatheGeometry(pts, seg);
}
/** Narrow the top of a geometry: x/z scale goes from 1 at the bottom to `top` at the top. */
export function taper<T extends THREE.BufferGeometry>(geo: T, top: number): T {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y || 1), k = 1 + (top - 1) * t;
    pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
  }
  pos.needsUpdate = true;
  if (geo.index) geo.computeVertexNormals(); // non-indexed (rounded box) keeps its smooth normals
  return geo;
}
/** Vertical ridges around a round shape (ramekins, cream swirls, macaron feet). */
export function flute<T extends THREE.BufferGeometry>(geo: T, n: number, amp: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (Math.hypot(x, z) < 1e-4) continue;
    const k = 1 + amp * Math.cos(n * Math.atan2(z, x));
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** Top-down texture mapping (so cookie tops, swirls and labels are not smeared around the axis). */
export function planarUV<T extends THREE.BufferGeometry>(geo: T, size: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / size + 0.5, pos.getZ(i) / size + 0.5);
  uv.needsUpdate = true;
  return geo;
}
/** Potato chip: a thin saddle with an uneven outline and a few blisters. `seed` makes every chip different. */
export function chipGeo(r: number, curve: number, seed = 0) {
  const rings = 10, seg = 32, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const h = (n: number) => { const s = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); };
  const p1 = h(1) * 6.28, p2 = h(2) * 6.28, p3 = h(3) * 6.28, oval = 0.78 + h(4) * 0.18, turn = (h(5) - 0.5) * 1.2;
  const blisters = [0, 1, 2, 3].map((i) => [(h(10 + i) - 0.5) * r * 1.2, (h(20 + i) - 0.5) * r, 0.01 + h(30 + i) * 0.014]);
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2;
    const edge = 1 + 0.07 * Math.sin(2 * a + p1) + 0.05 * Math.sin(3 * a + p2) + 0.035 * Math.sin(5 * a + p3);
    const rr = (i / rings) * r * edge;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr * oval;
    const cx = x * Math.cos(turn) - z * Math.sin(turn), cz = x * Math.sin(turn) + z * Math.cos(turn); // curl axis differs per chip
    let y = (curve * (cx * cx - cz * cz)) / (r * r);
    for (const [bx, bz, bh] of blisters) y += bh * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (0.003 + r * r * 0.02));
    pos.push(x, y, z); uv.push(x / (2.3 * r) + 0.5, z / (2.3 * r) + 0.5);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Gooey mound (slime, spilled goo): a fat-edged dome whose footprint wobbles in and out. Bottom at y = 0. */
export function blobGeo(R: number, H: number, lobes: number[][], rings = 14, seg = 56) {
  const pos: number[] = [], idx: number[] = [];
  const rad = (a: number) => { let k = 1; for (const [n, amp, ph] of lobes) k += amp * Math.sin(n * a + ph); return R * k; };
  for (let i = 0; i <= rings; i++) {
    const u = (i / rings) * (Math.PI / 2);          // 0 = top centre, PI/2 = rim on the plate
    const fr = Math.pow(Math.sin(u), 0.8), fy = Math.pow(Math.cos(u), 0.62); // flat top, bulging rim (surface tension)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, r = rad(a) * fr;
      pos.push(Math.cos(a) * r, H * fy, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Egg: round bottom half, longer top half. Height = 2.35 r, bottom at y = 0. */
export function eggGeo(r: number, seg = 40) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 32; i++) {
    const th = -Math.PI / 2 + (i / 32) * Math.PI;
    pts.push(V2(Math.max(0.0001, r * Math.cos(th)), th < 0 ? r + r * Math.sin(th) : r + 1.35 * r * Math.sin(th)));
  }
  return new THREE.LatheGeometry(pts, seg);
}
/** Strawberry: pointed tip at the bottom (y = 0), wide shoulders near the top. Height 0.26 * s. */
export const strawberryGeo = (s: number) =>
  new THREE.LatheGeometry([[0, 0], [0.06, 0.02], [0.11, 0.08], [0.13, 0.15], [0.12, 0.21], [0.07, 0.25], [0, 0.26]].map(([x, y]) => V2(x * s, y * s)), 28);
/** Apple with dimples at the top and bottom; height about 1.85 r. */
export function appleGeo(r: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = -Math.PI / 2 + t * Math.PI;
    const x = r * Math.cos(a) * (1 + 0.08 * Math.sin(t * Math.PI));
    const y = r * (Math.sin(a) + 1) * 0.92 - (t > 0.92 ? (t - 0.92) * r * 1.2 : 0) + (t < 0.08 ? (0.08 - t) * r * 0.6 : 0);
    pts.push(V2(Math.max(0.0001, x), y));
  }
  return new THREE.LatheGeometry(pts, 40);
}
/** Tube along a curve whose radius changes along its length (banana, glass drop tail). */
export function taperTube(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, tub = 40, rad = 14) {
  const geo = new THREE.TubeGeometry(curve, tub, 1, rad, false);
  const pos = geo.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (rad + 1)) / tub;
    curve.getPointAt(Math.min(1, t), c);
    const k = radius(t);
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
export function starShape(r1: number, r2: number, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}
export function pointInShape(shape: THREE.Shape, x: number, y: number) {
  const pts = shape.getPoints(48); let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// ---------- props ----------
/** Small white plate; returns the height of its top surface. */
export function plate(g: G, r: number) {
  lathe(g, [[0, 0], [r * 0.55, 0], [r * 0.6, 0.02], [r * 0.95, 0.045], [r, 0.06], [r * 0.93, 0.06], [r * 0.6, 0.035], [0, 0.035]], gloss("plate", 0xfbfaf7, 0.25), 48);
  return 0.035;
}
/** Red velvet cushion with gold tassels; returns the height of its top. */
export function cushion(g: G) {
  RB(g, 1.0, 0.22, 1.0, 0.1, M("velvet", { color: 0x8e1b3a, roughness: 0.95, sheen: 1, sheenColor: 0xff8fb0 }, Phys), 0, 0.11, 0, 5);
  const t = gold("tassel");
  for (const [x, z] of [[0.48, 0.48], [-0.48, 0.48], [0.48, -0.48], [-0.48, -0.48]]) { S(g, 0.04, t, x, 0.2, z, 1, 1, 1, 10, 8); C(g, 0.035, 0.015, 0.14, t, x, 0.11, z, 8); }
  return 0.2;
}
/** Where the googly eyes go on a model with a designed face: [x, y, z] or [x, y, z, nx, ny, nz] per eye (see src/eyes.ts). */
export function eyesAt(g: G, r: number, pts: number[][]) { g.userData.eyes = { r, pts }; }
/** Cute face: blush, and the spot for two googly eyes. */
export function face(g: G, z: number, y: number, s = 1) {
  eyesAt(g, 0.075 * s, [[-0.1 * s, y, z], [0.1 * s, y, z]]);
  const blush = mat("blush", 0xff8fa8, 0.8);
  S(g, 0.045 * s, blush, -0.22 * s, y - 0.07, z - 0.02, 1, 0.5, 0.3, 10, 8); S(g, 0.045 * s, blush, 0.22 * s, y - 0.07, z - 0.02, 1, 0.5, 0.3, 10, 8);
}
/** Sculpted keycap: rounded, tapered, with the legend printed on the top and front faces (part of the cap itself). */
export function keycap(g: G, x: number, y: number, z: number, s: number, color: number, ch: string, ry = 0) {
  const hex = "#" + color.toString(16).padStart(6, "0");
  const body = M("capBody" + color, { color, roughness: 0.42, clearcoat: 0.35 }, Phys);
  const legend = M("capLegend" + ch + color, { map: letterTex(ch, hex, "#34344a"), roughness: 0.42, clearcoat: 0.35 }, Phys);
  const geo = taper(new RoundedBoxGeometry(0.8 * s, 0.5 * s, 0.8 * s, 4, 0.09 * s), 0.74);
  geo.translate(0, 0.25 * s, 0);
  const k = add(g, geo, [body, body, legend, body, legend, body], x, y, z); // box faces: +x -x +y -y +z -z
  k.rotation.y = ry;
  return k;
}
/** Faceted gem. brilliant = round cut, emerald = rectangular step cut. Bottom tip at y = 0. */
export function gem(g: G, key: string, color: number, cut: "brilliant" | "emerald") {
  const m = M(key, { color, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.86, emissive: color, emissiveIntensity: 0.22, flatShading: true, clearcoat: 1 }, Phys);
  if (cut === "brilliant") {
    C(g, 0.55, 0.0, 0.5, m, 0, 0.25, 0, 8); C(g, 0.3, 0.55, 0.2, m, 0, 0.6, 0, 8);
  } else {
    for (const [rt, rb, h, y] of [[0.4, 0.14, 0.34, 0.17], [0.4, 0.4, 0.07, 0.375], [0.26, 0.4, 0.15, 0.485]]) {
      const c = C(g, rt, rb, h, m, 0, y, 0, 4); c.rotation.y = Math.PI / 4; c.scale.set(1.25, 1, 0.82);
    }
  }
}

// ---------- canvas textures ----------
const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
/** Powdery speckles (rice flour, sugar dust, seasoning). */
export const dustTex = (key: string, base: string, dots: string[], density = 1600) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < density; i++) {
    c.fillStyle = dots[i % dots.length]; c.globalAlpha = 0.25 + Math.random() * 0.5;
    const s = 0.6 + Math.random() * 1.6; c.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  c.globalAlpha = 1;
});
/** Vertical colour fade with a little grain (baked crust, peach blush). */
export const fadeTex = (key: string, stops: [number, string][]) => canvasTex(key, 8, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.3;
  for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#e8dccf"; c.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
  c.globalAlpha = 1;
});
export const woodTex = () => canvasTex("wood", 256, 128, (c, w, h) => {
  c.fillStyle = "#c58b52"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { c.strokeStyle = i % 3 ? "#b27a45" : "#d9a46b"; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3); c.stroke(); }
});
/** Cookie top: baked gradient (darker rim), crumb speckle, cracks, sugar glints. Use with planarUV. */
export const cookieTopTex = () => canvasTex("cookieTop", 256, 256, (c, w, h) => {
  const gr = c.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, w * 0.5);
  gr.addColorStop(0, "#e0ab66"); gr.addColorStop(0.65, "#cc8e48"); gr.addColorStop(1, "#99591f");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { c.globalAlpha = 0.35; c.fillStyle = Math.random() < 0.5 ? "#b9783a" : "#f0c88e"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  c.globalAlpha = 0.6; c.strokeStyle = "#85501f"; c.lineCap = "round";
  for (let i = 0; i < 18; i++) {
    c.lineWidth = 1 + Math.random() * 2.5; c.beginPath();
    let x = w * (0.18 + Math.random() * 0.64), y = h * (0.18 + Math.random() * 0.64); c.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 46; y += (Math.random() - 0.5) * 46; c.lineTo(x, y); }
    c.stroke();
  }
  c.globalAlpha = 0.55; c.fillStyle = "#fff2d6";
  for (let i = 0; i < 130; i++) c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  c.globalAlpha = 1;
});
/** Inside of a broken cookie: pale crumb with air holes. */
export const crumbTex = () => canvasTex("cookieCrumb", 128, 128, (c, w, h) => {
  c.fillStyle = "#e6bd7e"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { c.globalAlpha = 0.5; c.fillStyle = Math.random() < 0.5 ? "#c9954f" : "#f6dcae"; const s = 1 + Math.random() * 3; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
  c.globalAlpha = 0.45; c.fillStyle = "#a9722f";
  for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
});
/** Honeycomb toffee / burnt sugar bubbles. */
export const honeyTex = () => canvasTex("honeyTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#d48f2c"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < 0.5 ? "#b8711c" : "#e9a948"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, 7); c.fill(); }
});
/** Two-colour spiral (lollipops, peppermints). Use with planarUV. */
export const swirlTex = (key: string, a: string, b: string, arms = 5, twist = 1.6) => canvasTex(key, 256, 256, (c, w, h) => {
  const img = c.createImageData(w, h), ca = rgb(a), cb = rgb(b);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x / w - 0.5, dy = y / h - 0.5;
    const v = Math.sin(Math.atan2(dy, dx) * arms + Math.hypot(dx, dy) * twist * Math.PI * 4);
    const t = Math.max(0, Math.min(1, v * 6 + 0.5)), i = (y * w + x) * 4;
    img.data[i] = ca[0] * t + cb[0] * (1 - t); img.data[i + 1] = ca[1] * t + cb[1] * (1 - t); img.data[i + 2] = ca[2] * t + cb[2] * (1 - t); img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
});
export const labelTex = (key: string, text: string, bg: string, fg: string, stripe?: string) => canvasTex(key, 512, 128, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  if (stripe) { c.fillStyle = stripe; c.fillRect(0, h * 0.74, w, h * 0.1); c.fillRect(0, h * 0.16, w, h * 0.06); }
  c.fillStyle = fg; c.font = "bold 60px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2);
});
/** Vertical stripes that wrap around a sphere (watermelon rind). */
export const stripesTex = (key: string, a: string, b: string, n: number) => canvasTex(key, 256, 128, (c, w, h) => {
  c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * w; c.beginPath(); c.moveTo(x, 0);
    for (let y = 0; y <= h; y += 8) c.lineTo(x + Math.sin(y * 0.15 + i) * 4, y);
    c.lineTo(x + (w / n) * 0.42, h);
    for (let y = h; y >= 0; y -= 8) c.lineTo(x + (w / n) * 0.42 + Math.sin(y * 0.15 + i * 2) * 4, y);
    c.fill();
  }
});
export const diamondTex = (key: string, base: string, line: string) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h); c.strokeStyle = line; c.lineWidth = 4;
  for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + h, h); c.stroke(); c.beginPath(); c.moveTo(i * 32 + h, 0); c.lineTo(i * 32, h); c.stroke(); }
});
export const coinTex = () => canvasTex("coinFace", 128, 128, (c, w) => {
  const gr = c.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2); gr.addColorStop(0, "#ffe68a"); gr.addColorStop(1, "#e0aa30");
  c.fillStyle = gr; c.fillRect(0, 0, w, w);
  c.strokeStyle = "#b8861f"; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, w / 2, w * 0.4, 0, 7); c.stroke();
  c.fillStyle = "#c8952a"; c.beginPath();
  for (let i = 0; i <= 10; i++) { const r = i % 2 ? 14 : 32, a = (i / 10) * Math.PI * 2 - Math.PI / 2; const x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.fill();
});
export const letterTex = (ch: string, bg: string, fg: string) => canvasTex("key_" + ch + bg, 128, 128, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = "bold 70px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, w / 2, h / 2 + 4);
});
