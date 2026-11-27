// Zone 25: Beach. Beach gear: plastic pops and cracks, shells crunch. The open cooler full of ice is the finale.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, silver, glassShell, taper, taperTube, pillowCyl, eyesAt, canvasTex, dustTex, fadeTex,
  type Builder, type G,
} from "./kit";

const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
type Ctx = CanvasRenderingContext2D;
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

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
/** Move a loose geometry into place (rotate, then translate). */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Stand a +y pointing piece at `at`, turned so its axis points along `dir`. */
function aimed<T extends THREE.BufferGeometry>(geo: T, at: THREE.Vector3, dir: THREE.Vector3): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), V3(1, 1, 1)));
  return geo;
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box.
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
/** Settle a tilted piece on the plate: move `grp` so the lowest point of `solid` is at y = 0. */
function rest(grp: THREE.Object3D, solid: THREE.Object3D = grp) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(solid, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** Googly eye spots given in the space of a part (`node`): [x, y, z, nx, ny, nz] each. */
function eyesFrom(g: THREE.Group, node: THREE.Object3D, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  eyesAt(g, r, pts.map(([x, y, z, nx, ny, nz]) => {
    const p = node.localToWorld(V3(x, y, z)), n = V3(nx, ny, nz).transformDirection(node.matrixWorld);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
const tiled = (t: THREE.Texture, rx: number, ry: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
/** Texture runs bottom to top by height (y0..y1) instead of by profile point. */
function yUV<T extends THREE.BufferGeometry>(geo: T, y0: number, y1: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
  return geo;
}
const splinePts = (pts: number[][], n: number) => new THREE.SplineCurve(pts.map(([x, y]) => V2(x, y))).getPoints(n);

type Prof = (t: number) => [number, number]; // t 0 (bottom pole) .. 1 (top pole) -> [radius, height]
/** Surface of revolution whose radius can also change with the angle (knobs, ribs). u = angle, v = t. */
function revolve(prof: Prof, rows = 40, seg = 48, mod?: (a: number, t: number) => number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, [r, y] = prof(t);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, k = Math.max(0, r) * (mod ? mod(a, t) : 1);
      pos.push(Math.cos(a) * k, y, Math.sin(a) * k); uv.push(j / seg, t);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  return closed(pos, uv, idx, rows, W);
}
/** Grid mesh that closes on itself along u: the normals are matched along the seam so no line shows. */
function closed(pos: number[], uv: number[], idx: number[], rows: number, W: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) {
    const a = i * W, b = a + W - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return geo;
}
/** Outline through the given corners with every corner rounded off. */
function roundedPath<T extends THREE.Path>(target: T, pts: number[][], r: number): T {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const d0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]), d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k0 = Math.min(r, d0 / 2) / d0, k2 = Math.min(r, d2 / 2) / d2;
    const ax = p1[0] + (p0[0] - p1[0]) * k0, ay = p1[1] + (p0[1] - p1[1]) * k0, bx = p1[0] + (p2[0] - p1[0]) * k2, by = p1[1] + (p2[1] - p1[1]) * k2;
    if (i) target.lineTo(ax, ay); else target.moveTo(ax, ay);
    target.quadraticCurveTo(p1[0], p1[1], bx, by);
  }
  target.closePath();
  return target;
}
const word = (c: Ctx, t: string, x: number, y: number, px: number, col: string) => {
  c.fillStyle = col; c.font = `900 ${px}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y);
};

// ---------- flip flops ----------
/** Outline of a foam sole seen from above: toes toward +x. `side` = 1 / -1 mirrors it (left / right foot). */
function soleShape(side: number) {
  const P = [[-0.39, 0], [-0.365, 0.08], [-0.26, 0.116], [-0.09, 0.112], [0.1, 0.135], [0.26, 0.15], [0.36, 0.115], [0.395, 0.035], [0.375, -0.055],
    [0.29, -0.128], [0.12, -0.146], [-0.08, -0.118], [-0.26, -0.118], [-0.365, -0.08]];
  const curve = new THREE.CatmullRomCurve3(P.map(([x, y]) => V3(x, y * side, 0)), true, "catmullrom", 0.5);
  return new THREE.Shape(curve.getPoints(72).slice(0, -1).map((p) => V2(p.x, p.y)));
}
/** One slab of the sole, lying flat with its underside at height y. */
function soleLayer(shape: THREE.Shape, depth: number, y: number, bevel: number) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  geo.translate(0, 0, bevel); geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0);
  return geo;
}
const FLOP_T = 0.08; // height of the footbed
/** One flip flop in its own group: three foam layers, a toe post and the two straps of the thong. */
function flop(parent: G, side: number) {
  const f = sub(parent), sh = soleShape(side);
  const grip = tiled(canvasTex("beachFlopGrip", 32, 32, (c, w, h) => {
    c.fillStyle = "#008d88"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#10b0a8"; c.beginPath(); c.arc(w / 2, h / 2, 6, 0, 7); c.fill();
    c.fillStyle = "#006f6b"; c.beginPath(); c.arc(w / 2 + 2, h / 2 + 2, 3.5, 0, 7); c.fill();
  }), 22, 22);
  const top = M("beachFlopTop", { map: grip, roughness: 0.8 }), teal = mat("beachFlopTeal", 0x008d88, 0.8);
  add(f, soleLayer(sh, 0.022, 0, 0.006), mat("beachFlopPink", 0xff3a8c, 0.8));
  add(f, soleLayer(sh, 0.008, 0.032, 0.004), mat("beachFlopWhite", 0xfff1dc, 0.8));
  add(f, soleLayer(sh, 0.022, 0.046, 0.006), [top, teal]);
  const strap = gloss("beachFlopStrap", 0xffc414, 0.3, { emissive: 0x6a4200, emissiveIntensity: 0.3 });
  const pz = 0.03 * side, T = FLOP_T; // the post sits between the big toe and the next one
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([V3(0.215, T + 0.03, pz), V3(0.165, T + 0.09, pz + s * 0.035), V3(0.05, T + 0.115, s * 0.088), V3(-0.05, T + 0.05, s * 0.1), V3(-0.075, T - 0.02, s * 0.098)]);
    add(f, taperTube(curve, (t) => 0.019 + 0.007 * Math.sin(Math.PI * t), 36, 10), strap);
  }
  C(f, 0.019, 0.023, 0.05, strap, 0.215, T + 0.02, pz, 12);
  S(f, 0.027, strap, 0.215, T + 0.04, pz, 1, 0.8, 1, 14, 10);
  return f;
}

// ---------- seashells ----------
/** Height of a scallop's dome above its flat back at fan angle a (-half..half) and distance t (0 hinge .. 1 rim). */
const scallopZ = (R: number, half: number, bulge: number, a: number, t: number) =>
  R * bulge * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.72))), 0.9) * (0.3 + 0.7 * Math.sqrt(Math.max(0, Math.cos((a / half) * (Math.PI / 2)))));
/** Scallop valve: a ribbed fan standing in the xy plane (hinge at the origin, rim up), bulging toward +z. */
function scallopGeo(R: number, ribs: number, half: number, bulge: number) {
  const na = ribs * 8, nt = 18, pos: number[] = [], uv: number[] = [], idx: number[] = [], W = na + 1;
  for (let i = 0; i <= nt; i++) for (let j = 0; j <= na; j++) {
    const t = i / nt, f = j / na, a = (f * 2 - 1) * half, rib = Math.cos(f * ribs * TAU);
    const r = R * t * (1 + 0.04 * rib * t) * (1 - 0.1 * (a / half) ** 2);
    pos.push(Math.sin(a) * r, Math.cos(a) * r, scallopZ(R, half, bulge, a, t) + 0.018 * R * rib * Math.pow(t, 0.6));
    uv.push(f, t);
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Fan shell colours: hinge at the bottom, rim at the top, a shadow in every groove and a few growth rings. */
const fanM = (key: string, stops: [number, string][], line: string, ribs: number) => M(key, {
  map: canvasTex(key + "Tex", 256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0); for (const [o, col] of stops) gr.addColorStop(o, col);
    c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = line;
    for (let k = 0; k < ribs; k++) { c.globalAlpha = 0.3; c.fillRect(((k + 0.5) / ribs) * w - 2.5, 0, 5, h); }
    for (const [y, a] of [[0.1, 0.3], [0.27, 0.2], [0.46, 0.26], [0.63, 0.18], [0.78, 0.26]]) { c.globalAlpha = a; c.fillRect(0, h * y, w, 3 + y * 6); }
    c.globalAlpha = 1;
  }), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide,
}, Phys);
/** Spiral shell colours: wavy flame stripes running from the base to the tip, over a fade. */
const flameM = (key: string, stops: [number, string][], line: string, n: number) => M(key, {
  map: canvasTex(key + "Tex", 256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0); for (const [o, col] of stops) gr.addColorStop(o, col);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.strokeStyle = line; c.lineCap = "round";
    for (let k = 0; k < n; k++) for (const o of [-w, 0, w]) {
      c.globalAlpha = 0.6; c.lineWidth = 5 + (k % 3) * 2; c.beginPath();
      for (let y = 0; y <= h; y += 8) { const x = ((k + 0.5) / n) * w + o + Math.sin(y * 0.11 + k * 1.7) * 9; if (y) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
    c.globalAlpha = 1;
  }), roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3,
}, Phys);
/** Tall spiral shell standing on its base, apex up: `turns` whorls that shrink toward the tip. */
const towerProf = (R: number, H: number, turns: number): Prof => (t) => {
  if (t <= 0 || t >= 1) return [0, t * H];
  const env = Math.pow(Math.min(1, t / 0.08), 0.4) * Math.pow(1 - t, 0.9);
  return [R * env * (0.8 + 0.2 * Math.pow(Math.abs(Math.sin(Math.PI * turns * Math.pow(t, 0.8))), 0.6)), t * H];
};
/** Conch: thin canal at the bottom, fat body whorl, a sharp shoulder, then a short stepped spire. */
const conchProf = (R: number, L: number): Prof => (t) => {
  if (t <= 0 || t >= 1) return [0, t * L];
  if (t < 0.48) return [R * (0.1 + 0.9 * sstep(0.04, 0.48, t)) * Math.sqrt(Math.min(1, t / 0.03)), t * L];
  const u = (t - 0.48) / 0.52;
  return [R * 0.86 * Math.pow(1 - u, 0.9) * (0.78 + 0.22 * Math.pow(Math.abs(Math.sin(Math.PI * 3.5 * Math.pow(u, 0.85))), 0.6)), t * L];
};

/**
 * Conch lip: a thick wing that grows out of the body whorl along the shell's length (axis = y) and flares outward.
 * It lies in the half-plane out = +x with its mouth face toward +z, `lift` body radii in front of the axis.
 * `body(t)` = the whorl's radius without its ledges and knobs (a step there would show as a ridge across the mouth).
 * `inner` = where it starts, as a fraction of the body radius (inside the shell, so it is never detached);
 * `rmax` = how far from the axis its rim reaches; `dz` pushes the whole piece toward the mouth face
 * (the pink mouth is the same shape, a little smaller and pushed out, so it sits on the lip's face).
 */
function conchLipGeo(body: (t: number) => number, L: number, t0: number, t1: number, inner: number, rmax: number, thick: number, lift: number, dz = 0) {
  const geo = new THREE.SphereGeometry(1, 28, 22), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i), rho = Math.sqrt(Math.max(0, 1 - py * py)), qx = rho > 1e-5 ? pos.getX(i) / rho : 0, qz = rho > 1e-5 ? pos.getZ(i) / rho : 0;
    const t = t0 + ((t1 - t0) * (py + 1)) / 2, rb = body(t), w = Math.pow(rho, 0.5);
    const reach = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(sstep(0.04, 0.64, t), 1.25))), 0.4); // a broad wing, widest just under the shoulder
    const inn = rb * inner, out = rb + Math.max(0, rmax - rb) * reach, rad = (inn + out) / 2 + (qx * w * (out - inn)) / 2;
    const past = Math.max(0, rad - rb) / Math.max(0.02, 0.26 - rb);
    pos.setXYZ(i, rad, t * L, lift * rb + dz + qz * w * thick - 0.03 * past * past); // the rim curls back a little
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- starfish ----------
/** Puffy five-armed star in the xy plane (one arm up), fat side toward +z. `front(a, r)` = height of the front skin. */
function starfishGeo(R: number, Hf: number, Hb: number) {
  const w5 = TAU / 5;
  const arm = (a: number) => { const d = (((a - Math.PI / 2) % w5) + w5) % w5; return Math.max(0, Math.cos(Math.min(d, w5 - d) * 2.5)); }; // 1 along an arm, 0 between two
  const rho = (a: number) => R * (0.36 + 0.64 * Math.pow(arm(a), 1.7));
  const zAt = (a: number, t: number, cz: number) => (cz > 0 ? Hf * cz * (1 - 0.4 * t * (1 - arm(a))) : Hb * cz) + 0.09 * R * t * t * Math.sin(a + 0.5); // lazy wave in the arms
  const seg = 120, rows = 28, pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) {
    const v = (i / rows) * Math.PI, t = Math.sin(v), cz = Math.cos(v);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, r = rho(a) * Math.pow(t, 0.9), x = Math.cos(a) * r, y = Math.sin(a) * r;
      pos.push(x, y, zAt(a, t, cz)); uv.push(x / (2 * R) + 0.5, y / (2 * R) + 0.5);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = closed(pos, uv, idx, rows, W), n = geo.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= seg; j++) { n.setXYZ(j, 0, 0, 1); n.setXYZ(rows * W + j, 0, 0, -1); }
  const front = (a: number, r: number) => { const t = Math.min(0.999, Math.pow(r / rho(a), 1 / 0.9)); return zAt(a, t, Math.sqrt(1 - t * t)); };
  return { geo, front };
}

export const beach: Record<string, Builder> = {
  // Red seaside pail heaped with sand, a blue spade stuck in it and the yellow handle hanging down the front.
  sandbucket(g) {
    const H = 0.64, rb = 0.26, rt = 0.39, k = (rt - rb) / H, rAt = (y: number) => rb + k * y;
    const red = gloss("beachBucketRed", 0xe2202b, 0.3, { emissive: 0x6a0408, emissiveIntensity: 0.3 });
    const yellow = gloss("beachBucketYellow", 0xffbe10, 0.3, { emissive: 0x6a4200, emissiveIntensity: 0.3 });
    const blue = gloss("beachSpadeBlue", 0x1a6cf0, 0.3, { emissive: 0x04226a, emissiveIntensity: 0.35 });
    lathe(g, [[0, 0], [rb - 0.035, 0], [rb - 0.008, 0.007], [rb, 0.03], [rAt(0.5), 0.5], [rAt(0.51) + 0.012, 0.515], [rAt(0.55) + 0.012, 0.55], [rAt(0.56), 0.565],
      [rt, H], [rt - 0.024, H], [rAt(H - 0.14) - 0.024, H - 0.14]], red, 56);
    add(g, new THREE.TorusGeometry(rt - 0.006, 0.03, 12, 56).rotateX(Math.PI / 2), yellow, 0, H, 0);
    // sand heaped above the rim
    const hr = rt - 0.028, heap = new THREE.SphereGeometry(hr, 44, 12, 0, TAU, 0, Math.PI / 2), hp = heap.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), up = y / hr;
      hp.setY(i, y * 0.42 + up * (0.03 * Math.sin(13 * x + 1) * Math.cos(11 * z + 2) + 0.015 * Math.sin(29 * x + 3) * Math.sin(27 * z)));
    }
    heap.computeVertexNormals();
    const sandTex = tiled(dustTex("beachSandTex", "#d3a14e", ["#a97a30", "#f4d89a", "#8a6222", "#e8c070"], 3200), 3, 2);
    add(g, heap, M("beachSand", { map: sandTex, roughness: 1 }), 0, H - 0.055, 0);
    // spade: blade buried in the sand, round grip at the top
    const sp = sub(g, 0.1, H + 0.03, 0.08); sp.rotation.set(0.3, 0.3, -0.4);
    RB(sp, 0.17, 0.24, 0.03, 0.03, blue, 0, 0.04, 0, 3);
    C(sp, 0.02, 0.024, 0.2, blue, 0, 0.25, 0, 12);
    add(sp, new THREE.TorusGeometry(0.05, 0.019, 10, 24), blue, 0, 0.39, 0);
    // the handle hangs from two ears and rests against the front of the wall
    const py = H - 0.06, Rh = rAt(py) + 0.022, th = 0.36;
    const hc = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI; return V3(-Math.cos(a) * Rh, py - Math.sin(a) * Rh * Math.sin(th), Math.sin(a) * Rh * Math.cos(th));
    }));
    add(g, taperTube(hc, (t) => 0.017 + 0.013 * sstep(0.12, 0.07, Math.abs(t - 0.5)), 72, 10), yellow);
    for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16).rotateZ(Math.PI / 2), yellow, s * (rAt(py) + 0.012), py, 0);
    const ey = 0.27, er = rAt(ey);
    eyesAt(g, 0.085, [-1, 1].map((s) => { const x = s * 0.115, z = Math.sqrt(er * er - x * x); return [x, ey, z, x, -k * er, z]; }));
    flatten(g);
  },

  // Inflatable beach ball: six bright panels meeting at a white cap, tipped so the cap shows, with its little valve.
  beachball(g) {
    const R = 0.5, cols = ["#e8202c", "#fff3df", "#ffc414", "#1877f2", "#fff3df", "#19b34a"];
    const tex = canvasTex("beachBallTex", 768, 384, (c, w, h) => {
      cols.forEach((col, i) => { c.fillStyle = col; c.fillRect((i / 6) * w, 0, w / 6 + 1, h); });
      c.fillStyle = "rgba(60,40,30,0.3)"; for (let i = 0; i <= 6; i++) c.fillRect((i / 6) * w - 1.5, 0, 3, h); // welded seams
      c.fillStyle = "#fff3df"; c.fillRect(0, 0, w, h * 0.085); c.fillRect(0, h * 0.915, w, h * 0.085);        // round cap at each pole
      c.fillStyle = "rgba(60,40,30,0.3)"; c.fillRect(0, h * 0.085 - 1, w, 2.5); c.fillRect(0, h * 0.915 - 1, w, 2.5);
    });
    const spin = <T extends THREE.BufferGeometry>(geo: T): T => { geo.rotateY(0.9); geo.rotateX(0.72); geo.rotateZ(-0.3); return geo; };
    add(g, spin(new THREE.SphereGeometry(R, 56, 40)), M("beachBall", { map: tex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys), 0, R, 0);
    const dir = V3(Math.sin(0.46) * Math.cos(1.0), Math.cos(0.46), Math.sin(0.46) * Math.sin(1.0));
    add(g, spin(aimed(new THREE.CylinderGeometry(0.02, 0.03, 0.024, 14), dir.clone().multiplyScalar(R + 0.006), dir)), mat("beachBallValve", 0xf2ede0, 0.35), 0, R, 0);
    eyesAt(g, 0.095, [-1, 1].map((s) => { const x = s * 0.115, y = 0.1 * R, z = Math.sqrt(R * R - x * x - y * y); return [x, R + y, z, x, y, z]; }));
  },

  // A pair of foam flip flops: one lying flat, the other propped against it so the footbed and the thong show.
  flipflops(g) {
    const a = flop(g, 1); a.position.set(0.02, 0, -0.14); a.rotation.y = 0.18;
    const b = flop(g, -1), tilt = 0.87; // how steeply the second one leans (radians up from the plate)
    const X = V3(0.12, Math.sin(tilt), -Math.cos(tilt)).normalize();
    const Z = V3(0, 0, 0).crossVectors(X, V3(0, Math.cos(tilt), Math.sin(tilt))).normalize(), Y = V3(0, 0, 0).crossVectors(Z, X);
    b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    b.position.set(-0.24, 0, 0.09).addScaledVector(X, 0.39); // its heel stands on the plate just in front of the flat one
    rest(b);
    eyesFrom(g, b, 0.06, [[-0.2, FLOP_T, -0.062, 0, 1, 0], [-0.2, FLOP_T, 0.062, 0, 1, 0]]);
    flatten(g);
  },

  // Shells from the tide line: a ribbed scallop propped up, a tall tower shell, a conch showing its pink mouth and two little clams.
  seashells(g) {
    const R = 0.48, half = 1.0, bulge = 0.2;
    const sc = sub(g, -0.1, 0, -0.06);
    const scM = fanM("beachScallop", [[0, "#ffdcaa"], [0.3, "#ffa873"], [0.7, "#ff7452"], [1, "#e44a3a"]], "#9c2a26", 11);
    add(sc, scallopGeo(R, 11, half, bulge), scM);
    sc.rotation.set(-0.3, 0.1, 0.05);
    // the two little ears either side of the hinge: one flat piece tucked behind the fan, in the fan's own colour,
    // wide along the hinge line and cut off level with the plate (the fan leans back, so a square end would show its underside)
    const ears = new THREE.ExtrudeGeometry(roundedPath(new THREE.Shape(), [[-0.08, 0.08], [0.08, 0.08], [0.152, -0.034], [-0.152, -0.034]], 0.015),
      { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.013);
    const earUv = ears.attributes.uv as THREE.BufferAttribute, earPos = ears.attributes.position as THREE.BufferAttribute;
    const plateUp = UP.clone().applyQuaternion(sc.quaternion.clone().invert()); // "up" on the press, seen from the leaning shell
    for (let i = 0; i < earPos.count; i++) {
      const under = plateUp.x * earPos.getX(i) + plateUp.y * earPos.getY(i) + plateUp.z * earPos.getZ(i) + 0.004;
      if (under < 0) earPos.setY(i, earPos.getY(i) - under / plateUp.y);
      earUv.setXY(i, 0.5 + earPos.getX(i) * 1.5, 0.62); // a band of the fan's texture between two growth rings: its colour and a few grooves
    }
    ears.computeVertexNormals();
    add(sc, ears, scM);
    rest(sc);
    const tw = sub(g, 0.31, 0, -0.14);
    add(tw, revolve(towerProf(0.17, 0.64, 6), 64, 40), flameM("beachTower", [[0, "#c9a0ee"], [0.6, "#a877dd"], [1, "#7d4cc0"]], "#5a2c9a", 9));
    tw.rotation.set(0.05, 0.5, 0.14); rest(tw);
    // conch, built standing on its canal (axis = y), rolled until the lip faces the front, then laid on its side
    const co = sub(g, 0.06, 0, 0.2), ci = sub(co), L = 0.52, CR = 0.16, cProf = conchProf(CR, L);
    const conchM = flameM("beachConch", [[0, "#f3cf9a"], [0.5, "#fbe6bf"], [1, "#e9b877"]], "#a85a22", 10);
    const crown = (a: number) => sstep(0.7, 1.08, Math.abs(Math.atan2(Math.sin(a - 0.87), Math.cos(a - 0.87)))); // no knobs where the mouth is
    add(ci, revolve(cProf, 64, 56, (a, t) => 1 + 0.2 * crown(a) * Math.pow(Math.max(0, Math.cos(7 * a)), 1.2) * Math.exp(-(((t - 0.46) / 0.07) ** 2))), conchM); // shoulder knobs (7 around)
    const cBody = (t: number) => CR * (0.1 + 0.9 * sstep(0.04, 0.48, t)) * (1 - 0.5 * sstep(0.48, 0.66, t));
    add(ci, conchLipGeo(cBody, L, 0.04, 0.64, 0.2, 0.26, 0.028, 0.75), conchM);
    add(ci, conchLipGeo(cBody, L, 0.08, 0.6, 0.25, 0.236, 0.022, 0.75, 0.012), gloss("beachConchLip", 0xff7a94, 0.28, { emissive: 0x7a1a2a, emissiveIntensity: 0.25 })); // the pink mouth, on the lip's face
    add(ci, conchLipGeo(cBody, L, 0.13, 0.55, 0.25, 0.185, 0.018, 0.75, 0.02), gloss("beachConchThroat", 0xf2608a, 0.28, { emissive: 0x6a1030, emissiveIntensity: 0.25 })); // deeper pink toward the inside
    ci.rotation.y = -0.6;
    co.rotation.set(0, 0.12, -Math.PI / 2 + 0.22); rest(co);
    add(g, place(scallopGeo(0.21, 9, 1.1, 0.42).rotateX(-Math.PI / 2), -0.42, 0.006, 0.22, 0, 2.5, 0),
      fanM("beachClamYellow", [[0, "#ffe07a"], [0.5, "#ffc21a"], [1, "#ee8f0a"]], "#b86a10", 9));
    add(g, place(scallopGeo(0.16, 9, 1.1, 0.46).rotateX(-Math.PI / 2), -0.12, 0.006, 0.3, 0, 3.6, 0),
      fanM("beachClamPink", [[0, "#ffd9c8"], [0.5, "#ff9aa8"], [1, "#e8607a"]], "#a83a58", 9));
    const eye = (x: number, y: number) => [x, y, scallopZ(R, half, bulge, Math.atan2(x, y), Math.hypot(x, y) / R) + 0.012, x * 0.6, 0.1, 1];
    eyesFrom(g, sc, 0.07, [eye(-0.09, 0.29), eye(0.09, 0.29)]);
    flatten(g);
  },

  // Rubber starfish toy: fat coral arms with a row of pale nubs down each one, standing on two arm tips.
  starfish(g) {
    const R = 0.5, { geo, front } = starfishGeo(R, 0.15, 0.07);
    const tex = canvasTex("beachStarTex", 512, 512, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, w / 2); gr.addColorStop(0, "#ff7c38"); gr.addColorStop(0.55, "#ff5524"); gr.addColorStop(1, "#e63714");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const px = (x: number) => (0.5 + x / (2 * R)) * w, py = (y: number) => (0.5 - y / (2 * R)) * h;
      c.fillStyle = "#ffd9a6";
      for (let k = 0; k < 5; k++) { // freckles either side of each arm's ridge
        const a = Math.PI / 2 + (k * TAU) / 5, ca = Math.cos(a), sa = Math.sin(a);
        for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
          const f = 0.2 + i * 0.085, off = s * (0.155 - 0.14 * f);
          c.globalAlpha = 0.85; c.beginPath(); c.arc(px(ca * f * R - sa * off), py(sa * f * R + ca * off), 5.5 - i * 0.35, 0, 7); c.fill();
        }
      }
      c.globalAlpha = 0.45;
      for (let i = 0; i < 260; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    });
    const st = sub(g);
    add(st, geo, M("beachStar", { map: tex, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.4, emissive: 0xff3a10, emissiveIntensity: 0.14 }, Phys));
    const nubs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 5; k++) {
      const a = Math.PI / 2 + (k * TAU) / 5;
      [0.34, 0.47, 0.6, 0.72, 0.83, 0.92].forEach((f, i) => {
        const r = f * R, nr = 0.036 - i * 0.0035;
        nubs.push(new THREE.SphereGeometry(nr, 10, 8).translate(Math.cos(a) * r, Math.sin(a) * r, front(a, r) + nr * 0.25));
      });
    }
    add(st, mergeGeometries(nubs), M("beachStarNub", { color: 0xffcf8f, roughness: 0.45, emissive: 0x6a3a10, emissiveIntensity: 0.3 }));
    st.rotation.set(-0.2, 0, 0.06); rest(st);
    const eye = (x: number, y: number) => [x, y, front(Math.atan2(y, x), Math.hypot(x, y)) + 0.004, x * 1.2, 0.1, 1];
    eyesFrom(g, st, 0.085, [eye(-0.1, 0.03), eye(0.1, 0.03)]);
    flatten(g);
  },

  // Sunscreen bottle: flat oval bottle in sunny yellow with a big sun, SPF 50, blue waves and a blue flip cap.
  sunscreen(root) {
    const g = sub(root); g.scale.setScalar(1.12);
    const Hb = 0.8, ax = 0.262, flat = 0.58;
    const tex = canvasTex("beachSunscreenTex", 512, 512, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffc800"); gr.addColorStop(0.5, "#ffa600"); gr.addColorStop(1, "#ff7a00");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const wave = (col: string, y0: number, amp: number, ph: number) => {
        c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 4) c.lineTo(x, y0 + Math.sin((x / w) * TAU * 8 + ph) * amp);
        c.lineTo(w, h); c.fill();
      };
      wave("#4ab8ff", h * 0.865, 9, 0); wave("#0c66dc", h * 0.915, 8, 2.2);
      const unit = h / Hb, kx = w / (TAU * ax) / unit; // px per world unit up the bottle; the wrap squeezes things sideways
      c.save(); c.translate(w / 2, h * (1 - 0.45 / Hb)); c.scale(kx, 1); // the sun on the front
      c.fillStyle = "#ff6a00";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU, r1 = unit * 0.13, r2 = unit * 0.19;
        c.beginPath(); c.moveTo(Math.cos(a - 0.14) * r1, Math.sin(a - 0.14) * r1); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); c.lineTo(Math.cos(a + 0.14) * r1, Math.sin(a + 0.14) * r1); c.fill();
      }
      c.beginPath(); c.arc(0, 0, unit * 0.125, 0, 7); c.fill();
      c.fillStyle = "#fff2a8"; c.beginPath(); c.arc(0, 0, unit * 0.108, 0, 7); c.fill();
      c.restore();
      c.save(); c.translate(w / 2, h * (1 - 0.185 / Hb)); c.scale(kx, 1);
      c.lineJoin = "round"; c.lineWidth = 12; c.strokeStyle = "#0c57c4"; c.font = "900 64px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.strokeText("SPF 50", 0, 0);
      word(c, "SPF 50", 0, 0, 64, "#ffffff");
      c.restore();
    });
    const prof = [V2(0, 0), V2(0.2, 0), ...splinePts([[0.235, 0.008], [0.258, 0.05], [0.262, 0.3], [0.26, 0.58], [0.243, 0.66], [0.19, 0.725], [0.125, 0.765], [0.1, 0.785], [0.1, Hb]], 40)];
    const body = yUV(new THREE.LatheGeometry(prof, 56), 0, Hb); body.rotateY(Math.PI); body.scale(1, 1, flat); body.computeVertexNormals();
    add(g, body, M("beachSunscreen", { map: tex, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys));
    const cap = gloss("beachSunCap", 0x1466e0, 0.3, { emissive: 0x04205a, emissiveIntensity: 0.3 });
    const cg = sub(g, 0, 0.775, 0); cg.scale.set(1, 1, 0.8);
    add(cg, pillowCyl(0.125, 0.17, 0.03, 0, 40), cap);
    C(cg, 0.128, 0.128, 0.01, mat("beachSunCapGap", 0x0b3f96, 0.5), 0, 0.075, 0, 40);  // where the flip lid meets the base
    RB(cg, 0.08, 0.022, 0.04, 0.01, cap, 0, 0.1, 0.125, 2);                            // thumb tab
    eyesFrom(root, g, 0.075, [-1, 1].map((s) => { const x = s * 0.072, z = flat * ax * Math.sqrt(1 - (x / ax) ** 2); return [x, 0.45, z, x / (ax * ax), 0, z / (flat * ax) ** 2]; }));
    flatten(root);
  },

  // Inflatable swim ring in pink and white stripes, stood up on its edge like in the shop, with its valve.
  swimring(g) {
    const R = 0.33, r = 0.155;
    const tex = canvasTex("beachRingTex", 640, 64, (c, w, h) => {
      for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? "#ff2a7c" : "#fff3e2"; c.fillRect((i / 10) * w, 0, w / 10 + 1, h); }
      c.fillStyle = "rgba(150,30,80,0.22)"; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, h / 2 - 1.5, w, 3); // welded seams
    });
    const ring = sub(g);
    add(ring, new THREE.TorusGeometry(R, r, 28, 80), M("beachRing", { map: tex, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys));
    const fin = mat("beachRingFin", 0xffc6dc, 0.4), valve = mat("beachRingValve", 0xf2ede0, 0.35);
    for (const rr of [R + r + 0.003, R - r - 0.003]) add(ring, new THREE.TorusGeometry(rr, 0.012, 6, 80), fin).scale.z = 0.35; // the welded fin round the outside and the inside
    const va = -0.9, vx = Math.cos(va) * R, vy = Math.sin(va) * R;
    add(ring, new THREE.CylinderGeometry(0.022, 0.03, 0.04, 14).rotateX(Math.PI / 2), valve, vx, vy, r + 0.012);
    add(ring, new THREE.CylinderGeometry(0.031, 0.031, 0.012, 14).rotateX(Math.PI / 2), valve, vx, vy, r + 0.034);
    ring.rotation.set(-0.3, -0.28, 0); rest(ring);
    eyesFrom(g, ring, 0.078, [-1, 1].map((s) => { const a = Math.PI / 2 - s * 0.27; return [Math.cos(a) * R, Math.sin(a) * R, r, 0, 0.15, 1]; }));
    flatten(g);
  },

  // Snorkel set: a lime two-window diving mask with a nose pocket and strap, and the J-shaped snorkel with an orange tip.
  snorkel(g) {
    const m = sub(g, -0.07, 0, 0.14);
    const lime = gloss("beachMaskLime", 0x7fd000, 0.3, { emissive: 0x2a4a00, emissiveIntensity: 0.35 }), navy = mat("beachMaskNavy", 0x16284a, 0.5);
    const outline = [[0.1, 0], [0.36, 0], [0.43, 0.1], [0.43, 0.36], [0.35, 0.46], [-0.35, 0.46], [-0.43, 0.36], [-0.43, 0.1], [-0.36, 0], [-0.1, 0], [-0.065, 0.15], [0.065, 0.15]];
    const lens = (s: number) => [[0.14, 0.05], [0.335, 0.05], [0.38, 0.115], [0.38, 0.35], [0.325, 0.41], [0.04, 0.41], [0.04, 0.23], [0.12, 0.195]].map(([x, y]) => [x * s, y]);
    const face = () => roundedPath(new THREE.Shape(), outline, 0.07);
    const frame = face();
    frame.holes.push(roundedPath(new THREE.Path(), lens(1), 0.045), roundedPath(new THREE.Path(), lens(-1), 0.045));
    add(m, new THREE.ExtrudeGeometry(frame, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 8 }), lime);
    // the glass: one pane behind both windows, deep blue with a glint in each
    const glassTex = canvasTex("beachLensTex", 256, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#3aa6ff"); gr.addColorStop(1, "#0a3aa8");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (const x0 of [0.085, 0.555]) for (const [dx, bw, al] of [[0, 0.045, 0.55], [0.06, 0.018, 0.4]]) {
        c.fillStyle = `rgba(255,255,255,${al})`; c.beginPath();
        c.moveTo(w * (x0 + dx + 0.05), h * 0.14); c.lineTo(w * (x0 + dx + 0.05 + bw), h * 0.14); c.lineTo(w * (x0 + dx + bw), h * 0.62); c.lineTo(w * (x0 + dx), h * 0.62); c.fill();
      }
    });
    const pane = new THREE.ShapeGeometry(face(), 8), pp = pane.attributes.position as THREE.BufferAttribute, pu = pane.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) pu.setXY(i, (pp.getX(i) + 0.45) / 0.9, pp.getY(i) / 0.46);
    add(m, pane, M("beachLens", { map: glassTex, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveMap: glassTex, emissiveIntensity: 0.25 }, Phys), 0, 0, 0.022);
    // soft skirt behind the frame, narrowing toward the face
    const skirt = new THREE.ExtrudeGeometry(face(), { depth: 0.13, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.03, bevelSegments: 2, curveSegments: 8 });
    skirt.translate(0, 0, -0.145);
    const kp = skirt.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < kp.count; i++) { const f = 1 - 0.14 * Math.min(1, Math.max(0, -kp.getZ(i) / 0.16)); kp.setXY(i, kp.getX(i) * f, 0.23 + (kp.getY(i) - 0.23) * f); }
    skirt.computeVertexNormals();
    add(m, skirt, navy);
    S(m, 0.1, navy, 0, 0.086, 0.03, 0.78, 0.86, 1, 20, 14); // nose pocket
    for (const s of [-1, 1]) RB(m, 0.045, 0.13, 0.07, 0.015, navy, s * 0.45, 0.25, -0.005, 2);
    // head strap looping round the back
    const sp: number[] = [], su: number[] = [], si: number[] = [], N = 40;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI, x = Math.cos(a) * 0.455, z = -0.02 - Math.sin(a) * 0.36;
      sp.push(x, 0.215, z, x, 0.285, z); su.push(i / N, 0, i / N, 1);
      if (i < N) { const k = i * 2; si.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    const strap = new THREE.BufferGeometry();
    strap.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); strap.setAttribute("uv", new THREE.Float32BufferAttribute(su, 2));
    strap.setIndex(si); strap.computeVertexNormals();
    add(m, strap, M("beachMaskStrap", { color: 0x16284a, roughness: 0.6, side: THREE.DoubleSide }));
    // snorkel: rubber mouthpiece on the plate, lime tube up the side, orange tip
    const tubeTex = canvasTex("beachSnorkelTex", 256, 4, (c, w, h) => {
      c.fillStyle = "#16284a"; c.fillRect(0, 0, w, h); c.fillStyle = "#7fd000"; c.fillRect(w * 0.3, 0, w * 0.55, h);
      c.fillStyle = "#ff6a00"; c.fillRect(w * 0.85, 0, w * 0.15, h); c.fillStyle = "#ffffff"; c.fillRect(w * 0.835, 0, w * 0.015, h);
    });
    const curve = new THREE.CatmullRomCurve3([[0.2, 0.075, 0.2], [0.3, 0.06, 0.2], [0.42, 0.07, 0.17], [0.5, 0.14, 0.1], [0.53, 0.28, 0.03], [0.53, 0.55, -0.04], [0.53, 0.8, -0.1],
      [0.52, 0.93, -0.15], [0.5, 1.0, -0.2]].map(([x, y, z]) => V3(x, y, z)));
    add(m, new THREE.TubeGeometry(curve, 72, 0.037, 14, false), M("beachSnorkel", { map: tubeTex, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: tubeTex, emissiveIntensity: 0.15 }, Phys));
    S(m, 0.05, navy, 0.2, 0.075, 0.2, 0.45, 0.95, 1.4, 14, 10);       // bite piece
    RB(m, 0.085, 0.06, 0.05, 0.015, lime, 0.495, 0.27, 0.02, 2);       // clip that holds the snorkel to the strap
    rest(m);
    eyesFrom(g, m, 0.09, [[-0.21, 0.24, 0.03, 0, 0, 1], [0.21, 0.24, 0.03, 0, 0, 1]]);
    flatten(g);
  },

  // Sunset cooler in a curvy glass: red fading up to yellow, ice, an orange wheel on the rim, a paper parasol and a straw.
  tropicaldrink(g) {
    const bowl = splinePts([[0.04, 0.17], [0.12, 0.2], [0.185, 0.27], [0.205, 0.36], [0.18, 0.47], [0.155, 0.57], [0.165, 0.68], [0.205, 0.79], [0.235, 0.86]], 44), fill = 0.76;
    const inner = bowl.filter((p) => p.y <= fill).map((p) => V2(Math.max(0.001, p.x - 0.012), p.y)), last = inner[inner.length - 1];
    const dt = fadeTex("beachDrinkTex", [[0, "#c40f24"], [0.3, "#ee3312"], [0.58, "#ff7a00"], [0.85, "#ffb400"], [1, "#ffc928"]]);
    add(g, yUV(new THREE.LatheGeometry([V2(0, 0.172), ...inner, V2(last.x, fill), V2(0, fill)], 48), 0.17, fill),
      M("beachDrink", { map: dt, roughness: 0.35, clearcoat: 0.3, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: dt, emissiveIntensity: 0.35 }, Phys));
    const thick = glassShell("beachGlassThick", 0xd2eaff, 0.38);
    lathe(g, [[0, 0], [0.19, 0], [0.2, 0.01], [0.19, 0.022], [0.07, 0.04], [0.034, 0.075], [0.03, 0.13], [0.045, 0.172], [0, 0.176]], thick); // foot and stem
    // the wall in front of the drink is tinted with its colour, so the glass deepens the drink instead of greying it
    add(g, new THREE.LatheGeometry(bowl.filter((p) => p.y <= fill + 0.02), 48), glassShell("beachGlassTint", 0xff8a2a, 0.16, { emissiveIntensity: 0.06 })).renderOrder = 2;
    add(g, new THREE.LatheGeometry(bowl.filter((p) => p.y >= fill), 48), glassShell("beachGlass", 0xeaf6ff, 0.13, { emissiveIntensity: 0.05 })).renderOrder = 2;
    add(g, new THREE.TorusGeometry(0.235, 0.008, 8, 48).rotateX(Math.PI / 2), thick, 0, 0.86, 0).renderOrder = 2;
    const ice = M("beachIce", { color: 0xdff4ff, roughness: 0.08, clearcoat: 1, emissive: 0x8fd0ff, emissiveIntensity: 0.35 }, Phys);
    for (const [x, y, z, a] of [[-0.02, 0.765, 0.08, 0.5], [0.09, 0.755, 0.03, 1.4], [0.0, 0.775, -0.08, 2.3]]) RB(g, 0.1, 0.1, 0.1, 0.02, ice, x, y, z, 2).rotation.set(a, a * 1.7, a * 0.6);
    // orange wheel slotted on the rim
    const cut = canvasTex("beachOrangeFace", 128, 128, (c, w) => {
      c.fillStyle = "#ff8206"; c.fillRect(0, 0, w, w);
      c.fillStyle = "#fff0c8"; c.beginPath(); c.arc(w / 2, w / 2, w * 0.45, 0, 7); c.fill();
      c.fillStyle = "#ffa51a";
      for (let i = 0; i < 9; i++) {
        const a0 = (i / 9) * TAU + 0.07, a1 = ((i + 1) / 9) * TAU - 0.07, am = (a0 + a1) / 2;
        c.beginPath(); c.moveTo(w / 2 + Math.cos(am) * w * 0.05, w / 2 + Math.sin(am) * w * 0.05); c.arc(w / 2, w / 2, w * 0.4, a0, a1); c.closePath(); c.fill();
      }
    });
    const rind = mat("beachOrangeRind", 0xff8206, 0.5), cutM = M("beachOrangeCut", { map: cut, roughness: 0.4, emissive: 0xffffff, emissiveMap: cut, emissiveIntensity: 0.15 });
    add(g, new THREE.CylinderGeometry(0.115, 0.115, 0.03, 36), [rind, cutM, cutM], -0.2, 0.905, 0.12).rotation.set(Math.PI / 2, 0.5, 0, "YXZ");
    // paper parasol on a toothpick
    const paper = canvasTex("beachParasolTex", 384, 64, (c, w, h) => {
      for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? "#ff2f8a" : "#ff66ad"; c.fillRect((i / 12) * w, 0, w / 12 + 1, h); }
      c.fillStyle = "#b8145c"; for (let i = 0; i <= 12; i++) c.fillRect((i / 12) * w - 1.5, 0, 3, h);
      c.fillStyle = "#ffd21a"; c.fillRect(0, h * 0.8, w, h * 0.2);
    });
    const ud = V3(0.3, 1, 0.3).normalize(), tip = V3(0.2, 1.12, 0.06), wood = mat("beachPick", 0xd9a868, 0.7);
    add(g, aimed(new THREE.ConeGeometry(0.24, 0.13, 12, 1, true), tip.clone().addScaledVector(ud, -0.075), ud),
      M("beachParasol", { map: paper, roughness: 0.8, side: THREE.DoubleSide, flatShading: true, emissive: 0xffffff, emissiveMap: paper, emissiveIntensity: 0.15 }));
    add(g, aimed(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), tip.clone().addScaledVector(ud, -0.25), ud), wood);
    S(g, 0.016, wood, tip.x, tip.y, tip.z, 1, 1, 1, 10, 8);
    // striped straw
    const stripes = tiled(canvasTex("beachStrawTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); c.fillStyle = "#19b34a";
      for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + w * 0.5, 0); c.lineTo(o + w * 1.5, h); c.lineTo(o + w, h); c.fill(); }
    }), 1, 7);
    add(g, aimed(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 14), V3(-0.085, 0.8, -0.095), V3(-0.22, 1, -0.1)), M("beachStraw", { map: stripes, roughness: 0.35 }));
    const ey = 0.34, er = 0.203;
    eyesAt(g, 0.075, [-1, 1].map((s) => { const x = s * 0.085, z = Math.sqrt(er * er - x * x); return [x, ey, z, x, 0, z]; }));
    flatten(g);
  },

  // Zone finale: a big blue cooler with its white lid thrown open, packed with ice cubes and three cold cans.
  coolerbox(g) {
    const W = 1.08, H = 0.44, D = 0.52, root = sub(g, 0, 0, 0.11);
    const blue = gloss("beachCoolerBlue", 0x1560e0, 0.35, { emissive: 0x04205a, emissiveIntensity: 0.35 });
    const white = gloss("beachCoolerWhite", 0xf1f3f5, 0.4), liner = mat("beachCoolerLiner", 0x6cb6ee, 0.4);
    add(root, taper(new RoundedBoxGeometry(W - 0.09, H, D - 0.09, 5, 0.06), 1.09).translate(0, H / 2, 0), blue);
    RB(root, 0.78, 0.018, 0.02, 0.008, blue, 0, 0.075, ((D - 0.09) / 2) * (1 + (0.09 * 0.075) / H) - 0.001, 2);  // moulded rib
    RB(root, W + 0.02, 0.07, D + 0.02, 0.03, white, 0, H - 0.025, 0, 3);      // white collar round the top
    RB(root, W - 0.07, 0.04, D - 0.07, 0.015, liner, 0, H + 0.005, 0, 2);     // meltwater under the ice
    const rnd = rng(25), cubes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) {
      const x = (rnd() - 0.5) * (W - 0.2), z = (rnd() - 0.5) * (D - 0.2), s = 0.085 + rnd() * 0.035;
      cubes.push(place(new RoundedBoxGeometry(s, s, s, 2, s * 0.22), x, H + 0.035 + rnd() * 0.07 * (1 - ((2 * x) / W) ** 2) + (i % 3) * 0.012, z, rnd() * 3, rnd() * 3, rnd() * 3));
    }
    add(root, mergeGeometries(cubes), M("beachCoolerIce", { color: 0xe4f6ff, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x7fc8ff, emissiveIntensity: 0.4 }, Phys));
    const can = (key: string, col: string, dark: string, x: number, z: number, rx: number, ry: number, rz: number) => {
      const tex = canvasTex("beachCanTex" + key, 256, 128, (c, w, h) => {
        c.fillStyle = col; c.fillRect(0, 0, w, h);
        c.fillStyle = "#ffffff"; c.beginPath();
        for (let px = 0; px <= w; px += 8) c.lineTo(px, h * (0.54 + 0.1 * Math.sin((px / w) * TAU * 2)));
        for (let px = w; px >= 0; px -= 8) c.lineTo(px, h * (0.36 + 0.1 * Math.sin((px / w) * TAU * 2 + 0.6)));
        c.fill();
        c.fillStyle = dark; c.fillRect(0, h * 0.9, w, h * 0.1); c.fillRect(0, 0, w, h * 0.07);
      });
      const cg = sub(root, x, H + 0.06, z); cg.rotation.set(rx, ry, rz);
      C(cg, 0.078, 0.078, 0.27, M("beachCan" + key, { map: tex, roughness: 0.3, metalness: 0.35, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }), 0, 0.05, 0, 28);
      C(cg, 0.062, 0.078, 0.022, silver("beachCanTop"), 0, 0.196, 0, 28);
      C(cg, 0.05, 0.05, 0.004, mat("beachCanLid", 0xb9c0c8, 0.35, 0.6), 0, 0.209, 0, 20);
    };
    can("Red", "#e8202c", "#a80f1a", -0.29, 0.02, 0.18, 0.4, 0.3);
    can("Lime", "#2fbf2a", "#1a8a1a", 0.02, -0.05, -0.12, 1.3, -0.12);
    can("Orange", "#ff8a0a", "#d05f00", 0.31, 0.03, 0.25, 2.2, -0.32);
    for (const s of [-1, 1]) { // side grips
      RB(root, 0.045, 0.05, 0.3, 0.02, white, s * (W / 2 + 0.035), 0.26, 0, 2);
      for (const z of [-0.13, 0.13]) RB(root, 0.07, 0.045, 0.045, 0.015, white, s * (W / 2 + 0.01), 0.26, z, 2);
    }
    RB(root, 0.1, 0.08, 0.035, 0.015, white, 0, H - 0.065, D / 2 + 0.012, 2);                                                 // latch
    add(root, new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16).rotateZ(Math.PI / 2), white, -(W / 2) + 0.025, 0.08, 0.12);  // drain plug
    const lid = sub(root, 0, H + 0.012, -D / 2 - 0.012), LW = W + 0.04, LD = D + 0.04; lid.rotation.x = -0.27;
    RB(lid, LW, LD, 0.1, 0.035, white, 0, LD / 2, -0.05, 4);
    RB(lid, LW - 0.14, LD - 0.14, 0.03, 0.012, liner, 0, LD / 2, -0.008, 2);
    for (const s of [-1, 1]) add(root, new THREE.CylinderGeometry(0.028, 0.028, 0.12, 14).rotateZ(Math.PI / 2), blue, s * 0.32, H + 0.012, -D / 2 - 0.02); // hinges
    eyesFrom(g, root, 0.095, [[-0.15, 0.225, 0.226, 0, 0, 1], [0.15, 0.225, 0.226, 0, 0, 1]]);
    flatten(g);
  },
};
