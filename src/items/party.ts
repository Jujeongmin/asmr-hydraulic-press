// Zone 24: Party Time. Balloons and poppers pop, paper hats and gift boxes squash, the pinata crunches.
// Bows, streamers and the blower's paper tube are all one swept ribbon (ribbonGeo); loose confetti is one
// vertex-coloured mesh per item.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, sub, mat, gloss, gold, taper, flute, pillowCyl, eyesAt, canvasTex,
  type Builder, type G,
} from "./kit";

const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const RED = 0xe3142a, YEL = 0xffc21a, BLU = 0x1b84f5, GRN = 0x2bb843, ORG = 0xff7414, PNK = 0xff479a, PUR = 0x8540e0, TEAL = 0x12c4b2;
const PARTY = [RED, YEL, BLU, GRN, ORG, PNK, PUR, TEAL];
const css = (c: number) => "#" + c.toString(16).padStart(6, "0");

// ---------- local helpers ----------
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
/** Paint a whole geometry one colour (vertex colours), so pieces of many colours can be merged into one mesh. */
function tint<T extends THREE.BufferGeometry>(geo: T, hex: number): T {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}
/** Material for merged many-coloured pieces (confetti, streamers, sprinkles). */
const bitsMat = () => M("partyBits", { vertexColors: true, roughness: 0.38, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.06 });
const foilMat = () => M("partyFoilBits", { vertexColors: true, roughness: 0.25, metalness: 0.35, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.1 });
function rod(g: G, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 10) {
  const d = b.clone().sub(a), o = C(g, r, r, d.length(), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, seg);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  return o;
}
const curveOf = (pts: number[][]) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z))); c.arcLengthDivisions = 400; return c; };
type Fn = (t: number) => number;
/**
 * A flat band swept along a curve (ribbon, streamer, paper tube). `wide` is the half width along `ref` (made square to
 * the curve), `thick` the half thickness the other way; `sq` < 1 squares the cross-section off (1 = ellipse).
 */
function ribbonGeo(curve: THREE.Curve<THREE.Vector3>, wide: Fn, thick: Fn, ref: THREE.Vector3, tub = 64, rad = 10, sq = 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = rad + 1;
  const p = V3(0, 0, 0), T = V3(0, 0, 0), side = V3(0, 0, 0), nor = V3(0, 0, 0);
  for (let i = 0; i <= tub; i++) {
    const t = i / tub;
    curve.getPointAt(t, p); curve.getTangentAt(t, T); // even steps along its length
    side.copy(ref).addScaledVector(T, -ref.dot(T)).normalize();
    nor.crossVectors(T, side);
    const a = wide(t), b = thick(t);
    for (let j = 0; j <= rad; j++) {
      const th = (j / rad) * TAU, c = Math.cos(th), s = Math.sin(th);
      const cc = Math.sign(c) * Math.pow(Math.abs(c), sq) * a, ss = Math.sign(s) * Math.pow(Math.abs(s), sq) * b;
      pos.push(p.x + side.x * cc + nor.x * ss, p.y + side.y * cc + nor.y * ss, p.z + side.z * cc + nor.z * ss);
      uv.push(t, j / rad);
    }
  }
  for (let i = 0; i < tub; i++) for (let j = 0; j < rad; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= tub; i++) { // same normal on both sides of the seam, so no line shows
    const a = i * W, b = a + rad, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return geo;
}
/** Flat mapping per box side at real size (u, v in units of `size`), so a printed pattern is not stretched on long sides. */
function boxUV<T extends THREE.BufferGeometry>(geo: T, size: number): T {
  const p = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const step = geo.index ? 1 : 3; // loose triangles: decide per triangle so none is smeared across an edge
  for (let i = 0; i < p.count; i += step) {
    let ax = 0, ay = 0, az = 0;
    for (let k = 0; k < step; k++) { ax += n.getX(i + k); ay += n.getY(i + k); az += n.getZ(i + k); }
    ax = Math.abs(ax); ay = Math.abs(ay); az = Math.abs(az);
    for (let k = i; k < i + step; k++) {
      if (ay >= ax && ay >= az) uv.setXY(k, p.getX(k) / size, -p.getZ(k) / size);
      else if (ax >= az) uv.setXY(k, p.getZ(k) / size, p.getY(k) / size);
      else uv.setXY(k, p.getX(k) / size, p.getY(k) / size);
    }
  }
  uv.needsUpdate = true;
  return geo;
}
/** One loop of a bow: from the knot at the origin out along +x and back, lying flat; the band stands on edge. */
function loopGeo(L: number, D: number, w: number, thick = 0.011) {
  const pts: number[][] = [];
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; pts.push([L * Math.sin(a) ** 2, 0, D * Math.sin(2 * a) * (0.35 + 0.65 * Math.sin(a))]); }
  return ribbonGeo(curveOf(pts), (t) => w * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * t), 0.7)), () => thick, UP, 56, 10, 0.7);
}
/** A tied bow sitting on a surface at (x, y, z). loops: [length, depth, half width, turn, lift] each. */
function bow(g: G, x: number, y: number, z: number, m: THREE.Material, loops: number[][], knot: number) {
  const b = sub(g, x, y, z);
  for (const [L, D, w, yaw, tilt] of loops) add(b, loopGeo(L, D, w), m).rotation.set(0, yaw, tilt);
  S(b, knot, m, 0, knot * 0.35, 0, 1.15, 0.85, 1.15, 18, 12);
  return b;
}
/** Loose confetti lying flat on the plate: small squares and discs in party colours, one mesh. */
function confettiOnPlate(g: G, rnd: () => number, n: number, spot: (i: number) => number[]) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = spot(i), s = 0.024 + rnd() * 0.014;
    const geo = new THREE.CylinderGeometry(s, s, 0.004, i % 2 ? 4 : 10);
    parts.push(tint(place(geo, x, 0.003 + (i % 3) * 0.0012, z, 0, rnd() * 3, 0), PARTY[i % PARTY.length]));
  }
  add(g, mergeGeometries(parts), bitsMat());
}
/** Confetti stuck all over a dome (the heap bursting out of a popper): small tiles lying on the surface. */
function confettiOnDome(rnd: () => number, n: number, R: number, H: number, y0: number) {
  const parts: THREE.BufferGeometry[] = [], q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, e = 0.12 + rnd() * 1.35, s = 0.022 + rnd() * 0.016;
    const nx = Math.cos(a) * Math.cos(e), ny = Math.sin(e), nz = Math.sin(a) * Math.cos(e);
    const geo = new THREE.CylinderGeometry(s, s, 0.005, i % 2 ? 4 : 10);
    geo.rotateY(rnd() * 3);
    q.setFromUnitVectors(UP, V3(nx / R, ny / H, nz / R).normalize());
    geo.applyQuaternion(q); geo.translate(nx * (R + 0.003), y0 + ny * (H + 0.003), nz * (R + 0.003));
    parts.push(tint(geo, PARTY[i % PARTY.length]));
  }
  return mergeGeometries(parts);
}

// ---------- printed paper ----------
/** Wrapping paper with staggered dots; tiles. */
const polkaTex = (key: string, bg: string, dot: string, n = 4, r = 0.2) => {
  const t = canvasTex(key, 256, 256, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = dot;
    const s = w / n;
    for (let j = 0; j <= n * 2; j++) for (let i = -1; i <= n; i++) {
      c.beginPath(); c.arc((i + (j % 2 ? 0.5 : 0)) * s + s / 4, (j * s) / 2 + s / 4, s * r, 0, 7); c.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** Diagonal bands that tile both ways, so they wind round a tube or cone as a spiral. bands: [start, width, colour] in 0..1. */
const diagTex = (key: string, bg: string, bands: [number, number, string][]) => {
  const t = canvasTex(key, 128, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    for (const [x0, bw, col] of bands) {
      c.fillStyle = col;
      for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(x0 * w + o, 0); c.lineTo((x0 + bw) * w + o, 0); c.lineTo((x0 + bw) * w + o + w, h); c.lineTo(x0 * w + o + w, h); c.closePath(); c.fill(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** A heap of paper confetti seen from outside: overlapping squares and dots in every colour. */
const heapTex = () => canvasTex("partyHeapTex", 256, 256, (c, w, h) => {
  c.fillStyle = "#c2187a"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = css(PARTY[i % PARTY.length]); c.globalAlpha = 0.95;
    const x = Math.random() * w, y = Math.random() * h, s = 7 + Math.random() * 8;
    c.save(); c.translate(x, y); c.rotate(Math.random() * 3);
    if (i % 2) c.fillRect(-s / 2, -s / 2, s, s); else { c.beginPath(); c.arc(0, 0, s / 2, 0, 7); c.fill(); }
    c.restore();
  }
  c.globalAlpha = 1;
});
const heapMat = () => { const t = heapTex(); return M("partyHeap", { map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }); };
/** Cut tissue-paper fringe: darker under the layer above, slits down to the lower edge. Tints with the material colour. */
const fringeTex = () => canvasTex("partyFringeTex", 128, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#8f8f8f"); gr.addColorStop(0.3, "#e4e4e4"); gr.addColorStop(1, "#ffffff");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let x = 2; x < w; x += 5 + Math.random() * 3) {
    c.strokeStyle = "#3a3a3a"; c.globalAlpha = 0.3 + Math.random() * 0.3; c.lineWidth = 1 + Math.random();
    c.beginPath(); c.moveTo(x, h * (0.18 + Math.random() * 0.2)); c.lineTo(x + (Math.random() - 0.5) * 3, h); c.stroke();
  }
  c.globalAlpha = 1;
});
/** Latex balloon: thicker and darker toward the knot, paler where it is stretched thin at the top. */
function balloonMat(key: string, color: number) {
  const col = new THREE.Color(color), dark = col.clone().multiplyScalar(0.55), light = col.clone().lerp(new THREE.Color(0xffffff), 0.22);
  const tex = canvasTex(key + "Tex", 8, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, h, 0, 0);
    gr.addColorStop(0, "#" + dark.getHexString()); gr.addColorStop(0.3, "#" + col.getHexString()); gr.addColorStop(0.75, "#" + col.getHexString()); gr.addColorStop(1, "#" + light.getHexString());
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return M(key, { map: tex, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, emissive: color, emissiveIntensity: 0.16 }, Phys);
}
/** Fluffy pom-pom: a lumpy ball that keeps its smooth ball normals. */
function pomGeo(r: number, seed: number) {
  const geo = new THREE.IcosahedronGeometry(r, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.7, b = seed * 2.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r, y = pos.getY(i) / r, z = pos.getZ(i) / r;
    const k = 1 + 0.08 * Math.sin(9 * x + a) * Math.sin(9 * y + b) * Math.sin(9 * z + a * 0.6);
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  return geo;
}
const POM = 0.07, BOB = 0.03; // pom-pom on the point of a hat, bobbles round its rim
/** Paper cone hat with its rim on the origin of `p`: printed cone, pom-pom on the point, a row of little bobbles round the rim. */
function hat(p: G, r: number, h: number, paper: THREE.Material, pom: THREE.Material, trim: THREE.Material, seed: number) {
  add(p, new THREE.CylinderGeometry(0.012, r, h, 56, 1, true).translate(0, h / 2, 0), paper);
  add(p, pomGeo(POM, seed), pom, 0, h + 0.03, 0);
  const n = Math.round((TAU * r) / 0.07), balls: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; balls.push(new THREE.SphereGeometry(BOB, 10, 8).translate(Math.cos(a) * r, BOB, Math.sin(a) * r)); }
  add(p, mergeGeometries(balls), trim);
}
const hatPaper = (key: string, map: THREE.Texture) =>
  M(key, { map, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 }, Phys);
/** Rows of zigzag that tile round a cone. */
const zigzagTex = (key: string, bg: string, a: string, b: string) => {
  const t = canvasTex(key, 128, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.lineWidth = 9; c.lineJoin = "miter";
    [18, 60, 102].forEach((y0, k) => {
      c.strokeStyle = k % 2 ? b : a; c.beginPath();
      for (let i = -1; i <= 9; i++) { const x = i * 16, y = y0 + (i % 2 ? -11 : 11); if (i === -1) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke();
    });
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** Glow stick lying along x, centred: a round-ended tube (also used thinner for the glowing liquid inside, fatter for the halo). */
function stickGeo(L: number, r: number, seg = 20) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.sin(a)), r - r * Math.cos(a))); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.cos(a)), L - r + r * Math.sin(a))); }
  return new THREE.LatheGeometry(pts, seg).rotateZ(-Math.PI / 2).translate(-L / 2, 0, 0);
}
/** The clear shell of a glow stick with its hanging end (at -x): a small flat tab and a hook ring lying flat for the cord, rolled about the stick by `roll`. */
function stickShellGeo(L: number, r: number, roll: number) {
  const tab = new RoundedBoxGeometry(0.05, 0.014, 0.05, 2, 0.006).translate(-L / 2 - 0.018, 0, 0);
  const hook = new THREE.TorusGeometry(0.02, 0.007, 8, 20).rotateX(Math.PI / 2).translate(-L / 2 - 0.057, 0, 0).toNonIndexed();
  return mergeGeometries([stickGeo(L, r).toNonIndexed(), tab.rotateX(roll), hook.rotateX(roll)]);
}
/** Soft pools of coloured light for the plate under a pile of glow sticks: x, y (0..1) and colour of each pool. */
const glowPatchTex = (key: string, pools: [number, number, number][]) => canvasTex(key, 128, 96, (c, w, h) => {
  c.globalCompositeOperation = "lighter";
  for (const [x, y, col] of pools) {
    const gr = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, w * 0.3);
    gr.addColorStop(0, css(col) + "d0"); gr.addColorStop(0.5, css(col) + "50"); gr.addColorStop(1, css(col) + "00");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }
  c.globalCompositeOperation = "destination-in"; // fade to nothing at the rim, so the patch has no edge
  c.translate(w / 2, h / 2); c.scale(1, h / w);
  const rim = c.createRadialGradient(0, 0, w * 0.15, 0, 0, w * 0.5);
  rim.addColorStop(0, "rgba(0,0,0,1)"); rim.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = rim; c.fillRect(-w, -w, w * 2, w * 2);
});
/** A soft-edged white shape for an additive sheet of light: `fade(u, v)` gives 0..1 for every point of the square. */
const glowTex = (key: string, w: number, h: number, fade: (u: number, v: number) => number) => canvasTex(key, w, h, (c) => {
  const img = c.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.max(0, fade((i + 0.5) / w - 0.5, (j + 0.5) / h - 0.5)), k = (i + j * w) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = 255 * a * a;
  }
  c.putImageData(img, 0, 0);
});
/** Light round a bar: for a 1 x 0.2 sheet with a 0.84 long bar along its middle. */
const glowBarTex = () => glowTex("partyGlowBarTex", 128, 32, (u, v) => 1 - Math.hypot(Math.max(0, Math.abs(u) - 0.42), v * 0.2) / 0.09);
/** Light round a hoop: for a 0.5 square sheet with a hoop of radius 0.16 in it. */
const glowHoopTex = () => glowTex("partyGlowHoopTex", 128, 128, (u, v) => 1 - Math.abs(Math.hypot(u, v) * 0.5 - 0.16) / 0.08);
/** Teardrop balloon along +y: tied neck at y = 0 (the rolled lip hangs just below), round top at y = neck + R. */
function balloonGeo(R: number, neck: number) {
  const k = R / 0.26, pts: THREE.Vector2[] = [];
  for (const [x, y] of [[0.0001, -0.05], [0.024, -0.052], [0.036, -0.044], [0.034, -0.034], [0.018, -0.02], [0.013, -0.008]]) pts.push(new THREE.Vector2(x * k, y * k));
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.max(0.013 * k, R * Math.sin((Math.PI / 2) * Math.pow(t, 0.85))), neck * t)); }
  for (let i = 1; i <= 16; i++) { const a = (i / 16) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, R * Math.cos(a)), neck + R * Math.sin(a))); }
  return new THREE.LatheGeometry(pts, 44);
}

export const party: Record<string, Builder> = {
  // Three shiny balloons piled up, red on top of yellow and blue, knots to the front with their strings curling onto the plate.
  balloons(g) {
    const string = mat("partyString", 0xf4efe2, 0.7);
    // centre, radius, neck length, which way the knot points, then where the string goes
    const one = (c: number[], R: number, neck: number, kd: number[], m: THREE.Material, curl: number[][]) => {
      const k = V3(kd[0], kd[1], kd[2]).normalize(), knot = V3(c[0], c[1], c[2]).addScaledVector(k, neck);
      const b = sub(g, knot.x, knot.y, knot.z); b.quaternion.setFromUnitVectors(UP, k.clone().negate());
      add(b, balloonGeo(R, neck), m);
      const lip = knot.clone().addScaledVector(k, (0.046 * R) / 0.26);
      add(g, new THREE.TubeGeometry(curveOf([[lip.x, lip.y, lip.z], ...curl]), 40, 0.0065, 6), string);
    };
    one([-0.268, 0.285, 0.02], 0.27, 0.37, [-0.55, -0.4, 0.73], balloonMat("partyBalloonYel", 0xffb400),
      [[-0.5, 0.05, 0.36], [-0.46, 0.008, 0.42], [-0.38, 0.008, 0.45], [-0.33, 0.008, 0.4], [-0.37, 0.008, 0.36]]);
    one([0.255, 0.265, 0], 0.25, 0.35, [0.6, -0.38, 0.7], balloonMat("partyBalloonBlu", 0x1273ea),
      [[0.52, 0.05, 0.33], [0.5, 0.008, 0.4], [0.42, 0.008, 0.44], [0.36, 0.008, 0.4], [0.4, 0.008, 0.35]]);
    const top = [0.01, 0.74, -0.02], R = 0.26;
    one(top, R, 0.36, [0.05, -0.72, 0.69], balloonMat("partyBalloonRed", 0xe0122a),
      [[0.03, 0.3, 0.3], [0, 0.15, 0.31], [0.04, 0.05, 0.36], [0.02, 0.008, 0.44], [-0.06, 0.008, 0.47], [-0.1, 0.008, 0.42]]);
    const eye = (x: number) => { const n = V3(x, 0.12, 0.94).normalize(); return [top[0] + n.x * R, top[1] + n.y * R, top[2] + n.z * R, n.x, n.y, n.z]; };
    eyesAt(g, 0.075, [eye(-0.32), eye(0.32)]);
  },
  // Party popper going off: a striped paper cone tipped on its point, confetti heaped in its mouth and curly streamers
  // springing out; the pull string and its ring lie beside it.
  partypopper(g) {
    const tilt = 0.66, u = V3(Math.sin(tilt), Math.cos(tilt), 0), tip = V3(-0.42, 0.03, 0), len = 0.8, R = 0.27, rnd = rng(24);
    const paper = diagTex("partyPopperTex", "#ffc21a", [[0.04, 0.2, "#ff479a"], [0.3, 0.07, "#ffffff"], [0.52, 0.2, "#1b84f5"], [0.78, 0.07, "#ffffff"]]);
    paper.repeat.set(3, 1.5);
    const cone = sub(g, tip.x, tip.y, tip.z); cone.quaternion.setFromUnitVectors(UP, u);
    const body = M("partyPopper", { map: paper, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: paper, emissiveIntensity: 0.1 }, Phys);
    add(cone, new THREE.CylinderGeometry(R, 0.014, len, 48, 1, true).translate(0, len / 2, 0), body);
    const rim = gold("partyGold");
    add(cone, new THREE.TorusGeometry(R, 0.017, 10, 48), rim, 0, len, 0).rotation.x = Math.PI / 2;
    S(cone, 0.03, rim, 0, 0, 0, 1, 1, 1, 14, 10);
    // the heap of confetti bursting out of the mouth
    S(cone, R * 0.94, heapMat(), 0, len - 0.03, 0, 1, 0.5, 1, 32, 16);
    add(cone, confettiOnDome(rnd, 26, R * 0.94, R * 0.47, len - 0.03), bitsMat());
    const parts: THREE.BufferGeometry[] = [];
    [[-0.5, 0.15, RED], [0.05, 0.5, BLU], [0.5, -0.05, GRN], [-0.05, -0.5, PUR], [-0.2, 0.05, TEAL]].forEach(([dx, dz, col]) => {
      const d = V3(dx, 1, dz).normalize(), e1 = V3(1, 0, 0).addScaledVector(d, -d.x).normalize(), e2 = new THREE.Vector3().crossVectors(d, e1);
      const L = 0.36 + rnd() * 0.1, turns = 3 + rnd(), ph = rnd() * TAU, pts: number[][] = [];
      for (let i = 0; i <= 48; i++) {
        const s = i / 48, a = ph + s * turns * TAU, rr = 0.012 + 0.04 * Math.min(1, s * 3);
        const q = V3(dx * 0.22, len + 0.02, dz * 0.22).addScaledVector(d, s * L).addScaledVector(e1, Math.cos(a) * rr).addScaledVector(e2, Math.sin(a) * rr);
        pts.push([q.x, q.y, q.z]);
      }
      parts.push(tint(ribbonGeo(curveOf(pts), () => 0.024, () => 0.004, d, 150, 6), col));
    });
    add(cone, mergeGeometries(parts), foilMat());
    const str = mat("partyString", 0xf4efe2, 0.7);
    add(g, new THREE.TubeGeometry(curveOf([[tip.x, tip.y, 0.01], [-0.5, 0.01, 0.1], [-0.46, 0.008, 0.24], [-0.34, 0.008, 0.3], [-0.27, 0.01, 0.27]]), 30, 0.006, 6), str);
    add(g, new THREE.TorusGeometry(0.04, 0.009, 8, 20), rim, -0.235, 0.01, 0.255).rotation.x = Math.PI / 2;
    confettiOnPlate(g, rnd, 16, () => [-0.1 + rnd() * 0.65, -0.35 + rnd() * 0.75]);
    const t = 0.7, A = tip.clone().addScaledVector(u, t * len), r = R * t, p = V3(u.y, -u.x, 0), dd = 0.088, zc = Math.sqrt(r * r - dd * dd), al = Math.atan(R / len);
    const eye = (s: number) => {
      const n = p.clone().multiplyScalar(s * dd).add(V3(0, 0, zc)).normalize().multiplyScalar(Math.cos(al)).addScaledVector(u, -Math.sin(al));
      const q = A.clone().addScaledVector(p, s * dd);
      return [q.x, q.y, q.z + zc, n.x, n.y, n.z];
    };
    eyesAt(g, 0.078, [eye(-1), eye(1)]);
  },
  // A wrapped present: blue paper with white dots, pink satin ribbon tied in a bow, the ends trailing over the front edge.
  giftbox(g) {
    const W = 0.72, H = 0.56, D = 0.7, yaw = 0.28;
    const tex = polkaTex("partyDotsTex", "#1777e6", "#ffffff", 4, 0.19);
    const paper = M("partyPaperBlue", { map: tex, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, emissive: 0x0a3f9a, emissiveIntensity: 0.25 }, Phys);
    const satin = gloss("partyRibbonPink", 0xff2f86, 0.3, { emissive: 0xa0104a, emissiveIntensity: 0.3 });
    const box = sub(g); box.rotation.y = yaw;
    add(box, boxUV(new RoundedBoxGeometry(W, H, D, 4, 0.03), 0.36), paper, 0, H / 2, 0);
    RB(box, 0.13, H + 0.007, D + 0.014, 0.012, satin, 0, (H + 0.007) / 2, 0, 2);
    RB(box, W + 0.014, H + 0.009, 0.13, 0.012, satin, 0, (H + 0.009) / 2, 0, 2);
    bow(box, 0, H + 0.05, 0, satin, [[0.28, 0.1, 0.075, 0, 0.42], [0.28, 0.1, 0.075, Math.PI, 0.42]], 0.062);
    for (const s of [-1, 1]) { // the two cut ends lie on the lid and hang over the front edge
      const c = curveOf([[s * 0.03, H + 0.05, 0.03], [s * 0.1, H + 0.026, 0.2], [s * 0.135, H + 0.02, 0.3], [s * 0.15, H + 0.01, D / 2 + 0.013], [s * 0.16, H - 0.06, D / 2 + 0.017], [s * 0.175, H - 0.15, D / 2 + 0.013]]);
      add(box, ribbonGeo(c, () => 0.05, () => 0.006, V3(1, 0, 0), 40, 8, 0.7), satin);
    }
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    eyesAt(box, 0.085, [[-0.2, 0.29, D / 2, nx, 0, nz], [0.2, 0.29, D / 2, nx, 0, nz]]);
  },
  // Donkey pinata: boxy body, legs, neck and head in layers of cut tissue-paper fringe, one colour per layer,
  // long ears, a tassel tail and a twine loop on its back to hang it by.
  pinata(g) {
    const tex = fringeTex(), cols = [PNK, ORG, YEL, GRN, BLU, PUR];
    const fm = cols.map((c, i) => M("partyFringe" + i, { color: c, map: tex, roughness: 0.9, emissive: c, emissiveIntensity: 0.1 }));
    const cream = M("partyFringeCream", { color: 0xffe2ad, map: tex, roughness: 0.9 });
    const yaw = -0.6, turn = -0.5; // it stands three-quarters on and looks round at the viewer
    const a = sub(g, -0.06, 0, 0.02); a.rotation.y = yaw; a.scale.setScalar(0.88);
    /** One layer of fringe: a slab that flares out at its lower edge, so each layer overhangs the one below. */
    const band = (p: G, ci: number, w: number, d: number, x: number, y: number, z: number, h = 0.115) =>
      add(p, taper(new RoundedBoxGeometry(w, h, d, 2, 0.028), 0.86), fm[ci], x, y, z);
    for (const x of [-0.2, 0.18]) for (const z of [-0.1, 0.1]) [4, 3, 2].forEach((ci, k) => band(a, ci, 0.15, 0.14, x, 0.0575 + k * 0.1, z));
    [1, 0, 5].forEach((ci, k) => band(a, ci, 0.6, 0.36, -0.01, 0.375 + k * 0.11, 0, 0.125));
    band(a, 4, 0.22, 0.24, 0.2, 0.7, 0); band(a, 3, 0.22, 0.24, 0.24, 0.8, 0);
    const head = sub(a, 0.26, 0.86, 0); head.rotation.y = turn;
    band(head, 2, 0.3, 0.34, 0.04, 0.07, 0, 0.15); band(head, 1, 0.3, 0.34, 0.04, 0.21, 0, 0.15);
    RB(head, 0.2, 0.15, 0.24, 0.05, cream, 0.26, 0.07, 0);
    for (const s of [-1, 1]) add(head, taper(new RoundedBoxGeometry(0.09, 0.19, 0.05, 2, 0.022), 0.45), fm[0], -0.03, 0.37, s * 0.11).rotation.set(s * 0.28, 0, 0.12);
    C(a, 0.012, 0.04, 0.22, fm[2], -0.37, 0.5, 0, 10).rotation.z = -0.52;
    add(a, new THREE.TorusGeometry(0.045, 0.008, 6, 20), mat("partyTwine", 0xb98a4e, 0.9), -0.01, 0.68, 0);
    const nx = 1, nz = 0; // the head looks down its own +x; eyes.ts applies the yaw and turn
    eyesAt(head, 0.066, [[0.182, 0.215, 0.085, nx, 0, nz], [0.182, 0.215, -0.085, nx, 0, nz]]);
  },
  // Three paper cone hats: a big spotted one in front, a striped one behind, and a zigzag one tipped over on its side
  // with its chin elastic trailing. Pom-poms on the points, bobbles round the rims.
  partyhat(g) {
    const hats = sub(g); hats.scale.setScalar(0.93);
    const dots = polkaTex("partyHatDotsTex", "#7a34dc", "#ffd21f", 4, 0.2); dots.repeat.set(2, 1);
    const stripes = diagTex("partyHatStripeTex", "#10b3a4", [[0.05, 0.22, "#ffffff"], [0.55, 0.22, "#ffd21f"]]); stripes.repeat.set(3, 2);
    const zig = zigzagTex("partyHatZigTex", "#ff2f86", "#ffffff", "#ffe04a"); zig.repeat.set(4, 1);
    const pom = (key: string, c: number) => mat(key, c, 1, 0, { emissive: c, emissiveIntensity: 0.18 });
    const A = sub(hats, -0.26, 0, 0.16), rA = 0.3, hA = 0.78;
    hat(A, rA, hA, hatPaper("partyHatDots", dots), pom("partyPomPink", PNK), pom("partyPomYel", YEL), 1);
    const Bh = sub(hats, 0.28, 0, -0.14); Bh.rotation.y = 1;
    hat(Bh, 0.24, 0.62, hatPaper("partyHatStripe", stripes), pom("partyPomOrg", ORG), pom("partyPomPink", PNK), 2);
    // the one on its side rests on its pom-pom and on the bobbles of its rim
    const r = 0.2, h = 0.5, e = Math.asin((POM - BOB) / Math.hypot(h, r)) - Math.atan(r / h), dh = V3(0.97, 0, 0.24).normalize();
    const axis = V3(dh.x * Math.cos(e), Math.sin(e), dh.z * Math.cos(e)), by = BOB - BOB * Math.sin(e) + r * Math.cos(e);
    const Ch = sub(hats, 0.16, by, 0.42); Ch.quaternion.setFromUnitVectors(UP, axis);
    hat(Ch, r, h, hatPaper("partyHatZig", zig), pom("partyPomBlu", BLU), pom("partyPomTeal", TEAL), 3);
    const sd = V3(-dh.z, 0, dh.x).multiplyScalar(r), p1 = [0.16 + sd.x, by, 0.42 + sd.z], p2 = [0.16 - sd.x, by, 0.42 - sd.z];
    add(hats, new THREE.TubeGeometry(curveOf([p1, [0.03, 0.07, 0.6], [-0.02, 0.008, 0.5], [0.02, 0.008, 0.36], [0.1, 0.09, 0.27], p2]), 40, 0.006, 6), mat("partyString", 0xf4efe2, 0.7));
    const y = 0.3, rr = rA * (1 - y / hA), dx = 0.075, zc = Math.sqrt(rr * rr - dx * dx), b = Math.atan(rA / hA), cb = Math.cos(b) / rr;
    eyesAt(A, 0.062, [[-dx, y, zc, -dx * cb, Math.sin(b), zc * cb], [dx, y, zc, dx * cb, Math.sin(b), zc * cb]]);
  },
  // Confetti cannon: a tall printed tube with a ribbed twist grip, going off like a fountain: confetti heaped in the
  // muzzle, foil streamers arcing out all round, and bits already landed on the plate.
  confetti(g) {
    const R = 0.15, rnd = rng(6);
    const grip = gloss("partyCannonGrip", 0xe3142a, 0.3, { emissive: 0x7a0a14, emissiveIntensity: 0.25 });
    add(g, flute(pillowCyl(0.158, 0.31, 0.03, 0, 96), 28, 0.028), grip);
    const brass = gold("partyGold");
    add(g, new THREE.TorusGeometry(0.158, 0.016, 10, 48), brass, 0, 0.31, 0).rotation.x = Math.PI / 2;
    const tex = canvasTex("partyCannonTex", 512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#7a2fe6"); gr.addColorStop(1, "#4a1fb8");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 150; i++) { // printed confetti on the upper part
        c.fillStyle = css([YEL, PNK, TEAL, ORG, 0xffffff, GRN][i % 6]);
        const s = 5 + Math.random() * 6;
        c.save(); c.translate(Math.random() * w, Math.random() * h * 0.6); c.rotate(Math.random() * 3);
        if (i % 3 === 0) c.fillRect(-s, -s / 3, s * 2, s / 1.5); else if (i % 3 === 1) { c.beginPath(); c.arc(0, 0, s / 1.6, 0, 7); c.fill(); } else c.fillRect(-s / 2, -s / 2, s, s);
        c.restore();
      }
      c.fillStyle = "#ffffff"; c.fillRect(0, h * 0.63, w, h * 0.32); // the label band, low on the barrel
      c.fillStyle = "#ffd21f"; c.fillRect(0, h * 0.66, w, h * 0.26);
      c.fillStyle = "#e3142a"; c.font = "bold 58px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      for (const x of [0, w / 2, w]) c.fillText("POP!", x, h * 0.795);
    });
    const barrel = M("partyCannon", { map: tex, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);
    C(g, R, R, 0.6, barrel, 0, 0.61, 0, 48).rotation.y = Math.PI; // the middle of the print faces the front
    add(g, new THREE.TorusGeometry(R, 0.015, 10, 48), brass, 0, 0.91, 0).rotation.x = Math.PI / 2;
    S(g, R * 0.93, heapMat(), 0, 0.905, 0, 1, 0.75, 1, 28, 16);
    add(g, confettiOnDome(rnd, 20, R * 0.93, R * 0.7, 0.905), bitsMat());
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) { // none straight at the viewer, so the eyes stay clear
      const a = (k / 6) * TAU + (rnd() - 0.5) * 0.3, ox = Math.cos(a), oz = Math.sin(a), reach = 0.36 + rnd() * 0.12, up = 0.12 + rnd() * 0.07;
      const P = (q: number, y: number) => [ox * q, y, oz * q];
      const c = curveOf([P(0.05, 0.9), P(0.09, 0.98 + up * 0.5), P(reach * 0.45, 0.96 + up), P(reach * 0.85, 0.93 + up * 0.5), P(reach, 0.8 + up * 0.2), P(reach * 0.93, 0.7), P(reach * 0.82, 0.66)]);
      parts.push(tint(ribbonGeo(c, (t) => 0.028 * Math.min(1, 0.4 + t * 4), () => 0.004, V3(-oz, 0, ox), 48, 6), [YEL, PNK, TEAL, ORG, GRN, RED][k]));
    }
    add(g, mergeGeometries(parts), foilMat());
    confettiOnPlate(g, rnd, 16, () => { const a = rnd() * TAU, q = 0.24 + rnd() * 0.28; return [Math.cos(a) * q, Math.sin(a) * q]; });
    const ex = 0.068, ez = Math.sqrt(R * R - ex * ex);
    eyesAt(g, 0.06, [[-ex, 0.7, ez, -ex / R, 0, ez / R], [ex, 0.7, ez, ex / R, 0, ez / R]]);
  },
  // Glow sticks and three glow bracelets, lit: slim tubes of glowing liquid in a clear casing of the same colour, a
  // near-white line of light along each and a soft halo, thrown down across each other in three layers. Each stick ends
  // in a flat tab with a hook; a white cord runs through two of the hooks. One bracelet leans on the pile, hooked over
  // a stick end.
  glowsticks(g) {
    const r = 0.04, cols = [0x62f020, 0xff2f9e, 0x16d2ff, 0xffe21a, 0xff7c14, 0xae40ff, 0x3f6dff];
    const hex = (ci: number, toWhite: number, dim: number) => new THREE.Color(cols[ci]).lerp(new THREE.Color(0xffffff), toWhite).multiplyScalar(dim).getHex();
    // The liquid lights itself (hardly any shading, no tone mapping), so it stays saturated on a pale background too.
    const liquid = (ci: number) => M("partyGlowLiquid" + ci, { color: hex(ci, 0, 0.3), emissive: cols[ci], emissiveIntensity: 0.9, roughness: 0.6, envMapIntensity: 0, toneMapped: false });
    const core = (ci: number) => M("partyGlowCore" + ci, { color: hex(ci, 0.6, 1), emissive: cols[ci], emissiveIntensity: 1.4, roughness: 0.5, envMapIntensity: 0, toneMapped: false });
    // no sky reflection and no clearcoat on the casing: that is what turned the tubes pastel
    const shell = (ci: number) => M("partyGlowShell" + ci, { color: cols[ci], transparent: true, opacity: 0.6, roughness: 0.5, envMapIntensity: 0, emissive: cols[ci], emissiveIntensity: 0.6 });
    // the halo is a sheet of light with soft edges, lying through the tube and turned towards the viewer
    const sheet = { transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
    const halo = (ci: number) => M("partyGlowHalo" + ci, { color: cols[ci], map: glowBarTex(), ...sheet }, THREE.MeshBasicMaterial);
    const hoopHalo = (ci: number) => M("partyGlowHoopHalo" + ci, { color: cols[ci], map: glowHoopTex(), ...sheet }, THREE.MeshBasicMaterial);
    const light = (o: THREE.Mesh) => { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 2; return o; }; // light, not a thing
    const p = sub(g, 0.035, 0, 0.01);
    const pools: [number, number, number][] = [[0.5, 0.66, cols[3]], [0.52, 0.4, cols[5]], [0.48, 0.2, cols[2]], [0.3, 0.45, cols[1]], [0.7, 0.42, cols[4]], [0.5, 0.52, cols[0]], [0.3, 0.86, cols[2]], [0.5, 0.88, cols[5]], [0.76, 0.76, cols[1]]];
    const patch = M("partyGlowPatch", { map: glowPatchTex("partyGlowPatchTex", pools), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, THREE.MeshBasicMaterial);
    light(add(p, new THREE.PlaneGeometry(1.06, 1.1).rotateX(-Math.PI / 2), patch, 0, 0.004, -0.02));
    // centre x, layer, centre z, direction in degrees (from +x towards the front), length, colour, 1 = hook at the other end
    const sticks = [
      [0, 0, 0.12, 6, 0.9, 3, 0], [0.05, 0, -0.085, -7, 0.88, 5, 0], [-0.02, 0, -0.31, 12, 0.88, 2, 1],
      [-0.2, 1, -0.08, 106, 0.85, 1, 1], [0.21, 1, -0.08, 72, 0.86, 4, 0],
      [0.05, 2, 0, -3, 0.9, 0, 0], [0.03, 2, -0.27, 16, 0.86, 6, 1],
    ];
    sticks.forEach(([x, layer, z, deg, L, ci, flip]) => {
      const rr = ci === 0 ? 0.045 : r, y = layer * r * 2 + rr; // the green one on top is a touch fatter: it carries the eyes
      const s = sub(p, x, y, z);
      s.rotation.y = (-deg * Math.PI) / 180 + flip * Math.PI;
      const front = Math.cos(s.rotation.y), k = (rr * 0.62) / Math.hypot(0.57, 0.82 * front); // how much the stick's side faces the viewer
      add(s, stickGeo(L - 0.03, rr * 0.78, 16), liquid(ci));
      add(s, stickGeo(L - 0.12, rr * 0.34, 8), core(ci), 0, 0.57 * k, 0.82 * front * k); // the line of light, on the side one looks at
      add(s, stickShellGeo(L, rr, 0.5 * front), shell(ci)); // the hook is tipped a little towards the front
      light(add(s, new THREE.PlaneGeometry((L - 0.04) / 0.84, rr * 5), halo(ci))).rotation.x = -Math.atan2(0.57, 0.82 * front);
    });
    // the lanyard: a loop of white cord through the hooks of the two front sticks, lying on the plate beside them
    const cord = new THREE.CatmullRomCurve3([[-0.475, 0.052, 0.02], [-0.504, 0.04, 0.067], [-0.535, 0.014, 0.075], [-0.562, 0.008, 0.02], [-0.566, 0.008, -0.06], [-0.535, 0.008, -0.115], [-0.475, 0.012, -0.085], [-0.443, 0.04, -0.024]].map(([x, y, z]) => V3(x, y, z)), true);
    add(p, new THREE.TubeGeometry(cord, 72, 0.006, 6, true), mat("partyGlowCord", 0xf6f5ee, 0.75));
    const rt = 0.022, RR = 0.16, join = mat("partyGlowJoin", 0xeef2f6, 0.3);
    // a bracelet lies flat (in x-z) before it is turned; `at` is where its joining sleeve sits round the ring
    const ring = (ci: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, at: number) => {
      const o = sub(p, x, y, z); o.rotation.set(rx, ry, rz, "YXZ");
      const torus = (tube: number, rad: number, seg: number) => new THREE.TorusGeometry(RR, tube, rad, seg).rotateX(Math.PI / 2);
      add(o, torus(rt * 0.78, 8, 48), liquid(ci));
      add(o, torus(0.01, 6, 48).translate(0, rt * 0.6, 0), core(ci));
      add(o, torus(rt, 10, 56), shell(ci));
      light(add(o, new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), hoopHalo(ci)));
      const j = sub(o); j.rotation.y = at;
      C(j, rt * 1.3, rt * 1.3, 0.06, join, 0, 0, RR, 12).rotation.z = Math.PI / 2; // the little sleeve that joins the two ends
    };
    const tilt = 0.1615, lean = Math.PI / 4;
    ring(2, -0.25, rt, 0.36, 0, 0.5, 0, 0.3);
    ring(5, -0.03, rt + RR * Math.sin(tilt), 0.37, 0, 0, -tilt, 0.9); // one side on the plate, the other lying on the first bracelet
    ring(1, 0.3, rt + RR * Math.cos(lean), 0.263 - RR * Math.sin(lean), lean, 0.052, 0, Math.PI + 0.25); // stands on the plate, leans back on the green stick; the orange one pokes through
    const d = (-3 * Math.PI) / 180, ny = 0.34, nz = 0.94, eye = (t: number) => [0.05 + t * Math.cos(d), 0.205 + 0.045 * ny, t * Math.sin(d) + 0.045 * nz, 0, ny, nz];
    eyesAt(p, 0.052, [eye(-0.178), eye(-0.042)]);
  },
  // Party blower: a plastic mouthpiece and a flat tube of striped foil paper that runs along the plate and rolls up
  // into a coil at the end.
  partyblower(g) {
    const y0 = 0.052, cx = 0.2, cy = y0 + 0.27, R0 = 0.27, R1 = 0.075, sweep = TAU * 1.6;
    const spiral = (s: number) => { const ph = -Math.PI / 2 + s * sweep, q = R0 + (R1 - R0) * s; return [cx + Math.cos(ph) * q, cy + Math.sin(ph) * q, 0]; };
    const pts: number[][] = [[-0.3, 0.072, 0], [-0.2, 0.057, 0], [-0.05, y0, 0], [0.1, y0, 0]];
    for (let i = 0; i <= 56; i++) pts.push(spiral(i / 56));
    const tex = diagTex("partyBlowerTex", "#1b84f5", [[0, 0.28, "#ffd21f"], [0.42, 0.1, "#ff479a"], [0.66, 0.1, "#ffffff"]]);
    tex.repeat.set(12, 2);
    const paper = M("partyBlower", { map: tex, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys);
    const end = (t: number) => (t > 0.975 ? Math.sqrt(Math.max(0, 1 - ((t - 0.975) / 0.025) ** 2)) : 1);
    add(g, ribbonGeo(curveOf(pts), (t) => Math.max(0.0005, (0.062 + 0.038 * Math.min(1, t / 0.1)) * end(t)), (t) => Math.max(0.0005, (0.05 - 0.012 * t) * end(t)), V3(0, 0, 1), 220, 16, 0.6), paper);
    const plastic = gloss("partyBlowerMouth", 0xffb400, 0.25, { emissive: 0x7a4a00, emissiveIntensity: 0.3 });
    const prof = [[0.0001, 0.014], [0.034, 0.014], [0.04, 0], [0.052, 0.002], [0.056, 0.012], [0.052, 0.026], [0.045, 0.04], [0.045, 0.16], [0.05, 0.22], [0.07, 0.3], [0.074, 0.31], [0.074, 0.345], [0.066, 0.352], [0.0001, 0.352]];
    const mouth = add(g, new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 32), plastic, -0.62, 0.076, 0);
    mouth.rotation.z = -Math.PI / 2;
    const eye = (deg: number) => { const p = spiral((deg + 90) / ((sweep * 180) / Math.PI)); return [p[0], p[1], 0.1, 0, 0, 1]; };
    eyesAt(g, 0.055, [eye(115), eye(65)]);
    g.rotation.y = 0.18;
  },
  // Three cake pops served the usual way, ball down and stick up: pink with rainbow sprinkles and a bow on the stick,
  // chocolate with white drizzle, yellow with pink drizzle. Each sits in the little foot of coating that ran down.
  cakepops(g) {
    const rnd = rng(9), stickM = mat("partyPopStick", 0xfaf6ec, 0.7);
    const drizzle = (key: string, bg: string, line: string) => {
      const t = canvasTex(key + "Tex", 512, 256, (c, w, h) => {
        c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = line; c.lineWidth = 9; c.lineCap = "round"; c.lineJoin = "round";
        c.beginPath();
        for (let i = 0; i <= 28; i++) { const x = (i / 28) * w, y = i % 2 ? h * 0.1 : h * 0.76; if (i) c.lineTo(x, y + (i < 28 ? (Math.random() - 0.5) * 18 : 0)); else c.moveTo(x, y); }
        c.stroke();
      });
      return M(key, { map: t, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1 }, Phys);
    };
    const mats = [gloss("partyPopPink", 0xff4f9a, 0.3, { emissive: 0xb01a5a, emissiveIntensity: 0.25 }), drizzle("partyPopChoc", "#5a2a14", "#fff4e0"), drizzle("partyPopYel", "#ffb81f", "#ff3f8e")];
    // x, z, radius, which way the stick leans
    const pops = [[0, 0.2, 0.24, 0.06, 0.1], [-0.32, -0.13, 0.21, -0.22, -0.05], [0.32, -0.12, 0.2, 0.2, 0.02]];
    pops.forEach(([x, z, r, lx, lz], i) => {
      const cy = r * 0.94 - 0.008, d = V3(lx, 1, lz).normalize(), c = V3(x, cy, z);
      S(g, r, mats[i], x, cy, z, 1, 0.94, 1, 40, 28);
      C(g, r * 0.5, r * 0.6, 0.016, mats[i], x, 0.008, z, 28);
      rod(g, c.clone().addScaledVector(d, r * 0.5), c.clone().addScaledVector(d, r + 0.5), 0.016, stickM, 12);
      if (i) return;
      const parts: THREE.BufferGeometry[] = [], m4 = new THREE.Matrix4(), cols = [0xffffff, YEL, BLU, GRN, ORG, PUR, TEAL, RED];
      for (let k = 0; k < 90; k++) { // sprinkles pressed into the coating, lying flat on it
        const a = rnd() * TAU, e = -0.2 + rnd() * 1.6, n = V3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        if (n.z > 0.78 && Math.abs(n.y - 0.12) < 0.34) continue; // keep the face clear for the eyes
        const t = new THREE.Vector3().crossVectors(n, V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize(), bx = new THREE.Vector3().crossVectors(t, n);
        const geo = new THREE.CapsuleGeometry(0.009, 0.028, 2, 6);
        geo.applyMatrix4(m4.makeBasis(bx, t, n).setPosition(x + n.x * (r + 0.004), cy + n.y * (r * 0.94 + 0.004), z + n.z * (r + 0.004)));
        parts.push(tint(geo, cols[k % cols.length]));
      }
      add(g, mergeGeometries(parts), bitsMat());
      const at = c.clone().addScaledVector(d, r + 0.1);
      bow(g, at.x, at.y - 0.012, at.z, gloss("partyPopBow", 0x1b84f5, 0.3, { emissive: 0x0a3f9a, emissiveIntensity: 0.3 }), [[0.1, 0.04, 0.03, 0, 0.3], [0.1, 0.04, 0.03, Math.PI, 0.3]], 0.026);
      const eye = (ex: number) => { const n = V3(ex, 0.12, 0.94).normalize(); return [x + n.x * r, cy + n.y * r * 0.94, z + n.z * r, n.x, n.y, n.z]; };
      eyesAt(g, 0.068, [eye(-0.3), eye(0.3)]);
    });
  },
  // The finale: a huge present with a lid, red paper printed with gold stars, a wide gold ribbon and a great
  // six-loop bow whose ends hang over the front; a gift tag dangles from one of them.
  giantgift(g) {
    const W = 1.0, H = 0.58, D = 0.9, LW = W + 0.07, LD = D + 0.07, LH = 0.16, top = H - 0.01 + LH, yaw = 0.24;
    const tex = canvasTex("partyStarPaperTex", 512, 512, (c, w) => {
      c.fillStyle = "#d3122a"; c.fillRect(0, 0, w, w);
      const star = (x: number, y: number, r: number, rot: number) => {
        c.beginPath();
        for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r, a = rot + (i / 10) * TAU - Math.PI / 2; if (i) c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        c.closePath(); c.fill();
      };
      const s = w / 4;
      for (let j = 0; j < 8; j++) for (let i = -1; i <= 4; i++) {
        const x = (i + (j % 2 ? 0.5 : 0)) * s + s / 4, y = (j * s) / 2 + s / 4;
        c.fillStyle = "#ffd24a"; star(x, y, s * 0.2, ((i + 4) % 4 + j) * 0.5);
        c.fillStyle = "#ff9db0"; c.beginPath(); c.arc(x + s / 2, y, s * 0.045, 0, 7); c.fill();
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const look = { map: tex, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, emissive: 0x6a0010, emissiveIntensity: 0.3 };
    const paper = M("partyPaperStars", look, Phys), lidPaper = M("partyPaperStarsLid", { ...look, color: 0xe2d2d2 }, Phys);
    const satin = gold("partyGoldRibbon", { color: 0xffc21a, roughness: 0.3, metalness: 0.35, emissive: 0x8a5200, emissiveIntensity: 0.7 }); // less mirror, more yellow: the sky would turn it olive
    const box = sub(g); box.rotation.y = yaw;
    add(box, boxUV(new RoundedBoxGeometry(W, H, D, 4, 0.03), 0.64), paper, 0, H / 2, 0);
    add(box, boxUV(new RoundedBoxGeometry(LW, LH, LD, 4, 0.03), 0.64), lidPaper, 0, top - LH / 2, 0);
    RB(box, 0.17, H, D + 0.016, 0.012, satin, 0, H / 2, 0, 2); RB(box, W + 0.016, H, 0.17, 0.012, satin, 0, H / 2, 0, 2);
    const lb = H - 0.013, t1 = top + 0.007, t2 = top + 0.009;
    RB(box, 0.17, t1 - lb, LD + 0.016, 0.012, satin, 0, (t1 + lb) / 2, 0, 2); RB(box, LW + 0.016, t2 - lb, 0.17, 0.012, satin, 0, (t2 + lb) / 2, 0, 2);
    const q = 1.1;
    bow(box, 0, t2 + 0.06, 0, satin, [
      [0.44, 0.17, 0.105, 0, 0.5], [0.44, 0.17, 0.105, Math.PI, 0.5],
      [0.33, 0.13, 0.085, q, 0.9], [0.33, 0.13, 0.085, -q, 0.9], [0.33, 0.13, 0.085, Math.PI - q, 0.9], [0.33, 0.13, 0.085, Math.PI + q, 0.9],
    ], 0.085);
    for (const s of [-1, 1]) { // the cut ends run over the lid and hang down in front of the box
      const c = curveOf([[s * 0.04, top + 0.07, 0.04], [s * 0.13, top + 0.04, 0.22], [s * 0.17, top + 0.026, 0.38], [s * 0.185, top + 0.013, LD / 2 + 0.015],
        [s * 0.195, top - 0.08, LD / 2 + 0.021], [s * 0.2, top - 0.2, LD / 2 + 0.017], [s * 0.215, top - 0.27, LD / 2 + 0.032]]);
      add(box, ribbonGeo(c, () => 0.07, () => 0.006, V3(1, 0, 0), 48, 8, 0.7), satin);
    }
    const tagTex = canvasTex("partyTagTex", 256, 180, (c, w, h) => {
      c.fillStyle = "#fff1cf"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#d3122a"; c.lineWidth = 9; c.strokeRect(13, 13, w - 26, h - 26);
      c.fillStyle = "#d3122a"; c.font = "bold 56px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("FOR", w / 2, h * 0.34); c.fillText("YOU", w / 2, h * 0.68);
    });
    const card = mat("partyTagCard", 0xfff1cf, 0.7), label = M("partyTag", { map: tagTex, roughness: 0.7 });
    const tag = RB(box, 0.17, 0.12, 0.012, 0.005, [card, card, card, card, label, card], 0.4, 0.17, D / 2 + 0.014, 2); tag.rotation.z = -0.15;
    rod(box, V3(0.235, top - 0.25, LD / 2 + 0.024), V3(0.335, 0.225, D / 2 + 0.018), 0.005, mat("partyString", 0xf4efe2, 0.7), 6);
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    eyesAt(box, 0.1, [[-0.19, 0.27, D / 2, nx, 0, nz], [0.19, 0.27, D / 2, nx, 0, nz]]);
  },
};
