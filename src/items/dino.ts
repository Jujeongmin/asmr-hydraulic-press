// Zone 39: Dino Park. Dinosaur toys and fossils: toy plastic creaks and snaps, old bone and stone crunch, the egg bursts.
// The toy dinosaurs are smooth tapering tubes with a vertex-painted belly and markings; the fossils are lumps and
// blocks pushed into shape, with code-drawn stone and bone textures.
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, sub, mat, gloss, glassShell, eggGeo, taperTube, eyesAt, canvasTex, dustTex,
  type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
type Geo = THREE.BufferGeometry;
type Attr = THREE.BufferAttribute;
const UP = V3(0, 1, 0);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smooth 0..1 ramp between a and b (also works with a > b for a falling ramp). */
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Colour as linear [r, g, b] for vertex painting. */
const lin = (hex: number) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a: number[], b: number[], t: number) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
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
/** Value at t (0..1) on a list of evenly spaced keys, eased between them. */
function keyAt(keys: number[], t: number) {
  const x = clamp01(t) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(x)), f = x - i;
  return lerp(keys[i], keys[i + 1], f * f * (3 - 2 * f));
}
type Limb = { geo: Geo; curve: THREE.CatmullRomCurve3; tub: number; rad: number };
/** Smooth tapering tube through points [x, y, z, radius] (body, tail, leg, horn); ends are rounded unless switched off. */
function limb(pts: number[][], tub = 28, rad = 14, capA = true, capB = true): Limb {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const radii = pts.map((p) => p[3]), len = curve.getLength();
  const cap = (d: number, r: number) => { const e = Math.min(0.3, r / len); return d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2)); };
  const geo = taperTube(curve, (t) => {
    const r = keyAt(radii, curve.getUtoTmapping(t, 0));
    return Math.max(0.0008, r * (capA ? cap(t, radii[0]) : 1) * (capB ? cap(1 - t, radii[radii.length - 1]) : 1));
  }, tub, rad);
  return { geo, curve, tub, rad };
}
/**
 * Vertex colours for a limb whose spine lies in the x-y plane: `col` gets t (0..1 along it), belly (-1 back .. 1 belly)
 * and side (-1 .. 1 across) for every vertex.
 */
function paint(l: Limb, col: (t: number, belly: number, side: number) => number[]) {
  const pos = l.geo.attributes.position as Attr, c = new THREE.Vector3(), tan = new THREE.Vector3(), out: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.floor(i / (l.rad + 1)) / l.tub);
    l.curve.getPointAt(t, c); l.curve.getTangentAt(t, tan);
    const dx = pos.getX(i) - c.x, dy = pos.getY(i) - c.y, dz = pos.getZ(i) - c.z, d = Math.hypot(dx, dy, dz) || 1, tl = Math.hypot(tan.x, tan.y) || 1;
    out.push(...col(t, (dx * tan.y - dy * tan.x) / (d * tl), dz / d)); // belly side = the tangent turned a quarter clockwise
  }
  l.geo.setAttribute("color", new THREE.Float32BufferAttribute(out, 3));
  return l.geo;
}
/** Sharp little cone (tooth, claw, stud) with its base at [x, y, z], pointing along [dx, dy, dz]. */
function spike(r: number, h: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, seg = 8) {
  const geo = new THREE.ConeGeometry(r, h, seg); geo.translate(0, h / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V3(dx, dy, dz).normalize()));
  return geo.translate(x, y, z);
}
/** Thin straight rod from a to b, as a loose geometry for merging. */
function stick(a: number[], b: number[], r: number) {
  const A = V3(a[0], a[1], a[2]), d = V3(b[0], b[1], b[2]).sub(A), geo = new THREE.CylinderGeometry(r, r, d.length(), 6);
  geo.translate(0, d.length() / 2, 0); geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return geo.translate(A.x, A.y, A.z);
}
/** Small ball as a loose geometry for merging. */
function pip(r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rz = 0) {
  const geo = new THREE.SphereGeometry(r, 12, 8); geo.scale(sx, sy, sz); if (rz) geo.rotateZ(rz);
  return geo.translate(x, y, z);
}
/**
 * Lumpy stone or nugget: a ball pushed in and out by slow waves, cut flat where it sits on the plate (y = 0).
 * `sq` < 1 squares it toward a block; `lift` is how much of the lower half is kept (1 = the whole ball).
 */
function lumpGeo(rx: number, ry: number, rz: number, seed: number, amp = 0.1, sq = 1, lift = 0.85, ws = 56, hs = 36) {
  const geo = new THREE.SphereGeometry(1, ws, hs), pos = geo.attributes.position as Attr, a = seed * 1.7, b = seed * 2.9, W = ws + 1;
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), sq);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 1 + amp * (Math.sin(2.9 * x + a) * Math.sin(2.6 * y + b) * Math.sin(3.1 * z + a * 0.6) + 0.5 * Math.sin(6.3 * x + b) * Math.sin(5.9 * y + a) * Math.sin(6.1 * z + b * 1.3));
    pos.setXYZ(i, pw(x) * rx * k, Math.max(0, pw(y) * ry * k + ry * lift), pw(z) * rz * k);
  }
  geo.computeVertexNormals();
  const n = geo.attributes.normal as Attr; // no line where the ball closes on itself, no star at the top
  for (let i = 0; i <= hs; i++) {
    const p = i * W, q = p + ws, x = n.getX(p) + n.getX(q), y = n.getY(p) + n.getY(q), z = n.getZ(p) + n.getZ(q), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(p, x / l, y / l, z / l); n.setXYZ(q, x / l, y / l, z / l);
  }
  for (let j = 0; j < W; j++) n.setXYZ(j, 0, 1, 0);
  return geo;
}
/** Ammonite centre line: a spiral in the x-y plane that grows `grow` times wider per turn and ends at angle `end`. */
class Spiral extends THREE.Curve<THREE.Vector3> {
  r0: number; r1: number; b: number; end: number;
  constructor(r0: number, r1: number, grow: number, end: number) { super(); this.r0 = r0; this.r1 = r1; this.b = Math.log(grow) / (Math.PI * 2); this.end = end; }
  radiusAt(t: number) { return lerp(this.r0, this.r1, t); } // on such a spiral the distance along it grows evenly with the radius
  angleAt(t: number) { return this.end + Math.log(this.radiusAt(t) / this.r1) / this.b; }
  getPoint(t: number, out = new THREE.Vector3()) { const r = this.radiusAt(t), a = this.angleAt(t); return out.set(Math.cos(a) * r, Math.sin(a) * r, 0); }
}
/** Distance from [px, py] to a fat line a-b whose radius runs from ra to rb (negative inside). */
function capsule(px: number, py: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number) {
  const dx = bx - ax, dy = by - ay, h = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - dx * h, py - ay - dy * h) - lerp(ra, rb, h);
}
/** Three-toed footprint around the origin (toes up): heel pad, three toes and their claw marks. Negative inside. */
function printAt(x: number, y: number) {
  let d = Math.min(Math.hypot(x, y + 0.17) - 0.088, capsule(x, y, 0, -0.1, 0, 0.19, 0.07, 0.042), capsule(x, y, 0, 0.19, 0, 0.275, 0.034, 0.004));
  for (const s of [-1, 1]) d = Math.min(d, capsule(x, y, s * 0.03, -0.12, s * 0.2, 0.08, 0.066, 0.04), capsule(x, y, s * 0.2, 0.08, s * 0.25, 0.15, 0.032, 0.004));
  return d;
}

// gummy dinosaurs: outlines in a box one unit long, feet on y = 0, facing +x
const GUMMY: number[][][] = [
  [[-0.5, 0.22], [-0.34, 0.33], [-0.16, 0.45], [-0.02, 0.62], [0.04, 0.82], [0.16, 0.95], [0.36, 0.95], [0.5, 0.84], [0.5, 0.72], [0.36, 0.66], [0.24, 0.6],
    [0.26, 0.5], [0.36, 0.48], [0.34, 0.4], [0.22, 0.4], [0.2, 0.26], [0.26, 0.12], [0.3, 0], [0.06, 0], [0.02, 0.14], [-0.1, 0.2], [-0.3, 0.14]], // tyrannosaur
  [[-0.5, 0.1], [-0.34, 0.22], [-0.18, 0.4], [0, 0.46], [0.14, 0.44], [0.2, 0.56], [0.22, 0.72], [0.28, 0.84], [0.42, 0.86], [0.5, 0.78], [0.46, 0.68],
    [0.36, 0.66], [0.34, 0.5], [0.34, 0.32], [0.32, 0], [0.16, 0], [0.14, 0.16], [0, 0.14], [-0.02, 0], [-0.18, 0], [-0.2, 0.16], [-0.36, 0.08]], // long neck
  [[-0.5, 0.14], [-0.38, 0.28], [-0.3, 0.44], [-0.22, 0.38], [-0.14, 0.58], [-0.04, 0.48], [0.06, 0.64], [0.16, 0.48], [0.24, 0.54], [0.3, 0.4], [0.4, 0.34],
    [0.5, 0.28], [0.5, 0.18], [0.38, 0.16], [0.3, 0.18], [0.29, 0], [0.14, 0], [0.13, 0.15], [-0.02, 0.14], [-0.03, 0], [-0.18, 0], [-0.2, 0.15], [-0.38, 0.1]], // plated back
];
/** One gummy: the outline cut out of a thick sheet with soft edges; `size` long, `thick` deep, centred on z = 0. */
function gummyGeo(outline: number[][], size: number, thick: number) {
  const loop = new THREE.CatmullRomCurve3(outline.map(([x, y]) => V3(x * size, y * size, 0)), true, "catmullrom", 0.5).getPoints(120);
  loop.pop();
  const bev = thick * 0.3, depth = thick - 2 * bev;
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(loop.map((p) => new THREE.Vector2(p.x, p.y))), { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.7, bevelSegments: 4, curveSegments: 4 });
  return geo.translate(0, bev * 0.7, -depth / 2); // the soft edge grows the outline: lift it so the feet stay on y = 0
}

// shared looks
const speckTex = () => { const t = dustTex("dinoSpeckTex", "#f7f1e8", ["#b9a68c", "#ffffff", "#8f7c66", "#d8c9b2"], 2600); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Old bone: warm ivory with pores, hairline cracks and brown stains. */
const boneTex = () => canvasTex("dinoBoneTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#d3b578"; c.fillRect(0, 0, w, h);
  const rnd = rng(5);
  for (let i = 0; i < 30; i++) { c.globalAlpha = 0.16; c.fillStyle = i % 2 ? "#b98d52" : "#f6ebc8"; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 30, 8 + rnd() * 16, rnd() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < 1500; i++) { c.globalAlpha = 0.3 + rnd() * 0.4; c.fillStyle = i % 3 ? "#b7955c" : "#fff7dc"; const s = 0.7 + rnd() * 1.6; c.fillRect(rnd() * w, rnd() * h, s, s); }
  c.globalAlpha = 0.5; c.strokeStyle = "#8f6a3a"; c.lineWidth = 1.2; c.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    let x = rnd() * w, y = rnd() * h; c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.3) * 26; y += (rnd() - 0.5) * 14; c.lineTo(x, y); }
    c.stroke();
  }
  c.globalAlpha = 1;
});
const boneMat = () => M("dinoBone", { map: boneTex(), roughness: 0.62, emissive: 0x2a1e0c, emissiveIntensity: 0.2 });
/** Gummy sweet: see-through and glowing a little, but not a mirror (flat faces would only show the studio lights). */
const gummyMat = (i: number, c: number) =>
  M("dinoGummy" + i, { color: c, roughness: 0.3, transparent: true, opacity: 0.86, clearcoat: 0.6, clearcoatRoughness: 0.3, emissive: c, emissiveIntensity: 0.34, envMapIntensity: 0.5 }, Phys);

export const dino: Record<string, Builder> = {
  // Big spotted dinosaur egg, sea green with dark blotches, standing a little crooked with the first crack across the top.
  dinoegg(g) {
    const tex = canvasTex("dinoEggTex", 512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "#1f9c86"); gr.addColorStop(0.5, "#35c2a0"); gr.addColorStop(1, "#7fe0bd");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const rnd = rng(39), cols = ["#0f6a63", "#0f6a63", "#17807a", "#f2e58a"];
      for (let i = 0; i < 54; i++) { // blotches, drawn wider toward the ends so they stay round on the shell
        const y = h * (0.07 + rnd() * 0.84), x = rnd() * w, s = i % 4 === 3 ? 4 + rnd() * 5 : 7 + rnd() * 13, k = 1 / Math.max(0.3, Math.sin((Math.PI * y) / h));
        c.fillStyle = cols[i % 4]; c.globalAlpha = 0.92;
        for (const o of [-w, 0, w]) { c.beginPath(); c.ellipse(x + o, y, s * k * 0.62, s * (0.8 + rnd() * 0.3), 0, 0, 7); c.fill(); }
      }
      c.globalAlpha = 1; c.lineJoin = "round"; c.lineCap = "round"; // the crack: a zigzag across the front, near the top
      const zig = [[-70, 66], [-50, 50], [-34, 70], [-14, 48], [4, 72], [22, 52], [40, 68], [58, 50], [74, 62]];
      for (const [lw, col] of [[9, "#e9fff4"], [4, "#0b3f3c"]] as [number, string][]) {
        c.strokeStyle = col; c.lineWidth = lw;
        for (const o of [0, w]) { c.beginPath(); zig.forEach(([x, y], i) => (i ? c.lineTo(x + o, y) : c.moveTo(x + o, y))); c.stroke(); }
      }
      c.strokeStyle = "#0b3f3c"; c.lineWidth = 3;
      for (const o of [0, w]) { c.beginPath(); c.moveTo(4 + o, 72); c.lineTo(10 + o, 96); c.lineTo(2 + o, 112); c.stroke(); }
    });
    const egg = sub(g); egg.rotation.z = -0.13;
    add(egg, eggGeo(0.37, 56), M("dinoEggShell", { map: tex, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }, Phys));
  },
  // Ammonite fossil: a ribbed golden shell coiled right down to its centre, lying in a flat bed in a grey lump of rock.
  fossil(g) {
    const lean = 0.14, cx = 0.02, cy = 0.44, bed = 0.225;
    const rock = lumpGeo(0.5, 0.5, 0.26, 3, 0.11, 0.74, 0.86), rp = rock.attributes.position as Attr;
    for (let i = 0; i < rp.count; i++) {
      const y = rp.getY(i);
      let z = rp.getZ(i);
      if (z > 0) z = lerp(z, Math.min(z, bed), sstep(0.47, 0.36, Math.hypot(rp.getX(i) - cx, y - cy))); // the flat bed the shell lies in
      rp.setZ(i, z - y * lean); // the slab leans back a little
    }
    rock.computeVertexNormals();
    const rt = dustTex("dinoRockTex", "#6b7384", ["#535a69", "#8990a0", "#434957", "#7d8494"], 2600);
    add(g, rock, M("dinoRock", { map: rt, roughness: 0.95 }));
    const sp = sub(g, cx, cy, bed - cy * lean - 0.03); sp.rotation.x = -Math.atan(lean);
    // every turn overlaps the one inside it, and the coil rises toward the middle so the small inner turns stand clear of the rock
    const R1 = 0.28, GROW = 2.2, END = 2.2, fat = 0.5, tub = 320, rad = 14;
    const dome = (r: number) => 0.075 * (1 - r / R1);
    const curve = new Spiral(0.03, R1, GROW, END);
    const tube = taperTube(curve, (t) => {
      const cap = t > 0.985 ? Math.sqrt(Math.max(0, 1 - ((t - 0.985) / 0.015) ** 2)) : 1;
      return Math.max(0.001, fat * curve.radiusAt(t) * (1 + 0.09 * Math.sin(curve.angleAt(t) * 19)) * cap);
    }, tub, rad);
    const tp = tube.attributes.position as Attr, tc: number[] = [], rib = lin(0xffffff), groove = lin(0x8f520f);
    for (let i = 0; i < tp.count; i++) {
      const t = Math.floor(i / (rad + 1)) / tub;
      tp.setZ(i, tp.getZ(i) * 0.85 + dome(curve.radiusAt(t)));
      const r = curve.radiusAt(t), inner = sstep(-0.3, -0.9, (Math.hypot(tp.getX(i), tp.getY(i)) - r) / (fat * r)); // 1 on the side toward the centre
      tc.push(...mix(groove, rib, sstep(-0.75, 0.2, Math.sin(curve.angleAt(t) * 19)) * (1 - 0.6 * inner))); // darker between the ribs and where a turn dips under the next
    }
    tube.setAttribute("color", new THREE.Float32BufferAttribute(tc, 3)); tube.computeVertexNormals();
    const look = { color: 0xd9962a, map: speckTex(), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0x5a3300, emissiveIntensity: 0.45 };
    add(sp, tube, M("dinoAmmoniteRibs", { ...look, vertexColors: true }, Phys));
    S(sp, 0.058, M("dinoAmmonite", look, Phys), 0, 0, dome(0) - 0.012, 1, 1, 0.75, 16, 12); // the button at the centre of the coil
    const eye = (a: number) => { // on the last, fattest turn of the spiral
      const r = R1 * Math.pow(GROW, -(END - a) / (Math.PI * 2));
      return [Math.cos(a) * r, Math.sin(a) * r, fat * r * 0.85 + dome(r), 0, 0.1, 1];
    };
    eyesAt(sp, 0.072, [eye(1.86), eye(1.2)]);
  },
  // Toy tyrannosaur in glossy green plastic: big head, open jaw with a row of teeth, tiny arms, standing on its tail.
  toytrex(g) {
    const body = lin(0x27a838), belly = lin(0xdfe86a), stripe = lin(0x0f6e26);
    const skin = M("dinoRexSkin", { color: 0xffffff, vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14 }, Phys);
    const green = gloss("dinoRexGreen", 0x27a838, 0.3), pale = gloss("dinoRexPale", 0xdfe86a, 0.3), ivory = gloss("dinoIvory", 0xfff1c9, 0.3);
    const d = sub(g); d.rotation.y = -0.85;
    const trunk = limb([[-0.62, 0.045, 0, 0.022], [-0.42, 0.075, 0, 0.06], [-0.2, 0.2, 0, 0.12], [-0.02, 0.4, 0, 0.19], [0.1, 0.6, 0, 0.175], [0.17, 0.78, 0, 0.125], [0.22, 0.9, 0, 0.11]], 72, 20);
    add(d, paint(trunk, (t, v) => mix(mix(body, stripe, sstep(0.2, 0.6, Math.sin(t * 46)) * sstep(-0.1, -0.5, v)), belly, sstep(0.25, 0.7, v))), skin);
    const head = sub(d, 0.25, 0.94, 0); head.scale.setScalar(1.14);
    add(head, limb([[-0.06, 0, 0, 0.15], [0.1, 0, 0, 0.135], [0.3, -0.02, 0, 0.095]], 24, 18).geo, green);
    add(head, limb([[-0.05, -0.08, 0, 0.09], [0.1, -0.16, 0, 0.07], [0.25, -0.25, 0, 0.05]], 20, 14).geo, pale);
    S(head, 0.07, mat("dinoRexMouth", 0xe2475f, 0.5), 0.1, -0.1, 0, 1.7, 0.6, 0.95, 14, 10);
    const bits: Geo[] = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) { // teeth along both jaws
        const k = i / 4, r = lerp(0.13, 0.097, k), rj = lerp(0.068, 0.052, k);
        bits.push(spike(0.018, 0.048, 0.1 + k * 0.15, -0.012 - r * 0.8, s * r * 0.55, 0, -1, s * 0.12));
        bits.push(spike(0.014, 0.04, 0.1 + k * 0.11, -0.16 - k * 0.066 + rj * 0.78, s * rj * 0.55, 0, 1, s * 0.12));
      }
      S(head, 0.068, green, 0.05, 0.095, s * 0.064, 1, 1, 1, 16, 12); // the bumps the eyes sit on
    }
    add(head, mergeGeometries(bits), ivory);
    const en = [0.62, 0.55, 0.45], el = Math.hypot(en[0], en[1], en[2]);
    eyesAt(head, 0.058, [1, -1].map((s) => [0.05 + (en[0] / el) * 0.07, 0.095 + (en[1] / el) * 0.07, s * (0.064 + (en[2] / el) * 0.07), en[0], en[1], s * en[2]]));
    const claws: Geo[] = [];
    for (const s of [-1, 1]) {
      S(d, 0.15, green, -0.01, 0.36, s * 0.17, 1, 1.25, 0.72, 20, 14); // thigh
      add(d, limb([[0.02, 0.3, s * 0.2, 0.085], [-0.05, 0.17, s * 0.21, 0.06], [0, 0.07, s * 0.21, 0.055]], 16, 12).geo, green);
      S(d, 0.085, green, 0.08, 0.045, s * 0.21, 1.6, 0.52, 1.05, 16, 10); // foot
      for (const j of [-1, 0, 1]) claws.push(spike(0.022, 0.06, 0.2, 0.03, s * 0.21 + j * 0.045, 1, -0.1, j * 0.25));
      add(d, limb([[0.2, 0.63, s * 0.14, 0.042], [0.3, 0.56, s * 0.16, 0.03], [0.37, 0.59, s * 0.16, 0.024]], 14, 10).geo, green); // tiny arm
      for (const j of [-1, 1]) claws.push(spike(0.011, 0.035, 0.385, 0.6, s * 0.16 + j * 0.014, 1, 0.3, j * 0.3));
    }
    add(d, mergeGeometries(claws), ivory);
  },
  // Toy triceratops in blue plastic: four stumpy legs, a big studded neck frill, three cream horns and a yellow beak.
  toytricera(g) {
    const body = lin(0x2f66ee), belly = lin(0xbfe2ff), spot = lin(0x1c3fae);
    const skin = M("dinoTriSkin", { color: 0xffffff, vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14 }, Phys);
    const blue = gloss("dinoTriBlue", 0x2f66ee, 0.3), frill = gloss("dinoTriFrill", 0x1c3fae, 0.3), pale = gloss("dinoTriPale", 0x8fd0ff, 0.3);
    const ivory = gloss("dinoIvory", 0xfff1c9, 0.3), beak = gloss("dinoTriBeak", 0xffc21a, 0.3);
    const d = sub(g); d.rotation.y = -0.8;
    const trunk = limb([[-0.6, 0.17, 0, 0.02], [-0.42, 0.25, 0, 0.07], [-0.22, 0.38, 0, 0.19], [0, 0.43, 0, 0.235], [0.2, 0.41, 0, 0.2], [0.34, 0.4, 0, 0.15]], 64, 20);
    add(d, paint(trunk, (t, v, s) => mix(mix(body, spot, sstep(0.45, 0.75, Math.sin(t * 34) * Math.sin(s * 4 + t * 11)) * sstep(0, -0.4, v)), belly, sstep(0.3, 0.75, v))), skin);
    const nails: Geo[] = [];
    for (const s of [-1, 1]) for (const [x, z, r] of [[0.2, 0.15, 0.095], [-0.2, 0.17, 0.105]]) {
      add(d, limb([[x, 0.34, s * z, r], [x, 0.16, s * z, r * 0.82], [x + 0.01, 0, s * z, r * 0.9]], 14, 14, true, false).geo, blue);
      for (const j of [-1, 0, 1]) nails.push(pip(0.027, x + 0.01 + r * 0.8 - Math.abs(j) * 0.015, 0.028, s * z + j * 0.045));
    }
    add(d, mergeGeometries(nails), ivory);
    const head = sub(d, 0.42, 0.42, 0); head.scale.setScalar(1.08);
    add(head, limb([[-0.06, 0.02, 0, 0.165], [0.1, 0, 0, 0.15], [0.24, -0.08, 0, 0.1], [0.32, -0.17, 0, 0.05]], 28, 18).geo, blue);
    add(head, limb([[0.27, -0.11, 0, 0.075], [0.33, -0.2, 0, 0.04], [0.345, -0.27, 0, 0.008]], 14, 12).geo, beak);
    const fr = sub(head, -0.12, 0.15, 0); fr.rotation.z = 0.55; // the frill leans back over the neck
    S(fr, 1, frill, 0, 0, 0, 0.07, 0.29, 0.33, 28, 20);
    for (const s of [-1, 1]) S(fr, 1, pale, 0.045, 0.1, s * 0.15, 0.03, 0.12, 0.085, 16, 12);
    const studs: Geo[] = [];
    for (let i = 0; i < 9; i++) { const a = ((i - 4) / 4) * 1.75; studs.push(spike(0.04, 0.075, 0, Math.cos(a) * 0.275, Math.sin(a) * 0.315, 0, Math.cos(a), Math.sin(a))); }
    add(fr, mergeGeometries(studs), beak);
    for (const s of [-1, 1]) {
      add(head, limb([[0.05, 0.12, s * 0.1, 0.05], [0.2, 0.24, s * 0.125, 0.036], [0.36, 0.33, s * 0.13, 0.006]], 16, 12).geo, ivory); // brow horns
      S(head, 0.06, blue, 0.17, 0.01, s * 0.08, 1, 1, 1, 16, 12); // the bumps the eyes sit on
    }
    add(head, limb([[0.21, 0.01, 0, 0.045], [0.25, 0.08, 0, 0.03], [0.28, 0.16, 0, 0.005]], 12, 10).geo, ivory); // nose horn
    const en = [0.75, 0.4, 0.5], el = Math.hypot(en[0], en[1], en[2]);
    eyesAt(head, 0.054, [1, -1].map((s) => [0.17 + (en[0] / el) * 0.062, 0.01 + (en[1] / el) * 0.062, s * (0.08 + (en[2] / el) * 0.062), en[0], en[1], s * en[2]]));
  },
  // Amber: a polished honey-gold nugget, lit from inside, with a little insect caught in it long ago.
  amber(g) {
    const core = M("dinoAmberCore", { color: 0xf79a10, roughness: 0.3, emissive: 0xe87400, emissiveIntensity: 0.62 });
    add(g, lumpGeo(0.37, 0.325, 0.2, 6, 0.1, 0.95, 0.9), core, 0, 0.055, -0.04);
    const dark: Geo[] = [pip(0.034, 0, 0, 0, 1, 1, 0.8), pip(0.023, 0.048, 0.03, 0), pip(0.027, -0.075, -0.035, 0, 2.5, 1, 0.9, 0.44)];
    dark.push(stick([0.06, 0.035, 0], [0.13, 0.015, 0], 0.0045), stick([0.055, 0.045, 0.006], [0.1, 0.085, 0.01], 0.003), stick([0.055, 0.045, -0.006], [0.085, 0.095, -0.01], 0.003));
    [-0.11, -0.065, -0.02, 0.025, 0.07, 0.115].forEach((fx, i) => { // six long bent legs
      const hip = [-0.015 + (i % 3) * 0.015, -0.02, i < 3 ? 0.012 : -0.012], knee = [fx * 0.62, i % 2 ? 0.035 : -0.075, hip[2] * 1.5];
      dark.push(stick(hip, knee, 0.0042), stick(knee, [fx, -0.15, hip[2] * 1.5], 0.0036));
    });
    const bug = sub(g, -0.05, 0.3, 0.215); bug.rotation.z = 0.25; bug.scale.setScalar(1.3);
    add(bug, mergeGeometries(dark), mat("dinoBug", 0x2a1708, 0.6));
    const wing = mat("dinoBugWing", 0xffe9b0, 0.4, 0, { emissive: 0xffc860, emissiveIntensity: 0.35 });
    S(bug, 1, wing, -0.07, 0.06, 0.004, 0.09, 0.027, 0.004, 14, 8).rotation.z = -0.5;
    S(bug, 1, wing, -0.05, 0.085, -0.004, 0.085, 0.025, 0.004, 14, 8).rotation.z = -0.95;
    const tiny = mat("dinoAmberBubble", 0xfff0b8, 0.2, 0, { emissive: 0xffd060, emissiveIntensity: 0.5 });
    for (const [x, y, z, r] of [[0.24, 0.42, 0.2, 0.018], [0.29, 0.31, 0.18, 0.011], [-0.27, 0.5, 0.16, 0.014], [0.14, 0.17, 0.23, 0.009]]) S(g, r, tiny, x, y, z, 1, 1, 1, 8, 6);
    add(g, lumpGeo(0.45, 0.4, 0.3, 6, 0.1, 0.95, 0.9), glassShell("dinoAmberShell", 0xff8a12, 0.5, { emissive: 0xe06400, emissiveIntensity: 0.45 }));
    eyesAt(g, 0.075, [[-0.03, 0.56, 0.262, -0.1, 0.25, 0.96], [0.14, 0.56, 0.25, 0.15, 0.25, 0.96]]);
  },
  // Tyrannosaur skull, the museum-shop cast: bare bone full of openings (two deep ringed eye sockets, windows in the
  // cheeks, a heart-shaped nose hole), teeth along the whole upper jaw, and a lower jaw of two thin rails meeting at the chin.
  dinoskull(g) {
    const bone = boneMat(), ivory = gloss("dinoFang", 0xfff6dc, 0.28), dark = mat("dinoSocket", 0x35241a, 0.9);
    const shell = M("dinoSkullBone", { color: 0xffffff, map: boneTex(), vertexColors: true, roughness: 0.62, emissive: 0x2a1e0c, emissiveIntensity: 0.2 });
    const turn = sub(g); turn.rotation.y = -1.14;
    const k = sub(turn, -0.09, 0, 0); k.scale.setScalar(1.1);
    // the upper skull is hinged at the back and tipped up; u runs 0 (back of the head) .. 1 (tip of the snout)
    const up = sub(k, -0.42, 0.21, 0); up.rotation.z = 0.15;
    const halfW = (u: number) => lerp(0.3, 0.13, sstep(0.26, 0.48, u)) * lerp(1, 0.84, sstep(0.6, 1, u)); // keyhole plan: the snout is half as wide as the back
    const topY = (u: number) => keyAt([0.31, 0.385, 0.385, 0.27, 0.245, 0.225, 0.18], u);
    const botY = (u: number) => keyAt([-0.05, -0.07, -0.04, 0, 0.01, 0.02, 0.035], u);
    /** A point of a box (-1..1 each way) carried onto the skull: x runs back to snout, y jaw edge to roof, z side to side. */
    const skin = (x: number, y: number, z: number) => {
      const r = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) / Math.pow(x ** 6 + y ** 6 + z ** 6, 1 / 6); // rounded ends
      x *= r; y *= r; z *= r;
      const m = Math.max(Math.abs(y), Math.abs(z)), q = m > 1e-6 ? m / Math.pow(Math.abs(y) ** 3 + Math.abs(z) ** 3, 1 / 3) : 1; // rounder across
      y *= q; z *= q;
      const u = (x + 1) / 2, v = (y + 1) / 2;
      return V3(u, lerp(botY(u), topY(u), v), z * halfW(u) * (1 - 0.24 * v * v));
    };
    /** A place on the skull and the way the bone faces there. */
    const spot = (x: number, y: number, z: number) => {
      const p = skin(x, y, z), e = 0.02, roof = Math.abs(y) === 1;
      const n = skin(x + e, y, z).sub(p).cross(skin(x, roof ? y : y + e, roof ? z + e : z).sub(p)).normalize();
      if (n.dot(V3(0, p.y - (botY(p.x) + topY(p.x)) / 2, p.z)) < 0) n.negate();
      return { p, n };
    };
    type Hole = { p: THREE.Vector3; n: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; ra: number; rb: number; deep: number; rim: number };
    const holes: Hole[] = [];
    /** An opening in the bone: an oval ra x rb (ra along `ax`) pressed `deep` into the surface, with a raised edge. */
    const open = (x: number, y: number, z: number, ra: number, rb: number, deep: number, rim: number, ax = V3(1, 0, 0)) => {
      const s = spot(x, y, z), a = ax.clone().addScaledVector(s.n, -ax.dot(s.n)).normalize();
      holes.push({ ...s, a, b: s.n.clone().cross(a), ra, rb, deep, rim });
      return s;
    };
    const eyes: number[][] = [];
    for (const s of [1, -1]) {
      // the eye sockets open forward, on the shoulders where the wide back of the skull steps in to the snout
      const o = open(-0.26, 0.3, s, 0.098, 0.098, 0.05, 0.004);
      const ring = add(up, new THREE.TorusGeometry(0.102, 0.022, 10, 36), bone, o.p.x - o.n.x * 0.013, o.p.y - o.n.y * 0.013, o.p.z - o.n.z * 0.013);
      ring.quaternion.setFromUnitVectors(V3(0, 0, 1), o.n);
      eyes.push([o.p.x - o.n.x * 0.036, o.p.y - o.n.y * 0.036, o.p.z - o.n.z * 0.036, o.n.x, o.n.y, o.n.z]);
      open(0.25, 0.04, s, 0.1, 0.058, 0.035, 0.012, V3(1, -0.12, 0)); // big window in the side of the snout
      open(-0.76, -0.14, s, 0.05, 0.085, 0.035, 0.012, V3(1, 0.3, 0)); // tall window in the cheek, behind and below the eye
      open(0.78, 1, s * 0.36, 0.05, 0.03, 0.024, 0.006, V3(1, 0, -s * 0.4)); // nose: two ovals touching make a heart
    }
    const box = new THREE.BoxGeometry(2, 2, 2, 72, 26, 26); box.deleteAttribute("normal"); box.deleteAttribute("uv");
    const sk = mergeVertices(box), sp = sk.attributes.position as Attr, col: number[] = [], uv: number[] = [], q = new THREE.Vector3();
    box.dispose();
    const pale = lin(0xffffff), pit = lin(0x4a3122);
    for (let i = 0; i < sp.count; i++) {
      const p = skin(sp.getX(i), sp.getY(i), sp.getZ(i));
      let shade = 0, push = 0, dir: THREE.Vector3 | null = null;
      for (const h of holes) {
        q.copy(p).sub(h.p);
        if (Math.abs(q.dot(h.n)) > 0.11) continue;
        const e = Math.hypot(q.dot(h.a) / h.ra, q.dot(h.b) / h.rb);
        if (e > 1.7) continue;
        const d = h.rim * Math.exp(-(((e - 1.22) / 0.17) ** 2)) - h.deep * sstep(1.05, 0.7, e);
        if (!dir || d < push) { push = d; dir = h.n; }
        shade = Math.max(shade, sstep(1.04, 0.88, e));
      }
      if (dir) p.addScaledVector(dir, push);
      sp.setXYZ(i, p.x, p.y, p.z);
      col.push(...mix(pale, pit, shade));
      uv.push(0.08 + p.x * 0.82 + p.z * 0.25, 0.22 + p.y * 1.3 + p.z * 0.4);
    }
    sk.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); sk.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    sk.computeVertexNormals();
    add(up, sk, shell);
    const fangs: Geo[] = [], lower: Geo[] = [], seam: Geo[] = [];
    for (const s of [1, -1]) for (let i = 0; i < 10; i++) { // fangs along the whole edge of the upper jaw, longest in the middle
      const u = 0.33 + i * 0.068, p = skin(2 * u - 1, -1, s * (i < 9 ? 0.8 : 0.5));
      const len = 0.05 + 0.05 * Math.sin((Math.PI * (i + 0.6)) / 10.4) + (i % 2 ? 0.01 : 0);
      fangs.push(spike(0.032, len, p.x, p.y + 0.012, p.z, 0.08, -1, s * 0.1));
    }
    add(up, mergeGeometries(fangs), ivory);
    let last: number[] | null = null; // the zigzag join between the two halves of the roof
    for (let i = 0; i <= 16; i++) {
      const u = 0.07 + i * 0.045, p = skin(2 * u - 1, 1, i % 2 ? 0.14 : -0.14), at = [p.x, p.y + 0.002, p.z];
      if (last) seam.push(stick(last, at, 0.0055));
      last = at;
    }
    add(up, mergeGeometries(seam), dark);
    // lower jaw: one bone rail down each side, joined in a rounded chin, nothing between them but the plate
    const half = [[-0.41, 0.14, 0.26, 0.045], [-0.3, 0.075, 0.265, 0.045], [-0.12, 0.042, 0.23, 0.042], [0.1, 0.038, 0.14, 0.038], [0.32, 0.034, 0.1, 0.034], [0.46, 0.032, 0.062, 0.032]];
    const jaw = limb([...half, [0.512, 0.032, 0, 0.032], ...half.map(([x, y, z, r]) => [x, y, -z, r]).reverse()], 72, 12);
    for (const s of [1, -1]) for (let i = 0; i < 8; i++) {
      const t = 0.5 - s * (0.035 + i * 0.036), p = jaw.curve.getPointAt(t);
      lower.push(spike(0.024, 0.04 + 0.022 * Math.sin((Math.PI * (i + 0.5)) / 8) + (i % 2 ? 0.008 : 0), p.x, (p.y + 0.022) * 1.5, p.z, 0, 1, s * 0.1));
    }
    jaw.geo.scale(1, 1.5, 1); // rails taller than they are wide, like a real jawbone
    add(k, jaw.geo, bone); add(k, mergeGeometries(lower), ivory);
    eyesAt(up, 0.058, eyes);
  },
  // One big cartoon bone: a thick shaft with two fat knuckles at each end, old ivory with cracks and stains.
  bigbone(g) {
    const bone = boneMat(), b = sub(g); b.rotation.y = 0.28; b.scale.setScalar(0.92);
    add(b, limb([[-0.47, 0.34, 0, 0.14], [-0.22, 0.35, 0, 0.125], [0, 0.355, 0, 0.118], [0.22, 0.35, 0, 0.125], [0.47, 0.34, 0, 0.14]], 36, 20).geo, bone);
    for (const [x, y, r, t] of [[-0.44, 0.185, 0.185, 0.2], [-0.42, 0.5, 0.17, -0.3], [0.44, 0.2, 0.2, -0.25], [0.42, 0.53, 0.175, 0.3]]) S(b, r, bone, x, y, 0, 1.08, 0.96, 0.92, 28, 20).rotation.z = t;
    eyesAt(b, 0.082, [[-0.092, 0.365, 0.116, -0.1, 0.1, 1], [0.092, 0.365, 0.116, 0.1, 0.1, 1]]);
  },
  // Footprint cast: a thick broken slab of brick-red sandstone lifted from the ground and leaning back, layered on its
  // edges, with a three-toed dinosaur track pressed deep into its face.
  footprint(g) {
    const W = 0.96, H = 0.98, D = 0.42, lean = 0.3, cy = 0.4, N = 60, NZ = 16;
    const box = new THREE.BoxGeometry(2, 2, 2, N, N, NZ); box.deleteAttribute("normal"); box.deleteAttribute("uv");
    const geo = mergeVertices(box), pos = geo.attributes.position as Attr, col: number[] = [], uv: number[] = [];
    box.dispose();
    const base = lin(0xb5533a), deep = lin(0x4a1f12), rim = lin(0xe08f66), bandA = lin(0x8e3d2c), bandB = lin(0xd98a5f);
    // straight breaks a*x + b*y = c in the -1..1 square: the top left corner gone, the top edge sloping down to the right,
    // and the right side snapped off steeply from half way up
    const BREAKS = [[-1, 1, 1.45], [0.22, 1, 0.9], [1.96, 1, 1.86]];
    // a crack from the tip of the middle toe to the top edge, with one short branch: [x0, y0, x1, y1] on the face
    const crack = [[0, cy + 0.272, 0.024, cy + 0.33], [0.024, cy + 0.33, -0.014, cy + 0.41], [-0.014, cy + 0.41, 0.026, cy + 0.5], [0.026, cy + 0.5, 0.012, 0.915],
      [-0.014, cy + 0.41, -0.075, cy + 0.455]];
    /** The face of the slab at [X, Y]: how deep the track, its raised lip and the crack are there, and the height of the surface. */
    const relief = (X: number, Y: number) => {
      const sd = printAt(X, Y - cy), dip = sstep(0.014, -0.022, sd), lip = Math.exp(-(((sd - 0.03) / 0.018) ** 2));
      let cd = 9; for (const [ax, ay, bx, by] of crack) cd = Math.min(cd, capsule(X, Y, ax, ay, bx, by, 0, 0));
      const cr = sstep(0.03, 0.004, cd) * (1 - dip);
      return { dip, lip, cr, z: lip * 0.012 - dip * 0.055 - cr * 0.015 + 0.004 * Math.sin(X * 41) * Math.sin(Y * 37) + 0.007 * Math.sin(X * 9 + 1) * Math.sin(Y * 7 + 2) };
    };
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const front = z > 0.999 ? 1 : 0, side = 1 - sstep(0.86, 0.99, Math.abs(z));
      const k = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) / Math.pow(x ** 16 + y ** 16 + z ** 16, 1 / 16); // crisp edges, barely rounded
      x *= k; y *= k; z *= k;
      const jag = 0.025 * Math.sin(z * 4 + 1) + 0.012 * Math.sin((x - y) * 9); // the breaks are not quite straight
      for (const [a, b, c] of BREAKS) { // push what lies beyond a break back onto it
        const e = (a * x + b * y - c - jag) / (a * a + b * b);
        if (e > 0) { x -= a * e; y -= b * e; }
      }
      const X = x * (W / 2) * (1 + 0.035 * Math.sin(y * 3.3 + 1)) * (1 - 0.04 * y), Y = (y + 1) * (H / 2) * (1 + 0.02 * Math.sin(x * 4 + 2));
      const r = relief(X, Y), Z = z * (D / 2) + front * r.z;
      pos.setXYZ(i, X, Y, Z - Y * lean);
      const face = mix(mix(base, rim, front * r.lip * 0.55), deep, front * Math.max(r.dip * 0.85, r.cr * 0.7));
      const strata = mix(bandA, bandB, sstep(-0.35, 0.35, Math.sin(((Z + 0.014 * Math.sin(X * 7 + Y * 5)) * Math.PI * 2) / 0.16 + 1.2 * Math.sin(Z * 21 + 1)))); // layers of rock on the edges
      col.push(...mix(face, strata, side));
      uv.push((X + Z * 0.7) * 1.3, Y * 1.3);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const slab = sub(g, 0, 0, 0.13); slab.rotation.y = -0.35; // turned a little, so one layered edge shows
    add(slab, geo, M("dinoPrintStone", { color: 0xffffff, map: speckTex(), vertexColors: true, roughness: 0.92 }));
    const at = (X: number, Y: number, up = 0) => [X, Y, D / 2 + relief(X, Y).z + up - Y * lean];
    add(slab, mergeGeometries(crack.map(([ax, ay, bx, by]) => stick(at(ax, ay, 0.004), at(bx, by, 0.004), 0.0055))), mat("dinoPrintCrack", 0x3a170d, 0.95));
    const dark: Geo[] = [], pale: Geo[] = []; // pebbles half sunk in the face
    [[-0.33, 0.2, 0.032], [0.35, 0.13, 0.024], [0.37, 0.43, 0.021], [-0.38, 0.5, 0.034], [-0.19, 0.075, 0.021], [0.17, 0.07, 0.03], [0.3, 0.6, 0.023]].forEach(([X, Y, r], i) => {
      const p = at(X, Y, -r * 0.2);
      (i % 2 ? pale : dark).push(pip(r, p[0], p[1], p[2], 1 + (i % 3) * 0.15, 0.85, 0.8, i * 0.9));
    });
    add(slab, mergeGeometries(dark), mat("dinoPebbleDark", 0x8e3d2c, 0.85)); add(slab, mergeGeometries(pale), mat("dinoPebblePale", 0xe7c4a0, 0.8));
    const ey = 0.775, ez = D / 2 - ey * lean + 0.004;
    eyesAt(slab, 0.082, [[-0.125, ey, ez, 0, lean, 1], [0.085, ey, ez, 0, lean, 1]]);
  },
  // Dino gummies: fat jelly dinosaurs in every flavour, a few lying in a heap and three propped up against it.
  dinogummies(g) {
    const mats = [0x1fbf34, 0xff2433, 0xff7d12, 0xffc812, 0x8a45ff, 0x1690ff, 0xff3f9c].map((c, i) => gummyMat(i, c));
    const pile = sub(g, 0.02, 0, 0); pile.scale.setScalar(0.86);
    const put = (shape: number, colour: number, size: number, x: number, y: number, z: number, yaw: number, pitch: number, roll = 0) => {
      const m = add(pile, gummyGeo(GUMMY[shape], size, 0.12), mats[colour], x, y, z);
      m.rotation.order = "YXZ"; m.rotation.set(pitch, yaw, roll);
      return m;
    };
    const flat = -Math.PI / 2;
    put(1, 4, 0.6, 0.02, 0.06, -0.02, 0.5, flat);              // the heap: three lying across each other
    put(2, 5, 0.58, 0.12, 0.18, -0.06, -0.7, flat + 0.06);
    put(0, 6, 0.52, -0.02, 0.3, -0.1, 2.3, flat - 0.08);
    put(1, 2, 0.7, 0.34, 0.02, 0.16, -0.3, -0.22);                // long neck standing against the heap, clear of the blue one
    put(2, 1, 0.66, -0.4, 0.015, -0.2, 0.6, -0.26);               // plated one behind, on the left
    put(2, 3, 0.48, 0.36, 0.06, 0.42, -0.3, flat);              // strays on the plate
    put(1, 5, 0.44, -0.42, 0.06, 0.48, 0.35, flat);
    const hero = put(0, 0, 0.76, -0.24, 0.02, 0.3, 0.2, -0.36);
    eyesAt(hero, 0.054, [[0.145, 0.655, 0.063], [0.262, 0.655, 0.063]]);
  },
  // Giant tyrannosaur tooth, the zone's prize: a curved fang as tall as the press allows. Glossy ivory crown with
  // saw-toothed cutting edges, running without a break into a matt, grooved root that narrows and ends in two blunt prongs.
  gianttooth(g) {
    const t0 = sub(g); t0.rotation.y = 0.3;
    const curve = new THREE.CatmullRomCurve3([[-0.15, 0, 0], [-0.155, 0.3, 0], [-0.12, 0.62, 0], [0.03, 0.93, 0], [0.27, 1.2, 0]].map(([x, y, z]) => V3(x, y, z)));
    const tub = 84, rad = 44, cut = 0.2, flatZ = 0.66; // cut: where the root ends and the crown begins (the gum line)
    const R = (t: number) => (t < cut ? lerp(0.235, 0.348, sstep(-0.25 * cut, cut, t)) : 0.348 * Math.pow(clamp01((1 - t) / (1 - cut)), 0.72));
    const geo = taperTube(curve, (t) => Math.max(0.002, R(t)), tub, rad);
    const gp = geo.attributes.position as Attr, c = new THREE.Vector3();
    for (let i = 0; i <= rad; i++) gp.setY(i, 0); // stands level on the plate
    for (let i = 0; i < gp.count; i++) {
      const t = Math.floor(i / (rad + 1)) / tub;
      let y = gp.getY(i), z = gp.getZ(i) * flatZ;
      if (t < cut) { // the root: a little lumpy, a furrow up the middle, and a notch at the bottom that leaves two prongs
        curve.getPointAt(t, c);
        const dx = gp.getX(i) - c.x, low = sstep(cut, 0.03, t), ang = ((i % (rad + 1)) / rad) * Math.PI * 2;
        z *= 1 + 0.03 * sstep(cut, cut * 0.5, t) * Math.sin(ang * 3 + y * 8);
        z *= 1 - 0.3 * low * Math.exp(-((dx / 0.1) ** 2));
        const arch = 0.085 * Math.max(0, 1 - (dx / 0.115) ** 2);
        if (y < arch) { z *= Math.sqrt(Math.max(0, y) / arch); y = arch; } // the front and back walls close under the arch
      }
      gp.setY(i, y); gp.setZ(i, z);
    }
    geo.computeVertexNormals();
    /** Where the gum line runs (0..1 along the tooth) at v (0..1 round it): a soft wave, not a straight ring. */
    const gum = (v: number) => cut + 0.013 * Math.sin(v * Math.PI * 6) + 0.006 * Math.sin(v * Math.PI * 14 + 1);
    const tex = canvasTex("dinoToothBoneTex", 1024, 256, (c2, w, h) => { // x runs from the root to the tip
      const gr = c2.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "#c9a36a"); gr.addColorStop(cut, "#d9b074"); gr.addColorStop(0.42, "#e8c07a"); gr.addColorStop(0.65, "#f5dda6"); gr.addColorStop(1, "#fff6dc");
      c2.fillStyle = gr; c2.fillRect(0, 0, w, h);
      const rnd = rng(9);
      c2.strokeStyle = "#8f6a3a"; c2.lineWidth = 1; c2.lineCap = "round"; c2.globalAlpha = 0.35;
      for (let i = 0; i < 36; i++) { // thin grooves running along the root
        const y = ((i + rnd()) * h) / 36;
        c2.beginPath(); c2.moveTo(w * rnd() * 0.03, y); c2.lineTo(w * (gum(y / h) - 0.008 - rnd() * 0.05), y + (rnd() - 0.5) * 5); c2.stroke();
      }
      c2.strokeStyle = "#a47a44"; c2.lineWidth = 2; c2.globalAlpha = 0.5; c2.beginPath(); // the gum line
      for (let y = 0; y <= h; y += 2) { if (y) c2.lineTo(w * gum(y / h), y); else c2.moveTo(w * gum(0), 0); }
      c2.stroke();
      c2.strokeStyle = "#b98a45"; c2.lineWidth = 1.6;
      for (let i = 0; i < 18; i++) { // fine cracks running up the crown
        c2.globalAlpha = 0.25 + rnd() * 0.3;
        let x = w * (cut + 0.04 + rnd() * 0.3), y = rnd() * h; c2.beginPath(); c2.moveTo(x, y);
        for (let k2 = 0; k2 < 5; k2++) { x += 28 + rnd() * 52; y += (rnd() - 0.5) * 18; c2.lineTo(x, y); }
        c2.stroke();
      }
      c2.globalAlpha = 1;
    });
    // one material for the whole tooth; this map makes the root matt (green = roughness) and the crown glazed (red = clear coat)
    const coat = canvasTex("dinoToothCoatTex", 256, 64, (c2, w, h) => {
      c2.fillStyle = "rgb(255,108,0)"; c2.fillRect(0, 0, w, h);
      c2.fillStyle = "rgb(0,203,0)"; c2.beginPath(); c2.moveTo(0, 0);
      for (let y = 0; y <= h; y++) c2.lineTo(w * gum(y / h), y);
      c2.lineTo(0, h); c2.fill();
    });
    add(t0, geo, M("dinoTooth", { map: tex, roughness: 1, roughnessMap: coat, clearcoat: 1, clearcoatMap: coat, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08 }, Phys));
    const saw: Geo[] = [], p = new THREE.Vector3(), tan = new THREE.Vector3();
    for (const e of [-1, 1]) for (let i = 0; i < 28; i++) { // saw teeth down both cutting edges
      const t = 0.32 + i * 0.0225, r = R(t);
      curve.getPointAt(t, p); curve.getTangentAt(t, tan);
      saw.push(spike(0.014, 0.032, p.x + e * tan.y * r * 0.97, p.y - e * tan.x * r * 0.97, 0, e * tan.y, -e * tan.x, 0, 6));
    }
    add(t0, mergeGeometries(saw), gloss("dinoToothEdge", 0xf2dcab, 0.2));
    curve.getPointAt(0.52, p);
    const r = R(0.52), ex = 0.1, ez = flatZ * Math.sqrt(r * r - ex * ex);
    eyesAt(t0, 0.095, [[p.x - ex, p.y, ez, -0.2, 0, 1], [p.x + ex, p.y, ez, 0.2, 0, 1]]);
  },
};
