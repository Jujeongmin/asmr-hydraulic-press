// Zone 36: Farm Shop. Farm food straight from the stall: cheese sinks, jars shatter, sacks sag.
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, lathe, sub, mat, gloss, glassShell, pillowProfile, pillowCyl, blobGeo, flute, eggGeo,
  eyesAt, canvasTex, woodTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2;
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Signed power: squares off a circle into a rounded box (e < 1). */
const sp = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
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
/** Grid of (rows + 1) x W points as one smooth skin; the first and last column are the same line (the seam). */
function skin(pos: number[], uv: number[], idx: number[], rows: number, W: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) { // same normal on both sides of the seam, so no line shows
    const a = i * W, b = a + W - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return geo;
}
/** Closed skin stretched along x: fn(s, th) gives a point for s = -1..1 (end to end) and th = angle round the x axis (0 = front). */
function hull(rows: number, seg: number, fn: (s: number, th: number) => number[]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const p = fn((i / rows) * 2 - 1, (j / seg) * TAU - Math.PI / 2); // the seam runs along the bottom
    pos.push(p[0], p[1], p[2]); uv.push(i / rows, j / seg);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = skin(pos, uv, idx, rows, W), n = geo.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= seg; j++) { n.setXYZ(j, -1, 0, 0); n.setXYZ(rows * W + j, 1, 0, 0); }
  return geo;
}
type Prof = (t: number) => number[]; // t 0 (bottom) .. 1 (top) -> [radius, height]
/** Surface of revolution whose radius can change with the angle (lumps, corners). a = 0 is the front (+z); the seam is at the back. */
function revolve(prof: Prof, rows = 36, seg = 56, mod?: (a: number, t: number) => number, a0 = -Math.PI, a1 = Math.PI) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, [r, y] = prof(t);
    for (let j = 0; j <= seg; j++) {
      const a = a0 + (j / seg) * (a1 - a0), k = Math.max(0, r) * (mod ? mod(a, t) : 1);
      pos.push(Math.sin(a) * k, y, Math.cos(a) * k); uv.push(j / seg, t);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  if (a1 - a0 < TAU - 1e-3) { // an open patch (a label, a stencil): no seam to close
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  const geo = skin(pos, uv, idx, rows, W), n = geo.attributes.normal as THREE.BufferAttribute;
  if (prof(0)[0] < 1e-4) for (let j = 0; j <= seg; j++) n.setXYZ(j, 0, -1, 0);
  if (prof(1)[0] < 1e-4) for (let j = 0; j <= seg; j++) n.setXYZ(rows * W + j, 0, 1, 0);
  return geo;
}
/** Smooth profile through hand-placed [radius, height] points. */
const spline = (pts: number[][]): Prof => {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))), v = new THREE.Vector2();
  return (t) => { c.getPoint(Math.max(0, Math.min(1, t)), v); return [Math.max(0, v.x), Math.max(0, v.y)]; };
};
/** Lathe whose seam is at the back; `hem(i, phi)` may move the points of each profile (for cloth that hangs unevenly). */
function drape(pts: number[][], seg: number, hem: (j: number, phi: number, r: number, y: number) => number[]) {
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, Math.PI, TAU);
  const pos = geo.attributes.position as THREE.BufferAttribute, n = pts.length;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) {
    const phi = Math.PI + (i / seg) * TAU, [r, y] = hem(j, phi, pts[j][0], pts[j][1]);
    pos.setXYZ(i * n + j, Math.sin(phi) * r, y, Math.cos(phi) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- textures ----------
const tiled = (t: THREE.Texture, rx: number, ry: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
/** Red and white gingham cloth. */
const gingham = (key: string, rx: number, ry: number) => tiled(canvasTex(key, 64, 64, (c, w, h) => {
  c.fillStyle = "#fff4ea"; c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(208,24,38,0.58)"; c.fillRect(0, 0, w / 2, h); c.fillRect(0, 0, w, h / 2);
}), rx, ry);
/** Straw: long pale and dark stalks lying mostly one way. Tiles in both directions. */
const strawTex = (key: string, rx: number, ry: number) => tiled(canvasTex(key, 512, 256, (c, w, h) => {
  c.fillStyle = "#b9860f"; c.fillRect(0, 0, w, h); c.lineCap = "round";
  const cols = ["#f4d35e", "#e0b030", "#9c6d0c", "#fbe588", "#7e560a", "#d9a520", "#edc142"];
  for (let i = 0; i < 1700; i++) {
    c.strokeStyle = cols[i % cols.length]; c.globalAlpha = 0.55 + Math.random() * 0.45; c.lineWidth = 1.2 + Math.random() * 2.6;
    const x = Math.random() * w, y = Math.random() * h, l = 30 + Math.random() * 100, a = (Math.random() - 0.5) * 0.5;
    for (const ox of [0, -w]) for (const oy of [0, -h, h]) {
      c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke();
    }
  }
  c.globalAlpha = 1;
}), rx, ry);
/** Wicker: rows of fat strands going over and under. */
const wickerTex = (key: string, rx: number, ry: number) => tiled(canvasTex(key, 128, 128, (c, w, h) => {
  c.fillStyle = "#5c3410"; c.fillRect(0, 0, w, h);
  for (let r = 0; r < 4; r++) for (let k = -1; k < 5; k++) {
    const x = (k + (r % 2) * 0.5) * 32 + 16, y = r * 32 + 16;
    const gr = c.createLinearGradient(0, y - 13, 0, y + 13);
    gr.addColorStop(0, "#8a5518"); gr.addColorStop(0.35, "#e2a548"); gr.addColorStop(0.6, "#c98a32"); gr.addColorStop(1, "#7a4a14");
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, 17, 13, 0, 0, 7); c.fill();
  }
}), rx, ry);
/** Honeycomb seen from the front: wax walls, cells full of dark honey, a patch of capped cells. */
const combTex = () => tiled(canvasTex("dairyCombTex", 512, 512, (c, w, h) => {
  c.fillStyle = "#e6a416"; c.fillRect(0, 0, w, h);
  const R = 33, dx = R * 1.5, dy = R * Math.sqrt(3);
  const hex = (x: number, y: number, r: number) => { c.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); };
  for (let col = -1; col < w / dx + 1; col++) for (let row = -1; row < h / dy + 1; row++) {
    const x = col * dx, y = row * dy + (col & 1 ? dy / 2 : 0);
    const capped = Math.hypot(x - w * 0.82, y - h * 0.3) < 70 + Math.random() * 30;
    if (capped) { c.fillStyle = "#edc04e"; hex(x, y, R * 0.8); continue; }
    c.fillStyle = "#7e3c00"; hex(x, y, R * 0.8);
    c.fillStyle = "#b25e02"; hex(x, y + 3, R * 0.6);
    c.fillStyle = "rgba(255,226,140,0.75)"; c.beginPath(); c.ellipse(x - R * 0.22, y - R * 0.28, R * 0.2, R * 0.1, -0.5, 0, 7); c.fill();
  }
}), 1, 1);
/** Cut face of the cheese wheel: yellow paste with small holes, red wax at the rim. u = out from the middle, v = up. */
const pasteTex = () => canvasTex("dairyPasteTex", 256, 128, (c, w, h) => {
  c.fillStyle = "#f2b422"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { c.globalAlpha = 0.3; c.fillStyle = i % 2 ? "#ffd155" : "#dc9a14"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  c.globalAlpha = 1;
  for (const [x, y, r] of [[40, 40, 9], [78, 86, 12], [120, 34, 7], [150, 78, 10], [196, 48, 11], [212, 96, 6], [98, 58, 5], [24, 92, 6], [170, 24, 5]]) {
    c.fillStyle = "#b9740a"; c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, 7); c.fill();
    c.fillStyle = "#e0a018"; c.beginPath(); c.ellipse(x, y + r * 0.3, r * 0.75, r * 0.5, 0, 0, 7); c.fill();
  }
  c.fillStyle = "#c4141c"; c.fillRect(w - 9, 0, 9, h); c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6);
});
/** Loaf crust by height: pale golden sides from the tin, dark brown on top. */
const crustTex = () => canvasTex("dairyCrustTex", 256, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, "#bd8232"); gr.addColorStop(0.4, "#c98a36"); gr.addColorStop(0.56, "#a55a18"); gr.addColorStop(0.72, "#7e3c0e"); gr.addColorStop(1, "#642c08");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 3200; i++) { c.globalAlpha = 0.22; c.fillStyle = i % 3 ? "#f1c88a" : "#6e3a10"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  c.globalAlpha = 1;
});
/** Apple skin: deep red with paler streaks running stem to base, a yellow blush on one side, green-gold round the stem. */
const appleTex = () => canvasTex("dairyAppleTex", 256, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, "#a80c16"); gr.addColorStop(0.5, "#d0121d"); gr.addColorStop(0.86, "#c8201a"); gr.addColorStop(1, "#b9a428");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  const bl = c.createRadialGradient(w * 0.3, h * 0.4, 4, w * 0.3, h * 0.4, 70);
  bl.addColorStop(0, "rgba(246,190,60,0.7)"); bl.addColorStop(1, "rgba(246,190,60,0)");
  c.fillStyle = bl; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    c.strokeStyle = i % 2 ? "#ee5a44" : "#8f0a12"; c.globalAlpha = 0.16; c.lineWidth = 1 + Math.random() * 2;
    const x = Math.random() * w, y = h * (0.1 + Math.random() * 0.6);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 6, y + 30 + Math.random() * 60); c.stroke();
  }
  c.globalAlpha = 0.5; c.fillStyle = "#ffd9a0";
  for (let i = 0; i < 90; i++) c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  c.globalAlpha = 1;
});
/** Gherkin skin: dark green with paler stripes along it and pale warts. */
const pickleTex = () => canvasTex("dairyPickleTex", 128, 128, (c, w, h) => {
  c.fillStyle = "#4f7d18"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#86ad30" : "#3a6210"; c.globalAlpha = 0.5; c.fillRect((i / 16) * w + Math.random() * 3, 0, 3 + Math.random() * 3, h); }
  c.globalAlpha = 0.85; c.fillStyle = "#b5d264";
  for (let i = 0; i < 70; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 1.5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
});
/** Burlap: coarse open weave. */
const burlapTex = (key: string, rx: number, ry: number) => tiled(canvasTex(key, 64, 64, (c, w, h) => {
  c.fillStyle = "#b88a48"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = "#86602a"; c.fillRect(i * 8, 0, 2, h); c.fillRect(0, i * 8, w, 2);
    c.fillStyle = "#d8b272"; c.fillRect(i * 8 + 4, 0, 2, h); c.fillRect(0, i * 8 + 4, w, 1.5);
  }
  for (let i = 0; i < 260; i++) { c.globalAlpha = 0.3; c.fillStyle = i % 2 ? "#e2c088" : "#7a5622"; c.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  c.globalAlpha = 1;
}), rx, ry);
/** A heap of grain: small pale and dark kernels. */
const grainTex = () => tiled(canvasTex("dairyGrainTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#c9932a"; c.fillRect(0, 0, w, h);
  const cols = ["#f0c858", "#e2b040", "#b07a1c", "#f7d878", "#d59f30"];
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = cols[i % cols.length]; const x = Math.random() * w, y = Math.random() * h;
    for (const ox of [0, -w]) for (const oy of [0, -h]) { c.beginPath(); c.ellipse(x + ox, y + oy, 5.5, 2.8, Math.random() * 3.14, 0, 7); c.fill(); }
  }
}), 5, 3);
/** Words on a see-through ground (stencils, printed sacks): everything except what `draw` paints stays clear. */
const printTex = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => canvasTex(key, w, h, draw);
const printMat = (key: string, map: THREE.Texture) => M(key, { map, transparent: true, alphaTest: 0.35, roughness: 0.9 });
/** Paper label with a border and one word. */
const wordTex = (key: string, word: string, bg: string, fg: string, edge: string) => canvasTex(key, 512, 200, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = edge; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28);
  c.fillStyle = fg; c.font = "bold 96px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(word, w / 2, h / 2 + 6);
});

// ---------- shared materials ----------
const strawBits = () => mat("dairyStrawBit", 0xf0c94e, 0.8, 0, { emissive: 0x5a4200, emissiveIntensity: 0.25 });
const twineMat = () => mat("dairyTwine", 0xb98a4e, 0.9);
/** Low-poly apple with dimples at both ends, centred on its middle; about 1.84 r tall. */
function appleLo(r: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, a = -Math.PI / 2 + t * Math.PI;
    const x = r * Math.cos(a) * (1 + 0.1 * Math.sin(t * Math.PI)) * (1 - 0.12 * (1 - t));
    const y = r * Math.sin(a) * 0.92 - (t > 0.88 ? (t - 0.88) * r * 1.5 : 0) + (t < 0.1 ? (0.1 - t) * r * 0.8 : 0);
    pts.push(new THREE.Vector2(Math.max(0.0001, x), y));
  }
  return new THREE.LatheGeometry(pts, 20);
}

export const dairy: Record<string, Builder> = {
  // A wheel of cheese in red wax with one slice pulled out, so the yellow paste and its little holes show.
  cheesewheel(g) {
    const R = 0.46, H = 0.32, A0 = 0.5, A1 = 1.62; // the cut runs from A0 to A1 (angles from the front, toward +x)
    const wax = gloss("dairyWax", 0xc4141c, 0.32, { emissive: 0x4a0508, emissiveIntensity: 0.35 });
    const paste = M("dairyPaste", { map: pasteTex(), roughness: 0.6, side: THREE.DoubleSide, emissive: 0x5a3800, emissiveIntensity: 0.25 });
    const prof = pillowProfile(R, H, 0.07, 0.02);
    const cut = () => {
      const geo = new THREE.ShapeGeometry(new THREE.Shape(prof));
      const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (R * 1.03), pos.getY(i) / H);
      return geo;
    };
    const part = (p: G, from: number, len: number, seg: number) => {
      add(p, new THREE.LatheGeometry(prof, seg, from, len), wax);
      for (const a of [from, from + len]) add(p, cut(), paste).rotation.y = a - Math.PI / 2;
    };
    part(g, A1, TAU - (A1 - A0), 56);
    const am = (A0 + A1) / 2, slice = sub(g, Math.sin(am) * 0.2, 0, Math.cos(am) * 0.2); slice.rotation.y = 0.14;
    part(slice, A0 + 0.02, A1 - A0 - 0.04, 14);
    // round paper sticker on top
    const sticker = canvasTex("dairyWheelSticker", 128, 128, (c, w) => {
      c.fillStyle = "#f8ecc8"; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, 7); c.fill();
      c.strokeStyle = "#c4141c"; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, w / 2, w * 0.4, 0, 7); c.stroke();
      c.fillStyle = "#c4141c"; c.font = "bold 30px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("FARM", w / 2, w / 2 + 2);
    });
    const st = add(g, new THREE.CircleGeometry(0.125, 28), M("dairyWheelStickerM", { map: sticker, roughness: 0.7, transparent: true, alphaTest: 0.5 }), -0.15, H + 0.002, 0.02);
    st.rotation.set(-Math.PI / 2, 0, 0.25);
    const eye = (a: number) => [Math.sin(a) * R * 1.02, 0.165, Math.cos(a) * R * 1.02, Math.sin(a), 0, Math.cos(a)];
    eyesAt(g, 0.07, [eye(-0.44), eye(-0.06)]);
  },
  // Old-fashioned glass milk bottle: full of milk, a red foil cap pressed over the lip, a blue paper label.
  milkbottle(g) {
    const milk = mat("dairyMilk", 0xfbf7ec, 0.35, 0, { emissive: 0x77746a, emissiveIntensity: 0.35 });
    lathe(g, [[0, 0.02], [0.265, 0.02], [0.288, 0.08], [0.288, 0.55], [0.278, 0.62], [0.24, 0.7], [0.172, 0.78], [0.132, 0.84], [0.122, 0.9], [0, 0.9]], milk, 40);
    lathe(g, [[0, 0.004], [0.27, 0.004], [0.3, 0.03], [0.31, 0.08], [0.31, 0.55], [0.3, 0.62], [0.262, 0.7], [0.192, 0.78], [0.152, 0.84], [0.14, 0.92], [0.146, 0.97], [0.166, 0.985], [0.166, 1.015]],
      glassShell("dairyMilkGlass", 0xd6efff, 0.24), 48);
    const foil = M("dairyFoil", { color: 0xd8202a, metalness: 0.55, roughness: 0.3, emissive: 0x5a060a, emissiveIntensity: 0.5 });
    add(g, flute(pillowCyl(0.178, 0.075, 0.03, 0, 64), 22, 0.025), foil, 0, 0.965, 0);
    const label = canvasTex("dairyMilkLabel", 512, 256, (c, w, h) => {
      c.fillStyle = "#1c66cf"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff"; c.fillRect(0, 22, w, 10); c.fillRect(0, h - 32, w, 10);
      c.font = "bold 120px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("MILK", w / 2, h / 2 + 6);
    });
    add(g, new THREE.CylinderGeometry(0.313, 0.313, 0.27, 40, 1, true, -1.15, 2.3), M("dairyMilkLabelM", { map: label, roughness: 0.6, emissive: 0x0a2a66, emissiveIntensity: 0.3 }), 0, 0.27, 0);
    const ez = Math.sqrt(0.31 * 0.31 - 0.1 * 0.1);
    eyesAt(g, 0.075, [[-0.1, 0.56, ez, -0.32, 0, 0.95], [0.1, 0.56, ez, 0.32, 0, 0.95]]);
  },
  // A broken slab of honeycomb leaning on a second piece: six-sided cells full of honey, honey running down the front into a puddle.
  honeycomb(g) {
    const tex = combTex();
    const comb = M("dairyComb", { map: tex, bumpMap: tex, bumpScale: 1.4, roughness: 0.6, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
    const wax = mat("dairyCombWax", 0xd58f14, 0.5, 0, { emissive: 0x6a3c00, emissiveIntensity: 0.35 });
    const honey = M("dairyHoney", { color: 0xd06c00, roughness: 0.12, transparent: true, opacity: 0.9, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.6, emissive: 0x8a4200, emissiveIntensity: 0.32 }, Phys);
    // the sheet of honey on the slab faces the lamps head on: kept soft, or it glares white
    const glaze = M("dairyHoneyGlaze", { color: 0xcf6a00, roughness: 0.55, transparent: true, opacity: 0.9, envMapIntensity: 0.25, emissive: 0x8a4200, emissiveIntensity: 0.35 });
    const chunk = (p: G, outline: number[][], depth: number, off: number) => {
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, steps: 1 });
      const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5 + off, pos.getY(i) + 0.1 + off * 0.7);
      return add(p, geo, [comb, wax]);
    };
    // the piece lying at the back: the big slab leans on it
    const back = sub(g, 0.03, 0.025, -0.26); back.rotation.set(-Math.PI / 2, 0, 0.12);
    chunk(back, [[-0.3, -0.2], [0.24, -0.22], [0.34, -0.02], [0.2, 0.2], [-0.22, 0.18], [-0.37, 0.0]], 0.16, 0.37);
    // the big slab, cells facing forward
    const top = [[-0.44, 0.34], [-0.29, 0.59], [-0.04, 0.68], [0.24, 0.64], [0.39, 0.47], [0.44, 0.2]];
    const slab = sub(g, 0, 0.024, 0.06); slab.rotation.x = -0.32;
    chunk(slab, [[-0.4, 0], [0.38, 0], ...top.slice().reverse()], 0.14, 0);
    // honey over the top edge, running down in drips
    const topY = (x: number) => { for (let i = 1; i < top.length; i++) if (x <= top[i][0]) { const [x0, y0] = top[i - 1], [x1, y1] = top[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return 0.2; };
    const drips = [[-0.3, 0.2, 0.036], [0.0, 0.47, 0.038], [0.18, 0.08, 0.034], [0.31, 0.25, 0.036]];
    const botY = (x: number) => { let y = 0.5 + 0.025 * Math.sin(11 * x); for (const [dx, len, wd] of drips) y -= len * Math.exp(-Math.pow((x - dx) / wd, 4)); return Math.min(y, topY(x) - 0.06); };
    const pts: THREE.Vector2[] = [], N = 110;
    for (let i = 0; i <= N; i++) { const x = -0.43 + (0.86 * i) / N; pts.push(new THREE.Vector2(x, topY(x) + 0.018)); }
    for (let i = N; i >= 0; i--) { const x = -0.43 + (0.86 * i) / N; pts.push(new THREE.Vector2(x, botY(x))); }
    add(slab, new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 3, steps: 1 }), glaze, 0, 0, 0.168);
    for (const [dx, len, wd] of drips) if (len < 0.4) S(slab, wd * 1.2, honey, dx, 0.5 - len + wd * 0.7, 0.178, 1, 1.25, 0.5, 14, 10); // the fat drop at the end of each drip
    // the puddle, and a crumb of comb that broke off into it
    const pool = add(g, blobGeo(0.42, 0.03, [[2, 0.1, 0.5], [3, 0.1, 1.7], [5, 0.05, 0.3]]), honey, 0.02, 0, 0.3); pool.scale.z = 0.62;
    const bit = sub(g, 0.36, 0.03, 0.4); bit.rotation.set(-Math.PI / 2, 0, 0.7);
    chunk(bit, [[-0.08, -0.06], [0.07, -0.07], [0.1, 0.03], [0.0, 0.08], [-0.09, 0.04]], 0.05, 0.2);
    eyesAt(slab, 0.07, [[-0.125, 0.27, 0.167], [0.125, 0.27, 0.167]]);
  },
  // A whole tin loaf: three round humps on top where the dough rose, dark crust above, pale golden sides.
  breadloaf(g) {
    const L = 0.98, W = 0.52, H = 0.4, HUMP = 0.2, TOP = H + HUMP;
    const geo = hull(60, 44, (s, th) => {
      const u = s * (1.5 - 0.5 * s * s), k = Math.pow(1 - Math.pow(Math.abs(u), 10), 0.1), x = (u * L) / 2;
      let y = H / 2 + (sp(Math.sin(th), 0.5) * H * k) / 2, z = (sp(Math.cos(th), 0.5) * W * k) / 2;
      const hump = Math.pow(Math.abs(Math.sin(3 * Math.PI * (x / L + 0.5))), 0.5);
      y += sstep(H * 0.5, H, y) * HUMP * (0.08 + 0.92 * hump) * k;
      z *= 1 + 0.09 * Math.exp(-(((y - H * 0.86) / (H * 0.17)) ** 2)); // the shoulder that rose over the edge of the tin
      return [x, y, z];
    });
    const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / L + 0.5, Math.min(0.99, pos.getY(i) / TOP));
    const tex = crustTex();
    const loaf = sub(g); loaf.rotation.y = -0.22;
    add(loaf, geo, M("dairyCrust", { map: tex, roughness: 0.8, sheen: 0.2, sheenColor: 0xffd9a0, sheenRoughness: 0.7, envMapIntensity: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 }, Phys));
    eyesAt(loaf, 0.078, [[-0.11, 0.2, W / 2 + 0.002], [0.11, 0.2, W / 2 + 0.002]]);
  },
  // A small square bale of straw, squeezed in by two loops of twine, with loose stalks sticking out everywhere.
  haybale(g) {
    const L = 1.0, W = 0.6, H = 0.52, TW = 0.24, E = 0.42;
    const pinch = (x: number) => 1 - 0.065 * (Math.exp(-(((x - TW) / 0.035) ** 2)) + Math.exp(-(((x + TW) / 0.035) ** 2)));
    const at = (x: number, th: number, k: number) => [x, H / 2 + (sp(Math.sin(th), E) * H * k) / 2, (sp(Math.cos(th), E) * W * k) / 2];
    const geo = hull(72, 44, (s, th) => {
      const u = s * (1.5 - 0.5 * s * s), k = Math.pow(1 - Math.pow(Math.abs(u), 12), 1 / 12), x = (u * L) / 2;
      return at(x, th, k * pinch(x) * (1 + 0.012 * Math.sin(37 * x + 5 * th) + 0.01 * Math.sin(23 * x - 7 * th + 1)));
    });
    const tex = strawTex("dairyHayTex", 1, 3);
    add(g, geo, M("dairyHay", { map: tex, bumpMap: tex, bumpScale: 2.5, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }));
    const twine = mat("dairyBaleTwine", 0xd23a1e, 0.75, 0, { emissive: 0x5a1004, emissiveIntensity: 0.4 });
    for (const x0 of [-TW, TW]) {
      const loop: THREE.Vector3[] = [];
      for (let i = 0; i < 40; i++) { const p = at(x0, (i / 40) * TAU, pinch(x0) * 1.012); loop.push(V3(p[0], p[1], p[2])); }
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 96, 0.013, 6, true), twine);
    }
    // loose stalks: half in the bale, half out, plus a few that fell on the plate
    const rnd = rng(31), stalks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 54; i++) {
      const len = 0.1 + rnd() * 0.14, st = new THREE.CylinderGeometry(0.006, 0.007, len, 5), end = i < 16;
      const x = end ? (i % 2 ? 1 : -1) * (L / 2 - 0.02) : (rnd() - 0.5) * (L - 0.16), th = end ? rnd() * TAU : 0.35 + rnd() * 2.6; // the long sides: front, top and back only
      const p = at(x, th, end ? 0.3 + rnd() * 0.55 : 0.99);
      stalks.push(place(st, p[0], p[1], p[2], (rnd() - 0.5) * 1.1, 0, Math.PI / 2 + (rnd() - 0.5) * 0.9));
    }
    for (const [x, z, ry] of [[-0.38, 0.4, 0.3], [0.2, 0.44, -0.5], [0.46, 0.36, 1.1], [-0.1, 0.47, 0.1], [-0.52, 0.2, 1.3], [0.0, -0.4, 0.4]]) {
      stalks.push(place(new THREE.CylinderGeometry(0.006, 0.007, 0.2, 5), x, 0.007, z, 0, ry, Math.PI / 2));
    }
    add(g, mergeGeometries(stalks), strawBits());
    eyesAt(g, 0.078, [[-0.105, 0.29, W / 2 + 0.003], [0.105, 0.29, W / 2 + 0.003]]);
  },
  // Wicker basket lined with a gingham cloth and heaped with brown and white eggs on straw.
  eggbasket(g) {
    const wick = wickerTex("dairyWickerTex", 11, 4);
    const wicker = M("dairyWicker", { map: wick, bumpMap: wick, bumpScale: 2.5, roughness: 0.75, emissive: 0xffffff, emissiveMap: wick, emissiveIntensity: 0.1 });
    const band = mat("dairyWickerBand", 0x8a5518, 0.7, 0, { emissive: 0x2a1604, emissiveIntensity: 0.4 });
    lathe(g, [[0, 0.012], [0.29, 0.012], [0.33, 0.03], [0.37, 0.14], [0.42, 0.3], [0.455, 0.43], [0.47, 0.455], [0.45, 0.475], [0.4, 0.44]], wicker, 56);
    add(g, new THREE.TorusGeometry(0.305, 0.024, 8, 48), band, 0, 0.024, 0).rotation.x = Math.PI / 2;
    const handle = add(g, new THREE.TorusGeometry(0.465, 0.026, 10, 48, Math.PI), band, 0, 0.44, 0); handle.scale.z = 1.7;
    // the cloth: tucked inside, folded over the rim, its four corners hanging down between the eyes and the handle
    const cloth = drape([[0.36, 0.4], [0.43, 0.47], [0.475, 0.497], [0.505, 0.487], [0.515, 0.45], [0.521, 0.41], [0.527, 0.375]], 96, (j, phi, r, y) => {
      const f = Math.max(0, j - 3) / 3, corner = Math.pow(Math.abs(Math.sin(2 * phi)), 3);
      return [r + f * (0.012 * Math.sin(9 * phi) + 0.012 * corner), y - f * (0.115 * corner + 0.012 * Math.sin(9 * phi + 1))];
    });
    add(g, cloth, M("dairyClothBasket", { map: gingham("dairyGinghamBasket", 22, 2), roughness: 0.85, side: THREE.DoubleSide, emissive: 0x401010, emissiveIntensity: 0.25 }));
    C(g, 0.41, 0.41, 0.04, M("dairyNest", { map: strawTex("dairyNestTex", 2, 2), roughness: 0.9 }), 0, 0.4, 0, 32);
    const speck = canvasTex("dairyEggSpeck", 128, 128, (c, w, h) => {
      c.fillStyle = "#c98450"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) { c.globalAlpha = 0.35; c.fillStyle = i % 2 ? "#a8683a" : "#dea070"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.globalAlpha = 1;
    });
    const shells = [
      M("dairyEggBrown", { map: speck, roughness: 0.5, emissive: 0x3a1c08, emissiveIntensity: 0.3 }),
      mat("dairyEggCream", 0xf6e7cc, 0.45, 0, { emissive: 0x6a5a40, emissiveIntensity: 0.3 }),
      mat("dairyEggTan", 0xe2b488, 0.5, 0, { emissive: 0x4a2c14, emissiveIntensity: 0.3 }),
    ];
    // [angle round the basket, how far out, height, heading, tilt up, shell]
    const eggs = [[0.3, 0.26, 0.5, 1.2, 0.2, 0], [1.35, 0.26, 0.5, 0.2, 0.35, 1], [2.4, 0.25, 0.5, 2.0, 0.1, 2], [3.45, 0.26, 0.5, 0.9, 0.3, 1], [4.5, 0.25, 0.5, 2.6, 0.2, 0], [5.5, 0.26, 0.5, 0.4, 0.3, 1],
      [0.9, 0.11, 0.63, 2.4, 0.5, 1], [3.0, 0.12, 0.63, 0.7, 0.4, 0], [5.0, 0.1, 0.64, 1.6, 0.7, 2], [0, 0, 0.5, 0, 1.5, 0]];
    for (const [a, rad, y, head, tilt, shell] of eggs) {
      add(g, eggGeo(0.1, 18).translate(0, -0.11, 0), shells[shell], Math.sin(a) * rad, y, Math.cos(a) * rad).rotation.set(0, head, Math.PI / 2 - tilt);
    }
    eyesAt(g, 0.07, [[-0.1, 0.19, 0.374, -0.26, -0.26, 0.93], [0.1, 0.19, 0.374, 0.26, -0.26, 0.93]]);
  },
  // Slatted wooden crate heaped with red apples: you can see them between the slats and piled over the top.
  applecrate(g) {
    const W = 0.94, D = 0.64, T = 0.03, lo = 0.08, hi = 0.33;
    const boards: THREE.BufferGeometry[] = [], rnd = rng(5);
    const board = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => boards.push(place(new RoundedBoxGeometry(w, h, d, 2, 0.008), x, y, z, 0, 0, rz));
    for (const sz of [-1, 1]) for (const y of [lo, hi]) board(W, 0.15, T, 0, y, sz * (D / 2 - T / 2), (rnd() - 0.5) * 0.02);
    for (const sx of [-1, 1]) for (const y of [lo, hi]) board(T, 0.15, D - 2 * T, sx * (W / 2 - T / 2), y, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) board(0.05, 0.42, 0.05, sx * (W / 2 - T - 0.025), 0.21, sz * (D / 2 - T - 0.025));
    for (const z of [-0.19, 0, 0.19]) board(W - 2 * T, 0.02, 0.17, 0, 0.02, z);
    add(g, mergeGeometries(boards), M("dairyCrateWood", { map: woodTex(), color: 0xf2d6a6, roughness: 0.8, emissive: 0x3a2208, emissiveIntensity: 0.3 }));
    const nails: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const y of [lo, hi]) for (const dy of [-0.035, 0.035]) nails.push(new THREE.SphereGeometry(0.01, 8, 6).translate(sx * (W / 2 - 0.05), y + dy, D / 2 + 0.001));
    add(g, mergeGeometries(nails), mat("dairyNail", 0x4a4a50, 0.4, 0.7));
    const stencil = printTex("dairyCrateStencil", 512, 128, (c, w, h) => {
      c.fillStyle = "#8a1a14"; c.font = "bold 92px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("APPLES", w / 2, h / 2 + 6);
    });
    add(g, new THREE.PlaneGeometry(0.52, 0.13), printMat("dairyCrateStencilM", stencil), 0, lo, D / 2 + 0.002);
    // the apples: two layers inside, two on top
    const tex = appleTex(), fruit: THREE.BufferGeometry[] = [], stems: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
    const apple = (x: number, y: number, z: number, r: number, leaf = false) => {
      const rx = (rnd() - 0.5) * 0.8, rz = (rnd() - 0.5) * 0.8, ry = rnd() * TAU, cy = y + r * 0.9;
      fruit.push(place(appleLo(r).rotateY(ry), x, cy, z, rx, 0, rz));
      stems.push(place(new THREE.CylinderGeometry(0.009, 0.013, 0.09, 6).translate(0.004, r * 0.8 + 0.03, 0), x, cy, z, rx, 0, rz));
      if (leaf) leaves.push(place(new THREE.SphereGeometry(0.06, 10, 6).scale(1, 0.12, 0.5).translate(0.06, r * 0.84 + 0.035, 0), x, cy, z, rx, ry, rz));
    };
    for (const x of [-0.3, 0, 0.3]) for (const z of [-0.155, 0.155]) apple(x + (rnd() - 0.5) * 0.02, 0.03, z + (rnd() - 0.5) * 0.02, 0.135);
    for (const x of [-0.29, 0.01, 0.3]) for (const z of [-0.14, 0.16]) apple(x + (rnd() - 0.5) * 0.03, 0.245, z + (rnd() - 0.5) * 0.03, 0.135 + rnd() * 0.01);
    apple(-0.16, 0.43, 0.03, 0.14, true); apple(0.15, 0.44, -0.03, 0.135); apple(0.0, 0.42, 0.2, 0.125, true);
    add(g, mergeGeometries(fruit), M("dairyApple", { map: tex, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys));
    add(g, mergeGeometries(stems), mat("dairyAppleStem", 0x5a3a1a, 0.8));
    add(g, mergeGeometries(leaves), mat("dairyAppleLeaf", 0x3f9b3a, 0.6, 0, { emissive: 0x0c3a0c, emissiveIntensity: 0.3 }));
    eyesAt(g, 0.062, [[-0.1, hi, D / 2 + 0.003], [0.1, hi, D / 2 + 0.003]]);
  },
  // Jar of whole gherkins standing in green brine, a paper label, and a gingham cloth tied over the lid with twine.
  picklejar(g) {
    const rnd = rng(17), skin = pickleTex(), gherkins: THREE.BufferGeometry[] = [];
    const gherkin = (len: number, r: number, seed: number) => {
      const geo = revolve((t) => [r * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, t))), 0.4), (t - 0.5) * len], 18, 12,
        (a, t) => 1 + 0.09 * Math.sin(5 * a + 31 * t + seed) * Math.sin(22 * t + seed * 2));
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + 0.5 * r * (1 - (2 * pos.getY(i) / len) ** 2)); // a slight curve
      return geo;
    };
    for (let k = 0; k < 10; k++) { // standing round the wall
      const a = (k / 10) * TAU + (rnd() - 0.5) * 0.2, len = 0.42 + rnd() * 0.1;
      gherkins.push(place(gherkin(len, 0.06, k).rotateY(rnd() * TAU), Math.sin(a) * 0.235, 0.05 + len / 2, Math.cos(a) * 0.235, (rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2));
    }
    for (const [x, z, ry] of [[-0.09, 0.14, 0.4], [0.1, -0.02, 1.8], [-0.04, -0.17, 2.9]]) gherkins.push(place(gherkin(0.32, 0.055, x * 40), x, 0.61, z, 0.2, ry, Math.PI / 2)); // lying on top
    add(g, mergeGeometries(gherkins), M("dairyPickle", { map: skin, roughness: 0.35, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.22 }));
    C(g, 0.18, 0.18, 0.62, mat("dairyBrine", 0x55701a, 0.5, 0, { emissive: 0x2a3a08, emissiveIntensity: 0.5 }), 0, 0.36, 0, 20);
    const garlic = mat("dairyGarlic", 0xf4ead0, 0.5), corn = mat("dairyPepper", 0x2a1c14, 0.5);
    for (const [a, y] of [[-0.62, 0.6], [0.95, 0.5], [2.6, 0.58]]) S(g, 0.042, garlic, Math.sin(a) * 0.27, y, Math.cos(a) * 0.27, 0.8, 1.25, 0.7, 12, 8).rotation.z = a;
    for (const [a, y] of [[0.3, 0.63], [-0.2, 0.44], [1.5, 0.3], [-1.3, 0.55], [0.62, 0.2], [-0.95, 0.16]]) S(g, 0.017, corn, Math.sin(a) * 0.31, y, Math.cos(a) * 0.31, 1, 1, 1, 8, 6);
    const glass = glassShell("dairyPickleGlass2", 0xcdea70, 0.14);
    lathe(g, [[0, 0.004], [0.3, 0.004], [0.335, 0.03], [0.35, 0.09], [0.35, 0.6], [0.335, 0.67], [0.29, 0.72], [0.27, 0.74], [0.27, 0.8]], glass, 48);
    const label = wordTex("dairyPickleLabel", "PICKLES", "#f8efd2", "#2f6a1c", "#2f6a1c");
    add(g, new THREE.CylinderGeometry(0.354, 0.354, 0.21, 40, 1, true, -0.8, 1.6), M("dairyPickleLabelM", { map: label, roughness: 0.7 }), 0, 0.22, 0);
    // cloth cover: smooth over the lid, gathered by the twine, then flaring out in ruffles
    const cover = drape([[0, 0.868], [0.15, 0.866], [0.25, 0.852], [0.292, 0.825], [0.3, 0.78], [0.294, 0.748], [0.32, 0.72], [0.36, 0.675], [0.39, 0.64]], 96, (j, phi, r, y) => {
      const f = Math.max(0, j - 5) / 3;
      return [r * (1 + f * 0.08 * Math.sin(12 * phi)), y + f * 0.02 * Math.sin(12 * phi + 1.3)];
    });
    add(g, cover, M("dairyClothJar", { map: gingham("dairyGinghamJar", 16, 4), roughness: 0.85, side: THREE.DoubleSide, emissive: 0x401010, emissiveIntensity: 0.25 }));
    const twine = twineMat();
    add(g, new THREE.TorusGeometry(0.297, 0.012, 8, 48), twine, 0, 0.748, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const loop = add(g, new THREE.TorusGeometry(0.04, 0.009, 6, 16), twine, s * 0.045, 0.74, 0.315); loop.rotation.z = s * 0.5; loop.scale.set(1.2, 0.7, 1); }
    S(g, 0.016, twine, 0, 0.745, 0.312, 1, 1, 1, 8, 6);
    const ez = Math.sqrt(0.35 * 0.35 - 0.11 * 0.11);
    eyesAt(g, 0.07, [[-0.1, 0.47, ez, -0.31, 0, 0.95], [0.1, 0.47, ez, 0.31, 0, 0.95]]);
  },
  // Open burlap sack of grain: slumped and lumpy, the top rolled down, heaped with golden grain, a wooden scoop stuck in it.
  grainsack(g) {
    const prof = spline([[0, 0], [0.27, 0.0], [0.41, 0.035], [0.46, 0.15], [0.462, 0.3], [0.43, 0.46], [0.39, 0.58], [0.375, 0.66]]);
    const mod = (a: number, t: number) => 1 - 0.075 * Math.cos(2 * a) * (1 - t) + 0.03 * Math.sin(3 * a + 1) * Math.sin(Math.PI * t) + 0.018 * Math.sin(7 * a + t * 9) + 0.014 * Math.sin(18 * a) * t * t;
    const weave = burlapTex("dairyBurlapTex", 18, 9);
    add(g, revolve(prof, 40, 72, mod), M("dairyBurlap", { map: weave, bumpMap: weave, bumpScale: 2, roughness: 0.95, emissive: 0xffffff, emissiveMap: weave, emissiveIntensity: 0.1 }));
    const roll = add(g, new THREE.TorusGeometry(0.378, 0.05, 10, 56), M("dairyBurlapRoll", { map: burlapTex("dairyBurlapRollTex", 30, 3), roughness: 0.95 }), 0, 0.665, 0);
    roll.rotation.x = Math.PI / 2; roll.scale.z = 0.8;
    // what is printed on the front: two red stripes, an ear of wheat and a word
    const print = printTex("dairySackPrint", 512, 512, (c, w, h) => {
      c.fillStyle = "#b02a22"; c.fillRect(34, 0, 26, h); c.fillRect(w - 60, 0, 26, h);
      c.fillStyle = "#4a2a10"; c.font = "bold 84px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GRAIN", w / 2, h * 0.72);
      c.strokeStyle = "#4a2a10"; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(w / 2, h * 0.6); c.lineTo(w / 2, h * 0.36); c.stroke();
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { c.beginPath(); c.ellipse(w / 2 + s * 20, h * (0.54 - k * 0.055), 21, 9, s * -0.9, 0, 7); c.fill(); }
      c.beginPath(); c.ellipse(w / 2, h * 0.325, 9, 20, 0, 0, 7); c.fill();
    });
    const t0 = 0.36, t1 = 0.8;
    add(g, revolve((t) => { const [r, y] = prof(t0 + (t1 - t0) * t); return [r + 0.004, y]; }, 14, 20, (a, t) => mod(a, t0 + (t1 - t0) * t), -0.72, 0.72), printMat("dairySackPrintM", print));
    // the grain, the scoop, and what spilled
    const gt = grainTex(), grain = M("dairyGrain", { map: gt, bumpMap: gt, bumpScale: 2, roughness: 0.6, emissive: 0xffffff, emissiveMap: gt, emissiveIntensity: 0.18 });
    S(g, 0.35, grain, 0, 0.61, 0, 1, 0.5, 1, 32, 16);
    const wood = M("dairyScoopWood", { map: woodTex(), color: 0xfff0d0, roughness: 0.7, side: THREE.DoubleSide });
    const scoop = sub(g, 0.07, 0.8, 0.04); scoop.rotation.set(0.4, 0, -0.75);
    C(scoop, 0.08, 0.08, 0.2, wood, 0, -0.1, 0, 20, 1, true); C(scoop, 0.08, 0.08, 0.016, wood, 0, 0, 0, 20);
    C(scoop, 0.02, 0.024, 0.17, wood, 0, 0.09, 0, 10); S(scoop, 0.032, wood, 0, 0.185, 0, 1, 1, 1, 12, 8);
    const rnd = rng(9), spill: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) {
      const a = -1.1 + rnd() * 2.2, rad = 0.4 + rnd() * 0.17;
      spill.push(place(new THREE.SphereGeometry(0.016, 6, 4).scale(1.5, 0.6, 0.8), Math.sin(a) * rad, 0.009, Math.cos(a) * rad * 0.95, 0, rnd() * 3, 0));
    }
    add(g, mergeGeometries(spill), mat("dairyKernel", 0xe8b83c, 0.5, 0, { emissive: 0x5a3c00, emissiveIntensity: 0.3 }));
    const at = (a: number, y: number) => {
      let t = 0; while (t < 1 && prof(t)[1] < y) t += 0.005;
      const k = prof(t)[0] * mod(a, t) + 0.003;
      return [Math.sin(a) * k, y, Math.cos(a) * k, Math.sin(a), 0.2, Math.cos(a)];
    };
    eyesAt(g, 0.075, [at(-0.25, 0.5), at(0.25, 0.5)]);
  },
  // Finale: a huge wedge of holey cheese, cut from a wheel taller than the press plate is wide.
  // Real round holes are scooped out of the faces and bitten out of the edges; darker rind on the top and the curved back.
  giantcheese(g) {
    const R = 1.18, H = 0.8, HALF = 0.44, RD = 0.12;
    const box = new THREE.BoxGeometry(2, 2, 2, 60, 40, 30); box.deleteAttribute("normal"); box.deleteAttribute("uv");
    const geo = mergeVertices(box, 1e-4); box.dispose();
    const pos = geo.attributes.position as THREE.BufferAttribute, n = pos.count;
    const cl = (v: number) => Math.max(-(1 - RD), Math.min(1 - RD, v));
    const rindK = new Float32Array(n), depth = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      rindK[i] = Math.max(sstep(0.84, 0.97, x), sstep(0.84, 0.97, Math.abs(y)));
      const qx = cl(x), qy = cl(y), qz = cl(z), d = Math.hypot(x - qx, y - qy, z - qz); // round the corners of the block
      if (d > 1e-9) { x = qx + ((x - qx) * RD) / d; y = qy + ((y - qy) * RD) / d; z = qz + ((z - qz) * RD) / d; }
      const rho = ((x + 1) / 2) * R, a = (z - 1) * HALF; // bend the block into a wedge whose front face is the plane z = 0
      pos.setXYZ(i, rho * Math.cos(a), ((y + 1) / 2) * H, rho * Math.sin(a));
    }
    // holes: [x, y, z, radius] of a ball whose middle floats just off the surface; whatever is inside it is pushed back onto the ball
    const holes: number[][] = [];
    const front = (x: number, y: number, r: number) => holes.push([x, y, 0.35 * r, r]);
    const onTop = (rho: number, a: number, r: number) => holes.push([rho * Math.cos(a), H + 0.35 * r, -rho * Math.sin(a), r]);
    const onRind = (a: number, y: number, r: number) => holes.push([(R + 0.35 * r) * Math.cos(a), y, -(R + 0.35 * r) * Math.sin(a), r]);
    front(0.99, 0.56, 0.12); front(0.87, 0.2, 0.1); front(0.55, 0.19, 0.08); front(0.27, 0.3, 0.055); front(0.82, 0.7, 0.062); front(0.4, 0.68, 0.055);
    front(1.08, 0.26, 0.045); front(0.17, 0.55, 0.03); front(0.3, 0.1, 0.035);
    holes.push([0.6, H + 0.03, 0.03, 0.085], [0.72, -0.01, 0.04, 0.07], [R + 0.02, 0.38, 0.03, 0.07]); // bites out of the edges
    onTop(0.82, 0.42, 0.1); onTop(1.0, 0.7, 0.065); onTop(0.5, 0.3, 0.055); onTop(0.95, 0.15, 0.045);
    onRind(0.2, 0.52, 0.09); onRind(0.5, 0.25, 0.07); onRind(0.68, 0.6, 0.06);
    for (let i = 0; i < n; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      for (const [cx, cy, cz, r] of holes) {
        const d = Math.hypot(x - cx, y - cy, z - cz);
        if (d >= r || d < 1e-6) continue;
        depth[i] = Math.max(depth[i], 1 - d / r);
        x = cx + ((x - cx) * r) / d; y = cy + ((y - cy) * r) / d; z = cz + ((z - cz) * r) / d;
      }
      pos.setXYZ(i, x, Math.max(0, y), z);
    }
    geo.computeVertexNormals();
    const paste = new THREE.Color(0xf6b414), rind = new THREE.Color(0xe08a0e), deep = new THREE.Color(0xb85e04), c = new THREE.Color(), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c.copy(paste).lerp(rind, rindK[i]).lerp(deep, Math.min(1, Math.pow(depth[i], 0.6) * 1.1));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const wedge = sub(g, -0.59, 0, 0.27); wedge.rotation.y = -0.2;
    add(wedge, geo, M("dairyGiant", { vertexColors: true, roughness: 0.46, clearcoat: 0.3, clearcoatRoughness: 0.45, emissive: 0x7a4600, emissiveIntensity: 0.22 }, Phys));
    // a little price flag on a toothpick, and two crumbs that fell off the tip
    C(wedge, 0.009, 0.009, 0.32, M("dairyPick", { map: woodTex(), color: 0xfff0d0, roughness: 0.7 }), 0.78, H + 0.14, -0.34, 8);
    const flag = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.19, -0.055), new THREE.Vector2(0, -0.11)]);
    add(wedge, new THREE.ShapeGeometry(flag), mat("dairyFlag", 0xd8202a, 0.6, 0, { side: THREE.DoubleSide, emissive: 0x5a060a, emissiveIntensity: 0.5 }), 0.787, H + 0.3, -0.34);
    const crumb = mat("dairyCrumb", 0xf6b414, 0.5, 0, { emissive: 0x7a4600, emissiveIntensity: 0.22 });
    for (const [x, z, s, ry] of [[-0.5, 0.47, 0.075, 0.5], [-0.33, 0.53, 0.05, 1.3]]) add(g, new RoundedBoxGeometry(s * 1.5, s, s * 1.1, 3, s * 0.3), crumb, x, s / 2, z).rotation.y = ry;
    eyesAt(wedge, 0.09, [[0.47, 0.46, 0.001], [0.69, 0.46, 0.001]]);
  },
};
