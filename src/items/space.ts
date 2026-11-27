// Zone 37: Space Station. Space toys and desk models: plastic cracks, metal folds, the plush squashes, the food pouch runs out.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, C, B, RB, lathe, sub, mat, gloss, gold, silver, soft, taper, flute, pillowCyl, starShape,
  eyesAt, canvasTex, dustTex, woodTex, type Builder, type G,
} from "./kit";

const PI = Math.PI, TAU = PI * 2;

// ---------- local helpers ----------
/** Repeatable random numbers, so a texture or a pile looks the same every time. */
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
type Hit = { p: THREE.Vector3; n: THREE.Vector3 };
const ray = new THREE.Raycaster();
/** Where a ray from the front meets `target` at (x, y), with the surface normal there. */
function frontHit(g: THREE.Group, target: THREE.Object3D, x: number, y: number): Hit | null {
  g.updateMatrixWorld(true);
  ray.set(V3(x, y, 4), V3(0, 0, -1));
  const hit = ray.intersectObject(target, true)[0];
  if (!hit || !hit.face) return null;
  return { p: hit.point.clone(), n: hit.face.normal.clone().transformDirection(hit.object.matrixWorld) };
}
/** Googly eyes exactly on the surface of `target` at the [x, y] spots given. */
function eyesOn(g: THREE.Group, target: THREE.Object3D, r: number, xy: number[][]) {
  const pts: number[][] = [];
  for (const [x, y] of xy) {
    const h = frontHit(g, target, x, y);
    if (!h) return; // nothing there: the game falls back to its own search
    const n = h.n.lerp(V3(0, 0, 1), 0.4).normalize();
    pts.push([h.p.x, h.p.y, h.p.z, n.x, n.y, n.z]);
  }
  eyesAt(g, r, pts);
}
/** Lay a flat piece (made facing +z) on the surface at `hit`. */
function stick(g: G, geo: THREE.BufferGeometry, m: THREE.Material, hit: Hit, lift = 0.002) {
  const o = add(g, geo, m, hit.p.x + hit.n.x * lift, hit.p.y + hit.n.y * lift, hit.p.z + hit.n.z * lift);
  o.quaternion.setFromUnitVectors(V3(0, 0, 1), hit.n);
  return o;
}
/** Round rod from a to b (radius ra at a, rb at b). */
function rod(g: G, a: number[], b: number[], ra: number, rb: number, m: THREE.Material, seg = 12) {
  const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), len = d.length();
  const o = add(g, new THREE.CylinderGeometry(rb, ra, len, seg), m, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
  o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  return o;
}
/** Grid surface: f(s, t) gives [x, y, z] and optionally [u, v]; s runs round / across, t runs up / outward. */
function surf(rows: number, seg: number, f: (s: number, t: number) => number[]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const s = j / seg, t = i / rows, p = f(s, t);
    pos.push(p[0], p[1], p[2]); uv.push(p.length > 3 ? p[3] : s, p.length > 4 ? p[4] : t);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Smooth lathe profile through hand-placed [radius, height] points. */
const smooth = (pts: number[][], n = 40) =>
  new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((p) => [Math.max(0.0001, p.x), p.y]);

// ---------- shared looks ----------
/** Crinkled gold insulation foil. */
const foilTex = () => canvasTex("spaceFoilTex", 256, 256, (c, w, h) => {
  const rnd = rng(11), cols = ["#ffd95e", "#c98a12", "#f4bd35", "#b3760c"];
  c.fillStyle = "#e0a31c"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 280; i++) {
    const x = rnd() * w, y = rnd() * h, s = 10 + rnd() * 26;
    c.fillStyle = cols[i % 4]; c.globalAlpha = 0.35 + rnd() * 0.3;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * s * 2, y + (rnd() - 0.5) * s * 2); c.lineTo(x + (rnd() - 0.5) * s * 2, y + (rnd() - 0.5) * s * 2); c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
});
const foilM = () => M("spaceFoil", { map: foilTex(), metalness: 0.6, roughness: 0.3, emissive: 0x5a3600, emissiveIntensity: 0.55 });
/** Solar cells: blue squares in a silver grid. */
const panelTex = () => canvasTex("spacePanelTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#93a3bf"; c.fillRect(0, 0, w, h);
  const nx = 4, ny = 6, gx = w / nx, gy = h / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const gr = c.createLinearGradient(i * gx, j * gy, (i + 1) * gx, (j + 1) * gy);
    gr.addColorStop(0, "#1f52dc"); gr.addColorStop(1, "#0a2788");
    c.fillStyle = gr; c.fillRect(i * gx + 3, j * gy + 3, gx - 6, gy - 6);
    c.fillStyle = "rgba(170,205,255,0.55)"; c.fillRect(i * gx + 3, j * gy + gy / 2 - 0.5, gx - 6, 1); c.fillRect(i * gx + gx / 2 - 0.5, j * gy + 3, 1, gy - 6);
  }
});
const panelM = () => M("spacePanel", { map: panelTex(), roughness: 0.55, metalness: 0.05, emissive: 0xffffff, emissiveMap: panelTex(), emissiveIntensity: 0.1 });
/** One solar wing: silver frame with the cells standing a hair proud on both faces. Made facing +z, centred. */
function wing(grp: G, w: number, h: number) {
  RB(grp, w, h, 0.018, 0.008, silver("spaceWingFrame"), 0, 0, 0, 2);
  B(grp, w - 0.03, h - 0.03, 0.026, panelM(), 0, 0, 0);
}

// moon: the same craters are drawn into the colour and the bump texture
type Crater = { x: number; y: number; r: number; k: number };
let craterList: Crater[] | null = null;
function craters(w: number, h: number) {
  if (!craterList) {
    const rnd = rng(7); craterList = [];
    for (let i = 0; i < 80; i++) {
      const y = h * (0.1 + 0.8 * rnd()), x = rnd() * w, r = 4 + rnd() * rnd() * 20;
      craterList.push({ x, y, r, k: 1 / Math.max(0.4, Math.sin((PI * y) / h)) });
    }
  }
  return craterList;
}
const moonTex = () => canvasTex("spaceMoonTex", 512, 256, (c, w, h) => {
  const rnd = rng(3);
  c.fillStyle = "#efc968"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { // seas
    const x = rnd() * w, y = h * (0.2 + rnd() * 0.6), r = 30 + rnd() * 50;
    for (const o of [-w, 0, w]) {
      const gr = c.createRadialGradient(x + o, y, r * 0.2, x + o, y, r);
      gr.addColorStop(0, "rgba(188,132,44,0.7)"); gr.addColorStop(1, "rgba(188,132,44,0)");
      c.fillStyle = gr; c.beginPath(); c.ellipse(x + o, y, r * 1.3, r, 0, 0, 7); c.fill();
    }
  }
  for (const k of craters(w, h)) for (const o of [-w, 0, w]) {
    c.fillStyle = "rgba(150,98,30,0.85)"; c.beginPath(); c.ellipse(k.x + o, k.y, k.r * k.k, k.r, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(222,176,84,0.95)"; c.beginPath(); c.ellipse(k.x + o + k.r * 0.12, k.y + k.r * 0.14, k.r * k.k * 0.76, k.r * 0.76, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(255,238,170,0.9)"; c.lineWidth = 1.5; c.beginPath(); c.ellipse(k.x + o, k.y, k.r * k.k, k.r, 0, PI * 0.9, PI * 1.8); c.stroke();
  }
});
const moonBump = () => canvasTex("spaceMoonBump", 512, 256, (c, w, h) => {
  c.fillStyle = "#b0b0b0"; c.fillRect(0, 0, w, h);
  for (const k of craters(w, h)) for (const o of [-w, 0, w]) {
    c.fillStyle = "#e6e6e6"; c.beginPath(); c.ellipse(k.x + o, k.y, k.r * k.k * 1.12, k.r * 1.12, 0, 0, 7); c.fill();
    c.fillStyle = "#4a4a4a"; c.beginPath(); c.ellipse(k.x + o, k.y, k.r * k.k * 0.86, k.r * 0.86, 0, 0, 7); c.fill();
  }
});

// planets
/** Cloud belts running round a planet, with wavy edges that tile. */
const bandTex = (key: string, cols: string[], seed: number, extra?: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
  canvasTex(key, 256, 128, (c, w, h) => {
    const rnd = rng(seed);
    let y = 0, i = 0;
    while (y < h) {
      c.fillStyle = cols[i % cols.length]; c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin((x / w) * TAU * 3 + i * 1.7) * 1.6);
      c.lineTo(w, h); c.lineTo(0, h); c.fill();
      y += 7 + rnd() * 13; i++;
    }
    if (extra) extra(c, w, h);
  });
const earthTex = () => canvasTex("spaceEarthTex", 256, 128, (c, w, h) => {
  const rnd = rng(5);
  c.fillStyle = "#1a63dc"; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 7; k++) { // continents: clusters of blobs
    const cx = rnd() * w, cy = h * (0.25 + rnd() * 0.5);
    for (let i = 0; i < 9; i++) {
      const x = cx + (rnd() - 0.5) * 46, y = cy + (rnd() - 0.5) * 30, r = 5 + rnd() * 10;
      c.fillStyle = i % 3 ? "#2fa533" : "#86c93c";
      for (const o of [-w, 0, w]) { c.beginPath(); c.ellipse(x + o, y, r * 1.3, r, 0, 0, 7); c.fill(); }
    }
  }
  c.fillStyle = "#f4f8ff"; c.fillRect(0, 0, w, 9); c.fillRect(0, h - 8, w, 8);
  c.globalAlpha = 0.8;
  for (let i = 0; i < 14; i++) { // clouds
    const x = rnd() * w, y = h * (0.15 + rnd() * 0.7), rx = 12 + rnd() * 16, ry = 2.5 + rnd() * 2;
    for (const o of [-w, 0, w]) { c.beginPath(); c.ellipse(x + o, y, rx, ry, 0, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1;
});
const marsTex = () => canvasTex("spaceMarsTex", 256, 128, (c, w, h) => {
  const rnd = rng(9);
  c.fillStyle = "#d24a22"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w, y = h * (0.12 + rnd() * 0.76), rx = 6 + rnd() * 22, ry = 3 + rnd() * 9;
    c.fillStyle = i % 2 ? "#9c3013" : "#ee8a4c"; c.globalAlpha = 0.5;
    for (const o of [-w, 0, w]) { c.beginPath(); c.ellipse(x + o, y, rx, ry, 0, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1; c.fillStyle = "#fff4ea"; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 6, w, 6);
});
const planetM = (key: string, tex: THREE.Texture) =>
  M(key, { map: tex, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);

export const space: Record<string, Builder> = {
  // Classic toy rocket: white body, red nose and tail, three swept fins it stands on, a blue porthole.
  toyrocket(g) {
    const white = gloss("spaceRocketWhite", 0xeef1f5, 0.24), red = gloss("spaceRocketRed", 0xe2222c, 0.22), yel = gloss("spaceRocketYellow", 0xffc21f, 0.24);
    const R = (y: number) => { // body radius at height y: flared tail, straight middle, round nose
      const u = (y - 0.14) / 1.01;
      return 0.236 * (u < 0.4 ? 1 - 0.45 * (1 - u / 0.4) ** 2 : Math.pow(Math.max(0, Math.cos(((u - 0.4) / 0.6) * PI / 2)), 0.75));
    };
    const part = (y0: number, y1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / n; return [Math.max(0.0001, R(y)), y]; });
    lathe(g, [[0.0001, 0.14], ...part(0.14, 0.31, 6)], red, 48);
    lathe(g, part(0.31, 0.345, 2), yel, 48);
    const body = lathe(g, part(0.345, 0.85, 14), white, 48);
    lathe(g, part(0.85, 0.885, 2), yel, 48);
    lathe(g, part(0.885, 1.15, 16), red, 48);
    C(g, 0.085, 0.125, 0.11, mat("spaceRocketNozzle", 0x4a5060, 0.4, 0.6), 0, 0.09, 0, 24); // engine bell
    const fin = new THREE.Shape();
    fin.moveTo(0.12, 0.52); fin.quadraticCurveTo(0.31, 0.42, 0.43, 0); fin.lineTo(0.32, 0); fin.quadraticCurveTo(0.3, 0.16, 0.12, 0.2); fin.closePath();
    for (const a of [PI / 6, (PI * 5) / 6, PI * 1.5]) {
      const geo = new THREE.ExtrudeGeometry(fin, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 16 });
      geo.translate(0, 0.012, -0.02);
      add(g, geo, red).rotation.y = -a;
    }
    const py = 0.69, pz = R(py); // porthole
    add(g, new THREE.TorusGeometry(0.08, 0.022, 10, 32), silver("spaceRocketRing"), 0, py, pz - 0.012);
    S(g, 0.075, M("spaceRocketGlass", { color: 0x2f9bff, roughness: 0.08, emissive: 0x0b4fbf, emissiveIntensity: 0.5, clearcoat: 1 }, Phys), 0, py, pz - 0.03, 1, 1, 0.45, 24, 16);
    eyesOn(g, body, 0.07, [[-0.085, 0.47], [0.085, 0.47]]);
    flatten(g);
  },

  // Astronaut helmet: white shell, wide gold visor in a red frame, neck ring, ear caps and a little antenna.
  spacehelmet(g) {
    const white = gloss("spaceHelmetWhite", 0xe9edf3, 0.28), red = gloss("spaceHelmetRed", 0xe2262e, 0.25), tin = silver("spaceHelmetTin");
    const cy = 0.46, r = 0.45;
    S(g, r, white, 0, cy, 0, 1, 1, 1, 48, 32);
    lathe(g, [[0.0001, 0], [0.35, 0], [0.37, 0.025], [0.37, 0.085], [0.345, 0.125], [0.29, 0.16]], tin, 48); // neck ring
    add(g, new THREE.TorusGeometry(0.372, 0.022, 10, 48), gloss("spaceHelmetBlue", 0x2456d8, 0.25), 0, 0.055, 0).rotation.x = PI / 2;
    // visor: a rounded-rectangle patch of the sphere
    const ax = 0.98, ay = 0.58, el0 = 0.1, pw = 3.2;
    const k = (a: number) => Math.pow(Math.abs(Math.cos(a)) ** pw + Math.abs(Math.sin(a)) ** pw, -1 / pw);
    const on = (az: number, el: number, R: number) => [R * Math.sin(az) * Math.cos(el), cy + R * Math.sin(el), R * Math.cos(az) * Math.cos(el)];
    const vtex = canvasTex("spaceHelmetVisorTex", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#ffe680"); gr.addColorStop(0.45, "#ffae22"); gr.addColorStop(1, "#b84f08");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineCap = "round"; c.lineWidth = 16; // window glints
      c.beginPath(); c.moveTo(w * 0.2, h * 0.42); c.quadraticCurveTo(w * 0.24, h * 0.24, w * 0.42, h * 0.2); c.stroke();
      c.lineWidth = 9; c.beginPath(); c.moveTo(w * 0.52, h * 0.19); c.lineTo(w * 0.6, h * 0.19); c.stroke();
    });
    const vgeo = surf(14, 64, (s, t) => {
      const a = s * TAU, q = t * k(a);
      return [...on(q * Math.cos(a) * ax, el0 + q * Math.sin(a) * ay, r + 0.012), 0.5 + 0.43 * q * Math.cos(a), 0.5 + 0.43 * q * Math.sin(a)];
    });
    const vp = vgeo.attributes.position as THREE.BufferAttribute, vn = vgeo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < vp.count; i++) { const n = V3(vp.getX(i), vp.getY(i) - cy, vp.getZ(i)).normalize(); vn.setXYZ(i, n.x, n.y, n.z); }
    add(g, vgeo, M("spaceHelmetVisor", { map: vtex, metalness: 0.5, roughness: 0.16, emissive: 0xffffff, emissiveMap: vtex, emissiveIntensity: 0.32, side: THREE.DoubleSide }));
    const rim = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU, q = k(a), p = on(q * Math.cos(a) * ax, el0 + q * Math.sin(a) * ay, r + 0.008); return V3(p[0], p[1], p[2]); });
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 144, 0.027, 8, true), red);
    // red ridge over the crown, from the visor to the back
    const a0 = el0 + ay + 0.09, crown = new THREE.TorusGeometry(r - 0.004, 0.03, 8, 40, PI - 0.3 - a0);
    crown.rotateZ(a0); crown.rotateY(-PI / 2);
    add(g, crown, red, 0, cy, 0);
    for (const s of [-1, 1]) { // ear caps
      C(g, 0.1, 0.115, 0.07, red, s * 0.445, cy - 0.02, 0, 24).rotation.z = -s * PI / 2;
      S(g, 0.045, tin, s * 0.485, cy - 0.02, 0, 1, 1, 1, 14, 10);
    }
    rod(g, [0.46, cy + 0.04, -0.02], [0.53, cy + 0.5, -0.02], 0.013, 0.01, tin, 8);
    S(g, 0.036, red, 0.53, cy + 0.51, -0.02, 1, 1, 1, 14, 10);
    const eye = (az: number) => { const el = el0 + 0.05, p = on(az, el, r + 0.014); return [p[0], p[1], p[2], Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]; };
    eyesAt(g, 0.088, [eye(-0.25), eye(0.25)]);
    flatten(g);
  },

  // Moon lamp: a glowing cratered moon resting in its little three-armed wooden cradle.
  moonlamp(g) {
    const tex = moonTex(), cy = 0.53, r = 0.37;
    const moon = S(g, r, M("spaceMoon", { map: tex, bumpMap: moonBump(), bumpScale: 2.4, roughness: 0.85, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.38 }), 0, cy, 0, 1, 1, 1, 56, 40);
    moon.rotation.set(0.12, -0.7, 0.1);
    const wood = M("spaceMoonWood", { map: woodTex(), color: 0xc79a6c, roughness: 0.6 });
    C(g, 0.085, 0.1, 0.07, wood, 0, 0.035, 0, 24);
    for (let i = 0; i < 3; i++) { // cradle: two arms toward the front corners, one to the back
      const arm = sub(g); arm.rotation.y = -(PI / 6 + (i * TAU) / 3);
      RB(arm, 0.36, 0.065, 0.09, 0.028, wood, 0.18, 0.0325, 0, 3);
      RB(arm, 0.09, 0.29, 0.09, 0.035, wood, 0.31, 0.145, 0, 3).rotation.z = 0.12;
    }
    const eye = (x: number) => { const n = V3(x, 0.1, 0.95).normalize(); return [n.x * r, cy + n.y * r, n.z * r, n.x, n.y, n.z]; };
    eyesAt(g, 0.085, [eye(-0.28), eye(0.28)]);
    flatten(g);
  },

  // Planet set: glossy model planets in a little heap, ringed Saturn resting on top of Jupiter, Earth and Mars.
  planets(g) {
    const set = sub(g); set.scale.setScalar(1.15);
    const ball = (r: number, m: THREE.Material, x: number, y: number, z: number, rx: number, ry: number, rz: number) => { const o = S(set, r, m, x, y, z, 1, 1, 1, 40, 28); o.rotation.set(rx, ry, rz); return o; };
    const spot = (c: CanvasRenderingContext2D, w: number, h: number) => { // the great red spot
      c.fillStyle = "#f6dcb4"; c.beginPath(); c.ellipse(w * 0.72, h * 0.62, 24, 12, 0, 0, 7); c.fill();
      c.fillStyle = "#c93a22"; c.beginPath(); c.ellipse(w * 0.72, h * 0.62, 19, 8.5, 0, 0, 7); c.fill();
    };
    ball(0.23, planetM("spaceJupiter", bandTex("spaceJupiterTex", ["#ecd0a6", "#c8733a", "#f5e3c4", "#b2562a", "#e3a466", "#d58c58"], 21, spot)), -0.21, 0.23, -0.1, 0.1, 1.1, 0.12);
    ball(0.17, planetM("spaceMars", marsTex()), 0.2, 0.17, -0.1, -0.2, 0.9, 0.3);
    ball(0.2, planetM("spaceEarth", earthTex()), 0.035, 0.2, 0.265, 0.3, 2.2, -0.2);
    ball(0.14, planetM("spaceUranus", bandTex("spaceUranusTex", ["#49cbd6", "#6fe0e4", "#38b6c6", "#5ad6dc"], 33)), 0.32, 0.14, -0.4, 0.2, 0, 1.2);
    ball(0.1, planetM("spaceVioletPlanet", bandTex("spaceVioletTex", ["#8a59ea", "#a67cf4", "#6c40cf", "#9468ee"], 44)), -0.26, 0.1, 0.22, 0.4, 0, -0.5);
    // Saturn: found by letting it settle in the cup between the three big ones
    const sx = 0.102, sy = 0.518, sz = 0.015, sr = 0.21, tiltX = 0.3, tiltZ = -0.15;
    const sat = sub(set, sx, sy, sz); sat.rotation.set(tiltX, 0, tiltZ);
    S(sat, sr, planetM("spaceSaturn", bandTex("spaceSaturnTex", ["#f2d47c", "#e0b24c", "#f8e6a8", "#d49f40", "#edc968"], 55)), 0, 0, 0, 1, 0.96, 1, 40, 28);
    const ri = 0.27, ro = 0.42, rm = (ri + ro) / 2;
    const ringTex = canvasTex("spaceSaturnRing", 8, 128, (c, w, h) => { // v: 0 inner (under) .. 0.5 outer edge .. 1 inner (top)
      const gr = c.createLinearGradient(0, 0, 0, h);
      const stops: [number, string][] = [[0, "#c08a30"], [0.28, "#f0d28a"], [0.36, "#6e4c18"], [0.46, "#6e4c18"], [0.54, "#f6e2a6"], [0.8, "#d2a048"], [1, "#f0d28a"]];
      for (const [d, col] of stops) { gr.addColorStop(0.5 - d / 2, col); gr.addColorStop(0.5 + d / 2, col); }
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    lathe(sat, [[ri, 0], [ri + 0.012, -0.006], [ro - 0.012, -0.006], [ro, 0], [ro - 0.012, 0.006], [ri + 0.012, 0.006], [ri, 0]], M("spaceSaturnRingM", { map: ringTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: ringTex, emissiveIntensity: 0.2 }), 72);
    const eye = (x: number) => { const n = V3(x, 0.42, 0.86).normalize(); return [(sx + n.x * sr) * 1.15, (sy + n.y * sr) * 1.15, (sz + n.z * sr) * 1.15, n.x, n.y, n.z]; };
    eyesAt(g, 0.078, [eye(-0.33), eye(0.33)]);
    flatten(g);
  },

  // Tin flying saucer: silver disc on three little legs, a cyan dome, a ring of coloured lights.
  toyufo(g) {
    const tin = silver("spaceUfoTin");
    lathe(g, smooth([[0, 0.105], [0.14, 0.1], [0.3, 0.135], [0.46, 0.19], [0.545, 0.235], [0.565, 0.26], [0.55, 0.285], [0.47, 0.32], [0.36, 0.36], [0.27, 0.385], [0, 0.39]], 60), tin, 64);
    add(g, new THREE.TorusGeometry(0.562, 0.016, 8, 64), gloss("spaceUfoRed", 0xe2262e, 0.25), 0, 0.26, 0).rotation.x = PI / 2;
    C(g, 0.15, 0.11, 0.05, M("spaceUfoGlow", { color: 0xd8ff5a, emissive: 0xa8e000, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 0.085, 0, 32); // beam emitter
    for (let i = 0; i < 3; i++) { // landing legs
      const a = PI / 6 + (i * TAU) / 3, cx = Math.cos(a), cz = Math.sin(a);
      rod(g, [cx * 0.26, 0.15, cz * 0.26], [cx * 0.38, 0.035, cz * 0.38], 0.022, 0.018, tin, 10);
      S(g, 0.042, gloss("spaceUfoRed", 0xe2262e, 0.25), cx * 0.38, 0.036, cz * 0.38, 1, 0.84, 1, 14, 10);
    }
    const dome = add(g, new THREE.SphereGeometry(0.25, 40, 20, 0, TAU, 0, PI / 2), M("spaceUfoDome", { color: 0x25cfe6, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x0b8fa6, emissiveIntensity: 0.5 }, Phys), 0, 0.375, 0);
    dome.scale.y = 1.05;
    add(g, new THREE.TorusGeometry(0.255, 0.024, 10, 48), gold("spaceUfoGold"), 0, 0.385, 0).rotation.x = PI / 2;
    const lamps: THREE.BufferGeometry[][] = [[], [], []];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; lamps[i % 3].push(place(new THREE.SphereGeometry(0.038, 14, 10), Math.cos(a) * 0.45, 0.33, Math.sin(a) * 0.45)); }
    const lamp = (key: string, color: number) => M(key, { color, emissive: color, emissiveIntensity: 0.75, roughness: 0.25 });
    [lamp("spaceUfoLampR", 0xff3b30), lamp("spaceUfoLampY", 0xffc81f), lamp("spaceUfoLampG", 0x3fdc4a)].forEach((m, i) => add(g, mergeGeometries(lamps[i]), m));
    const eye = (x: number) => { const n = V3(x, 0.5, 0.8).normalize(); return [n.x * 0.25, 0.375 + n.y * 0.2625, n.z * 0.25, n.x, n.y, n.z]; };
    eyesAt(g, 0.075, [eye(-0.34), eye(0.34)]);
    flatten(g);
  },

  // Satellite: a gold-foil box with two blue solar wings, a white dish on top and a whip antenna.
  satellite(g) {
    const tin = silver("spaceSatTin"), red = gloss("spaceSatRed", 0xe2262e, 0.25);
    RB(g, 0.34, 0.4, 0.34, 0.04, foilM(), 0, 0.22, 0, 4);
    RB(g, 0.365, 0.035, 0.365, 0.014, tin, 0, 0.0175, 0, 3);
    RB(g, 0.365, 0.035, 0.365, 0.014, tin, 0, 0.425, 0, 3);
    for (const s of [-1, 1]) {
      rod(g, [s * 0.16, 0.24, 0], [s * 0.26, 0.24, 0], 0.024, 0.024, tin);
      const w = sub(g, s * 0.43, 0.24, 0); w.rotation.x = -0.16;
      wing(w, 0.36, 0.36);
    }
    C(g, 0.03, 0.045, 0.09, tin, 0.03, 0.48, -0.02, 16); // dish mount
    const dish = sub(g, 0.03, 0.525, -0.02); dish.rotation.set(0.6, 0, -0.35);
    lathe(dish, smooth([[0, 0], [0.07, 0.008], [0.13, 0.03], [0.18, 0.066], [0.215, 0.105]], 16), M("spaceSatDish", { color: 0xeef1f5, roughness: 0.3, side: THREE.DoubleSide }), 40);
    add(dish, new THREE.TorusGeometry(0.215, 0.01, 8, 40), tin, 0, 0.105, 0).rotation.x = PI / 2;
    rod(dish, [0, 0, 0], [0, 0.16, 0], 0.01, 0.008, tin, 8);
    S(dish, 0.026, red, 0, 0.165, 0, 1, 1, 1, 12, 10);
    rod(g, [-0.11, 0.44, -0.1], [-0.17, 0.74, -0.15], 0.01, 0.007, tin, 8); // whip antenna
    S(g, 0.024, gloss("spaceSatYellow", 0xffc21f, 0.25), -0.17, 0.745, -0.15, 1, 1, 1, 12, 10);
    add(g, new THREE.TorusGeometry(0.05, 0.014, 8, 24), tin, 0, 0.115, 0.17); // camera lens low on the front
    S(g, 0.046, M("spaceSatLens", { color: 0x1b2440, roughness: 0.06, clearcoat: 1 }, Phys), 0, 0.115, 0.16, 1, 1, 0.4, 16, 12);
    eyesAt(g, 0.066, [[-0.078, 0.285, 0.171, 0, 0, 1], [0.078, 0.285, 0.171, 0, 0, 1]]);
    flatten(g);
  },

  // Space food: a silver stand-up squeeze pouch of orange puree with a screw cap and a bold label.
  spacefood(g) {
    const H = 0.78;
    const hw = (t: number) => 0.25 + 0.045 * Math.pow(Math.sin(PI * t), 0.7);
    const hd = (t: number) => t < 0.3 ? 0.105 + 0.035 * Math.sin((t / 0.3) * PI / 2) : t < 0.9 ? 0.012 + 0.128 * Math.pow(Math.cos(((t - 0.3) / 0.6) * PI / 2), 1.15) : 0.012;
    const tex = canvasTex("spaceFoodTex", 512, 512, (c, w, h) => {
      const rnd = rng(17), gr = c.createLinearGradient(0, 0, w, 0);
      ["#c2cad4", "#eef2f6", "#b4bdc9", "#e4e9ef", "#c2cad4", "#eef2f6", "#b4bdc9", "#e4e9ef", "#c2cad4"].forEach((col, i) => gr.addColorStop(i / 8, col));
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#ffffff"; c.lineWidth = 2; // foil wrinkles
      for (let i = 0; i < 70; i++) { c.globalAlpha = 0.25 + rnd() * 0.3; const x = rnd() * w, y = rnd() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 90); c.stroke(); }
      c.globalAlpha = 0.5; c.fillStyle = "#8f99a8"; // crimped seals at the top and bottom
      for (let x = 0; x < w; x += 8) { c.fillRect(x, 0, 3, h * 0.085); c.fillRect(x, h * 0.975, 3, h * 0.025); }
      c.globalAlpha = 1;
      const text = (s: string, x: number, y: number, px: number, col: string) => { c.save(); c.translate(x, y); c.scale(1, 1.55); c.fillStyle = col; c.font = "900 " + px + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, 0, 0); c.restore(); };
      for (const cx of [w / 2, 0, w]) { // label on the front (and one on the back, across the seam)
        c.fillStyle = "#ff8a14"; c.beginPath(); c.roundRect(cx - 98, 205, 196, 265, 20); c.fill();
        c.fillStyle = "#1c2c86"; c.beginPath(); c.roundRect(cx - 98, 205, 196, 108, [20, 20, 0, 0]); c.fill();
        text("SPACE", cx, 236, 40, "#ffffff"); text("FOOD", cx, 286, 40, "#ffd23c");
        c.fillStyle = "#ffcf3a"; c.beginPath(); c.ellipse(cx, 392, 40, 62, 0, 0, 7); c.fill(); // an orange
        c.fillStyle = "#ffe98a"; c.beginPath(); c.ellipse(cx - 13, 370, 11, 17, 0, 0, 7); c.fill();
        c.fillStyle = "#2f9a2c"; c.beginPath(); c.ellipse(cx + 12, 326, 14, 9, -0.5, 0, 7); c.fill();
        c.fillStyle = "#ffffff";
        for (const [dx, dy] of [[-70, 345], [72, 425], [-66, 440], [70, 350]]) { c.beginPath(); c.ellipse(cx + dx, dy, 5, 8, 0, 0, 7); c.fill(); }
      }
    });
    const pouch = add(g, surf(52, 56, (s, tt) => {
      const a = -PI / 2 + s * TAU, t = Math.max(0, (tt - 0.04) / 0.96), k = Math.min(1, tt / 0.04), sn = Math.sin(a);
      return [hw(t) * Math.cos(a) * k, t * H, hd(t) * Math.sign(sn) * Math.pow(Math.abs(sn), 1.25) * k, 1 - s, t];
    }), M("spaceFoodFoil", { map: tex, metalness: 0.35, roughness: 0.32, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }));
    const white = gloss("spaceFoodWhite", 0xeef1f5, 0.3), orange = gloss("spaceFoodCap", 0xff7a14, 0.25);
    RB(g, 0.2, 0.05, 0.05, 0.02, white, 0, H - 0.005, 0, 3);         // the fitment welded into the top seal
    C(g, 0.045, 0.05, 0.07, white, 0, H + 0.035, 0, 24);
    C(g, 0.066, 0.066, 0.014, white, 0, H + 0.05, 0, 24);
    const cap = flute(new THREE.CylinderGeometry(0.064, 0.07, 0.085, 48, 1), 18, 0.035);
    add(g, cap, orange, 0, H + 0.1, 0);
    S(g, 0.064, orange, 0, H + 0.14, 0, 1, 0.22, 1, 24, 10);
    eyesOn(g, pouch, 0.066, [[-0.085, 0.565], [0.085, 0.565]]);
    flatten(g);
  },

  // Telescope: a stout blue refractor with brass rings and a finder scope, tipped up at the sky on a wooden tripod.
  telescope(g) {
    const blue = gloss("spaceScopeBlue", 0x2046d6, 0.22), brass = gold("spaceScopeBrass"), black = mat("spaceScopeBlack", 0x25272e, 0.5);
    const wood = M("spaceScopeWood", { map: woodTex(), roughness: 0.55 });
    const hubY = 0.6, tilt = 0.5, pivot = 0.78;
    for (const a of [PI / 6, (PI * 5) / 6, PI * 1.5]) {
      const fx = Math.cos(a) * 0.37, fz = Math.sin(a) * 0.37;
      rod(g, [Math.cos(a) * 0.04, hubY, Math.sin(a) * 0.04], [fx, 0.03, fz], 0.036, 0.03, wood, 12);
      S(g, 0.045, black, fx, 0.034, fz, 1, 0.75, 1, 12, 8);
    }
    C(g, 0.075, 0.085, 0.09, brass, 0, hubY, 0, 24);
    C(g, 0.035, 0.04, 0.13, brass, 0, hubY + 0.1, 0, 16);
    const tube = sub(g, 0, pivot, 0); tube.rotation.z = tilt;
    const along = (rt: number, rb: number, len: number, m: THREE.Material, x: number) => { const o = C(tube, rt, rb, len, m, x, 0, 0, 36); o.rotation.z = -PI / 2; return o; };
    along(0.108, 0.108, 0.66, blue, 0.03);                 // main tube
    along(0.13, 0.13, 0.22, blue, 0.41);                   // dew shield
    along(0.116, 0.116, 0.036, brass, 0.29); along(0.116, 0.116, 0.036, brass, -0.28);
    along(0.112, 0.112, 0.012, M("spaceScopeLens", { color: 0x8fd8ff, roughness: 0.05, emissive: 0x2a7fd0, emissiveIntensity: 0.45, clearcoat: 1 }, Phys), 0.523);
    along(0.066, 0.07, 0.13, silver("spaceScopeTin"), -0.36); // focuser
    along(0.046, 0.05, 0.1, black, -0.46);                 // eyepiece
    const finder = C(tube, 0.032, 0.032, 0.26, brass, 0.06, 0.163, 0, 16); finder.rotation.z = -PI / 2;
    for (const x of [-0.02, 0.14]) C(tube, 0.014, 0.014, 0.06, black, x, 0.125, 0, 8);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const eye = (xl: number) => { const yl = 0.02, z = Math.sqrt(0.108 ** 2 - yl ** 2); return [xl * ct - yl * st, pivot + xl * st + yl * ct, z, -st * 0.15, ct * 0.15, 0.98]; };
    eyesAt(g, 0.06, [eye(0.07), eye(0.205)]);
    flatten(g);
  },

  // Alien plush: a sitting lime-green alien with a big wide head, stubby limbs, bobble antennae and a star on its tummy.
  alienplush(g) {
    const fur = soft("spaceAlienFur", dustTex("spaceAlienFurTex", "#45b932", ["#6ddc50", "#2c9624"], 2400), 0xd8ffb0);
    const belly = soft("spaceAlienBelly", dustTex("spaceAlienBellyTex", "#b4ea66", ["#d6f89a", "#94d24c"], 1600));
    const pink = soft("spaceAlienPink", dustTex("spaceAlienPinkTex", "#ff5aa6", ["#ff8cc4", "#e83f8c"], 1200), 0xffd0e6);
    const body = S(g, 0.21, fur, 0, 0.245, 0, 1.05, 1.15, 0.92);
    const tum = S(g, 0.15, belly, 0, 0.25, 0.085, 0.95, 1.05, 0.75);
    for (const s of [-1, 1]) {
      S(g, 0.085, fur, s * 0.14, 0.08, 0.17, 1, 0.92, 1.45);                       // legs
      S(g, 0.05, belly, s * 0.14, 0.085, 0.275, 1, 1, 0.4, 16, 12);                // foot pads
      S(g, 0.07, fur, s * 0.245, 0.3, 0.03, 0.85, 1.6, 0.85).rotation.z = s * 0.7; // arms
    }
    const hy = 0.69;
    const head = add(g, taper(new THREE.SphereGeometry(0.3, 48, 32), 1.45), fur, 0, hy, 0); head.scale.set(1, 1, 0.86);
    for (const s of [-1, 1]) { // antennae
      const curve = new THREE.CatmullRomCurve3([V3(s * 0.12, hy + 0.25, 0), V3(s * 0.17, hy + 0.35, 0), V3(s * 0.25, hy + 0.41, 0)]);
      add(g, new THREE.TubeGeometry(curve, 12, 0.02, 8), fur);
      S(g, 0.055, pink, s * 0.265, hy + 0.42, 0, 1, 1, 1, 16, 12);
    }
    const smile = frontHit(g, head, 0, hy - 0.14);
    if (smile) { const geo = new THREE.TorusGeometry(0.06, 0.011, 6, 16, PI * 0.8); geo.rotateZ(PI * 1.1); stick(g, geo, mat("spaceAlienMouth", 0x1c5f1a, 0.8), smile, 0.004); }
    for (const s of [-1, 1]) { const h = frontHit(g, head, s * 0.25, hy - 0.1); if (h) stick(g, new THREE.SphereGeometry(0.048, 14, 10), pink, h, 0).scale.set(1, 0.65, 0.25); }
    const star = frontHit(g, tum, 0, 0.27);
    if (star) stick(g, new THREE.ExtrudeGeometry(starShape(0.062, 0.032), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2 }), soft("spaceAlienStar", dustTex("spaceAlienStarTex", "#ffc81f", ["#ffe27a", "#f0a800"], 800)), star, 0);
    eyesOn(g, head, 0.105, [[-0.15, hy + 0.03], [0.15, hy + 0.03]]);
    void body;
    flatten(g);
  },

  // Station model (zone finale): a desk model on its stand. White modules, a long truss carrying eight solar wings,
  // radiators, a gold equipment box with a dish, and an orange capsule docked at one end.
  stationmodel(g) {
    const white = gloss("spaceStnWhite", 0xe9edf3, 0.3), tin = silver("spaceStnTin"), blue = gloss("spaceStnBlue", 0x2456d8, 0.25);
    const cyl = (r: number, len: number) => { const geo = pillowCyl(r, len, r * 0.45, 0, 40); geo.translate(0, -len / 2, 0); return geo; };
    // stand
    lathe(g, [[0.0001, 0], [0.25, 0], [0.265, 0.018], [0.255, 0.04], [0.13, 0.058], [0.05, 0.075], [0.0001, 0.078]], gloss("spaceStnBase", 0x1c2348, 0.25), 48);
    add(g, new THREE.TorusGeometry(0.262, 0.01, 8, 48), gold("spaceStnGold"), 0, 0.02, 0).rotation.x = PI / 2;
    const cy = 0.66, cz = 0.08, ty = 0.8, tz = -0.1;
    rod(g, [0, 0.06, 0], [0, cy - 0.11, cz], 0.036, 0.027, tin, 12);
    // modules
    add(g, cyl(0.135, 0.52), white, 0, cy, cz).rotation.z = PI / 2;                 // core (carries the eyes)
    const bands = [-0.19, 0.19].map((x) => place(new THREE.CylinderGeometry(0.139, 0.139, 0.034, 40), x, cy, cz, 0, 0, PI / 2));
    bands.push(place(new THREE.CylinderGeometry(0.089, 0.089, 0.03, 32), 0, cy, -0.2, PI / 2, 0, 0));
    add(g, mergeGeometries(bands), blue);
    S(g, 0.105, white, -0.31, cy, cz, 1, 1, 1, 28, 20);                            // node
    C(g, 0.06, 0.07, 0.07, tin, -0.31, cy - 0.12, cz, 20);                         // cupola under the node
    S(g, 0.055, M("spaceStnGlass", { color: 0x1b2440, roughness: 0.06, clearcoat: 1 }, Phys), -0.31, cy - 0.155, cz, 1, 0.5, 1, 16, 10);
    add(g, cyl(0.085, 0.36), white, 0, cy, -0.16).rotation.x = PI / 2;             // lab running back under the truss
    C(g, 0.1, 0.05, 0.14, gloss("spaceStnOrange", 0xff7a14, 0.25), 0.33, cy, cz, 28).rotation.z = -PI / 2; // docked capsule
    S(g, 0.1, mat("spaceStnShield", 0x2b3040, 0.6), 0.4, cy, cz, 0.3, 1, 1, 24, 16);
    // truss
    const lattice = canvasTex("spaceStnTrussTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#59626f"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#e6ebf1"; c.lineWidth = 7; c.strokeRect(2, 2, w - 4, h - 4);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    });
    lattice.wrapS = THREE.RepeatWrapping; lattice.repeat.set(15, 1);
    B(g, 1.25, 0.08, 0.08, M("spaceStnTruss", { map: lattice, metalness: 0.5, roughness: 0.35, emissive: 0x2c3036, emissiveIntensity: 0.5 }), 0, ty, tz);
    rod(g, [0, cy + 0.09, cz - 0.04], [0, ty, tz], 0.04, 0.035, tin, 12);
    // solar wings above and below the truss, each turned a little on its mast
    const frames: THREE.BufferGeometry[] = [], cells: THREE.BufferGeometry[] = [], masts: THREE.BufferGeometry[] = [];
    [-0.545, -0.36, 0.36, 0.545].forEach((x, i) => {
      for (const s of [-1, 1]) {
        const y = ty + s * 0.225, turn = (i % 2 ? -1 : 1) * s * 0.4;
        frames.push(place(new THREE.BoxGeometry(0.172, 0.33, 0.012), x, y, tz, 0, turn, 0));
        cells.push(place(new THREE.BoxGeometry(0.152, 0.31, 0.02), x, y, tz, 0, turn, 0));
        masts.push(place(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 8), x, ty + s * 0.05, tz));
      }
    });
    add(g, mergeGeometries(frames), tin); add(g, mergeGeometries(cells), panelM()); add(g, mergeGeometries(masts), tin);
    // radiators hanging behind
    const ribs = canvasTex("spaceStnRadTex", 64, 64, (c, w, h) => { c.fillStyle = "#f4f6f9"; c.fillRect(0, 0, w, h); c.fillStyle = "#b9c2ce"; for (let y = 6; y < h; y += 12) c.fillRect(0, y, w, 2); });
    add(g, mergeGeometries([-0.19, 0.19].map((x) => place(new THREE.BoxGeometry(0.12, 0.26, 0.012), x, ty - 0.14, tz - 0.07, 0.5, 0, 0))), M("spaceStnRad", { map: ribs, roughness: 0.4 }));
    // equipment box and dish on top
    RB(g, 0.19, 0.08, 0.11, 0.02, foilM(), 0, ty + 0.075, tz, 3);
    const dish = sub(g, 0.02, ty + 0.13, tz); dish.rotation.set(0.5, 0, -0.3);
    lathe(dish, smooth([[0, 0], [0.04, 0.006], [0.075, 0.025], [0.1, 0.055]], 10), M("spaceSatDish", { color: 0xeef1f5, roughness: 0.3, side: THREE.DoubleSide }), 28);
    rod(dish, [0, 0, 0], [0, 0.085, 0], 0.007, 0.006, tin, 6);
    S(dish, 0.016, gloss("spaceSatRed", 0xe2262e, 0.25), 0, 0.09, 0, 1, 1, 1, 10, 8);
    const ez = cz + Math.sqrt(0.135 ** 2 - 0.015 ** 2);
    eyesAt(g, 0.076, [[-0.09, cy + 0.015, ez, 0, 0.11, 0.99], [0.09, cy + 0.015, ez, 0, 0.11, 0.99]]);
    flatten(g);
  },
};
