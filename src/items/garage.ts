// Zone 38: Garage. Toy vehicles and road things: die-cast toys fold, hard plastic snaps, rubber squashes.
// Vehicles are built nose toward +x and then turned so the windscreen (where the googly eyes sit) looks at the camera.
// Every part is baked into place and merged per material, so an item is a handful of meshes with a true outline.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, sub, gloss, mat, silver, flute, eyesAt, canvasTex, dustTex, woodTex, diamondTex, starShape,
  type Builder, type G,
} from "./kit";

const PI = Math.PI, TAU = PI * 2;
type Geo = THREE.BufferGeometry;
const V2 = (p: number[]) => new THREE.Vector2(p[0], p[1]);
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- local helpers ----------
/** One geometry out of many loose pieces (rounded boxes are non-indexed, cylinders indexed: bring them all to the same form). */
function merge(list: Geo[]) {
  const flat = list.map((q) => (q.index ? q.toNonIndexed() : q));
  const uv = flat.every((q) => !!q.attributes.uv);
  for (const q of flat) for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal" && !(uv && k === "uv")) q.deleteAttribute(k);
  return mergeGeometries(flat);
}
/** Collects pieces per material and adds one mesh per material at the end (keeps the mesh count low). */
function parts(g: G) {
  const map = new Map<THREE.Material, Geo[]>();
  return {
    put(m: THREE.Material, ...geos: Geo[]) { let l = map.get(m); if (!l) map.set(m, (l = [])); l.push(...geos); },
    done() { map.forEach((l, m) => add(g, merge(l), m)); },
  };
}
type Parts = ReturnType<typeof parts>;

// pieces, already in place
const rb = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, seg = 2): Geo =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999).translate(x, y, z);
const bx = (w: number, h: number, d: number, x: number, y: number, z: number): Geo => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Cylinders along x / y / z; `r2` is the radius of the +axis end. */
const cyX = (r: number, len: number, x: number, y: number, z: number, seg = 20, r2 = r): Geo => new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(-PI / 2).translate(x, y, z);
const cyY = (r: number, len: number, x: number, y: number, z: number, seg = 20, r2 = r): Geo => new THREE.CylinderGeometry(r2, r, len, seg).translate(x, y, z);
const cyZ = (r: number, len: number, x: number, y: number, z: number, seg = 20, r2 = r): Geo => new THREE.CylinderGeometry(r2, r, len, seg).rotateX(PI / 2).translate(x, y, z);
const sp = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 20, hs = 14): Geo => new THREE.SphereGeometry(r, ws, hs).scale(sx, sy, sz).translate(x, y, z);
/** Round bar from a to b. */
function rod(a: number[], b: number[], r: number, seg = 8): Geo {
  const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), len = d.length();
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()));
  return geo.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
}
/** Turn (x, then y, then z) and move a loose piece. */
function turn<T extends Geo>(geo: T, rx: number, ry: number, rz: number, x = 0, y = 0, z = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Flat slab with rounded corners in plan and softened edges; bottom at `y`. */
function slab(w: number, d: number, h: number, rc: number, x: number, y: number, z: number, bev = 0.012): Geo {
  const s = new THREE.Shape(), hw = w / 2, hd = d / 2, r = Math.min(rc, hw, hd), b = Math.min(bev, h / 2 - 0.001);
  s.moveTo(-hw + r, -hd); s.lineTo(hw - r, -hd); s.absarc(hw - r, -hd + r, r, -PI / 2, 0, false);
  s.lineTo(hw, hd - r); s.absarc(hw - r, hd - r, r, 0, PI / 2, false);
  s.lineTo(-hw + r, hd); s.absarc(-hw + r, hd - r, r, PI / 2, PI, false);
  s.lineTo(-hw, -hd + r); s.absarc(-hw + r, -hd + r, r, PI, PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 8 });
  return geo.rotateX(-PI / 2).translate(x, y + b, z);
}
/** Indexed surface from raw arrays. */
function build(pos: number[], idx: number[], uv?: number[]): Geo {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv || new Array((pos.length / 3) * 2).fill(0), 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Label plate standing on a side wall: `side` 1 faces +z, -1 faces -z (the text reads the right way on both). */
const plate = (w: number, h: number, x: number, y: number, z: number, side: number): Geo => {
  const geo = new THREE.PlaneGeometry(w, h); if (side < 0) geo.rotateY(PI);
  return geo.translate(x, y, z * side);
};
const textTex = (key: string, text: string, w: number, h: number, bg: string, fg: string, font: string) => canvasTex(key, w, h, (c) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.fillStyle = fg; c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + 2);
});

// ---------- shared looks ----------
/** Toy enamel: glossy, a touch of its own colour as light so it stays saturated under the studio lamps. */
const paint = (key: string, color: number, rough = 0.24) => gloss("garage" + key, color, rough, { emissive: color, emissiveIntensity: 0.1 });
/** Painted surface with a printed pattern that matches `paint` of the background colour. */
const printed = (key: string, map: THREE.Texture) =>
  M("garage" + key, { map, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 }, Phys);
const rubber = () => mat("garageRubber", 0x1d1d22, 0.8);
const black = () => mat("garageBlack", 0x202027, 0.45);
const chrome = () => silver("garageChrome");
const glassM = () => gloss("garageGlass", 0x27507c, 0.06, { emissive: 0x0e2a45, emissiveIntensity: 0.5 });
const lampM = () => M("garageLamp", { color: 0xfff3b0, roughness: 0.2, emissive: 0xffe680, emissiveIntensity: 0.9 });
const tailM = () => M("garageTail", { color: 0xff2a1a, roughness: 0.25, emissive: 0xd01000, emissiveIntensity: 0.7 });

/** Toy wheels with their axle along z: tyre with rounded shoulders (`knobs` > 0 = chunky tread), hub disc, domed cap on both faces. */
function wheels(p: Parts, spots: number[][], r: number, w: number, hubM: THREE.Material, capM: THREE.Material, knobs = 0, tyreM: THREE.Material = rubber()) {
  for (const [x, z] of spots) {
    const prof = [[0.5, -0.5], [0.86, -0.5], [0.96, -0.43], [1, -0.3], [1, 0.3], [0.96, 0.43], [0.86, 0.5], [0.5, 0.5]].map(([a, b]) => new THREE.Vector2(a * r, b * w));
    let tyre: Geo = new THREE.LatheGeometry(prof, knobs ? knobs * 4 : 32);
    if (knobs) tyre = flute(tyre, knobs, 0.035);
    const y = r * (knobs ? 1.036 : 1); // a knobbly tyre stands on its knobs
    p.put(tyreM, tyre.rotateX(PI / 2).translate(x, y, z));
    p.put(hubM, cyZ(r * 0.6, w * 1.04, x, y, z, 24));
    for (const s of [-1, 1]) p.put(capM, sp(r * 0.26, x, y, z + s * w * 0.52, 1, 1, 0.5, 14, 8));
  }
}
/**
 * Turn the finished item about the vertical by baking the turn into its parts (and its eye spots).
 * The game measures an item by its parts' boxes, and a turned group would count as its whole turned box.
 */
function yaw(g: THREE.Object3D, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  g.traverse((o) => {
    const m = o as THREE.Mesh; if (m.isMesh) m.geometry.rotateY(a);
    const e = o.userData.eyes as { pts: number[][] } | undefined;
    if (e) e.pts = e.pts.map((q) => [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c, q[3] * c + q[5] * s, q[4], -q[3] * s + q[5] * c]);
  });
}
/** Push a blob's surface in and out a little so it is not a perfect ball (call before moving it into place). */
function lumpy<T extends Geo>(geo: T, amp: number, f: number, seed: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 1 + amp * Math.sin(f * x + seed) * Math.sin(f * y + seed * 1.7) * Math.sin(f * z + seed * 0.6) + amp * 0.5 * Math.sin(2.3 * f * x + seed * 2) * Math.sin(2.1 * f * z + seed);
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Triangular sail in the x-y plane (A foot at the mast, B far end of the foot, C head), bellied toward +z. */
function sailGeo(A: number[], B: number[], C: number[], belly: number, n = 12): Geo {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = n + 1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const u = j / n, v = i / n, k = u * (1 - v);
    pos.push(A[0] + k * (B[0] - A[0]) + v * (C[0] - A[0]), A[1] + k * (B[1] - A[1]) + v * (C[1] - A[1]), belly * Math.sin(PI * u) * Math.sin(PI * (0.08 + v * 0.92)));
    uv.push(u, v);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  return build(pos, idx, uv);
}
/** Toy boat hull: pointed raked bow, flat bottom, square stern. Returns the surface, the deck, and the hull point function. */
function boatHull(L: number, W: number, H: number) {
  const wPlan = (u: number) => W * (u < 0.5 ? 0.7 + 0.3 * Math.sin((u / 0.5) * PI / 2) : Math.pow(Math.cos(((u - 0.5) / 0.5) * PI / 2), 0.75));
  const sheer = (u: number) => H * (1 + 0.38 * Math.max(0, (u - 0.5) / 0.5) ** 2 + 0.1 * Math.max(0, (0.3 - u) / 0.3) ** 2);
  const keel = (u: number) => H * 0.55 * Math.max(0, (u - 0.72) / 0.28) ** 2;
  const pt = (u: number, a: number) => {
    const s = Math.sin(a), k = keel(u), y = k + (sheer(u) - k) * Math.pow(1 - Math.cos(a), 1.5);
    return V3((u - 0.5) * L + 0.11 * y * sstep(0.6, 1, u), y, wPlan(u) * Math.sign(s) * Math.pow(Math.abs(s), 0.8));
  };
  const nu = 44, nv = 22, Wd = nv + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, p = pt(u, (j / nv - 0.5) * PI);
    pos.push(p.x, p.y, p.z); uv.push(u, p.y / sheer(u));
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * Wd + j, b = a + Wd; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // flat stern (its own points, so the edge stays crisp)
  const c0 = pos.length / 3; pos.push(-L / 2, sheer(0) * 0.62, 0); uv.push(0, 0.62);
  for (let j = 0; j <= nv; j++) { const p = pt(0, (j / nv - 0.5) * PI); pos.push(p.x, p.y, p.z); uv.push(0, p.y / sheer(0)); }
  for (let j = 0; j < nv; j++) idx.push(c0, c0 + 1 + j, c0 + 2 + j);
  const hull = build(pos, idx, uv);
  const dp: number[] = [], du: number[] = [], di: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, e = pt(u, PI / 2), y = e.y - 0.016;
    for (const s of [-1, 1]) { dp.push(e.x, y, s * e.z * 0.95); du.push(e.x / L + 0.5, s * 0.5 * (e.z / W) * 0.6 + 0.5); }
  }
  for (let i = 0; i < nu; i++) { const a = i * 2; di.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const rail: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) rail.push(pt(i / 30, -PI / 2));
  for (let i = 29; i >= 0; i--) rail.push(pt(i / 30, PI / 2));
  return { hull, deck: build(dp, di, du), rail: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail, false, "catmullrom", 0.2), 160, 0.013, 8), pt, sheer };
}

export const garage: Record<string, Builder> = {
  // Yellow school bus: long body with a snub hood, a row of dark windows, black rub rails, white roof, red stop sign on the side.
  toybus(g) {
    const p = parts(g), yel = paint("BusYellow", 0xffa600), blk = black(), glass = glassM();
    p.put(yel, rb(0.86, 0.5, 0.44, 0.06, -0.08, 0.37, 0, 4), rb(0.26, 0.27, 0.4, 0.06, 0.4, 0.255, 0, 3));
    p.put(paint("White", 0xf4f1e8), rb(0.74, 0.04, 0.34, 0.02, -0.08, 0.622, 0));                       // white roof cap
    for (const y of [0.3, 0.355]) p.put(blk, bx(0.72, 0.016, 0.448, -0.08, y, 0));                       // rub rails
    for (let i = 0; i < 5; i++) p.put(glass, rb(0.118, 0.13, 0.446, 0.02, -0.4 + i * 0.148, 0.495, 0)); // side windows (one block through the body)
    p.put(glass, rb(0.026, 0.15, 0.33, 0.012, 0.35, 0.495, 0), rb(0.02, 0.11, 0.26, 0.01, -0.507, 0.5, 0)); // windscreen, rear window
    const label = printed("BusLabel", textTex("garageBusLabelTex", "SCHOOL BUS", 512, 64, "#ffa600", "#17171c", "bold 50px sans-serif"));
    for (const s of [-1, 1]) p.put(label, plate(0.4, 0.05, -0.15, 0.4, 0.2212, s));
    // nose: grille, headlamps, bumpers, tail lamps
    p.put(blk, rb(0.02, 0.09, 0.2, 0.008, 0.531, 0.27, 0, 1), rb(0.05, 0.05, 0.42, 0.02, 0.54, 0.155, 0), rb(0.05, 0.05, 0.44, 0.02, -0.52, 0.155, 0));
    for (const s of [-1, 1]) {
      p.put(lampM(), cyX(0.03, 0.02, 0.53, 0.27, s * 0.145, 16));
      p.put(tailM(), bx(0.012, 0.04, 0.06, -0.512, 0.33, s * 0.15), sp(0.02, 0.33, 0.6, s * 0.075, 1, 1, 1, 10, 8));
      p.put(M("garageAmber", { color: 0xff9a00, roughness: 0.25, emissive: 0xff7a00, emissiveIntensity: 0.7 }), sp(0.02, 0.33, 0.6, s * 0.135, 1, 1, 1, 10, 8));
      p.put(blk, rb(0.02, 0.075, 0.04, 0.008, 0.375, 0.5, s * 0.25, 1), bx(0.014, 0.012, 0.04, 0.375, 0.5, s * 0.228)); // wing mirrors
    }
    // stop sign folded against the driver's side
    p.put(tailM(), turn(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 8).rotateY(PI / 8), PI / 2, 0, 0, 0.19, 0.4, 0.226));
    p.put(paint("White", 0xf4f1e8), bx(0.064, 0.014, 0.004, 0.19, 0.4, 0.233));
    wheels(p, [[0.36, 0.215], [0.36, -0.215], [-0.3, 0.215], [-0.3, -0.215]], 0.105, 0.09, chrome(), yel);
    p.done();
    eyesAt(g, 0.068, [[0.364, 0.495, 0.085, 1, 0, 0], [0.364, 0.495, -0.085, 1, 0, 0]]);
    yaw(g, -0.7);
  },

  // Dump truck: blue cab with a short hood, orange tipper bed with ribs and a cab guard, heaped with earth and stones, six knobbly wheels.
  toytruck(g) {
    const p = parts(g), blue = paint("TruckBlue", 0x1668e0), org = paint("TruckOrange", 0xff7414), blk = black(), glass = glassM(), ch = chrome();
    p.put(mat("garageChassis", 0x33363d, 0.5), rb(1.0, 0.06, 0.3, 0.02, 0, 0.2, 0));
    // cab
    p.put(blue, rb(0.3, 0.32, 0.42, 0.06, 0.32, 0.4, 0, 4), rb(0.16, 0.2, 0.4, 0.05, 0.5, 0.33, 0, 3));
    p.put(glass, rb(0.026, 0.115, 0.3, 0.012, 0.47, 0.485, 0), rb(0.15, 0.11, 0.426, 0.02, 0.33, 0.48, 0));
    p.put(ch, rb(0.02, 0.1, 0.2, 0.008, 0.582, 0.33, 0, 1), rb(0.05, 0.06, 0.44, 0.02, 0.6, 0.2, 0));
    for (const s of [-1, 1]) {
      p.put(lampM(), cyX(0.028, 0.02, 0.582, 0.34, s * 0.15, 16));
      p.put(ch, cyX(0.045, 0.2, 0.13, 0.175, s * 0.17, 20), sp(0.045, 0.23, 0.175, s * 0.17, 0.4, 1, 1, 14, 10), sp(0.045, 0.03, 0.175, s * 0.17, 0.4, 1, 1, 14, 10)); // fuel tanks
    }
    // tipper bed: floor, walls, tailgate, cab guard, ribs, top rails
    p.put(org, rb(0.66, 0.04, 0.44, 0.015, -0.19, 0.27, 0), rb(0.04, 0.36, 0.44, 0.015, 0.12, 0.43, 0), rb(0.035, 0.26, 0.44, 0.015, -0.515, 0.4, 0),
      rb(0.24, 0.035, 0.44, 0.015, 0.22, 0.595, 0));
    for (const s of [-1, 1]) {
      p.put(org, rb(0.66, 0.26, 0.04, 0.015, -0.19, 0.4, s * 0.21), rb(0.69, 0.035, 0.06, 0.015, -0.19, 0.535, s * 0.212));
      for (const x of [-0.42, -0.27, -0.12, 0.03]) p.put(org, rb(0.03, 0.22, 0.022, 0.008, x, 0.4, s * 0.237, 1));
    }
    // the load
    const dirt = M("garageDirt", { map: dustTex("garageDirtTex", "#7a5230", ["#5a391c", "#9a6b3f", "#b48d5c"], 2400), roughness: 0.95 });
    p.put(dirt, lumpy(new THREE.SphereGeometry(1, 28, 16), 0.09, 4.2, 2).scale(0.3, 0.15, 0.184).translate(-0.19, 0.5, 0));
    const stone = M("garageStone", { color: 0x9a9fa8, roughness: 0.8, flatShading: true });
    [[-0.34, 0.6, 0.06, 0.042], [-0.12, 0.62, -0.07, 0.05], [-0.22, 0.648, 0.03, 0.038], [0.0, 0.585, 0.08, 0.036], [-0.4, 0.56, -0.08, 0.034], [-0.05, 0.605, -0.02, 0.03]]
      .forEach(([x, y, z, r], i) => p.put(stone, turn(new THREE.IcosahedronGeometry(r, 0), i * 1.3, i * 2.1, i * 0.7, x, y, z)));
    wheels(p, [[0.4, 0.2], [0.4, -0.2], [-0.14, 0.2], [-0.14, -0.2], [-0.39, 0.2], [-0.39, -0.2]], 0.115, 0.1, paint("TruckHub", 0xffc21a), blk, 12);
    p.done();
    eyesAt(g, 0.058, [[0.485, 0.487, 0.075, 1, 0, 0], [0.485, 0.487, -0.075, 1, 0, 0]]);
    yaw(g, -0.7);
  },

  // Chunky propeller plane: teal body with a red cowl, yellow wings with striped tips, red tail fin, bubble canopy, three little wheels.
  toyplane(root) {
    const g = sub(root); g.scale.setScalar(1.12);
    const p = parts(g), cy = 0.33, red = paint("PlaneRed", 0xe5252a), blk = black();
    // fuselage: a lathe turned to lie along x, tail swept up
    const prof = new THREE.SplineCurve([[0, -0.46], [0.045, -0.45], [0.075, -0.36], [0.115, -0.18], [0.155, 0], [0.172, 0.14], [0.165, 0.27], [0.13, 0.36], [0.07, 0.42], [0, 0.435]].map(V2)).getPoints(44);
    prof.forEach((q) => { q.x = Math.max(0, q.x); }); prof[0].x = 0; prof[prof.length - 1].x = 0;
    const fus = new THREE.LatheGeometry(prof, 40).rotateZ(-PI / 2), fp = fus.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); if (x < 0) fp.setY(i, fp.getY(i) + 0.3 * x * x); }
    const bodyTex = canvasTex("garagePlaneBody", 8, 256, (c, w, h) => { // top of the canvas = nose
      c.fillStyle = "#0aa7bd"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#e5252a"; c.fillRect(0, 0, w, h * 0.17);
      c.fillStyle = "#fff6e0"; c.fillRect(0, h * 0.17, w, h * 0.035);
      c.fillStyle = "#fff6e0"; c.fillRect(0, h * 0.8, w, h * 0.03); c.fillStyle = "#ffc21a"; c.fillRect(0, h * 0.83, w, h * 0.17);
    });
    add(g, fus.translate(0, cy, 0), printed("PlaneBody", bodyTex));
    // wings and tailplane: flattened capsules, narrower and a little higher toward the tips; the tips are painted by the texture
    const wingTex = canvasTex("garagePlaneWing", 256, 4, (c, w, h) => {
      c.fillStyle = "#f29a00"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff6e0"; c.fillRect(w * 0.74, 0, w * 0.07, h); c.fillStyle = "#d81e24"; c.fillRect(w * 0.81, 0, w * 0.19, h);
    });
    const wing = (rad: number, span: number, thick: number, x: number, y: number, dihedral: number) => {
      const geo = new THREE.SphereGeometry(1, 20, 40).rotateX(PI / 2); // poles at the wing tips
      const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const zz = pos.getZ(i), t = Math.abs(zz), f = Math.pow(Math.max(1e-4, 1 - t * t), -0.22); // fuller than an ellipse: the chord holds, then rounds off
        pos.setXYZ(i, pos.getX(i) * f * rad * (1 - 0.22 * t * t) - 0.05 * t, (pos.getY(i) * f * thick) / 2 + dihedral * t, (zz * span) / 2);
        uv.setXY(i, t, 0.5);
      }
      geo.computeVertexNormals();
      return geo.translate(x, y, 0);
    };
    const wingM = M("garagePlaneWingM", { map: wingTex, roughness: 0.6, envMapIntensity: 0.5 }); // matt and deep: the flat top faces the lamps and would wash out
    p.put(wingM, wing(0.115, 0.9, 0.042, 0.09, cy - 0.07, 0.08), wing(0.06, 0.38, 0.028, -0.38, cy + 0.06, 0.012));
    // tail fin
    const fs = new THREE.Shape(); fs.moveTo(-0.24, 0); fs.quadraticCurveTo(-0.35, 0.05, -0.39, 0.2); fs.quadraticCurveTo(-0.41, 0.27, -0.46, 0.26); fs.lineTo(-0.5, 0.23); fs.lineTo(-0.47, 0); fs.closePath();
    p.put(red, new THREE.ExtrudeGeometry(fs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 10 }).translate(0, cy + 0.045, -0.006));
    // propeller: spinner and two blades at a jaunty angle
    p.put(paint("PlaneYellow", 0xffc21a), sp(0.05, 0.44, cy, 0, 1.5, 1, 1, 16, 12));
    p.put(blk, turn(new THREE.CapsuleGeometry(0.036, 0.26, 6, 12).scale(0.22, 1, 1), 0.55, 0, 0, 0.455, cy, 0));
    // canopy
    const cc = [0.1, 0.485, 0], cr = [0.165, 0.125, 0.108];
    p.put(glassM(), sp(1, cc[0], cc[1], cc[2], cr[0], cr[1], cr[2], 28, 18));
    // landing gear: nose wheel and two main wheels on short struts
    wheels(p, [[0.3, 0], [-0.02, 0.19], [-0.02, -0.19]], 0.055, 0.046, paint("PlaneYellow", 0xffc21a), chrome());
    const ch = chrome();
    p.put(ch, rod([0.3, 0.055, 0.034], [0.3, 0.21, 0.02], 0.011), cyZ(0.008, 0.075, 0.3, 0.055, 0.005, 8));
    for (const s of [-1, 1]) p.put(ch, rod([-0.02, 0.055, s * 0.153], [-0.02, 0.285, s * 0.15], 0.012), cyZ(0.008, 0.06, -0.02, 0.055, s * 0.17, 8));
    p.done();
    const eye = (ux: number, uy: number, uz: number) => {
      const u = V3(ux, uy, uz).normalize(), n = V3(u.x / cr[0], u.y / cr[1], u.z / cr[2]).normalize();
      return [cc[0] + cr[0] * u.x, cc[1] + cr[1] * u.y, cc[2] + cr[2] * u.z, n.x, n.y, n.z];
    };
    eyesAt(g, 0.054, [eye(0.35, 0.6, 0.715), eye(0.773, 0.6, -0.191)]); // the pair turned 25 deg toward the near side, so the far eye still faces the camera
    yaw(root, -1.08);
  },

  // Toy sailboat: blue hull with a red bottom and white rail, wooden deck, little cabin, striped mainsail, yellow jib, red pennant.
  toyboat(g) {
    const p = parts(g), L = 0.96, W = 0.185, H = 0.25;
    const { hull, deck, rail, pt, sheer } = boatHull(L, W, H);
    const hullTex = canvasTex("garageBoatHull", 8, 128, (c, w, h) => { // top of the canvas = gunwale
      c.fillStyle = "#1a5fd6"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff6e0"; c.fillRect(0, h * 0.5, w, h * 0.08); c.fillStyle = "#e0282d"; c.fillRect(0, h * 0.58, w, h * 0.42);
    });
    add(g, hull, printed("BoatHull", hullTex));
    add(g, deck, M("garageBoatDeck", { map: woodTex(), roughness: 0.6 }));
    const white = paint("White", 0xf4f1e8), red = paint("BoatRed", 0xe0282d);
    p.put(white, rail);
    const dy = sheer(0.29) - 0.016;
    p.put(white, rb(0.22, 0.1, 0.16, 0.03, -0.2, dy + 0.045, 0, 3));
    p.put(red, rb(0.25, 0.03, 0.19, 0.012, -0.2, dy + 0.105, 0));
    for (const x of [-0.25, -0.15]) p.put(glassM(), cyZ(0.024, 0.166, x, dy + 0.05, 0, 14));
    // mast, boom, sails
    const spar = M("garageBoatSpar", { color: 0xc98a4b, roughness: 0.55 });
    p.put(spar, cyY(0.015, 0.94, 0.075, sheer(0.58) - 0.03 + 0.47, 0, 12, 0.011), cyX(0.011, 0.5, -0.185, 0.39, 0, 10), sp(0.02, 0.075, sheer(0.58) + 0.915, 0, 1, 1, 1, 10, 8));
    const mainTex = canvasTex("garageBoatMain", 8, 128, (c, w, h) => {
      c.fillStyle = "#fff3dc"; c.fillRect(0, 0, w, h); c.fillStyle = "#e0282d";
      for (const [a, b] of [[0.06, 0.16], [0.36, 0.14], [0.64, 0.12]]) c.fillRect(0, h * (1 - a - b), w, h * b);
    });
    const cloth = (key: string, opts: Record<string, unknown>) => M("garage" + key, { roughness: 0.75, side: THREE.DoubleSide, ...opts });
    const top = sheer(0.58) + 0.9;
    add(g, sailGeo([0.06, 0.4], [-0.42, 0.4], [0.06, top - 0.04], 0.07), cloth("BoatMain", { map: mainTex, emissive: 0xffffff, emissiveMap: mainTex, emissiveIntensity: 0.12 }));
    const bow = pt(1, PI / 2);
    add(g, sailGeo([0.11, 0.41], [bow.x - 0.02, bow.y + 0.01], [0.085, top - 0.12], 0.06), cloth("BoatJib", { color: 0xffa400, emissive: 0xffa400, emissiveIntensity: 0.1 }));
    add(g, sailGeo([0.075, top - 0.02], [0.075, top - 0.1], [-0.07, top - 0.055], 0.012, 4), cloth("BoatFlag", { color: 0xe0282d, emissive: 0xe0282d, emissiveIntensity: 0.15 }));
    // a lifebuoy leaning on the cabin
    p.put(paint("BoatBuoy", 0xff7414), turn(new THREE.TorusGeometry(0.042, 0.016, 8, 20), 0, 0, 0, -0.2, dy + 0.062, 0.088));
    p.done();
    // eyes on the side of the hull, in the blue band
    const a = (PI / 2) * 0.88, eye = (u: number) => {
      const q = pt(u, a), n = pt(u + 0.01, a).sub(q).cross(pt(u, a + 0.02).sub(q)).normalize(); if (n.z < 0) n.negate();
      n.lerp(V3(0, 0, 1), 0.4).normalize();
      return [q.x, q.y, q.z, n.x, n.y, n.z];
    };
    eyesAt(g, 0.06, [eye(0.4), eye(0.56)]);
    yaw(g, -0.32);
  },

  // Skateboard: popsicle deck with kicked-up nose and tail, a loud printed top with grip grain, plywood edge, steel trucks, four yellow wheels.
  skateboard(g) {
    const p = parts(g), L = 1.12, R = 0.155, T = 0.032, y0 = 0.185;
    const kick = (x: number) => 0.095 * Math.pow(Math.max(0, Math.abs(x) - 0.35) / 0.21, 1.7);
    const nu = 64, nv = 8, Wd = nv + 1, top: number[] = [], bot: number[] = [], uv: number[] = [], ti: number[] = [], bi: number[] = [], ep: number[] = [], ei: number[] = [];
    for (let i = 0; i <= nu; i++) {
      const x = (L / 2) * Math.sin((i / nu - 0.5) * PI), e = Math.abs(x) - (L / 2 - R), hw = e > 0 ? Math.sqrt(Math.max(0, R * R - e * e)) : R, ky = y0 + kick(x);
      for (let j = 0; j <= nv; j++) {
        const s = (j / nv) * 2 - 1, cv = 0.014 * s * s;
        top.push(x, ky + T + cv, s * hw); bot.push(x, ky + cv, s * hw); uv.push(x / L + 0.5, (s * hw) / (2 * R) + 0.5);
      }
      ep.push(x, ky + T + 0.014, -hw, x, ky + 0.014, -hw, x, ky + T + 0.014, hw, x, ky + 0.014, hw);
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) { const a = i * Wd + j, b = a + Wd; ti.push(a, a + 1, b, b, a + 1, b + 1); bi.push(a, b, a + 1, b, b + 1, a + 1); }
      const a = i * 4, b = a + 4;
      ei.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3, a, b, a + 1, b, b + 1, a + 1);
    }
    const topTex = canvasTex("garageSkateTop", 512, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#ff2f7d"); gr.addColorStop(0.5, "#a02cf0"); gr.addColorStop(1, "#1f7bff");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffd21a";
      for (let i = 0; i < 3; i++) { const x = 70 + i * 36; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 18, 0); c.lineTo(x - 26, h); c.lineTo(x - 44, h); c.fill(); }
      c.fillStyle = "#ffe63a"; c.beginPath();
      [[338, 26], [432, 26], [392, 58], [446, 58], [336, 108], [374, 72], [322, 72]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath(); c.fill();
      for (let i = 0; i < 3000; i++) { c.globalAlpha = 0.16 + Math.random() * 0.2; c.fillStyle = Math.random() < 0.6 ? "#1a0b2e" : "#ffffff"; c.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4); }
      c.globalAlpha = 1;
    });
    add(g, build(top, ti, uv), M("garageSkateTopM", { map: topTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: topTex, emissiveIntensity: 0.16 }));
    add(g, build(bot, bi, uv), paint("SkateUnder", 0xe5252a, 0.35));
    add(g, build(ep, ei), M("garageSkateEdge", { color: 0xd9a35c, roughness: 0.6 }));
    const ch = chrome(), blk = black();
    for (const x of [-0.3, 0.3]) {
      p.put(blk, rb(0.13, 0.014, 0.11, 0.005, x, y0 - 0.005, 0, 1));                        // riser pad
      p.put(ch, rb(0.12, 0.02, 0.1, 0.006, x, y0 - 0.022, 0, 1), rb(0.06, 0.08, 0.07, 0.018, x, 0.125, 0), cyZ(0.024, 0.19, x, 0.066, 0, 14), cyZ(0.009, 0.325, x, 0.066, 0, 8));
      for (const dx of [-0.036, 0.036]) for (const z of [-0.03, 0.03]) p.put(ch, cyY(0.009, 0.006, x + dx, y0 + T + 0.003, z, 8));   // bolt heads on the deck
    }
    wheels(p, [[-0.3, 0.128], [-0.3, -0.128], [0.3, 0.128], [0.3, -0.128]], 0.066, 0.062, ch, blk, 0, paint("SkateWheel", 0xffc400, 0.3));
    p.done();
    eyesAt(g, 0.064, [[-0.085, y0 + T + 0.03, 0.02, 0, 0.92, 0.39], [0.085, y0 + T + 0.03, 0.02, 0, 0.92, 0.39]]); // lying back on the deck, tipped up a little toward the camera
    yaw(g, -0.38);
  },

  // Bike helmet: long teardrop shell with raised ribs and dark vents front to back, black rim, straps and buckle lying beside it.
  bikehelmet(g) {
    const p = parts(g), a = 0.49, b = 0.4, c = 0.36, el0 = -0.2, cy = -b * Math.sin(el0), PER = 0.52;
    /** Point of the shell for a unit direction; `lift` > 1 floats a little above it. */
    const surf = (dx: number, dy: number, dz: number, lift = 1) => {
      const psi = Math.atan2(dz, dy), fade = sstep(0.1, 0.5, dy) * (1 - dx * dx);
      const k = (1 + 0.065 * fade * Math.cos((psi * TAU) / PER)) * lift;
      let x = a * dx * k; const y = b * dy * k; let z = c * dz * k;
      if (x < 0) { const t = (x / a) ** 2; z *= 1 - 0.3 * t; x *= 1.15; }
      return [x, cy + y, z];
    };
    const nA = 84, nE = 30, Wd = nA + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= nE; i++) for (let j = 0; j <= nA; j++) {
      const el = el0 + (i / nE) * (PI / 2 - el0), az = (j / nA) * TAU, ce = Math.cos(el);
      pos.push(...surf(ce * Math.cos(az), Math.sin(el), ce * Math.sin(az))); uv.push(j / nA, i / nE);
    }
    for (let i = 0; i < nE; i++) for (let j = 0; j < nA; j++) { const q = i * Wd + j, r = q + Wd; idx.push(q, r, q + 1, r, r + 1, q + 1); }
    const shell = build(pos, idx, uv), sn = shell.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= nE; i++) { // no crease where the surface closes
      const q = i * Wd, r = q + nA, x = sn.getX(q) + sn.getX(r), y = sn.getY(q) + sn.getY(r), z = sn.getZ(q) + sn.getZ(r), l = Math.hypot(x, y, z) || 1;
      sn.setXYZ(q, x / l, y / l, z / l); sn.setXYZ(r, x / l, y / l, z / l);
    }
    const shellTex = canvasTex("garageHelmetShell", 8, 128, (cx, w, h) => { // bottom of the canvas = rim
      cx.fillStyle = "#58d012"; cx.fillRect(0, 0, w, h); cx.fillStyle = "#ffffff"; cx.fillRect(0, h * 0.76, w, h * 0.035); cx.fillStyle = "#16233a"; cx.fillRect(0, h * 0.795, w, h * 0.205);
    });
    add(g, shell, printed("HelmetShell", shellTex));
    // vents: dark slots lying in the grooves between the ribs, a front one and a longer rear one in each groove
    const ventM = M("garageHelmetVent", { color: 0x121318, roughness: 0.9, side: THREE.DoubleSide });
    const vent = (psi0: number, x1: number, x2: number, wide: number) => {
      const N = 16, vp: number[] = [], vi: number[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, dx = x1 + (x2 - x1) * t, rho = Math.sqrt(1 - dx * dx), h = (wide * Math.pow(Math.sin(PI * Math.pow(t, 0.72)), 0.9)) / (rho * 0.34);
        for (const s of [-1, 1]) vp.push(...surf(dx, rho * Math.cos(psi0 + s * h), rho * Math.sin(psi0 + s * h), 1.014));
      }
      for (let i = 0; i < N; i++) { const q = i * 2; vi.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      p.put(ventM, build(vp, vi));
    };
    for (const s of [-1, 1]) {
      vent(s * PER * 0.5, 0.62, 0.1, 0.04); vent(s * PER * 0.5, 0.03, -0.78, 0.046);
      vent(s * PER * 1.5, 0.54, 0.08, 0.038); vent(s * PER * 1.5, 0.0, -0.74, 0.044);
      vent(s * PER * 2.5, 0.34, -0.6, 0.034);
    }
    // short peak over the brow
    const vz: number[] = [], vx: number[] = [], NV = 20;
    for (let i = 0; i <= NV; i++) {
      const az = (i / NV - 0.5) * 1.5, ce = Math.cos(0.1), q = surf(ce * Math.cos(az), Math.sin(0.1), ce * Math.sin(az)), ext = 0.1 * Math.pow(Math.cos((az / 0.75) * PI / 2), 0.6);
      vz.push(q[0] - 0.012 * Math.cos(az), q[1], q[2] - 0.012 * Math.sin(az), q[0] + ext * Math.cos(az * 0.6), q[1] - ext * 0.28, q[2] + ext * Math.sin(az * 0.6));
    }
    for (let i = 0; i < NV; i++) { const q = i * 2; vx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    add(g, build(vz, vx), M("garageHelmetPeak", { color: 0x16233a, roughness: 0.45, side: THREE.DoubleSide }));
    // rim, rear dial, straps with a buckle
    const blk = black(), rim: THREE.Vector3[] = [];
    for (let j = 0; j < 48; j++) { const az = (j / 48) * TAU, el = el0 + 0.05, q = surf(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), 1.005); rim.push(V3(q[0], q[1], q[2])); }
    p.put(blk, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 120, 0.017, 8, true), cyX(0.04, 0.03, -0.566, 0.11, 0, 16));
    const strap = (pts: number[][]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, z]) => V3(x, 0, z))), 24, 0.019, 6).scale(1, 0.25, 1).translate(0, 0.006, 0);
    p.put(blk, strap([[0.2, 0.32], [0.16, 0.41], [0.07, 0.48]]), strap([[-0.16, 0.33], [-0.08, 0.43], [0.05, 0.49]]), strap([[0.07, 0.49], [0.16, 0.52], [0.25, 0.49], [0.3, 0.43]]));
    p.put(paint("HelmetBuckle", 0xff5a1a), turn(rb(0.07, 0.02, 0.05, 0.008, 0, 0, 0, 1), 0, 0.3, 0, 0.065, 0.014, 0.488));
    p.done();
    const eye = (ux: number, uy: number, uz: number) => {
      const u = V3(ux, uy, uz).normalize(), q = surf(u.x, u.y, u.z), n = V3(u.x / a, u.y / b, u.z / c).normalize();
      return [q[0], q[1], q[2], n.x, n.y, n.z];
    };
    eyesAt(g, 0.072, [eye(0.8, 0.42, 0.5), eye(0.88, 0.42, 0.02)]);
    yaw(g, -0.72);
  },

  // Traffic cone: fat orange rubber cone with two white reflective sleeves, a rolled lip round the hole at the top, scuffed square foot.
  trafficcone(g) {
    const Hc = 1.03, r0 = 0.262, r1 = 0.072;
    const band = (y: number) => (y > 0.47 * Hc && y < 0.62 * Hc) || (y > 0.73 * Hc && y < 0.83 * Hc);
    const pts: number[][] = [[0.325, 0.05], [0.325, 0.072], [0.305, 0.088], [0.275, 0.098]];
    for (let i = 0; i <= 60; i++) { const y = 0.1 + (i / 60) * 0.9; pts.push([r0 + (r1 - r0) * (i / 60) + (band(y) ? 0.005 : 0), y]); }
    pts.push([0.07, 1.012], [0.06, 1.027], [0.048, 1.03], [0.04, 1.015], [0.04, 0.9]);
    const cone = new THREE.LatheGeometry(pts.map(V2), 56), cp = cone.attributes.position as THREE.BufferAttribute, cu = cone.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) cu.setY(i, cp.getY(i) / Hc);
    const tex = canvasTex("garageConeTex", 256, 512, (c, w, h) => {
      c.fillStyle = "#ff5a0a"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#fbf7ee"; c.fillRect(0, h * (1 - 0.62), w, h * 0.15); c.fillRect(0, h * (1 - 0.83), w, h * 0.1);
      c.fillStyle = "#d9d4c8"; c.fillRect(0, h * (1 - 0.62), w, 3); c.fillRect(0, h * (1 - 0.47) - 3, w, 3); c.fillRect(0, h * (1 - 0.83), w, 3); c.fillRect(0, h * (1 - 0.73) - 3, w, 3);
      c.lineCap = "round"; // scuffs: the lower part has been dragged over tarmac
      for (let i = 0; i < 90; i++) {
        const y = h * (0.62 + Math.random() * 0.38), x = Math.random() * w, l = 6 + Math.random() * 26;
        c.globalAlpha = 0.1 + Math.random() * 0.2; c.strokeStyle = i % 3 ? "#7a2a00" : "#3a2a22"; c.lineWidth = 1 + Math.random() * 2.5;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (Math.random() - 0.5) * 8); c.stroke();
      }
      for (let i = 0; i < 26; i++) { c.globalAlpha = 0.25; c.strokeStyle = "#b9b2a4"; c.lineWidth = 1; const y = h * (0.17 + Math.random() * 0.36), x = Math.random() * w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5 + Math.random() * 14, y + (Math.random() - 0.5) * 6); c.stroke(); }
      c.globalAlpha = 1;
    });
    add(g, cone, M("garageCone", { map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 }));
    const p = parts(g);
    p.put(M("garageConeBase", { color: 0xe54a00, roughness: 0.6, emissive: 0xe54a00, emissiveIntensity: 0.12 }), turn(slab(0.62, 0.62, 0.07, 0.09, 0, 0, 0, 0.016), 0, 0.19, 0));
    p.put(mat("garageHole", 0x2a1206, 0.9), cyY(0.041, 0.004, 0, 0.93, 0, 16));
    p.done();
    const ey = 0.33, er = r0 + (r1 - r0) * ((ey - 0.1) / 0.9) + 0.001;
    eyesAt(g, 0.075, [-1, 1].map((s) => [s * er * Math.sin(0.4), ey, er * Math.cos(0.4), s * Math.sin(0.4) * 0.978, 0.207, Math.cos(0.4) * 0.978]));
  },

  // Car tyre standing up: fat black rubber with grooved, blocky tread, bulging sidewalls with white lettering and a yellow stripe.
  tire(g) {
    const R = 0.52, r0 = 0.29;
    const sideL = new THREE.SplineCurve([[r0, -0.13], [0.305, -0.155], [0.37, -0.172], [0.44, -0.168], [0.488, -0.152], [0.512, -0.128], [R, -0.1]].map(V2)).getPoints(16);
    const tread: THREE.Vector2[] = [];
    for (let i = 1; i < 40; i++) {
      const w = -0.1 + (0.2 * i) / 40, groove = Math.abs(w) < 0.008 || Math.abs(Math.abs(w) - 0.052) < 0.008;
      tread.push(new THREE.Vector2(R - (groove ? 0.017 : 0), w));
    }
    const sideR = sideL.map((q) => new THREE.Vector2(q.x, -q.y)).reverse();
    const inner = [[0.3, 0.11], [0.36, 0.125], [0.44, 0.12], [0.475, 0.08], [0.482, 0], [0.475, -0.08], [0.44, -0.12], [0.36, -0.125], [0.3, -0.11], [r0, -0.13]].map(V2);
    const prof = [...sideL, ...tread, ...sideR, ...inner], nOut = sideL.length + tread.length + sideR.length, n = prof.length, seg = 192, NB = 32;
    const geo = new THREE.LatheGeometry(prof, seg), pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) {
      const k = i * n + j, phi = (i / seg) * TAU, w = prof[j].y; let r = prof[j].x;
      if (j < nOut && r > 0.495 && Math.abs(w) > 0.035 && Math.sin(NB * phi + (w > 0 ? PI : 0)) < -0.25) r -= 0.016 * sstep(0.495, 0.512, r); // gaps between the shoulder blocks
      pos.setXYZ(k, r * Math.sin(phi), w, r * Math.cos(phi));
      if (j < nOut) uv.setXY(k, w > 0 ? 1 - i / seg : i / seg, (prof[j].x - r0) / (R - r0)); else uv.setXY(k, 0.5, 0);
    }
    geo.computeVertexNormals();
    const nm = geo.attributes.normal as THREE.BufferAttribute;
    for (let j = 0; j < n; j++) { const q = j, e = seg * n + j; nm.setXYZ(e, nm.getX(q), nm.getY(q), nm.getZ(q)); }
    const tex = canvasTex("garageTyreTex2", 2048, 128, (c, w, h) => { // across = round the tyre, up = from the bead out to the tread
      c.fillStyle = "#1c1c21"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#2c2c33"; c.fillRect(0, 0, w, h * 0.1);                // tread face: a little greyer, worn
      c.fillStyle = "#121216"; for (let i = 0; i < 5; i++) c.fillRect(0, h * (0.2 + i * 0.03), w, 1);   // fine moulded rings on the shoulder
      c.fillStyle = "#ffd21a"; c.fillRect(0, h * 0.3, w, 5);
      c.fillStyle = "#f2f0ea"; c.textAlign = "center"; c.textBaseline = "middle";
      // made-up lettering only; the top of the tyre (u = 0.5) stays clear for the googly eyes, the size code wraps the seam at the bottom
      const words: [string, number, number][] = [["TURBO GRIP", 0.29, 44], ["TURBO GRIP", 0.71, 44], ["205/55 R16", 0, 30], ["205/55 R16", 1, 30]];
      words.forEach(([t, u, px]) => { c.save(); c.translate(u * w, h * 0.6); c.scale(1.45, 1); c.font = "bold " + px + "px sans-serif"; c.fillText(t, 0, 0); c.restore(); });
      c.fillStyle = "#121216"; c.fillRect(0, h * 0.9, w, h * 0.1);
    });
    add(g, geo.rotateX(PI / 2).translate(0, R, 0), M("garageTyre", { map: tex, roughness: 0.72, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }));
    const er = 0.405, ea = 0.44;
    eyesAt(g, 0.075, [-1, 1].map((s) => [s * er * Math.sin(ea), R + er * Math.cos(ea), 0.172, s * 0.05, 0.08, 1]));
    yaw(g, -0.45);
  },

  // Retro quad roller skate: hot pink high-top boot with white laces tied in a bow, teal padded collar and toe stop, yellow star, four yellow wheels.
  rollerskate(g) {
    const p = parts(g), pink = paint("SkatePink", 0xff3585), white = paint("White", 0xf4f1e8), teal = paint("SkateTeal", 0x12c2b0), yel = paint("SkateYellow", 0xffc400), ch = chrome();
    const F = [[0.33, 0.45], [0.22, 0.5], [0.1, 0.57], [0.02, 0.65], [-0.04, 0.74], [-0.07, 0.84]]; // the laced front of the boot, toe to collar
    const s = new THREE.Shape();
    s.moveTo(-0.33, 0.27); s.lineTo(0.38, 0.27); s.quadraticCurveTo(0.46, 0.28, 0.45, 0.36); s.quadraticCurveTo(0.44, 0.44, 0.33, 0.45);
    s.splineThru(F.slice(1).map(V2)); s.lineTo(-0.34, 0.89);
    s.quadraticCurveTo(-0.385, 0.75, -0.36, 0.6); s.quadraticCurveTo(-0.34, 0.45, -0.37, 0.33); s.quadraticCurveTo(-0.38, 0.27, -0.33, 0.27);
    const boot = new THREE.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.055, bevelOffset: -0.055, bevelSegments: 6, curveSegments: 14 }).translate(0, 0, -0.075);
    const bp = boot.attributes.position as THREE.BufferAttribute;
    const narrow = (x: number, y: number) => (x > 0.2 ? Math.sqrt(1 - 0.5 * ((x - 0.2) / 0.3) ** 2) : 1) * (1 - 0.12 * sstep(0.45, 0.7, y));
    for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) * narrow(bp.getX(i), bp.getY(i)));
    p.put(pink, boot);
    // laces crossing up the front, eyelets, a bow at the top
    for (let i = 0; i < F.length - 1; i++) {
      const [x1, y1] = F[i], [x2, y2] = F[i + 1], o = 0.008;
      p.put(white, rod([x1 + o, y1 + o, -0.058], [x2 + o, y2 + o, 0.058], 0.011, 6), rod([x1 + o, y1 + o, 0.058], [x2 + o, y2 + o, -0.058], 0.011, 6));
      for (const z of [-0.062, 0.062]) p.put(ch, sp(0.014, x1 + 0.004, y1 + 0.004, z, 1, 1, 1, 8, 6));
    }
    for (const z of [-1, 1]) p.put(white, turn(new THREE.TorusGeometry(0.034, 0.01, 6, 14).scale(1.3, 0.8, 1), 0.2, z * 0.5, -0.5, -0.045 + 0.02, 0.835, z * 0.045));
    p.put(white, sp(0.02, -0.055, 0.845, 0, 1, 1, 1, 10, 8));
    // padded collar and the dark opening
    p.put(teal, turn(new THREE.TorusGeometry(0.122, 0.034, 10, 30).rotateX(PI / 2).scale(1.1, 1, 0.9), 0, 0, -0.18, -0.205, 0.865, 0));
    p.put(mat("garageHole", 0x2a1206, 0.9), turn(sp(0.112, 0, 0, 0, 1.1, 0.14, 0.9, 20, 8), 0, 0, -0.18, -0.205, 0.88, 0));
    // star on the ankle, both sides
    const star = new THREE.ExtrudeGeometry(starShape(0.075, 0.034), { depth: 0.014, bevelEnabled: false });
    for (const z of [-1, 1]) p.put(yel, star.clone().translate(-0.2, 0.66, z > 0 ? 0.108 : -0.122));
    // sole, heel, plate, trucks, toe stop
    p.put(white, slab(0.86, 0.3, 0.045, 0.14, 0.035, 0.232, 0), rb(0.27, 0.06, 0.24, 0.02, -0.25, 0.212, 0));
    p.put(ch, rb(0.66, 0.03, 0.12, 0.01, 0.02, 0.2, 0), rod([0.38, 0.2, 0], [0.45, 0.1, 0], 0.016));
    for (const x of [0.25, -0.24]) p.put(ch, rb(0.075, 0.1, 0.085, 0.02, x, 0.14, 0), cyZ(0.012, 0.37, x, 0.095, 0, 8));
    const ax = V3(0.52, -0.85, 0).normalize();
    p.put(teal, new THREE.CylinderGeometry(0.046, 0.054, 0.062, 20).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), ax)).translate(0.47, 0.088, 0));
    wheels(p, [[0.25, 0.137], [0.25, -0.137], [-0.24, 0.137], [-0.24, -0.137]], 0.095, 0.085, pink, ch, 0, yel);
    p.done();
    eyesAt(g, 0.06, [[0.1, 0.375, 0.137, 0, 0.12, 1], [0.24, 0.375, 0.134, 0.1, 0.12, 1]]);
    yaw(g, -0.28);
  },

  // Zone finale. Big red fire engine: crew cab with blue lights and chrome horns, roller-shutter lockers, pump panel, hose reel,
  // and a two-section ladder raised on its turntable out over the cab.
  firetruck(g) {
    const t = sub(g); t.scale.setScalar(0.96);
    const p = parts(t), red = paint("FireRed", 0xd81e1e), white = paint("White", 0xf4f1e8), blk = black(), ch = chrome(), glass = glassM();
    p.put(mat("garageChassis", 0x33363d, 0.5), rb(1.16, 0.07, 0.34, 0.02, -0.02, 0.2, 0));
    // cab and body
    p.put(red, rb(0.36, 0.44, 0.46, 0.07, 0.43, 0.46, 0, 4), rb(0.84, 0.36, 0.46, 0.05, -0.19, 0.42, 0, 4));
    p.put(white, bx(0.72, 0.04, 0.466, -0.19, 0.31, 0), bx(0.22, 0.04, 0.466, 0.43, 0.31, 0));
    p.put(glass, rb(0.026, 0.17, 0.38, 0.012, 0.61, 0.535, 0), rb(0.17, 0.15, 0.468, 0.02, 0.45, 0.54, 0));
    p.put(blk, rb(0.02, 0.08, 0.22, 0.008, 0.612, 0.37, 0, 1), rb(0.08, 0.02, 0.34, 0.008, 0.42, 0.688, 0, 1));
    p.put(ch, rb(0.06, 0.07, 0.48, 0.025, 0.63, 0.245, 0), rb(0.06, 0.05, 0.44, 0.02, -0.63, 0.24, 0), rb(0.03, 0.05, 0.05, 0.012, 0.42, 0.715, 0, 1));
    const blue = M("garageFireBlue", { color: 0x2a7bff, roughness: 0.15, emissive: 0x1a5cff, emissiveIntensity: 1.1 });
    for (const s of [-1, 1]) {
      p.put(blue, rb(0.06, 0.05, 0.13, 0.02, 0.42, 0.72, s * 0.095));
      p.put(lampM(), cyX(0.034, 0.02, 0.612, 0.37, s * 0.165, 16));
      p.put(tailM(), bx(0.012, 0.05, 0.06, -0.612, 0.4, s * 0.16));
      p.put(ch, cyX(0.012, 0.07, 0.535, 0.705, s * 0.165, 12, 0.03));                                            // horns
      p.put(blk, rb(0.02, 0.085, 0.04, 0.008, 0.585, 0.54, s * 0.262, 1), bx(0.014, 0.012, 0.04, 0.585, 0.54, s * 0.24));   // mirrors
    }
    // lockers with roller shutters, pump panel with caps, lettering
    const slats = canvasTex("garageShutterTex", 64, 64, (c, w, h) => { c.fillStyle = "#cfd4dc"; c.fillRect(0, 0, w, h); c.fillStyle = "#8a909b"; for (let y = 6; y < h; y += 8) c.fillRect(0, y, w, 2); });
    const shutter = M("garageShutter", { map: slats, metalness: 0.5, roughness: 0.35, emissive: 0x30343a, emissiveIntensity: 0.5 });
    for (const x of [-0.46, -0.23]) p.put(shutter, rb(0.2, 0.15, 0.468, 0.012, x, 0.44, 0, 1));
    p.put(mat("garagePanel", 0x3a3e47, 0.4, 0.3), rb(0.2, 0.15, 0.468, 0.012, 0.01, 0.44, 0, 1));
    for (const s of [-1, 1]) {
      p.put(ch, cyZ(0.03, 0.014, -0.04, 0.42, s * 0.236, 16), cyZ(0.03, 0.014, 0.06, 0.42, s * 0.236, 16), cyZ(0.018, 0.012, 0.01, 0.485, s * 0.236, 12));
      p.put(paint("FireYellow", 0xffc400), cyZ(0.02, 0.022, -0.04, 0.42, s * 0.24, 12), cyZ(0.02, 0.022, 0.06, 0.42, s * 0.24, 12));
    }
    const label = printed("FireLabel", textTex("garageFireLabelTex", "FIRE RESCUE", 512, 48, "#d81e1e", "#ffe9a8", "bold 40px sans-serif"));
    for (const s of [-1, 1]) p.put(label, plate(0.5, 0.047, -0.2, 0.556, 0.2312, s));
    // deck on top, hose reel, turntable
    const deck = diamondTex("garageDiamond", "#9aa1ab", "#c9ced6");
    p.put(M("garageDeckPlate", { map: deck, metalness: 0.55, roughness: 0.4, emissive: 0x2c3036, emissiveIntensity: 0.5 }), rb(0.74, 0.02, 0.38, 0.008, -0.19, 0.605, 0, 1));
    p.put(red, rb(0.05, 0.08, 0.25, 0.012, 0.12, 0.64, 0, 1), cyZ(0.078, 0.016, 0.12, 0.7, 0.105, 24), cyZ(0.078, 0.016, 0.12, 0.7, -0.105, 24), rb(0.13, 0.11, 0.2, 0.02, -0.42, 0.69, 0));
    const hose = paint("FireHose", 0xffc400, 0.5);
    for (let i = 0; i < 7; i++) p.put(hose, new THREE.TorusGeometry(0.05, 0.016, 6, 22).translate(0.12, 0.7, -0.081 + i * 0.027));
    p.put(ch, cyY(0.125, 0.04, -0.42, 0.635, 0, 28), cyZ(0.02, 0.24, -0.42, 0.71, 0, 12));
    // ladder: lower section and a narrower fly section lying on it, both raised from the pivot
    const lad: Geo[] = [], al = 0.27, px = -0.42, py = 0.72;
    for (const z of [-0.078, 0.078]) lad.push(bx(0.88, 0.038, 0.026, 0.42, 0, z), bx(0.88, 0.016, 0.016, 0.42, 0.06, z));
    for (let x = 0.04; x < 0.86; x += 0.066) lad.push(cyZ(0.008, 0.156, x, 0, 0, 6));
    for (let x = 0.07; x < 0.86; x += 0.132) for (const z of [-0.078, 0.078]) lad.push(bx(0.012, 0.06, 0.012, x, 0.03, z));
    for (const z of [-0.052, 0.052]) lad.push(bx(0.74, 0.034, 0.022, 0.69, 0.034, z));
    for (let x = 0.35; x < 1.05; x += 0.066) lad.push(cyZ(0.007, 0.108, x, 0.032, 0, 6));
    p.put(M("garageLadder", { color: 0xe9edf2, metalness: 0.35, roughness: 0.35, emissive: 0x5a6068, emissiveIntensity: 0.6 }), ...lad.map((q) => turn(q, 0, 0, al, px, py, 0)));
    p.put(blk, rod([-0.3, 0.655, 0], [-0.1, py + 0.32 * Math.tan(al) - 0.02, 0], 0.016));   // lifting ram
    wheels(p, [[0.42, 0.2], [0.42, -0.2], [-0.2, 0.2], [-0.2, -0.2], [-0.46, 0.2], [-0.46, -0.2]], 0.125, 0.1, ch, red, 14);
    p.done();
    eyesAt(t, 0.08, [[0.625, 0.535, 0.095, 1, 0, 0], [0.625, 0.535, -0.095, 1, 0, 0]]);
    yaw(g, -0.62);
  },
};
