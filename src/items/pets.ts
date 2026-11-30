// Zone 35: Pet Shop. Pet toys and supplies (no animals): rubber toys squash, tins fold, hard plastic and resin crack,
// the seed bell crunches into crumbs and the bowl of water bursts.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, blobGeo, flute, pillowCyl, taperTube,
  eyesAt, canvasTex, dustTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2;
const UP = V3(0, 1, 0);
type Geo = THREE.BufferGeometry;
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
function place<T extends Geo>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Same, with the geometry's +y axis turned to point along `dir`. */
function aimed<T extends Geo>(geo: T, p: THREE.Vector3, dir: THREE.Vector3, spin = 0): T {
  if (spin) geo.rotateY(spin);
  geo.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), V3(1, 1, 1)));
  return geo;
}
/** Many small pieces drawn as one mesh per colour (keeps the mesh count low). */
function batch(g: G, lists: Geo[][], mats: THREE.Material[]) {
  lists.forEach((list, i) => { if (list.length) add(g, mergeGeometries(list), mats[i]); });
}
/** Round rope through the given points with rounded ends. */
function rope(pts: number[][], r: number, tub = 80, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, r * cap);
  }, tub, rad);
}
/** Straight rod between two points. */
function rod(g: G, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 12) {
  const d = b.clone().sub(a), o = C(g, r, r, d.length(), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, seg);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  return o;
}
/** Repeat a texture over a geometry by stretching its UVs (the texture itself stays shared). */
function uvScale<T extends Geo>(geo: T, su: number, sv: number): T {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}
const tiled = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Googly eye spots given in the space of a turned / scaled part, stored on the item root. */
function eyesVia(g: THREE.Group, node: THREE.Object3D, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  const m = new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(node.matrixWorld);
  eyesAt(g, r, pts.map((q) => {
    const p = V3(q[0], q[1], q[2]).applyMatrix4(m), n = V3(q[3], q[4], q[5]).transformDirection(m);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes; a turned part would count as its whole turned box and the
 * press would stop in thin air. After this the measured outline is the real one.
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

// ---------- drawings for labels ----------
type Ctx = CanvasRenderingContext2D;
/** Paw print centred on the origin, about 2 s tall. */
function pawPrint(c: Ctx, s: number) {
  c.beginPath(); c.ellipse(0, s * 0.4, s * 0.62, s * 0.5, 0, 0, TAU); c.fill();
  for (const [x, y, r] of [[-0.74, -0.16, 0.25], [-0.27, -0.62, 0.27], [0.27, -0.62, 0.27], [0.74, -0.16, 0.25]]) {
    c.beginPath(); c.ellipse(x * s, y * s, r * s, r * s * 1.25, x * 0.4, 0, TAU); c.fill();
  }
}
/** Bone lying along x, L long, knobs of radius r. */
function boneMark(c: Ctx, L: number, r: number) {
  c.fillRect(-L / 2 + r, -r * 0.55, L - 2 * r, r * 1.1);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.beginPath(); c.arc(sx * (L / 2 - r), sy * r * 0.62, r, 0, TAU); c.fill(); }
}
/** Goldfish outline for a label (a flat picture: body, tail and fins only). Faces right, about 230 wide. */
function fishMark(c: Ctx, x: number, y: number, k = 1) {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = "#ff8a1f"; // tail and fins
  c.beginPath(); c.moveTo(-62, 0); c.quadraticCurveTo(-100, -18, -128, -46); c.quadraticCurveTo(-112, 0, -128, 46); c.quadraticCurveTo(-100, 18, -62, 0); c.fill();
  c.beginPath(); c.moveTo(-30, -34); c.quadraticCurveTo(-6, -66, 30, -58); c.quadraticCurveTo(22, -44, 34, -30); c.fill();
  c.beginPath(); c.moveTo(-6, 30); c.quadraticCurveTo(-4, 56, 22, 54); c.quadraticCurveTo(14, 42, 22, 30); c.fill();
  c.fillStyle = "#ff4d12"; c.beginPath(); c.ellipse(4, 0, 84, 42, 0, 0, TAU); c.fill();
  c.fillStyle = "#ffa23a"; c.beginPath(); c.ellipse(16, 16, 56, 18, 0, 0, TAU); c.fill();
  c.strokeStyle = "#d83a08"; c.lineWidth = 3; c.lineCap = "round";
  for (const [sx, sy] of [[-34, -10], [-12, -16], [-22, 6], [0, 2], [-44, 8]]) { c.beginPath(); c.arc(sx, sy, 10, -0.9, 0.9); c.stroke(); }
  c.beginPath(); c.arc(40, 0, 30, -1.0, 1.0); c.stroke(); // gill line
  c.restore();
}

// ---------- shapes ----------
/** Toy mouse body: a teardrop along +z (blunt back, pointed nose that dips), flat underneath. Bottom at y = 0. */
function mouseGeo(R: number, L: number, back: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector2(Math.max(0.0001, R * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.8)), -back + L * t)); }
  const geo = new THREE.LatheGeometry(pts, 44); geo.rotateX(Math.PI / 2); geo.scale(1, 0.82, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute, lift = 0.82 * R * 0.8;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getZ(i) + back) / L;
    pos.setY(i, Math.max(0, pos.getY(i) + lift - 0.08 * Math.max(0, (t - 0.4) / 0.6) ** 2));
  }
  return geo;
}
/** Water plant leaf: grows from the origin along +y, leaning toward +x by `lean`, with a wave in it. Flat (thin in z). */
function leafGeo(h: number, w: number, lean: number, wave: number) {
  const curve = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(lean * 0.2 + wave, h * 0.35, 0), V3(lean * 0.6 - wave, h * 0.7, 0), V3(lean, h, 0)]);
  const geo = taperTube(curve, (t) => Math.max(0.002, w * Math.pow(Math.sin(Math.PI * (0.14 + 0.86 * t)), 0.7)), 18, 8);
  geo.scale(1, 1, 0.24);
  return geo;
}

export const pets: Record<string, Builder> = {
  // Chunky rubber squeaky bone standing on its knobs: teal, with grip rings on the shaft, nubs on the knobs and the squeaker plug at one end.
  squeakybone(g) {
    const rub = M("petsBone", { map: dustTex("petsBoneTex", "#08a4ba", ["#078a9e", "#2cc6d6"], 900), roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.3,
      emissive: 0x04606e, emissiveIntensity: 0.35 }, Phys);
    const pale = M("petsBoneNub", { color: 0x58dce8, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.3, emissive: 0x0a7a86, emissiveIntensity: 0.35 }, Phys);
    const b = sub(g); b.rotation.y = 0.3;
    const cy = 0.315, ex = 0.37, ey = 0.125, lr = 0.19, kz = 0.84;
    const pts: number[][] = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push([0.125 + 0.05 * Math.pow(Math.abs(2 * t - 1), 2.2), -0.38 + 0.76 * t]); }
    const shaft = lathe(b, pts, rub, 36); shaft.rotation.z = Math.PI / 2; shaft.position.y = cy; shaft.scale.z = kz;
    const nubs: Geo[] = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        S(b, lr, rub, sx * ex, cy + sy * ey, 0, 1, 1, kz, 32, 24);
        for (const sz of [-1, 1]) for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 5 + sx + sy, d = k === 5 ? 0 : 0.095;
          nubs.push(place(new THREE.SphereGeometry(0.026, 8, 6), sx * ex + Math.cos(a) * d, cy + sy * ey + Math.sin(a) * d, sz * kz * Math.sqrt(lr * lr - d * d)));
        }
      }
      const ring = add(b, new THREE.TorusGeometry(0.14, 0.02, 10, 36), pale, sx * 0.215, cy, 0); ring.rotation.y = Math.PI / 2; ring.scale.x = kz;
    }
    add(b, mergeGeometries(nubs), pale);
    C(b, 0.042, 0.042, 0.03, silver("petsSqueak"), ex + 0.14, cy, 0, 18).rotation.z = Math.PI / 2;       // squeaker plug
    C(b, 0.016, 0.016, 0.034, mat("petsSqueakHole", 0x20242c, 0.6), ex + 0.14, cy, 0, 12).rotation.z = Math.PI / 2;
    const ez = 0.125 * kz + 0.002;
    eyesVia(g, b, 0.07, [[-0.082, cy + 0.012, ez, 0, 0, 1], [0.082, cy + 0.012, ez, 0, 0, 1]]);
    flatten(g);
  },
  // Dog bowl: red enamel outside with paw prints and bones, steel rim and inside, rubber foot, heaped with kibble and three bone biscuits.
  dogbowl(g) {
    const wallTex = canvasTex("petsBowlTex", 1024, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#e02630"); gr.addColorStop(1, "#b81420");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff1dc";
      for (let i = 0; i < 5; i++) {
        c.save(); c.translate(((i + 0.5) * w) / 5, h * 0.5); c.scale(1 / 3, 1); c.rotate(i % 2 ? -0.25 : 0.2);
        if (i % 2) boneMark(c, 250, 36); else pawPrint(c, 62);
        c.restore();
      }
    });
    const red = M("petsBowlRed", { map: wallTex, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: wallTex, emissiveIntensity: 0.16 }, Phys);
    const steel = silver("petsBowlSteel"), rubber = mat("petsBowlFoot", 0x2a2c33, 0.8);
    lathe(g, [[0, 0], [0.47, 0], [0.5, 0.012], [0.506, 0.03], [0.5, 0.047]], rubber, 56);
    lathe(g, [[0.5, 0.045], [0.425, 0.285]], red, 56);
    lathe(g, [[0.425, 0.285], [0.432, 0.3], [0.42, 0.313], [0.395, 0.313], [0.38, 0.3], [0.36, 0.26], [0.31, 0.12], [0.27, 0.09], [0, 0.085]], steel, 56);
    // kibble: a brown heap with loose pellets all over it
    const brownTex = dustTex("petsKibbleTex", "#8a5226", ["#6e3c16", "#a8682f", "#5a3010"], 1400);
    lathe(g, [[0, 0.39], [0.1, 0.38], [0.2, 0.345], [0.3, 0.285], [0.365, 0.24], [0.37, 0.15]], M("petsKibbleCore", { map: brownTex, roughness: 0.9 }), 40);
    const km = [0x8f5527, 0xb8794a, 0x6b3c18].map((col, i) => mat("petsKibble" + i, col, 0.85, 0, { emissive: col, emissiveIntensity: 0.12 }));
    const rnd = rng(7), lists: Geo[][] = [[], [], []];
    const domeY = (rr: number) => 0.395 - 0.15 * (rr / 0.36) ** 2;
    for (let i = 0; i < 120; i++) {
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 0.345, s = 0.034 + rnd() * 0.012;
      const geo: Geo = i % 4 === 0 ? new THREE.CylinderGeometry(s * 0.8, s * 0.8, s, 7) : new THREE.SphereGeometry(s, 7, 5).scale(1, 0.72, 1);
      lists[i % 3].push(place(geo, Math.cos(a) * rr, domeY(rr) + 0.008, Math.sin(a) * rr, rnd() * 3, rnd() * 3, rnd() * 3));
    }
    batch(g, lists, km);
    const biscuit = (x: number, z: number, ry: number, tilt: number) => {
      const parts: Geo[] = [place(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 10), 0, 0, 0, 0, 0, Math.PI / 2)];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(place(new THREE.SphereGeometry(0.033, 10, 8), sx * 0.062, 0, sz * 0.024));
      const geo = mergeGeometries(parts); geo.scale(1, 0.62, 1);
      add(g, place(geo, x, domeY(Math.hypot(x, z)) + 0.05, z, 0, ry, tilt), M("petsBiscuit", { map: dustTex("petsBiscuitTex", "#e2ad5c", ["#c98d3c", "#f2cd8a"], 500), roughness: 0.8, emissive: 0x6a4410, emissiveIntensity: 0.25 }));
    };
    biscuit(-0.1, 0.13, 0.5, 0.12); biscuit(0.13, 0.03, -0.9, -0.1); biscuit(0.0, -0.14, 0.1, 0.05);
    const ex = 0.095, ey = 0.17, er = 0.5 - ((ey - 0.045) / 0.24) * 0.075, ez = Math.sqrt(er * er - ex * ex);
    eyesAt(g, 0.068, [[-ex, ey, ez, -0.2, 0.3, 0.93], [ex, ey, ez, 0.2, 0.3, 0.93]]);
  },
  // Cat-toy mouse: purple felt teardrop with a chunky stitched back seam and a jingle bell at the tail root, big pink felt ears, pink nose, whiskers and a long cord tail.
  toymouse(g) {
    const feltTex = canvasTex("petsMouseFelt2", 256, 256, (c, w, h) => {
      c.fillStyle = "#8a52e6"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { c.globalAlpha = 0.25 + Math.random() * 0.3; c.fillStyle = i % 2 ? "#a271f2" : "#6d3bc4"; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      c.globalAlpha = 1; c.strokeStyle = "#f4f0e6"; c.lineWidth = 11; c.lineCap = "round"; c.setLineDash([14, 12]);  // the hand-stitched seam along the back
      c.beginPath(); c.moveTo(w / 2, 26); c.lineTo(w / 2, h - 70); c.stroke(); c.setLineDash([]);
      c.lineWidth = 7; c.beginPath();                                                                     // cross stitches over it
      for (let y = 40; y < h - 76; y += 26) { c.moveTo(w / 2 - 16, y); c.lineTo(w / 2 + 16, y); }
      c.stroke();
    });
    const felt = M("petsMouse", { map: feltTex, roughness: 0.95, envMapIntensity: 0.5, sheen: 0.3, sheenColor: 0xd2b8ff, sheenRoughness: 0.7, emissive: 0x2a1050, emissiveIntensity: 0.3 }, Phys);
    const pink = M("petsMousePink", { color: 0xff5f9a, roughness: 0.85, sheen: 0.5, sheenColor: 0xffc0d8, emissive: 0x80143c, emissiveIntensity: 0.3 }, Phys);
    const m = sub(g, 0.08, 0, -0.1); m.rotation.y = 0.6; m.scale.setScalar(1.3);
    const R = 0.27, L = 0.8, back = 0.36;
    add(m, mouseGeo(R, L, back), felt);
    for (const s of [-1, 1]) {
      const ear = sub(m, s * 0.15, 0.37, 0.13); ear.rotation.set(-0.25, s * 0.45, s * -0.15);
      S(ear, 0.125, felt, 0, 0, 0, 1, 1, 0.2, 24, 16);
      S(ear, 0.09, pink, 0, -0.006, 0.017, 1, 1, 0.16, 20, 12);
    }
    S(m, 0.036, gloss("petsMouseNose", 0xff4f8e, 0.3, { emissive: 0x80143c, emissiveIntensity: 0.3 }), 0, 0.1, 0.436, 1, 1, 1, 16, 12);
    const wh: Geo[] = [];
    for (const s of [-1, 1]) for (const [dy, dz] of [[0.35, 0.1], [0.05, 0.3], [-0.25, 0.15]]) {
      const base = V3(s * 0.05, 0.122, 0.375), dir = V3(s, dy, dz).normalize();
      wh.push(aimed(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 5), base.addScaledVector(dir, 0.085), dir));
    }
    add(m, mergeGeometries(wh), mat("petsMouseWhisker", 0x2a2a32, 0.5));
    add(m, rope([[0, 0.1, -0.33], [-0.1, 0.035, -0.46], [-0.3, 0.021, -0.42], [-0.42, 0.021, -0.2], [-0.4, 0.021, 0.04], [-0.5, 0.021, 0.2]], 0.02, 70, 10), pink);
    // a jingle bell threaded on the tail: the cue that this is a toy
    S(m, 0.056, gold("petsMouseBell"), -0.2, 0.056, -0.45, 1, 1, 1, 20, 14);
    add(m, new THREE.BoxGeometry(0.115, 0.012, 0.012), mat("petsMouseBellSlit", 0x2a1c08, 0.6), -0.2, 0.034, -0.45).rotation.y = 0.6;
    add(m, new THREE.TorusGeometry(0.018, 0.006, 6, 14), gold("petsMouseBell"), -0.2, 0.115, -0.45);
    eyesVia(g, m, 0.07, [[-0.075, 0.208, 0.3, -0.25, 0.55, 0.8], [0.075, 0.208, 0.3, 0.25, 0.55, 0.8]]); // both look forward-up so the far eye still faces the camera after the turn
    flatten(g);
  },
  // Hamster wheel: orange plastic drum with yellow running rungs, spokes and a hub at the back, on a blue A-frame stand.
  hamsterwheel(g) {
    const orange = M("petsWheel", { color: 0xff7410, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, side: THREE.DoubleSide, emissive: 0x7a2c00, emissiveIntensity: 0.4 }, Phys);
    const yellow = gloss("petsWheelRung", 0xffc928, 0.3, { emissive: 0x7a5400, emissiveIntensity: 0.35 });
    const blue = gloss("petsWheelStand", 0x1f6fe0, 0.28, { emissive: 0x06246a, emissiveIntensity: 0.4 });
    const w = sub(g, 0, 0, 0.03); w.rotation.y = -0.5;
    const R = 0.4, D = 0.13, cy = 0.5;
    const drum = sub(w, 0, cy, 0);
    add(drum, new THREE.CylinderGeometry(R, R, 2 * D, 56, 1, true), orange).rotation.x = Math.PI / 2;
    for (const z of [-D, D]) add(drum, new THREE.TorusGeometry(R, 0.024, 10, 56), orange, 0, 0, z);
    const rungs: Geo[] = [], spokes: Geo[] = [];
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; rungs.push(place(new THREE.BoxGeometry(0.036, 0.02, 2 * D - 0.02), Math.cos(a) * (R - 0.012), Math.sin(a) * (R - 0.012), 0, 0, 0, a + Math.PI / 2)); }
    add(drum, mergeGeometries(rungs), yellow);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; spokes.push(place(new THREE.BoxGeometry(R - 0.02, 0.06, 0.022), (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, -D + 0.012, 0, 0, a)); }
    add(drum, mergeGeometries(spokes), orange);
    C(drum, 0.155, 0.155, 0.036, yellow, 0, 0, -D + 0.018, 36).rotation.x = Math.PI / 2;               // hub (the face)
    C(w, 0.036, 0.036, 0.11, blue, 0, cy, -D - 0.045, 16).rotation.x = Math.PI / 2;                     // axle
    const zs = -D - 0.075;
    S(w, 0.075, blue, 0, cy, zs, 1, 1, 0.6, 20, 14);
    for (const s of [-1, 1]) {
      rod(w, V3(0, cy, zs), V3(s * 0.31, 0.04, zs), 0.034, blue);
      RB(w, 0.085, 0.056, 0.5, 0.026, blue, s * 0.33, 0.028, 0.02, 3);
    }
    RB(w, 0.74, 0.056, 0.08, 0.026, blue, 0, 0.028, zs, 3);
    eyesVia(g, drum, 0.062, [[-0.072, 0.005, -D + 0.038, 0, 0, 1], [0.072, 0.005, -D + 0.038, 0, 0, 1]]);
    flatten(g);
  },
  // Tin of fish flakes: yellow wrap label with a goldfish and blue waves, steel rims, ribbed red plastic lid.
  fishfood(g) {
    const R = 0.34;
    const label = canvasTex("petsFishLabel", 1024, 300, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffd81f"); gr.addColorStop(1, "#ffa800");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const flakes = ["#e8281e", "#2fae3c", "#ff7a14", "#a8431a"];
      for (let i = 0; i < 90; i++) { // flakes drifting down behind the fish
        c.save(); c.translate(Math.random() * w, 20 + Math.random() * 200); c.rotate(Math.random() * 3); c.fillStyle = flakes[i % 4]; c.globalAlpha = 0.85;
        c.beginPath(); c.moveTo(-7, -2); c.lineTo(2, -6); c.lineTo(8, 1); c.lineTo(-1, 6); c.closePath(); c.fill(); c.restore();
      }
      for (const cx of [0, w / 2, w]) { // one panel at the front, one at the back (across the seam)
        c.fillStyle = "#2f9cf0"; c.beginPath(); c.ellipse(cx, 150, 176, 118, 0, 0, TAU); c.fill(); c.strokeStyle = "#ffffff"; c.lineWidth = 8; c.stroke();
        fishMark(c, cx + 8, 178, 0.9);
      }
      for (const [y0, col] of [[0.78, "#1668d8"], [0.86, "#0d4fb8"]] as [number, string][]) {
        c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h * y0 + Math.sin((x / w) * TAU * 12 + y0 * 20) * 7);
        c.lineTo(w, h); c.fill();
      }
      c.fillStyle = "#ffffff"; c.font = "bold 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      for (const cx of [0, w / 2, w]) c.fillText("FISH FOOD", cx, h - 24);
      c.fillStyle = "#e8281e"; c.fillRect(0, 0, w, 14);
    });
    const steel = silver("petsTinSteel");
    lathe(g, [[0, 0.004], [R - 0.03, 0.004], [R + 0.01, 0.01], [R + 0.012, 0.045], [R, 0.058], [R, 0.69], [R + 0.012, 0.7], [R + 0.012, 0.73], [R - 0.02, 0.74], [0, 0.74]], steel, 56);
    const wrap = new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.62, 56, 1, true); wrap.rotateY(Math.PI);
    add(g, wrap, M("petsFishLabelM", { map: label, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 0.2 }, Phys), 0, 0.375, 0);
    const lid = gloss("petsTinLid", 0xdc1e24, 0.3, { emissive: 0x6a0408, emissiveIntensity: 0.4 });
    add(g, flute(pillowCyl(R + 0.028, 0.13, 0.03, 0, 96), 48, 0.012), lid, 0, 0.715, 0);
    C(g, R - 0.06, R - 0.05, 0.012, lid, 0, 0.848, 0, 48);                                              // raised panel on the lid
    const ex = 0.11, ey = 0.545, ez = Math.sqrt((R + 0.003) ** 2 - ex * ex);
    eyesAt(g, 0.078, [[-ex, ey, ez, -0.3, 0, 0.95], [ex, ey, ez, 0.3, 0, 0.95]]);
  },
  // Seed bell for birds: a bell-shaped lump of pressed seeds (millet, milo, sunflower) with a red cord loop to hang it by.
  seedbell(g) {
    const cols = ["#d89a2e", "#e2b04a", "#a8401c", "#33291f", "#e6c684", "#c98a26"];
    const seedTex = tiled(canvasTex("petsSeedTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#96661e"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        c.fillStyle = cols[Math.floor(Math.random() * cols.length)];
        c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 2.5 + Math.random() * 3, 2 + Math.random() * 2, Math.random() * 3, 0, TAU); c.fill();
      }
    }));
    const curve = new THREE.SplineCurve([[0.36, 0], [0.415, 0.03], [0.42, 0.08], [0.385, 0.16], [0.33, 0.27], [0.285, 0.39], [0.245, 0.5], [0.2, 0.6], [0.145, 0.68], [0.08, 0.74], [0, 0.765]].map(([x, y]) => new THREE.Vector2(x, y)));
    const prof = curve.getPoints(44); prof.forEach((p) => { p.x = Math.max(0.0001, p.x); });
    add(g, uvScale(new THREE.LatheGeometry([new THREE.Vector2(0.0001, 0), ...prof], 48), 3, 2), M("petsSeedCore", { map: seedTex, roughness: 0.85, envMapIntensity: 0.5 }));
    const sm = [0xdc9a22, 0xb03c14, 0xecc878, 0x2e241c].map((col, i) => mat("petsSeed" + i, col, i === 3 ? 0.45 : 0.7, 0, { emissive: col, emissiveIntensity: 0.06, envMapIntensity: 0.5 }));
    const rnd = rng(41), lists: Geo[][] = [[], [], [], []];
    const eyes = [[-0.1, 0.36], [0.1, 0.36]];
    for (let i = 0; i < 420; i++) {
      const t = 0.02 + rnd() * 0.95, a = rnd() * TAU, p = curve.getPoint(t), tg = curve.getTangent(t), spin = rnd() * TAU, size = rnd();
      const x = Math.sin(a) * p.x, z = Math.cos(a) * p.x;
      if (z > 0 && eyes.some((e) => Math.hypot(x - e[0], p.y - e[1]) < 0.105)) continue; // keep the face clear
      const n = V3(Math.sin(a) * tg.y, -tg.x, Math.cos(a) * tg.y).normalize(), k = i % 10;
      const kind = k < 5 ? 0 : k < 7 ? 1 : k < 8 ? 2 : 3;
      const geo = new THREE.SphereGeometry(1, 6, 4);
      if (kind === 3) geo.scale(0.024, 0.014, 0.05); else if (kind === 2) geo.scale(0.03, 0.02, 0.024); else { const s = 0.023 + size * 0.009; geo.scale(s, s * 0.8, s); }
      lists[kind].push(aimed(geo, V3(x, p.y, z).addScaledVector(n, 0.004), n, spin));
    }
    batch(g, lists, sm);
    const cord = mat("petsSeedCord", 0xe0262c, 0.7, 0, { emissive: 0x6a080c, emissiveIntensity: 0.4 });
    add(g, new THREE.TorusGeometry(0.058, 0.014, 8, 28), cord, 0, 0.815, 0).rotation.y = 0.5;
    S(g, 0.03, cord, 0, 0.768, 0, 1, 0.8, 1, 12, 10);
    eyesAt(g, 0.075, [[-0.1, 0.36, 0.292, -0.3, 0.33, 0.9], [0.1, 0.36, 0.292, 0.3, 0.33, 0.9]]);
  },
  // Dog chew ball: a nubby rubber ball in two colours, lime and purple, split by a wavy seam like a tennis ball.
  chewball(g) {
    const R = 0.38, cy = R + 0.07, A = "#6fd016", Bc = "#7c3ae6";
    const edge = (phi: number) => 0.5 + 0.19 * Math.sin(2 * phi);
    const tex = canvasTex("petsChewTex", 512, 256, (c, w, h) => {
      c.fillStyle = Bc; c.fillRect(0, 0, w, h);
      const path = () => { c.beginPath(); c.moveTo(0, h * edge(0)); for (let x = 4; x <= w; x += 4) c.lineTo(x, h * edge((x / w) * TAU)); };
      c.fillStyle = A; path(); c.lineTo(w, 0); c.lineTo(0, 0); c.closePath(); c.fill();
      c.strokeStyle = "#f6ffd8"; c.lineWidth = 6; path(); c.stroke();
    });
    const rubber = (key: string, o: Record<string, unknown>) => M(key, { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, ...o }, Phys);
    const ball = sub(g, 0, cy, 0); ball.rotation.set(0.5, 0.4, 0.25);
    S(ball, R, rubber("petsChew", { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }), 0, 0, 0, 1, 1, 1, 44, 30);
    const eyeDirs = [V3(-0.27, 0.1, 1).normalize(), V3(0.27, 0.1, 1).normalize()];
    ball.updateMatrix();
    const inv = ball.quaternion.clone().invert(), local = eyeDirs.map((d) => d.clone().applyQuaternion(inv));
    const lists: Geo[][] = [[], []], N = 86;
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
      const n = V3(Math.cos(a) * rr, y, Math.sin(a) * rr);
      if (local.some((d) => d.distanceTo(n) * R < 0.15)) continue; // no nub under an eye
      const phi = (Math.atan2(n.z, -n.x) + TAU) % TAU, isA = Math.acos(n.y) / Math.PI < edge(phi);
      lists[isA ? 0 : 1].push(aimed(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.55, 1), n.clone().multiplyScalar(R - 0.005), n));
    }
    batch(ball, lists, [rubber("petsChewNubA", { color: 0x7fdc22, emissive: 0x2c6a00, emissiveIntensity: 0.35 }), rubber("petsChewNubB", { color: 0x8a4af0, emissive: 0x2a0c78, emissiveIntensity: 0.4 })]);
    eyesAt(g, 0.085, eyeDirs.map((d) => [d.x * (R + 0.004), cy + d.y * (R + 0.004), d.z * (R + 0.004), d.x, d.y, d.z]));
    flatten(g);
  },
  // Ball of yarn: bands of thick magenta strands wound over each other in every direction, with the loose end trailing on the plate.
  yarnball(g) {
    const R = 0.39, cy = R + 0.03;
    const ply = tiled(canvasTex("petsYarnPly", 64, 64, (c, w, h) => { // the twist of the plies, slanting along the strand
      c.fillStyle = "#d81860"; c.fillRect(0, 0, w, h);
      for (let i = -5; i < 5; i++) {
        c.strokeStyle = "#f2488a"; c.lineWidth = 6; c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + w, h); c.stroke();
        c.strokeStyle = "#9c0d42"; c.lineWidth = 3; c.beginPath(); c.moveTo(i * 16 + 8, 0); c.lineTo(i * 16 + 8 + w, h); c.stroke();
      }
    }));
    const under = canvasTex("petsYarnUnder", 512, 256, (c, w, h) => { // deeper layers showing between the bands
      c.fillStyle = "#8a0a3a"; c.fillRect(0, 0, w, h); c.lineCap = "round";
      for (let k = 0; k < 26; k++) {
        const x0 = Math.random() * w, y0 = Math.random() * h, a = Math.random() * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
        for (let j = 0; j < 5; j++) {
          c.strokeStyle = j % 2 ? "#c21758" : "#a8104a"; c.lineWidth = 9;
          c.beginPath(); c.moveTo(x0 - dx * 400 - dy * j * 10, y0 - dy * 400 + dx * j * 10); c.lineTo(x0 + dx * 400 - dy * j * 10, y0 + dy * 400 + dx * j * 10); c.stroke();
        }
      }
    });
    const wool = (key: string, map: THREE.Texture) => M(key, { map, roughness: 0.95, sheen: 0.35, sheenColor: 0xff7fb0, sheenRoughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }, Phys);
    const yarn = wool("petsYarn", ply);
    S(g, R, wool("petsYarnCore", under), 0, cy, 0, 1, 1, 1, 40, 28);
    const rnd = rng(11), strands: Geo[] = [];
    for (let k = 0; k < 10; k++) {
      const ax = V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), ax);
      const Rk = R + 0.004 + k * 0.0032, n = 4 + (k % 3), off = (rnd() - 0.5) * 0.3;
      for (let j = 0; j < n; j++) {
        const d = off + (j - (n - 1) / 2) * 0.037;
        const t = uvScale(new THREE.TorusGeometry(Math.sqrt(Rk * Rk - d * d), 0.02, 6, 36), 46, 1);
        t.translate(0, 0, d); t.applyQuaternion(q); strands.push(t);
      }
    }
    add(g, mergeGeometries(strands), yarn, 0, cy, 0);
    add(g, uvScale(rope([[0.27, 0.2, 0.16], [0.38, 0.09, 0.24], [0.47, 0.026, 0.36], [0.37, 0.022, 0.5], [0.2, 0.022, 0.46], [0.1, 0.022, 0.55], [-0.06, 0.022, 0.52]], 0.02, 70, 8), 34, 1), yarn);
    const dirs = [V3(-0.25, 0.1, 1).normalize(), V3(0.25, 0.1, 1).normalize()];
    eyesAt(g, 0.085, dirs.map((d) => [d.x * (R + 0.036), cy + d.y * (R + 0.036), d.z * (R + 0.036), d.x, d.y, d.z]));
  },
  // Aquarium castle ornament: sandy brick keep with an arched doorway, three round towers with red fluted roofs, on a mossy rock.
  tankcastle(g) {
    const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const brick = tiled(canvasTex("petsBrick", 256, 256, (c, w, h) => {
      c.fillStyle = "#8a7048"; c.fillRect(0, 0, w, h);
      const tints = ["#c9ab78", "#b99a66", "#d4b888", "#ad8e5c"], bh = h / 8;
      for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) {
        c.fillStyle = tints[Math.floor(hash(r * 7 + ((i + 4) % 4)) * 4)];
        c.fillRect(i * 64 + (r % 2) * 32 + 2, r * bh + 2, 60, bh - 4);
      }
      for (let i = 0; i < 700; i++) { c.globalAlpha = 0.22; c.fillStyle = i % 2 ? "#7a6038" : "#ecd9b0"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.globalAlpha = 1;
    }));
    const stone = M("petsStone", { map: brick, roughness: 0.8, emissive: 0x3a2a10, emissiveIntensity: 0.3 });
    const trim = mat("petsStoneTrim", 0xdcc79c, 0.75, 0, { emissive: 0x4a3a18, emissiveIntensity: 0.3 });
    const roof = gloss("petsRoof", 0xe0402a, 0.35, { emissive: 0x6a0c04, emissiveIntensity: 0.4 });
    const dark = mat("petsCastleDark", 0x241c2c, 0.7), moss = mat("petsMoss", 0x4cb438, 0.9, 0, { emissive: 0x124a08, emissiveIntensity: 0.35 });
    const fin = gold("petsCastleGold");
    const k = sub(g); k.scale.setScalar(0.92);
    add(k, blobGeo(0.5, 0.1, [[3, 0.06, 1], [5, 0.04, 2.2]]), mat("petsRock", 0x86796a, 0.9, 0, { emissive: 0x2a2018, emissiveIntensity: 0.3 })).scale.z = 0.8;
    // keep
    add(k, uvScale(new RoundedBoxGeometry(0.44, 0.48, 0.32, 3, 0.02), 1.4, 1.5), stone, 0.02, 0.32, 0);
    const merlons: Geo[] = [];
    const merlon = (x: number, y: number, z: number, s = 0.065) => merlons.push(place(uvScale(new THREE.BoxGeometry(s, 0.07, s), 0.25, 0.25), x, y, z));
    for (let i = 0; i < 5; i++) for (const z of [-0.127, 0.127]) merlon(-0.167 + i * 0.0935, 0.59, z);
    merlon(0.207, 0.59, 0); merlon(-0.167, 0.59, 0);
    // doorway with a stone arch, and a face of clear wall above it
    RB(k, 0.13, 0.15, 0.02, 0.004, dark, 0.02, 0.175, 0.157, 1);
    C(k, 0.065, 0.065, 0.02, dark, 0.02, 0.25, 0.157, 24).rotation.x = Math.PI / 2;
    add(k, new THREE.TorusGeometry(0.076, 0.017, 8, 18, Math.PI), trim, 0.02, 0.25, 0.164);
    for (const s of [-1, 1]) RB(k, 0.034, 0.16, 0.034, 0.008, trim, 0.02 + s * 0.076, 0.175, 0.164, 2);
    // towers: [x, z, radius, foot, top, roof height]
    const win = (x: number, y: number, z: number) => { RB(k, 0.05, 0.07, 0.02, 0.004, dark, x, y, z, 1); C(k, 0.025, 0.025, 0.02, dark, x, y + 0.035, z, 14).rotation.x = Math.PI / 2; };
    for (const [x, z, r, y0, y1, rh] of [[-0.3, 0.0, 0.15, 0.06, 0.78, 0.28], [0.31, 0.04, 0.125, 0.06, 0.55, 0.22], [0.07, -0.07, 0.1, 0.5, 0.75, 0.2]]) {
      add(k, uvScale(new THREE.CylinderGeometry(r * 0.96, r * 1.03, y1 - y0, 32), 3, Math.max(1, Math.round((y1 - y0) / 0.36))), stone, x, (y0 + y1) / 2, z);
      add(k, uvScale(new THREE.CylinderGeometry(r * 1.17, r * 1.05, 0.045, 32), 3, 0.125), trim, x, y1 + 0.02, z);
      add(k, flute(new THREE.ConeGeometry(r * 1.34, rh, 36, 4), 12, 0.04), roof, x, y1 + 0.042 + rh / 2, z);
      S(k, 0.024, fin, x, y1 + 0.042 + rh, z, 1, 1, 1, 12, 10);
      win(x, y1 - 0.13, z + r * 0.97);
      if (y1 - y0 > 0.6) win(x, y1 - 0.34, z + r * 0.99);
    }
    add(k, mergeGeometries(merlons), stone);
    for (const [x, y, z, r] of [[-0.16, 0.1, 0.16, 0.07], [0.19, 0.1, 0.19, 0.06], [-0.4, 0.09, 0.14, 0.06], [0.42, 0.085, -0.02, 0.055], [0.3, 0.3, 0.155, 0.04], [-0.36, 0.33, 0.125, 0.045], [0.0, 0.095, 0.3, 0.05]]) {
      S(k, r, moss, x, y, z, 1.2, 0.5, 0.8, 12, 8);
    }
    eyesVia(g, k, 0.064, [[-0.065, 0.44, 0.162, 0, 0, 1], [0.105, 0.44, 0.162, 0, 0, 1]]);
    flatten(g);
  },
  // Finale: a big round glass fish bowl brim-full of blue water, with bright gravel, water plants, a coral arch and a string of bubbles.
  fishbowl(g) {
    const b = sub(g); b.scale.setScalar(1.18);
    const R = 0.5, cy = 0.47, Rw = 0.488, yW = 0.72;
    const waterTex = canvasTex("petsWaterTex", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0.1, "#063aa8"); gr.addColorStop(0.42, "#0f6ad8"); gr.addColorStop(0.68, "#2f9cf2");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) { c.fillStyle = "rgba(120,200,255,0.14)"; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 22, 4 + Math.random() * 8, Math.random() * 0.6 - 0.3, 0, TAU); c.fill(); }
    });
    const th0 = Math.acos((yW - cy) / Rw), th1 = Math.acos((0.016 - cy) / Rw);
    // the far side of the water, seen through the bowl (so everything inside shows against blue)
    add(b, new THREE.SphereGeometry(Rw, 48, 24, 0, TAU, th0, th1 - th0), M("petsWaterBack", { map: waterTex, side: THREE.BackSide, roughness: 0.6, envMapIntensity: 0.3, emissive: 0xffffff, emissiveMap: waterTex, emissiveIntensity: 0.3 }), 0, cy, 0);
    add(b, new THREE.CircleGeometry(Rw * Math.sin(th0), 48), M("petsWaterTop", { color: 0x4fb4f8, roughness: 0.15, envMapIntensity: 0.6, emissive: 0x1670d0, emissiveIntensity: 0.35 }), 0, yW, 0).rotation.x = -Math.PI / 2;
    // gravel
    const pebCols = ["#ff5fa2", "#2f8cff", "#ffd21f", "#fff6e6", "#49c95a", "#ff8a2a", "#9a5cf0"];
    const gravelTex = tiled(canvasTex("petsGravelTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#3a6a8a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i++) { c.fillStyle = pebCols[i % pebCols.length]; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 4 + Math.random() * 4, 3 + Math.random() * 3, Math.random() * 3, 0, TAU); c.fill(); }
    }));
    add(b, uvScale(new THREE.LatheGeometry([[0.0001, 0.165], [0.12, 0.172], [0.24, 0.158], [0.32, 0.142], [0.343, 0.128], [0.31, 0.095], [0.262, 0.06], [0.22, 0.036], [0.172, 0.016], [0.0001, 0.016]].map(([x, y]) => new THREE.Vector2(x, y)), 48), 4, 1.5),
      M("petsGravel", { map: gravelTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: gravelTex, emissiveIntensity: 0.22 }));
    const rnd = rng(5), pebs: Geo[][] = pebCols.map(() => []);
    const gy = (r: number) => 0.172 - 0.34 * Math.max(0, r - 0.12) ** 2 * 2.6;
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 0.325, s = 0.02 + rnd() * 0.014;
      pebs[i % pebCols.length].push(place(new THREE.SphereGeometry(s, 7, 5).scale(1, 0.7, 1), Math.cos(a) * rr, gy(rr) + 0.004, Math.sin(a) * rr, 0, rnd() * 3, 0));
    }
    batch(b, pebs, pebCols.map((col, i) => gloss("petsPebble" + i, parseInt(col.slice(1), 16), 0.3, { emissive: parseInt(col.slice(1), 16), emissiveIntensity: 0.2 })));
    // plants: a tall green clump and a low red one
    const green: Geo[] = [], red: Geo[] = [];
    for (const [h, lean, wave, ry, dx, dz] of [[0.5, 0.04, 0.03, 0.1, 0, 0], [0.43, -0.12, -0.03, -0.3, -0.03, 0.02], [0.36, 0.14, 0.025, 0.4, 0.03, 0.02], [0.47, -0.05, 0.035, 2.6, -0.01, -0.03], [0.28, -0.16, 0.02, 0.2, -0.04, 0.03], [0.3, 0.17, -0.02, -0.2, 0.04, 0.04]]) {
      green.push(place(leafGeo(h, 0.036, lean, wave), -0.21 + dx, 0.15, -0.02 + dz, 0, ry, 0));
    }
    for (const [h, lean, wave, ry, dx, dz] of [[0.3, 0.03, 0.02, 0, 0, 0], [0.24, -0.1, -0.02, 0.3, -0.03, 0.02], [0.22, 0.12, 0.02, -0.4, 0.03, 0.02], [0.27, 0.07, -0.02, 2.4, 0.02, -0.03], [0.16, -0.12, 0.01, 0.1, -0.04, 0.03]]) {
      red.push(place(leafGeo(h * 1.25, 0.042, lean, wave), 0.25 + dx, 0.145, 0.0 + dz, 0, ry, 0));
    }
    add(b, mergeGeometries(green), mat("petsPlantGreen", 0x12a428, 0.55, 0, { emissive: 0x0a5a10, emissiveIntensity: 0.35, envMapIntensity: 0.4 }));
    add(b, mergeGeometries(red), mat("petsPlantRed", 0xe81848, 0.55, 0, { emissive: 0x700818, emissiveIntensity: 0.35, envMapIntensity: 0.4 }));
    // a coral arch to swim through, and bubbles rising beside it
    const arch = add(b, new THREE.TorusGeometry(0.075, 0.03, 10, 20, Math.PI), mat("petsCoral", 0xff6410, 0.6, 0, { emissive: 0x8a2a00, emissiveIntensity: 0.4, envMapIntensity: 0.4 }), 0.03, 0.15, 0.16); arch.rotation.y = 0.3; arch.scale.setScalar(1.25);
    const bub = M("petsBubble", { color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.7, emissive: 0xcfeaff, emissiveIntensity: 0.7 });
    for (const [x, y, z, r] of [[0.26, 0.26, 0.12, 0.016], [0.28, 0.34, 0.13, 0.02], [0.25, 0.43, 0.14, 0.024], [0.29, 0.53, 0.12, 0.028], [0.26, 0.63, 0.13, 0.032], [-0.3, 0.58, 0.1, 0.02], [-0.27, 0.66, 0.12, 0.024]]) S(b, r, bub, x, y, z, 1, 1, 1, 12, 10);
    // the water in front of it all (a light blue cast), then the glass
    const tint = add(b, new THREE.SphereGeometry(Rw + 0.004, 48, 24, 0, TAU, th0, th1 - th0), M("petsWaterFront", { color: 0x1f86ee, roughness: 0.1, transparent: true, opacity: 0.26, depthWrite: false, emissive: 0x0f5ac8, emissiveIntensity: 0.3 }), 0, cy, 0);
    tint.renderOrder = 1;
    const glass = glassShell("petsBowlGlass", 0xd4f0ff, 0.2);
    const prof: number[][] = [[0, 0.004], [0.18, 0.004]], a0 = Math.asin((0.012 - cy) / R), a1 = Math.acos(0.33 / R);
    for (let i = 0; i <= 30; i++) { const a = a0 + ((a1 - a0) * i) / 30; prof.push([R * Math.cos(a), cy + R * Math.sin(a)]); }
    prof.push([0.322, 0.872], [0.335, 0.9], [0.365, 0.928]);
    lathe(b, prof, glass, 56).renderOrder = 2;
    const rim = add(b, new THREE.TorusGeometry(0.365, 0.015, 10, 56), glass, 0, 0.93, 0); rim.rotation.x = Math.PI / 2; rim.renderOrder = 2;
    // a streak of light on the glass
    const shine = add(b, new THREE.SphereGeometry(R + 0.003, 10, 10, 0.72, 0.2, 0.72, 0.5), M("petsBowlShine", { color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 0.6 }), 0, cy, 0);
    shine.renderOrder = 3;
    const ex = 0.125, ey = 0.57, ez = Math.sqrt(R * R - ex * ex - (ey - cy) ** 2);
    eyesVia(g, b, 0.088, [[-ex, ey, ez, -0.25, 0.2, 0.95], [ex, ey, ez, 0.25, 0.2, 0.95]]);
    flatten(g);
  },
};
