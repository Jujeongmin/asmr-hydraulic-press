// Zone 5: Fruit Stand. Real fruit, whole, the way it sits on a market stall: juicy ones bulge, then burst into a fountain.
// Every fruit is a custom surface of revolution (lumps, clefts, ribs, scales) with a code-drawn skin, plus real leaves.
import { THREE, M, Phys, V3, add, S, C, sub, mat, eyesAt, canvasTex, type Builder, type G } from "./kit";

const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------- geometry ----------
type Prof = (t: number) => [number, number]; // t 0 (bottom pole) .. 1 (top pole) -> [radius, height]

/** Make the normals match along the u seam of a grid (rows x W vertices), so no line shows where the surface closes. */
function closeSeam(geo: THREE.BufferGeometry, rows: number, W: number) {
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) {
    const a = i * W, b = a + W - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
/** Surface of revolution whose radius can also change with the angle (ribs, clefts, lumps, scales). u = angle, v = t. */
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
/** Round fruit: R wide, H tall. `sq` < 1 squares the shoulders; `dimple` sinks the top around the stem. */
const round = (R: number, H: number, sq = 0.8, dimple = 0.06, dw = 0.3): Prof => (t) => {
  const th = Math.PI * t, r = t <= 0 || t >= 1 ? 0 : R * Math.pow(Math.sin(th), sq);
  return [r, (H / 2) * (1 - Math.cos(th)) - (t > 0.5 ? dimple * Math.exp(-((r / (R * dw)) ** 2)) : 0)];
};
/** Smooth profile through hand-placed [radius, height] points (first and last on the axis). */
const spline = (pts: number[][], s = 1): Prof => {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x * s, y * s))), v = new THREE.Vector2();
  return (t) => { c.getPoint(Math.max(0, Math.min(1, t)), v); return [t <= 0 || t >= 1 ? 0 : Math.max(0, v.x), v.y]; };
};
/** Leaf blade along +x from its base at the origin, folded along the midrib; `curl` lifts (+) or droops (-) the tip. */
function blade(len: number, half: (t: number) => number, curl = 0, fold = 0.3, nx = 10, nz = 4) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = nz + 1;
  for (let i = 0; i <= nx; i++) {
    const t = i / nx, w = half(t);
    for (let j = 0; j <= nz; j++) {
      const s = (j / nz) * 2 - 1;
      pos.push(len * t, curl * len * t * t + Math.abs(s) * w * fold, s * w); uv.push(t, j / nz);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
const leafW = (w: number) => (t: number) => w * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85); // oval leaf, pointed tip
const swordW = (w: number) => (t: number) => w * (0.4 + 0.6 * Math.min(1, t * 5)) * Math.pow(1 - t, 0.7); // sepal / pineapple leaf
/** Place a +x pointing piece (blade) at a point: `yaw` turns it round the vertical, `pitch` raises its tip, `roll` twists it. */
function lay(g: G, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, yaw: number, pitch: number, roll = 0) {
  const o = add(g, geo, m, x, y, z); o.rotation.set(roll, yaw, pitch, "YZX"); return o;
}
/** A leaf with its base at (x, y, z), its tip pointing along `tip` and its upper face turned toward `up`. */
function leafAt(g: G, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, tip: number[], up: number[]) {
  const o = add(g, geo, m, x, y, z);
  const X = V3(tip[0], tip[1], tip[2]).normalize(), Z = V3(0, 0, 0).crossVectors(X, V3(up[0], up[1], up[2])).normalize(), Y = V3(0, 0, 0).crossVectors(Z, X);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  return o;
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box:
 * the press would stop in thin air above a tipped-over fruit. After this the measured outline is the real one.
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
/** Settle a tilted piece on the plate: move `grp` so the lowest point of `solid` (its heavy part) is at y = 0. */
function rest(grp: THREE.Object3D, solid: THREE.Object3D = grp) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(solid, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** Turn a group so its +y axis points along (x, y, z). */
function aim(grp: THREE.Object3D, x: number, y: number, z: number) { grp.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(x, y, z).normalize()); return grp; }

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

// ---------- skins ----------
const tiled = (t: THREE.Texture, rx: number, ry: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
/** Citrus peel: base colour with darker oil pores and a few pale flecks. */
const peelTex = (key: string, base: string, dark: string, light: string) => tiled(canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 760; i++) {
    c.globalAlpha = 0.3 + Math.random() * 0.3; c.fillStyle = i % 6 ? dark : light;
    c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 0.9 + Math.random() * 1.5, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
}), 4, 2);
const peelBump = () => tiled(canvasTex("fruitPeelBump", 256, 256, (c, w, h) => {
  c.fillStyle = "#b4b4b4"; c.fillRect(0, 0, w, h); c.fillStyle = "#3c3c3c";
  for (let i = 0; i < 900; i++) { c.globalAlpha = 0.45 + Math.random() * 0.4; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1.1 + Math.random() * 1.7, 0, 7); c.fill(); }
  c.globalAlpha = 1;
}), 4, 2);
const peel = (key: string, base: string, dark: string, light: string) =>
  M(key, { map: peelTex(key + "Tex", base, dark, light), bumpMap: peelBump(), bumpScale: 1.6, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }, Phys);

const leafTex = () => canvasTex("fruitLeafTex", 128, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#236b1e"); gr.addColorStop(0.5, "#3f9f2c"); gr.addColorStop(1, "#236b1e");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#a9dc6c"; c.lineCap = "round"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
  c.lineWidth = 1.3; c.globalAlpha = 0.75;
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(i * 14 + 2, h / 2); c.lineTo(i * 14 + 20, h / 2 + s * h * 0.48); c.stroke(); }
  c.globalAlpha = 1;
});
/** Leaf with a midrib and veins; `tint` shifts the green (dark glossy citrus, soft peach, fresh strawberry). */
const leafM = (key = "fruitLeaf", tint = 0xffffff, roughness = 0.5) => M(key, { map: leafTex(), color: tint, roughness, side: THREE.DoubleSide });
const stemGreen = () => mat("fruitStemGreen", 0x5d8a24, 0.65);
const twig = () => mat("fruitTwig", 0x6e4a20, 0.85);

// ---------- strawberry ----------
const BERRY = [[0, 0], [0.045, 0.012], [0.115, 0.085], [0.2, 0.25], [0.27, 0.45], [0.31, 0.63], [0.305, 0.77], [0.25, 0.885], [0.14, 0.95], [0, 0.96]];
const berrySeeds = (draw: (x: number, y: number) => void, w: number, h: number) => {
  const cols = 12, rows = 9;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = ((k + (r % 2) * 0.5 + (hash(r * 31 + k) - 0.5) * 0.25) / cols) * w, y = h - (0.07 + (r / (rows - 1)) * 0.8 + (hash(r * 17 + k * 3) - 0.5) * 0.03) * h;
    draw(x, y); if (x < 24) draw(x + w, y); if (x > w - 24) draw(x - w, y);
  }
};
const berryTex = () => canvasTex("fruitBerryTex", 512, 512, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, "#c40f24"); gr.addColorStop(0.55, "#de1a2b"); gr.addColorStop(0.86, "#e8303a"); gr.addColorStop(0.97, "#f08a6a"); gr.addColorStop(1, "#f6c9a0");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  berrySeeds((x, y) => {
    const d = c.createRadialGradient(x, y, 1, x, y, 17); d.addColorStop(0, "rgba(120,6,20,0.75)"); d.addColorStop(1, "rgba(120,6,20,0)");
    c.fillStyle = d; c.beginPath(); c.ellipse(x, y, 11, 17, 0, 0, 7); c.fill();
    c.fillStyle = "#ffd768"; c.beginPath(); c.ellipse(x, y, 4.2, 9, 0, 0, 7); c.fill();
    c.fillStyle = "#fff3b8"; c.beginPath(); c.ellipse(x - 1, y - 3, 1.6, 3.5, 0, 0, 7); c.fill();
  }, w, h);
});
const berryBump = () => canvasTex("fruitBerryBump", 512, 512, (c, w, h) => {
  c.fillStyle = "#c8c8c8"; c.fillRect(0, 0, w, h);
  berrySeeds((x, y) => {
    const d = c.createRadialGradient(x, y, 1, x, y, 18); d.addColorStop(0, "rgba(20,20,20,0.9)"); d.addColorStop(1, "rgba(20,20,20,0)");
    c.fillStyle = d; c.beginPath(); c.ellipse(x, y, 12, 18, 0, 0, 7); c.fill();
    c.fillStyle = "#909090"; c.beginPath(); c.ellipse(x, y, 4, 8.5, 0, 0, 7); c.fill();
  }, w, h);
});
/** One strawberry in its own group: tip at the group origin, calyx and stem at the top. Returns [group, body mesh]. */
function berry(g: G, s: number, seed: number): [THREE.Group, THREE.Mesh] {
  const grp = sub(g), ph = seed * 2.3;
  const skin = M("fruitBerrySkin", { map: berryTex(), bumpMap: berryBump(), bumpScale: 2.2, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }, Phys);
  const bodyMesh = add(grp, body(spline(BERRY, s), 36, 56, (a, t) => 1 + 0.045 * Math.sin(2 * a + ph) * Math.sin(Math.PI * t) + 0.025 * Math.sin(3 * a + ph * 2)), skin);
  bodyMesh.rotation.y = ph;
  const sepal = leafM("fruitBerryLeaf", 0xd8ffc0, 0.55), top = 0.935 * s;
  for (let i = 0; i < 9; i++) {
    const yaw = (i / 9) * TAU + ph, up = i % 2;
    lay(grp, blade((0.19 + hash(seed * 9 + i) * 0.06) * s, swordW(0.052 * s), up ? 0.55 : 0.15, 0.35, 8, 2), sepal, 0, top + up * 0.012 * s, 0, yaw, up ? 0.3 : -0.12, (hash(i + seed) - 0.5) * 0.5);
  }
  const st = C(grp, 0.016 * s, 0.022 * s, 0.17 * s, stemGreen(), 0.012 * s, top + 0.085 * s, 0, 8); st.rotation.z = -0.2;
  return [grp, bodyMesh];
}

// ---------- banana ----------
/** Banana along a curve: five soft ridges, radius set by `rad(t)`. u = along, v = around. */
function bananaGeo(curve: THREE.Curve<THREE.Vector3>, rad: (t: number) => number, n = 40, seg = 30) {
  const fr = curve.computeFrenetFrames(n, false), pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1, p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n; curve.getPointAt(t, p);
    const N = fr.normals[i], Bn = fr.binormals[i], r = rad(t), ridge = 0.075 * sstep(0.06, 0.26, t) * (1 - sstep(0.8, 0.98, t));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, k = r * (1 + ridge * Math.cos(5 * a)), cx = Math.cos(a) * k, cy = Math.sin(a) * k;
      pos.push(p.x + N.x * cx + Bn.x * cy, p.y + N.y * cx + Bn.y * cy, p.z + N.z * cx + Bn.z * cy); uv.push(t, j / seg);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  closeSeam(geo, n, W);
  return geo;
}
const bananaTex = () => canvasTex("fruitBananaTex", 512, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, "#6f7a1e"); gr.addColorStop(0.07, "#a9b62a"); gr.addColorStop(0.2, "#f2cf12"); gr.addColorStop(0.5, "#ffd514"); gr.addColorStop(0.9, "#f7c910");
  gr.addColorStop(0.95, "#c9a416"); gr.addColorStop(0.975, "#4a3212"); gr.addColorStop(1, "#2e1f0c");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(140,104,10,0.3)";
  for (let k = 0; k <= 5; k++) c.fillRect(w * 0.1, (k / 5) * h - 1.2, w * 0.86, 2.4); // the darker line along each ridge
  for (let i = 0; i < 46; i++) { // freckles
    c.fillStyle = "rgba(96,60,14," + (0.3 + Math.random() * 0.4) + ")";
    c.beginPath(); c.ellipse(w * (0.24 + Math.random() * 0.68), Math.random() * h, 1 + Math.random() * 3.2, 0.7 + Math.random() * 1.2, 0, 0, 7); c.fill();
  }
});

// ---------- pineapple ----------
const PN = 10, PM = 4.6; // scales round the fruit / up the fruit
/** 0 in the groove between two scales, 1 in the middle of a scale; `dc` = distance from the middle. */
function scaleAt(u: number, v: number) {
  const p = PN * u + PM * v, q = PN * u - PM * v, fp = p - Math.floor(p) - 0.5, fq = q - Math.floor(q) - 0.5;
  return { e: 1 - 2 * Math.max(Math.abs(fp), Math.abs(fq)), dc: Math.hypot(fp, fq) };
}
const pineTex = () => canvasTex("fruitPineTex", 512, 512, (c, w, h) => {
  const img = c.createImageData(w, h), d = img.data;
  const groove = [84, 54, 10], rim = [192, 112, 12], gold = [242, 166, 16], hi = [255, 212, 60], tip = [112, 66, 16], green = [120, 150, 30];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = 1 - y / h, { e, dc } = scaleAt(u, v);
    let col = e < 0.14 ? mix3(groove, rim, e / 0.14) : mix3(rim, gold, Math.min(1, (e - 0.14) / 0.35));
    col = mix3(col, hi, sstep(0.55, 0.95, e) * 0.85);
    col = mix3(col, green, sstep(0.72, 1, v) * 0.4 * (1 - e * 0.5));
    if (dc < 0.1) col = mix3(tip, col, sstep(0.045, 0.1, dc));
    const i = (y * w + x) * 4, grain = 0.94 + Math.random() * 0.12;
    d[i] = Math.min(255, col[0] * grain); d[i + 1] = Math.min(255, col[1] * grain); d[i + 2] = Math.min(255, col[2] * grain); d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
});

export const fruit: Record<string, Builder> = {
  // Ripe vine tomato: squat and glossy with soft ribs at the shoulders, a green star calyx and a stub of vine.
  tomato(g) {
    const tex = canvasTex("fruitTomatoTex", 16, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "#c2120d"); gr.addColorStop(0.5, "#de2014"); gr.addColorStop(0.84, "#e83616"); gr.addColorStop(0.95, "#e26418"); gr.addColorStop(1, "#c79a26");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    const skin = M("fruitTomatoSkin", { map: tex, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x3a0400, emissiveIntensity: 0.35 }, Phys);
    const R = 0.47, H = 0.72;
    add(g, body(round(R, H, 0.7, 0.085, 0.34), 44, 72, (a, t) => 1 + (0.045 * Math.cos(5 * a + 0.6) + 0.02 * Math.cos(3 * a + 2)) * t * t + 0.012 * Math.sin(2 * a + 1)), skin);
    const sep = leafM("fruitTomatoLeaf", 0xc8f0a8, 0.6), top = H - 0.07;
    for (let i = 0; i < 5; i++) {
      const yaw = (i / 5) * TAU + 0.4 + (hash(i) - 0.5) * 0.3;
      lay(g, blade(0.3 + hash(i + 5) * 0.06, swordW(0.052), 0.22 + hash(i + 9) * 0.3, 0.45, 10, 2), sep, 0, top, 0, yaw, 0.06 + hash(i + 2) * 0.12, (hash(i + 3) - 0.5) * 0.5);
    }
    S(g, 0.05, stemGreen(), 0, top, 0, 1, 0.6, 1, 12, 8);
    C(g, 0.02, 0.028, 0.16, stemGreen(), 0.02, top + 0.08, -0.01, 8).rotation.set(0.15, 0, -0.25);
    S(g, 0.03, stemGreen(), 0.045, top + 0.16, -0.022, 1, 0.8, 1, 10, 8); // the knuckle where it snapped off the vine
    flatten(g);
  },
  // Lemon lying on its side: pointed nipple at one end, pored yellow peel, a twig with one glossy leaf at the other.
  lemon(g) {
    const L = 0.96, R = 0.335;
    const prof = spline([[0, 0], [0.04, 0.008], [0.068, 0.04], [0.09, 0.085], [0.17, 0.15], [0.27, 0.26], [0.325, 0.4], [0.335, 0.52], [0.31, 0.66], [0.24, 0.79], [0.14, 0.885], [0.075, 0.925], [0.05, 0.95], [0, 0.96]]);
    const geo = body(prof, 48, 64, (a, t) => 1 + 0.02 * Math.sin(3 * a + 1) * Math.sin(Math.PI * t) + 0.012 * Math.sin(5 * a));
    geo.rotateZ(-Math.PI / 2); geo.translate(-L / 2, R, 0); // nipple end at -x, stem end at +x
    const grp = sub(g); grp.rotation.y = 0.42; // nipple toward the viewer's left front
    const lemon = add(grp, geo, peel("fruitLemonPeel", "#f5cd0c", "#d9a800", "#fff0a0"));
    S(grp, 0.045, stemGreen(), L / 2 - 0.012, R, 0, 0.5, 1, 1, 12, 8);
    const tw = C(grp, 0.014, 0.018, 0.13, twig(), L / 2 + 0.035, R + 0.035, 0, 8); tw.rotation.z = -0.9;
    leafAt(grp, blade(0.36, leafW(0.09), -0.35, 0.3, 12, 4), leafM("fruitCitrusLeaf", 0xb4e0a8, 0.32), L / 2 + 0.07, R + 0.07, 0, [-0.55, 0.8, 0.05], [0.25, 0.45, 0.85]);
    eyesOn(g, lemon, 0.095, [[-0.16, 0.37], [0.06, 0.37]]);
    flatten(g);
  },
  // Tangerine: squat, loose-skinned, puckered round the stem, with two glossy leaves still on.
  // A plain tangerine (gyul): squat and round with a small dip at the top. It used to be taller with a ridged crown and
  // read as a hallabong (owner, 2026-11-30).
  tangerine(g) {
    const R = 0.47, H = 0.5;
    add(g, body(round(R, H, 0.7, 0.04, 0.28), 44, 72, (a) =>
      1 + 0.018 * Math.sin(3 * a + 1) + 0.01 * Math.sin(5 * a + 2.2)), peel("fruitTangerinePeel", "#ff8408", "#e05a00", "#ffc46a"));
    const top = H - 0.04, sep = leafM("fruitCitrusLeaf", 0xb4e0a8, 0.32);
    for (let i = 0; i < 5; i++) lay(g, blade(0.06, swordW(0.02), 0.1, 0.2, 4, 2), stemGreen(), 0, top + 0.004, 0, (i / 5) * TAU, 0.05);
    C(g, 0.016, 0.02, 0.06, twig(), 0.006, top + 0.03, 0, 8).rotation.z = -0.2;
    leafAt(g, blade(0.3, leafW(0.085), -0.3, 0.3, 12, 4), sep, 0.02, top + 0.05, 0.0, [0.85, 0.4, 0.3], [0, 0.7, 0.7]); // one small leaf
    flatten(g);
  },
  // Kiwi: a fuzzy brown whole one, and a half leaning on it so the green star inside shows (a brown egg alone says nothing).
  kiwi(g) {
    const fuzzTex = tiled(canvasTex("fruitKiwiFuzz", 256, 256, (c, w, h) => {
      c.fillStyle = "#7c5a2a"; c.fillRect(0, 0, w, h);
      const cols = ["#a98648", "#573d1a", "#c4a468", "#8e6c36"];
      for (let i = 0; i < 5200; i++) {
        c.strokeStyle = cols[i % 4]; c.globalAlpha = 0.35 + Math.random() * 0.4; c.lineWidth = 0.8 + Math.random() * 0.7;
        const x = Math.random() * w, y = Math.random() * h, l = 3 + Math.random() * 7;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 4, y + l); c.stroke();
      }
      c.globalAlpha = 1;
    }), 3, 2);
    const fuzz = M("fruitKiwiSkin", { map: fuzzTex, bumpMap: fuzzTex, bumpScale: 1.2, roughness: 0.95, sheen: 1, sheenColor: 0xe0bc78, sheenRoughness: 0.45 }, Phys);
    const cutTex = canvasTex("fruitKiwiCut2", 256, 256, (c, w) => {
      const m = w / 2;
      c.fillStyle = "#6b4c22"; c.fillRect(0, 0, w, w);
      const gr = c.createRadialGradient(m, m, w * 0.08, m, m, w * 0.47);
      gr.addColorStop(0, "#cfe27a"); gr.addColorStop(0.28, "#7cc21e"); gr.addColorStop(0.75, "#4a9a10"); gr.addColorStop(0.95, "#3a7f0c"); gr.addColorStop(1, "#7d9c30");
      c.fillStyle = gr; c.beginPath(); c.arc(m, m, w * 0.47, 0, 7); c.fill();
      c.lineCap = "round";
      for (let i = 0; i < 44; i++) { // pale rays from the core
        const a = (i / 44) * TAU + Math.random() * 0.06;
        c.strokeStyle = "rgba(226,246,150,0.28)"; c.lineWidth = 1.5 + Math.random() * 2;
        c.beginPath(); c.moveTo(m + Math.cos(a) * w * 0.12, m + Math.sin(a) * w * 0.12); c.lineTo(m + Math.cos(a) * w * (0.36 + Math.random() * 0.07), m + Math.sin(a) * w * (0.36 + Math.random() * 0.07)); c.stroke();
      }
      c.fillStyle = "#f6f2cf"; c.beginPath(); c.ellipse(m, m, w * 0.095, w * 0.08, 0.4, 0, 7); c.fill();
      c.fillStyle = "#1a1208";
      for (let i = 0; i < 30; i++) { // ring of black seeds
        const a = (i / 30) * TAU + (Math.random() - 0.5) * 0.08, rr = w * (0.17 + (i % 2) * 0.045 + Math.random() * 0.015);
        c.save(); c.translate(m + Math.cos(a) * rr, m + Math.sin(a) * rr); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 9, 4.2, 0, 0, 7); c.fill(); c.restore();
      }
    });
    // whole kiwi, lying along x at the back left
    const L = 0.74, R = 0.29;
    const wg = body(round(R, L, 0.86, 0, 0.3), 36, 56, (a, t) => 1 + 0.02 * Math.sin(2 * a + 0.5) + 0.012 * Math.sin(3 * a));
    wg.rotateZ(Math.PI / 2); wg.translate(L / 2, R, 0);
    const whole = sub(g, -0.17, 0, -0.14); whole.rotation.y = 0.12;
    const wm = add(whole, wg, fuzz);
    S(whole, 0.035, mat("fruitKiwiNub", 0x3b2812, 0.9), -L / 2 + 0.006, R, 0, 0.4, 1, 1, 10, 8);
    // the half, round end down and back, cut face tipped toward the viewer
    const D = 0.36, half = sub(g, 0.3, 0, 0.2);
    const dome = add(half, body((t) => [R * Math.sin((Math.PI / 2) * t), D * (1 - Math.cos((Math.PI / 2) * t))], 20, 56), fuzz);
    const face = new THREE.CircleGeometry(R * 0.995, 56); face.rotateX(-Math.PI / 2);
    add(half, face, M("fruitKiwiFlesh", { map: cutTex, color: 0xb8c4a8, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5, specularIntensity: 0.25, emissive: 0x1c3a00, emissiveIntensity: 0.35 }, Phys), 0, D, 0);
    aim(half, 0.1, 0.38, 0.92); rest(half, dome);
    eyesOn(g, wm, 0.078, [[-0.4, 0.37], [-0.21, 0.38]]);
    flatten(g);
  },
  // Peach: velvet skin going from gold to a deep red blush, the cleft down one side, a stem and a long leaf.
  peach(g) {
    const A0 = Math.PI / 2 - 0.5; // the cleft runs down the front, a little to the right
    const tex = canvasTex("fruitPeachTex", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "#ffb01c"); gr.addColorStop(0.4, "#ff981c"); gr.addColorStop(1, "#f26a26");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 13; i++) { // blush: big soft red patches, mostly high up and on the front
        const x = w * (hash(i) * 0.55 - 0.05 + (i % 5 === 0 ? 0.5 : 0)), y = h * (0.02 + hash(i + 40) * 0.42), r = 40 + hash(i + 80) * 60;
        for (const ox of [-w, 0, w]) {
          const b = c.createRadialGradient(x + ox, y, 2, x + ox, y, r); b.addColorStop(0, "rgba(198,18,40,0.62)"); b.addColorStop(1, "rgba(198,18,40,0)");
          c.fillStyle = b; c.fillRect(x + ox - r, y - r, r * 2, r * 2);
        }
      }
      const x0 = (A0 / TAU) * w, cr = c.createLinearGradient(x0 - 10, 0, x0 + 10, 0); // shadow in the crease
      cr.addColorStop(0, "rgba(140,10,28,0)"); cr.addColorStop(0.5, "rgba(140,10,28,0.75)"); cr.addColorStop(1, "rgba(140,10,28,0)");
      c.fillStyle = cr; c.fillRect(x0 - 10, 0, 20, h * 0.94);
      for (let i = 0; i < 1700; i++) { c.fillStyle = i % 3 ? "rgba(176,22,44,0.22)" : "rgba(255,226,150,0.25)"; c.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
    });
    const skin = M("fruitPeachSkin", { map: tex, roughness: 0.85, sheen: 0.6, sheenColor: 0xffd2b4, sheenRoughness: 0.5, emissive: 0x3a1000, emissiveIntensity: 0.3 }, Phys);
    const R = 0.48, H = 0.8;
    const flesh = add(g, body(round(R, H, 0.78, 0.09, 0.3), 48, 128, (a, t) => {
      const d = Math.atan2(Math.sin(a - A0), Math.cos(a - A0)), deep = 0.35 + 0.65 * sstep(0.04, 0.6, t);
      return 1 - 0.15 * Math.exp(-((d / 0.19) ** 2)) * deep + 0.035 * Math.exp(-(((Math.abs(d) - 0.45) / 0.3) ** 2)) * deep;
    }), skin);
    const top = H - 0.08, lm = leafM("fruitPeachLeaf", 0xd0f0a0, 0.55);
    C(g, 0.022, 0.028, 0.15, twig(), 0.0, top + 0.055, 0, 8).rotation.z = 0.2;
    leafAt(g, blade(0.52, leafW(0.062), -0.4, 0.3, 14, 4), lm, -0.01, top + 0.1, 0, [-0.8, 0.42, 0.25], [0.05, 0.65, 0.75]);
    leafAt(g, blade(0.36, leafW(0.05), -0.3, 0.3, 12, 4), lm, -0.01, top + 0.1, 0, [0.7, 0.6, 0.05], [0, 0.6, 0.8]);
    eyesOn(g, flesh, 0.1, [[-0.27, 0.48], [-0.05, 0.49]]);
    flatten(g);
  },
  // A bunch of purple grapes lying on its side: wide at the stalk, tapering to the tip, with a vine leaf.
  grapes(g) {
    const grape = (key: string, color: number) => M(key, { color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.2, emissive: 0x3a0f7a, emissiveIntensity: 0.55, sheen: 0.7, sheenColor: 0xc9b6ff, sheenRoughness: 0.4 }, Phys);
    const ms = [grape("fruitGrapeA", 0x6a22b8), grape("fruitGrapeB", 0x8434cc), grape("fruitGrapeC", 0x561a9c)];
    const R = 0.118, eyes: number[][] = [];
    let k = 0;
    for (let L = 0; L < 3; L++) {
      const x0 = -0.36 + L * 0.1, x1 = 0.5 - L * 0.24, y = R * 0.97 + L * 0.168;
      for (let x = x0, row = 0; x <= x1 + 1e-6; x += 0.18, row++) {
        const f = (x - x0) / Math.max(0.01, x1 - x0), hw = (0.3 - L * 0.11) * (1 - 0.8 * f * f);
        const n = Math.max(1, Math.round((2 * hw) / 0.2) + 1);
        for (let i = 0; i < n; i++, k++) {
          const z = n === 1 ? 0 : -hw + (2 * hw * i) / (n - 1), r = R * (0.9 + hash(k) * 0.16);
          const px = x + (hash(k + 50) - 0.5) * 0.04, py = y + (r - R) + (hash(k + 90) - 0.5) * 0.03 * L, pz = z + (hash(k + 130) - 0.5) * 0.04;
          S(g, r, ms[k % 3], px, py, pz, 1, 1.08, 1, 18, 14).rotation.set(hash(k) * 0.5, 0, hash(k + 7) * 0.5);
          if (L === 1 && i === n - 1 && row < 2) eyes.push([px, py + r * 0.25, pz + r * 0.97, 0, 0.25, 0.97]);
        }
      }
    }
    const stalk = mat("fruitGrapeStalk", 0x7d6a26, 0.75);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-0.1, 0.42, 0), V3(-0.24, 0.52, 0.01), V3(-0.36, 0.64, 0.0), V3(-0.43, 0.8, -0.02)]), 12, 0.027, 8), stalk);
    const bar = C(g, 0.03, 0.03, 0.2, stalk, -0.43, 0.8, -0.02, 8); bar.rotation.set(0.3, 0, 1.25); // the T where it was cut from the vine
    // five-lobed vine leaf hanging off the stalk toward the viewer
    const LL = 0.27, pos: number[] = [], uv: number[] = [], idx: number[] = [], rings = 4, seg = 70;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
      const ph = (j / seg) * TAU - Math.PI, notch = 1 - 0.8 * Math.exp(-(((Math.PI - Math.abs(ph)) / 0.3) ** 2));
      const rr = (i / rings) * LL * (0.52 + 0.48 * Math.pow(Math.abs(Math.cos(2.5 * ph)), 0.55)) * (0.78 + 0.22 * Math.cos(ph)) * notch;
      const x = Math.cos(ph) * rr, z = Math.sin(ph) * rr;
      pos.push(x, -0.9 * rr * rr + 0.03 * Math.sin(5 * ph) * (rr / LL), z); uv.push(x / (2 * LL) + 0.5, z / (2 * LL) + 0.5);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    lg.setIndex(idx); lg.computeVertexNormals();
    const vineTex = canvasTex("fruitVineLeafTex", 128, 128, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, "#58b030"); gr.addColorStop(1, "#2a7a20");
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = "#b6e070"; c.lineCap = "round";
      for (let i = -2; i <= 2; i++) {
        const a = i * 1.2566; c.lineWidth = 3.2; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * w * 0.44, h / 2 + Math.sin(a) * h * 0.44); c.stroke();
        c.lineWidth = 1.3;
        for (const s of [-1, 1]) for (const d of [0.16, 0.27]) { c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * w * d, h / 2 + Math.sin(a) * h * d); c.lineTo(w / 2 + Math.cos(a + s * 0.45) * w * (d + 0.13), h / 2 + Math.sin(a + s * 0.45) * h * (d + 0.13)); c.stroke(); }
      }
    });
    leafAt(g, lg, M("fruitVineLeaf", { map: vineTex, roughness: 0.55, side: THREE.DoubleSide }), -0.37, 0.72, 0.0, [-0.72, -0.62, 0.3], [0.2, 0.35, 0.9]);
    if (eyes.length === 2) eyesAt(g, 0.078, eyes);
    flatten(g);
  },
  // Three strawberries tumbled together: seeds in little pits, pale shoulders, perky green caps.
  strawberries(g) {
    const [b1, m1] = berry(g, 0.76, 1); b1.position.set(0.02, 0, 0.26); aim(b1, -0.2, 0.92, -0.34); rest(b1, m1);      // big one sitting up, tipped back a little so its face looks at the viewer
    const [b2, m2] = berry(g, 0.64, 2); b2.position.set(0.44, 0, -0.1); aim(b2, 0.5, 0.75, -0.2); rest(b2, m2);    // leaning to the right behind it
    const [b3, m3] = berry(g, 0.52, 3); b3.position.set(-0.64, 0, 0.16); aim(b3, 0.8, 0.36, 0.34); rest(b3, m3);     // small one that rolled to the front left
    const c = new THREE.Box3().setFromObject(m1, true).getCenter(V3(0, 0, 0));
    eyesOn(g, m1, 0.075, [[c.x - 0.025, c.y + 0.06], [c.x + 0.145, c.y + 0.08]]); // right of the small berry so it does not hide one
    flatten(g);
  },
  // A small hand of three bananas joined at the crown: ridged, freckled, green at the stalk, brown at the tips.
  banana(g) {
    const skin = M("fruitBananaSkin", { map: bananaTex(), roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.5, emissive: 0x4a3600, emissiveIntensity: 0.3 }, Phys);
    const nub = mat("fruitBananaTip", 0x2e1f0c, 0.8);
    const hand = sub(g, -0.5, 0, 0);
    const rad = (t: number) => 0.036 + 0.072 * sstep(0.07, 0.24, t) * (1 - sstep(0.8, 0.975, t) * 0.78) + 0.008 * Math.sin(Math.PI * t);
    let front: THREE.Mesh | null = null, fc: THREE.Curve<THREE.Vector3> | null = null;
    // [yaw, lean, pitch, length]
    [[-0.38, 0.24, -0.02, 1], [0.0, 0.0, 0.1, 1.04], [0.37, -0.22, 0.2, 0.96]].forEach(([yaw, lean, pitch, len], i) => {
      const curve = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0.1, -0.13, 0), V3(0.3, -0.3, 0), V3(0.58, -0.365, 0), V3(0.85, -0.28, 0), V3(1.03, -0.1, 0)].map((p) => p.multiplyScalar(len)));
      const b = add(hand, bananaGeo(curve, rad), skin); b.rotation.set(lean, yaw, pitch, "YZX");
      const end = curve.getPointAt(1); S(b, 0.03, nub, end.x, end.y, end.z, 1, 1, 1, 10, 8);
      if (i === 0) { front = b; fc = curve; }
    });
    S(hand, 0.07, mat("fruitBananaCrown", 0x6a5a1c, 0.8), -0.01, 0.01, 0, 1.0, 1.25, 1.5, 14, 10).rotation.z = 0.6;
    C(hand, 0.04, 0.052, 0.1, mat("fruitBananaCrown", 0x6a5a1c, 0.8), -0.055, 0.075, 0, 10).rotation.z = 0.65;
    C(hand, 0.038, 0.038, 0.012, nub, -0.087, 0.117, 0, 10).rotation.z = 0.65;
    hand.rotation.y = 0.1; rest(hand);
    if (front && fc) {
      const fm = front as THREE.Mesh, cv = fc as THREE.Curve<THREE.Vector3>;
      const spots = [0.44, 0.61].map((t) => { const p = g.worldToLocal(fm.localToWorld(cv.getPointAt(t))); return [p.x, p.y + 0.012]; });
      eyesOn(g, fm, 0.075, spots);
    }
    flatten(g);
  },
  // Coconut: a hairy brown ball tipped over so its three dark "eyes" show, with a tuft of husk fibre.
  coconut(g) {
    const streaks = (c: CanvasRenderingContext2D, w: number, h: number, n: number, cols: string[], wide: number, alpha: number, len = 60) => {
      c.lineCap = "round";
      for (let i = 0; i < n; i++) {
        c.strokeStyle = cols[i % cols.length]; c.globalAlpha = Math.min(1, alpha * (0.6 + Math.random() * 0.4)); c.lineWidth = wide * (0.6 + Math.random() * 0.9);
        const x = Math.random() * w, y = Math.random() * h, l = len * (0.3 + Math.random());
        for (const ox of [-w, 0, w]) { c.beginPath(); c.moveTo(x + ox, y); c.quadraticCurveTo(x + ox + (Math.random() - 0.5) * 10, y + l / 2, x + ox + (Math.random() - 0.5) * 12, y + l); c.stroke(); }
      }
      c.globalAlpha = 1;
    };
    /** Fade toward the stem end (top of the canvas): the bald cap round the three pores. */
    const cap = (c: CanvasRenderingContext2D, w: number, h: number, rgb: string, reach: number) => {
      const top = c.createLinearGradient(0, 0, 0, h * reach); top.addColorStop(0, "rgba(" + rgb + ",1)"); top.addColorStop(0.65, "rgba(" + rgb + ",0.9)"); top.addColorStop(1, "rgba(" + rgb + ",0)");
      c.fillStyle = top; c.fillRect(0, 0, w, h * reach);
    };
    const shellTex = canvasTex("fruitCocoTex", 512, 256, (c, w, h) => {
      c.fillStyle = "#6e4420"; c.fillRect(0, 0, w, h);
      streaks(c, w, h, 2400, ["#4a2810", "#8f6030", "#a87a44", "#38200c", "#7c5028"], 1.5, 0.55);
      cap(c, w, h, "104,64,30", 0.25);
    });
    const bumpTex = canvasTex("fruitCocoBump", 512, 256, (c, w, h) => { c.fillStyle = "#777"; c.fillRect(0, 0, w, h); streaks(c, w, h, 2200, ["#222", "#ddd", "#444", "#eee"], 1.8, 0.7); cap(c, w, h, "119,119,119", 0.22); });
    const hairTex = canvasTex("fruitCocoHair", 512, 256, (c, w, h) => { c.fillStyle = "#000"; c.fillRect(0, 0, w, h); streaks(c, w, h, 420, ["#fff"], 2.4, 2, 90); cap(c, w, h, "0,0,0", 0.24); });
    const R = 0.455, H = 0.95;
    const prof = round(R, H, 0.9, 0, 0.3), lump = (a: number, t: number) => 1 + 0.022 * Math.cos(3 * a + 0.5) * (0.4 + 0.6 * t) + 0.012 * Math.sin(2 * a + 1);
    const nut = sub(g, 0, 0, 0); // origin = the middle of the nut
    const shell = add(nut, body(prof, 40, 72, lump), M("fruitCocoShell", { map: shellTex, bumpMap: bumpTex, bumpScale: 2.5, roughness: 0.9 }), 0, -H / 2, 0);
    // loose husk fibres: a second skin just off the shell, cut out into strands
    add(nut, body((t) => { const [r, y] = prof(t); return [r * 1.035, (y - H / 2) * 1.03 + H / 2]; }, 28, 56, lump),
      M("fruitCocoFibre", { color: 0xa87a44, alphaMap: hairTex, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide }), 0, -H / 2, 0);
    const pore = mat("fruitCocoPore", 0x1c0f07, 0.6);
    for (let i = 0; i < 3; i++) { // the three germination pores at the stem end
      const az = i * (TAU / 3) + 0.4, [r, y] = prof(1 - 0.33 / Math.PI), p = V3(Math.cos(az) * r, y - H / 2, Math.sin(az) * r);
      const m = S(nut, 0.074, pore, p.x, p.y, p.z, 1.12, 0.4, 0.95, 14, 10);
      m.quaternion.setFromUnitVectors(V3(0, 1, 0), p.normalize()); m.rotateY(az);
    }
    const fibre = M("fruitCocoTuft", { color: 0xb88a50, roughness: 1, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) lay(nut, blade(0.07 + hash(i) * 0.06, swordW(0.012), (hash(i + 4) - 0.3) * 0.8, 0.2, 5, 2), fibre, 0, H / 2 - 0.01, 0, i * 0.9 + hash(i) * 0.5, 0.6 + hash(i + 2) * 0.8, hash(i) * 3);
    aim(nut, 0.4, 0.62, 0.68); nut.position.y = H / 2; rest(nut, shell);
    eyesOn(g, shell, 0.1, [[-0.19, 0.4], [0.04, 0.38]]);
    flatten(g);
  },
  // Finale: a whole pineapple standing tall. Golden scales in spirals, each with a brown tip, under a big spiky crown.
  pineapple(g) {
    const prof = spline([[0, 0], [0.16, 0.004], [0.27, 0.045], [0.345, 0.17], [0.385, 0.34], [0.385, 0.5], [0.345, 0.64], [0.26, 0.74], [0.13, 0.785], [0, 0.79]]);
    const skin = M("fruitPineSkin", { map: pineTex(), roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, emissive: 0x3a2200, emissiveIntensity: 0.35 }, Phys);
    const bodyMesh = add(g, body(prof, 84, 130, (a, t) => {
      const { e, dc } = scaleAt(a / TAU, t);
      return 1 + 0.085 * Math.pow(Math.max(0, e), 0.55) + 0.03 * Math.exp(-((dc / 0.1) ** 2));
    }), skin);
    const crownTex = canvasTex("fruitCrownTex", 128, 32, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#7d9a2e"); gr.addColorStop(0.3, "#2f8a3a"); gr.addColorStop(1, "#1f6e3a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(170,220,120,0.6)"; c.fillRect(0, 0, w, 3); c.fillRect(0, h - 3, w, 3);
      c.fillStyle = "rgba(20,70,30,0.35)"; c.fillRect(0, h / 2 - 2, w, 4);
    });
    const crown = M("fruitCrownLeaf", { map: crownTex, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x0a2a10, emissiveIntensity: 0.4 });
    // [count, length, pitch, curl, ring radius, y]
    [[9, 0.25, 0.3, -0.6, 0.12, 0.715], [8, 0.33, 0.72, -0.45, 0.09, 0.74], [7, 0.39, 1.02, -0.3, 0.06, 0.76], [5, 0.42, 1.28, -0.16, 0.035, 0.775], [3, 0.4, 1.47, -0.06, 0.012, 0.78]]
      .forEach(([n, len, pitch, curl, rr, y], k) => {
        for (let i = 0; i < n; i++) {
          const yaw = (i / n) * TAU + k * 0.55 + (hash(k * 10 + i) - 0.5) * 0.3, L = len * (0.88 + hash(k * 20 + i) * 0.24);
          lay(g, blade(L, swordW(0.058 - k * 0.005), curl, 0.45, 10, 2), crown, Math.cos(yaw) * rr, y, -Math.sin(yaw) * rr, yaw, pitch + (hash(i + k * 7) - 0.5) * 0.22, (hash(i * 3 + k) - 0.5) * 0.35);
        }
      });
    eyesOn(g, bodyMesh, 0.105, [[-0.115, 0.44], [0.115, 0.44]]);
    flatten(g);
  },
};
