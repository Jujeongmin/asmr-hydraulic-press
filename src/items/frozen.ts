// Zone 13: Freezer. Ice cracks and shatters; ice cream squashes flat and melts.
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, silver, soft, pillowCyl, blobGeo, flute, planarUV, taperTube, eyesAt,
  dustTex, woodTex, canvasTex, type Builder, type G,
} from "./kit";

const TAU = Math.PI * 2;
/** Repeatable pseudo-random number in 0..1, so every spawn of an item looks the same. */
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- ice ----------
/** Blue ice with cloudy patches, hairline cracks and trapped air bubbles. */
const iceTex = () => canvasTex("frozenIceTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#58b4ee"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 46;
    const gr = c.createRadialGradient(x, y, 2, x, y, r); gr.addColorStop(0, "rgba(240,251,255,0.6)"); gr.addColorStop(1, "rgba(240,251,255,0)");
    c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.strokeStyle = "rgba(255,255,255,0.8)"; c.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    c.lineWidth = 0.8 + Math.random() * 1.2; c.beginPath();
    let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70; c.lineTo(x, y); }
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 70; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.6, 0, 7); c.fill(); }
});
const ice = (key = "frozenIce", opacity = 0.86, extra: Record<string, unknown> = {}) =>
  M(key, { map: iceTex(), roughness: 0.05, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.04,
    emissive: 0x1f7fd0, emissiveIntensity: 0.3, envMapIntensity: 1.6, ...extra }, Phys);
/** The white cloudy heart of a block of ice (opaque, shows through the clear shell). */
const cloud = () => M("frozenIceCloud", { color: 0xf4fbff, roughness: 0.7, emissive: 0xa9d8f2, emissiveIntensity: 0.45 });
const frost = () => M("frozenFrost", { map: dustTex("frozenFrostTex", "#f1f9ff", ["#ffffff", "#c4e0f3"], 2400), roughness: 0.95, emissive: 0x9fc4dc, emissiveIntensity: 0.3 });
const puddle = (key: string, color: number) => M(key, { color, roughness: 0.03, transparent: true, opacity: 0.6, clearcoat: 1, depthWrite: false }, Phys);
const shardGeo = () => new THREE.DodecahedronGeometry(1, 0);

/** Icicle hanging point-down: tip at y = 0, root at y = len, with the ripples of water that froze on its way down. */
function icicleGeo(len: number, r: number, seed: number) {
  const pts: THREE.Vector2[] = [], N = 24, ph = rnd(seed) * TAU;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push(new THREE.Vector2(Math.max(0.0006, r * Math.pow(t, 0.8) * (1 + 0.11 * Math.sin(t * 19 + ph))), t * len));
  }
  return new THREE.LatheGeometry(pts, 14);
}

// ---------- popsicle ----------
/** Popsicle body: rounded top, bevelled edges, optional bite out of the top right corner. Bottom at y = 0, centred on z. */
function popGeo(w: number, h: number, bite: boolean) {
  const bv = 0.045, x = w / 2 - bv, top = h - bv, r = x * 0.9, s = new THREE.Shape();
  s.moveTo(-x + 0.03, bv); s.lineTo(x - 0.03, bv); s.quadraticCurveTo(x, bv, x, bv + 0.03);
  if (bite) {
    const P = [[x, top - 0.3], [x - 0.07, top - 0.195], [x - 0.145, top - 0.105], [-(x - r), top]];
    s.lineTo(P[0][0], P[0][1]);
    for (let i = 0; i < 3; i++) s.quadraticCurveTo((P[i][0] + P[i + 1][0]) / 2 - 0.04, (P[i][1] + P[i + 1][1]) / 2 - 0.035, P[i + 1][0], P[i + 1][1]);
  } else {
    s.lineTo(x, top - r); s.absarc(x - r, top - r, r, 0, Math.PI / 2, false); s.lineTo(-(x - r), top);
  }
  s.absarc(-x + r, top - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, bv + 0.03); s.quadraticCurveTo(-x, bv, -x + 0.03, bv);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 5, curveSegments: 14 });
  geo.translate(0, 0, -0.05);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  uv.needsUpdate = true;
  return geo;
}
/** One popsicle on its stick. The stick end is at the origin, the pop runs up +y and its face looks along +z. Length 1.04. */
function pop(parent: G, key: string, lo: string, hi: string, glow: number, bite = false) {
  const p = sub(parent);
  const tex = canvasTex("frozenPopTex" + key, 64, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffffff";
    for (let i = 0; i < 240; i++) { c.globalAlpha = 0.08 + Math.random() * 0.2; const s = 0.6 + Math.random() * 1.4; c.fillRect(Math.random() * w, Math.random() * h, s, s * 3); }
    c.globalAlpha = 1;
  });
  add(p, popGeo(0.44, 0.74, bite), M("frozenPop" + key, { map: tex, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.25, emissive: glow, emissiveIntensity: 0.1 }, Phys), 0, 0.3, 0);
  const wood = mat("frozenStick", 0xe6c58e, 0.7);
  RB(p, 0.1, 0.4, 0.03, 0.014, wood, 0, 0.23, 0, 2);
  C(p, 0.05, 0.05, 0.03, wood, 0, 0.05, 0, 16).rotation.x = Math.PI / 2;
  return p;
}

// ---------- frozen peas bag ----------
/** One side of a stand-up freezer bag: fat with peas at the bottom, pressed flat into a seal at the top, leaning back a little. */
function bagSheet(W: number, H: number, D: number, side: number) {
  const nu = 28, nv = 32, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, a = u * 2 - 1;
    const edge = Math.pow(1 - Math.pow(Math.abs(a), 2.4), 0.55);
    const fill = v < 0.14 ? 0.8 + 0.2 * Math.sin((v / 0.14) * Math.PI / 2) : Math.pow(Math.max(0, 1 - (v - 0.14) / 0.78), 0.7);
    const wr = (0.014 * Math.sin(u * 11 + v * 6 + side) + 0.01 * Math.sin(v * 23 - u * 7)) * edge * Math.min(1, (1 - v) * 4);
    const wide = 1 + 0.05 * Math.sin(v * Math.PI) - 0.03 * v;
    pos.push(a * (W / 2) * wide, v * H, side * (0.004 + (D / 2) * edge * fill + wr) - 0.12 * v * H);
    uv.push(side > 0 ? u : 1 - u, v);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const peasLabel = () => canvasTex("frozenPeasLabel", 512, 512, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#0a6a2a"); gr.addColorStop(1, "#1c9c3c");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffe14d"; c.fillRect(0, 214, w, 8); c.fillRect(0, 40, w, 6);                 // yellow trim lines
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillStyle = "#eafff0"; c.font = "bold 44px sans-serif"; c.fillText("FROZEN", w / 2, 78);
  c.lineJoin = "round"; c.lineWidth = 14; c.strokeStyle = "#0a5a24"; c.font = "bold 108px sans-serif"; c.strokeText("PEAS", w / 2, 148);
  c.fillStyle = "#ffffff"; c.fillText("PEAS", w / 2, 148);
  c.fillStyle = "#e3f6c4"; c.beginPath(); c.ellipse(w / 2, 392, 150, 84, 0, 0, 7); c.fill();   // picture of peas
  c.strokeStyle = "#ffe14d"; c.lineWidth = 8; c.stroke();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, rr = 16 + (i % 6) * 17, x = w / 2 + Math.cos(a) * rr * 1.45, y = 392 + Math.sin(a) * rr * 0.72, r = 21 + (i % 3) * 3;
    c.fillStyle = i % 4 ? "#52b81e" : "#3c9a14"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,0.6)"; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, 7); c.fill();
  }
  c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 4; c.lineCap = "round";               // snowflakes
  for (const [x, y, r] of [[66, 96, 24], [446, 104, 20], [58, 262, 15], [458, 258, 17]]) {
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; c.beginPath(); c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); }
  }
  for (let i = 0; i < 1700; i++) {                                                             // frost, thicker toward the edges
    const x = Math.random() * w, y = Math.random() * h, e = Math.max(Math.abs(x / w - 0.5), Math.abs(y / h - 0.5)) * 2;
    if (Math.random() > e * e * e + 0.08) continue;
    c.fillStyle = "rgba(255,255,255," + (0.25 + Math.random() * 0.5) + ")"; const s = 1 + Math.random() * 2.5; c.fillRect(x, y, s, s);
  }
});

// ---------- ice cream ----------
/** Baked wafer with a pressed grid (cones). */
const waferTex = () => canvasTex("frozenWaferTex", 256, 128, (c, w, h) => {
  c.fillStyle = "#dfa450"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { c.globalAlpha = 0.3; c.fillStyle = Math.random() < 0.5 ? "#c98a38" : "#f2c680"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  c.globalAlpha = 1;
  for (let i = 0; i <= 16; i++) { c.fillStyle = "#b06f26"; c.fillRect(i * 16 - 2, 0, 4, h); c.fillStyle = "#f5cf8c"; c.fillRect(i * 16 + 2, 0, 2, h); }
  for (let j = 0; j <= 4; j++) { c.fillStyle = "#b06f26"; c.fillRect(0, j * 32 - 2, w, 4); c.fillStyle = "#f5cf8c"; c.fillRect(0, j * 32 + 2, w, 2); }
});
/** Dark chocolate sandwich wafer with its rows of pressed holes. */
const holesTex = () => canvasTex("frozenHolesTex", 256, 128, (c, w, h) => {
  c.fillStyle = "#4d2a14"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { c.globalAlpha = 0.35; c.fillStyle = Math.random() < 0.5 ? "#3c1f0d" : "#6a3d20"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  c.globalAlpha = 1;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) {
    const x = 28 + i * 33.3, y = 26 + j * 38;
    c.fillStyle = "#8a5632"; c.beginPath(); c.arc(x, y + 2, 8, 0, 7); c.fill();
    c.fillStyle = "#1c0d05"; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill();
  }
});
/** Soft-serve coil: where the centre of the rope is at t (0 = bottom, 1 = tip), and how thick the rope is there. */
const SWIRL = { turns: 3.3, y0: 0.57, h: 0.44 };
const swirlAt = (t: number) => {
  const a = t * SWIRL.turns * TAU, R = 0.19 * Math.pow(1 - t, 0.85);
  return V3(Math.cos(a) * R, SWIRL.y0 + SWIRL.h * (1 - Math.pow(1 - t, 1.5)), Math.sin(a) * R);
};
const swirlR = (t: number) => 0.135 * (1 - 0.72 * t);

export const frozen: Record<string, Builder> = {
  // A little heap of ice cubes fresh from the tray: clear shells, cloudy hearts, a puddle starting underneath.
  icecube(g) {
    const m = ice("frozenIceCube", 0.74), core = cloud();
    add(g, blobGeo(0.6, 0.02, [[3, 0.12, 0.5], [5, 0.07, 2]]), puddle("frozenWater", 0xbfe6fb), 0.06, 0, 0.06);
    const cube = (x: number, y: number, z: number, s: number, rx: number, ry: number, rz: number) => {
      const c = sub(g, x, y + s / 2, z); c.rotation.set(rx, ry, rz);
      S(c, s * 0.27, core, 0, 0, 0, 1.1, 0.9, 1, 14, 10);
      RB(c, s, s, s, s * 0.16, m, 0, 0, 0, 4);
      return c;
    };
    const hero = cube(-0.25, 0, 0.2, 0.42, 0, 0.12, 0);
    cube(0.28, 0, 0.05, 0.4, 0, -0.5, 0);
    cube(-0.05, 0, -0.35, 0.42, 0, 0.85, 0);
    cube(0.0, 0.405, -0.03, 0.38, 0.09, 0.55, -0.1);
    cube(0.6, 0, 0.44, 0.27, 0, 0.3, 0);
    const chip = shardGeo();
    for (const [x, z, s] of [[-0.56, 0.5, 0.05], [0.3, 0.56, 0.04], [-0.02, 0.62, 0.03], [-0.62, -0.1, 0.035]]) {
      const c = add(g, chip, m, x, s * 0.6, z); c.scale.set(s, s * 0.7, s); c.rotation.set(x * 7, z * 5, x * 3);
    }
    eyesAt(hero, 0.085, [[-0.1, 0.03, 0.212, 0.12, 0, 0.99], [0.1, 0.03, 0.212, 0.12, 0, 0.99]]);
  },
  // Three fruit popsicles tossed in a pile; the strawberry one on top has a bite out of it and is starting to drip.
  popsicle(g) {
    const b = pop(g, "Orange", "#f47a00", "#ffae1f", 0xff7a00);                       // flat on the plate
    b.position.set(0.57, 0.095, -0.12); b.rotation.set(-Math.PI / 2, Math.PI / 2 - 0.12, 0, "YXZ");
    const c = pop(g, "Lime", "#43ad12", "#9be02c", 0x3fa800);                         // lying across it
    c.position.set(-0.57, 0.285, -0.12); c.rotation.set(-Math.PI / 2, -(Math.PI / 2 - 0.12), 0, "YXZ");
    const a = pop(g, "Berry", "#dc0a46", "#f73a6e", 0xff1f55, true); a.scale.setScalar(1.05); // leaning on the other two
    a.position.set(0.08, 0.011, 0.375); a.rotation.set(-(Math.PI / 2 - 0.977), 0.1, 0, "YXZ");
    eyesAt(a, 0.085, [[-0.09, 0.62, 0.097, 0.08, 0.56, 0.83], [0.09, 0.62, 0.097, 0.08, 0.56, 0.83]]);
    const melt = puddle("frozenPopMelt", 0xff5a7a);
    add(g, blobGeo(0.12, 0.012, [[3, 0.15, 1], [2, 0.1, 0]]), melt, 0.13, 0, 0.2);
  },
  // Soft-serve in a flat-bottomed wafer cone (so it stands by itself): tall strawberry swirl, sprinkles, a chocolate flake.
  icecream(g) {
    const s = sub(g); s.scale.setScalar(1.07);
    const wafer = M("frozenWafer", { map: waferTex(), roughness: 0.75 });
    C(s, 0.18, 0.145, 0.32, wafer, 0, 0.16, 0, 40);
    C(s, 0.29, 0.185, 0.07, wafer, 0, 0.355, 0, 40);
    C(s, 0.305, 0.29, 0.17, wafer, 0, 0.475, 0, 40);
    add(s, new THREE.TorusGeometry(0.3, 0.018, 8, 40), wafer, 0, 0.56, 0).rotation.x = Math.PI / 2;
    const cream = M("frozenSoftServe", { color: 0xff5f95, roughness: 0.45, sheen: 0.6, sheenColor: 0xffffff, clearcoat: 0.25, emissive: 0xff3d7a, emissiveIntensity: 0.1 }, Phys);
    S(s, 0.29, cream, 0, 0.55, 0, 1, 0.45, 1);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) pts.push(swirlAt(i / 72));
    const end = swirlAt(1);
    pts.push(V3(end.x + 0.015, end.y + 0.05, end.z), V3(end.x + 0.05, end.y + 0.085, end.z + 0.01));
    const rope = taperTube(new THREE.CatmullRomCurve3(pts), (q) => swirlR(1 - Math.pow(1 - q, 0.54)) * Math.min(1, (1 - q) / 0.035 + 0.12), 150, 14);
    add(s, rope, cream);
    const p0 = swirlAt(0); S(s, swirlR(0), cream, p0.x, p0.y, p0.z, 1, 1, 1, 16, 12);
    add(s, new THREE.ConeGeometry(0.2, SWIRL.h + 0.02, 24), cream, 0, SWIRL.y0 + SWIRL.h / 2 - 0.03, 0);
    const cols = [0xffe14d, 0x4fc3ff, 0x7be04a, 0xffffff, 0xb06cff];
    for (let i = 0; i < 22; i++) {
      const t = 0.03 + rnd(i) * 0.8, ph = 0.2 + rnd(i + 40) * 0.9, p = swirlAt(t), an = t * SWIRL.turns * TAU, r = swirlR(t);
      const sp = add(s, new THREE.CapsuleGeometry(0.011, 0.035, 3, 8), gloss("frozenSprinkle" + (i % 5), cols[i % 5], 0.3),
        p.x + Math.cos(an) * Math.cos(ph) * r, p.y + Math.sin(ph) * r, p.z + Math.sin(an) * Math.cos(ph) * r);
      sp.rotation.set(rnd(i + 7) * 3, rnd(i + 9) * 3, rnd(i + 11) * 3);
    }
    add(s, flute(new THREE.CylinderGeometry(0.038, 0.038, 0.42, 14, 1), 7, 0.12), mat("frozenFlake", 0x4a2812, 0.6), 0.17, 0.93, -0.04).rotation.z = -0.5;
    eyesAt(s, 0.07, [[-0.1, 0.475, 0.283, -0.33, 0, 0.94], [0.1, 0.475, 0.283, 0.33, 0, 0.94]]);
  },
  // Shaved ice piled high in a glass dish, rainbow syrup soaking down from the top, a cherry and a spoon straw.
  shavedice(g) {
    lathe(g, [[0, 0], [0.25, 0], [0.26, 0.03], [0.12, 0.07], [0.11, 0.13], [0.3, 0.2], [0.46, 0.29], [0.5, 0.37], [0.485, 0.385], [0.46, 0.37], [0.3, 0.25], [0, 0.22]],
      gloss("frozenBowl", 0x12a5c2, 0.2), 48);
    const tex = canvasTex("frozenSyrupTex", 512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#eef8ff"); gr.addColorStop(1, "#a8d4f0");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const cols = [[232, 16, 62], [255, 168, 0], [18, 92, 238]];
      for (let x = 0; x < w; x += 4) {
        const f = (x / w) * 6, k = Math.floor(f) % 3, n = (k + 1) % 3, mix = Math.max(0, (f - Math.floor(f) - 0.8) / 0.2);
        const col = cols[k].map((v, i) => Math.round(v + (cols[n][i] - v) * mix)).join(",");
        const len = h * (0.66 + 0.13 * Math.sin((x / w) * TAU * 9) + 0.09 * Math.sin((x / w) * TAU * 31 + 1));
        const dr = c.createLinearGradient(0, 0, 0, len);
        dr.addColorStop(0, "rgba(" + col + ",1)"); dr.addColorStop(0.72, "rgba(" + col + ",0.95)"); dr.addColorStop(1, "rgba(" + col + ",0)");
        c.fillStyle = dr; c.fillRect(x, 0, 4, len);
      }
      for (let i = 0; i < 2200; i++) { c.fillStyle = Math.random() < 0.7 ? "rgba(255,255,255,0.55)" : "rgba(150,200,235,0.5)"; const s = 1 + Math.random() * 1.6; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
    });
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 26; i++) { const a = (i / 26) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0006, 0.43 * Math.pow(Math.cos(a), 0.75)), 0.33 + 0.68 * Math.sin(a))); }
    const geo = new THREE.LatheGeometry(pts, 64), pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { // lumpy, like snow packed by hand
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), th = Math.atan2(z, x);
      const k = 1 + 0.035 * Math.sin(5 * th + y * 9) + 0.02 * Math.sin(11 * th - y * 17) + 0.012 * Math.sin(23 * th + y * 31);
      pos.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    add(g, geo, M("frozenShaved", { map: tex, roughness: 0.8 })).rotation.y = -Math.PI / 2;
    S(g, 0.075, gloss("frozenCherry", 0xc4102a, 0.12), -0.02, 1.04, 0.02, 1, 1, 1, 20, 16);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(-0.02, 1.1, 0.02), V3(-0.01, 1.17, 0.02), V3(-0.08, 1.2, 0.02)), 8, 0.008, 6), mat("frozenCherryStem", 0x4a6b1f, 0.6));
    const straw = M("frozenStraw", { map: canvasTex("frozenStrawTex", 8, 64, (c, w, h) => { for (let j = 0; j < 8; j++) { c.fillStyle = j % 2 ? "#ffffff" : "#ff3355"; c.fillRect(0, j * (h / 8), w, h / 8); } }), roughness: 0.35 });
    const st = sub(g, 0.13, 0.62, -0.06); st.rotation.z = -0.62;
    C(st, 0.022, 0.022, 0.56, straw, 0, 0.28, 0, 14);
    S(st, 0.045, straw, 0, 0.58, 0, 1, 1.25, 0.35, 12, 8);
    eyesAt(g, 0.09, [[-0.11, 0.55, 0.4, -0.25, 0.3, 0.92], [0.11, 0.55, 0.4, 0.25, 0.3, 0.92]]);
  },
  // An open tub of strawberry ice cream: scoops heaped over the rim, a spoon dug in, the lid leaning against the side.
  icecreamtub(g) {
    const t = sub(g, -0.14, 0, 0);
    const label = canvasTex("frozenTubLabel", 1024, 256, (c, w, h) => {
      c.fillStyle = "#ff4f8b"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff80ac"; for (let i = 0; i < 32; i++) c.fillRect(i * 32, 0, 16, h);
      c.fillStyle = "#fff6e6"; c.beginPath(); c.moveTo(0, 0);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, 42 + 16 * Math.sin((x / w) * TAU * 12) + 8 * Math.sin((x / w) * TAU * 5));
      c.lineTo(w, 0); c.fill();
      c.beginPath(); c.ellipse(w / 2, 166, 106, 60, 0, 0, 7); c.fill(); c.strokeStyle = "#c2185b"; c.lineWidth = 6; c.stroke();
      c.fillStyle = "#c2185b"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 46px sans-serif";
      c.fillText("ICE", w / 2, 143); c.fillText("CREAM", w / 2, 187);
      for (const x of [w / 2 - 150, w / 2 + 150]) {
        c.fillStyle = "#d81b3f"; c.beginPath(); c.moveTo(x, 208); c.bezierCurveTo(x - 38, 172, x - 26, 136, x, 142); c.bezierCurveTo(x + 26, 136, x + 38, 172, x, 208); c.fill();
        c.fillStyle = "#3f9b2e"; c.beginPath(); c.ellipse(x, 141, 20, 8, 0, 0, 7); c.fill();
        c.fillStyle = "#ffe28a"; for (let k = 0; k < 6; k++) c.fillRect(x - 12 + (k % 3) * 10, 157 + Math.floor(k / 3) * 15, 3, 4);
      }
    });
    C(t, 0.4, 0.345, 0.6, M("frozenTubWall", { map: label, roughness: 0.5 }), 0, 0.3, 0, 48, 1, true).rotation.y = Math.PI;
    const rim = new THREE.TorusGeometry(0.405, 0.022, 10, 48); rim.rotateX(Math.PI / 2);
    add(t, rim, gloss("frozenTubRim", 0xfff6e6, 0.4), 0, 0.6, 0);
    const cream = soft("frozenStrawb", dustTex("frozenStrawbTex", "#ff6a9c", ["#ffc0d4", "#e0356c", "#ff9dbb"], 1500), 0xffe0ea);
    S(t, 0.392, cream, 0, 0.6, 0, 1, 0.4, 1);
    const skirt = new THREE.TorusGeometry(0.17, 0.05, 10, 44); skirt.rotateX(Math.PI / 2);
    add(t, flute(skirt, 9, 0.07), cream, -0.08, 0.72, 0.03);
    S(t, 0.2, cream, -0.08, 0.83, 0.03);
    S(t, 0.15, cream, 0.17, 0.76, -0.1);
    const sp = sub(t, 0.2, 0.74, -0.08); sp.rotation.set(0.15, 0, -0.5);
    RB(sp, 0.07, 0.38, 0.02, 0.01, silver("frozenSpoon"), 0, 0.17, 0, 2);
    S(sp, 0.055, silver("frozenSpoon"), 0, 0.36, 0, 1, 1.2, 0.2, 14, 8);
    const lidTex = canvasTex("frozenLidTex", 256, 256, (c, w) => {
      c.fillStyle = "#ff4f8b"; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#fff6e6"; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, w / 2, w * 0.36, 0, 7); c.stroke();
      c.lineWidth = 8; c.lineCap = "round";
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; c.beginPath(); c.moveTo(w / 2 - Math.cos(a) * 58, w / 2 - Math.sin(a) * 58); c.lineTo(w / 2 + Math.cos(a) * 58, w / 2 + Math.sin(a) * 58); c.stroke(); }
    });
    const lid = sub(t); lid.rotation.y = -0.22;
    add(lid, planarUV(pillowCyl(0.43, 0.065, 0.025, 0), 0.86), M("frozenLid", { map: lidTex, roughness: 0.45 }), 0.51, 0.404, 0).rotation.z = -1.22;
    eyesAt(t, 0.085, [[-0.11, 0.46, 0.372, -0.28, -0.09, 0.95], [0.11, 0.46, 0.372, 0.28, -0.09, 0.95]]);
  },
  // Two ice cream sandwiches: dark chocolate wafers with rows of holes, a thick slab of ice cream starting to ooze out.
  icesandwich(g) {
    const side = mat("frozenWaferSide", 0x4d2a14, 0.85), top = M("frozenWaferTop", { map: holesTex(), roughness: 0.85 });
    const wafer = [side, side, top, top, side, side];
    /** One sandwich lying flat, centred on the origin (0.415 thick). */
    const one = (grp: G, key: string, base: string, dots: string[], glow: number) => {
      // a little self-light: the cream edge sits in the wafer's shadow and would go grey without it
      const cream = M(key, { map: dustTex(key + "Tex", base, dots, 900), roughness: 0.6, sheen: 0.5, sheenColor: 0xffffff, emissive: glow, emissiveIntensity: 0.4 }, Phys);
      RB(grp, 1.005, 0.28, 0.505, 0.07, cream, 0, 0, 0, 5); // squeezed slab, bulging a hair past the wafers
      for (const y of [-0.17, 0.17]) RB(grp, 1.0, 0.075, 0.5, 0.025, wafer, 0, y, 0, 3);
      for (const [x, z, s] of [[-0.3, 0.25, 0.05], [0.12, 0.252, 0.06], [0.36, 0.25, 0.04], [0.5, 0.08, 0.05], [-0.5, -0.1, 0.045], [-0.5, 0.12, 0.035]]) {
        S(grp, s, cream, x, -0.2 + s * 1.9, z, Math.abs(z) > 0.2 ? 0.85 : 0.5, 1.9, Math.abs(z) > 0.2 ? 0.5 : 0.85, 12, 12); // drips running down over the lower wafer
      }
    };
    const p = sub(g); p.scale.setScalar(0.88);
    const a = sub(p, -0.17, 0.2075, -0.287); a.rotation.y = 0.24;                      // strawberry: flat on the plate, sticking out on the left
    one(a, "frozenCreamPink", "#ff94b6", ["#ffd0df", "#f0668f"], 0xff94b6);
    const b = sub(p, 0.17, 0.3027, 0.233); b.rotation.set(0.6, 0.2, 0, "YXZ");         // vanilla: front edge on the plate, back edge propped against the pink one
    one(b, "frozenCreamVanilla", "#fff1cc", ["#fffbe8", "#f3d590"], 0xffe6a8);
    eyesAt(b, 0.09, [[-0.14, 0.209, -0.02, 0.112, 0.825, 0.553], [0.14, 0.209, -0.02, 0.112, 0.825, 0.553]]);
    add(p, blobGeo(0.13, 0.014, [[3, 0.15, 1], [5, 0.08, 2]]), M("frozenCreamPool", { color: 0xf7dca0, roughness: 0.3, clearcoat: 0.6, emissive: 0xffe6a8, emissiveIntensity: 0.12 }, Phys), 0.3, 0, 0.34); // melted ice cream is opaque
  },
  // A big block of delivery ice held in iron ice tongs: clear shell, cloudy heart, saw lines, frost on top, chips at its feet.
  iceblock(g) {
    const b = sub(g); b.rotation.y = 0.2;
    S(b, 0.27, cloud(), 0.03, 0.31, -0.04, 1.3, 0.6, 0.62, 24, 16);
    RB(b, 0.88, 0.62, 0.62, 0.06, ice("frozenIceBlock", 0.84), 0, 0.31, 0, 5);
    const fr = frost();
    S(b, 0.25, fr, -0.1, 0.618, 0.03, 1.25, 0.07, 0.95, 20, 10); S(b, 0.18, fr, 0.22, 0.618, -0.1, 1.1, 0.07, 0.9, 16, 8);
    for (const y of [0.21, 0.42]) RB(b, 0.84, 0.012, 0.006, 0.003, fr, 0, y, 0.311, 1); // saw lines
    // Ice tongs: two crossed arms on a pivot held well clear of the frost cap, each a round arc out past the block and
    // back in to a spike biting the side face; lifting the one wooden grip on top is what closes them.
    const iron = mat("frozenIron", 0x30343b, 0.4, 0.75, { emissive: 0x14161a, emissiveIntensity: 0.5 });
    const PY = 0.96, AR = 0.036, GY = PY + 0.19; // pivot height, arm radius, grip height
    for (const s of [-1, 1]) {
      const arm = new THREE.CatmullRomCurve3([V3(-0.125 * s, PY + 0.1, 0), V3(-0.06 * s, PY + 0.05, 0), V3(0, PY, 0), V3(0.21 * s, PY - 0.03, 0), V3(0.42 * s, 0.84, 0),
        V3(0.57 * s, 0.7, 0), V3(0.625 * s, 0.55, 0), V3(0.605 * s, 0.42, 0), V3(0.545 * s, 0.35, 0), V3(0.485 * s, 0.335, 0)]);
      add(b, taperTube(arm, (t) => 0.04 - 0.012 * t, 72, 10), iron, 0, 0, s * AR); // forged: stout at the pivot, drawn out thin toward the claw
      const tip = add(b, new THREE.ConeGeometry(0.029, 0.15, 12), iron, 0.42 * s, 0.328, s * AR); tip.rotation.z = s * 1.66; // spike sunk into the ice
      S(b, 0.04, iron, -0.125 * s, PY + 0.1, s * AR, 1, 1, 1, 12, 10);
      C(b, 0.018, 0.018, 0.09, iron, -0.125 * s, PY + 0.145, s * AR, 10);                                                 // link up to the grip
      C(b, 0.05, 0.05, 0.04, iron, -0.125 * s, GY, 0, 16).rotation.z = Math.PI / 2;                                        // ferrule
    }
    C(b, 0.055, 0.055, 0.17, iron, 0, PY, 0, 18).rotation.x = Math.PI / 2;                                                 // pivot bolt
    add(b, new THREE.CapsuleGeometry(0.04, 0.3, 6, 16), M("frozenTongGrip", { map: woodTex(), roughness: 0.7 }), 0, GY, 0).rotation.z = Math.PI / 2;
    const chip = shardGeo(), m = ice("frozenIceBlock", 0.84);
    for (const [x, z, s] of [[-0.56, 0.4, 0.06], [-0.4, 0.5, 0.035], [0.52, 0.48, 0.05], [0.28, 0.54, 0.03]]) {
      const c = add(g, chip, m, x, s * 0.6, z); c.scale.set(s, s * 0.7, s); c.rotation.set(x * 7, z * 5, x * 3);
    }
    eyesAt(b, 0.095, [[-0.15, 0.35, 0.316, 0.2, 0, 0.98], [0.15, 0.35, 0.316, 0.2, 0, 0.98]]);
  },
  // A snowy roof edge with a row of icicles: the long ones reach the plate, the short ones still drip.
  icicles(g) {
    const r = sub(g); r.rotation.y = 0.12;
    RB(r, 1.1, 0.16, 0.3, 0.03, M("frozenEaveWood", { map: woodTex(), color: 0xb9805a, roughness: 0.8 }), 0, 0.93, -0.02, 2);
    const snow = frost();
    RB(r, 1.18, 0.17, 0.4, 0.085, snow, 0, 1.075, -0.02, 5);
    for (const [x, y, z, s] of [[-0.42, 1.0, 0.13, 0.13], [-0.1, 1.02, 0.15, 0.11], [0.3, 1.0, 0.14, 0.14], [0.52, 1.02, 0.05, 0.1], [-0.2, 1.15, -0.02, 0.16], [0.24, 1.14, -0.05, 0.14]]) {
      S(r, s, snow, x, y, z, 1.35, 0.6, 0.9, 16, 10); // lumps of snow sagging over the edge
    }
    const m = ice("frozenIcicle", 0.84);
    // [x, z, length]; the three longest stand on the plate
    const row = [[-0.46, 0.05, 0.87], [-0.3, 0.09, 0.42], [-0.15, 0.07, 0.63], [0.0, -0.1, 0.87], [0.1, 0.1, 0.33], [0.24, 0.07, 0.55], [0.36, 0.1, 0.26], [0.47, 0.04, 0.87], [-0.24, -0.1, 0.5], [0.3, -0.11, 0.4], [-0.38, 0.1, 0.2]];
    row.forEach(([x, z, len], i) => {
      const ic = add(r, icicleGeo(len, 0.034 + 0.046 * len, i + 1), m, x, 0.87 - len, z);
      if (len < 0.8) { ic.rotation.z = (rnd(i + 3) - 0.5) * 0.07; S(r, 0.014, m, x, 0.87 - len - 0.004, z, 1, 1.5, 1, 8, 6); } // a drop about to fall
    });
    eyesAt(r, 0.075, [[-0.11, 0.93, 0.132, 0.12, 0, 0.99], [0.11, 0.93, 0.132, 0.12, 0, 0.99]]);
  },
  // A stand-up freezer bag of peas, frosty and fat at the bottom, with a few loose peas that got away.
  frozenpeas(g) {
    const bag = sub(g, -0.07, 0, -0.04), W = 0.84, H = 0.98, D = 0.44;
    const film = { roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.45 };
    add(bag, bagSheet(W, H, D, 1), M("frozenBagFront", { map: peasLabel(), ...film }, Phys));
    add(bag, bagSheet(W, H, D, -1), M("frozenBagBack", { map: dustTex("frozenBagBackTex", "#15883a", ["#ffffff", "#bfeccb"], 900), ...film }, Phys));
    const seal = M("frozenBagSeal", { map: canvasTex("frozenBagSealTex", 128, 16, (c, w, h) => {
      c.fillStyle = "#0f7d34"; c.fillRect(0, 0, w, h); c.fillStyle = "#3cc463"; for (let i = 0; i < 32; i++) c.fillRect(i * 4, 0, 2, h);
    }), roughness: 0.35 });
    RB(bag, W * 0.975, 0.075, 0.018, 0.006, seal, 0, H - 0.036, -0.12 * (H - 0.036), 1).rotation.x = -0.12; // crimped top seal
    eyesAt(bag, 0.08, [[-0.1, 0.52, 0.08, 0, 0.3, 0.95], [0.1, 0.52, 0.08, 0, 0.3, 0.95]]);
    const pea = gloss("frozenPea", 0x5cc02a, 0.35, { emissive: 0x2a7a08, emissiveIntensity: 0.25 });
    const spots = [[0.42, 0.3], [0.5, 0.39], [0.36, 0.43], [0.57, 0.27], [0.46, 0.51], [0.28, 0.53], [0.61, 0.45], [-0.44, 0.42], [-0.56, 0.3], [0.1, 0.52], [-0.24, 0.5]];
    spots.forEach(([x, z], i) => { const r = 0.04 + rnd(i) * 0.012; S(g, r, pea, x, r, z, 1, 0.95, 1, 14, 10); });
    S(g, 0.042, pea, 0.44, 0.108, 0.375, 1, 1, 1, 14, 10); S(g, 0.04, pea, 0.5, 0.104, 0.315, 1, 1, 1, 14, 10); // two sitting on the others
  },
  // Ice swan, the centrepiece of the banquet table: curved neck, raised wings carved in layers, standing on its own slab of ice.
  iceswan(g) {
    const clear = ice("frozenIceSwan", 0.88, { emissiveIntensity: 0.32 });
    const white = M("frozenIceSwanFrost", { color: 0xe4f5ff, roughness: 0.35, clearcoat: 0.6, emissive: 0x8fc8ea, emissiveIntensity: 0.4 }, Phys);
    add(g, flute(pillowCyl(0.5, 0.13, 0.05, 0.02, 56), 28, 0.012), clear, 0.03, 0, 0).scale.set(1.2, 1, 0.62);
    // body: a teardrop along x, tail swept up
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 30; i++) { const t = i / 30; prof.push(new THREE.Vector2(Math.max(0.0006, 0.235 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.5)), 0.7)), -0.5 + 0.82 * t)); }
    const body = new THREE.LatheGeometry(prof, 36); body.rotateZ(-Math.PI / 2);
    const bp = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setXYZ(i, x, bp.getY(i) + (x < -0.05 ? 1.1 * (x + 0.05) ** 2 : 0), bp.getZ(i) * 0.82); }
    body.computeVertexNormals();
    add(g, body, clear, 0, 0.36, 0);
    for (const k of [-1, 0, 1]) { const f = S(g, 0.09, white, -0.5, 0.63, k * 0.045, 1.6, 0.5, 0.35, 14, 10); f.rotation.set(0, k * 0.45, -0.9); }
    // neck, head, beak
    const neck = new THREE.CatmullRomCurve3([V3(0.14, 0.4, 0), V3(0.36, 0.52, 0), V3(0.47, 0.7, 0), V3(0.4, 0.88, 0), V3(0.31, 1.01, 0), V3(0.36, 1.11, 0), V3(0.46, 1.12, 0)]);
    add(g, taperTube(neck, (t) => 0.108 - 0.05 * t, 48, 14), clear);
    S(g, 0.09, clear, 0.48, 1.105, 0, 1.3, 0.95, 0.95, 20, 14);
    add(g, new THREE.ConeGeometry(0.046, 0.2, 14), white, 0.62, 1.045, 0).rotation.z = -1.97;
    // wings: three carved layers of feathers each
    const wing = () => {
      const s = new THREE.Shape(); s.moveTo(0.2, 0.34); s.bezierCurveTo(0.24, 0.62, 0.02, 0.86, -0.38, 0.98);
      s.quadraticCurveTo(-0.52, 0.9, -0.42, 0.78); s.quadraticCurveTo(-0.58, 0.72, -0.44, 0.6); s.quadraticCurveTo(-0.6, 0.52, -0.42, 0.44);
      s.quadraticCurveTo(-0.52, 0.34, -0.32, 0.32); s.quadraticCurveTo(-0.1, 0.2, 0.2, 0.34);
      return s;
    };
    for (const sd of [-1, 1]) {
      const w = sub(g, 0, 0.34, sd * 0.15); w.rotation.x = sd * 0.24;
      [1, 0.72, 0.46].forEach((k, i) => {
        const geo = new THREE.ExtrudeGeometry(wing(), { depth: 0.03, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 10 });
        geo.translate(-0.2, -0.34, -0.015); geo.scale(k, k, 1); geo.translate(0.2, 0, sd * i * 0.03);
        add(w, geo, i % 2 ? white : clear);
      });
    }
    const chip = shardGeo();
    for (const [x, z, s] of [[0.5, 0.42, 0.05], [0.28, 0.5, 0.03], [-0.5, 0.4, 0.04]]) { const c = add(g, chip, clear, x, s * 0.6, z); c.scale.set(s, s * 0.7, s); c.rotation.set(x * 7, z * 5, x * 3); }
    eyesAt(g, 0.055, [[0.52, 1.135, 0.072, 0.5, 0.25, 0.83], [0.52, 1.135, -0.072, 0.5, 0.25, -0.83]]);
    g.rotation.y = -0.6;
  },
};
