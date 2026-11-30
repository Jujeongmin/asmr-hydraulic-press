// Zone 9: ASMR Lab. The classics of crushing videos: sand, foam, clay, beads.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, glassCore, blobGeo, flute, eyesAt,
  dustTex, canvasTex, RoundedBoxGeometry, type Builder, type G,
} from "./kit";

type Geo = THREE.BufferGeometry;
/** Repeatable "random" numbers, so an item looks the same on every spawn and in its icon. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Turn (X, then Y, then Z) and move a geometry before it is merged with others. */
function place<T extends Geo>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  return geo;
}
/** kit's blobGeo with top-down UVs added (it has none), so a texture can sit on it. */
function blobUV(R: number, H: number, lobes: number[][], size = R * 2.7) {
  const geo = blobGeo(R, H, lobes), pos = geo.attributes.position as THREE.BufferAttribute, uv: number[] = [];
  for (let i = 0; i < pos.count; i++) uv.push(pos.getX(i) / size + 0.5, pos.getZ(i) / size + 0.5);
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
/** Height of a blobGeo surface at distance d from its centre (lobes ignored). */
const blobY = (R: number, H: number, d: number) => H * Math.pow(Math.cos(Math.asin(Math.min(1, Math.pow(d / R, 1.25)))), 0.62);
/** Small rough lumps scattered on the plate (crumbs of sand, foam, chalk). [x, z, size] each. */
function crumbs(g: G, m: THREE.Material, pts: number[][]) {
  const list = pts.map(([x, z, s], i) => {
    const c = new THREE.DodecahedronGeometry(s, 0); c.scale(1, 0.7, 0.85);
    return place(c, x, s * 0.55, z, i, i * 2.1, i * 0.7);
  });
  add(g, mergeGeometries(list), m);
}

// ----- floral foam -----
const FOAM = [["#1e7a3a", "#105226", "#3f9c57"], ["#288a45", "#17642f", "#4dac65"]];
/** Six face materials of a floral foam brick: speckled sides, and a top with factory score lines (and finger holes). */
function foamMats(shade: number, holes = false) {
  const [base, dark, light] = FOAM[shade];
  const side = M("asmrFoamSide" + shade, { map: dustTex("asmrFoamSideTex" + shade, base, [dark, light, dark], 3400), roughness: 0.97 });
  const key = "asmrFoamTop" + shade + (holes ? "H" : "");
  const top = M(key, { roughness: 0.97, map: canvasTex(key + "Tex", 256, 128, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) { c.globalAlpha = 0.3 + Math.random() * 0.4; c.fillStyle = i % 3 ? dark : light; c.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4); }
    c.globalAlpha = 0.6;
    for (const x of [w / 3, (2 * w) / 3]) { c.fillStyle = dark; c.fillRect(x - 2, 0, 3, h); c.fillStyle = light; c.fillRect(x + 1.5, 0, 1.5, h); }
    c.globalAlpha = 1;
    if (holes) for (const [x, y, r] of [[0.62, 0.3, 9], [0.74, 0.62, 8], [0.52, 0.7, 7], [0.86, 0.3, 6], [0.2, 0.72, 7]]) {
      const gr = c.createRadialGradient(x * w, y * h, 1, x * w, y * h, r);
      gr.addColorStop(0, "#06230f"); gr.addColorStop(0.7, "#0e3d1c"); gr.addColorStop(1, dark);
      c.fillStyle = gr; c.beginPath(); c.arc(x * w, y * h, r, 0, 7); c.fill();
    }
  }) });
  return [side, side, top, side, side, side];
}
function foamBrick(g: G, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, shade = 0, holes = false) {
  const m = RB(g, w, h, d, 0.02, foamMats(shade, holes), x, y + h / 2, z, 3);
  m.rotation.y = ry;
  return m;
}
/** A cut flower pushed into the foam: stem, one leaf, a head that turns its face to the viewer. */
function flower(g: G, x: number, y: number, z: number, h: number, r: number, key: string, petal: number, centre: number, leanX = 0, leanZ = 0, n = 12) {
  const s = sub(g, x, y, z); s.rotation.set(leanX, 0, leanZ);
  C(s, 0.013, 0.016, h + 0.04, mat("asmrStem", 0x3a9a30, 0.6), 0, h / 2 - 0.02, 0, 8);
  S(s, 0.075, mat("asmrLeaf", 0x58b83a, 0.55), 0.055, h * 0.45, 0.01, 1, 0.16, 0.5, 12, 8).rotation.z = 0.55;
  const head = sub(s, 0, h, 0); head.rotation.x = 0.95;
  const petals: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const p = new THREE.SphereGeometry(1, 10, 6); p.scale(r * 0.5, r * 0.08, r * 0.2);
    p.translate(r * 0.55, 0, 0); p.rotateZ(0.16); p.rotateY((i / n) * Math.PI * 2);
    petals.push(p);
  }
  add(head, mergeGeometries(petals), M(key, { color: petal, roughness: 0.5, emissive: petal, emissiveIntensity: 0.12 }));
  S(head, r * 0.32, mat(key + "Eye", centre, 0.75), 0, r * 0.06, 0, 1, 0.55, 1, 14, 10);
}

// ----- chalk -----
/** Fat pavement chalk lying along x: slightly tapered, thin end at -x. */
function chalkGeo(len: number, r: number) {
  const r2 = r * 0.86, e = 0.014;
  const geo = new THREE.LatheGeometry([[0, 0], [r - e, 0], [r, e], [r2, len - e], [r2 - e, len], [0, len]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  geo.translate(0, -len / 2, 0); geo.rotateZ(Math.PI / 2);
  return geo;
}

/** Chalk surface: solid colour with paler rubbed patches and dust specks. */
const chalkTex = (key: string, base: string, lite: string) => canvasTex(key, 128, 128, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  c.fillStyle = lite;
  for (let i = 0; i < 22; i++) { c.globalAlpha = 0.12 + Math.random() * 0.2; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 16, 3 + Math.random() * 7, Math.random() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < 500; i++) { c.globalAlpha = 0.3 + Math.random() * 0.4; c.fillStyle = i % 3 ? lite : "#ffffff"; c.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3); }
  c.globalAlpha = 1;
});

// ----- foam bricks -----
function brickMats() {
  const base = "#b8381c", dark = "#77200f", light = "#da6540";
  const pores = (c: CanvasRenderingContext2D, w: number, h: number, n: number) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.25 + Math.random() * 0.35; c.fillStyle = i % 3 ? dark : light;
      c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 2, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  };
  const side = M("asmrBrickSide", { map: canvasTex("asmrBrickSideTex", 256, 128, (c, w, h) => pores(c, w, h, 900)), roughness: 0.92 });
  const top = M("asmrBrickTop", { roughness: 0.92, map: canvasTex("asmrBrickTopTex", 256, 128, (c, w, h) => {
    pores(c, w, h, 900);
    for (const x of [0.2, 0.5, 0.8]) { // the three holes of a house brick
      const gr = c.createRadialGradient(x * w, h / 2, 2, x * w, h / 2, h * 0.24);
      gr.addColorStop(0, "#2a0a05"); gr.addColorStop(0.8, "#57160b"); gr.addColorStop(1, dark);
      c.fillStyle = gr; c.beginPath(); c.arc(x * w, h / 2, h * 0.24, 0, 7); c.fill();
    }
  }) });
  return [side, side, top, side, side, side];
}

export const asmr: Record<string, Builder> = {
  // Sand castle pressed from a bucket mould: keep, four corner turrets, a tall middle tower with a paper flag.
  kineticsand(g) {
    const sand = M("asmrSand", { map: dustTex("asmrSandTex", "#cf9545", ["#a86c26", "#eec27c", "#b87a30", "#f6d596"], 5200), roughness: 1 });
    const shade = mat("asmrSandShade", 0x6b4012, 1);
    add(g, blobUV(0.62, 0.09, [[3, 0.05, 1], [5, 0.04, 2.2], [2, 0.06, 4]]), sand).scale.z = 0.84;
    RB(g, 0.74, 0.34, 0.52, 0.03, sand, 0, 0.23, 0, 3); // the keep: y 0.06 .. 0.40
    const merlon = (x: number, y: number, z: number, ry = 0, s = 0.07) => place(new THREE.BoxGeometry(s, s, s), x, y + s / 2, z, 0, ry);
    const wall: Geo[] = [];
    for (const x of [-0.14, 0, 0.14]) wall.push(merlon(x, 0.395, 0.22), merlon(x, 0.395, -0.22));
    for (const z of [-0.07, 0.07]) wall.push(merlon(-0.33, 0.395, z), merlon(0.33, 0.395, z));
    add(g, mergeGeometries(wall), sand);
    const tower = (x: number, y: number, z: number, h: number, r: number, n: number) => {
      C(g, r * 0.86, r, h, sand, x, y + h / 2, z, 28);
      const ring: Geo[] = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; ring.push(merlon(Math.cos(a) * r * 0.65, y + h - 0.005, Math.sin(a) * r * 0.65, -a, r * 0.4)); }
      add(g, mergeGeometries(ring), sand, x, 0, z);
    };
    tower(-0.36, 0, 0.25, 0.55, 0.15, 6); tower(0.36, 0, 0.25, 0.53, 0.15, 6);
    tower(-0.36, 0, -0.25, 0.66, 0.15, 6); tower(0.36, 0, -0.25, 0.64, 0.15, 6);
    tower(0, 0.39, 0, 0.47, 0.2, 8);
    // door and arrow slits: darker, damp sand in the shade
    const arch = new THREE.Shape(); arch.moveTo(-0.075, 0); arch.lineTo(-0.075, 0.12); arch.absarc(0, 0.12, 0.075, Math.PI, 0, true); arch.lineTo(0.075, 0);
    add(g, new THREE.ExtrudeGeometry(arch, { depth: 0.018, bevelEnabled: false }), shade, 0, 0.08, 0.25);
    for (const s of [-1, 1]) S(g, 0.022, shade, s * 0.36, 0.36, 0.25 + 0.137, 1, 2, 0.3, 10, 8);
    // paper flag on a toothpick
    C(g, 0.008, 0.008, 0.28, mat("asmrPick", 0xf0dfba, 0.8), 0, 0.99, 0, 8);
    const flag = new THREE.Shape(); flag.moveTo(0, 0); flag.lineTo(0.2, -0.06); flag.lineTo(0, -0.12);
    add(g, new THREE.ShapeGeometry(flag), M("asmrFlag", { color: 0xe8263a, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x7a0010, emissiveIntensity: 0.3 }), 0.006, 1.125, 0);
    crumbs(g, sand, [[0.5, 0.42, 0.04], [0.36, 0.5, 0.028], [-0.52, 0.36, 0.035], [-0.3, 0.52, 0.025], [0.62, 0.1, 0.03], [-0.64, -0.05, 0.028], [0.1, 0.56, 0.02]]);
    eyesAt(g, 0.078, [[-0.085, 0.65, 0.162, -0.45, 0, 0.89], [0.085, 0.65, 0.162, 0.45, 0, 0.89]]);
  },
  // A green brick of florist's foam with finger holes poked in it and one gerbera stuck in the top.
  floralfoam(g) {
    foamBrick(g, 0.96, 0.36, 0.48, 0, 0, 0, 0, 0, true);
    flower(g, -0.22, 0.36, 0, 0.3, 0.19, "asmrPetalPink", 0xff3f8a, 0xffc61a, -0.1, 0.1);
    crumbs(g, foamMats(0)[0], [[0.52, 0.3, 0.035], [0.44, 0.38, 0.022], [0.6, 0.18, 0.02], [-0.56, 0.26, 0.024], [0.3, 0.4, 0.016]]);
    eyesAt(g, 0.09, [[-0.03, 0.2, 0.243], [0.19, 0.2, 0.243]]);
  },
  // Six bars of modelling clay in rainbow order, stacked a little crooked, with a rolled ball and a worm on top.
  claystack(g) {
    const ridge = canvasTex("asmrClayRidge", 128, 128, (c, w, h) => {
      c.fillStyle = "#e9e9e9"; c.fillRect(0, 0, w, h);
      for (let y = 2; y < h; y += 8) { c.fillStyle = "#a9a9a9"; c.fillRect(0, y, w, 3); c.fillStyle = "#ffffff"; c.fillRect(0, y + 2, w, 1.5); }
    });
    const clay = (key: string, color: number, map?: THREE.Texture) => M(key, { color, map, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45 }, Phys);
    const cols = [0x8a3fd6, 0x1f7de6, 0x2bb548, 0xffd21f, 0xff861a, 0xe62e2a];
    const rnd = seeded(11);
    let y = 0;
    cols.forEach((col, i) => {
      const h = 0.095 + rnd() * 0.01;
      const m = RB(g, 0.88 - i * 0.012, h, 0.5 - i * 0.008, 0.032, clay("asmrClay" + i, col, ridge), (rnd() - 0.5) * 0.1, y + h / 2, (rnd() - 0.5) * 0.05, 4);
      m.rotation.y = (rnd() - 0.5) * (i ? 0.5 : 0.15); // the bottom bar lies almost square
      y += h - 0.004;
    });
    S(g, 0.09, clay("asmrClayBall", 0xff4fa0), -0.2, y + 0.085, 0.04, 1, 0.95, 1, 24, 16);
    const worm = clay("asmrClayWorm", 0x19c2c2);
    const path = new THREE.CatmullRomCurve3([V3(-0.02, y + 0.034, -0.12), V3(0.08, y + 0.034, 0.03), V3(0.19, y + 0.034, -0.06), V3(0.27, y + 0.034, 0.1)]);
    add(g, new THREE.TubeGeometry(path, 28, 0.036, 12), worm);
    S(g, 0.036, worm, -0.02, y + 0.034, -0.12, 1, 1, 1, 12, 10); S(g, 0.036, worm, 0.27, y + 0.034, 0.1, 1, 1, 1, 12, 10);
  },
  // A heap of soaked gel beads: small, see-through and wet, one in five with no colour at all, sitting in their own water.
  waterbeads(g) {
    const cols = [0x0f9bff, 0xff2f8a, 0xffb800, 0x1fc860, 0x8e45ff, 0xff5a12], CLEAR = cols.length;
    const rnd = seeded(5), sp = 0.135;
    // [x, y, z, r, colour]. Placed by hand: the two big front beads that carry the eyes, then five that rolled off the heap.
    const beads: number[][] = [[-0.118, 0.3, 0.3, 0.11, 0], [0.118, 0.3, 0.3, 0.11, 3],
      [0.5, 0.07, 0.26, 0.07, 4], [-0.52, 0.066, 0.2, 0.066, 2], [0.3, 0.064, 0.48, 0.064, 1], [-0.28, 0.07, 0.5, 0.07, CLEAR], [0.56, 0.064, -0.12, 0.064, 5]];
    const fixed = beads.length;
    for (let L = 0; L < 5; L++) {
      const R = 0.5 - L * 0.11, y = 0.07 + L * 0.105, ox = (L % 2) * sp * 0.5, oz = (L % 2) * sp * 0.29;
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
        const x = (i + (j & 1) * 0.5) * sp + ox + (rnd() - 0.5) * 0.022, z = j * sp * 0.866 + oz + (rnd() - 0.5) * 0.022;
        const r = 0.06 + rnd() * 0.015, col = rnd() < 0.16 ? CLEAR : Math.floor(rnd() * cols.length);
        const yy = L ? y + (rnd() - 0.5) * 0.016 : r; // the bottom layer rests on the plate
        if (Math.hypot(x, z) > R * (1 + 0.07 * Math.sin(3 * Math.atan2(z, x) + 1))) continue; // a heap, not a perfect disc
        if (beads.slice(0, fixed).some((b) => Math.hypot(x - b[0], yy - b[1], z - b[2]) < (r + b[3]) * 0.88)) continue;
        beads.push([x, yy, z, r, col]);
      }
    }
    // each bead: a clear tinted shell with a glowing heart inside (merged per colour)
    for (let k = 0; k <= CLEAR; k++) {
      const mine = beads.filter((b) => b[4] === k), clear = k === CLEAR;
      if (!mine.length) continue;
      const shells = mine.map(([x, y, z, r]) => place(new THREE.SphereGeometry(r, 12, 8), x, y, z));
      const cores = mine.map(([x, y, z, r]) => place(new THREE.SphereGeometry(r * (clear ? 0.4 : 0.66), 8, 6), x, y, z));
      add(g, mergeGeometries(cores), clear ? glassCore("asmrBeadCoreClear", 0x9fe0ff) : glassCore("asmrBeadCore" + k, cols[k]));
      add(g, mergeGeometries(shells), clear ? glassShell("asmrBeadShellClear", 0xe6f7ff, 0.3) : glassShell("asmrBeadShell" + k, cols[k], 0.55, { emissiveIntensity: 0.35, envMapIntensity: 0.5 }));
    }
    // a wet glint on every bead (toward the light)
    const glints = beads.map(([x, y, z, r]) => place(new THREE.SphereGeometry(r * 0.14, 6, 4), x + r * 0.3, y + r * 0.62, z + r * 0.68));
    add(g, mergeGeometries(glints), M("asmrBeadGlint", { color: 0xffffff, roughness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.9 }));
    // the water they were soaked in: a thin puddle under the heap and a few drops around it
    const water: Geo[] = [blobGeo(0.62, 0.012, [[3, 0.08, 1], [5, 0.05, 2]], 5, 48)];
    for (const [x, z, r] of [[0.62, 0.36, 0.055], [-0.66, 0.3, 0.045], [0.1, 0.68, 0.06], [-0.6, -0.3, 0.04]]) water.push(place(blobGeo(r, 0.01, [[3, 0.12, x * 9]], 4, 14), x, 0, z));
    add(g, mergeGeometries(water), glassShell("asmrBeadWater", 0x6fc6ff, 0.5, { emissiveIntensity: 0.3 }));
    eyesAt(g, 0.078, [[-0.118, 0.316, 0.408, -0.1, 0.15, 0.98], [0.118, 0.316, 0.408, 0.1, 0.15, 0.98]]);
  },
  // Pavement chalk: a little log pile of dusty pastel sticks, one snapped in two in front.
  chalk(g) {
    const kinds: [string, string][] = [["#ff478f", "#ff9cc4"], ["#1c8cee", "#8cc8ff"], ["#ffbe14", "#ffe78a"], ["#38b84c", "#9be6a4"], ["#ff7420", "#ffbd8a"], ["#8a52e0", "#c8adff"]];
    const m = kinds.map(([base, lite], i) => M("asmrChalk" + i, { map: chalkTex("asmrChalkTex" + i, base, lite), roughness: 1 }));
    // [colour, x, y, z, yaw, length, radius]
    const pile = [
      [1, -0.02, 0.093, -0.2, 0.06, 0.84, 0.1], [2, 0.03, 0.093, 0.0, Math.PI - 0.05, 0.8, 0.1], [0, -0.03, 0.093, 0.2, 0.04, 0.86, 0.1],
      [3, 0.03, 0.25, -0.1, Math.PI - 0.04, 0.8, 0.1], [4, -0.02, 0.25, 0.1, 0.05, 0.84, 0.1],
      [5, 0.02, 0.407, 0.0, Math.PI + 0.13, 0.78, 0.1],
      [1, 0.34, 0.08, 0.5, 0.75, 0.3, 0.086], [1, -0.02, 0.085, 0.56, 0.2, 0.26, 0.092], // the snapped stick
      [2, -0.42, 0.08, 0.47, -0.5, 0.36, 0.086],
    ];
    for (const [k, x, y, z, yaw, len, r] of pile) add(g, chalkGeo(len, r), m[k], x, y, z).rotation.set(0, yaw, r * 0.14 / len, "YXZ");
    // chalk dust rubbed off on the plate
    for (const [k, x, z, s] of [[1, 0.17, 0.55, 0.1], [2, -0.3, 0.56, 0.08], [0, 0.5, 0.28, 0.06]]) S(g, s, m[k], x, 0.001, z, 1.3, 0.025, 0.8, 16, 6).rotation.y = x * 3;
    crumbs(g, m[1], [[0.16, 0.52, 0.022], [0.2, 0.6, 0.014], [0.1, 0.62, 0.012]]);
    eyesAt(g, 0.07, [[-0.1, 0.306, 0.177, 0, 0.57, 0.82], [0.1, 0.306, 0.177, 0, 0.57, 0.82]]);
    g.rotation.y = 0.38; // turned a little so the round ends show
  },
  // A teal tub so full that the blue dough has pushed the lid up; a pinched-off ball and a rolled sausage lie beside it.
  playdough(g) {
    lathe(g, [[0, 0], [0.29, 0], [0.3, 0.012], [0.335, 0.43], [0.352, 0.437], [0.352, 0.47], [0.335, 0.476], [0, 0.476]], gloss("asmrTub2", 0x2ec4b6, 0.3), 48);
    const lbl = canvasTex("asmrDoughLabel2", 1024, 128, (c, w, h) => {
      c.fillStyle = "#fffaf0"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#2ec4b6"; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
      const dots = ["#e3263a", "#1a9fe8", "#2fb64a", "#ff861a", "#8a3fd6"];
      for (let i = 0; i < 26; i++) { const x = ((i + 0.5) / 26) * w; if (Math.abs(x - w / 2) < 190) continue; c.fillStyle = dots[i % 5]; c.beginPath(); c.arc(x, h / 2 + (i % 2 ? 14 : -14), 15, 0, 7); c.fill(); }
      c.fillStyle = "#1668c9"; c.font = "900 84px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("DOUGH", w / 2, h / 2 + 4);
    });
    C(g, 0.3315, 0.3115, 0.24, M("asmrDoughLabel2", { map: lbl, roughness: 0.5 }), 0, 0.24, 0, 48, 1, true).rotation.y = Math.PI;
    // dough: a muffin top that bulges over the rim, a little lopsided
    const dough = M("asmrDough", { map: dustTex("asmrDoughTex", "#1797e0", ["#35b0f2", "#0f80c6"], 900), roughness: 0.62, sheen: 0.6, sheenColor: 0xbfe9ff }, Phys);
    const prof = new THREE.SplineCurve([[0.3, 0.42], [0.335, 0.47], [0.372, 0.53], [0.375, 0.62], [0.34, 0.72], [0.26, 0.79], [0.14, 0.825], [0.0001, 0.835]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(26);
    const dg = new THREE.LatheGeometry(prof, 56), pos = dg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), py = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), t = Math.max(0, (py - 0.47) / 0.36);
      const k = 1 + (0.045 * Math.sin(2 * a + 1) + 0.03 * Math.sin(3 * a + 2.5) + 0.015 * Math.sin(7 * a)) * Math.min(1, t * 3);
      pos.setXYZ(i, x * k, py + 0.018 * Math.sin(3 * a + 0.7) * t, z * k);
    }
    dg.computeVertexNormals();
    add(g, dg, dough).rotation.y = Math.PI; // seam of the lathe to the back
    S(g, 0.075, dough, 0.27, 0.46, 0.25, 1, 1.35, 0.8, 16, 12); // a lump squeezing down over the rim
    S(g, 0.085, dough, 0.47, 0.08, 0.18, 1, 0.94, 1, 20, 14); // pinched-off ball
    const roll = new THREE.CapsuleGeometry(0.05, 0.22, 6, 16); roll.rotateZ(Math.PI / 2);
    add(g, roll, dough, -0.47, 0.05, 0.14).rotation.y = 0.5; // a short rolled sausage on the other side
    // the lid, tipped up at the front
    const lid = add(g, flute(new THREE.LatheGeometry([[0, 0.03], [0.34, 0.03], [0.345, 0], [0.372, 0], [0.376, 0.012], [0.376, 0.07], [0.36, 0.082], [0.33, 0.082], [0.32, 0.066], [0, 0.066]].map(([x, y]) => new THREE.Vector2(x, y)), 72), 36, 0.008),
      gloss("asmrDoughLid", 0xe3263a, 0.3), -0.03, 0.745, -0.07);
    lid.rotation.set(-0.3, 0, 0.1);
    eyesAt(g, 0.085, [[-0.11, 0.62, 0.36, -0.28, 0.1, 0.95], [0.11, 0.62, 0.36, 0.28, 0.1, 0.95]]);
  },
  // Purple glitter slime glugging out of a tipped-over jar into a sparkly puddle; the pink lid lies behind.
  glitterslime(g) {
    const tex = canvasTex("asmrGlitterTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#7a2bd4"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? "rgba(50,8,120,0.22)" : "rgba(200,120,255,0.2)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 14 + Math.random() * 30, 0, 7); c.fill(); }
      const cols = ["#ffffff", "#ffd9ff", "#9ff3ff", "#ffe27a", "#ff8fe0"];
      for (let i = 0; i < 1100; i++) { c.globalAlpha = 0.55 + Math.random() * 0.45; c.fillStyle = cols[i % 5]; const s = 1 + Math.random() * 2.4; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
      c.globalAlpha = 1;
    });
    const goo = M("asmrGlitterGoo", { map: tex, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 }, Phys);
    const P = [0.12, 0.14], Lp = [0.1, 0.13]; // centres of the puddle and of the big lump on it
    add(g, blobUV(0.43, 0.15, [[3, 0.13, 0.4], [5, 0.07, 2], [2, 0.08, 3.5]]), goo, P[0], 0, P[1]);
    add(g, blobUV(0.3, 0.27, [[3, 0.09, 2], [4, 0.05, 1]]), goo, Lp[0], 0.06, Lp[1]);
    add(g, blobUV(0.09, 0.055, [[3, 0.16, 0]]), goo, -0.44, 0, 0.44);
    add(g, blobUV(0.06, 0.04, [[2, 0.2, 1]]), goo, 0.5, 0, 0.5);
    // the jar on its side, mouth toward the puddle, still half full
    const jar = sub(g, -0.32, 0.262, -0.22); jar.rotation.set(Math.PI / 2, 0.9, 0, "YXZ"); // local +y = out of the mouth
    C(jar, 0.215, 0.215, 0.37, goo, 0, -0.005, 0, 32);
    lathe(jar, [[0, -0.2], [0.225, -0.2], [0.25, -0.175], [0.25, 0.14], [0.228, 0.165], [0.228, 0.215]], glassShell("asmrJar", 0xd6ecff, 0.32), 40);
    const ring = mat("asmrJarRing", 0xeef4ff, 0.3);
    for (const y of [0.175, 0.205]) add(jar, new THREE.TorusGeometry(0.231, 0.011, 8, 40), ring, 0, y, 0).rotation.x = Math.PI / 2;
    S(g, 0.2, goo, -0.07, 0.19, 0.0, 1.1, 0.85, 1.15).rotation.y = 0.9; // the tongue of slime between jar and puddle
    add(g, flute(new THREE.CylinderGeometry(0.26, 0.265, 0.09, 64), 30, 0.012), gloss("asmrJarLid", 0xff4fa3, 0.3), 0.34, 0.045, -0.36).rotation.y = 0.3;
    // big sequins lying in the surface
    const rnd = seeded(31), flakes: Geo[][] = [[], [], []];
    for (let i = 0; i < 34; i++) {
      const onLump = i % 3 === 0, [cx, cz] = onLump ? Lp : P, R = onLump ? 0.3 : 0.43, H = onLump ? 0.27 : 0.15;
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.78, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const y = (onLump ? 0.06 : 0) + blobY(R, H, d);
      if (!onLump && Math.hypot(x - Lp[0], z - Lp[1]) < 0.27) continue; // hidden under the lump
      const f = new THREE.IcosahedronGeometry(0.014 + rnd() * 0.012, 0); f.scale(1, 0.45, 1);
      flakes[i % 3].push(place(f, x, y + 0.002, z, rnd(), rnd() * 3, 0));
    }
    const shine = [gold("asmrFlakeGold"), silver("asmrFlakeSilver"), M("asmrFlakePink", { color: 0xff9be8, metalness: 0.6, roughness: 0.25, emissive: 0xff4fc8, emissiveIntensity: 0.6 })];
    flakes.forEach((f, i) => { if (f.length) add(g, mergeGeometries(f), shine[i]); });
    eyesAt(g, 0.08, [[0.0, 0.29, 0.325, -0.22, 0.62, 0.75], [0.2, 0.29, 0.325, 0.22, 0.62, 0.75]]);
  },
  // A roll of bubble wrap lying on its side with a length pulled off toward the viewer. Every bubble is real.
  bubblewrap(g) {
    const sheet = M("asmrWrapSheet", { color: 0x3d9ee2, roughness: 0.22, clearcoat: 0.6, side: THREE.DoubleSide }, Phys);
    const bub = gloss("asmrWrapBubble", 0xaddffb, 0.08, { emissive: 0x2a6f9a, emissiveIntensity: 0.25 });
    const cap = M("asmrWrapCap", { roughness: 0.4, map: canvasTex("asmrWrapCapTex", 256, 256, (c, w) => {
      c.fillStyle = "#3d9ee2"; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#d9f1ff"; c.lineWidth = 3; c.beginPath();
      for (let a = 0; a < Math.PI * 14; a += 0.1) { const r = w * 0.14 + (a / (Math.PI * 14)) * w * 0.35; c.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); }
      c.stroke();
      c.fillStyle = "#b98a55"; c.beginPath(); c.arc(w / 2, w / 2, w * 0.135, 0, 7); c.fill(); // cardboard core
      c.fillStyle = "#2f2118"; c.beginPath(); c.arc(w / 2, w / 2, w * 0.1, 0, 7); c.fill();
    }) });
    const R = 0.3, L = 0.92, b = 0.037, sp = 0.086, cy = R + 0.012, nA = 26, nX = Math.floor(L / sp);
    const roll = new THREE.CylinderGeometry(R, R, L, 48); roll.rotateZ(Math.PI / 2);
    add(g, roll, [sheet, cap, cap], 0, cy, 0);
    const hemi = () => new THREE.SphereGeometry(b, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
    const bubs: Geo[] = [];
    for (let k = 0; k < nA; k++) {
      const th = (k / nA) * Math.PI * 2; // 0 = facing the viewer, PI/2 = top
      if (Math.sin(th) < -0.9) continue; // none underneath: the roll rests there
      for (let i = 0; i < nX; i++) bubs.push(place(hemi(), (i - (nX - 1) / 2 + (k % 2 ? 0.25 : -0.25)) * sp, cy + Math.sin(th) * R, Math.cos(th) * R, Math.PI / 2 - th));
    }
    // the loose end: flat on the plate, rippling, curling up at the edge
    const fy = (x: number, z: number) => 0.008 + Math.max(0, z - 0.46) ** 2 * 1.8 + 0.006 * Math.sin(x * 9 + 1) * (z / 0.64);
    const flap = new THREE.PlaneGeometry(L * 0.98, 0.64, 16, 14); flap.rotateX(-Math.PI / 2); flap.translate(0, 0, 0.32);
    const fp = flap.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) fp.setY(i, fy(fp.getX(i), fp.getZ(i)));
    flap.computeVertexNormals();
    add(g, flap, sheet);
    for (let j = 0; j < 6; j++) {
      const z = 0.2 + j * sp * 0.866;
      for (let i = 0; i < nX; i++) { const x = (i - (nX - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * sp; bubs.push(place(hemi(), x, fy(x, z), z)); }
    }
    add(g, mergeGeometries(bubs), bub);
    eyesAt(g, 0.085, [[-0.11, 0.44, 0.312, 0, 0.42, 0.91], [0.11, 0.44, 0.312, 0, 0.42, 0.91]]);
    g.rotation.y = -0.45; // turned so the rolled-up end with its cardboard core shows
  },
  // Squishy prank bricks: a little pyramid of spongy red house bricks, the top one with a squeezed waist.
  foambricks(g) {
    const mats = brickMats(), rnd = seeded(17), W = 0.5, H = 0.2, D = 0.26, step = H - 0.003;
    const j = (a = 0.02) => (rnd() - 0.5) * a;
    const brick = (x: number, y: number, z: number, ry: number) => { RB(g, W, H, D, 0.035, mats, x, y + H / 2, z, 3).rotation.y = ry; };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) brick(sx * 0.258 + j(), 0, sz * 0.136 + j(), j(0.08));
    brick(j(), step, -0.136 + j(), j(0.08));
    brick(0, step, 0.14, 0); // this one carries the eyes
    const sq = new RoundedBoxGeometry(W, H, D, 8, 0.035), pos = sq.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const k = 1 - 0.3 * Math.exp(-((pos.getX(i) / 0.1) ** 2)); pos.setY(i, pos.getY(i) * k); pos.setZ(i, pos.getZ(i) * k); }
    add(g, sq, mats, 0.01, 2 * step + H / 2, 0.02).rotation.y = 0.28;
    eyesAt(g, 0.085, [[-0.105, step + H / 2, 0.14 + D / 2 + 0.002], [0.105, step + H / 2, 0.14 + D / 2 + 0.002]]);
  },
  // Finale: a wobbly tower of twenty-seven foam bricks, much taller than it is wide, two bricks pushed half out, crowned with flowers.
  foamtower(g) {
    const rnd = seeded(23), W = 0.66, H = 0.15, D = 0.21, gap = 0.225, N = 9;
    const lean = (L: number) => (L - 4) * 0.008; // every layer sits a little further over, so the tower leans
    for (let L = 0; L < N; L++) for (let k = -1; k <= 1; k++) {
      const alongX = L % 2 === 1, face = L === 5 && k === 1;
      const j = (a: number) => (face ? 0 : (rnd() - 0.5) * a);
      let slide = j(0.03);
      if (L === 4 || L === 6) slide = -Math.abs(slide); // the layers round the face never stick out over the eyes
      if (L === 1 && k === -1) slide = 0.2;   // pushed out to the right
      if (L === 7 && k === 0) slide = -0.18;  // pushed out to the left
      const off = k * gap + j(0.012);
      foamBrick(g, W, H, D, (alongX ? slide : off) + lean(L), L * H, alongX ? off : slide, (alongX ? 0 : Math.PI / 2) + j(0.07), (L + k + 2) % 2, L === N - 1);
    }
    const top = N * H, lx = lean(N - 1);
    flower(g, -0.17 + lx, top, 0.2, 0.12, 0.14, "asmrPetalPink", 0xff3f8a, 0xffc61a, -0.12, 0.14);
    flower(g, 0.04 + lx, top, 0.0, 0.18, 0.135, "asmrPetalSun", 0xffc21a, 0x6a3a12, -0.08, -0.03, 14);
    flower(g, 0.2 + lx, top, 0.2, 0.1, 0.12, "asmrPetalRed", 0xff4a26, 0xffe27a, -0.1, -0.2, 10);
    flower(g, -0.22 + lx, top, -0.16, 0.15, 0.11, "asmrPetalLilac", 0xb06bff, 0xffe27a, -0.05, 0.2, 10);
    crumbs(g, foamMats(0)[0], [[0.45, 0.28, 0.04], [0.5, 0.14, 0.025], [-0.46, 0.27, 0.035], [-0.5, 0.1, 0.02], [0.43, 0.02, 0.022], [-0.43, -0.12, 0.02], [0.48, -0.22, 0.018]]);
    eyesAt(g, 0.085, [[-0.11 + lean(5), 5.5 * H, gap + D / 2 + 0.002], [0.11 + lean(5), 5.5 * H, gap + D / 2 + 0.002]]);
  },
};
