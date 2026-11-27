// Procedural 3D models for every item. Every builder puts the item's bottom at y = 0 and stays within
// ~1.4 wide / ~1.3 tall so it fits under the press head.
// Geometries are created per spawn (disposed with the item); materials/textures are shared caches.
// Build inside withVariant(...) to get a material world's re-skin.
import * as THREE from "three";
import { M, canvasTex, withVariant } from "./scene";

type G = THREE.Group;
const Phys = THREE.MeshPhysicalMaterial as any;

function add(g: G, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  g.add(m); return m;
}
const S = (g: G, r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 32, hs = 24) => {
  const m = add(g, new THREE.SphereGeometry(r, ws, hs), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const C = (g: G, rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 32, hseg = 1, open = false) =>
  add(g, new THREE.CylinderGeometry(rt, rb, h, seg, hseg, open), mat, x, y, z);
const B = (g: G, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, seg = 1) =>
  add(g, new THREE.BoxGeometry(w, h, d, seg, seg, seg), mat, x, y, z);
const mat = (key: string, color: number, roughness = 0.5, metalness = 0, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness, metalness, ...extra });
const glass = (key: string, color: number, opacity = 0.58) =>
  M(key, { color, roughness: 0.03, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.04, emissive: color, emissiveIntensity: 0.08 }, Phys);
const lathe = (g: G, pts: number[][], m: THREE.Material, seg = 36) => add(g, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);

const face = (g: G, z: number, y: number, s = 1) => {
  const eye = mat("eyeBlack", 0x111111, 0.2);
  S(g, 0.035 * s, eye, -0.11 * s, y, z, 1, 1, 1, 10, 8); S(g, 0.035 * s, eye, 0.11 * s, y, z, 1, 1, 1, 10, 8);
  const blush = mat("blush", 0xff8fa8, 0.8);
  S(g, 0.045 * s, blush, -0.2 * s, y - 0.06, z - 0.02, 1, 0.5, 0.3, 10, 8); S(g, 0.045 * s, blush, 0.2 * s, y - 0.06, z - 0.02, 1, 0.5, 0.3, 10, 8);
};
const letterTex = (ch: string, bg: string, fg: string) => canvasTex("key_" + ch + bg, 128, 128, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = "bold 72px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, w / 2, h / 2 + 4);
});
const keycap = (g: G, x: number, y: number, z: number, s: number, color: number, ch: string, bg: string) => {
  const k = add(g, new THREE.CylinderGeometry(0.3 * s, 0.4 * s, 0.34 * s, 4, 1), mat("cap" + color, color, 0.45), x, y + 0.17 * s, z);
  k.rotation.y = Math.PI / 4;
  const top = add(g, new THREE.PlaneGeometry(0.4 * s, 0.4 * s), M("capTop" + ch + bg, { map: letterTex(ch, bg, "#444"), roughness: 0.5 }), x, y + 0.341 * s, z);
  top.rotation.x = -Math.PI / 2;
};
const bananaCurve = () => new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.55, 0.38, 0), new THREE.Vector3(-0.3, 0.18, 0.05), new THREE.Vector3(0, 0.14, 0.08), new THREE.Vector3(0.3, 0.18, 0.05), new THREE.Vector3(0.55, 0.38, 0),
]);
const gem = (g: G, key: string, color: number, shape: "brilliant" | "emerald") => {
  const m = M(key, { color, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.85, emissive: color, emissiveIntensity: 0.15, flatShading: true, clearcoat: 1 }, Phys);
  if (shape === "brilliant") {
    C(g, 0.55, 0.0, 0.5, m, 0, 0.25, 0, 8); C(g, 0.3, 0.55, 0.22, m, 0, 0.61, 0, 8);
  } else {
    C(g, 0.32, 0.32, 0.6, m, 0, 0.42, 0, 8); C(g, 0.2, 0.32, 0.12, m, 0, 0.78, 0, 8); C(g, 0.32, 0.2, 0.12, m, 0, 0.06, 0, 8);
  }
};
const starShape = (r1: number, r2: number, n = 5) => {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return s;
};

// ---- soft-food helpers: rounded silhouettes + surface texture are what make food read as food ----

/** Pillow-like cylinder: rounded top/bottom edges and a slight belly. Bottom sits at y = 0. */
function pillowCyl(r: number, h: number, fillet: number, belly = 0.04, seg = 48) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  const N = 8;
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + (i / N) * (Math.PI / 2); pts.push(new THREE.Vector2(r - fillet + Math.cos(a) * fillet, fillet + Math.sin(a) * fillet)); }
  for (let i = 1; i < 6; i++) { const t = i / 6; pts.push(new THREE.Vector2(r + Math.sin(t * Math.PI) * belly * r, fillet + t * (h - 2 * fillet))); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push(new THREE.Vector2(r - fillet + Math.cos(a) * fillet, h - fillet + Math.sin(a) * fillet)); }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.LatheGeometry(pts, seg);
}
/** Soft dome that sags out at the bottom like a mochi resting on a plate. */
function mochiDome(r: number, h: number, seg = 48) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;                                       // 0 bottom -> 1 top
    const a = t * Math.PI / 2;
    const sag = Math.exp(-t * 7) * 0.12 * r;               // bulge near the plate
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r + sag - (t < 0.06 ? (0.06 - t) * 1.5 * r : 0)), Math.sin(a) * h));
  }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.LatheGeometry(pts, seg);
}
/** Powdery speckle texture (rice flour, sugar dust). */
const dustTex = (key: string, base: string, dots: string[], density = 1600) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < density; i++) {
    c.fillStyle = dots[i % dots.length]; c.globalAlpha = 0.25 + Math.random() * 0.5;
    const s = 0.6 + Math.random() * 1.6; c.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  c.globalAlpha = 1;
});
/** Vertical colour fade (e.g. toasted edges, pink tint toward the top). */
const fadeTex = (key: string, stops: [number, string][]) => canvasTex(key, 8, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.35;
  for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#e8dccf"; c.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
  c.globalAlpha = 1;
});
const softMat = (key: string, map: THREE.Texture, sheen = 0xffffff) =>
  M(key, { map, roughness: 0.85, metalness: 0, sheen: 0.35, sheenColor: sheen, sheenRoughness: 0.8 }, Phys);

const duck = (g: G) => {
  const y = mat("duck", 0xffcf1f, 0.35);
  S(g, 0.42, y, 0, 0.34, 0, 1.15, 0.8, 0.95);
  S(g, 0.25, y, 0.24, 0.78, 0, 1, 1, 1, 28, 20);
  const beak = add(g, new THREE.ConeGeometry(0.09, 0.22, 16), mat("beak", 0xff7a1a, 0.4), 0.52, 0.74, 0);
  beak.rotation.z = -Math.PI / 2; beak.scale.set(1, 1, 0.55);
  const eye = mat("eyeBlack", 0x111111, 0.2);
  S(g, 0.035, eye, 0.38, 0.86, 0.15, 1, 1, 1, 10, 8); S(g, 0.035, eye, 0.38, 0.86, -0.15, 1, 1, 1, 10, 8);
  g.rotation.y = -0.7;
};

export const BUILDERS: Record<string, (g: G) => void> = {
  // ---------- 0 Squishy Shop ----------
  pudding(g) {
    C(g, 0.36, 0.44, 0.5, mat("pudding", 0xf2c14e, 0.3), 0, 0.25, 0);
    C(g, 0.36, 0.36, 0.07, mat("caramel", 0x8a4b12, 0.15), 0, 0.53, 0);
    S(g, 0.08, mat("cherry", 0xd1102a, 0.2), 0, 0.64, 0);
  },
  // Three fat pastel marshmallows, sugar-dusted, stacked a little crooked like a real pile.
  marshmallow(g) {
    const kinds: [string, string, string[]][] = [
      ["mallowWhite", "#f7f1ea", ["#ffffff", "#e4dbd0"]],
      ["mallowPink", "#ff9fc0", ["#ffd3e2", "#f282a8"]],
      ["mallowMint", "#8fe0c0", ["#d2f5e7", "#6fcfaa"]],
    ];
    let y = 0;
    kinds.forEach(([key, base, dots], i) => {
      const h = 0.4 - i * 0.02, r = 0.32 - i * 0.02;
      const m = add(g, pillowCyl(r, h, 0.1, 0.06), softMat(key, dustTex(key + "Tex", base, dots), 0xfff6f0), (i - 1) * 0.05, y, (i % 2 ? -1 : 1) * 0.03);
      m.rotation.set((i - 1) * 0.06, i * 0.7, (1 - i) * 0.05);
      y += h - 0.02;
    });
  },
  // Strawberry daifuku: flour-dusted soft dome sagging onto the plate, a strawberry peeking out,
  // and a small pink sakura mochi leaning on it.
  mochi(g) {
    const flour = dustTex("mochiFlourTex", "#f6f1ea", ["#ffffff", "#e6ddd1", "#fffdf8"], 2600);
    add(g, mochiDome(0.42, 0.52), softMat("mochiSkin", flour), -0.08, 0, -0.05);
    // a real strawberry shape (wide shoulders, pointed tip) pushed tip-up through the top
    const berryGeo = new THREE.LatheGeometry([[0, 0], [0.06, 0.02], [0.11, 0.08], [0.13, 0.15], [0.12, 0.21], [0.07, 0.25], [0, 0.26]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
    berryGeo.rotateX(Math.PI); berryGeo.translate(0, 0.26, 0);
    const berry = add(g, berryGeo, mat("mochiBerry", 0xe0233f, 0.3), -0.06, 0.36, -0.04);
    berry.rotation.z = 0.12;
    const seed = mat("berrySeed", 0xffe28a, 0.5);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; S(g, 0.011, seed, -0.06 + Math.cos(a) * 0.105, 0.45 + (i % 3) * 0.045, -0.04 + Math.sin(a) * 0.105, 1, 1.5, 1, 6, 4); }
    // sakura mochi in front, wrapped in a pickled cherry leaf
    const pink = dustTex("sakuraTex", "#ff9fbe", ["#ffd0df", "#f27ea4"], 1800);
    add(g, mochiDome(0.25, 0.3), softMat("sakuraSkin", pink), 0.36, 0, 0.32);
    const leaf = S(g, 0.2, mat("sakuraLeaf", 0x5f8f3a, 0.55), 0.36, 0.1, 0.32, 1.35, 0.55, 1.05, 20, 12);
    leaf.scale.set(1.33, 0.6, 1.02); // sits around the lower half like a wrapper
    const vein = mat("leafVein", 0x86b35a, 0.6);
    B(g, 0.02, 0.01, 0.36, vein, 0.36, 0.2, 0.32).rotation.x = -0.4;
    const dust = add(g, new THREE.CircleGeometry(0.62, 40), M("flourPile", { map: flour, roughness: 1, transparent: true, opacity: 0.55 }), 0.1, 0.004, 0.05);
    dust.rotation.x = -Math.PI / 2; dust.castShadow = false;
  },
  jelly(g) { B(g, 0.7, 0.65, 0.7, M("jellyBlue", { color: 0x3fd0ff, roughness: 0.1, transparent: true, opacity: 0.75, clearcoat: 1 }, Phys), 0, 0.325, 0, 3); },
  butter(g) {
    B(g, 0.82, 0.24, 0.52, mat("foil", 0xe8e2d0, 0.35, 0.4), 0, 0.12, 0, 2);
    B(g, 0.78, 0.42, 0.48, mat("butter", 0xffe58a, 0.45), 0, 0.23, 0, 3);
  },
  squishybun(g) { S(g, 0.45, mat("bun", 0xf0b46a, 0.8), 0, 0.33, 0, 1.1, 0.75, 1.1); face(g, 0.47, 0.42); },
  stressball(g) { S(g, 0.42, mat("stress", 0xff6fa8, 0.6), 0, 0.42, 0); face(g, 0.41, 0.48); },
  slime(g) {
    const m = M("slimeGreen", { color: 0x58e04a, roughness: 0.12, transparent: true, opacity: 0.82, clearcoat: 1 }, Phys);
    S(g, 0.5, m, 0, 0.31, 0, 1.15, 0.62, 1.1);
    for (const [x, z] of [[0.2, 0.25], [-0.25, 0.15], [0.05, -0.3]]) S(g, 0.05, glass("bubble", 0xffffff, 0.4), x, 0.45, z, 1, 1, 1, 10, 8);
  },
  duck,
  gsquishy(g) {
    S(g, 0.62, mat("peachSq", 0xffb3c7, 0.7), 0, 0.58, 0, 1.1, 0.95, 1.1);
    const leaf = S(g, 0.16, mat("leaf", 0x3f8f2e, 0.6), 0.1, 1.15, 0, 1, 0.25, 0.55, 12, 8); leaf.rotation.z = -0.5;
    face(g, 0.66, 0.66, 1.5);
  },

  // ---------- 1 Crunchy Snacks ----------
  egg(g) { S(g, 0.3, mat("eggshell", 0xfff4e0, 0.6), 0, 0.39, 0, 1, 1.3, 1); },
  chips(g) {
    const m = mat("chip", 0xf3c24f, 0.6);
    for (let i = 0; i < 10; i++) {
      const c = C(g, 0.36, 0.36, 0.035, m, (Math.random() - 0.5) * 0.08, 0.02 + i * 0.055, (Math.random() - 0.5) * 0.08, 24);
      c.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * 3, (Math.random() - 0.5) * 0.25);
    }
  },
  cookie(g) {
    const c = mat("cookie", 0xc68a4a, 0.85);
    for (let i = 0; i < 3; i++) C(g, 0.45 - i * 0.02, 0.45 - i * 0.02, 0.14, c, (i - 1) * 0.03, 0.07 + i * 0.15, 0, 32);
    const chip = mat("chocChip", 0x3b2010, 0.4);
    for (let i = 0; i < 8; i++) { const a = i * 0.8; S(g, 0.045, chip, Math.cos(a) * 0.25, 0.44, Math.sin(a) * 0.25, 1, 0.6, 1, 10, 8); }
  },
  macaron(g) {
    const shell = mat("macaron", 0xff9ec7, 0.7);
    C(g, 0.38, 0.42, 0.18, shell, 0, 0.09, 0); C(g, 0.35, 0.35, 0.08, mat("macFill", 0xfff1e0, 0.6), 0, 0.22, 0); C(g, 0.42, 0.38, 0.18, shell, 0, 0.35, 0);
  },
  dalgona(g) {
    C(g, 0.5, 0.5, 0.08, mat("dalgona", 0xd99a3e, 0.3), 0, 0.04, 0);
    const st = add(g, new THREE.ExtrudeGeometry(starShape(0.22, 0.1), { depth: 0.01, bevelEnabled: false }), mat("dalStar", 0xa86a22, 0.4), 0, 0.085, 0);
    st.rotation.x = -Math.PI / 2;
    C(g, 0.015, 0.015, 0.5, mat("stick", 0xf0e0c0, 0.8), 0.48, 0.05, 0).rotation.z = Math.PI / 2.2;
  },
  chocolate(g) {
    const ch = mat("choc", 0x5a3215, 0.32);
    for (let b = 0; b < 2; b++) {
      const grp = new THREE.Group(); grp.position.y = b * 0.2; grp.rotation.y = b * 0.5; g.add(grp);
      B(grp, 0.86, 0.12, 0.42, ch, 0, 0.06, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) B(grp, 0.19, 0.06, 0.18, ch, -0.31 + i * 0.205, 0.15, -0.1 + j * 0.2);
    }
  },
  candy(g) {
    S(g, 0.3, glass("candyRed", 0xff3355, 0.85), 0, 0.3, 0, 1.3, 1, 1);
    const wrap = glass("wrap", 0xffffff, 0.5);
    for (const s of [-1, 1]) { const c = add(g, new THREE.ConeGeometry(0.16, 0.3, 12), wrap, s * 0.5, 0.3, 0); c.rotation.z = s * Math.PI / 2; }
  },
  lollipop(g) {
    const swirl = canvasTex("swirl", 256, 256, (c, w) => {
      const cols = ["#ff4f8b", "#ffd23f", "#4fc3ff", "#7bd13a", "#ffffff"];
      for (let i = 0; i < 40; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.moveTo(w / 2, w / 2); c.arc(w / 2, w / 2, w / 2, (i / 40) * Math.PI * 2, ((i + 1) / 40) * Math.PI * 2); c.fill(); }
    });
    const d = C(g, 0.42, 0.42, 0.14, M("lolli", { map: swirl, roughness: 0.15, clearcoat: 1 }, Phys), 0, 0.62, 0);
    d.rotation.x = Math.PI / 2;
    C(g, 0.035, 0.035, 0.24, mat("stickW", 0xffffff, 0.6), 0, 0.12, 0, 12);
  },
  brulee(g) {
    C(g, 0.45, 0.4, 0.35, mat("ramekin", 0xf7f7f2, 0.3), 0, 0.175, 0);
    C(g, 0.42, 0.42, 0.04, glass("burnt", 0xc9761e, 0.9), 0, 0.37, 0);
  },
  chocegg(g) {
    S(g, 0.55, mat("chocEgg", 0x6b3a1a, 0.3), 0, 0.715, 0, 1, 1.3, 1);
    const ring = add(g, new THREE.TorusGeometry(0.56, 0.035, 8, 48), mat("@goldFoil", 0xf2c14e, 0.25, 1), 0, 0.72, 0); ring.rotation.x = Math.PI / 2;
  },

  // ---------- 2 Glass Fruit ----------
  gstrawberry(g) {
    S(g, 0.34, glass("gStraw", 0xff2d55), 0, 0.42, 0, 1, 1.2, 1);
    const seed = glass("gSeed", 0xffe28a, 0.9);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 0.25 + (i % 5) * 0.08; S(g, 0.025, seed, Math.cos(a) * 0.3, y, Math.sin(a) * 0.3, 1, 1.4, 1, 8, 6); }
    for (let i = 0; i < 5; i++) { const l = add(g, new THREE.ConeGeometry(0.06, 0.25, 4), glass("gLeaf", 0x3ddc84, 0.75), 0, 0.82, 0); l.rotation.set(Math.PI / 2.2, i * 1.256, 0, "YXZ"); l.translateY(0.08); }
  },
  ggrape(g) {
    const m = glass("gGrape", 0x8e44ff, 0.62);
    let k = 0;
    for (let row = 0; row < 4; row++) for (let i = 0; i <= 3 - row; i++) {
      const n = 4 - row, a = (i / n) * Math.PI * 2 + row;
      S(g, 0.15, m, Math.cos(a) * 0.08 * n, 0.15 + row * 0.2, Math.sin(a) * 0.08 * n, 1, 1, 1, 20, 14); k++;
    }
    S(g, 0.15, m, 0, 0.95, 0, 1, 1, 1, 20, 14);
    C(g, 0.02, 0.02, 0.2, glass("gStem", 0x6b8e23, 0.9), 0, 1.15, 0, 8);
  },
  gkiwi(g) { S(g, 0.36, glass("gKiwi", 0x7bd13a), 0, 0.36, 0, 1.25, 1, 1); S(g, 0.22, glass("gKiwiCore", 0xf3ffd0, 0.4), 0, 0.36, 0, 1.25, 1, 1); },
  gorange(g) { S(g, 0.4, glass("gOrange", 0xff9a1f), 0, 0.4, 0); S(g, 0.08, glass("gLeaf", 0x3ddc84, 0.75), 0.08, 0.8, 0, 1.6, 0.3, 0.8); },
  gbanana(g) { add(g, new THREE.TubeGeometry(bananaCurve(), 32, 0.14, 16), glass("gBanana", 0xffe14d, 0.66)); },
  gapple(g) {
    S(g, 0.4, glass("gApple", 0xff3b3b), 0, 0.37, 0, 1, 0.92, 1);
    C(g, 0.022, 0.03, 0.2, glass("gStem", 0x6b8e23, 0.9), 0, 0.8, 0, 8);
    S(g, 0.1, glass("gLeaf", 0x3ddc84, 0.75), 0.1, 0.82, 0, 1, 0.25, 0.5, 12, 8);
  },
  gpeach(g) { S(g, 0.42, glass("gPeach", 0xffa3a3), 0, 0.42, 0); S(g, 0.1, glass("gLeaf", 0x3ddc84, 0.75), 0.06, 0.85, 0, 1.6, 0.3, 0.8, 12, 8); },
  gmango(g) { S(g, 0.4, glass("gMango", 0xffc233), 0, 0.38, 0, 1.3, 0.95, 0.95); },
  gpineapple(g) {
    S(g, 0.36, glass("gPine", 0xffd23f), 0, 0.54, 0, 1, 1.5, 1);
    for (let i = 0; i < 7; i++) { const l = add(g, new THREE.ConeGeometry(0.06, 0.45, 4), glass("gLeaf", 0x3ddc84, 0.75), 0, 1.05, 0); l.rotation.set(0.35 + (i % 2) * 0.2, i * 0.9, 0, "YXZ"); l.translateY(0.12); }
  },
  gmelon(g) {
    S(g, 0.62, glass("gMelon", 0x2fae55, 0.5), 0, 0.53, 0, 1.12, 0.86, 1);
    S(g, 0.5, glass("gMelonCore", 0xff3b5c, 0.55), 0, 0.53, 0, 1.12, 0.86, 1);
  },

  // ---------- 3 Keycaps & Toys ----------
  keycap(g) { keycap(g, 0, 0, 0, 1.5, 0xffd6e8, "A", "#ffd6e8"); },
  crayons(g) {
    B(g, 0.7, 0.45, 0.25, mat("crayonBox", 0x2fae55, 0.6), 0, 0.225, 0);
    const cols = [0xe53935, 0xfb8c00, 0xfdd835, 0x43a047, 0x1e88e5, 0x8e24aa, 0xec407a, 0x6d4c41];
    cols.forEach((c, i) => {
      const x = -0.28 + i * 0.08, m = mat("crayon" + c, c, 0.7);
      C(g, 0.035, 0.035, 0.3, m, x, 0.5, 0, 10); add(g, new THREE.ConeGeometry(0.035, 0.08, 10), m, x, 0.69, 0);
    });
  },
  pushpop(g) {
    B(g, 0.82, 0.1, 0.82, mat("popBase", 0xffffff, 0.5), 0, 0.05, 0);
    const cols = [0xff5c8a, 0xffb02e, 0x5ad66f, 0x4fa8ff];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const b = add(g, new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("pop" + cols[r], cols[r], 0.4), -0.3 + c * 0.2, 0.1, -0.3 + r * 0.2);
      b.scale.y = 0.9;
    }
  },
  cube(g) {
    B(g, 0.7, 0.7, 0.7, mat("cubeBlack", 0x111111, 0.4), 0, 0.35, 0);
    const cols = [0xffffff, 0xffd500, 0xb71234, 0xff5800, 0x0046ad, 0x009b48];
    const sticker = (i: number) => mat("stick" + cols[i % 6], cols[i % 6], 0.35);
    let n = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const u = -0.23 + a * 0.23, v = 0.12 + b * 0.23;
      const f = add(g, new THREE.PlaneGeometry(0.2, 0.2), sticker(n++), u, v, 0.352); f.castShadow = false;
      const t = add(g, new THREE.PlaneGeometry(0.2, 0.2), sticker(n++ + 1), u, 0.702, -0.23 + b * 0.23); t.rotation.x = -Math.PI / 2; t.castShadow = false;
      const s = add(g, new THREE.PlaneGeometry(0.2, 0.2), sticker(n++ + 2), 0.352, v, -0.23 + a * 0.23); s.rotation.y = Math.PI / 2; s.castShadow = false;
    }
    g.rotation.y = -0.5;
  },
  toycar(g) {
    const red = mat("carRed", 0xe53935, 0.3, 0.6);
    B(g, 0.95, 0.25, 0.48, red, 0, 0.27, 0, 2); B(g, 0.5, 0.22, 0.42, red, -0.05, 0.5, 0, 2);
    B(g, 0.52, 0.16, 0.44, glass("carGlass", 0x9fd8ff, 0.7), -0.05, 0.5, 0);
    const tire = mat("tire", 0x151515, 0.85);
    for (const [x, z] of [[0.3, 0.24], [-0.3, 0.24], [0.3, -0.24], [-0.3, -0.24]]) { const w = C(g, 0.13, 0.13, 0.1, tire, x, 0.13, z, 20); w.rotation.x = Math.PI / 2; }
  },
  gamepad(g) {
    const body = mat("padBody", 0x2b2f38, 0.45);
    B(g, 0.7, 0.18, 0.36, body, 0, 0.12, 0); S(g, 0.22, body, -0.36, 0.13, 0.04, 1, 0.55, 1.1); S(g, 0.22, body, 0.36, 0.13, 0.04, 1, 0.55, 1.1);
    const btn = [0x4caf50, 0xf44336, 0x2196f3, 0xffeb3b];
    btn.forEach((c, i) => C(g, 0.045, 0.045, 0.04, mat("btn" + c, c, 0.3), 0.3 + [0, 0.07, -0.07, 0][i], 0.23, [-0.07, 0, 0, 0.07][i], 16));
    B(g, 0.16, 0.04, 0.05, mat("dpad", 0x111111, 0.4), -0.3, 0.23, 0); B(g, 0.05, 0.04, 0.16, mat("dpad", 0x111111, 0.4), -0.3, 0.23, 0);
    g.scale.setScalar(1.3);
  },
  keytower(g) {
    const cols = [0xffd6e8, 0xc9f2ff, 0xfff3b0, 0xd8f5c4, 0xe6dcff, 0xffd8b8];
    const chars = ["H", "E", "L", "L", "O", "!"];
    cols.forEach((c, i) => keycap(g, (i % 2) * 0.05 - 0.025, i * 0.19, 0, 0.9, c, chars[i], "#" + c.toString(16).padStart(6, "0")));
  },
  clock(g) {
    const red = mat("clockRed", 0xd32f2f, 0.3, 0.6);
    const body = C(g, 0.36, 0.36, 0.2, red, 0, 0.48, 0, 40); body.rotation.x = Math.PI / 2;
    const dial = C(g, 0.3, 0.3, 0.02, mat("dial", 0xfaf7ef, 0.4), 0, 0.48, 0.11, 40); dial.rotation.x = Math.PI / 2;
    const hand = mat("hand", 0x111111, 0.4);
    B(g, 0.02, 0.2, 0.01, hand, 0, 0.56, 0.125); B(g, 0.15, 0.02, 0.01, hand, 0.06, 0.48, 0.125);
    for (const s of [-1, 1]) S(g, 0.13, mat("bell", 0xd9d9d9, 0.2, 1), s * 0.22, 0.85, 0, 1, 0.7, 1, 20, 12);
    for (const s of [-1, 1]) { const l = C(g, 0.03, 0.03, 0.22, red, s * 0.22, 0.1, 0, 8); l.rotation.z = s * 0.4; }
  },
  globe(g) {
    C(g, 0.38, 0.42, 0.22, mat("wood", 0x8b5a2b, 0.7), 0, 0.11, 0);
    S(g, 0.4, glass("globeGlass", 0xdff4ff, 0.3), 0, 0.6, 0);
    add(g, new THREE.ConeGeometry(0.14, 0.32, 12), mat("tree", 0x2e7d32, 0.7), 0, 0.5, 0);
    S(g, 0.3, mat("snow", 0xffffff, 0.9), 0, 0.3, 0, 1, 0.25, 1);
  },
  keyboard(g) {
    B(g, 1.3, 0.16, 0.55, mat("kbBase", 0x2b2f38, 0.45), 0, 0.08, 0);
    const cols = [0xffd6e8, 0xc9f2ff, 0xfff3b0, 0xe6dcff];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) {
      const k = add(g, new THREE.CylinderGeometry(0.035, 0.05, 0.07, 4, 1), mat("cap" + cols[(r + c) % 4], cols[(r + c) % 4], 0.45), -0.55 + c * 0.11, 0.2, -0.18 + r * 0.12);
      k.rotation.y = Math.PI / 4;
    }
    g.rotation.x = 0.12;
  },

  // ---------- 4 Treasure Vault ----------
  coins(g) {
    const geo = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 20); // shared inside this item only
    const m = mat("goldCoin", 0xf2c14e, 0.25, 1);
    for (let i = 0; i < 32; i++) {
      const r = Math.sqrt(Math.random()) * 0.45, a = Math.random() * 6.28;
      const y = 0.02 + (0.45 - r) * 0.7 * Math.random() + Math.floor(i / 12) * 0.04;
      const c = add(g, geo, m, Math.cos(a) * r, y, Math.sin(a) * r); c.rotation.set(Math.random() * 0.6, 0, Math.random() * 0.6);
    }
  },
  cup(g) {
    lathe(g, [[0, 0], [0.3, 0], [0.3, 0.05], [0.07, 0.12], [0.06, 0.4], [0.3, 0.55], [0.38, 0.95], [0.35, 0.95], [0.27, 0.58], [0, 0.5]], mat("silver", 0xdfe6ec, 0.15, 1));
  },
  goldbar(g) {
    const b = C(g, 0.28, 0.42, 0.3, mat("goldBar", 0xf2c14e, 0.2, 1), 0, 0.15, 0, 4); b.rotation.y = Math.PI / 4; b.scale.set(1.7, 1, 0.8);
    const b2 = C(g, 0.28, 0.42, 0.3, mat("goldBar", 0xf2c14e, 0.2, 1), 0.05, 0.45, 0.02, 4); b2.rotation.y = Math.PI / 4 + 0.3; b2.scale.set(1.7, 1, 0.8);
  },
  crown(g) {
    const gold = mat("crownGold", 0xf2c14e, 0.2, 1);
    C(g, 0.4, 0.38, 0.3, gold, 0, 0.15, 0, 40, 1, true);
    C(g, 0.38, 0.38, 0.02, mat("velvet", 0x8e1b3a, 0.9), 0, 0.08, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(g, new THREE.ConeGeometry(0.08, 0.3, 4), gold, Math.cos(a) * 0.38, 0.44, Math.sin(a) * 0.38); S(g, 0.04, glass("crownGem" + (i % 3), [0xff2d55, 0x3fd0ff, 0x3ddc84][i % 3], 0.9), Math.cos(a) * 0.39, 0.16, Math.sin(a) * 0.39, 1, 1, 1, 10, 8); }
  },
  ruby(g) { gem(g, "ruby", 0xe0115f, "brilliant"); },
  emerald(g) { gem(g, "emerald", 0x1fbf6a, "emerald"); },
  sapphire(g) { gem(g, "sapphire", 0x2251ff, "brilliant"); },
  trophy(g) {
    const gold = mat("trophyGold", 0xf2c14e, 0.18, 1);
    B(g, 0.45, 0.16, 0.45, mat("trophyBase", 0x2b2b2b, 0.5), 0, 0.08, 0);
    lathe(g, [[0, 0.16], [0.08, 0.16], [0.06, 0.45], [0.36, 0.7], [0.4, 1.05], [0.36, 1.05], [0.3, 0.75], [0, 0.66]], gold);
    for (const s of [-1, 1]) { const h = add(g, new THREE.TorusGeometry(0.14, 0.03, 8, 20, Math.PI), gold, s * 0.42, 0.85, 0); h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; }
  },
  safe(g) {
    const gold = mat("safeGold", 0xd9a632, 0.25, 1);
    B(g, 1.05, 1.0, 0.95, mat("safeBody", 0x40464d, 0.42, 0.75), 0, 0.5, 0, 6);
    B(g, 0.85, 0.8, 0.04, mat("safeDoor", 0x4b525a, 0.35, 0.75), 0, 0.5, 0.49, 4);
    const dial = C(g, 0.13, 0.13, 0.06, gold, -0.12, 0.55, 0.53); dial.rotation.x = Math.PI / 2;
    B(g, 0.06, 0.26, 0.06, gold, 0.24, 0.5, 0.54);
  },
  diamond(g) { gem(g, "diamondGem", 0xa6ecff, "brilliant"); g.scale.setScalar(1.15); },

  // ---------- daily specials ----------
  gummy(g) {
    const m = M("gummyRed", { color: 0xff3b5c, roughness: 0.15, transparent: true, opacity: 0.82, clearcoat: 1 }, Phys);
    S(g, 0.38, m, 0, 0.42, 0, 1, 1.15, 0.85); S(g, 0.28, m, 0, 0.92, 0, 1, 0.95, 0.85);
    for (const s of [-1, 1]) { S(g, 0.1, m, s * 0.2, 1.16, 0); S(g, 0.12, m, s * 0.33, 0.55, 0.05); S(g, 0.14, m, s * 0.22, 0.1, 0.05); }
  },
  cake(g) {
    const cream = mat("cream", 0xfff3e0, 0.7), pink = mat("pinkIcing", 0xff9ec7, 0.6);
    C(g, 0.55, 0.55, 0.35, cream, 0, 0.175, 0); C(g, 0.56, 0.56, 0.06, pink, 0, 0.36, 0);
    C(g, 0.36, 0.36, 0.28, cream, 0, 0.53, 0); C(g, 0.37, 0.37, 0.05, pink, 0, 0.69, 0);
    C(g, 0.03, 0.03, 0.2, mat("candle", 0x4fc3ff, 0.5), 0, 0.82, 0, 10);
    add(g, new THREE.ConeGeometry(0.04, 0.1, 10), mat("@flame", 0xffb300, 0.5, 0, { emissive: 0xff8a00, emissiveIntensity: 2 }), 0, 0.97, 0);
  },
  disco(g) {
    S(g, 0.5, M("disco", { color: 0xd9dde2, metalness: 1, roughness: 0.08, flatShading: true }), 0, 0.55, 0, 1, 1, 1, 18, 12);
    C(g, 0.02, 0.02, 0.1, mat("chain", 0x888888, 0.4, 1), 0, 1.1, 0, 8);
  },
  pumpkin(g) {
    const o = mat("pumpkin", 0xff8a1f, 0.6);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; S(g, 0.3, o, Math.cos(a) * 0.22, 0.36, Math.sin(a) * 0.22, 0.8, 1.15, 0.8); }
    C(g, 0.05, 0.07, 0.2, mat("pStem", 0x5d7a2a, 0.8), 0, 0.78, 0, 10);
  },
  goldduck(g) { withVariant("gold", () => duck(g)); },
  rainbow(g) {
    const cols = [0xff4f6d, 0xffa53b, 0xffe14d, 0x5ad66f, 0x4fa8ff];
    cols.forEach((c, i) => { const r = add(g, new THREE.TorusGeometry(0.55 - i * 0.08, 0.045, 10, 32, Math.PI), mat("rb" + c, c, 0.5), 0, 0.12, 0); r.position.y = 0.12; });
    const cloud = mat("cloud", 0xffffff, 0.9);
    for (const s of [-1, 1]) { S(g, 0.16, cloud, s * 0.48, 0.14, 0); S(g, 0.12, cloud, s * 0.62, 0.1, 0.05); S(g, 0.12, cloud, s * 0.36, 0.1, 0.05); }
  },
  snowman(g) {
    const snow = mat("snowman", 0xffffff, 0.9);
    S(g, 0.4, snow, 0, 0.38, 0); S(g, 0.3, snow, 0, 0.92, 0); S(g, 0.21, snow, 0, 1.33, 0, 1, 1, 1, 24, 16);
    const nose = add(g, new THREE.ConeGeometry(0.04, 0.2, 10), mat("carrot", 0xff7a1a, 0.6), 0, 1.33, 0.27); nose.rotation.x = Math.PI / 2;
    const coal = mat("coal", 0x111111, 0.6);
    S(g, 0.03, coal, -0.08, 1.4, 0.19, 1, 1, 1, 8, 6); S(g, 0.03, coal, 0.08, 1.4, 0.19, 1, 1, 1, 8, 6);
    g.scale.setScalar(0.9);
  },
  crate(g) {
    B(g, 0.9, 0.7, 0.7, mat("cardboard", 0xc49a6c, 1), 0, 0.35, 0, 3);
    B(g, 0.92, 0.02, 0.16, mat("tape", 0xe8d9b5, 0.4), 0, 0.705, 0);
    B(g, 0.16, 0.72, 0.02, mat("tape", 0xe8d9b5, 0.4), 0, 0.35, 0.355);
  },
};
