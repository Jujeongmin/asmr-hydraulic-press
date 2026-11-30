// Zone 32: Art Studio. Paint squirts out of tubes and cans, jars and bottles shatter, pads and brushes squash.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, silver, glassShell, pillowCyl, blobGeo, flute, taperTube, starShape,
  eyesAt, canvasTex, dustTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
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
/** Round rope through the given points with rounded ends (squeezed paint, pot handles). */
function rope(pts: number[][], r: number, tub = 64, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, r * cap);
  }, tub, rad);
}
/** Stand something built along +y on `from`, pointing at `to`. */
function aim<T extends THREE.Object3D>(o: T, from: number[], to: number[]): T {
  o.position.set(from[0], from[1], from[2]);
  o.quaternion.setFromUnitVectors(UP, V3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize());
  return o;
}

// wet paint, shared by the whole zone
const PAINT: Record<string, number> = {
  red: 0xe3142a, orange: 0xff7a14, yellow: 0xffc21a, green: 0x2bb843, teal: 0x12b5a6, blue: 0x2f7bff, purple: 0x8540e0, pink: 0xff479a,
  magenta: 0xd81b7a, white: 0xf7f1e6,
};
const wet = (name: string) => gloss("artPaint_" + name, PAINT[name], 0.13, { emissive: PAINT[name], emissiveIntensity: 0.16 });

/**
 * Paint that ran down the side of something round: a thick band round radius `r` hanging from y = top.
 * It is `min` long everywhere and longer at each run [angle, extra length, width in radians]; every run ends in a fat rounded tip.
 * The top is closed inward to radius `inner` (0 = a full pool of paint, like an open can filled to the brim).
 */
function dripGeo(r: number, top: number, min: number, runs: number[][], th = 0.014, inner = r - 0.02, seg = 96, rows = 12) {
  const pos: number[] = [], idx: number[] = [], W = seg + 1;
  const len = (a: number) => {
    let d = min * (1 + 0.25 * Math.sin(5 * a + 1) + 0.15 * Math.sin(11 * a));
    for (const [a0, l, w] of runs) { let da = Math.abs(a - a0) % TAU; if (da > Math.PI) da = TAU - da; d += l * Math.exp(-((da / w) ** 2)); }
    return d;
  };
  for (let i = 0; i <= rows + 1; i++) {
    const v = i === 0 ? 0 : 1 - Math.pow(1 - (i - 1) / rows, 1.7);
    const rr = i === 0 ? inner : r + th * (0.62 + 0.38 * v) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 6)));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      pos.push(Math.cos(a) * rr, top - v * len(a), Math.sin(a) * rr);
    }
  }
  for (let i = 0; i <= rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

/** Paint brush along +y: end of the handle at y = 0, tip of the bristles at y = len. `r` is the thickest part of the handle. */
function brush(g: G, len: number, r: number, handle: THREE.Material, tip: THREE.Material, flat = false) {
  const b = sub(g);
  lathe(b, [[0, 0], [0.45 * r, 0.006], [0.62 * r, 0.05 * len], [0.8 * r, 0.25 * len], [r, 0.45 * len], [0.86 * r, 0.6 * len], [0.8 * r, 0.63 * len]], handle, 14);
  lathe(b, [[0.84 * r, 0.612 * len], [0.92 * r, 0.62 * len], [0.92 * r, 0.66 * len], [1.0 * r, 0.668 * len], [1.0 * r, 0.688 * len], [0.92 * r, 0.696 * len],
    [0.96 * r, 0.772 * len], [0.8 * r, 0.776 * len]], silver("artFerrule"), 14);
  const hair = sub(b); if (flat) hair.scale.set(1.55, 1, 0.55);
  lathe(hair, [[0.85 * r, 0.765 * len], [1.2 * r, 0.83 * len], [1.15 * r, 0.9 * len], [0.7 * r, 0.96 * len], [0, len]], mat("artBristle", 0xc98a4a, 0.85), 14);
  lathe(hair, [[1.21 * r, 0.868 * len], [1.2 * r, 0.9 * len], [0.75 * r, 0.963 * len], [0.3 * r, 0.995 * len], [0, len + 0.004]], tip, 14); // dipped in paint
  return b;
}
const lacquer = (name: string, color: number) => gloss("artHandle" + name, color, 0.25, { emissive: color, emissiveIntensity: 0.1 });
/** Wire spiral along x (the binding of a pad): `turns` loops of radius `rad`, centred on (0, cy, cz). */
class Coil extends THREE.Curve<THREE.Vector3> {
  len: number; rad: number; turns: number; cy: number; cz: number;
  constructor(len: number, rad: number, turns: number, cy: number, cz: number) { super(); this.len = len; this.rad = rad; this.turns = turns; this.cy = cy; this.cz = cz; this.arcLengthDivisions = 1600; }
  getPoint(u: number, target = new THREE.Vector3()) {
    const a = u * this.turns * TAU;
    return target.set((u - 0.5) * this.len, this.cy + Math.cos(a) * this.rad, this.cz + Math.sin(a) * this.rad);
  }
}

// paint tubes
/** Soft metal tube body along +y: round at y = 0 (the shoulder end), pressed flat into a wide crimp at y = len. The label faces +z. */
function tubeGeo(r: number, len: number) {
  const geo = new THREE.CylinderGeometry(r, r, len, 36, 18, true); geo.rotateY(Math.PI); geo.translate(0, len / 2, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const f = sstep(0.12, 1, pos.getY(i) / len);
    pos.setX(i, pos.getX(i) * (1 + 0.42 * f)); pos.setZ(i, pos.getZ(i) * (1 - 0.94 * f));
  }
  geo.computeVertexNormals();
  return geo;
}
/** One tube of paint standing on its cap (cap at y = 0, crimped tail at the top). Without the cap the threaded neck shows. */
function paintTube(g: G, name: string, r: number, len: number, capped = true) {
  const col = hex(PAINT[name]), k = r / 0.115, sh = 0.17 * k;
  const tex = canvasTex("artTubeTex_" + name, 256, 256, (c, w, h) => {
    c.fillStyle = col; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(0,0,0,0.2)"; c.fillRect(0, h * 0.95, w, h * 0.02);
    c.fillStyle = "rgba(255,255,255,0.28)"; c.fillRect(0, h * 0.08, w, h * 0.02);
    c.fillStyle = "#fffaf0"; c.fillRect(w * 0.34, h * 0.56, w * 0.32, h * 0.36);                     // the label
    c.fillStyle = col; c.beginPath(); c.arc(w * 0.5, h * 0.69, h * 0.075, 0, 7); c.fill();            // colour swatch
    c.fillStyle = "#3a3a48"; c.fillRect(w * 0.39, h * 0.8, w * 0.22, h * 0.026); c.fillRect(w * 0.43, h * 0.85, w * 0.14, h * 0.02);
  });
  const body = M("artTube_" + name, { map: tex, roughness: 0.3, metalness: 0.15, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);
  const metal = silver("artTubeMetal"), flat = gloss("artTubeCol_" + name, PAINT[name], 0.3, { emissive: PAINT[name], emissiveIntensity: 0.14 });
  add(g, tubeGeo(r, len), body, 0, sh, 0);
  lathe(g, [[0.04 * k, 0.085 * k], [0.06 * k, 0.1 * k], [0.1 * k, 0.135 * k], [r * 0.985, sh - 0.012 * k], [r, sh + 0.004]], flat, 32);    // shoulder
  RB(g, r * 2.84 + 0.01, 0.05 * k, 0.022, 0.008, metal, 0, sh + len + 0.014 * k, 0, 2);                                                 // folded crimp
  if (capped) {
    add(g, flute(new THREE.CylinderGeometry(0.066 * k, 0.076 * k, 0.1 * k, 28, 1), 14, 0.035), gloss("artTubeCap", 0xf4f0e6, 0.35), 0, 0.05 * k, 0);
  } else {
    C(g, 0.04 * k, 0.04 * k, 0.075 * k, metal, 0, 0.0625 * k, 0, 18);
    for (const y of [0.04, 0.062]) add(g, new THREE.TorusGeometry(0.041 * k, 0.006 * k, 6, 18), metal, 0, y * k, 0).rotation.x = Math.PI / 2; // screw thread
  }
}

export const art: Record<string, Builder> = {
  // Three tubes of paint: a fat blue one (the colour that squirts out) and a yellow one standing on their caps, and a red one lying in front with its cap off
  // and a worm of paint squeezed out onto the plate.
  painttubes(g) {
    const sx = -0.17, sz = -0.16;
    paintTube(sub(g, sx, 0, sz), "blue", 0.13, 0.66);
    const y2 = sub(g, 0.21, 0, -0.24); y2.rotation.y = -0.4; paintTube(y2, "yellow", 0.115, 0.52);
    // the red one lies across the front, crimp resting on the plate, nozzle to the right
    const r = 0.105, len = 0.5, sh = (0.17 * r) / 0.115, th = Math.atan((r - 0.008) / (len + 0.03));
    const o = sub(g, 0.1, sh * Math.sin(th) + r * Math.cos(th), 0.27), oy = o.position.y; o.rotation.y = 1.33;
    const t = sub(o); t.rotation.x = -(Math.PI / 2 + th);
    paintTube(t, "red", r, len, false);
    const f = 0.036 - oy; // height of the worm lying on the plate
    add(o, rope([[0, 0, -0.07], [0, 0, 0.0], [0, -0.035, 0.065], [0.01, f + 0.01, 0.13], [0.07, f, 0.18], [-0.05, f, 0.235], [0.05, f, 0.29], [-0.01, f, 0.33], [0.015, f + 0.03, 0.315]], 0.034, 72, 12), wet("red"));
    // its cap, left where it was unscrewed
    add(g, flute(new THREE.CylinderGeometry(0.06, 0.069, 0.091, 28, 1), 14, 0.035), gloss("artTubeCap", 0xf4f0e6, 0.35), 0.47, 0.0455, 0.0);
    eyesAt(g, 0.062, [[sx - 0.068, 0.56, sz + 0.066, -0.22, 0.25, 0.95], [sx + 0.068, 0.56, sz + 0.066, 0.22, 0.25, 0.95]]);
  },
  // A wooden painter's palette with a thumb hole, propped up on a pot of pink paint: dollops of colour round the rim,
  // a mixed smear, and the brush that mixed it.
  palette(g) {
    const a0 = -0.5, tilt = 0.8, depth = 0.03, bev = 0.008, face = depth + bev;
    const shape = new THREE.Shape();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * TAU; let d = Math.abs(a - TAU - a0) % TAU; if (d > Math.PI) d = TAU - d;
      const k = 1 - 0.2 * Math.exp(-((d / 0.3) ** 2)) + 0.04 * Math.sin(2 * a + 1), x = 0.52 * k * Math.cos(a), y = 0.4 * k * Math.sin(a);
      if (i) shape.lineTo(x, y); else shape.moveTo(x, y);
    }
    const hole = new THREE.Path(); hole.absellipse(0.25, -0.1, 0.075, 0.058, 0, TAU, true, -0.4); shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 24 });
    const uv = geo.attributes.uv as THREE.BufferAttribute, gp = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, gp.getX(i) / 1.1 + 0.5, gp.getY(i) / 0.9 + 0.5);
    const woodTex = canvasTex("artPaletteWood", 256, 256, (c, w, h) => {
      c.fillStyle = "#c98646"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        c.strokeStyle = i % 3 ? "#b06f33" : "#e0a565"; c.globalAlpha = 0.6; c.lineWidth = 1 + Math.random() * 2.5; c.beginPath();
        const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 9, w * 0.6, y - 9, w, y + 4); c.stroke();
      }
      c.globalAlpha = 1;
    });
    const p = sub(g, 0, 0.289, 0.1); p.rotation.x = -Math.PI / 2 + tilt;
    add(p, geo, M("artPalette", { map: woodTex, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4, emissive: 0x3a1c00, emissiveIntensity: 0.25 }, Phys));
    // dollops of paint round the top edge
    const cols = ["red", "orange", "yellow", "green", "blue", "purple"];
    [25, 55, 85, 115, 145, 172].forEach((deg, i) => {
      const a = (deg * Math.PI) / 180, x = 0.52 * 0.7 * Math.cos(a), y = 0.4 * 0.7 * Math.sin(a), R = 0.062 + (i % 3) * 0.006, m = wet(cols[i]);
      add(p, blobGeo(R, 0.042, [[3, 0.1, i * 1.7], [5, 0.06, i * 2.3]], 10, 32).rotateX(Math.PI / 2), m, x, y, face - 0.002);
      S(p, R * 0.5, m, x + 0.012 * Math.cos(i * 2.1), y + 0.012 * Math.sin(i * 2.1), face + 0.036, 1, 1, 0.62, 16, 10);
    });
    // where pink was mixed
    add(p, blobGeo(0.1, 0.014, [[2, 0.18, 0.4], [3, 0.14, 2], [5, 0.08, 1]], 8, 36).rotateX(Math.PI / 2), wet("pink"), -0.2, -0.17, face - 0.002);
    add(p, blobGeo(0.045, 0.02, [[2, 0.2, 1.3], [3, 0.1, 0]], 8, 24).rotateX(Math.PI / 2), wet("white"), -0.23, -0.14, face + 0.004);
    aim(brush(p, 0.56, 0.022, lacquer("Blue", 0x1f5fd0), wet("pink")), [0.33, -0.3, face + 0.021], [-0.2, -0.17, face + 0.026]);
    // the pot of paint it leans on
    const pot = sub(g, 0, 0, -0.072);
    C(pot, 0.14, 0.125, 0.3, gloss("artPotWhite", 0xf1ede2, 0.4), 0, 0.15, 0, 32);
    C(pot, 0.142, 0.137, 0.11, wet("pink"), 0, 0.14, 0, 32, 1, true);
    add(pot, new THREE.CircleGeometry(0.128, 32).rotateX(-Math.PI / 2), wet("pink"), 0, 0.301, 0);
    const s = Math.sin(tilt), c = Math.cos(tilt), eye = (x: number, y: number) => [x, 0.289 + y * s + (face + 0.002) * c, 0.1 - y * c + (face + 0.002) * s, 0, c, s];
    eyesAt(g, 0.07, [eye(-0.085, 0.035), eye(0.085, 0.035)]);
  },
  // A glass jar of murky rinse water bristling with brushes: round ones and flat ones, every handle a different colour,
  // every tip still loaded with paint.
  brushjar(g) {
    const R = 0.26;
    lathe(g, [[0, 0.012], [0.2, 0.012], [0.245, 0.03], [R, 0.08], [R, 0.4], [0.245, 0.45], [0.22, 0.475], [0.22, 0.525], [0.236, 0.53], [0.236, 0.552], [0.216, 0.557], [0.2, 0.545]],
      glassShell("artJarGlass", 0xd4eefa, 0.2), 48);
    add(g, pillowCyl(0.236, 0.21, 0.03, 0, 40), gloss("artJarWater", 0x3f4fc4, 0.1, { emissive: 0x1a2090, emissiveIntensity: 0.4 }), 0, 0.02, 0);
    const set: [number, number, number, number, string, number, string, boolean][] = [
      [0.2, 0.1, 1.04, 0.03, "Red", 0xd3202c, "blue", false],
      [1.15, 0.07, 1.1, 0.034, "Blue", 0x1f5fd0, "yellow", true],
      [2.05, 0.11, 0.98, 0.027, "Yellow", 0xf2b012, "red", false],
      [3.0, 0.08, 1.08, 0.031, "Green", 0x239a3c, "pink", false],
      [4.1, 0.05, 1.13, 0.036, "Black", 0x26262e, "green", true],
      [5.2, 0.09, 1.0, 0.029, "Orange", 0xf06a12, "purple", false],
    ];
    for (const [a, d, len, r, name, col, tip, flat] of set) {
      const rim = 0.22 - r * 1.05;
      aim(brush(g, len, r, lacquer(name, col), wet(tip), flat), [-Math.cos(a) * d, 0.03, -Math.sin(a) * d], [Math.cos(a) * rim, 0.53, Math.sin(a) * rim]).rotateY(a * 3);
    }
    eyesAt(g, 0.075, [[-0.1, 0.27, 0.245, -0.38, 0, 0.92], [0.1, 0.27, 0.245, 0.38, 0, 0.92]]);
  },
  // A hand-thrown clay vase with two ear handles: bare terracotta below, a painted zigzag band, turquoise glaze running down from the lip.
  claypot(g) {
    const tex = canvasTex("artPotTex", 512, 512, (c, w, h) => {
      c.fillStyle = "#bf5a34"; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 5) { // rings left by the potter's fingers
        c.globalAlpha = 0.1 + Math.random() * 0.14; c.fillStyle = Math.random() < 0.5 ? "#96401f" : "#de8455"; c.fillRect(0, y + Math.random() * 2, w, 1.5 + Math.random() * 1.5);
      }
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.25; c.fillStyle = i % 2 ? "#8a3a1c" : "#e39a70"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.globalAlpha = 1;
      c.fillStyle = "#f6e3b8"; c.fillRect(0, h * 0.73, w, h * 0.13);                                  // painted band
      c.strokeStyle = "#1a8f9c"; c.lineWidth = 10; c.lineJoin = "round"; c.beginPath();
      for (let i = 0; i <= 24; i++) { const x = (i / 24) * w, y = h * (i % 2 ? 0.757 : 0.833); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      c.fillStyle = "#74300f"; c.fillRect(0, h * 0.722, w, 5); c.fillRect(0, h * 0.86, w, 5);
      c.fillStyle = "#f6e3b8"; for (let i = 0; i < 24; i++) { c.beginPath(); c.arc(((i + 0.5) / 24) * w, h * 0.69, 5, 0, 7); c.fill(); }
      c.fillStyle = "#14a3ad"; c.fillRect(0, 0, w, h * 0.385);                                        // glaze, with runs (short ones at the front)
      for (let i = 0; i < 22; i++) {
        const x = ((i + Math.random() * 0.6) / 22) * w, front = Math.abs(x / w - 0.5) < 0.15;
        const len = h * (front ? 0.015 + Math.random() * 0.03 : 0.04 + Math.random() * 0.11), hw = 7 + Math.random() * 8;
        c.beginPath(); c.moveTo(x - hw, h * 0.37); c.lineTo(x - hw, h * 0.385 + len); c.arc(x, h * 0.385 + len, hw, Math.PI, 0, true); c.lineTo(x + hw, h * 0.37); c.fill();
      }
      c.globalAlpha = 0.35; c.fillStyle = "#6fe0e0"; c.fillRect(0, h * 0.05, w, h * 0.03); c.fillRect(0, h * 0.2, w, h * 0.02); c.globalAlpha = 1;
    });
    const clay = M("artPot", { map: tex, roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }, Phys);
    const wall = new THREE.SplineCurve([[0.22, 0], [0.27, 0.04], [0.33, 0.13], [0.4, 0.27], [0.43, 0.42], [0.4, 0.57], [0.31, 0.7], [0.22, 0.79], [0.185, 0.86], [0.2, 0.92], [0.26, 0.97], [0.29, 1.0]]
      .map(([x, y]) => new THREE.Vector2(x, y))).getSpacedPoints(64);
    add(g, new THREE.LatheGeometry(wall, 56), clay).rotation.y = Math.PI;
    const glaze = gloss("artPotGlaze", 0x14a3ad, 0.25, { emissive: 0x0a5a60, emissiveIntensity: 0.3 });
    lathe(g, [[0.29, 0.998], [0.278, 1.012], [0.255, 1.006], [0.2, 0.94], [0.17, 0.88]], glaze, 56);        // rolled lip
    add(g, new THREE.CircleGeometry(0.19, 32).rotateX(-Math.PI / 2), mat("artPotInside", 0x3a1a0c, 0.9), 0, 0.905, 0);
    const bare = mat("artPotClay", 0xb04f2c, 0.7, 0, { emissive: 0x3a1408, emissiveIntensity: 0.12 });
    for (const sd of [-1, 1]) add(g, rope([[0.36, 0.6, 0], [0.47, 0.66, 0], [0.5, 0.78, 0], [0.43, 0.88, 0], [0.3, 0.915, 0], [0.19, 0.9, 0]].map(([x, y, z]) => [x * sd, y, z]), 0.032, 40, 10), bare);
    eyesAt(g, 0.08, [[-0.11, 0.47, 0.417, -0.26, 0, 0.966], [0.11, 0.47, 0.417, 0.26, 0, 0.966]]);
  },
  // A spiral-bound drawing pad standing like a tent, open at a crayon rainbow, with the pencil slid through the spiral.
  sketchbook(g) {
    const W = 0.84, L = 0.94, d = 0.28, t = 0.05, px = -0.02, beta = Math.asin(d / L), H = L * Math.cos(beta), sb = Math.sin(beta), cb = Math.cos(beta), turns = 17;
    const page = canvasTex("artSketchPage", 512, 608, (c, w, h) => {
      c.fillStyle = "#f3e8cc"; c.fillRect(0, 0, w, h); c.lineCap = "round"; c.lineJoin = "round";
      const crayon = (col: string, lw: number, path: (j: () => number) => void) => { // a few shaky passes, like a crayon
        for (let k = 0; k < 4; k++) { c.strokeStyle = col; c.globalAlpha = 0.95; c.lineWidth = lw * (0.75 + Math.random() * 0.5); c.beginPath(); path(() => (Math.random() - 0.5) * 6); c.stroke(); }
        c.globalAlpha = 1;
      };
      const cx = w / 2, cy = h * 0.84, sx = w * 0.84, sy = h * 0.135;
      ["#e3142a", "#ff7a14", "#ffc21a", "#2bb843", "#2f7bff", "#8540e0"].forEach((col, i) => crayon(col, 21, (j) => c.arc(cx + j(), cy + j(), w * (0.4 - i * 0.046), Math.PI, TAU)));
      crayon("#ff9d00", 32, (j) => c.arc(sx + j(), sy + j(), 17, 0, TAU));                            // sun
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        crayon("#ff9d00", 9, () => { c.moveTo(sx + Math.cos(a) * 42, sy + Math.sin(a) * 42); c.lineTo(sx + Math.cos(a) * 58, sy + Math.sin(a) * 58); });
      }
      crayon("#1f78f0", 11, (j) => {                                                                   // cloud
        c.arc(w * 0.13 + j(), h * 0.16, 24, Math.PI * 0.6, TAU); c.arc(w * 0.21 + j(), h * 0.135, 30, Math.PI, TAU * 1.05);
        c.arc(w * 0.3 + j(), h * 0.16, 24, Math.PI, Math.PI * 2.4); c.lineTo(w * 0.11, h * 0.195);
      });
      crayon("#17962f", 11, (j) => { c.moveTo(0, h * 0.93); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * ((x / 16) % 2 ? 0.9 : 0.965) + j()); }); // grass
      c.fillStyle = "#6f6a60";                                                                        // punched holes
      for (let i = 0; i < turns; i++) { c.beginPath(); c.arc(w * (0.5 + ((i + 0.5) / turns - 0.5) * 0.9), h * 0.052, 5.5, 0, 7); c.fill(); }
    });
    const paper = mat("artPaper", 0xe9dfc4, 0.9), card = mat("artCard", 0x9a7648, 0.85);
    const sheet = M("artSketchSheet", { map: page, roughness: 0.9, envMapIntensity: 0.4 });
    const cover = gloss("artSketchCover", 0x1f8a8f, 0.5, { emissive: 0x0a3c40, emissiveIntensity: 0.3, clearcoat: 0.3 });
    const cy = H / 2 + (sb * t) / 2, cz = d / 2 + (cb * t) / 2;
    const front = sub(g, px, cy, cz); front.rotation.x = -beta;
    RB(front, W, L, t, 0.006, [paper, paper, paper, paper, sheet, card], 0, 0, 0, 2);
    const back = sub(g, px, H / 2 + sb * 0.017, -(d / 2 + cb * 0.017)); back.rotation.x = beta; // the cover and the used pages, flipped over
    RB(back, W, L, 0.014, 0.005, cover, 0, 0, -0.01, 2); RB(back, W - 0.012, L - 0.012, 0.02, 0.005, paper, 0, 0, 0.007, 2);
    const coil = new Coil(W * 0.9, 0.06, turns, H + 0.014, 0.006);
    add(g, new THREE.TubeGeometry(coil, turns * 14, 0.008, 6), mat("artCoil", 0x2c2c34, 0.3, 0.85, { emissive: 0x15151a, emissiveIntensity: 0.5 }), px, 0, 0);
    // the pencil, kept where it always is: slid through the spiral
    const pen = sub(g, px - 0.42, H + 0.037, 0.008), pb = sub(pen); pb.rotation.z = -Math.PI / 2;
    C(pb, 0.024, 0.024, 0.68, gloss("artPencil", 0xffb612, 0.3, { emissive: 0x6a4400, emissiveIntensity: 0.3 }), 0, 0.44, 0, 6);
    C(pb, 0.0255, 0.0255, 0.05, silver("artFerrule"), 0, 0.075, 0, 12); C(pb, 0.024, 0.022, 0.05, mat("artEraser", 0xff7a9c, 0.7), 0, 0.025, 0, 12);
    C(pb, 0.008, 0.024, 0.07, mat("artPencilWood", 0xe8c08a, 0.8), 0, 0.815, 0, 12); C(pb, 0.001, 0.008, 0.024, mat("artGraphite", 0x2a2a30, 0.4), 0, 0.862, 0, 10);
    const eye = (x: number, s: number) => [x + px, cy + s * cb + (t / 2 + 0.002) * sb, cz - s * sb + (t / 2 + 0.002) * cb, 0, sb, cb];
    eyesAt(g, 0.078, [eye(-0.11, 0.17), eye(0.11, 0.17)]);
  },
  // A can of hot pink spray paint: chrome dome and valve, white spray button, a black label with a paint splat,
  // and paint that has run down from under the shoulder.
  spraycan(g) {
    const R = 0.2, H0 = 0.025, H1 = 0.78;
    const tex = canvasTex("artSprayTex", 512, 256, (c, w, h) => {
      c.fillStyle = "#ff4fa3"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#e02a86"; c.fillRect(0, 0, w, h * 0.06);
      c.fillStyle = "#1d1d2b"; c.fillRect(0, h * 0.5, w, h * 0.37);                                   // label band
      c.fillStyle = "#ffe14d"; c.fillRect(0, h * 0.5, w, 5); c.fillRect(0, h * 0.87 - 5, w, 5);
      c.fillStyle = "#ffffff";                                                                        // splat
      c.beginPath(); c.ellipse(w / 2, h * 0.685, 74, 34, 0, 0, 7); c.fill();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2, rr = 1.12 + (i % 3) * 0.14, s = 4 + (i % 4) * 2.4;
        c.beginPath(); c.arc(w / 2 + Math.cos(a) * 74 * rr, h * 0.685 + Math.sin(a) * 30 * rr, s, 0, 7); c.fill();
      }
      c.fillStyle = "#e0207f"; c.font = "bold 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SPRAY", w / 2, h * 0.695);
      c.fillStyle = "#ffffff"; c.globalAlpha = 0.8;                                                   // small print round the back
      for (let i = 0; i < 5; i++) { c.fillRect(20, h * 0.56 + i * 14, 70 + (i % 2) * 20, 5); c.fillRect(w - 110, h * 0.56 + i * 14, 60 + (i % 3) * 14, 5); }
      c.globalAlpha = 1;
    });
    const body = M("artSprayBody", { map: tex, roughness: 0.25, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 }, Phys);
    const chrome = silver("artSprayChrome");
    C(g, R, R, H1 - H0, body, 0, (H0 + H1) / 2, 0, 48, 1, true).rotation.y = Math.PI;
    lathe(g, [[0, 0.02], [R - 0.03, 0.012], [R - 0.01, 0], [R + 0.006, 0.008], [R + 0.006, 0.024], [R - 0.002, 0.032]], chrome, 48);  // rolled seam at the bottom
    lathe(g, [[R - 0.002, H1 - 0.008], [R + 0.007, H1], [R + 0.007, H1 + 0.014], [R - 0.004, H1 + 0.022], [R - 0.022, H1 + 0.052], [R - 0.062, H1 + 0.096], [0.108, H1 + 0.118],
      [0.112, H1 + 0.124], [0.112, H1 + 0.136], [0.1, H1 + 0.142], [0.085, H1 + 0.14], [0.07, H1 + 0.128], [0.03, H1 + 0.126], [0.024, H1 + 0.15], [0, H1 + 0.15]], chrome, 48); // dome and valve cup
    const white = gloss("artSprayButton", 0xf6f3ec, 0.35);
    lathe(g, [[0.02, H1 + 0.14], [0.056, H1 + 0.146], [0.06, H1 + 0.158], [0.06, H1 + 0.212], [0.05, H1 + 0.228], [0, H1 + 0.231]], white, 28);
    C(g, 0.016, 0.016, 0.012, wet("magenta"), 0, H1 + 0.19, 0.057, 14).rotation.x = Math.PI / 2;   // the nozzle, stained with paint
    C(g, 0.006, 0.006, 0.014, mat("artSprayHole", 0x2a0a1c, 0.6), 0, H1 + 0.19, 0.058, 8).rotation.x = Math.PI / 2;
    add(g, dripGeo(R + 0.001, H1 - 0.004, 0.028, [[0.35, 0.2, 0.1], [1.05, 0.07, 0.07], [2.2, 0.06, 0.07], [2.85, 0.24, 0.1], [3.8, 0.14, 0.09], [4.7, 0.27, 0.1], [5.6, 0.12, 0.08]], 0.012, R - 0.004),
      wet("magenta"));
    add(g, blobGeo(0.085, 0.014, [[2, 0.2, 0.5], [3, 0.14, 2], [5, 0.07, 1]], 8, 32), wet("magenta"), -0.27, 0, 0.02);  // what dripped off onto the plate
    eyesAt(g, 0.075, [[-0.09, 0.53, 0.182, -0.45, 0, 0.89], [0.09, 0.53, 0.182, 0.45, 0, 0.89]]);
  },
  // A corked glass jar brim-full of gold glitter, with a paper label and a twine collar; some has spilled, with a few big star sequins.
  glitterjar(g) {
    const R = 0.3, j = sub(g); j.scale.setScalar(1.12);
    const glit = canvasTex("artGlitterTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#e09400"; c.fillRect(0, 0, w, h);
      const cols = ["#f0a800", "#ffb400", "#ffc61a", "#ffe98a", "#ff4f9a", "#35c8ff", "#ffb400", "#ffc61a"];
      for (let i = 0; i < 2400; i++) {
        c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.6 + Math.random() * 0.4;
        const s = 1.5 + Math.random() * 3.2; c.save(); c.translate(Math.random() * w, Math.random() * h); c.rotate(Math.random() * 3); c.fillRect(-s / 2, -s / 2, s, s); c.restore();
      }
      c.globalAlpha = 1; c.fillStyle = "#ffffff";
      for (let i = 0; i < 46; i++) { // glints
        const x = Math.random() * w, y = Math.random() * h, r = 4 + Math.random() * 6;
        c.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, q = k % 2 ? r * 0.22 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill();
      }
    });
    const glitter = M("artGlitter", { map: glit, roughness: 0.3, metalness: 0.5, emissive: 0xffffff, emissiveMap: glit, emissiveIntensity: 0.3 });
    // the fill behind the glass has its own, barely metallic material: a metallic wall mirrors the bright backdrop and washes out to peach
    const fill = M("artGlitterFill", { map: glit, color: 0xffe8b4, roughness: 0.4, metalness: 0.15, envMapIntensity: 0.35, emissive: 0xffc838, emissiveMap: glit, emissiveIntensity: 0.55 });
    lathe(j, [[0, 0.02], [0.23, 0.02], [0.275, 0.04], [0.288, 0.09], [0.288, 0.45], [0.27, 0.52], [0.2, 0.555], [0.08, 0.575], [0, 0.58]], fill, 40);
    lathe(j, [[0, 0.01], [0.24, 0.01], [0.285, 0.03], [R, 0.08], [R, 0.46], [0.285, 0.54], [0.24, 0.6], [0.2, 0.63], [0.2, 0.7], [0.215, 0.71], [0.215, 0.735], [0.195, 0.74]],
      glassShell("artGlitterGlass", 0xdff4ff, 0.13, { emissiveIntensity: 0.04 }), 48);
    const cork = M("artCork", { map: dustTex("artCorkTex", "#c4915a", ["#9a6a38", "#e0b684", "#7a4f26"], 900), roughness: 0.9, emissive: 0x3a2208, emissiveIntensity: 0.25 });
    lathe(j, [[0, 0.69], [0.184, 0.69], [0.19, 0.7], [0.206, 0.84], [0.196, 0.862], [0, 0.866]], cork, 32);
    add(j, new THREE.TorusGeometry(0.205, 0.013, 8, 40), mat("artTwine", 0xb58a4e, 0.9), 0, 0.662, 0).rotation.x = Math.PI / 2;
    S(j, 0.028, mat("artTwine", 0xb58a4e, 0.9), 0.05, 0.655, 0.205, 1.5, 1, 0.8, 12, 8);              // the knot
    const lab = canvasTex("artGlitterLabel", 320, 192, (c, w, h) => {
      c.fillStyle = "#fff4d8"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e0207f"; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = "#e0207f"; c.font = "bold 50px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GLITTER", w / 2, h * 0.52);
      c.fillStyle = "#ffb400";
      for (const [x, y] of [[40, 40], [w - 40, 40], [40, h - 40], [w - 40, h - 40]]) { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 14, a = (i / 10) * TAU; c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); } c.fill(); }
    });
    add(j, new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.2, 24, 1, true, -0.56, 1.12), M("artGlitterLabelMat", { map: lab, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab, emissiveIntensity: 0.1 }), 0, 0.19, 0);
    // spilled glitter and star sequins
    add(g, blobGeo(0.14, 0.02, [[2, 0.2, 0.4], [3, 0.16, 2], [5, 0.1, 1], [7, 0.05, 0]], 8, 40), glitter, 0.43, 0, 0.2);
    add(g, blobGeo(0.07, 0.014, [[3, 0.2, 1], [4, 0.1, 0]], 6, 28), glitter, -0.44, 0, 0.14);
    const stars: THREE.BufferGeometry[][] = [[], [], []], rnd = rng(7);
    const spots = [[0.4, 0.021, 0.2], [0.5, 0.019, 0.25], [0.57, 0.002, 0.03], [0.27, 0.002, 0.37], [-0.43, 0.014, 0.15], [-0.3, 0.002, 0.34], [-0.55, 0.002, 0.0]];
    spots.forEach(([x, y, z], i) => {
      const s = new THREE.ExtrudeGeometry(starShape(0.05 - (i % 3) * 0.007, 0.022), { depth: 0.006, bevelEnabled: false });
      s.rotateX(-Math.PI / 2); stars[i % 3].push(place(s, x, y, z, (rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3));
    });
    const sm = [gloss("artStarGold", 0xffc21a, 0.2, { metalness: 0.5, emissive: 0x7a5000, emissiveIntensity: 0.5 }), wet("pink"), gloss("artStarBlue", 0x25b8ff, 0.2, { emissive: 0x0a5a90, emissiveIntensity: 0.4 })];
    stars.forEach((list, i) => add(g, mergeGeometries(list), sm[i]));
    eyesAt(j, 0.082, [[-0.105, 0.43, 0.286, -0.35, 0, 0.94], [0.105, 0.43, 0.286, 0.35, 0, 0.94]]);
  },
  // A tight cluster of fat felt-tip markers standing on end, one of every colour; the teal one lies in front with its cap off.
  markers(g) {
    const MK: [string, number][] = [["Red", 0xe3142a], ["Yellow", 0xffc21a], ["Green", 0x2bb843], ["Purple", 0x8540e0], ["Blue", 0x2f7bff], ["Orange", 0xff7a14], ["Pink", 0xff479a], ["Teal", 0x12b5a6]];
    const lab = canvasTex("artMarkerLabel", 256, 128, (c, w, h) => {
      c.fillStyle = "#fbf8f0"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#3a3a48"; c.fillRect(0, 6, w, 6); c.fillRect(0, h - 12, w, 6);
      c.save(); c.translate(w / 2, h / 2); c.rotate(-Math.PI / 2); c.font = "bold 25px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("MARKER", 0, 0); c.restore();
    });
    const labelM = M("artMarkerLabelMat", { map: lab, roughness: 0.6, emissive: 0xffffff, emissiveMap: lab, emissiveIntensity: 0.1 });
    const bodyM = (i: number) => gloss("artMarker" + MK[i][0], MK[i][1], 0.3, { emissive: MK[i][1], emissiveIntensity: 0.12 });
    const capGeo = () => flute(new THREE.CylinderGeometry(0.078, 0.08, 0.25, 26, 1), 13, 0.028);
    /** One marker standing on its end plug; L = where the barrel ends and the cap (or the nib) begins. */
    const marker = (p: G, i: number, L: number, capped = true) => {
      const body = bodyM(i);
      lathe(p, [[0, 0], [0.044, 0], [0.056, 0.008], [0.056, 0.04], [0.07, 0.05], [0.07, L], [0.058, L + 0.004]], body, 22);
      C(p, 0.0712, 0.0712, 0.2, labelM, 0, 0.26, 0, 22, 1, true).rotation.y = Math.PI;
      if (capped) {
        add(p, capGeo(), body, 0, L + 0.105, 0); C(p, 0.05, 0.066, 0.022, body, 0, L + 0.241, 0, 20);
      } else {
        lathe(p, [[0.066, L], [0.062, L + 0.02], [0.05, L + 0.032], [0.038, L + 0.1], [0, L + 0.1]], gloss("artMarkerWhite", 0xf4f0e6, 0.4), 20);
        lathe(p, [[0.024, L + 0.098], [0.024, L + 0.135], [0.013, L + 0.166], [0, L + 0.17]], body, 14);   // felt tip
      }
    };
    const kit = sub(g, -0.06, 0, 0); kit.scale.setScalar(1.18);
    const bz = -0.08, ring: number[][] = [[2.094, 0, 0.63], [1.047, 1, 0.618], [0, 2, 0.645], [Math.PI, 3, 0.6], [4.189, 4, 0.655], [5.236, 5, 0.62]];
    for (const [a, i, L] of ring) { const m = sub(kit, Math.cos(a) * 0.158, 0, bz + Math.sin(a) * 0.158); m.rotation.y = Math.PI / 2 - a; marker(m, i, L); }
    marker(sub(kit, 0, 0, bz), 6, 0.67);
    const lay = sub(kit, -0.42, 0.07, 0.24); lay.rotation.y = 0.05; const li = sub(lay); li.rotation.z = -Math.PI / 2;
    marker(li, 7, 0.5, false);
    const cap = sub(kit, 0.37, 0.08, -0.02); cap.rotation.set(0, 1.2, Math.PI / 2);
    add(cap, capGeo(), bodyM(7)); C(cap, 0.05, 0.066, 0.022, bodyM(7), 0, 0.136, 0, 20);
    eyesAt(kit, 0.068, [[-0.079, 0.5, bz + 0.209], [0.079, 0.5, bz + 0.209]]);
  },
  // A squat glass bottle of blue-black ink with a paper label and a red feather quill standing in it; the screw cap lies beside it in a blot.
  inkbottle(g) {
    const b = sub(g, -0.1, 0, 0), R = 0.34;
    const ink = M("artInk", { color: 0x10103e, roughness: 0.12, emissive: 0x0c0c66, emissiveIntensity: 0.4 });
    lathe(b, [[0, 0.03], [0.26, 0.03], [0.31, 0.05], [0.325, 0.1], [0.325, 0.36], [0.3, 0.415], [0, 0.42]], ink, 40);
    lathe(b, [[0, 0.012], [0.27, 0.012], [0.325, 0.035], [R, 0.09], [R, 0.36], [0.32, 0.44], [0.25, 0.5], [0.17, 0.53], [0.14, 0.55], [0.14, 0.66], [0.165, 0.665], [0.165, 0.7], [0.14, 0.705], [0.12, 0.69]],
      glassShell("artInkGlass", 0x9fb8ff, 0.15), 48);
    add(b, new THREE.TorusGeometry(0.14, 0.014, 8, 32), ink, 0, 0.7, 0).rotation.x = Math.PI / 2;     // ink round the mouth
    const lab = canvasTex("artInkLabel", 320, 176, (c, w, h) => {
      c.fillStyle = "#f3e2b8"; c.fillRect(0, 0, w, h); c.strokeStyle = "#1c1c4a"; c.lineWidth = 7; c.strokeRect(9, 9, w - 18, h - 18); c.lineWidth = 2; c.strokeRect(20, 20, w - 40, h - 40);
      c.fillStyle = "#1c1c4a"; c.font = "bold 92px serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("INK", w / 2, h * 0.54);
    });
    add(b, new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.18, 24, 1, true, -0.5, 1.0), M("artInkLabelMat", { map: lab, roughness: 0.8, emissive: 0xffffff, emissiveMap: lab, emissiveIntensity: 0.1 }), 0, 0.16, 0);
    // the quill: a curved shaft, and a vane whose barbs sweep toward the tip, with a few splits
    const shaft = new THREE.CatmullRomCurve3([[-0.13, 0.05, 0], [-0.04, 0.42, 0], [0.03, 0.7, 0], [0.13, 0.95, 0], [0.27, 1.17, 0]].map(([x, y, z]) => V3(x, y, z)));
    add(b, taperTube(shaft, (t) => 0.014 - 0.01 * t, 40, 8), mat("artQuill", 0xe8d9b0, 0.5, 0, { emissive: 0x4a4020, emissiveIntensity: 0.3 }));
    const N = 72, MX = 8, t0 = 0.58, pos: number[] = [], uv: number[] = [], idx: number[] = [], P = V3(0, 0, 0), T = V3(0, 0, 0);
    for (let i = 0; i <= N; i++) {
      const u = i / N, t = t0 + (1 - t0) * u; shaft.getPointAt(t, P); shaft.getTangentAt(t, T);
      const prof = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.55)), 0.8);
      for (let j = 0; j <= MX; j++) {
        const s = (j / MX) * 2 - 1, side = s < 0 ? 0 : 1, a = Math.abs(s);
        let w = prof * (side ? 0.15 : 0.12);
        for (const [sd, tn] of [[1, 0.3], [1, 0.62], [0, 0.45], [0, 0.78]]) if (sd === side) w *= 1 - 0.55 * Math.exp(-(((u - tn) / 0.02) ** 2));
        pos.push(P.x - T.y * s * w + T.x * a * w * 0.6, P.y + T.x * s * w + T.y * a * w * 0.6, 0.004 - a * a * w * 0.3);
        uv.push(j / MX, u);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < MX; j++) { const q = i * (MX + 1) + j, r = q + MX + 1; idx.push(q, q + 1, r, r, q + 1, r + 1); }
    const vane = new THREE.BufferGeometry();
    vane.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); vane.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    vane.setIndex(idx); vane.computeVertexNormals();
    const ftex = canvasTex("artFeatherTex", 64, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#b50c2a"); gr.addColorStop(0.5, "#e01f2f"); gr.addColorStop(1, "#ff7a2a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.35; c.fillStyle = "#7a0618"; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
      c.globalAlpha = 1; c.fillStyle = "#ffe9c0"; c.fillRect(w / 2 - 2, 0, 4, h);
    });
    add(b, vane, M("artFeather", { map: ftex, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: ftex, emissiveIntensity: 0.25 }));
    // screw cap, and a blot on the plate
    const black = gloss("artInkCap", 0x1c1c26, 0.3, { emissive: 0x0a0a14, emissiveIntensity: 0.4 });
    add(b, flute(new THREE.CylinderGeometry(0.168, 0.168, 0.09, 30, 1), 22, 0.025), black, 0.5, 0.045, 0.02);
    add(b, blobGeo(0.085, 0.012, [[2, 0.2, 0.3], [3, 0.16, 2], [5, 0.08, 1]], 8, 32), ink, 0.42, 0, 0.24);
    eyesAt(b, 0.07, [[-0.11, 0.345, 0.326, -0.32, 0, 0.95], [0.11, 0.345, 0.326, 0.32, 0, 0.95]]);
  },
  // Finale: a tower of three paint cans, big to small, each one overflowing in its own colour (pink, teal, orange),
  // wire handles hanging, the top can open and brim-full with the brush laid across it.
  paintbuckets(g) {
    const tin = silver("artCanTin");
    const can = (x: number, y: number, z: number, r: number, h: number, name: string, turn: number, runs: number[][], inner: number, back: boolean) => {
      const c = sub(g, x, y, z), col = hex(PAINT[name]);
      C(c, r, r, h, tin, 0, h / 2, 0, 48, 1, true);
      const lt = canvasTex("artCanLabel_" + name, 1024, 128, (cx, w, hh) => {
        cx.fillStyle = "#fff6e0"; cx.fillRect(0, 0, w, hh);
        cx.fillStyle = col; cx.fillRect(0, hh * 0.72, w, hh * 0.28); cx.fillRect(0, 0, w, hh * 0.09);
        cx.fillStyle = "#2a2a38"; cx.font = "bold 62px sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText("PAINT", w / 2, hh * 0.43);
        cx.fillStyle = col; for (const sd of [-1, 1]) { cx.beginPath(); cx.arc(w / 2 + sd * 165, hh * 0.41, 22, 0, 7); cx.fill(); }
      });
      const lm = M("artCanLabelMat_" + name, { map: lt, roughness: 0.6, emissive: 0xffffff, emissiveMap: lt, emissiveIntensity: 0.12 });
      C(c, r + 0.003, r + 0.003, h * 0.62, lm, 0, h * 0.45, 0, 48, 1, true).rotation.y = Math.PI + turn;
      add(c, new THREE.TorusGeometry(r, 0.012, 8, 48), tin, 0, 0.012, 0).rotation.x = Math.PI / 2;      // bottom seam
      add(c, dripGeo(r + 0.004, h + 0.006, 0.035, runs, 0.016, inner), wet(name));                       // paint over the rim and down the side
      // ears and the wire handle, hanging down against the can
      const hy = h * 0.8, rx = r + 0.03, ry = r * 1.15 + 0.01, droop = Math.acos((r + 0.026) / ry);
      for (const sd of [-1, 1]) C(c, 0.03, 0.03, 0.03, tin, sd * (r + 0.008), hy, 0, 14).rotation.z = Math.PI / 2;
      const wire = add(c, new THREE.TorusGeometry(rx, 0.007, 6, 40, Math.PI), tin, 0, hy, 0);
      wire.scale.y = ry / rx; wire.rotation.x = (back ? -1 : 1) * (Math.PI / 2 + droop);
    };
    can(0, 0, 0, 0.4, 0.42, "pink", 0, [[0.3, 0.2, 0.11], [0.85, 0.27, 0.09], [2.35, 0.2, 0.1], [3.05, 0.33, 0.09], [3.9, 0.16, 0.11], [4.6, 0.28, 0.09], [5.5, 0.22, 0.1]], 0.3, false);
    can(0.025, 0.428, -0.01, 0.32, 0.36, "teal", 1.2, [[0.4, 0.22, 0.1], [2.7, 0.25, 0.1], [3.5, 0.14, 0.1], [4.4, 0.26, 0.1], [5.5, 0.18, 0.11]], 0.23, true);
    can(-0.02, 0.796, 0.01, 0.25, 0.3, "orange", -0.5, [[0.15, 0.1, 0.11], [0.95, 0.17, 0.1], [1.8, 0.21, 0.09], [2.75, 0.12, 0.1], [3.9, 0.2, 0.1], [5.2, 0.17, 0.11]], 0, false);
    aim(brush(g, 0.61, 0.028, lacquer("Red", 0xd3202c), wet("orange"), true), [0.42, 1.13, 0.1], [-0.17, 1.126, -0.06]).rotateY(Math.PI / 2);
    // what has already reached the plate
    add(g, blobGeo(0.11, 0.015, [[2, 0.2, 0.3], [3, 0.15, 2], [5, 0.08, 1]], 8, 36), wet("pink"), -0.5, 0, 0.04);
    add(g, blobGeo(0.07, 0.014, [[3, 0.2, 1], [4, 0.1, 0]], 8, 28), wet("teal"), 0.46, 0, -0.02);
    eyesAt(g, 0.085, [[0.025 - 0.105, 0.618, 0.303, -0.32, 0, 0.95], [0.025 + 0.105, 0.618, 0.303, 0.32, 0, 0.95]]);
  },
};
