// Zone 28: Greenhouse. Pots crack, plants squash.
// Clay pots are turned from a lathe profile; plants are real leaf blades, petals and lumpy foliage puffs.
// Every surface has a code-drawn texture or vertex colour. Each builder ends with flatten() (see below).
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, glassShell, taper, planarUV, eyesAt, canvasTex, dustTex, type Builder, type G } from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
type Geo = THREE.BufferGeometry;
type Curve = THREE.Curve<THREE.Vector3>;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Move a loose geometry into place (scale, rotate, then translate) before it is merged with others. */
function place<T extends Geo>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s)));
  return geo;
}
/** Put a piece built along +x (leaf, petal) at a point: its tip toward `tip`, its upper face toward `up`. */
function aimGeo<T extends Geo>(geo: T, x: number, y: number, z: number, tip: number[], up: number[] = [0, 1, 0]): T {
  const X = V3(tip[0], tip[1], tip[2]).normalize(), Z = V3(0, 0, 0).crossVectors(X, V3(up[0], up[1], up[2])).normalize(), Y = V3(0, 0, 0).crossVectors(Z, X);
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(x, y, z));
  return geo;
}
/** Turn a piece built along +y (a flower facing up, a spine) so +y points along `dir`, then move it. */
function aimY<T extends Geo>(geo: T, x: number, y: number, z: number, dir: number[]): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromUnitVectors(UP, V3(dir[0], dir[1], dir[2]).normalize()), V3(1, 1, 1)));
  return geo;
}
/** Many small pieces drawn as one mesh. */
const merged = (g: G, list: Geo[], m: THREE.Material) => add(g, mergeGeometries(list), m);
const latheGeo = (pts: number[][], seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** Make the normals match along the seam of a grid (rows x W vertices), so no line shows where the surface closes. */
function closeSeam(geo: Geo, rows: number, W: number) {
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) {
    const a = i * W, b = a + W - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
}
const path = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
const line = (a: number[], b: number[]) => new THREE.LineCurve3(V3(a[0], a[1], a[2]), V3(b[0], b[1], b[2]));
/** Rounded end(s) for a tube radius: 1 along the tube, falling to 0 over the last `e` of its length. */
const capEnd = (t: number, e: number) => { const d = 1 - t; return d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2)); };
const capBoth = (t: number, e: number) => { const d = Math.min(t, 1 - t); return d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2)); };
/**
 * Tube along a curve: radius `rad(t)` along it, `mod(angle, t)` round it (ribs, flat straps). u = along, v = around.
 * `at(t, angle)` gives a point on the skin and the outward direction there (for spines).
 */
function tubeEx(curve: Curve, rad: (t: number) => number, n = 32, seg = 14, mod?: (a: number, t: number) => number) {
  const fr = curve.computeFrenetFrames(n, false), pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1, p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n; curve.getPointAt(t, p);
    const N = fr.normals[i], B = fr.binormals[i], r = Math.max(0.0005, rad(t));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, k = r * (mod ? mod(a, t) : 1), cx = Math.cos(a) * k, cy = Math.sin(a) * k;
      pos.push(p.x + N.x * cx + B.x * cy, p.y + N.y * cx + B.y * cy, p.z + N.z * cx + B.z * cy); uv.push(t, j / seg);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  closeSeam(geo, n, W);
  const at = (t: number, a: number): [THREE.Vector3, THREE.Vector3] => {
    const i = Math.round(clamp01(t) * n), q = curve.getPointAt(i / n), N = fr.normals[i], B = fr.binormals[i];
    const d = V3(N.x * Math.cos(a) + B.x * Math.sin(a), N.y * Math.cos(a) + B.y * Math.sin(a), N.z * Math.cos(a) + B.z * Math.sin(a));
    return [q.addScaledVector(d, Math.max(0.0005, rad(i / n)) * (mod ? mod(a, i / n) : 1)), d];
  };
  return { geo, at };
}
const tube = (curve: Curve, rad: (t: number) => number, n = 32, seg = 14, mod?: (a: number, t: number) => number) => tubeEx(curve, rad, n, seg, mod).geo;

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
const swordW = (w: number) => (t: number) => w * (0.4 + 0.6 * Math.min(1, t * 5)) * Math.pow(1 - t, 0.7); // sepal, grass blade

/** Lumpy ball (foliage puff, moss, pebble) with smooth normals; `sy` flattens it. No uv: colour it with paint(). */
function lump(r: number, seed: number, amp = 0.1, freq = 4, sy = 1, detail = 3) {
  let geo: Geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute("uv"); geo.deleteAttribute("normal");
  geo = mergeVertices(geo, 1e-4);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.7, b = seed * 2.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 1 + amp * Math.sin(freq * x + a) * Math.sin(freq * y + b) * Math.sin(freq * z + a * 0.6)
      + amp * 0.5 * Math.sin(2.3 * freq * x + b) * Math.sin(2.6 * freq * y + a) * Math.sin(2.1 * freq * z + b);
    pos.setXYZ(i, x * r * k, y * r * k * sy, z * r * k);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Vertex colours from `lo` (underneath, in the hollows) to `hi` (on top, in the light), with a little mottling. */
function paint<T extends Geo>(geo: T, lo: number, hi: number, seed = 0): T {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, pos = geo.attributes.position, nor = geo.attributes.normal, A = new THREE.Color(lo), B = new THREE.Color(hi), c = new THREE.Color();
  const arr = new Float32Array(pos.count * 3), h = bb.max.y - bb.min.y || 1;
  for (let i = 0; i < pos.count; i++) {
    const t = ((pos.getY(i) - bb.min.y) / h) * 0.55 + (nor.getY(i) * 0.5 + 0.5) * 0.45 + (hash(i * 3.1 + seed) - 0.5) * 0.16;
    c.copy(A).lerp(B, clamp01(t)); arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part counts as its whole turned box:
 * the press would stop in thin air above a leaning flower. After this the measured outline is the real one.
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
/** Settle a tilted piece on the plate: lift `grp` so its lowest point is at y = 0. */
function rest(grp: THREE.Object3D) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(grp, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** Googly eye spots given in the space of a turned / scaled part `src`: [x, y, z, nx, ny, nz] each. */
function eyesVia(g: THREE.Group, src: THREE.Object3D, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  const m = new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(src.matrixWorld);
  eyesAt(g, r, pts.map((q) => {
    const p = V3(q[0], q[1], q[2]).applyMatrix4(m), n = V3(q[3], q[4], q[5]).transformDirection(m);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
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

// ---------- shared looks ----------
const terra = () => {
  const tex = canvasTex("plantsTerraTex", 256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#b04c26"); gr.addColorStop(0.6, "#c75f32"); gr.addColorStop(1, "#d56c38");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { c.globalAlpha = 0.13; c.fillStyle = i % 2 ? "#8a3a1c" : "#ec9866"; c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2.5); } // throwing rings
    for (let i = 0; i < 1500; i++) { c.globalAlpha = 0.25 + Math.random() * 0.3; c.fillStyle = i % 3 ? "#9a4420" : "#f0a274"; const s = 0.7 + Math.random() * 1.6; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
    for (let i = 0; i < 9; i++) { // pale mineral bloom, the way old clay pots go
      const x = Math.random() * w, y = h * (0.45 + Math.random() * 0.5), r = 14 + Math.random() * 26, d = c.createRadialGradient(x, y, 1, x, y, r);
      d.addColorStop(0, "rgba(255,226,196,0.2)"); d.addColorStop(1, "rgba(255,226,196,0)");
      c.globalAlpha = 1; c.fillStyle = d; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
  });
  return M("plantsTerra", { map: tex, bumpMap: tex, bumpScale: 0.5, roughness: 0.82 });
};
const soilM = () => { const t = dustTex("plantsSoilTex", "#40281a", ["#24150c", "#6b4a2e", "#8a6a48"], 2600); return M("plantsSoil", { map: t, bumpMap: t, bumpScale: 1.5, roughness: 1 }); };
/** Loose stones: gravel on a cactus pot, the drainage layer of a terrarium. */
const pebbleM = (key: string, base: string, cols: string[]) => {
  const t = canvasTex(key + "Tex", 256, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      c.fillStyle = cols[i % cols.length]; c.beginPath();
      c.ellipse(Math.random() * w, Math.random() * h, 4 + Math.random() * 6, 3 + Math.random() * 4, Math.random() * 3, 0, 7); c.fill();
    }
  });
  return M(key, { map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.8 });
};
const leafTex = () => canvasTex("plantsLeafTex", 128, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#1f6a1c"); gr.addColorStop(0.5, "#3da62c"); gr.addColorStop(1, "#1f6a1c");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#a9dc6c"; c.lineCap = "round"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
  c.lineWidth = 1.3; c.globalAlpha = 0.75;
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(i * 14 + 2, h / 2); c.lineTo(i * 14 + 20, h / 2 + s * h * 0.48); c.stroke(); }
  c.globalAlpha = 1;
});
/** Leaf with a midrib and veins; `tint` shifts the green. */
const leafM = (key = "plantsLeaf", tint = 0xffffff, roughness = 0.5) =>
  M(key, { map: leafTex(), color: tint, roughness, side: THREE.DoubleSide, emissive: 0x0c2e08, emissiveIntensity: 0.45 });
const stemM = () => mat("plantsStem", 0x3f9a2a, 0.6, 0, { emissive: 0x0c2e08, emissiveIntensity: 0.4 });
/** Foliage / moss puffs coloured per vertex by paint(). */
const foliageM = () => M("plantsFoliage", { vertexColors: true, roughness: 0.78, emissive: 0x0c2a08, emissiveIntensity: 0.3 });
const stoneM = () => M("plantsStone", { vertexColors: true, roughness: 0.85 });

/** Flower pot outline: tapered wall, a thick rim band, hollow down to the soil line. Bottom at y = 0. */
function potProfile(rt: number, rb: number, h: number, rimH: number, rimOut: number, wall = 0.035, drop = 0.07): number[][] {
  const yr = h - rimH, rw = rt - rimOut;
  return [[0, 0], [rb - 0.02, 0], [rb, 0.016], [rw, yr - 0.008], [rw + 0.006, yr], [rt - 0.006, yr], [rt, yr + 0.012], [rt, h - 0.016], [rt - 0.014, h],
    [rt - wall + 0.01, h], [rt - wall, h - 0.014], [rt - wall - 0.006, h - drop], [0, h - drop]];
}
/** Slightly mounded soil (or gravel) surface inside a pot. */
const soilTop = (g: G, r: number, y: number, m: THREE.Material) => lathe(g, [[r, y - 0.012], [r * 0.9, y + 0.004], [r * 0.5, y + 0.02], [0, y + 0.026]], m, 32);

/** Daisy facing +y: `n` rounded petals from r0 out to R, cupped upward by `cup`. */
function daisyGeo(R: number, r0: number, n: number, wide: number, cup: number, turn = 0) {
  const parts: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const L = (R - r0) * (0.92 + hash(turn * 7 + i) * 0.14), p = new THREE.SphereGeometry(1, 10, 6);
    p.scale(L / 2, R * 0.07, wide); p.translate(L / 2, 0, 0); p.rotateZ(cup); p.translate(r0, 0, 0); p.rotateY((i / n) * TAU + turn);
    parts.push(p);
  }
  return mergeGeometries(parts);
}

/** One fat succulent leaf along +x: spoon-shaped, flat on top, keeled underneath, with a little point. u = along. */
function fatLeaf(len: number, wid: number, thick: number) {
  const geo = new THREE.SphereGeometry(1, 12, 8); geo.rotateZ(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = clamp01((pos.getX(i) + 1) / 2), y = pos.getY(i), z = pos.getZ(i), rho = Math.hypot(y, z) || 1;
    const w = 0.3 * (1 - u) * (1 - u) * Math.min(1, u * 8) + Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 1.5))), 0.7);
    pos.setXYZ(i, u * len, (y / rho) * thick * w * (y > 0 ? 0.4 : 1) + 0.2 * len * u * u, (z / rho) * wid * w);
    uv.setXY(i, u, 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Echeveria rosette: leaves on a sunflower spiral, upright in the heart and lying open at the rim. Radius about 0.38 s. */
function rosetteGeo(N: number, s: number) {
  const parts: Geo[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), a = i * 2.39996, el = lerp(1.4, 0.2, Math.pow(t, 0.8)), len = lerp(0.07, 0.31, Math.pow(t, 0.9)) * s;
    const rb = (0.012 + 0.06 * t) * s, c = Math.cos(el), sn = Math.sin(el);
    parts.push(aimGeo(fatLeaf(len, len * 0.37, len * 0.16), Math.cos(a) * rb, (0.09 * (1 - t)) * s, Math.sin(a) * rb,
      [Math.cos(a) * c, sn, Math.sin(a) * c], [-Math.cos(a) * sn, c, -Math.sin(a) * sn]));
  }
  return mergeGeometries(parts);
}
const succulentM = () => {
  const tex = canvasTex("plantsSuccTex", 128, 8, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#156a4c"); gr.addColorStop(0.35, "#259468"); gr.addColorStop(0.72, "#45bd88"); gr.addColorStop(0.85, "#7fd28a"); gr.addColorStop(0.93, "#ff5f86"); gr.addColorStop(1, "#e0245f");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return M("plantsSucc", { map: tex, roughness: 0.5, sheen: 0.3, sheenColor: 0xd8fff0, sheenRoughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05 }, Phys);
};

// cactus skin: light rib crests, dark grooves, a cream areole every so often along each crest
const cactusM = (ribs: number) => {
  const tex = canvasTex("plantsCactusTex" + ribs, 256, 256, (c, w, h) => {
    c.fillStyle = "#2c9a45"; c.fillRect(0, 0, w, h);
    const half = h / ribs / 2;
    for (let k = 0; k <= ribs; k++) {
      const y = (k / ribs) * h, gr = c.createLinearGradient(0, y - half, 0, y + half);
      gr.addColorStop(0, "#14642f"); gr.addColorStop(0.5, "#5fd058"); gr.addColorStop(1, "#14642f");
      c.fillStyle = gr; c.fillRect(0, y - half, w, half * 2);
    }
    for (let k = 0; k <= ribs; k++) for (let x = 19.2; x < w; x += 32) {
      c.fillStyle = "#fff4c2"; c.beginPath(); c.arc(x, (k / ribs) * h, 3.4, 0, 7); c.fill();
    }
  });
  return M("plantsCactus" + ribs, { map: tex, roughness: 0.55, emissive: 0x0a3a14, emissiveIntensity: 0.4 });
};

// seed packets
type Art = { key: string; bg: string; band: string; name: string; word: boolean; draw: (c: CanvasRenderingContext2D) => void };
const ART: Record<string, Art> = {
  carrot: { key: "Carrot", bg: "#e06000", band: "#9c3600", name: "CARROT", word: false, draw: (c) => {
    c.rotate(0.62);
    c.strokeStyle = "#2f9e3a"; c.lineWidth = 8; c.lineCap = "round";
    for (const a of [-0.6, 0, 0.6]) { c.beginPath(); c.moveTo(0, -36); c.quadraticCurveTo(a * 30, -54, a * 46, -72); c.stroke(); }
    c.fillStyle = "#ff7410"; c.beginPath(); c.moveTo(-24, -36); c.quadraticCurveTo(0, -50, 24, -36); c.lineTo(4, 62); c.quadraticCurveTo(0, 67, -4, 62); c.closePath(); c.fill();
    c.strokeStyle = "#c94f00"; c.lineWidth = 3.5;
    for (const [y, x0, x1] of [[-16, -16, 2], [6, 0, 13], [28, -9, 2]]) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); }
  } },
  tomato: { key: "Tomato", bg: "#cc1f18", band: "#861010", name: "TOMATO", word: true, draw: (c) => {
    c.fillStyle = "#e3231a"; c.beginPath(); c.ellipse(0, 8, 54, 48, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,0.45)"; c.beginPath(); c.ellipse(-22, -10, 12, 8, -0.6, 0, 7); c.fill();
    c.fillStyle = "#2f9e3a"; c.beginPath();
    for (let i = 0; i <= 10; i++) { const r = i % 2 ? 9 : 30, a = (i / 10) * TAU - Math.PI / 2; if (i) c.lineTo(Math.cos(a) * r, -34 + Math.sin(a) * r * 0.6); else c.moveTo(Math.cos(a) * r, -34 + Math.sin(a) * r * 0.6); }
    c.fill();
  } },
  flower: { key: "Flower", bg: "#1668c8", band: "#0c4288", name: "FLOWER", word: true, draw: (c) => {
    c.fillStyle = "#ffc814";
    for (let i = 0; i < 12; i++) { c.save(); c.rotate((i / 12) * TAU); c.beginPath(); c.ellipse(0, -40, 11, 24, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = "#5a3210"; c.beginPath(); c.arc(0, 0, 24, 0, 7); c.fill();
    c.fillStyle = "#8a5a22"; for (let i = 0; i < 26; i++) { const r = Math.sqrt(i / 26) * 20, a = i * 2.4; c.fillRect(Math.cos(a) * r - 1.5, Math.sin(a) * r - 1.5, 3, 3); }
  } },
  pea: { key: "Pea", bg: "#249038", band: "#125c1e", name: "PEAS", word: true, draw: (c) => {
    c.rotate(-0.5);
    c.fillStyle = "#3fae3a"; c.beginPath(); c.ellipse(0, 0, 68, 24, 0, 0, 7); c.fill();
    c.fillStyle = "#9be05a"; for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(i * 24, 0, 11.5, 0, 7); c.fill(); }
  } },
};
function packetMats(a: Art) {
  const front = canvasTex("plantsPacket2" + a.key, 256, 344, (c, w, h) => {
    c.fillStyle = a.bg; c.fillRect(0, 0, w, h);
    c.fillStyle = a.band; c.fillRect(0, 0, w, 54); c.fillRect(0, h - 12, w, 12);
    c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(0, 54, w, 4); c.fillRect(0, 14, w, 2); // the folded-over flap
    c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 30px sans-serif"; c.fillText(a.name, w / 2, 36);
    if (a.word) { c.font = "bold 44px sans-serif"; c.fillStyle = "rgba(255,255,255,0.92)"; c.fillText("SEEDS", w / 2, 106); }
    c.fillStyle = "#fff6e2"; c.beginPath(); c.ellipse(w / 2, 238, 104, 84, 0, 0, 7); c.fill();
    c.save(); c.translate(w / 2, 238); a.draw(c); c.restore();
    c.globalAlpha = 0.1; for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? "#000" : "#fff"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } c.globalAlpha = 1; // paper grain
  });
  const back = canvasTex("plantsPacketBack", 128, 172, (c, w, h) => {
    c.fillStyle = "#efe0c0"; c.fillRect(0, 0, w, h); c.fillStyle = "#9a8a6c";
    for (let i = 0; i < 9; i++) c.fillRect(14, 30 + i * 13, w - 28 - (i % 3) * 18, 4);
  });
  const paper = mat("plantsPacketEdge", 0xefe0c0, 0.85);
  return [paper, paper, paper, paper, M("plantsPacketF" + a.key, { map: front, roughness: 0.78 }), M("plantsPacketB", { map: back, roughness: 0.85 })];
}
/** Paper packet with seeds inside: plump in the middle, pinched flat along its edges. Bottom edge at y = 0. */
function packetGeo(w: number, h: number, d: number) {
  const geo = new THREE.BoxGeometry(w, h, d, 8, 10, 1), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, Math.cos((Math.PI * pos.getX(i)) / w)) * Math.max(0, Math.cos((Math.PI * pos.getY(i)) / h));
    pos.setZ(i, pos.getZ(i) * (0.25 + 0.75 * Math.pow(k, 0.45)));
  }
  geo.translate(0, h / 2, 0); geo.computeVertexNormals();
  return geo;
}

// bird house
const plankTex = () => {
  const t = canvasTex("plantsPlankTex", 256, 256, (c, w, h) => {
    c.fillStyle = "#e3a352"; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 5; k++) { c.globalAlpha = 0.16; c.fillStyle = k % 2 ? "#c07a2c" : "#f6c684"; c.fillRect((k / 5) * w, 0, w / 5, h); }
    c.globalAlpha = 0.4; c.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) { c.strokeStyle = i % 2 ? "#b06f28" : "#f2c488"; const x = Math.random() * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 5, h * 0.3, x - 5, h * 0.6, x + 2, h); c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = "#8a5220";
    for (let k = 0; k <= 5; k++) c.fillRect((k / 5) * w - 2, 0, 4, h); // gaps between the boards
    c.fillStyle = "#5c3a1a"; for (let k = 0; k < 5; k++) for (const y of [16, h - 16]) { c.beginPath(); c.arc((k + 0.5) * (w / 5), y, 3.5, 0, 7); c.fill(); } // nail heads
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const shingleTex = () => canvasTex("plantsShingleTex", 256, 256, (c, w, h) => {
  const reds = ["#d9281c", "#c41f16", "#e63a26", "#cf2a1a"];
  for (let r = 0; r < 4; r++) for (let k = -1; k < 6; k++) { // rows run across the canvas, joints staggered row to row
    c.fillStyle = reds[(r * 3 + k + 7) % 4]; c.fillRect(r * 64, (k + (r % 2) * 0.5) * 51.2, 64, 51.2);
  }
  c.fillStyle = "rgba(90,8,4,0.75)";
  for (let r = 0; r <= 4; r++) c.fillRect(r * 64 - 3, 0, 6, h);
  for (let r = 0; r < 4; r++) for (let k = -1; k < 6; k++) c.fillRect(r * 64, (k + (r % 2) * 0.5) * 51.2 - 1.5, 64, 3);
});

// bonsai
const barkM = () => {
  const t = canvasTex("plantsBarkTex", 256, 128, (c, w, h) => {
    c.fillStyle = "#7c4a24"; c.fillRect(0, 0, w, h); c.lineCap = "round";
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = i % 3 ? "#4a2a12" : "#a8733e"; c.globalAlpha = 0.5 + Math.random() * 0.4; c.lineWidth = 1 + Math.random() * 3;
      const y = Math.random() * h, x = Math.random() * w, l = 30 + Math.random() * 90;
      c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l * 0.3, y + 5, x + l * 0.6, y - 5, x + l, y + 2); c.stroke();
    }
    c.globalAlpha = 1;
  });
  return M("plantsBark", { map: t, bumpMap: t, bumpScale: 2, roughness: 0.9 });
};
const glazeM = () => {
  const t = canvasTex("plantsGlazeTex", 256, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#3f7fe8"); gr.addColorStop(0.35, "#2350c4"); gr.addColorStop(1, "#18379a");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { // glaze that ran down from the rim before it set
      const x = Math.random() * w, l = 14 + Math.random() * 46, d = c.createLinearGradient(0, 0, 0, l);
      d.addColorStop(0, "rgba(120,190,255,0.75)"); d.addColorStop(1, "rgba(120,190,255,0)");
      c.fillStyle = d; c.fillRect(x, 0, 5 + Math.random() * 10, l);
    }
  });
  return M("plantsGlaze", { map: t, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x0a1a5a, emissiveIntensity: 0.45 }, Phys);
};

export const plants: Record<string, Builder> = {
  // Classic clay pot with three gerbera daisies (pink, violet, orange) over a ruff of leaves that spill past the rim.
  flowerpot(g) {
    const H = 0.5, RT = 0.37, y0 = H - 0.07;
    lathe(g, potProfile(RT, 0.25, H, 0.11, 0.035), terra(), 56);
    soilTop(g, RT - 0.045, y0, soilM());
    const leaves: Geo[] = [];
    for (let i = 0; i < 10; i++) {
      const yaw = (i / 10) * TAU + 0.3 + (hash(i) - 0.5) * 0.35, low = i % 2 === 1;
      const len = low ? 0.42 + hash(i + 3) * 0.08 : 0.32 + hash(i + 5) * 0.1, el = low ? 0.55 : 1.0 + (hash(i + 7) - 0.5) * 0.3, c = Math.cos(el);
      leaves.push(aimGeo(blade(len, leafW(low ? 0.1 : 0.085), low ? -0.34 : -0.22, 0.3, 10, 4), Math.cos(yaw) * 0.1, y0 + 0.02, Math.sin(yaw) * 0.1, [Math.cos(yaw) * c, Math.sin(el), Math.sin(yaw) * c]));
    }
    merged(g, leaves, leafM());
    const flowers: [number[], number[], number, number, number][] = [ // head, facing, size, petal colour, turn
      [[0.03, 0.96, 0.12], [0.06, 0.5, 0.86], 0.2, 0xff2f86, 1],
      [[-0.27, 0.8, 0.16], [-0.4, 0.42, 0.82], 0.17, 0x8b3dff, 2],
      [[0.28, 0.75, 0.14], [0.42, 0.4, 0.81], 0.165, 0xff5a1f, 3],
    ];
    const stems: Geo[] = [], centres: Geo[] = [], cups: Geo[] = [];
    flowers.forEach(([p, f, R, colr, turn], i) => {
      const n = V3(f[0], f[1], f[2]).normalize(), bk = (d: number) => [p[0] - n.x * d, p[1] - n.y * d, p[2] - n.z * d];
      stems.push(tube(path([[p[0] * 0.25, y0, 0], [p[0] * 0.5, lerp(y0, p[1], 0.55), p[2] * 0.2], bk(0.14), bk(0.03)]), () => 0.021, 20, 8));
      const petals = mergeGeometries([daisyGeo(R, R * 0.2, 11, R * 0.17, 0.1, turn), place(daisyGeo(R * 0.8, R * 0.2, 11, R * 0.15, 0.3, turn + 0.29), 0, 0.012, 0)]);
      add(g, aimY(petals, p[0], p[1], p[2], f), mat("plantsPetal" + i, colr, 0.5, 0, { emissive: colr, emissiveIntensity: 0.16 }));
      const ctr = new THREE.SphereGeometry(1, 20, 12); ctr.scale(R * 0.3, R * 0.2, R * 0.3); ctr.translate(0, R * 0.08, 0);
      centres.push(aimY(ctr, p[0], p[1], p[2], f));
      const cup = new THREE.SphereGeometry(1, 14, 10); cup.scale(R * 0.3, R * 0.22, R * 0.3); cup.translate(0, -R * 0.1, 0);
      cups.push(aimY(cup, p[0], p[1], p[2], f));
    });
    merged(g, [...stems, ...cups], stemM());
    const pollen = dustTex("plantsPollenTex", "#ffc21a", ["#e08a00", "#fff0a0"], 1400);
    merged(g, centres, M("plantsPollen", { map: pollen, bumpMap: pollen, bumpScale: 1, roughness: 0.8, emissive: 0x6a4200, emissiveIntensity: 0.4 }));
    eyesAt(g, 0.085, [[-0.105, 0.235, 0.283, -0.35, -0.12, 0.93], [0.105, 0.235, 0.283, 0.35, -0.12, 0.93]]);
    flatten(g);
  },
  // Saguaro in a yellow glazed pot: ribbed column, two raised arms, prickles along every rib, a pink bloom on top.
  cactus(g) {
    const H = 0.3, RT = 0.28;
    lathe(g, potProfile(RT, 0.2, H, 0.075, 0.025, 0.032, 0.05), gloss("plantsPotYellow", 0xffae0c, 0.28, { emissive: 0x5a3200, emissiveIntensity: 0.35 }), 56);
    soilTop(g, RT - 0.04, H - 0.05, pebbleM("plantsGravel", "#b89a72", ["#d9c4a0", "#8f7652", "#efe2c8", "#a88a62"]));
    const spines: Geo[] = [];
    const limb = (curve: Curve, R: number, ribs: number, e: number, bare: (p: THREE.Vector3) => boolean) => {
      const n = 40, { geo, at } = tubeEx(curve, (t) => R * (0.9 + 0.1 * Math.sin(Math.PI * t)) * capEnd(t, e), n, ribs * 6, (a) => 1 + 0.11 * Math.cos(ribs * a));
      add(g, geo, cactusM(ribs));
      for (let k = 0; k < ribs; k++) for (let i = 3; i < n - 1; i += 5) {
        const [p, d] = at(i / n, (k / ribs) * TAU);
        if (p.y < H || bare(p)) continue;
        for (const s of [-0.7, 0, 0.7]) { const sp = new THREE.CylinderGeometry(0, 0.0065, 0.06, 4, 1); sp.translate(0, 0.03, 0); spines.push(aimY(sp, p.x, p.y, p.z, [d.x + s * d.z, d.y + Math.abs(s) * 0.5, d.z - s * d.x])); }
      }
    };
    limb(line([0, 0.2, 0], [0, 1.07, 0]), 0.165, 10, 0.19, (p) => p.z > 0.06 && Math.abs(p.y - 0.77) < 0.14); // no prickles under the eyes
    limb(path([[-0.05, 0.47, 0], [-0.25, 0.47, 0], [-0.345, 0.56, 0], [-0.35, 0.82, 0]]), 0.092, 8, 0.2, (p) => p.x > -0.2);
    limb(path([[0.05, 0.58, 0], [0.24, 0.58, 0], [0.325, 0.67, 0], [0.33, 0.99, 0]]), 0.092, 8, 0.18, (p) => p.x < 0.2);
    merged(g, spines, mat("plantsSpine", 0xfff2c0, 0.6, 0, { emissive: 0x6a5a30, emissiveIntensity: 0.5 }));
    const pink = mat("plantsCactusBloom", 0xff3f8e, 0.5, 0, { emissive: 0xff3f8e, emissiveIntensity: 0.18 });
    add(g, aimY(mergeGeometries([daisyGeo(0.1, 0.02, 9, 0.022, 0.5, 0.2), place(daisyGeo(0.075, 0.02, 9, 0.02, 0.9, 0.55), 0, 0.006, 0)]), 0, 1.06, 0.02, [0.08, 1, 0.3]), pink);
    S(g, 0.03, mat("plantsBloomEye", 0xffd21a, 0.6, 0, { emissive: 0x6a4200, emissiveIntensity: 0.4 }), 0.005, 1.085, 0.03, 1, 0.8, 1, 12, 8);
    S(g, 0.04, pink, 0.33, 1.0, 0.0, 1, 1.25, 1, 12, 10); // a bud about to open on the tall arm
    eyesAt(g, 0.07, [[-0.08, 0.77, 0.158, -0.42, 0, 0.9], [0.08, 0.77, 0.158, 0.42, 0, 0.9]]);
    flatten(g);
  },
  // Blue enamel watering can seen from the side: one big strap handle looping over the top, a long spout with a brass rose.
  wateringcan(g) {
    const SC = 0.92, can = sub(g, -0.04, 0, 0); can.scale.setScalar(SC); can.rotation.y = -0.32;
    const blue = gloss("plantsCanBlue", 0x0f9bd8, 0.24, { metalness: 0.25, emissive: 0x06415e, emissiveIntensity: 0.5 }), brass = gold("plantsBrass");
    const R = (y: number) => 0.3 - 0.03 * clamp01((y - 0.05) / 0.45);
    lathe(can, [[0, 0], [0.292, 0], [0.308, 0.012], [0.308, 0.04], [0.3, 0.052], [0.27, 0.5], [0.284, 0.508], [0.288, 0.528], [0.274, 0.542], [0.256, 0.536], [0.25, 0.47], [0.25, 0.42]], blue, 56);
    add(can, new THREE.CircleGeometry(0.252, 40), mat("plantsCanWater", 0x4fc4ff, 0.06, 0, { emissive: 0x1a6fa8, emissiveIntensity: 0.5 }), 0, 0.455, 0).rotation.x = -Math.PI / 2;
    add(can, new THREE.CylinderGeometry(0.278, 0.278, 0.016, 28, 1, false, 0, Math.PI), blue, 0, 0.542, 0); // the half lid on the spout side
    for (const y of [0.15, 0.42]) add(can, new THREE.TorusGeometry(R(y) + 0.003, 0.012, 8, 56), blue, 0, y, 0).rotation.x = Math.PI / 2;
    add(can, tube(line([0.2, 0.1, 0], [0.6, 0.5, 0]), (t) => 0.078 - 0.034 * t, 8, 20), blue);
    const d = [0.707, 0.707, 0];
    add(can, aimY(latheGeo([[0.04, -0.03], [0.05, 0], [0.115, 0.1], [0.124, 0.115], [0.124, 0.127]], 32), 0.6, 0.5, 0, d), blue);
    const holes = canvasTex("plantsRoseTex", 128, 128, (c, w) => {
      c.fillStyle = "#ffc93c"; c.fillRect(0, 0, w, w); c.fillStyle = "#5a3a08";
      c.beginPath(); c.arc(w / 2, w / 2, 4, 0, 7); c.fill();
      for (const [rr, n] of [[16, 6], [31, 12], [46, 18]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; c.beginPath(); c.arc(w / 2 + Math.cos(a) * rr, w / 2 + Math.sin(a) * rr, 4, 0, 7); c.fill(); }
    });
    add(can, aimY(planarUV(latheGeo([[0.124, 0.127], [0.09, 0.146], [0, 0.156]], 32), 0.25), 0.6, 0.5, 0, d),
      M("plantsRose", { map: holes, metalness: 0.6, roughness: 0.3, emissive: 0x5a3a00, emissiveIntensity: 0.55 }));
    add(can, aimY(new THREE.TorusGeometry(0.05, 0.014, 8, 24).rotateX(Math.PI / 2), 0.6, 0.5, 0, d), brass);
    const strap = (a: number) => 1 / Math.sqrt((Math.cos(a) / 1.7) ** 2 + (Math.sin(a) / 0.55) ** 2); // wide across, thin through
    add(can, tube(path([[0.2, 0.535, 0], [0.13, 0.7, 0], [-0.07, 0.8, 0], [-0.3, 0.74, 0], [-0.46, 0.54, 0], [-0.46, 0.32, 0], [-0.285, 0.16, 0]]), () => 0.03, 56, 12, strap), blue);
    add(can, tube(line([0.27, 0.5, 0], [0.43, 0.34, 0]), () => 0.015, 2, 8), blue); // brace between the lid and the spout
    for (const [x, y] of [[0.2, 0.552], [-0.3, 0.17]]) S(can, 0.022, brass, x, y, 0, 1, 1, 1, 10, 8); // rivets where the handle is fixed
    const eye = (s: number) => { const a = s * 0.42, r = R(0.3) * SC; return [-0.04 + Math.sin(a) * r, 0.3 * SC, Math.cos(a) * r, Math.sin(a), 0.04, Math.cos(a)]; };
    eyesAt(g, 0.085, [eye(-1), eye(1)]);
    flatten(g);
  },
  // A fan of plump paper seed packets propped up on one more behind: carrot in front, tomato, flower and peas, a few spilt seeds.
  seedpackets(g) {
    const pile = sub(g, 0, 0, 0.02); pile.scale.setScalar(1.24);
    const packet = (a: Art, w: number, h: number, x: number, z: number, tilt: number, roll: number, yaw: number) => {
      const p = sub(pile, x, 0, z); p.rotation.set(tilt, yaw, roll, "YXZ");
      add(p, packetGeo(w, h, 0.07), packetMats(a));
      return rest(p);
    };
    packet(ART.pea, 0.4, 0.54, 0.02, -0.36, 0.44, 0, 0.1); // the prop: it leans forward and the others rest on it
    packet(ART.tomato, 0.4, 0.54, -0.18, 0.08, -0.34, 0.17, 0.12);
    packet(ART.flower, 0.4, 0.56, 0.2, 0.04, -0.34, -0.2, -0.1);
    const front = packet(ART.carrot, 0.42, 0.56, 0.0, 0.17, -0.34, 0.03, 0);
    const seeds: Geo[] = [];
    for (let i = 0; i < 11; i++) {
      const s = new THREE.SphereGeometry(1, 8, 6); s.scale(0.03, 0.011, 0.017);
      seeds.push(place(s, -0.36 + hash(i) * 0.72, 0.011, 0.3 + hash(i + 20) * 0.14, 0, hash(i + 40) * 6, 0));
    }
    merged(pile, seeds, mat("plantsSeed", 0x3a2a1a, 0.6));
    eyesVia(g, front, 0.085, [[-0.09, 0.385, 0.036, 0, 0, 1], [0.09, 0.385, 0.036, 0, 0, 1]]);
    flatten(g);
  },
  // Painted garden gnome: tall bent red hat pulled low, big white beard over a blue coat, potato nose, belt and boots.
  gnome(g) {
    const k = sub(g); k.scale.setScalar(0.95);
    const red = gloss("plantsGnomeHat", 0xe01f1a, 0.25, { emissive: 0x4a0400, emissiveIntensity: 0.35 }), blue = gloss("plantsGnomeCoat", 0x1f5fd8, 0.28, { emissive: 0x06184a, emissiveIntensity: 0.4 });
    const skin = gloss("plantsGnomeSkin", 0xf2ad84, 0.35), white = gloss("plantsGnomeBeard", 0xf2ede2, 0.4), boot = gloss("plantsGnomeBoot", 0x4a2a14, 0.3), black = gloss("plantsGnomeBelt", 0x24201c, 0.3);
    for (const s of [-1, 1]) S(k, 0.105, boot, s * 0.12, 0.064, 0.15, 0.9, 0.6, 1.35, 20, 14);
    lathe(k, [[0, 0.03], [0.2, 0.03], [0.27, 0.1], [0.29, 0.22], [0.25, 0.38], [0.18, 0.5], [0.1, 0.58], [0, 0.6]], blue, 44);
    const belt = add(k, new THREE.TorusGeometry(0.283, 0.03, 10, 44), black, 0, 0.2, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 1, 1.3);
    RB(k, 0.1, 0.09, 0.03, 0.012, gold("plantsGnomeBuckle"), 0, 0.2, 0.312);
    for (const s of [-1, 1]) {
      add(k, tube(line([s * 0.25, 0.47, 0], [s * 0.2, 0.3, 0.21]), (t) => 0.072 * capBoth(t, 0.22), 10, 12), blue);
      S(k, 0.062, skin, s * 0.19, 0.29, 0.225, 1, 1, 1, 16, 12);
    }
    const head = S(k, 0.22, skin, 0, 0.66, 0.02);
    // beard: a pointed bib with locks, its top edge dipping under the nose and rising up the cheeks
    const bg = new THREE.SphereGeometry(1, 40, 26), bp = bg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), t = (y + 1) / 2, rho = Math.hypot(x, z) || 1, a = Math.atan2(z, x);
      const W = 0.25 * Math.pow(Math.min(1, t * 1.9), 0.8) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2)) * (1 + 0.07 * Math.cos(9 * a) * (1 - t * 0.5));
      const X = (x / rho) * W;
      bp.setXYZ(i, X, 0.27 + t * 0.3 + 0.16 * (X / 0.25) ** 2 * sstep(0.3, 0.75, t), 0.26 - 0.16 * t + (z / rho) * W * 0.6);
    }
    bg.computeVertexNormals();
    add(k, bg, white);
    for (const s of [-1, 1]) S(k, 0.075, white, s * 0.078, 0.575, 0.235, 1.3, 0.5, 0.6, 16, 12).rotation.z = s * -0.35; // moustache
    S(k, 0.06, gloss("plantsGnomeNose", 0xee8f6e, 0.3), 0, 0.618, 0.245, 1, 0.95, 1, 16, 12);
    const hat = latheGeo([[0.2, -0.01], [0.252, 0], [0.265, 0.02], [0.252, 0.045], [0.185, 0.15], [0.11, 0.29], [0.045, 0.39], [0, 0.42]], 44), hp = hat.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) { const t = clamp01(hp.getY(i) / 0.42); hp.setX(i, hp.getX(i) + 0.17 * t * t); hp.setY(i, hp.getY(i) - 0.05 * t * t * t); hp.setZ(i, hp.getZ(i) - 0.03 * t * t); } // the tip flops to one side
    hat.computeVertexNormals();
    add(k, hat, red, 0, 0.78, 0.01).rotation.x = -0.08;
    eyesOn(g, head, 0.066, [[-0.09, 0.67], [0.09, 0.67]]);
    flatten(g);
  },
  // Cut sunflower lying on the plate, its face propped up toward the viewer: seed disc, two rings of golden petals,
  // the stem trailing off to one side with two big leaves.
  sunflower(g) {
    const TILT = 0.95, P = [-0.14, 0.455, 0.06], head = sub(g, P[0], P[1], P[2]); head.rotation.x = TILT; head.scale.setScalar(1.1); // the head is built facing +y
    const seedTex = canvasTex("plantsSunDiscTex2", 256, 256, (c, w) => {
      const m = w / 2, gr = c.createRadialGradient(m, m, 4, m, m, m);
      gr.addColorStop(0, "#6a5a18"); gr.addColorStop(0.3, "#4a2810"); gr.addColorStop(0.75, "#2e1608"); gr.addColorStop(1, "#1a0c04");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      for (let i = 0; i < 560; i++) {
        const r = Math.sqrt(i / 560) * m * 0.97, a = i * 2.39996;
        c.fillStyle = i % 2 ? "#7a4c18" : "#96621f"; c.globalAlpha = 0.85;
        c.beginPath(); c.arc(m + Math.cos(a) * r, m + Math.sin(a) * r, 1.8 + (r / m) * 3, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    });
    const disc = new THREE.SphereGeometry(0.215, 40, 14, 0, TAU, 0, Math.PI / 2); disc.scale(1, 0.34, 1); planarUV(disc, 0.43);
    add(head, disc, M("plantsSunDisc4", { color: 0xb0b0b0, map: seedTex, bumpMap: seedTex, bumpScale: 1.6, roughness: 0.9 }), 0, 0.02, 0);
    const petalTex = canvasTex("plantsSunPetalTex7", 128, 32, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#b85000"); gr.addColorStop(0.35, "#f09e00"); gr.addColorStop(1, "#ffbe00");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.4; c.strokeStyle = "#c86400"; c.lineWidth = 1.2;
      for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(0, (i / 7) * h); c.lineTo(w, h / 2 + ((i / 7) * h - h / 2) * 0.3); c.stroke(); }
      c.globalAlpha = 0.55; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w * 0.9, h / 2); c.stroke(); // the crease down the middle
      c.globalAlpha = 1;
    });
    const inner: Geo[] = [], outer: Geo[] = [], sepals: Geo[] = [], N = 19;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + (hash(i) - 0.5) * 0.08, b = a + TAU / N / 2;
      outer.push(aimGeo(blade(0.28 + hash(i + 3) * 0.03, leafW(0.054), -0.14, 0.32, 8, 2), Math.cos(a) * 0.16, 0.0, Math.sin(a) * 0.16, [Math.cos(a), -0.02, Math.sin(a)]));
      inner.push(aimGeo(blade(0.22 + hash(i + 9) * 0.03, leafW(0.05), -0.08, 0.32, 8, 2), Math.cos(b) * 0.16, 0.02, Math.sin(b) * 0.16, [Math.cos(b), 0.24, Math.sin(b)]));
      sepals.push(aimGeo(blade(0.2, swordW(0.055), -0.2, 0.3, 6, 2), Math.cos(b) * 0.14, -0.03, Math.sin(b) * 0.14, [Math.cos(b), -0.12, Math.sin(b)]));
    }
    const petal = (key: string, tint: number) => M(key, { map: petalTex, color: tint, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x8a5a00, emissiveIntensity: 0.7 });
    merged(head, outer, petal("plantsSunPetalOut6", 0x86725a)); // the ring behind is a shade deeper, so the petals stay apart
    merged(head, inner, petal("plantsSunPetalIn6", 0x929292));
    merged(head, sepals, leafM("plantsSepal", 0xc8f0a0, 0.6));
    S(head, 0.215, stemM(), 0, -0.012, 0, 1, 0.38, 1, 28, 14); // the green cushion behind the disc
    // stem: out of the back of the head, down to the plate, then along it to the right
    const n = [0, Math.cos(TILT), Math.sin(TILT)], bk = (d: number) => [P[0], P[1] - n[1] * d, P[2] - n[2] * d];
    add(g, tube(path([bk(0.03), bk(0.2), [0.02, 0.15, -0.22], [0.26, 0.05, -0.18], [0.58, 0.042, -0.1]]), (t) => 0.042 * capEnd(t, 0.04), 40, 12), stemM());
    const lm = leafM();
    add(g, aimGeo(blade(0.44, leafW(0.135), -0.2, 0.25, 14, 6), 0.28, 0.05, -0.16, [0.42, 0.8, 0.38], [-0.5, 0.3, 0.8]), lm);
    add(g, aimGeo(blade(0.4, leafW(0.125), -0.15, 0.25, 14, 6), 0.42, 0.05, -0.13, [0.45, 0.24, 0.86]), lm);
    eyesVia(g, head, 0.098, [[-0.095, 0.085, -0.03, -0.12, 1, -0.05], [0.095, 0.085, -0.03, 0.12, 1, -0.05]]);
    flatten(g);
  },
  // Echeveria: a fat blue-green rosette with pink tips, overflowing a little speckled pot dipped in coral glaze.
  succulent(g) {
    const SC = 1.34, p = sub(g); p.scale.setScalar(SC);
    const H = 0.345, potGeo = latheGeo([[0, 0], [0.16, 0], [0.2, 0.014], [0.272, 0.1], [0.3, 0.2], [0.296, 0.3], [0.282, 0.338], [0.264, 0.345], [0.25, 0.332], [0.248, 0.3], [0, 0.3]], 56);
    const pp = potGeo.attributes.position as THREE.BufferAttribute, pu = potGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) pu.setY(i, pp.getY(i) / H); // texture by height, so the dip line is level
    const dip = canvasTex("plantsDipTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#f4ead8"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { c.fillStyle = i % 3 ? "#8a6a4a" : "#3a2a1c"; c.globalAlpha = 0.5; c.beginPath(); c.arc(Math.random() * w, Math.random() * h * 0.5, 0.6 + Math.random() * 1.4, 0, 7); c.fill(); }
      c.globalAlpha = 1; c.fillStyle = "#ff6a4f"; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * 0.46 + Math.sin((x / w) * TAU * 3) * 6 + Math.sin((x / w) * TAU * 7 + 1) * 3);
      c.lineTo(w, h); c.closePath(); c.fill();
    });
    dip.wrapS = THREE.RepeatWrapping; dip.repeat.set(3, 1);
    add(p, potGeo, M("plantsDipPot", { map: dip, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: dip, emissiveIntensity: 0.08 }, Phys));
    soilTop(p, 0.25, 0.305, pebbleM("plantsWhiteGravel", "#cfc6b6", ["#efe8da", "#a89e8c", "#ffffff", "#bdb3a2"]));
    add(p, rosetteGeo(40, 1), succulentM(), 0, 0.33, 0).rotation.y = 0.4;
    const eye = (s: number) => { const a = s * 0.33, r = 0.292 * SC; return [Math.sin(a) * r, 0.175 * SC, Math.cos(a) * r, Math.sin(a), -0.1, Math.cos(a)]; };
    eyesAt(g, 0.085, [eye(-1), eye(1)]);
    flatten(g);
  },
  // Wooden bird house: pine board walls, red shingle roof, round doorway with a perch under it, a ring to hang it by.
  birdhouse(g) {
    const SC = 1.1, h = sub(g); h.scale.setScalar(SC);
    const planks = plankTex(), wood = M("plantsHouseWall", { map: planks, roughness: 0.7 }), trim = mat("plantsHouseTrim", 0x8a5226, 0.75);
    const roof = M("plantsHouseRoof", { map: shingleTex(), roughness: 0.55, emissive: 0x3a0500, emissiveIntensity: 0.4 });
    RB(h, 0.72, 0.05, 0.62, 0.015, trim, 0, 0.025, 0.02);
    RB(h, 0.56, 0.52, 0.46, 0.012, wood, 0, 0.31, 0);
    const tri = new THREE.Shape(); tri.moveTo(-0.28, 0); tri.lineTo(0.28, 0); tri.lineTo(0, 0.3); tri.closePath();
    const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.46, bevelEnabled: false }); gable.translate(0, 0.57, -0.23);
    const gp = gable.attributes.position as THREE.BufferAttribute, gu = gable.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gu.setXY(i, gp.getX(i) / 0.56 + 0.5, (gp.getY(i) - 0.05) / 0.52); // boards carry on up from the wall
    add(h, gable, wood);
    const al = Math.atan2(0.3, 0.28);
    for (const s of [-1, 1]) RB(h, 0.58, 0.05, 0.66, 0.015, roof, s * 0.196, 0.697, 0.02).rotation.z = -s * al;
    C(h, 0.036, 0.036, 0.68, mat("plantsHouseRidge", 0xa81a12, 0.5), 0, 0.9, 0.02, 14).rotation.x = Math.PI / 2;
    add(h, new THREE.TorusGeometry(0.034, 0.01, 8, 20), gold("plantsHouseRing"), 0, 0.962, 0.02);
    add(h, new THREE.TorusGeometry(0.094, 0.024, 10, 36), trim, 0, 0.27, 0.23);
    add(h, new THREE.CircleGeometry(0.094, 36), mat("plantsHouseHole", 0x160d08, 1), 0, 0.27, 0.2345);
    C(h, 0.023, 0.023, 0.16, trim, 0, 0.12, 0.3, 12).rotation.x = Math.PI / 2;
    S(h, 0.027, trim, 0, 0.12, 0.38, 1, 1, 1, 12, 8);
    eyesVia(g, h, 0.088, [[-0.1, 0.465, 0.231, 0, 0, 1], [0.1, 0.465, 0.231, 0, 0, 1]]);
    flatten(g);
  },
  // Corked glass jar garden: pebbles, sand and soil in layers you can see, moss, a fern, a baby succulent, two toadstools.
  terrarium(g) {
    const SC = 1.15, j = sub(g, 0, 0.003, 0); j.scale.setScalar(SC);
    const pts = new THREE.SplineCurve([[0.27, 0], [0.36, 0.04], [0.44, 0.16], [0.46, 0.3], [0.43, 0.45], [0.35, 0.59], [0.275, 0.68], [0.258, 0.73], [0.258, 0.775]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40);
    const jarR = (y: number) => { for (let i = 0; i < pts.length - 1; i++) if (y <= pts[i + 1].y) return lerp(pts[i].x, pts[i + 1].x, clamp01((y - pts[i].y) / (pts[i + 1].y - pts[i].y || 1))); return pts[pts.length - 1].x; };
    const K = 0.955;
    const layer = (y0: number, y1: number, m: THREE.Material, top = false) => {
      const pr: number[][] = [[0, y0]];
      for (let i = 0; i <= 5; i++) { const y = lerp(y0, y1, i / 5); pr.push([jarR(y) * K, y]); }
      if (top) pr.push([jarR(y1) * K * 0.6, y1 + 0.03], [0, y1 + 0.04]);
      lathe(j, pr, m, 44);
    };
    const sand = dustTex("plantsJarSandTex", "#e2ae48", ["#b87a1c", "#f8dc90"], 2000);
    layer(0.012, 0.09, pebbleM("plantsJarPebble2", "#b8ad98", ["#f4eee0", "#8f877a", "#dcc49a", "#ffffff"]));
    layer(0.09, 0.15, M("plantsJarSand", { map: sand, roughness: 0.9, emissive: 0x5a3a00, emissiveIntensity: 0.3 }));
    layer(0.15, 0.27, soilM(), true);
    const green: Geo[] = [];
    for (const [x, z, r, s] of [[-0.02, -0.14, 0.15, 1], [0.2, -0.1, 0.11, 2], [-0.24, 0.0, 0.1, 3], [0.06, 0.2, 0.09, 4]]) green.push(paint(place(lump(r, s, 0.14, 6, 0.45, 2), x, 0.3, z), 0x2f8a1c, 0x9be03a, s));
    merged(j, green, foliageM());
    const fern: Geo[] = [];
    for (let i = 0; i < 11; i++) {
      const yaw = (i / 11) * TAU + hash(i) * 0.5, el = 1.05 + hash(i + 4) * 0.4, c = Math.cos(el);
      fern.push(aimGeo(blade(0.22 + hash(i + 8) * 0.09, leafW(0.05), -0.25, 0.35, 8, 2), -0.03, 0.32, -0.06, [Math.cos(yaw) * c, Math.sin(el), Math.sin(yaw) * c]));
    }
    merged(j, fern, leafM("plantsFern", 0xd0ffb0, 0.5));
    add(j, rosetteGeo(18, 0.42), succulentM(), 0.2, 0.31, 0.12);
    const cream = mat("plantsShroomStem", 0xf2e6cc, 0.6), cap = gloss("plantsShroomCap", 0xe0201a, 0.25, { emissive: 0x4a0400, emissiveIntensity: 0.4 }), dots: Geo[] = [];
    for (const [x, z, s] of [[-0.2, 0.16, 1.4], [-0.06, 0.27, 0.9]]) {
      C(j, 0.019 * s, 0.026 * s, 0.1 * s, cream, x, 0.3 + 0.05 * s, z, 12);
      const cg = new THREE.SphereGeometry(0.066 * s, 22, 10, 0, TAU, 0, Math.PI / 2); cg.scale(1, 0.8, 1);
      add(j, cg, cap, x, 0.3 + 0.09 * s, z);
      for (let i = 0; i < 6; i++) { const a = i * 2.1 + s, e = 0.5 + (i % 3) * 0.3, r = 0.064 * s; dots.push(place(new THREE.SphereGeometry(0.013 * s, 8, 6), x + Math.cos(a) * Math.cos(e) * r, 0.3 + 0.09 * s + Math.sin(e) * r * 0.8, z + Math.sin(a) * Math.cos(e) * r)); }
    }
    merged(j, dots, mat("plantsShroomDot", 0xffffff, 0.5, 0, { emissive: 0x888888, emissiveIntensity: 0.5 }));
    merged(j, [paint(place(lump(0.045, 5, 0.12, 4, 0.7, 1), 0.07, 0.31, 0.3), 0x77736c, 0xd9d4c8, 1), paint(place(lump(0.035, 7, 0.12, 4, 0.7, 1), 0.32, 0.3, 0.0), 0x8a8478, 0xefeae0, 2)], stoneM());
    const cork = dustTex("plantsCorkTex", "#c4904e", ["#8a5a26", "#e8c088", "#6a4218"], 2200);
    lathe(j, [[0, 0.735], [0.243, 0.735], [0.262, 0.78], [0.278, 0.845], [0.268, 0.868], [0, 0.872]], M("plantsCork", { map: cork, bumpMap: cork, bumpScale: 1.2, roughness: 0.9 }), 40);
    const glass = glassShell("plantsGlass3", 0x8fd0ee, 0.17), lip = glassShell("plantsGlassLip", 0x7cc4e6, 0.5);
    lathe(j, [[0, 0], ...pts.map((q) => [q.x, q.y])], glass, 56);
    add(j, new THREE.TorusGeometry(0.262, 0.02, 10, 48), lip, 0, 0.775, 0).rotation.x = Math.PI / 2;
    add(j, new THREE.TorusGeometry(0.272, 0.014, 8, 48), lip, 0, 0.012, 0).rotation.x = Math.PI / 2; // the thick foot of the jar
    // a streak of light down the shoulder, the way a round jar catches a window
    const glint = pts.filter((q) => q.y > 0.3 && q.y < 0.64).map((q) => new THREE.Vector2(q.x * 1.004, q.y));
    add(j, new THREE.LatheGeometry(glint, 6, -0.95, 0.2), M("plantsGlassGlint", { color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.6 }));
    const eye = (s: number) => { const a = s * 0.25, r = jarR(0.56); return [Math.sin(a) * r, 0.56, Math.cos(a) * r, Math.sin(a), 0.42, Math.cos(a)]; };
    eyesVia(g, j, 0.08, [eye(-1), eye(1)]);
    flatten(g);
  },
  // Zone finale. An old bonsai in a blue glazed tray: gnarled S-curved trunk with roots gripping the moss, clouds of foliage on every branch.
  bonsai(g) {
    const glaze = glazeM(), bark = barkM();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) RB(g, 0.16, 0.06, 0.12, 0.02, glaze, sx * 0.38, 0.03, sz * 0.19);
    const tray = taper(new RoundedBoxGeometry(1.0, 0.2, 0.58, 4, 0.05), 1.1); tray.translate(0, 0.14, 0);
    add(g, tray, glaze);
    RB(g, 1.15, 0.05, 0.69, 0.022, glaze, 0, 0.25, 0);
    RB(g, 1.05, 0.04, 0.59, 0.015, soilM(), 0, 0.272, 0);
    // trunk and roots
    const trunk = path([[-0.16, 0.27, 0.02], [-0.22, 0.43, 0.05], [-0.05, 0.59, 0.0], [0.14, 0.72, -0.03], [0.1, 0.9, 0.0], [0.04, 1.0, 0.0]]);
    const wood: Geo[] = [tube(trunk, (t) => 0.04 + 0.085 * Math.pow(1 - t, 1.3) + 0.05 * (1 - sstep(0, 0.14, t)), 48, 20, (a, t) => 1 + 0.09 * Math.cos(5 * a + t * 6) + 0.04 * Math.sin(9 * a + t * 11))];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4, r = 0.24 + hash(i) * 0.08;
      wood.push(tube(path([[-0.16, 0.36, 0.02], [-0.16 + Math.cos(a) * r * 0.5, 0.31, 0.02 + Math.sin(a) * r * 0.42], [-0.16 + Math.cos(a) * r, 0.275, 0.02 + Math.sin(a) * r * 0.75]]), (t) => 0.055 - 0.04 * t, 10, 8));
    }
    const limbs = [ // branches out to the foliage pads
      [[-0.15, 0.5, 0.03], [-0.3, 0.57, 0.05], [-0.42, 0.66, 0.06]],
      [[0.12, 0.71, -0.03], [0.3, 0.72, -0.01], [0.44, 0.77, 0.0]],
      [[0.0, 0.62, 0.0], [0.16, 0.57, 0.1], [0.29, 0.52, 0.19]],
    ];
    for (const l of limbs) wood.push(tube(path(l), (t) => 0.045 - 0.022 * t, 14, 10));
    merged(g, wood, bark);
    // foliage: each pad is a few flattened puffs run together like a cloud
    const pads = [
      [0.03, 1.02, 0.0, 0.25, 0.56], [-0.15, 0.97, 0.05, 0.17, 0.6], [0.2, 0.96, -0.02, 0.17, 0.6], [0.04, 0.98, 0.14, 0.17, 0.62],
      [-0.42, 0.69, 0.06, 0.2, 0.52], [-0.52, 0.66, 0.0, 0.11, 0.6], [-0.33, 0.68, 0.15, 0.13, 0.58],
      [0.45, 0.79, 0.0, 0.19, 0.52], [0.54, 0.76, 0.05, 0.1, 0.6], [0.36, 0.78, 0.12, 0.12, 0.58],
      [0.3, 0.53, 0.2, 0.15, 0.52], [0.4, 0.51, 0.13, 0.1, 0.6],
    ];
    const crown = merged(g, pads.map(([x, y, z, r, sy], i) => paint(place(lump(r, i + 1, 0.11, 7, sy, 3), x, y, z, 0, i * 1.3, 0), 0x0c4416, 0x3d9c24, i)), foliageM());
    const moss: Geo[] = [];
    for (const [x, z, r, s] of [[-0.36, 0.14, 0.11, 1], [0.12, -0.14, 0.13, 2], [0.38, -0.1, 0.09, 3], [-0.02, 0.18, 0.1, 4], [-0.4, -0.14, 0.08, 5]]) moss.push(paint(place(lump(r, s, 0.14, 6, 0.32, 2), x, 0.29, z), 0x3a8a1c, 0x9be03a, s));
    merged(g, moss, foliageM());
    merged(g, [paint(place(lump(0.075, 3, 0.14, 4, 0.75, 2), 0.36, 0.32, 0.14), 0x6f6a62, 0xcfc9bd, 1), paint(place(lump(0.04, 6, 0.14, 4, 0.75, 1), 0.24, 0.305, 0.2), 0x7a7468, 0xdcd6ca, 2)], stoneM());
    eyesOn(g, crown, 0.092, [[-0.07, 1.0], [0.13, 1.0]]);
    flatten(g);
  },
};
