// Zone 29: Spooky Night. Friendly spooky things, never gory: a grinning pumpkin, candy, rubber and plush toys,
// a bubbling cauldron, potion bottles and a haunted cake.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, sub, mat, gloss, gold, glassShell, pillowCyl, flute, taperTube, eyesAt, canvasTex, dustTex,
  type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, HALF = Math.PI / 2, UP = V3(0, 1, 0), FWD = V3(0, 0, 1);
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
/** Move a loose geometry into place before it is merged: roll about its own z, then pitch about x, then yaw about y. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ")), V3(1, 1, 1)));
  return geo;
}
/** Many small pieces drawn as one mesh (keeps the mesh count low). */
function merged(g: G, list: THREE.BufferGeometry[], m: THREE.Material) {
  return add(g, mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q))), m);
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
type Prof = (t: number) => [number, number]; // t 0 (bottom) .. 1 (top) -> [radius, height]
/** Surface of revolution whose radius can also change with the angle (ribs, scallops). u = angle, v = t. Front (+z) is u = 0.25. */
function body(prof: Prof, rows = 40, seg = 64, mod?: (a: number, t: number) => number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, [r, y] = prof(t);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, k = Math.max(0, r) * (mod ? mod(a, t) : 1);
      pos.push(Math.cos(a) * k, y, Math.sin(a) * k); uv.push(j / seg, t);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  closeSeam(geo, rows, W);
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (const [i, s] of [[0, -1], [rows, 1]]) if (prof(i / rows)[0] < 1e-4) for (let j = 0; j <= seg; j++) n.setXYZ(i * W + j, 0, s, 0);
  return geo;
}
/** Smooth profile through hand-placed [radius, height] points. */
const spline = (pts: number[][]): Prof => {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => V2(x, y))), v = V2(0, 0);
  return (t) => { c.getPoint(Math.max(0, Math.min(1, t)), v); return [Math.max(0, v.x), v.y]; };
};
/** Round rope through the given points with rounded ends. */
function rope(pts: number[][], r: number | ((t: number) => number), tub = 48, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const r0 = typeof r === "number" ? r : r(0.5), e = Math.min(0.2, r0 / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, (typeof r === "number" ? r : r(t)) * cap);
  }, tub, rad);
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box.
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
/** Where a ray from the front meets `target` at [x, y] (item space): [x, y, z, nx, ny, nz]. `soften` turns the normal toward the viewer. */
function frontHit(g: G, target: THREE.Object3D, x: number, y: number, soften = 0.4): number[] {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), dir = V3(0, 0, -1).transformDirection(g.matrixWorld);
  ray.set(g.localToWorld(V3(x, y, 4)), dir);
  const hit = ray.intersectObject(target, true)[0];
  if (!hit || !hit.face) return [x, y, 0, 0, 0, 1];
  const p = hit.point.clone().applyMatrix4(inv);
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv);
  if (n.z < 0) n.negate();
  n.lerp(FWD, soften).normalize();
  return [p.x, p.y, p.z, n.x, n.y, n.z];
}
/** A flat oval stuck on a surface at a frontHit spot (mouth, blush, socket). */
function patch(g: G, h: number[], r: number, m: THREE.Material, sx = 1, sy = 1, depth = 0.25, sink = 0) {
  const o = S(g, r, m, h[0] - h[3] * sink, h[1] - h[4] * sink, h[2] - h[5] * sink, sx, sy, depth, 20, 12);
  o.quaternion.setFromUnitVectors(FWD, V3(h[3], h[4], h[5]));
  return o;
}
const tiled = (t: THREE.Texture, rx: number, ry: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };

// ---------- pumpkin lantern ----------
/** The carved grin (with three square teeth) and the nose: the same holes on the skin and on the glow map. Front is u = 0.25. */
function pumpkinFace(c: CanvasRenderingContext2D, fill: string | CanvasGradient, edge?: string) {
  const cx = 256, x0 = cx - 94, x1 = cx + 94;
  const up = (x: number) => { const s = (x - x0) / (x1 - x0); return 284 + 2 * s * (1 - s) * 46 + ((x > cx - 54 && x < cx - 26) || (x > cx + 26 && x < cx + 54) ? 26 : 0); };
  const lo = (x: number) => { const s = (x - x0) / (x1 - x0); return 284 + 2 * s * (1 - s) * 160 - (x > cx - 14 && x < cx + 14 ? 28 : 0); };
  c.beginPath(); c.moveTo(x0, 284);
  for (let x = x0; x <= x1; x++) c.lineTo(x, up(x));
  for (let x = x1; x >= x0; x--) c.lineTo(x, lo(x));
  c.closePath();
  c.moveTo(cx, 222); c.lineTo(cx - 21, 262); c.lineTo(cx + 21, 262); c.closePath();
  c.lineJoin = "round";
  if (edge) { c.strokeStyle = edge; c.lineWidth = 9; c.stroke(); }
  c.fillStyle = fill; c.fill();
}
const pumpkinSkin = () => canvasTex("spookyPumpkinSkin", 1024, 512, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#f08a14"); gr.addColorStop(0.45, "#ff7a0a"); gr.addColorStop(1, "#dd5505");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) { c.globalAlpha = 0.06 + Math.random() * 0.1; c.fillStyle = i % 2 ? "#ffb44a" : "#c44a05"; c.fillRect(Math.random() * w, 0, 1 + Math.random() * 3, h); }
  c.globalAlpha = 1;
  for (let k = 0; k <= 10; k++) { // darker in the grooves between the ribs
    const x = (k / 10) * w, g2 = c.createLinearGradient(x - 24, 0, x + 24, 0);
    g2.addColorStop(0, "rgba(140,45,0,0)"); g2.addColorStop(0.5, "rgba(132,40,0,0.8)"); g2.addColorStop(1, "rgba(140,45,0,0)");
    c.fillStyle = g2; c.fillRect(x - 24, 0, 48, h);
  }
  c.strokeStyle = "rgba(120,38,0,0.85)"; c.lineWidth = 4; c.beginPath(); // the cut round the lid
  for (let x = 0; x <= w; x += 16) c.lineTo(x, 92 + ((x / 16) % 2 ? 7 : -7));
  c.stroke();
  const glow = c.createRadialGradient(256, 320, 10, 256, 320, 130);
  glow.addColorStop(0, "#fff2a0"); glow.addColorStop(1, "#ffb81f");
  pumpkinFace(c, glow, "#8a3002");
});
const pumpkinGlow = () => canvasTex("spookyPumpkinGlow", 1024, 512, (c, w, h) => {
  c.fillStyle = "#000000"; c.fillRect(0, 0, w, h);
  pumpkinFace(c, "#ffc531");
});

// ---------- candy corn ----------
/** One kernel standing on its wide yellow end: rounded, tapering to the white tip. Centred on the origin, `s` tall. */
function kernelGeo(s: number) {
  const geo = new RoundedBoxGeometry(0.7 * s, s, 0.3 * s, 5, 0.14 * s);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / s + 0.5;
    pos.setX(i, pos.getX(i) * (1 - 0.62 * t)); pos.setZ(i, pos.getZ(i) * (1 - 0.3 * t)); uv.setXY(i, 0.5, t);
  }
  pos.needsUpdate = true; uv.needsUpdate = true;
  return geo;
}
const cornMat = () => {
  const tex = canvasTex("spookyCornTex", 8, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); // canvas top = tip
    gr.addColorStop(0, "#fff8ec"); gr.addColorStop(0.25, "#fff3df"); gr.addColorStop(0.31, "#ff7a12"); gr.addColorStop(0.62, "#ff7410"); gr.addColorStop(0.68, "#ffd01c"); gr.addColorStop(1, "#ffc20f");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return M("spookyCorn", { map: tex, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);
};

// ---------- eyeball gummies ----------
/** Two-tone gummy ball: a white cap round the +y pole, the rest a juicy jelly colour (turn the ball to show either side). */
const gummyMat = (i: number, hi: string, lo: string, cap = 0.37) => {
  const tex = canvasTex("spookyGummyTex" + i, 16, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); // canvas top = +y pole
    gr.addColorStop(0, "#f7f2ea"); gr.addColorStop(cap, "#f5ece6"); gr.addColorStop(cap + 0.07, hi); gr.addColorStop(1, lo);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return M("spookyGummy" + i, { map: tex, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }, Phys);
};

// ---------- haunted cake ----------
/**
 * Glaze poured over a cake tier: a rounded cap on the top (at height `top`) that runs down the side in tongues.
 * drips: [angle, half width in radians, length]. Between the tongues it hangs `base` deep.
 */
function dripGeo(R: number, top: number, base: number, drips: number[][], seg = 200) {
  const T = 0.016, N = 8, pos: number[] = [], idx: number[] = [], uv: number[] = [], W = seg + 1;
  const len = (a: number) => {
    let d = base * (1 + 0.3 * Math.sin(3 * a + 1));
    for (const [a0, w, L] of drips) {
      const da = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)), q = 1 - (da / w) ** 2;
      if (q > 0) d = Math.max(d, base * 0.5 + L * Math.sqrt(q));
    }
    return d;
  };
  const rows: ((a: number) => [number, number])[] = [
    () => [0, top + T], () => [R * 0.6, top + T], () => [R - 0.02, top + T], () => [R + T * 0.7, top + T * 0.7], () => [R + T, top],
  ];
  for (let k = 1; k <= N; k++) { const f = k / N; rows.push((a) => [R + T * (1 + 0.45 * f * f), top - len(a) * f]); }
  rows.push((a) => [R, top - len(a) - 0.006]);
  rows.forEach((row) => { for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, [r, y] = row(a); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(j / seg, 0.5); } });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  closeSeam(geo, rows.length - 1, W);
  return geo;
}
/** Flat chocolate bat, wings spread, about 0.3 wide; centred on the origin, facing +z. */
function batGeo(s: number) {
  const half = [[0, 0.03], [0.022, 0.075], [0.045, 0.035], [0.085, 0.06], [0.15, 0.07], [0.142, 0.03], [0.15, -0.015], [0.115, 0.0], [0.095, -0.04], [0.065, -0.008], [0.045, -0.045], [0.02, -0.02], [0, -0.055]];
  const sh = new THREE.Shape();
  half.forEach(([x, y], i) => (i ? sh.lineTo(x * s, y * s) : sh.moveTo(x * s, y * s)));
  for (let i = half.length - 2; i >= 1; i--) sh.lineTo(-half[i][0] * s, half[i][1] * s);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -0.011);
  return geo;
}

export const spooky: Record<string, Builder> = {
  // Jack-o'-lantern: a fat ribbed pumpkin with a carved, glowing grin and nose, a crooked stem and a curly tendril.
  pumpkinlantern(g) {
    const R = 0.47, H = 0.72;
    const prof: Prof = (t) => {
      const th = Math.PI * t, r = t <= 0 || t >= 1 ? 0 : R * Math.pow(Math.sin(th), 0.7);
      return [r, (H / 2) * (1 - Math.cos(th)) - (t > 0.5 ? 0.075 : -0.02) * Math.exp(-((r / (R * 0.3)) ** 2))];
    };
    const skin = M("spookyPumpkin", { map: pumpkinSkin(), emissiveMap: pumpkinGlow(), emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 }, Phys);
    const shell = add(g, body(prof, 44, 120, (a) => 0.925 + 0.075 * Math.pow(Math.abs(Math.sin(5 * a)), 0.6)), skin);
    const green = mat("spookyPumpkinStem", 0x5f8a26, 0.7);
    const top = H - 0.08;
    add(g, rope([[0, top - 0.02, 0], [0, top + 0.07, 0], [0.02, top + 0.15, 0.01], [0.075, top + 0.215, 0.02], [0.13, top + 0.23, 0.025]], (t) => 0.1 - 0.05 * sstep(0, 0.45, t), 28, 9), green);
    const coil: number[][] = []; // tendril: a little spring lying on the lid
    for (let i = 0; i <= 44; i++) { const a = i * 0.5, d = i / 44; coil.push([-0.07 - d * 0.2 + Math.cos(a) * 0.012, top + 0.035 - d * 0.03 + Math.sin(a) * 0.03, 0.05 + d * 0.06 + Math.cos(a) * 0.03]); }
    add(g, rope(coil, 0.011, 110, 6), green);
    eyesAt(g, 0.09, [frontHit(g, shell, -0.155, 0.475), frontHit(g, shell, 0.155, 0.475)]);
  },
  // A little heap of candy corn: yellow, orange and white kernels lying every which way, one standing at the front.
  candycorn(g) {
    const parts: THREE.BufferGeometry[] = [];
    // [size, x, z, yaw, pitch, roll, y]: pitch HALF = lying flat with the tip along `yaw`; y < 0 = settle on the plate
    const pile: number[][] = [
      [0.4, -0.3, -0.1, -1.9, HALF, 0, -1], [0.42, 0.31, -0.12, 1.5, HALF, 0, -1], [0.4, 0.02, -0.33, 3.3, HALF, 0, -1],
      [0.38, -0.3, 0.17, -0.95, HALF, 0, -1], [0.4, 0.31, 0.16, 0.9, HALF, 0, -1], [0.4, 0, -0.02, 0.3, HALF, 0, -1],
      [0.4, -0.13, -0.08, 2.5, HALF - 0.22, 0.25, 0.185], [0.39, 0.15, -0.05, -1.0, HALF + 0.24, -0.15, 0.19],
      [0.38, 0.0, -0.2, 0.5, HALF - 0.1, 0.5, 0.2], [0.4, 0.02, -0.08, 1.3, HALF - 0.16, 0.1, 0.315],
      [0.38, -0.2, -0.21, 2.0, HALF - 0.5, 0.3, 0.2], [0.38, 0.21, -0.2, -2.2, HALF - 0.45, -0.2, 0.2],
    ];
    for (const [s, x, z, yaw, pitch, roll, y] of pile) {
      const k = place(kernelGeo(s), x, Math.max(0, y), z, yaw, pitch, roll);
      if (y < 0) { k.computeBoundingBox(); k.translate(0, -k.boundingBox!.min.y, 0); }
      parts.push(k);
    }
    // the one standing at the front, leaning back on the heap: it carries the eyes
    const s = 0.52, hx = 0.0, hz = 0.4, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0.12, 0.04, "YXZ"));
    const hero = place(kernelGeo(s), hx, 0, hz, 0.12, -0.2, 0.04);
    hero.computeBoundingBox(); const dy = -hero.boundingBox!.min.y; hero.translate(0, dy, 0); parts.push(hero);
    const k = sub(g); k.scale.setScalar(1.12);
    merged(k, parts, cornMat());
    const n = V3(0, 0.08, 1).applyQuaternion(q).normalize();
    const eye = (lx: number) => { const p = V3(lx, -0.07, 0.15 * s * 0.88).applyQuaternion(q); return [p.x + hx, p.y + dy, p.z + hz, n.x, n.y, n.z]; };
    eyesAt(k, 0.064, [eye(-0.064), eye(0.064)]);
  },
  // Toy skull: a round friendly plastic skull with deep sockets (the googly eyes sit in them), a little nose and a toothy grin.
  toyskull(g) {
    const tex = dustTex("spookyBoneTex", "#efe5cb", ["#dccfa9", "#fff9e8", "#e4d8b6"], 1500);
    const bone = M("spookyBone", { map: tex, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25, emissive: 0x4a4230, emissiveIntensity: 0.22 }, Phys);
    const dark = mat("spookySocket", 0x2b2236, 0.75);
    const tooth = gloss("spookyTooth", 0xfffaf0, 0.25, { emissive: 0x555040, emissiveIntensity: 0.3 });
    const cran = S(g, 0.4, bone, 0, 0.55, -0.03, 1, 0.94, 1.06, 44, 30);
    const face = S(g, 0.26, bone, 0, 0.31, 0.1, 1.08, 0.86, 0.95, 32, 22);                // upper jaw
    for (const s of [-1, 1]) S(g, 0.085, bone, s * 0.215, 0.36, 0.2, 1.1, 0.75, 0.9, 20, 14); // cheekbones
    RB(g, 0.42, 0.17, 0.36, 0.075, bone, 0, 0.095, 0.12, 5);                               // chin
    RB(g, 0.35, 0.115, 0.08, 0.035, dark, 0, 0.178, 0.3, 3);                               // the dark of the mouth behind the teeth
    const teeth: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.052; teeth.push(place(new RoundedBoxGeometry(0.046, 0.07, 0.04, 3, 0.017), x, 0.212, 0.338 - x * x * 1.6, x * 1.5)); }
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.052; teeth.push(place(new RoundedBoxGeometry(0.046, 0.06, 0.04, 3, 0.017), x, 0.143, 0.33 - x * x * 1.6, x * 1.5)); }
    merged(g, teeth, tooth);
    const eyes: number[][] = [];
    for (const s of [-1, 1]) {
      const h = frontHit(g, cran, s * 0.16, 0.53, 0.15);
      patch(g, h, 0.125, dark, 1, 1.1, 0.2, 0.012).rotateZ(s * 0.18);
      const n = V3(h[3], h[4], h[5]).lerp(FWD, 0.5).normalize(); // the eyes look more to the front than the sockets do
      eyes.push([h[0] + h[3] * 0.016, h[1] + h[4] * 0.016, h[2] + h[5] * 0.016, n.x, n.y, n.z]);
    }
    for (const [x, y, r] of [[-0.024, 0.352, 0.03], [0.024, 0.352, 0.03], [0, 0.385, 0.027]]) patch(g, frontHit(g, g, x, y, 0.2), r, dark, 1, 1.1, 0.3);
    eyesAt(g, 0.088, eyes);
    flatten(g);
  },
  // Witch hat: floppy wide brim, a tall crooked felt cone with a drooping tip, an orange band and a gold buckle.
  witchhat(g) {
    const felt = M("spookyFelt", { map: tiled(dustTex("spookyFeltTex", "#3d2b6b", ["#523c8a", "#2d1f52", "#6450a0"], 2600), 3, 3), roughness: 0.95, sheen: 0.9, sheenColor: 0xb59cff, sheenRoughness: 0.55, emissive: 0x1c1136, emissiveIntensity: 0.55 }, Phys);
    const R = 0.55;
    const brim = new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.5, 0], [0.54, 0.01], [0.55, 0.026], [0.535, 0.042], [0.42, 0.05], [0.3, 0.062], [0, 0.07]].map(([x, y]) => V2(x, y)), 72);
    brim.rotateY(Math.PI); // seam to the back
    const bp = brim.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) { // the brim flops: lifted here and there toward the edge, never below the plate
      const x = bp.getX(i), z = bp.getZ(i), rr = Math.hypot(x, z) / R, a = Math.atan2(z, x);
      bp.setY(i, bp.getY(i) + 0.035 * (1 + Math.sin(3 * a + 0.6)) * Math.pow(rr, 2.5) + 0.014 * (1 + Math.sin(5 * a + 2)) * Math.pow(rr, 3));
    }
    brim.computeVertexNormals();
    add(g, brim, felt);
    const curve = new THREE.CatmullRomCurve3([V3(0, 0.04, 0), V3(0, 0.3, 0), V3(0.012, 0.55, 0), V3(0.06, 0.77, 0), V3(0.16, 0.94, 0), V3(0.3, 1.01, 0), V3(0.41, 0.96, 0), V3(0.45, 0.87, 0)]);
    const rAt = (t: number) => 0.3 * Math.pow(1 - t, 1.12) + 0.014 * (1 - t) + 0.005;
    const cone = add(g, taperTube(curve, (t) => rAt(t) * (1 + 0.04 * Math.sin(t * 30) * sstep(0.16, 0.4, t)), 72, 32), felt);
    const L = curve.getLength(), y0 = 0.068, y1 = 0.2, r0 = rAt((y0 - 0.04) / L) + 0.008, r1 = rAt((y1 - 0.04) / L) + 0.008;
    const band = M("spookyHatBand", { color: 0xff7a14, roughness: 0.45, emissive: 0x7a2c00, emissiveIntensity: 0.35 });
    C(g, r1, r0, y1 - y0, band, 0, (y0 + y1) / 2, 0, 48, 1, true);
    const buckle = add(g, new THREE.TorusGeometry(0.078, 0.017, 8, 4), gold("spookyBuckle"), 0, (y0 + y1) / 2, (r0 + r1) / 2 + 0.006);
    buckle.rotation.set(-Math.atan2(r0 - r1, y1 - y0), 0, Math.PI / 4); buckle.scale.z = 0.7;
    // low on the wide front of the cone, close together: higher up they sat on its sides and one hid behind the
    // cone whenever the camera drifted round the hat (owner, 2026-11-30: "only one eye")
    eyesAt(g, 0.07, [frontHit(g, cone, -0.07, 0.3, 0.6), frontHit(g, cone, 0.07, 0.3, 0.6)]);
    flatten(g);
  },
  // Cauldron: a fat black iron pot on three feet with ring handles, brimming with glowing green brew that bubbles and runs over.
  cauldron(g) {
    const k = sub(g); k.scale.setScalar(0.88);
    const iron = M("spookyIron", { map: tiled(dustTex("spookyIronTex", "#41465a", ["#52586e", "#30343f", "#5f6680"], 2400), 3, 2), metalness: 0.5, roughness: 0.46, emissive: 0x161826, emissiveIntensity: 0.7 });
    const belly = new THREE.SplineCurve([[0, 0.07], [0.18, 0.075], [0.34, 0.13], [0.45, 0.26], [0.49, 0.4], [0.46, 0.53], [0.405, 0.62], [0.385, 0.67], [0.4, 0.7]].map(([x, y]) => V2(x, y))).getPoints(40);
    const lip = [[0.435, 0.712], [0.455, 0.735], [0.44, 0.758], [0.4, 0.762], [0.37, 0.74], [0.36, 0.69]].map(([x, y]) => V2(x, y));
    const pot = add(k, new THREE.LatheGeometry([...belly, ...lip], 56), iron);
    const rad = (y: number) => { let b = belly[0]; for (const p of belly) if (Math.abs(p.y - y) < Math.abs(b.y - y)) b = p; return b.x; }; // outside radius at a height
    add(k, new THREE.TorusGeometry(0.398, 0.02, 8, 56), iron, 0, 0.635, 0).rotation.x = HALF;
    for (let i = 0; i < 3; i++) { const a = -HALF + (i * TAU) / 3; C(k, 0.085, 0.06, 0.14, iron, Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3, 16); }
    for (const s of [-1, 1]) {
      S(k, 0.045, iron, s * 0.43, 0.6, 0, 1, 1, 1, 14, 10);
      add(k, new THREE.TorusGeometry(0.085, 0.021, 10, 28), iron, s * 0.535, 0.555, 0).rotation.z = s * 0.35;
    }
    const brew = gloss("spookyBrew", 0x5fe01a, 0.14, { emissive: 0x49d40c, emissiveIntensity: 0.6 });
    const foam = gloss("spookyBrewBubble", 0xa6ff58, 0.08, { emissive: 0x7dfa2a, emissiveIntensity: 0.55 });
    S(k, 0.385, brew, 0, 0.72, 0, 1, 0.17, 1, 40, 16);
    const bubbles: THREE.BufferGeometry[] = [];
    for (const [x, z, r] of [[-0.13, 0.08, 0.1], [0.1, -0.07, 0.078], [0.2, 0.13, 0.055], [-0.23, -0.12, 0.06], [0.02, 0.24, 0.045], [-0.03, -0.24, 0.05], [0.27, -0.08, 0.036], [-0.02, 0.0, 0.04], [-0.27, 0.12, 0.032]])
      bubbles.push(place(new THREE.SphereGeometry(r, 18, 12), x, 0.765 + r * 0.25 - (x * x + z * z) * 0.35, z));
    merged(k, bubbles, foam);
    const run = (a: number, ys: number[], r: number) => { // brew running over the lip and down the outside
      const pts: number[][] = [[0.33, 0.775], [0.42, 0.785], [0.476, 0.745], ...ys.map((y) => [rad(y) + r * 0.55, y])].map(([rr, y]) => [Math.cos(a) * rr, y, Math.sin(a) * rr]);
      add(k, rope(pts, (t) => r * (0.85 + 0.5 * sstep(0.75, 1, t)), 40, 10), brew);
    };
    run(2.45, [0.69, 0.62, 0.54, 0.46, 0.4], 0.034); run(1.05, [0.69, 0.63, 0.57], 0.03); run(-0.3, [0.69, 0.62, 0.56, 0.5], 0.03);
    const wood = mat("spookySpoonWood", 0xb57a3c, 0.75);
    const a = V3(0.14, 0.72, -0.1), b = V3(0.37, 1.22, -0.24), d = b.clone().sub(a);
    C(k, 0.03, 0.026, d.length(), wood, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 12).quaternion.setFromUnitVectors(UP, d.clone().normalize());
    S(k, 0.046, wood, b.x, b.y, b.z, 1, 1, 1, 14, 10);
    eyesAt(g, 0.088, [frontHit(g, pot, -0.125, 0.38, 0.45), frontHit(g, pot, 0.125, 0.38, 0.45)]);
    flatten(g);
  },
  // Eyeball gummies: a heap of soft two-tone gummy balls, white on one side and bright jelly (pink, blue, green, orange, purple) on the other.
  // No printed eyes: the two white-faced balls at the front wear the googly eyes.
  eyegummies(g) {
    const mats = [gummyMat(0, "#ff7d9c", "#f23e6e", 0.28), gummyMat(1, "#4db4ff", "#0d5fd0"), gummyMat(2, "#5fe060", "#159a30"), gummyMat(3, "#ffb04a", "#f06a0a"), gummyMat(4, "#c088ff", "#6a25c8")];
    const r = 0.17, zs = -0.06, sq = 0.9; // sq: every ball sits a little squashed, like a soft gummy
    // [x, y, z, white side x, y, z, colour, size]
    const balls: number[][] = [
      [-0.178, r * sq, 0.2, -0.045, 0.14, 1, 0, 1], [0.178, r * sq, 0.2, 0.045, 0.14, 1, 0, 1],
      [-0.335, r * sq * 0.96, -0.1, -0.8, 0.45, -0.3, 2, 0.96], [0.0, r * sq, -0.125, 0.1, -0.3, -1, 3, 1], [0.345, r * sq * 1.03, -0.08, 0.8, 0.4, -0.35, 4, 1.03],
      [-0.17, 0.395, -0.005, -0.45, 0.7, -0.55, 1, 1], [0.175, 0.39, 0.0, 0.5, 0.65, -0.5, 2, 0.97],
    ];
    for (const [x, y, z, lx, ly, lz, c, k] of balls) {
      const geo = new THREE.SphereGeometry(r * k, 30, 22);
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V3(lx, ly, lz).normalize()));
      geo.scale(1, sq, 1);
      add(g, geo, mats[c], x, y, z + zs);
    }
    const eye = (x: number) => { const n = V3(x * 0.25, 0.14, 1).normalize(); return [x + n.x * r, (r + n.y * r) * sq, 0.2 + zs + n.z * r, n.x, n.y, n.z]; };
    eyesAt(g, 0.098, [eye(-0.178), eye(0.178)]);
    flatten(g);
  },
  // Rubber spider: a chubby purple toy with an orange-spotted back, eight bendy legs and two tiny fangs.
  spidertoy(g) {
    const k = sub(g, 0, 0, -0.09);
    const rubber = gloss("spookySpider", 0x7a35e0, 0.28, { emissive: 0x30107a, emissiveIntensity: 0.5 });
    const legM = gloss("spookySpiderLeg", 0x5522b5, 0.3, { emissive: 0x220a5c, emissiveIntensity: 0.5 });
    const backTex = canvasTex("spookySpiderBack", 512, 256, (c, w, h) => {
      c.fillStyle = "#7a35e0"; c.fillRect(0, 0, w, h);
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(150,90,255,0.6)"); gr.addColorStop(0.6, "rgba(150,90,255,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) {
        const x = ((i + 0.5) / 10) * w, y = i % 2 ? 58 : 98, rr = i % 2 ? 15 : 21;
        c.fillStyle = "#ff8a1f"; c.beginPath(); c.ellipse(x, y, rr * 1.25, rr, 0, 0, 7); c.fill();
        c.fillStyle = "#ffc24a"; c.beginPath(); c.ellipse(x - 4, y - 5, rr * 0.5, rr * 0.4, 0, 0, 7); c.fill();
      }
    });
    const back = M("spookySpiderBackM", { map: backTex, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: backTex, emissiveIntensity: 0.18 }, Phys);
    S(k, 0.27, back, 0, 0.275, -0.15, 1, 0.9, 1.12, 40, 28);
    const head = S(k, 0.18, rubber, 0, 0.205, 0.19, 1.06, 0.92, 1, 32, 22);
    const legs: THREE.BufferGeometry[] = [], yaw = [0.98, 0.36, -0.28, -0.9], reach = [0.45, 0.47, 0.46, 0.44];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const dx = s * Math.cos(yaw[i]), dz = Math.sin(yaw[i]), L = reach[i], x0 = dx * 0.1, z0 = 0.17 + dz * 0.1 - i * 0.02;
      const at = (d: number, y: number) => [x0 + dx * d, y, z0 + dz * d];
      legs.push(rope([at(0, 0.21), at(0.13, 0.35), at(0.25, 0.415), at(0.36, 0.26), at(L, 0.03), at(L + 0.035, 0.022)], (t) => 0.04 - 0.02 * t, 44, 10));
    }
    merged(k, legs, legM);
    const fang = mat("spookySpiderFang", 0xffa22e, 0.4);
    for (const s of [-1, 1]) C(k, 0.022, 0.003, 0.06, fang, s * 0.045, 0.085, 0.33, 10);
    eyesAt(g, 0.07, [frontHit(g, head, -0.075, 0.245, 0.35), frontHit(g, head, 0.075, 0.245, 0.35)]);
    flatten(g);
  },
  // Ghost plush: a soft white sheet ghost with a scalloped hem, stubby arms, pink cheeks, a little "oo" mouth and an orange bow.
  ghostplush(g) {
    const tex = tiled(dustTex("spookyGhostTex", "#d9d4ee", ["#eeebfb", "#c3bce2", "#e4e0f6"], 2200), 3, 3);
    const plush = M("spookyGhost", { map: tex, roughness: 0.95, sheen: 0.45, sheenColor: 0xffffff, sheenRoughness: 0.7, envMapIntensity: 0.6 }, Phys);
    const prof = spline([[0.42, 0], [0.405, 0.1], [0.35, 0.3], [0.315, 0.48], [0.305, 0.62], [0.29, 0.73], [0.245, 0.83], [0.165, 0.9], [0.075, 0.932], [0, 0.94]]);
    const shell = add(g, body((t) => (t >= 1 ? [0, 0.94] : prof(t)), 46, 84, (a, t) => 1 + 0.085 * Math.cos(7 * a + 0.4) * Math.pow(Math.max(0, 1 - t / 0.42), 1.5)), plush);
    for (const s of [-1, 1]) S(g, 0.1, plush, s * 0.34, 0.46, 0.07, 1.3, 0.8, 0.82, 22, 16).rotation.z = -s * 0.65;
    const ink = mat("spookyGhostMouth", 0x3b2452, 0.8), blush = mat("spookyGhostBlush", 0xff8fb0, 0.85);
    patch(g, frontHit(g, shell, 0, 0.585, 0.1), 0.042, ink, 1, 1.2, 0.3);
    for (const s of [-1, 1]) patch(g, frontHit(g, shell, s * 0.185, 0.61, 0.05), 0.048, blush, 1.15, 0.7, 0.22);
    const bow = M("spookyGhostBow", { color: 0xff7a14, roughness: 0.5, emissive: 0x7a2c00, emissiveIntensity: 0.35 });
    const b = frontHit(g, shell, 0, 0.43, 0.2);
    for (const s of [-1, 1]) S(g, 0.075, bow, s * 0.075, b[1], b[2] + 0.012, 1, 0.72, 0.42, 18, 12).rotation.z = s * 0.25;
    S(g, 0.036, bow, 0, b[1], b[2] + 0.03, 1, 1, 0.8, 14, 10);
    add(g, new THREE.TorusGeometry(0.045, 0.012, 8, 22), bow, 0, 0.965, 0).rotation.y = 0.6; // hanging loop
    eyesAt(g, 0.074, [frontHit(g, shell, -0.105, 0.715), frontHit(g, shell, 0.105, 0.715)]);
    flatten(g);
  },
  // Potion bottles: a fat round flask of purple brew, a tall green bottle with a star label and a little orange cone flask, all corked.
  potionset(g) {
    const glass = glassShell("spookyPotionGlass", 0x8fd0f5, 0.2, { emissiveIntensity: 0.06 });
    const rimM = M("spookyPotionRim", { color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.7, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 0.35 });
    const glintTex = canvasTex("spookyPotionGlintTex", 32, 128, (c, w, h) => { // soft white streak, clear at the edges
      c.translate(w / 2, h / 2); c.scale(1, h / w);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.55, "rgba(255,255,255,0.75)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gr; c.fillRect(-w / 2, -w / 2, w, w);
    });
    const glint = M("spookyPotionGlint", { color: 0xffffff, map: glintTex, roughness: 0.2, transparent: true, opacity: 0.9, depthWrite: false, emissive: 0xffffff, emissiveMap: glintTex, emissiveIntensity: 0.8 });
    const rim = (grp: G, r: number, y: number) => { add(grp, new THREE.TorusGeometry(r, 0.008, 8, 32), rimM, 0, y, 0).rotation.x = HALF; };
    const cork = M("spookyCork", { map: dustTex("spookyCorkTex", "#c9995c", ["#a87840", "#e0b97f"], 900), roughness: 0.9 });
    const twine = mat("spookyTwine", 0xd9b36a, 0.9);
    const brew = (key: string, c: number) => M(key, { color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.32 });
    const top = (key: string, c: number) => M(key, { color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.4 });
    const lat = (grp: G, pts: number[][], m: THREE.Material) => add(grp, new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), 48), m);
    // round flask
    const P = sub(g), AX = -0.26;
    const A = sub(P, AX, 0, 0), ra = 0.3, ya = 0.3;
    const pa: number[][] = [[0, 0], [0.14, 0]];
    for (let i = 0; i <= 20; i++) { const a = -1.08 + (i / 20) * 2.34; pa.push([Math.cos(a) * ra, ya + Math.sin(a) * ra]); }
    pa.push([0.085, 0.63], [0.085, 0.74], [0.106, 0.752], [0.106, 0.782], [0.07, 0.782]);
    const purple = brew("spookyBrewPurple", 0x7a1fe6), fill = 0.41, rc = 0.272, th = Math.acos((fill - ya) / rc);
    add(A, new THREE.SphereGeometry(rc, 40, 24, 0, TAU, th, Math.PI - th), purple, 0, ya, 0);
    add(A, new THREE.CircleGeometry(rc * Math.sin(th), 40), top("spookyBrewPurpleTop", 0xa95cff), 0, fill, 0).rotation.x = -HALF;
    const bub: THREE.BufferGeometry[] = [];
    for (const [x, z, r] of [[0.08, 0.1, 0.03], [-0.1, 0.04, 0.022], [0.0, -0.08, 0.026], [-0.03, 0.16, 0.018]]) bub.push(place(new THREE.SphereGeometry(r, 12, 8), x, fill + r * 0.2, z));
    merged(A, bub, top("spookyBrewPurpleTop", 0xa95cff));
    const flask = lat(A, pa, glass);
    rim(A, 0.106, 0.782);
    add(A, new THREE.SphereGeometry(ra + 0.004, 6, 14, 0.74, 0.3, 0.62, 0.85), glint, 0, ya, 0); // highlight on the left shoulder
    C(A, 0.083, 0.068, 0.13, cork, 0, 0.805, 0, 20);
    add(A, new THREE.TorusGeometry(0.092, 0.012, 8, 28), twine, 0, 0.67, 0).rotation.x = HALF;
    // tall bottle with a paper label
    const B = sub(P, 0.16, 0, -0.14);
    C(B, 0.115, 0.115, 0.46, [brew("spookyBrewGreen", 0x1fb30f), top("spookyBrewGreenTop", 0x62e030), brew("spookyBrewGreen", 0x1fb30f)], 0, 0.245, 0, 32);
    lat(B, [[0, 0], [0.115, 0], [0.13, 0.016], [0.13, 0.47], [0.118, 0.53], [0.072, 0.59], [0.055, 0.63], [0.055, 0.8], [0.073, 0.812], [0.073, 0.842], [0.045, 0.842]], glass);
    rim(B, 0.073, 0.842);
    merged(B, [ // highlights: one down the neck, one on the body above the label
      new THREE.CylinderGeometry(0.0575, 0.0575, 0.16, 5, 1, true, -0.85, 0.55).translate(0, 0.715, 0),
      new THREE.CylinderGeometry(0.1325, 0.1325, 0.105, 6, 1, true, -0.85, 0.34).translate(0, 0.418, 0),
    ], glint);
    C(B, 0.053, 0.043, 0.11, cork, 0, 0.86, 0, 16);
    const label = canvasTex("spookyPotionLabel", 256, 128, (c, w, h) => {
      c.fillStyle = "#f6e6c2"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#8a5a2a"; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = "#7a35e0"; c.beginPath();
      for (let i = 0; i <= 10; i++) { const rr = i % 2 ? 19 : 44, a = (i / 10) * TAU - HALF; if (i) c.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + 3 + Math.sin(a) * rr); else c.moveTo(w / 2 + Math.cos(a) * rr, h / 2 + 3 + Math.sin(a) * rr); }
      c.fill();
    });
    add(B, new THREE.CylinderGeometry(0.1335, 0.1335, 0.17, 24, 1, true, -0.95, 1.9), M("spookyPotionLabelM", { map: label, roughness: 0.8 }), 0, 0.27, 0);
    // little cone flask
    const D = sub(P, 0.39, 0, 0.12);
    lat(D, [[0, 0.012], [0.148, 0.012], [0.153, 0.022], [0.07, 0.26]], brew("spookyBrewOrange", 0xff5a08)); // brew right up to the neck
    const orangeTop = top("spookyBrewOrangeTop", 0xff8f2e);
    add(D, new THREE.CircleGeometry(0.07, 28), orangeTop, 0, 0.26, 0).rotation.x = -HALF;
    const bubD: THREE.BufferGeometry[] = [];
    for (const [x, z, r] of [[0.022, 0.018, 0.022], [-0.03, 0.004, 0.016], [0.002, -0.034, 0.018]]) bubD.push(place(new THREE.SphereGeometry(r, 12, 8), x, 0.26 + r * 0.2, z));
    merged(D, bubD, orangeTop);
    lat(D, [[0, 0], [0.16, 0], [0.175, 0.02], [0.166, 0.06], [0.06, 0.3], [0.05, 0.335], [0.05, 0.42], [0.065, 0.431], [0.065, 0.458], [0.04, 0.458]], glass);
    rim(D, 0.065, 0.458);
    C(D, 0.048, 0.04, 0.09, cork, 0, 0.465, 0, 16);
    eyesAt(g, 0.096, [frontHit(g, flask, AX - 0.115, 0.35, 0.3), frontHit(g, flask, AX + 0.115, 0.35, 0.3)]);
    flatten(g);
  },
  // Haunted cake (zone finale): two tiers, chocolate with green slime running down and orange with icing cobwebs under a purple glaze,
  // candy pumpkins and candy corn on the ledge, chocolate bats on picks, and a meringue ghost on top that carries the eyes.
  hauntedcake(g) {
    const rnd = rng(29), H1 = 0.34, R1 = 0.5, R2 = 0.33, Y2 = H1 + 0.016, H2 = 0.3, T2 = Y2 + H2, Y3 = T2 + 0.016;
    const sprinkle = tiled(canvasTex("spookyCakeSprinkle", 256, 256, (c, w, h) => {
      c.fillStyle = "#5a2d18"; c.fillRect(0, 0, w, h); c.lineCap = "round"; c.lineWidth = 5;
      const cols = ["#ff8a1f", "#7cf03a", "#fff4dc", "#b46bff", "#ffd21f"];
      for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7; c.strokeStyle = cols[i % 5]; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); c.stroke(); }
    }), 6, 2);
    add(g, pillowCyl(R1, H1, 0.04, 0.015, 64), M("spookyCakeChoc", { map: sprinkle, roughness: 0.6, emissive: 0xffffff, emissiveMap: sprinkle, emissiveIntensity: 0.12 }));
    const drips = (n: number, lo: number, hi: number) => Array.from({ length: n }, (_, i) => [((i + 0.2 + rnd() * 0.6) / n) * TAU, 0.07 + rnd() * 0.045, lo + rnd() * (hi - lo)]);
    add(g, dripGeo(R1, H1, 0.035, drips(13, 0.06, 0.21)), gloss("spookySlime", 0x6fe326, 0.12, { emissive: 0x3fb00c, emissiveIntensity: 0.5 }));
    const web = canvasTex("spookyCakeWeb", 1024, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ff8c1f"); gr.addColorStop(1, "#f26a08");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#fff8ee"; c.lineWidth = 5; c.lineCap = "round";
      const sx = 0.58, n = 7, rings = [70, 118, 166, 212];
      for (const cx of [w * 0.5, w * 0.17, w * 0.83]) {
        const dir = (i: number) => { const a = 0.2 + (i / (n - 1)) * (Math.PI - 0.4); return [Math.cos(a) * sx, Math.sin(a)]; };
        for (let i = 0; i < n; i++) { const [dx, dy] = dir(i); c.beginPath(); c.moveTo(cx, 24); c.lineTo(cx + dx * 222, 24 + dy * 222); c.stroke(); }
        for (const rr of rings) for (let i = 0; i < n - 1; i++) {
          const [ax, ay] = dir(i), [bx, by] = dir(i + 1), [mx, my] = dir(i + 0.5);
          c.beginPath(); c.moveTo(cx + ax * rr, 24 + ay * rr); c.quadraticCurveTo(cx + mx * rr * 0.8, 24 + my * rr * 0.8, cx + bx * rr, 24 + by * rr); c.stroke();
        }
      }
    });
    C(g, R2, R2, H2, M("spookyCakeOrange", { map: web, roughness: 0.55, emissive: 0xffffff, emissiveMap: web, emissiveIntensity: 0.12 }), 0, Y2 + H2 / 2, 0, 64).rotation.y = Math.PI;
    add(g, dripGeo(R2, T2, 0.03, drips(9, 0.05, 0.15), 160), gloss("spookyCakeGlaze", 0x9a45f2, 0.14, { emissive: 0x5a1fc0, emissiveIntensity: 0.5 }));
    // piped borders
    const cream = gloss("spookyCakeCream", 0xfff4e2, 0.35, { emissive: 0x6a6050, emissiveIntensity: 0.3 });
    const orange = gloss("spookyCakeCandy", 0xff7a14, 0.25, { emissive: 0xa33a00, emissiveIntensity: 0.35 });
    const ring = (n: number, rad: number, y: number, r: number) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU, q = new THREE.SphereGeometry(r, 9, 7); q.scale(1, 0.85, 1);
      return place(q, Math.cos(a) * rad, y, Math.sin(a) * rad);
    });
    merged(g, ring(38, R1 + 0.012, 0.036, 0.042), orange);
    merged(g, ring(26, R2 + 0.02, Y2 + 0.026, 0.034), cream);
    // candy on the ledge and beside the ghost: [angle, distance from the middle, height it stands on]
    const pumpkins: THREE.BufferGeometry[] = [], stems: THREE.BufferGeometry[] = [], corn: THREE.BufferGeometry[] = [];
    for (const [a, d, y, s] of [[2.2, 0.425, Y2, 1], [0.95, 0.43, Y2, 0.9], [-0.1, 0.425, Y2, 1], [3.4, 0.425, Y2, 0.95], [2.05, 0.235, Y3, 0.85]]) {
      const x = Math.cos(a) * d, z = Math.sin(a) * d, p = flute(new THREE.SphereGeometry(0.062 * s, 24, 14), 8, 0.06); p.scale(1, 0.8, 1);
      pumpkins.push(place(p, x, y + 0.05 * s, z, a));
      stems.push(place(new THREE.CylinderGeometry(0.008, 0.013, 0.035, 6), x, y + 0.108 * s, z, 0, 0.2, 0.15));
    }
    for (const [a, d, y, s, lean] of [[1.57, 0.43, Y2, 0.15, -0.3], [2.85, 0.43, Y2, 0.14, -0.28], [0.42, 0.43, Y2, 0.14, -0.3], [-0.75, 0.43, Y2, 0.14, -0.3], [0.95, 0.24, Y3, 0.13, -0.1]])
      corn.push(place(kernelGeo(s), Math.cos(a) * d, y + s * 0.49, Math.sin(a) * d, HALF - a, lean, 0));
    merged(g, pumpkins, orange); merged(g, stems, mat("spookyPumpkinStem", 0x5f8a26, 0.7)); merged(g, corn, cornMat());
    // chocolate bats on picks, behind the ghost
    const bats: THREE.BufferGeometry[] = [], picks: THREE.BufferGeometry[] = [];
    for (const [x, y, z, roll, s] of [[-0.25, 1.0, -0.1, 0.3, 1.05], [0.25, 0.93, -0.12, -0.28, 0.95]]) {
      bats.push(place(batGeo(s), x, y, z, x * -0.6, 0, roll));
      const foot = V3(x * 0.72, T2 - 0.02, z), tip = V3(x, y - 0.02, z - 0.012), d = tip.clone().sub(foot);
      const pick = new THREE.CylinderGeometry(0.008, 0.008, d.length(), 6);
      pick.applyMatrix4(new THREE.Matrix4().compose(foot.clone().add(tip).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), V3(1, 1, 1)));
      picks.push(pick);
    }
    merged(g, bats, gloss("spookyCakeBat", 0x3a2030, 0.3, { emissive: 0x1a0c1c, emissiveIntensity: 0.4 }));
    merged(g, picks, mat("spookyCakePick", 0xe9d9b4, 0.7));
    // the meringue ghost: a piped dollop with a pointed tip
    const gp = spline([[0.205, 0], [0.2, 0.05], [0.172, 0.12], [0.158, 0.2], [0.155, 0.27], [0.135, 0.335], [0.09, 0.385], [0.04, 0.412], [0.012, 0.432], [0, 0.445]]);
    const geo = body((t) => (t >= 1 ? [0, 0.445] : gp(t)), 40, 64, (a, t) => 1 + 0.1 * Math.cos(6 * a) * Math.pow(Math.max(0, 1 - t / 0.45), 1.5));
    geo.translate(0, Y3, 0);
    const ghost = add(g, geo, gloss("spookyCakeGhost", 0xf7f1e6, 0.3, { emissive: 0x5a5448, emissiveIntensity: 0.35 }));
    patch(g, frontHit(g, ghost, 0, Y3 + 0.165, 0.1), 0.03, mat("spookyCakeGhostMouth", 0x3a2030, 0.6), 1, 1.25, 0.3);
    eyesAt(g, 0.062, [frontHit(g, ghost, -0.068, Y3 + 0.27), frontHit(g, ghost, 0.068, Y3 + 0.27)]);
    flatten(g);
  },
};
