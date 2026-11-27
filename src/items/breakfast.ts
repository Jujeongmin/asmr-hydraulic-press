// Zone 20: Breakfast. Morning food: toast crumbles, jars shatter, eggs run.
// Everything is shown whole, the way it lands on the breakfast table; textures are drawn in code.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, glassShell, pillowCyl, taperTube, flute, planarUV,
  eyesAt, canvasTex, dustTex, woodTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2;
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
/** Settle a tilted piece on the plate: move `grp` so its lowest point is at y = 0. */
function rest(grp: THREE.Object3D) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(grp, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** Googly eye spots given in the space of a (tilted) part `s`: [x, y, z, nx, ny, nz] each. Call before flatten. */
function eyesVia(g: THREE.Group, s: THREE.Object3D, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  eyesAt(g, r, pts.map(([x, y, z, nx, ny, nz]) => {
    const p = s.localToWorld(V3(x, y, z)).applyMatrix4(inv), n = V3(nx, ny, nz).transformDirection(s.matrixWorld).transformDirection(inv);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
const wrap = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Half ball sitting on its flat side: r wide, h tall. */
function dome(g: G, r: number, h: number, m: THREE.Material, x: number, y: number, z: number) {
  const o = add(g, new THREE.SphereGeometry(r, 36, 14, 0, TAU, 0, Math.PI / 2), m, x, y, z); o.scale.y = h / r; return o;
}

// ---------- bread ----------
/** Slice of sandwich bread standing in the xy plane (bottom edge at y = 0, faces toward +z and -z). Groups: 0 = faces, 1 = crust. */
function sliceGeo(w: number, h: number, t: number) {
  const a = w / 2, c = 0.05, s = new THREE.Shape();
  s.moveTo(-a * 0.88 + c, 0); s.lineTo(a * 0.88 - c, 0); s.quadraticCurveTo(a * 0.88, 0, a * 0.88, c);
  s.lineTo(a * 0.86, h * 0.58);
  s.bezierCurveTo(a * 1.08, h * 0.62, a * 1.08, h * 0.88, a * 0.76, h * 0.96);
  s.bezierCurveTo(a * 0.4, h * 1.02, -a * 0.4, h * 1.02, -a * 0.76, h * 0.96);
  s.bezierCurveTo(-a * 1.08, h * 0.88, -a * 1.08, h * 0.62, -a * 0.86, h * 0.58);
  s.lineTo(-a * 0.88, c); s.quadraticCurveTo(-a * 0.88, 0, -a * 0.88 + c, 0);
  const b = Math.min(0.022, t * 0.3);
  const geo = new THREE.ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 14 });
  geo.translate(0, b, -(t - 2 * b) / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (w * 1.12) + 0.5, pos.getY(i) / (h * 1.04));
  return geo;
}
/** Cut face of a bread slice: pale crumb near the crust, toasted toward the middle, pores all over. */
const toastTex = (key: string, mid: string, ring: string, edge: string) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = edge; c.fillRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h * 0.5, w * 0.08, w / 2, h * 0.5, w * 0.52);
  gr.addColorStop(0, mid); gr.addColorStop(0.62, ring); gr.addColorStop(1, edge);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    c.globalAlpha = 0.1 + Math.random() * 0.16; c.fillStyle = i % 3 ? "#8a4812" : "#f6d596";
    c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1.5 + Math.random() * 4, Math.random() * 3, 0, 7); c.fill();
  }
  c.fillStyle = "#6e3a0e";
  for (let i = 0; i < 170; i++) { c.globalAlpha = 0.25 + Math.random() * 0.3; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.6, 0.8 + Math.random() * 1.6, Math.random() * 3, 0, 7); c.fill(); }
  c.globalAlpha = 1;
});
const crustMat = () => M("breakfastCrust", { map: dustTex("breakfastCrustTex", "#9a561b", ["#7a3f10", "#b9772f"], 1500), roughness: 0.8 });

// ---------- egg, leaves, foil ----------
/** Fried egg white: a thin puddle with a wobbly outline and a fat rim. uv runs from the middle (0.5, 0.5) out to the rim. */
function eggWhiteGeo(R: number, H: number, lobes: number[][], rings = 14, seg = 72) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  const rad = (a: number) => { let k = 1; for (const [n, amp, ph] of lobes) k += amp * Math.sin(n * a + ph); return R * k; };
  for (let i = 0; i <= rings; i++) {
    const u = (i / rings) * (Math.PI / 2), fr = Math.pow(Math.sin(u), 0.8), fy = Math.pow(Math.cos(u), 0.5);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, r = rad(a) * fr;
      pos.push(Math.cos(a) * r, H * fy * (1 + 0.22 * Math.sin(3 * a + 1) * fr), Math.sin(a) * r);
      uv.push(0.5 + Math.cos(a) * fr * 0.5, 0.5 + Math.sin(a) * fr * 0.5);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
const eggWhiteMat = () => {
  const tex = canvasTex("breakfastEggWhiteTex", 256, 256, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "#fffdf2"); gr.addColorStop(0.74, "#fff6dd"); gr.addColorStop(0.88, "#f3c672"); gr.addColorStop(0.96, "#b9691f"); gr.addColorStop(1, "#8a4614");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) { // lacy crisp bits creeping in from the rim
      const a = Math.random() * 7, r = w * (0.36 + Math.random() * 0.12);
      c.globalAlpha = 0.25 + Math.random() * 0.3; c.fillStyle = i % 2 ? "#c47a26" : "#e6a84c";
      c.beginPath(); c.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 2 + Math.random() * 6, 0, 7); c.fill();
    }
    c.fillStyle = "#3a2a1c";
    for (let i = 0; i < 46; i++) { const a = Math.random() * 7, r = w * Math.sqrt(Math.random()) * 0.4; c.globalAlpha = 0.7; c.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1.6, 1.6); }
    c.globalAlpha = 1;
  });
  return M("breakfastEggWhite", { map: tex, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }, Phys);
};
const yolkMat = () => gloss("breakfastYolk", 0xffa600, 0.1, { emissive: 0xff7a00, emissiveIntensity: 0.32 });

/** Wavy ring between r0 and r1 (lettuce leaf, folded ham): the waves grow toward the rim, which also droops. `thick` gives it a body. */
function ruffleGeo(r0: number, r1: number, n: number, amp: number, droop: number, seed: number, thick = 0) {
  const rings = 6, seg = 120, W = seg + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const layer = (dy: number) => {
    for (let i = 0; i <= rings; i++) {
      const e = i / rings;
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * TAU, r = r0 + (r1 * (1 + 0.07 * Math.sin(4 * a + seed) + 0.04 * Math.sin(7 * a + seed * 2.3)) - r0) * e;
        const y = amp * Math.sin(n * a + seed) * Math.pow(e, 1.3) + amp * 0.45 * Math.sin((2 * n + 1) * a + seed * 1.7) * e * e - droop * e * e;
        pos.push(Math.cos(a) * r, y + dy, Math.sin(a) * r); uv.push((j / seg) * 10, e);
      }
    }
  };
  layer(thick / 2);
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  if (thick) {
    const base = (rings + 1) * W; layer(-thick / 2);
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = base + i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    for (let j = 0; j < seg; j++) { const a = rings * W + j, c = base + a; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/**
 * Round foil lid (radius R) peeled almost all the way off a rim at y = 0: a sliver stays sealed behind the line z = zh,
 * and a crinkled flap L long stands up from that line and curls back behind the pot, ending in a rounded pull tab.
 */
function peeledLid(R: number, zh: number, L: number, curl = 3) {
  const TAB = 0.055, TW = 0.046, N = 60, D = L + TAB, tz = [0], ty = [0], tt = [0]; // side view of the flap: where a point d past the fold ends up
  for (let i = 1; i <= N; i++) {
    const d = ((i - 0.5) / N) * D, th = 1.6 * (1 - Math.exp(-d / 0.025)) + curl * d;
    tz.push(tz[i - 1] + (Math.cos(th) * D) / N); ty.push(ty[i - 1] + (Math.sin(th) * D) / N); tt.push(th);
  }
  const w0 = Math.sqrt(R * R - zh * zh), back = R + zh; // half width at the fold, depth of the sealed sliver
  const half = (d: number) => d <= 0 ? Math.sqrt(Math.max(0, R * R - (zh + d) ** 2))
    : Math.max(d < L ? w0 * Math.sqrt(1 - (d / L) ** 2) : 0, d < D - 0.03 ? TW : TW * Math.sqrt(Math.max(0, 1 - ((d - D + 0.03) / 0.03) ** 2)));
  const rows = 50, r0 = 6, cols = 30, W = cols + 1, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const d = i < r0 ? -back * (1 - i / r0) : ((i - r0) / (rows - r0)) * D, w = half(d);
    for (let j = 0; j <= cols; j++) {
      const x = ((j / cols) * 2 - 1) * w;
      if (d <= 0) { pos.push(x, 0, zh + d); continue; }
      const f = Math.min(N - 1e-6, (d / D) * N), k = Math.floor(f), u = f - k, th = tt[k] + (tt[k + 1] - tt[k]) * u;
      // crinkles (foil never peels flat) and a slight cup across the width, pushed along the flap's own normal
      const c = Math.min(1, d / 0.05) * (0.007 * Math.sin(26 * x + 12 * d) + 0.004 * Math.sin(11 * x - 41 * d)) + 0.03 * (x / w0) ** 2 * (d / L);
      pos.push(x, ty[k] + (ty[k + 1] - ty[k]) * u + Math.cos(th) * c, zh + tz[k] + (tz[k + 1] - tz[k]) * u - Math.sin(th) * c);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Little printed strawberry for labels. */
function drawBerry(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = "#e3142a"; c.beginPath(); c.moveTo(x, y + s);
  c.bezierCurveTo(x - s * 1.2, y + s * 0.1, x - s * 0.9, y - s * 0.9, x, y - s * 0.55);
  c.bezierCurveTo(x + s * 0.9, y - s * 0.9, x + s * 1.2, y + s * 0.1, x, y + s); c.fill();
  c.fillStyle = "#2f9e2a"; c.beginPath(); c.moveTo(x - s * 0.6, y - s * 0.75); c.lineTo(x, y - s * 0.35); c.lineTo(x + s * 0.6, y - s * 0.75); c.lineTo(x, y - s * 1.05); c.closePath(); c.fill();
  c.fillStyle = "#ffe07a";
  for (const [dx, dy] of [[-0.35, -0.1], [0.3, -0.05], [0, 0.35], [-0.05, -0.3], [0.35, 0.3], [-0.3, 0.3]]) c.fillRect(x + dx * s - 1, y + dy * s - 1, 2.4, 2.4);
}

// ---------- bagel ----------
const BR = 0.26, Br = 0.135, BS = 0.82; // ring radius, dough radius, how flat the dough is
const bagelK = (a: number, seed: number) => 1 + 0.035 * Math.sin(2 * a + seed) + 0.022 * Math.sin(3 * a + seed * 2); // hand-rolled, not a perfect ring
const bagelMat = () => {
  const tex = wrap(canvasTex("breakfastBagelTex", 256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0); // v: 0 outer seam, 0.25 top, 0.5 hole, 0.75 underside
    const stops: [number, string][] = [[0, "#e8c383"], [0.06, "#cf8c38"], [0.25, "#a9591a"], [0.42, "#c27c2e"], [0.5, "#dcab66"], [0.58, "#c68b3d"], [0.75, "#b87a30"], [0.94, "#cf8c38"], [1, "#e8c383"]];
    for (const [o, col] of stops) gr.addColorStop(o, col);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      c.globalAlpha = 0.08 + Math.random() * 0.14; c.fillStyle = i % 2 ? "#7a3c0e" : "#f1c684";
      c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 1.5 + Math.random() * 3, 0, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }));
  tex.repeat.set(3, 1);
  return M("breakfastBagel", { map: tex, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.4 }, Phys);
};
/** One bagel standing in the xy plane with its seeded top toward +z. `dark` seeds are poppy, the others sesame. */
function bagel(g: G, seed: number, dark: boolean) {
  const geo = new THREE.TorusGeometry(BR, Br, 20, 64), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = bagelK(Math.atan2(pos.getY(i), pos.getX(i)), seed);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * BS);
  }
  add(g, geo, bagelMat());
  const rnd = rng(seed * 97 + 5), seeds: THREE.BufferGeometry[] = [], Z = V3(0, 0, 1);
  for (let i = 0; i < (dark ? 230 : 130); i++) {
    const a = rnd() * TAU, ph = Math.PI * (0.1 + 0.8 * rnd()), k = bagelK(a, seed), rr = (BR + Br * Math.cos(ph)) * k;
    const n = V3(Math.cos(ph) * Math.cos(a), Math.cos(ph) * Math.sin(a), Math.sin(ph) / BS).normalize();
    const s = new THREE.SphereGeometry(1, 6, 4);
    const q = new THREE.Quaternion().setFromUnitVectors(Z, n).multiply(new THREE.Quaternion().setFromAxisAngle(Z, rnd() * TAU));
    const sz = dark ? V3(0.011, 0.009, 0.005) : V3(0.021, 0.012, 0.006);
    s.applyMatrix4(new THREE.Matrix4().compose(V3(Math.cos(a) * rr, Math.sin(a) * rr, Br * BS * Math.sin(ph)).addScaledVector(n, 0.002), q, sz));
    seeds.push(s);
  }
  add(g, mergeGeometries(seeds), dark ? mat("breakfastPoppy", 0x23202a, 0.5) : mat("breakfastSesame", 0xf7e6b4, 0.55, 0, { emissive: 0x4a3a10, emissiveIntensity: 0.3 }));
}

// ---------- avocado ----------
const AVO = [[0, 0], [0.14, 0.012], [0.235, 0.085], [0.272, 0.2], [0.262, 0.32], [0.205, 0.46], [0.15, 0.58], [0.122, 0.67], [0.085, 0.735], [0, 0.76]];
/** Outline of an avocado (radius, height): fat at the bottom, narrow neck at the top. */
function avoPts(n = 44) {
  const c = new THREE.SplineCurve(AVO.map(([x, y]) => new THREE.Vector2(x, y)));
  return c.getPoints(n).map((p, i) => new THREE.Vector2(i === 0 || i === n ? 0 : Math.max(0.001, p.x), Math.max(0, Math.min(0.76, p.y))));
}
const avoSkin = () => {
  const tex = wrap(canvasTex("breakfastAvoSkinTex", 256, 256, (c, w, h) => {
    c.fillStyle = "#35581f"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      c.globalAlpha = 0.3 + Math.random() * 0.35; c.fillStyle = i % 3 ? "#1f3a12" : "#55803a";
      c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1.2 + Math.random() * 2.6, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }));
  const bump = wrap(canvasTex("breakfastAvoBump", 256, 256, (c, w, h) => {
    c.fillStyle = "#777"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1300; i++) { c.globalAlpha = 0.5; c.fillStyle = i % 2 ? "#222" : "#ddd"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 2.6, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }));
  tex.repeat.set(3, 2); bump.repeat.set(3, 2);
  return M("breakfastAvoSkin", { map: tex, bumpMap: bump, bumpScale: 2, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, emissive: 0x0d1c06, emissiveIntensity: 0.6, side: THREE.DoubleSide }, Phys);
};
/** Cut face: butter yellow round the stone, greener toward the skin. Drawn with the outline itself so the rings follow the shape. */
const avoFlesh = () => {
  const tex = canvasTex("breakfastAvoFleshTex", 256, 256, (c, w, h) => {
    const pts = avoPts(), px = (x: number) => (x / 0.6 + 0.5) * w, py = (y: number) => (1 - y / 0.78) * h;
    c.fillStyle = "#f4e98a"; c.fillRect(0, 0, w, h);
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(px(p.x), py(p.y)) : c.moveTo(px(p.x), py(p.y))));
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(px(-pts[i].x), py(pts[i].y));
    c.closePath(); c.lineJoin = "round";
    for (const [lw, col] of [[74, "#e6e26e"], [52, "#cfdb58"], [34, "#b2cf44"], [18, "#8fbf34"], [7, "#4f7f22"]] as [number, string][]) { c.lineWidth = lw; c.strokeStyle = col; c.stroke(); }
  });
  return M("breakfastAvoFlesh", { map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 });
};

// ---------- honey ----------
/** Beehive jar outline: radius at t = 0 (bottom) .. 1 (shoulder), with five fat rings. */
const hiveR = (t: number) => 0.375 * Math.pow(Math.sin(Math.PI * (0.16 + 0.66 * Math.pow(t, 0.85))), 0.7) * (0.93 + 0.07 * Math.pow(Math.abs(Math.sin(Math.PI * 5 * t)), 0.5));
const honeyMat = () => gloss("breakfastHoney", 0xe88a00, 0.12, { emissive: 0xc45c00, emissiveIntensity: 0.5 });

export const breakfast: Record<string, Builder> = {
  // Golden toast: two slices stacked askew and a third propped against them, with a pat of butter melting on it.
  toast(g) {
    const W = 0.7, H = 0.72, T = 0.11;
    const mats = [M("breakfastToastFace", { map: toastTex("breakfastToastTex", "#a9591a", "#cc8830", "#e8c482"), roughness: 0.88 }), crustMat()];
    const flat = (x: number, y: number, z: number, yaw: number) => {
      const s = sub(g, x, y, z); s.rotation.y = yaw;
      add(s, sliceGeo(W, H, T), mats, 0, 0, H / 2).rotation.x = -Math.PI / 2;
    };
    flat(0.02, T / 2, -0.2, 0.14); flat(-0.03, T * 1.5, -0.19, -0.2);
    const lean = sub(g, 0, 0.036, 0.41); lean.rotation.set(-0.7, 0.06, 0, "YXZ");
    add(lean, sliceGeo(W, H, T), mats);
    S(lean, 0.15, gloss("breakfastButterMelt", 0xffc62e, 0.12, { emissive: 0x7a4a00, emissiveIntensity: 0.35 }), 0.03, 0.2, T / 2 + 0.002, 1.1, 0.8, 0.07);
    RB(lean, 0.19, 0.16, 0.05, 0.02, mat("breakfastButter", 0xffe066, 0.45, 0, { emissive: 0x6b4a00, emissiveIntensity: 0.3 }), 0.03, 0.215, T / 2 + 0.028).rotation.z = 0.25;
    eyesVia(g, lean, 0.085, [[-0.14, 0.5, T / 2 + 0.002, 0, 0, 1], [0.14, 0.5, T / 2 + 0.002, 0, 0, 1]]);
    flatten(g);
  },
  // Sunny side up: a wobbly white with crisp brown lace round the rim and a fat glossy yolk.
  friedegg(g) {
    add(g, eggWhiteGeo(0.45, 0.05, [[2, 0.1, 0.5], [3, 0.09, 1.7], [5, 0.05, 0.3], [7, 0.03, 2.1]]), eggWhiteMat());
    const cx = -0.04, cz = 0.02, r = 0.235, h = 0.165, y0 = 0.055;
    dome(g, 0.32, 0.066, gloss("breakfastEggMound", 0xfffaf0, 0.3), cx, 0.035, cz);
    dome(g, r, h, yolkMat(), cx, y0, cz);
    eyesAt(g, 0.062, [-1, 1].map((s) => {
      const d = V3(s * 0.33, 0.4, 0.86).normalize(), n = V3(d.x / r, d.y / h, d.z / r).normalize();
      return [cx + d.x * r, y0 + d.y * h, cz + d.z * r, n.x, n.y, n.z];
    }));
  },
  // A dotted bowl of milk heaped with fruity cereal loops.
  cereal(g) {
    const wallR = (y: number) => 0.25 + 0.28 * Math.pow((y - 0.03) / 0.35, 0.55);
    const dots = wrap(canvasTex("breakfastBowlTex", 256, 128, (c, w, h) => {
      c.fillStyle = "#1f7fe6"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffffff";
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { c.beginPath(); c.arc((i + (r ? 0.5 : 0)) * 64 + 16, h * (r ? 0.36 : 0.72), 11, 0, 7); c.fill(); }
    }));
    dots.repeat.set(4, 1);
    const blue = gloss("breakfastBowl", 0x1f7fe6, 0.2);
    const out: number[][] = [];
    for (let i = 0; i <= 16; i++) { const y = 0.03 + (i / 16) * 0.35; out.push([wallR(y), y]); }
    lathe(g, out, M("breakfastBowlDots", { map: dots, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }, Phys), 56);
    lathe(g, [[0, 0], [0.225, 0], [0.24, 0.012], [0.25, 0.03]], gloss("breakfastBowlFoot", 0xfbfaf7, 0.25), 56);
    lathe(g, [[0.53, 0.38], [0.522, 0.396], [0.503, 0.388], [0.46, 0.3], [0.3, 0.2], [0, 0.18]], blue, 56);
    lathe(g, [[0.479, 0.334], [0.45, 0.34], [0.3, 0.345], [0, 0.345]], mat("breakfastMilk", 0xfffdf4, 0.25, 0, { emissive: 0x8a8880, emissiveIntensity: 0.35 }), 56);
    const cols = [0xe8242e, 0xff8a1e, 0xffd21f, 0x52c234, 0x8a4be0, 0xff5fa2];
    const rnd = rng(7), lists: THREE.BufferGeometry[][] = cols.map(() => []);
    let k = 0;
    for (const [rm, y, n, tilt] of [[0.4, 0.352, 30, 0.3], [0.31, 0.392, 19, 0.5], [0.19, 0.432, 9, 0.6]]) { // heap: three layers, each smaller
      const used: number[][] = [];
      for (let i = 0, tries = 0; i < n && tries < 800; tries++) {
        const a = rnd() * TAU, rr = rm * Math.sqrt(rnd()), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 0.088)) continue;
        used.push([x, z]); i++;
        lists[k++ % cols.length].push(place(new THREE.TorusGeometry(0.047, 0.021, 7, 14), x, y + rnd() * 0.012, z, Math.PI / 2 + (rnd() - 0.5) * tilt * 2, 0, (rnd() - 0.5) * tilt * 2));
      }
    }
    lists.forEach((list, i) => { if (list.length) add(g, mergeGeometries(list), M("breakfastLoop" + i, { color: cols[i], roughness: 0.7, emissive: cols[i], emissiveIntensity: 0.14 })); });
    const ey = 0.2, er = wallR(ey), ex = 0.125, ez = Math.sqrt(er * er - ex * ex);
    eyesAt(g, 0.085, [[-ex, ey, ez, -0.25, -0.4, 0.88], [ex, ey, ez, 0.25, -0.4, 0.88]]);
  },
  // Strawberry jam in a glass jar, with a gingham cloth tied over the lid and a paper label.
  jamjar(g) {
    const jamTex = canvasTex("breakfastJamTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#9a0c22"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        c.globalAlpha = 0.25 + Math.random() * 0.3; c.fillStyle = i % 2 ? "#640513" : "#c41a36";
        c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 12, 0, 7); c.fill();
      }
      c.fillStyle = "#f5cf7a"; c.globalAlpha = 0.85;
      for (let i = 0; i < 240; i++) c.fillRect(Math.random() * w, Math.random() * h, 1.8, 2.4);
      c.globalAlpha = 1;
    });
    lathe(g, [[0, 0.03], [0.27, 0.03], [0.305, 0.065], [0.305, 0.5], [0.29, 0.56], [0, 0.56]], M("breakfastJam", { map: jamTex, roughness: 0.25, emissive: 0xffffff, emissiveMap: jamTex, emissiveIntensity: 0.14 }), 48);
    lathe(g, [[0, 0], [0.29, 0], [0.33, 0.04], [0.33, 0.52], [0.31, 0.6], [0.262, 0.65], [0.262, 0.72]], glassShell("breakfastJarGlass", 0xe4f5ff, 0.13, { emissiveIntensity: 0.05 }), 48);
    const label = canvasTex("breakfastJamLabel", 512, 256, (c, w, h) => {
      c.fillStyle = "#fff3d2"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#c81e3a"; c.lineWidth = 10; c.strokeRect(12, 12, w - 24, h - 24); c.lineWidth = 3; c.strokeRect(28, 28, w - 56, h - 56);
      c.fillStyle = "#b3122c"; c.font = "bold 120px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("JAM", w / 2, h / 2 + 8);
      drawBerry(c, 86, h / 2 + 6, 38); drawBerry(c, w - 86, h / 2 + 6, 38);
    });
    add(g, new THREE.CylinderGeometry(0.334, 0.334, 0.25, 32, 1, true, -0.8, 1.6), M("breakfastJamLabelMat", { map: label, roughness: 0.75 }), 0, 0.235, 0);
    const gingham = wrap(canvasTex("breakfastGingham", 64, 64, (c, w, h) => {
      c.fillStyle = "#fff6f0"; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(222,28,48,0.62)"; c.fillRect(0, 0, w / 2, h); c.fillRect(0, 0, w, h / 2);
    }));
    const cloth = M("breakfastCloth", { map: gingham, roughness: 0.9, side: THREE.DoubleSide });
    const V = (p: number[][]) => p.map(([x, y]) => new THREE.Vector2(x, y));
    add(g, planarUV(new THREE.LatheGeometry(V([[0.292, 0.7], [0.29, 0.745], [0.265, 0.772], [0.2, 0.782], [0, 0.785]]), 48), 0.11), cloth);
    const skirt = flute(new THREE.LatheGeometry(V([[0.385, 0.585], [0.35, 0.625], [0.308, 0.668], [0.287, 0.7]]), 96), 11, 0.065), uv = skirt.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 1.5);
    add(g, skirt, cloth);
    const twine = mat("breakfastTwine", 0xd8b06a, 0.85);
    add(g, new THREE.TorusGeometry(0.297, 0.016, 8, 48), twine, 0, 0.7, 0).rotation.x = Math.PI / 2;
    S(g, 0.024, twine, 0, 0.7, 0.312, 1, 1, 1, 12, 8);
    for (const s of [-1, 1]) add(g, place(new THREE.TorusGeometry(0.036, 0.01, 6, 16), s * 0.045, 0.705, 0.318, 0.2, 0, s * 0.5), twine);
    eyesAt(g, 0.07, [[-0.105, 0.47, 0.314, -0.3, 0, 0.95], [0.105, 0.47, 0.314, 0.3, 0, 0.95]]);
  },
  // A pot of strawberry yogurt: printed cup, foil lid peeled to the back, a pink swirl of yogurt and a plastic spoon stuck in.
  yogurt(g) {
    const label = canvasTex("breakfastYogurtTex", 512, 256, (c, w, h) => {
      c.fillStyle = "#fff8f3"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff4f86"; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.62 + Math.sin((x / w) * TAU * 6) * 9);
      c.lineTo(w, h); c.closePath(); c.fill();
      // berries all round the pot except the front centre, where the eyes go
      [0, 0.12, 0.24, 0.355, 0.645, 0.76, 0.88, 1].forEach((u, i) => drawBerry(c, u * w, h * (i % 2 ? 0.2 : 0.31), 17));
      c.fillStyle = "#ffffff"; c.font = "bold 31px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("YOGURT", w / 2, h * 0.82);
    });
    const V = (p: number[][]) => p.map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(V([[0.29, 0.02], [0.41, 0.62]]), 56), M("breakfastYogurtCup", { map: label, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }, Phys)).rotation.y = Math.PI;
    const white = gloss("breakfastYogurtRim", 0xfffaf5, 0.3);
    lathe(g, [[0, 0], [0.275, 0], [0.29, 0.02]], white, 56);
    lathe(g, [[0.41, 0.62], [0.445, 0.626], [0.452, 0.64], [0.445, 0.654], [0.405, 0.654], [0.4, 0.62]], white, 56);
    // the yogurt: filled to the brim and spooned up into a soft swirl in the middle
    const prof: number[][] = [];
    for (let i = 0; i <= 28; i++) { const r = 0.405 * (1 - i / 28); prof.push([r, 0.632 + 0.09 * Math.pow(0.5 + 0.5 * Math.cos((Math.PI * r) / 0.405), 1.3)]); }
    const yo = lathe(g, prof, M("breakfastYogurt", { map: dustTex("breakfastYogurtTex2", "#ff6f9f", ["#e62e5e", "#ffa3c2"], 420), roughness: 0.28, emissive: 0x8a2a48, emissiveIntensity: 0.3 }), 72).geometry, yp = yo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < yp.count; i++) {
      const r = Math.hypot(yp.getX(i), yp.getZ(i)), a = Math.atan2(yp.getZ(i), yp.getX(i));
      yp.setY(i, yp.getY(i) + 0.02 * Math.sin(2 * a + 34 * r) * Math.sin(Math.PI * Math.min(1, r / 0.4)));
    }
    yo.computeVertexNormals(); planarUV(yo, 0.82);
    add(g, peeledLid(0.447, -0.33, 0.21), M("breakfastFoil", { color: 0xcfd8e2, metalness: 0.85, roughness: 0.3, emissive: 0x30343a, emissiveIntensity: 0.2, side: THREE.DoubleSide }), 0, 0.657, 0);
    // little plastic spoon: flat handle and an oval bowl, leaning to the right and back
    const spoon = sub(g, 0.1, 0.6, 0.04); spoon.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(0.36, 0.86, -0.36).normalize());
    const teal = M("breakfastSpoon", { color: 0x0aa39e, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0x06504d, emissiveIntensity: 0.25 }, Phys);
    const hollow = M("breakfastSpoonIn", { color: 0x067f7b, roughness: 0.5, emissive: 0x06504d, emissiveIntensity: 0.2 });
    C(spoon, 0.018, 0.031, 0.5, teal, 0, 0.25, 0, 20).scale.z = 0.24;
    S(spoon, 0.075, teal, 0, 0.54, 0, 1.2, 1.55, 0.28, 24, 16);
    S(spoon, 0.075, hollow, 0, 0.545, 0.012, 0.95, 1.28, 0.16, 24, 16);
    eyesAt(g, 0.08, [[-0.115, 0.4, 0.347, -0.3, -0.19, 0.93], [0.115, 0.4, 0.347, 0.3, -0.19, 0.93]]);
    flatten(g);
  },
  // Two bagels: a poppy seed one lying flat and a sesame one propped against it, hole to the front.
  bagel(g) {
    const flat = sub(g, 0.03, Br * BS, -0.13); flat.rotation.set(-Math.PI / 2, 0, 0.7);
    bagel(flat, 3, true);
    const lean = sub(g, -0.02, 0.341, 0.26); lean.rotation.set(-0.611, 0.1, 0.4, "YXZ");
    bagel(lean, 8, false);
    const a = 0.62; // eyes on the ring, either side of the hole
    eyesVia(g, lean, 0.075, [-1, 1].map((s) => { const p = V3(s * Math.cos(a) * BR, Math.sin(a) * BR, 0).applyAxisAngle(V3(0, 0, 1), -0.4); return [p.x, p.y, Br * BS + 0.002, 0, 0, 1]; }));
    flatten(g);
  },
  // A string of browned breakfast sausages folded into a little heap: three links on the plate, two on top.
  sausages(g) {
    const R = 0.1, y1 = R * 0.97;
    const links = [
      [[-0.43, y1, 0.25], [0.0, y1, 0.29], [0.4, y1, 0.245]],
      [[0.44, y1, 0.03], [0.02, y1, 0.0], [-0.4, y1, 0.035]],
      [[-0.45, y1, -0.2], [-0.02, y1, -0.235], [0.38, y1, -0.205]],
      [[0.37, y1 + 0.17, -0.125], [0.0, y1 + 0.172, -0.105], [-0.33, y1 + 0.17, -0.08]],
      [[-0.31, y1 + 0.147, 0.16], [0.03, y1 + 0.143, 0.142], [0.36, y1 + 0.147, 0.12]],
    ];
    const pts: THREE.Vector3[] = [];
    links.forEach((l, i) => {
      if (i) { // the twist of casing between two links swings out past their ends
        const a = links[i - 1][2], b = l[0], mx = (a[0] + b[0]) / 2;
        pts.push(V3(mx + Math.sign(mx) * 0.085, Math.max(0.03, Math.min(a[1], b[1]) * 0.75), (a[2] + b[2]) / 2));
      }
      for (const p of l) pts.push(V3(p[0], p[1], p[2]));
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const N = 1600, at: THREE.Vector3[] = [];
    for (let i = 0; i <= N; i++) at.push(curve.getPointAt(i / N));
    const near = (p: number[]) => { const q = V3(p[0], p[1], p[2]); let b = 0, bd = 1e9; at.forEach((o, i) => { const d = o.distanceToSquared(q); if (d < bd) { bd = d; b = i; } }); return b / N; };
    const spans = links.map((l) => [near(l[0]), near(l[2])]);
    const e = (R * 0.95) / curve.getLength();
    const radius = (t: number) => {
      for (const [a, b] of spans) if (t >= a && t <= b) {
        const d = Math.min(t - a, b - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
        return Math.max(0.013, R * cap * (1 + 0.05 * Math.sin((Math.PI * (t - a)) / (b - a))));
      }
      return 0.013;
    };
    const tex = canvasTex("breakfastSausageTex", 1024, 64, (c, w, h) => {
      c.fillStyle = "#e3b48c"; c.fillRect(0, 0, w, h); // pale twisted casing between the links
      for (const [a, b] of spans) {
        const x0 = a * w, x1 = b * w;
        c.fillStyle = "#b8452a"; c.fillRect(x0, 0, x1 - x0, h);
        for (let i = 0; i < 90; i++) {
          c.globalAlpha = 0.18 + Math.random() * 0.2; c.fillStyle = i % 3 ? "#7e2613" : "#de7a45";
          c.beginPath(); c.ellipse(x0 + Math.random() * (x1 - x0), Math.random() * h, 3 + Math.random() * 9, 2 + Math.random() * 6, 0, 0, 7); c.fill();
        }
        c.globalAlpha = 0.6; c.strokeStyle = "#4e1a0c"; c.lineWidth = 4; c.lineCap = "round"; // grill marks
        for (let i = 0; i < 5; i++) { const x = x0 + ((i + 0.6) / 5.2) * (x1 - x0), y = Math.random() * h * 0.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7, y + h * 0.36); c.stroke(); }
        c.globalAlpha = 1;
      }
    });
    add(g, taperTube(curve, radius, 440, 14), M("breakfastSausage", { map: tex, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys));
    const top = links[4][1], n = V3(0, 0.45, 0.89).normalize();
    eyesAt(g, 0.062, [-0.085, 0.085].map((x) => [top[0] + x, top[1] + n.y * R, top[2] + n.z * R, 0, n.y, n.z]));
  },
  // A whole avocado lying on its side and a half propped against it, stone still in.
  avocado(g) {
    const skin = avoSkin(), pts = avoPts();
    const whole = sub(g, 0.36, 0, -0.27); whole.rotation.set(0, 0.25, Math.PI / 2 + 0.3, "YXZ");
    add(whole, new THREE.LatheGeometry(pts, 48), skin);
    S(whole, 0.022, mat("breakfastAvoStem", 0x5a3a1a, 0.8), 0, 0.757, 0, 1, 0.6, 1, 10, 8);
    rest(whole);
    const half = sub(g, 0.03, 0, 0.36); half.rotation.set(-0.6, 0.12, 0, "YXZ");
    add(half, new THREE.LatheGeometry(pts, 28, Math.PI / 2, Math.PI), skin);
    const shape = new THREE.Shape();
    pts.forEach((p, i) => (i ? shape.lineTo(p.x, p.y) : shape.moveTo(p.x, p.y)));
    for (let i = pts.length - 2; i > 0; i--) shape.lineTo(-pts[i].x, pts[i].y);
    const face = new THREE.ShapeGeometry(shape), pos = face.attributes.position, uv = face.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.6 + 0.5, pos.getY(i) / 0.78);
    add(half, face, avoFlesh());
    S(half, 0.115, gloss("breakfastAvoPit", 0x8f4d1d, 0.3, { emissive: 0x2a1204, emissiveIntensity: 0.5 }), 0, 0.225, 0, 1, 1.08, 0.78);
    rest(half);
    eyesVia(g, half, 0.06, [[-0.078, 0.49, 0.003, 0, 0, 1], [0.078, 0.49, 0.003, 0, 0, 1]]);
    flatten(g);
  },
  // A beehive-shaped glass jar full of honey, wooden lid on, with a sticky dipper left on top and a run down the side.
  honeyjar(g) {
    const H = 0.64, lidTop = H + 0.145, honey = honeyMat();
    const jar: number[][] = [[0, 0]], core: number[][] = [[0, 0.025]];
    for (let i = 0; i <= 60; i++) { const t = i / 60; jar.push([hiveR(t), t * H]); if (t >= 0.04 && t <= 0.9) core.push([hiveR(t) - 0.014, t * H]); }
    jar.push([0.225, H + 0.025], [0.225, H + 0.06]); core.push([0, 0.9 * H]);
    lathe(g, core, honey, 56);
    lathe(g, jar, glassShell("breakfastHoneyGlass", 0xffd27a, 0.12, { emissiveIntensity: 0.05 }), 56);
    const wood = M("breakfastWood", { map: woodTex(), roughness: 0.7 });
    add(g, pillowCyl(0.262, 0.1, 0.03), wood, 0, H + 0.045, 0);
    // dipper lying across the lid, its grooved head toward the front left
    const d = sub(g, -0.13, lidTop + 0.072, 0.1); d.rotation.set(0, 0.6, -0.1, "YXZ");
    const hp: THREE.Vector2[] = [];
    for (let i = 0; i <= 36; i++) { const s = i / 36; hp.push(new THREE.Vector2(i === 0 || i === 36 ? 0 : 0.075 * Math.pow(Math.sin(Math.PI * s), 0.45) * (0.76 + 0.24 * Math.abs(Math.sin(Math.PI * 4.5 * s))), (s - 0.5) * 0.17)); }
    const head = new THREE.LatheGeometry(hp, 24); head.rotateZ(-Math.PI / 2); add(d, head, wood);
    const stick = new THREE.CylinderGeometry(0.017, 0.017, 0.5, 10); stick.rotateZ(Math.PI / 2); add(d, stick, wood, 0.31, 0, 0);
    S(d, 0.028, wood, 0.56, 0, 0, 1, 1, 1, 12, 8);
    // honey: a glob on the dipper, a puddle on the lid, and a run over the edge and down the glass
    S(g, 0.088, honey, -0.13, lidTop + 0.05, 0.1, 1.05, 0.62, 1.05);
    dome(g, 0.1, 0.02, honey, -0.125, lidTop - 0.002, 0.095);
    const ux = -0.79, uz = 0.61, at = (r: number, y: number) => V3(ux * r, y, uz * r);
    const run = new THREE.CatmullRomCurve3([at(0.2, lidTop + 0.012), at(0.256, lidTop + 0.004), at(0.274, lidTop - 0.04), at(0.272, H + 0.03),
      at(hiveR(0.92) + 0.014, 0.92 * H), at(hiveR(0.8) + 0.016, 0.8 * H), at(hiveR(0.7) + 0.014, 0.7 * H), at(hiveR(0.62) + 0.016, 0.62 * H)], false, "centripetal");
    add(g, taperTube(run, (t) => (t > 0.86 ? 0.022 + 0.014 * Math.sin(((t - 0.86) / 0.14) * Math.PI * 0.75) : 0.028 - 0.007 * t), 48, 10), honey);
    S(g, 0.034, honey, ux * (hiveR(0.62) + 0.016), 0.615 * H, uz * (hiveR(0.62) + 0.016), 1, 1.15, 1, 14, 10);
    const ey = 0.5 * H, er = hiveR(0.5), ex = 0.115, ez = Math.sqrt(er * er - ex * ex);
    eyesAt(g, 0.08, [[-ex, ey, ez, -0.3, 0, 0.95], [ex, ey, ez, 0.3, 0, 0.95]]);
    flatten(g);
  },
  // Zone finale: a towering club sandwich. Three slices of bread with lettuce, ham, cheese, tomato, a fried egg and bacon
  // squeezed between them, yolk running down the front, and an olive on a pick to hold it together.
  sandwich(g) {
    const W = 0.96, hw = 0.43;
    const mats = [M("breakfastBreadFace", { map: toastTex("breakfastBreadTex", "#d9a04e", "#e6bb72", "#f1d59c"), roughness: 0.88 }), crustMat()];
    const bread = (y: number, t: number, yaw: number, dx: number, dz: number) => {
      const s = sub(g, dx, y + t / 2, dz); s.rotation.y = yaw;
      add(s, sliceGeo(W, W, t), mats, 0, 0, W / 2).rotation.x = -Math.PI / 2;
    };
    const leafTex = wrap(canvasTex("breakfastLettuceTex", 64, 64, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#d9ec9a"); gr.addColorStop(0.5, "#7fcf3a"); gr.addColorStop(1, "#3f9e1e");
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = "#e4f4b0"; c.globalAlpha = 0.5; c.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(i * 16 + 8, h); c.lineTo(i * 16 + 2, 0); c.moveTo(i * 16 + 8, h); c.lineTo(i * 16 + 14, 0); c.stroke(); }
    }));
    const lettuce = M("breakfastLettuce", { map: leafTex, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x1c4a08, emissiveIntensity: 0.5 });
    const ham = mat("breakfastHam", 0xf27f96, 0.5, 0, { emissive: 0x5a1524, emissiveIntensity: 0.35 });
    const cheeseMat = mat("breakfastCheese", 0xffb21a, 0.45, 0, { emissive: 0x7a4200, emissiveIntensity: 0.35 });
    const tomato = gloss("breakfastTomato", 0xe3261a, 0.25, { emissive: 0x6a0800, emissiveIntensity: 0.35 });
    const yolk = yolkMat();
    const cheese = (y: number, yaw: number) => { // a square slice turned so its corners hang out over the sides
      const geo = new THREE.BoxGeometry(0.86, 0.022, 0.86, 16, 1, 16); geo.rotateY(Math.PI / 4 + yaw);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), m = Math.max(Math.abs(x), Math.abs(z)), over = m - hw;
        if (over > 0) { const k = (hw + over * 0.7) / m; pos.setXYZ(i, x * k, pos.getY(i) - over * 0.35 - over * over * 1.6, z * k); }
      }
      geo.computeVertexNormals(); add(g, geo, cheeseMat, 0, y, 0);
    };
    const tomatoes = (y: number, a0: number) => {
      const list: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) { const a = a0 + (i / 5) * TAU, r = 0.31 + (i % 2) * 0.04; list.push(place(pillowCyl(0.17, 0.042, 0.014, 0.02, 28), Math.cos(a) * r, y, Math.sin(a) * r)); }
      add(g, mergeGeometries(list), tomato);
    };
    const baconTex = canvasTex("breakfastBaconTex", 64, 64, (c, w, h) => {
      ["#9c2a17", "#f0c59a", "#b8361e", "#f3d0a8", "#8f2413"].forEach((col, i) => { c.fillStyle = col; c.fillRect(0, (i / 5) * h, w, h / 5 + 1); });
    });
    const baconMat = M("breakfastBacon", { map: baconTex, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3 }, Phys);
    const bacon = (x: number, y: number, z: number, yaw: number, len: number) => {
      const geo = new THREE.BoxGeometry(len, 0.02, 0.14, 56, 1, 2), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const px = pos.getX(i); pos.setY(i, pos.getY(i) + 0.024 * Math.sin(px * 30)); pos.setZ(i, pos.getZ(i) + 0.014 * Math.sin(px * 8 + 1)); }
      geo.computeVertexNormals(); add(g, place(geo, x, y, z, 0, yaw, 0), baconMat);
    };
    const drip = (x: number, y0: number, len: number, zf: number) => {
      const c = new THREE.CatmullRomCurve3([V3(x, y0 + 0.02, zf - 0.08), V3(x, y0, zf - 0.01), V3(x + 0.004, y0 - len * 0.5, zf + 0.014), V3(x, y0 - len, zf + 0.016)]);
      add(g, taperTube(c, (t) => 0.024 - 0.006 * t, 20, 8), yolk); S(g, 0.03, yolk, x, y0 - len, zf + 0.014, 1, 1.2, 0.8, 12, 8);
    };
    bread(0, 0.13, 0.05, 0, 0);
    add(g, ruffleGeo(0.15, 0.6, 9, 0.032, 0.05, 1), lettuce, 0, 0.15, 0);
    add(g, ruffleGeo(0.1, 0.55, 6, 0.022, 0.03, 4, 0.03), ham, 0.02, 0.185, 0);
    cheese(0.222, 0.3); tomatoes(0.232, 0.3);
    bread(0.275, 0.13, -0.07, 0.015, -0.01);
    add(g, ruffleGeo(0.15, 0.6, 8, 0.032, 0.05, 2.5), lettuce, 0, 0.425, 0);
    add(g, eggWhiteGeo(0.5, 0.035, [[2, 0.08, 1.2], [3, 0.08, 0.4], [5, 0.05, 2.3]]), eggWhiteMat(), 0, 0.445, 0);
    bacon(0, 0.5, 0.26, 0.04, 1.1); bacon(-0.2, 0.5, 0, Math.PI / 2 + 0.1, 1.12); bacon(0.22, 0.5, -0.02, Math.PI / 2 - 0.08, 1.1);
    cheese(0.535, 1.1); tomatoes(0.545, 1.4);
    drip(0.17, 0.44, 0.13, 0.482); drip(-0.24, 0.44, 0.07, 0.453);
    const ty = 0.588, tt = 0.17, topY = ty + tt;
    bread(ty, tt, 0.06, -0.01, 0.01);
    C(g, 0.011, 0.011, 0.36, mat("breakfastPick", 0xe2c08a, 0.7), 0.02, topY + 0.14, 0, 8);
    S(g, 0.072, gloss("breakfastOlive", 0x86a01c, 0.2, { emissive: 0x2a3a04, emissiveIntensity: 0.4 }), 0.02, topY + 0.066, 0, 1, 0.92, 1);
    const red = gloss("breakfastPimento", 0xe3261a, 0.25, { emissive: 0x6a0800, emissiveIntensity: 0.35 });
    S(g, 0.03, red, 0.02, topY + 0.126, 0, 1, 0.5, 1, 12, 8);
    add(g, flute(new THREE.CylinderGeometry(0.055, 0.012, 0.075, 20, 1, false), 8, 0.2), red, 0.02, topY + 0.285, 0);
    eyesAt(g, 0.078, [[-0.13, ty + tt / 2, 0.5, 0, 0, 1], [0.13, ty + tt / 2, 0.486, 0, 0, 1]]);
    flatten(g);
  },
};
