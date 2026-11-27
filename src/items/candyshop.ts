// Zone 7: Candy Shop. Hard candy cracks and shatters, chewy candy squashes flat.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, pillowCyl, blobGeo, flute, taper,
  taperTube, eyesAt, canvasTex, dustTex, woodTex, type Builder, type G,
} from "./kit";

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
/** Many small pieces drawn as one mesh per colour (keeps the mesh count low). */
function batch(g: G, lists: THREE.BufferGeometry[][], mats: THREE.Material[]) {
  lists.forEach((list, i) => { if (list.length) add(g, mergeGeometries(list), mats[i]); });
}
/** Round rope through the given points with rounded ends; `ridges` adds soft rings along it (gummy worm segments). */
function rope(pts: number[][], r: number, ridges = 0, tub = 80, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, r * cap * (1 + (ridges ? 0.07 * Math.sin(t * Math.PI * 2 * ridges) : 0)));
  }, tub, rad);
}
/** Thin straight rod between two points (string, twine). */
function rod(g: G, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = C(g, r, r, d.length(), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 8);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  return o;
}
const UP = V3(0, 1, 0);

// gumballs (the pile and the machine share these)
const GUM = [0xe3142a, 0xffc21a, 0x1b84f5, 0x2bb843, 0xff7414, 0xff479a, 0x8540e0, 0xf7f1e6];
const gumMats = () => GUM.map((c, i) => gloss("candyshopGum" + i, c, 0.15, { emissive: c, emissiveIntensity: 0.14 }));

// jelly beans
const BEAN = [0xe3142a, 0xffc21a, 0x2bb843, 0xff7414, 0xff479a, 0x8540e0, 0x1b84f5, 0xf7f1e6, 0x3a1d12];
const beanMats = () => BEAN.map((c, i) => gloss("candyshopBean" + i, c, 0.18, { emissive: c, emissiveIntensity: 0.12 }));
/** Jelly bean: a short kidney shape, 2 s long, lying along x. */
function beanGeo(s: number) {
  const geo = new THREE.SphereGeometry(1, 10, 7);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setXYZ(i, x * s, (pos.getY(i) * 0.56 - 0.26 * x * x + 0.1) * s, pos.getZ(i) * 0.6 * s);
  }
  geo.computeVertexNormals();
  return geo;
}

// gummy worms: two flavours per worm, one colour running into the other
function wormMat(i: number, a: string, b: string) {
  const tex = canvasTex("candyshopWormTex" + i, 128, 8, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, a); gr.addColorStop(0.43, a); gr.addColorStop(0.57, b); gr.addColorStop(1, b);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return M("candyshopWorm" + i, { map: tex, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.24 }, Phys);
}

// candy canes
/** Diagonal stripes that tile, so they wind round a tube as a spiral. */
function caneMat(key: string, wide: string, thin: string) {
  const tex = canvasTex(key + "Tex", 128, 128, (c, w, h) => {
    c.fillStyle = "#fff8f0"; c.fillRect(0, 0, w, h);
    const band = (x0: number, bw: number, col: string) => {
      c.fillStyle = col;
      for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(x0 + o, 0); c.lineTo(x0 + o + bw, 0); c.lineTo(x0 + o + bw + w, h); c.lineTo(x0 + o + w, h); c.closePath(); c.fill(); }
    };
    band(0, 30, wide); band(64, 30, wide); band(42, 7, thin); band(106, 7, thin);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 1);
  return M(key, { map: tex, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys);
}
/** One cane standing along +y from its foot, hook curling toward +x. */
function caneGeo(L: number, R: number, r: number) {
  const pts: number[][] = [[0, 0, 0], [0, L * 0.35, 0], [0, L * 0.7, 0]];
  for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push([R + Math.cos(a) * R, L + Math.sin(a) * R, 0]); }
  pts.push([2 * R, L - R * 0.45, 0]);
  return rope(pts, r, 0, 96, 14);
}

// cotton candy
/** One puff of floss: a lumpy ball (keeps the ball's smooth normals so it shades soft, without creases). */
function puffGeo(r: number, seed: number) {
  const geo = new THREE.IcosahedronGeometry(r, 5);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.7, b = seed * 2.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r, y = pos.getY(i) / r, z = pos.getZ(i) / r;
    const k = 1 + 0.075 * Math.sin(5 * x + a) * Math.sin(5 * y + b) * Math.sin(5 * z + a * 0.6) + 0.035 * Math.sin(11 * x + b) * Math.sin(12 * y + a) * Math.sin(10 * z + b);
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  return geo;
}
/** Spun sugar: fine pale and dark threads going every way. */
const flossTex = (key: string, base: string, light: string, dark: string) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h); c.lineCap = "round";
  for (let i = 0; i < 620; i++) {
    c.strokeStyle = i % 3 ? light : dark; c.globalAlpha = 0.12 + Math.random() * 0.2; c.lineWidth = 0.7 + Math.random() * 1.6;
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.28, l = 14 + Math.random() * 34;
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (Math.random() - 0.5) * 16, y + Math.sin(a) * l * 0.5 + (Math.random() - 0.5) * 16, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  c.globalAlpha = 1;
});
const flossMat = (key: string, base: string, light: string, dark: string, glow: number) =>
  M(key, { map: flossTex(key + "Tex", base, light, dark), roughness: 1, sheen: 0.5, sheenColor: 0xffffff, sheenRoughness: 0.6, emissive: glow, emissiveIntensity: 0.14, envMapIntensity: 0.5 }, Phys);

// rock candy
/**
 * Sugar crystals grown round a stick: a spindle of small tilted blocks, from y = 0 to y = len.
 * `skip` can refuse single blocks (it gets each block already in place), e.g. to keep a spot clear for the eyes.
 */
function crystalGeo(len: number, fat: number, seed: number, skip?: (block: THREE.BufferGeometry) => boolean) {
  const rnd = rng(seed), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 150; i++) {
    const u = rnd(), a = rnd() * Math.PI * 2;
    const rr = fat * (0.3 + 0.7 * Math.sin(Math.PI * Math.pow(u, 0.75))) * (0.5 + 0.5 * rnd());
    const s = 0.04 + rnd() * 0.05;
    const b = new THREE.BoxGeometry(s, s * (0.8 + rnd() * 0.7), s * (0.7 + rnd() * 0.5));
    place(b, Math.cos(a) * rr, u * len, Math.sin(a) * rr, rnd() * 3, rnd() * 3, rnd() * 3);
    if (!skip || !skip(b)) parts.push(b);
  }
  return mergeGeometries(parts);
}

/** The whole cloud of floss as one lumpy teardrop along +y: thin end at y = 0 (round the cone), fat end at y = len. */
function flossGeo(len: number, rad: number, seed: number) {
  const geo = new THREE.SphereGeometry(1, 72, 48);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.3, b = seed * 2.1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), t = (y + 1) / 2;
    const lump = 1 + 0.11 * Math.sin(4.1 * x + a) * Math.sin(3.7 * y + b) * Math.sin(4.3 * z + a * 0.7)
      + 0.06 * Math.sin(8.3 * x + b) * Math.sin(7.9 * y + a) * Math.sin(8.7 * z + b * 1.3) + 0.02 * Math.sin(19 * x + a) * Math.sin(21 * y) * Math.sin(17 * z + b);
    const q = Math.min(1, t / 0.6), wide = 0.55 + 0.45 * q * q * (3 - 2 * q);
    pos.setXYZ(i, x * rad * wide * lump, ((y * lump + 1) / 2) * len, z * rad * 0.94 * wide * lump);
  }
  return geo;
}

export const candyshop: Record<string, Builder> = {
  // A tangle of fat two-flavour gummy worms, ribbed like the real ones, lying over each other.
  gummyworms(g) {
    const cols: [string, string][] = [["#e3142a", "#ffcf1a"], ["#2bb843", "#ff7414"], ["#1b93ff", "#ff479a"], ["#ff479a", "#ffe04a"], ["#8540e0", "#22d1bb"], ["#ff7414", "#e3142a"]];
    const r = 0.058, f = r * 1.07; // f = centre height of a worm lying on the plate
    const worms = [
      [[-0.48, f, -0.1], [-0.5, f, 0.15], [-0.3, f, 0.32], [-0.05, f, 0.3], [0.1, f, 0.42]],
      [[-0.2, f, -0.3], [0.05, f, -0.2], [0.25, f, -0.32], [0.48, f, -0.2], [0.52, f, 0.02]],
      [[-0.25, f, 0.02], [-0.02, f, 0.05], [0.2, f, -0.02], [0.38, f, 0.18], [0.36, f, 0.36]],
      [[-0.5, f, -0.32], [-0.3, 0.15, -0.12], [-0.1, 0.175, 0.12], [0.12, 0.175, 0.28], [0.3, 0.1, 0.5], [0.44, f, 0.58]],
      [[-0.45, 0.17, 0.3], [-0.22, 0.21, 0.2], [0.0, 0.29, 0.08], [0.22, 0.21, -0.08], [0.4, 0.17, -0.25], [0.52, 0.09, -0.42]],
      [[0.05, f, -0.5], [0.1, 0.17, -0.3], [0.2, 0.32, -0.1], [0.3, 0.21, 0.12], [0.36, 0.17, 0.3], [0.54, f, 0.4]],
    ];
    const pile = sub(g, 0, 0, -0.03); pile.scale.setScalar(0.93);
    worms.forEach((pts, i) => add(pile, rope(pts, r, 20, 92, 10), wormMat(i, cols[i][0], cols[i][1])));
    eyesAt(pile, 0.058, [[-0.1, 0.275, 0.185, 0.3, 0.35, 0.89], [0.04, 0.3, 0.12, 0.3, 0.35, 0.89]]);
  },
  // One huge jawbreaker: a white ball spattered with colour, licked flat on one side so the rainbow layers show.
  jawbreaker(g) {
    const r = 0.46, cut = 0.66; // cut = how far down from the pole the flat face sits (radians)
    const cols = ["#e3142a", "#ffc21a", "#1b84f5", "#2bb843", "#ff7414", "#ff479a", "#8540e0"];
    const skin = canvasTex("candyshopJawSkin", 512, 256, (c, w, h) => {
      c.fillStyle = "#f4e6cc"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 760; i++) {
        const y = Math.random() * h, s = 2 + Math.random() * 6.5;
        c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.9;
        c.beginPath(); c.ellipse(Math.random() * w, y, s / Math.max(0.3, Math.sin((Math.PI * y) / h)), s, 0, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    });
    const rings = canvasTex("candyshopJawRings", 256, 256, (c, w) => {
      c.fillStyle = "#f4e6cc"; c.fillRect(0, 0, w, w);
      const layers: [number, string][] = [[0.94, "#e3142a"], [0.82, "#ffc21a"], [0.7, "#2bb843"], [0.58, "#1b84f5"], [0.46, "#8540e0"], [0.35, "#ff7414"], [0.24, "#fbf2e2"], [0.13, "#ff479a"]];
      for (const [k, col] of layers) { c.fillStyle = col; c.beginPath(); c.arc(w / 2, w / 2, (w / 2) * k, 0, 7); c.fill(); }
    });
    const ball = sub(g, 0, r, 0); ball.rotation.set(0.7, 0, -0.45);
    add(ball, new THREE.SphereGeometry(r, 56, 36, 0, Math.PI * 2, cut, Math.PI - cut), M("candyshopJaw", { map: skin, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.6, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.1 }, Phys));
    add(ball, new THREE.CircleGeometry(r * Math.sin(cut), 56), M("candyshopJawFace", { map: rings, roughness: 0.65, envMapIntensity: 0.35, emissive: 0xffffff, emissiveMap: rings, emissiveIntensity: 0.18 }), 0, r * Math.cos(cut), 0).rotation.x = -Math.PI / 2;
    const eye = (x: number, y: number, z: number) => { const n = V3(x, y, z).normalize(); return [n.x * r, r + n.y * r, n.z * r, n.x, n.y, n.z]; };
    eyesAt(g, 0.075, [eye(-0.36, -0.08, 0.93), eye(0.0, -0.08, 1)]);
  },
  // Two cotton candies on striped paper cones, one pink and one blue, propped against each other:
  // cone tips on the plate, the sticky clouds pressed together at the top.
  cottoncandy(g) {
    const paper = canvasTex("candyshopConeTex", 128, 128, (cx, w, h) => {
      cx.fillStyle = "#fffaf0"; cx.fillRect(0, 0, w, h);
      const band = (x0: number, bw: number, col: string) => {
        cx.fillStyle = col;
        for (const o of [-w, 0, w]) { cx.beginPath(); cx.moveTo(x0 + o, 0); cx.lineTo(x0 + o + bw, 0); cx.lineTo(x0 + o + bw + w, h); cx.lineTo(x0 + o + w, h); cx.closePath(); cx.fill(); }
      };
      band(6, 24, "#ff5fa8"); band(70, 24, "#3fb4ff");
    });
    paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.repeat.set(2, 2);
    const coneM = M("candyshopCone", { map: paper, roughness: 0.7 });
    const eyes: number[][] = [];
    // sd = which side it stands on (-1 left, 1 right); it leans toward the middle
    const one = (sd: number, tipZ: number, m: THREE.Material, seed: number, len: number, rad: number) => {
      const tip = V3(sd * 0.4, 0.012, tipZ), u = V3(-sd * 0.29, 1, -tipZ * 0.35).normalize(), coneLen = 0.58;
      const cone = add(g, new THREE.ConeGeometry(0.095, coneLen, 28, 1), coneM, tip.x + (u.x * coneLen) / 2, tip.y + (u.y * coneLen) / 2, tip.z + (u.z * coneLen) / 2);
      cone.quaternion.setFromUnitVectors(UP, u.clone().negate()); // the point of the cone is at `tip`
      const start = 0.3, body = flossGeo(len, rad, seed);
      const front = V3(0, 0, 1).addScaledVector(u, -u.z).normalize(), side = new THREE.Vector3().crossVectors(front, u); // the sphere seam faces away from the viewer
      body.applyMatrix4(new THREE.Matrix4().makeBasis(front, u, side).setPosition(tip.clone().addScaledVector(u, start)));
      const pos = body.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { // squashed flat where the two clouds press together
        const s = pos.getX(i) * -sd; // how far it reaches toward the other one
        if (s > 0.012) pos.setX(i, (0.012 + (s - 0.012) * 0.2) * -sd);
      }
      body.computeVertexNormals();
      add(g, body, m);
      const mid = tip.clone().addScaledVector(u, start + len * 0.6);
      [[-0.02, 0.2, 0.12, 0.07], [0.17, 0.12, -0.1, 0.075], [0.14, -0.12, 0.14, 0.07]].forEach(([x, y, z, r], i) => {
        add(g, puffGeo(r, seed + i), m, mid.x + sd * x, mid.y + y, mid.z + z).rotation.set(i, i * 2.1, seed);
      });
      const ex = sd * 0.135, ey = mid.y + 0.02; let ez = -9; // the eye sits on the front-most point of the cloud near its spot
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - ex) < 0.035 && Math.abs(pos.getY(i) - ey) < 0.035) ez = Math.max(ez, pos.getZ(i));
      eyes.push([ex, ey, ez > -9 ? ez : mid.z + rad * 0.8, sd * 0.1, 0.1, 1]);
    };
    one(-1, 0.07, flossMat("candyshopFlossPink", "#ff5ca6", "#ffa9d2", "#e83a8c", 0xff2f8a), 3, 0.64, 0.275);
    one(1, -0.05, flossMat("candyshopFlossBlue", "#38a9ff", "#9fd8ff", "#1c86e6", 0x1f8cff), 7, 0.6, 0.265);
    eyesAt(g, 0.08, eyes);
  },
  // Three candy canes tied in the middle with a green bow, standing like a tripod with the hooks at the top.
  candycane(g) {
    const red = caneMat("candyshopCaneRed", "#e3142a", "#e3142a"), green = caneMat("candyshopCaneGreen", "#e3142a", "#1fa648");
    const r = 0.058, L = 0.94, tie = 0.52;
    // [foot on the plate, a point it passes through at the tie, which way the hook curls]
    const canes: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Material][] = [
      [V3(-0.27, 0.006, 0.12), V3(0.01, tie, 0.06), V3(1, 0, 0), red],
      [V3(0.27, 0.006, 0.0), V3(-0.01, tie, -0.058), V3(-1, 0, 0), red],
      [V3(0.0, 0.006, -0.38), V3(0.0, tie, -0.178), V3(0.45, 0, -1), green],
    ];
    const eyes: number[][] = [];
    canes.forEach(([foot, via, hook, m], i) => {
      const y = via.clone().sub(foot).normalize(), z = new THREE.Vector3().crossVectors(hook, y).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      add(g, caneGeo(L, 0.15, r), m, foot.x, foot.y, foot.z).quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      if (i < 2) { const p = foot.clone().addScaledVector(y, (0.71 - foot.y) / y.y); eyes.push([p.x, p.y, p.z + r]); }
    });
    eyesAt(g, 0.07, [eyes[1], eyes[0]]);
    const bow = gloss("candyshopBow", 0x1fa648, 0.3, { emissive: 0x0a4a1c, emissiveIntensity: 0.3 });
    const band = add(g, new THREE.TorusGeometry(0.1, 0.02, 8, 28), bow, 0, tie, -0.06); band.rotation.x = Math.PI / 2; band.scale.set(0.95, 1.8, 1);
    for (const s of [-1, 1]) {
      const loop = add(g, new THREE.TorusGeometry(0.07, 0.024, 8, 20), bow, s * 0.085, tie + 0.015, 0.14); loop.rotation.z = s * 0.35; loop.scale.set(1, 0.7, 0.6);
      RB(g, 0.05, 0.17, 0.014, 0.006, bow, s * 0.05, tie - 0.1, 0.14, 2).rotation.z = s * 0.35;
    }
    S(g, 0.036, bow, 0, tie, 0.15, 1, 1, 0.8, 14, 10);
  },
  // A heap of big glossy gumballs in every colour, with a few that rolled off.
  gumballs(g) {
    const mats = gumMats(), r = 0.145, d = 2 * r, hy = d * Math.sqrt(2 / 3) * 0.97, q = d / Math.sqrt(3), rnd = rng(7);
    const ball = (x: number, y: number, z: number, col: number, rr = r) => S(g, rr, mats[col], x, y, z, 1, 1, 1, 28, 20);
    ball(0, r, 0, 7);
    [0, 1, 3, 5, 4, 6].forEach((col, k) => { // the ring on the plate, pushed out of line a little
      const a = (k * Math.PI) / 3 + (rnd() - 0.5) * 0.12, rad = d * (1 + rnd() * 0.05);
      ball(Math.cos(a) * rad, r, Math.sin(a) * rad, col);
    });
    [[90, 2], [210, 1], [330, 3]].forEach(([deg, col]) => { const a = (deg * Math.PI) / 180; ball(Math.cos(a) * q, r + hy, Math.sin(a) * q, col); });
    ball(0.02, r + 2 * hy - 0.01, 0.01, 0);
    ball(0.47, 0.12, 0.28, 4, 0.12); ball(-0.46, 0.13, 0.3, 2, 0.13); ball(0.0, 0.115, 0.52, 7, 0.115); ball(-0.48, 0.12, -0.3, 5, 0.12);
    const ez = Math.sqrt(r * r - 0.068 * 0.068 - 0.02 * 0.02);
    eyesAt(g, 0.062, [[-0.068, r + hy + 0.02, q + ez, -0.068, 0.02, ez], [0.068, r + hy + 0.02, q + ez, 0.068, 0.02, ez]]);
  },
  // Glass candy jar packed with jelly beans, gold screw lid, a paper tag on a string, a few beans spilled beside it.
  jellybeans(g) {
    const mats = beanMats(), lists: THREE.BufferGeometry[][] = mats.map(() => []), rnd = rng(11), R = 0.37;
    const pick = () => lists[Math.floor(rnd() * lists.length)];
    for (let row = 0; row < 8; row++) { // the beans you see through the glass: one ring against the wall per row
      const n = 14, y = 0.075 + row * 0.074;
      for (let k = 0; k < n; k++) {
        const b = beanGeo(0.058 + rnd() * 0.008);
        b.rotateZ(rnd() * Math.PI); b.rotateX((rnd() - 0.5) * 0.5);
        b.translate(0, y + (rnd() - 0.5) * 0.02, 0.298 + (rnd() - 0.5) * 0.016);
        b.rotateY(((k + (row % 2) * 0.5 + (rnd() - 0.5) * 0.3) / n) * Math.PI * 2);
        pick().push(b);
      }
    }
    const flat = (x: number, y: number, z: number, s: number) => { const b = beanGeo(s); b.rotateX(Math.PI / 2 + (rnd() - 0.5) * 0.5); b.rotateY(rnd() * 6.28); b.translate(x, y, z); pick().push(b); };
    for (let k = 0; k < 10; k++) { const a = k * 0.9, rad = k < 7 ? 0.2 : 0.07; flat(Math.cos(a) * rad, 0.665, Math.sin(a) * rad, 0.06); } // the top of the heap
    for (const [x, z] of [[0.5, 0.12], [0.42, 0.33], [-0.47, 0.22], [-0.3, 0.4]]) { const b = beanGeo(0.062); b.rotateX(Math.PI / 2); b.rotateY(rnd() * 6.28); b.translate(x, 0.037, z); pick().push(b); }
    batch(g, lists, mats);
    const fill = canvasTex("candyshopBeanFill", 256, 128, (c, w, h) => { // darker beans further in, behind the real ones
      c.fillStyle = "#5a1420"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = "#" + BEAN[i % BEAN.length].toString(16).padStart(6, "0"); c.globalAlpha = 0.75;
        c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 9, 5.5, Math.random() * 3.14, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    });
    C(g, 0.268, 0.268, 0.61, M("candyshopBeanCore", { map: fill, roughness: 0.45 }), 0, 0.345, 0, 28);
    const glass = glassShell("candyshopJarGlass", 0xdff4ff, 0.2);
    lathe(g, [[0, 0.004], [0.3, 0.004], [0.35, 0.03], [R, 0.09], [R, 0.6], [0.355, 0.67], [0.31, 0.73], [0.285, 0.76], [0.285, 0.81]], glass, 48);
    add(g, new THREE.TorusGeometry(0.287, 0.016, 8, 40), glass, 0, 0.795, 0).rotation.x = Math.PI / 2;
    const lid = gold("candyshopLidGold");
    add(g, flute(pillowCyl(0.31, 0.12, 0.03, 0, 80), 40, 0.012), lid, 0, 0.8, 0);
    C(g, 0.03, 0.045, 0.04, lid, 0, 0.935, 0, 16); S(g, 0.058, lid, 0, 0.975, 0, 1, 0.75, 1, 18, 12);
    // paper tag hanging from a loop of twine round the neck
    const twine = mat("candyshopTwine", 0xb98a4e, 0.9);
    add(g, new THREE.TorusGeometry(0.293, 0.009, 6, 40), twine, 0, 0.745, 0).rotation.x = Math.PI / 2;
    const tagTex = canvasTex("candyshopTagTex", 256, 160, (c, w, h) => {
      c.fillStyle = "#f6e3b4"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#c9452f"; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24);
      c.fillStyle = "#c9452f"; c.font = "bold 62px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("BEANS", w / 2, h / 2 + 4);
    });
    const card = mat("candyshopTagCard", 0xf6e3b4, 0.7), label = M("candyshopTag", { map: tagTex, roughness: 0.7 });
    const tag = RB(g, 0.21, 0.13, 0.012, 0.005, [card, card, card, card, label, card], 0.19, 0.6, 0.35, 2); tag.rotation.set(0, 0.5, -0.12);
    rod(g, V3(0.14, 0.745, 0.257), V3(0.165, 0.665, 0.345), 0.006, twine);
    eyesAt(g, 0.08, [[-0.11, 0.42, 0.355, -0.3, 0, 0.95], [0.11, 0.42, 0.355, 0.3, 0, 0.95]]);
  },
  // Candy apple the way the stall sells it: glassy red shell, sprinkles round the bottom, a foot of set candy, stick on top.
  candyapple(g) {
    const tex = canvasTex("candyshopAppleTex", 512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "#8a0914"); gr.addColorStop(0.4, "#c40e1e"); gr.addColorStop(1, "#de1c28");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const cols = ["#ffffff", "#ffd21f", "#42c8ff", "#58e06a", "#ff9ad6", "#ff9a2a"];
      for (let i = 0; i < 460; i++) { // sprinkles: thick near the bottom, thinning out toward the middle
        const t = 0.06 + Math.pow(Math.random(), 1.7) * 0.36;
        c.fillStyle = cols[i % cols.length]; c.beginPath(); c.arc(Math.random() * w, h - t * h, 2 + Math.random() * 1.5, 0, 7); c.fill();
      }
    });
    const shell = M("candyshopApple", { map: tex, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, envMapIntensity: 1.4 }, Phys);
    const candy = gloss("candyshopAppleCandy", 0xb50c1b, 0.07, { emissive: 0x6a0410, emissiveIntensity: 0.3 });
    // apple outline: narrow at the bottom, broad shoulders, a dimple where the stick goes in
    const k = 0.44, outline = [[0, 0.06], [0.12, 0.02], [0.25, 0], [0.4, 0.03], [0.58, 0.14], [0.78, 0.34], [0.92, 0.58], [1, 0.85], [1.02, 1.1], [0.97, 1.35], [0.84, 1.56], [0.64, 1.7], [0.42, 1.76], [0.22, 1.73], [0.1, 1.66], [0, 1.62]];
    const prof = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x * k, y * k))).getPoints(44);
    prof.forEach((p) => { p.x = Math.max(0.0001, p.x); });
    add(g, blobGeo(0.27, 0.05, [[3, 0.08, 1], [5, 0.05, 2.2]]), candy);                  // the candy that ran down and set
    add(g, new THREE.LatheGeometry(prof, 48), shell, 0, 0.02, 0);
    S(g, 0.07, candy, 0.004, 0.745, 0, 1, 0.4, 1, 18, 10);                                // candy pooled round the stick
    const wood = M("candyshopStick", { map: woodTex(), color: 0xf2dcb4, roughness: 0.75 });
    const stick = sub(g, 0, 0.6, 0); stick.rotation.set(0.05, 0, -0.1);
    C(stick, 0.026, 0.028, 0.56, wood, 0, 0.28, 0, 14); S(stick, 0.026, wood, 0, 0.56, 0, 1, 0.7, 1, 12, 8);
    const ez = 0.43;
    eyesAt(g, 0.08, [[-0.115, 0.5, ez, -0.115, 0.02, ez], [0.115, 0.5, ez, 0.115, 0.02, ez]]);
  },
  // Tanghulu: skewers of strawberries (and one of green grapes) in a thin, glassy shell of hard sugar,
  // piled the way they sit on a street stall.
  tanghulu(g) {
    const wood = M("candyshopStick", { map: woodTex(), color: 0xf2dcb4, roughness: 0.75 });
    const berry = M("candyshopTangBerry2", {
      map: dustTex("candyshopTangSeeds2", "#cf0d24", ["#ffe08a", "#ffd25a", "#a00a1c"], 1100), roughness: 0.3, emissive: 0x8a0a16, emissiveIntensity: 0.5,
    });
    const leaf = mat("candyshopTangLeaf", 0x3f9b3a, 0.6);
    const grape = gloss("candyshopTangGrape", 0x86cf35, 0.2, { emissive: 0x3a6a10, emissiveIntensity: 0.3 });
    // the sugar coat: clear, mirror-smooth, a little amber, slightly bigger than the fruit
    const sugar = M("candyshopTangSugar2", {
      color: 0xfff4dc, roughness: 0.02, transparent: true, opacity: 0.13, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02,
      envMapIntensity: 1.3,
    }, Phys);
    const profile = [[0, 0], [0.05, 0.015], [0.11, 0.08], [0.15, 0.17], [0.145, 0.24], [0.09, 0.3], [0, 0.315]].map(([x, y]) => new THREE.Vector2(x, y));
    // each skewer is built standing up, then laid down on the pile
    const skewer = (x: number, y: number, z: number, turn: number, tilt: number, fruit: "berry" | "grape") => {
      const s = sub(g, x, y, z); s.rotation.set(0, turn, Math.PI / 2 + tilt, "YXZ");
      C(s, 0.014, 0.014, 1.15, wood, 0, 0.025, 0, 10);
      for (let i = 0; i < 4; i++) {
        const yy = -0.28 + i * 0.24;
        if (fruit === "berry") {
          add(s, new THREE.LatheGeometry(profile, 28), berry, 0, yy, 0).rotation.y = i * 1.3;
          add(s, new THREE.LatheGeometry(profile, 28), sugar, 0, yy - 0.012, 0).scale.setScalar(1.09);
          for (let k = 0; k < 3; k++) { // a few green leaves at the shoulder
            const l = add(s, new THREE.ConeGeometry(0.04, 0.11, 4), leaf, 0, yy + 0.3, 0);
            l.rotation.set(1.25, k * 2.1 + i, 0, "YXZ"); l.translateY(0.045); l.scale.z = 0.3;
          }
        } else {
          S(s, 0.125, grape, 0, yy + 0.13, 0, 1, 1.06, 1, 20, 14);
          S(s, 0.138, sugar, 0, yy + 0.13, 0, 1, 1.06, 1, 20, 14);
        }
      }
    };
    skewer(0.02, 0.165, 0.15, 0.1, 0, "berry");
    skewer(-0.02, 0.165, -0.17, -0.2, 0, "berry");
    skewer(0.03, 0.39, -0.02, -0.04, 0.03, "grape"); // green grapes resting in the dip between the two below
    // hard sugar that ran off and set on the plate
    for (const [x, z, r] of [[0.3, 0.34, 0.07], [-0.2, 0.36, 0.05], [0.1, -0.36, 0.06]]) add(g, blobGeo(r, 0.018, [[3, 0.2, x * 9]]), sugar, x, 0, z);
  },
  // Rock candy (now a daily special): three sticks crusted with chunky sugar crystals in blue, pink and purple, in a loose pile with one propped up.
  rockcandy(g) {
    const wood = M("candyshopStick", { map: woodTex(), color: 0xf2dcb4, roughness: 0.75 });
    // h = wooden end resting on the plate, t = the middle of the crystal lump
    // face = eye spots (item space) to keep clear: no crystal may stick out in front of an eye
    const stick = (h: number[], t: number[], key: string, col: number, seed: number, face?: number[][]) => {
      const p = sub(g, h[0], h[1], h[2]);
      p.quaternion.setFromUnitVectors(UP, V3(t[0] - h[0], t[1] - h[1], t[2] - h[2]).normalize());
      const m = M(key, { color: col, roughness: 0.08, flatShading: true, transparent: true, opacity: 0.9, clearcoat: 1, emissive: col, emissiveIntensity: 0.22 }, Phys);
      C(p, 0.016, 0.016, 0.5, wood, 0, 0.24, 0, 10); S(p, 0.03, wood, 0, 0, 0, 1, 1, 1, 12, 10);
      let skip: ((block: THREE.BufferGeometry) => boolean) | undefined;
      if (face) {
        p.updateMatrix();
        const toItem = p.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.42, 0)), v = V3(0, 0, 0), c = V3(0, 0, 0);
        skip = (block) => {
          const pos = block.attributes.position as THREE.BufferAttribute;
          let zMax = -9, reach = 0; c.set(0, 0, 0);
          for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(toItem); c.addScaledVector(v, 1 / pos.count); zMax = Math.max(zMax, v.z); }
          for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(toItem); reach = Math.max(reach, Math.hypot(v.x - c.x, v.y - c.y)); }
          // refused: it would poke out in front of an eye (the eye rim is 0.07 wide; things just above it would hide it from the camera)
          return face.some((e) => zMax > e[2] - 0.006 && Math.hypot(c.x - e[0], (c.y - e[1]) * (c.y > e[1] ? 0.8 : 1)) < 0.07 + reach + 0.02);
        };
      }
      add(p, crystalGeo(0.54, 0.12, seed, skip), m, 0, 0.42, 0);
      S(p, 0.075, m, 0, 0.69, 0, 1, 3.3, 1, 9, 7);
      return m;
    };
    const eyes = [[0.06, 0.53, 0.15, 0, 0.1, 1], [0.2, 0.53, 0.15, 0, 0.1, 1]];
    stick([-0.52, 0.03, 0.2], [0.13, 0.16, 0.03], "candyshopRockBlue", 0x1a7fe8, 3);
    stick([0.5, 0.03, 0.42], [-0.14, 0.16, 0.36], "candyshopRockPink", 0xf03585, 5);
    const purple = stick([-0.22, 0.03, -0.36], [0.12, 0.5, -0.02], "candyshopRockPurple", 0x7a3fe6, 8, eyes); // propped up on the other two
    // one big smooth crystal on the front of the purple lump: the seat for the eyes
    S(g, 0.1, purple, 0.13, 0.53, 0.1, 1.6, 0.85, 0.48, 10, 7);
    eyesAt(g, 0.06, eyes);
  },
  // Soft caramels in a little pile: bare blocks underneath, one on its opened waxed paper,
  // and one still twisted in gold cellophane on top.
  caramel(g) {
    const car = M("candyshopCaramel", { map: dustTex("candyshopCaramelTex", "#b96a18", ["#cf8830", "#a05a10", "#dc9c44"], 700), roughness: 0.34,
      clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: 0xffd9a0, emissive: 0x4a2000, emissiveIntensity: 0.3 }, Phys);
    const sleeve = M("candyshopCello", { color: 0xfff6d8, roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide }, Phys);
    const twist = M("candyshopCelloEnd", { color: 0xffcf3f, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.92, clearcoat: 1, side: THREE.DoubleSide, emissive: 0x7a4a00, emissiveIntensity: 0.5 }, Phys);
    const W = 0.36, H = 0.22, Dp = 0.3;
    const piece = (x: number, y: number, z: number, ry: number, rz = 0, wrapped = false) => {
      const p = sub(g, x, y, z); p.rotation.set(0, ry, rz);
      const geo = taper(new RoundedBoxGeometry(W, H, Dp, 5, 0.06), 0.93); geo.translate(0, H / 2, 0);
      add(p, geo, car);
      if (wrapped) {
        RB(p, W + 0.02, H + 0.02, Dp + 0.02, 0.065, sleeve, 0, H / 2 + 0.012, 0, 4);
        for (const sd of [-1, 1]) {
          const tw = add(p, flute(new THREE.ConeGeometry(0.097, 0.17, 28, 3, true), 9, 0.14), twist, sd * (W / 2 + 0.082), H / 2 + 0.004, 0);
          tw.rotation.z = (sd * Math.PI) / 2; tw.scale.z = 0.7;
          add(p, new THREE.TorusGeometry(0.022, 0.012, 8, 14), twist, sd * (W / 2 + 0.004), H / 2 + 0.004, 0).rotation.y = Math.PI / 2; // the twisted neck
        }
      }
      return p;
    };
    piece(-0.19, 0, -0.18, 0.2); piece(0.2, 0, -0.2, -0.3); piece(-0.17, 0, 0.18, -0.25);
    piece(0.0, H - 0.008, -0.17, 0.08, 0.03, true);              // the wrapped one, on top of the pile
    // the opened wrapper: waxed paper with the corners curling up, and its caramel still on it
    const paper = new THREE.PlaneGeometry(0.44, 0.42, 12, 12); paper.rotateX(-Math.PI / 2);
    const pp = paper.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i); pp.setY(i, 0.005 + 4.6 * (Math.abs(x) ** 3 + Math.abs(z) ** 3) + 0.003 * (1 + Math.sin(31 * x + 1) * Math.sin(29 * z))); }
    paper.computeVertexNormals();
    add(g, paper, M("candyshopWax", { color: 0xfff1cf, roughness: 0.45, side: THREE.DoubleSide, emissive: 0x5a4a20, emissiveIntensity: 0.25 }), 0.27, 0, 0.24).rotation.y = 0.3;
    piece(0.27, 0.008, 0.23, 0.4);
    eyesAt(g, 0.065, [[-0.08, H + 0.125, 0.002], [0.08, H + 0.125, -0.01]]);
  },
  // Finale: a classic red gumball machine. Glass globe full of gumballs, chrome coin plate with a turn handle, chute at the bottom.
  gumballmachine(g) {
    const red = gloss("candyshopMachRed", 0xd3121f, 0.2, { emissive: 0x5a0408, emissiveIntensity: 0.35 });
    const chrome = silver("candyshopChrome"), dark = mat("candyshopDark", 0x1a1418, 0.6), mats = gumMats();
    lathe(g, [[0, 0.002], [0.33, 0.002], [0.355, 0.025], [0.35, 0.06], [0.29, 0.1], [0.25, 0.15], [0.24, 0.3], [0.255, 0.36], [0.31, 0.4], [0.325, 0.43], [0.31, 0.455], [0.26, 0.47], [0, 0.47]], red, 48);
    add(g, new THREE.TorusGeometry(0.262, 0.024, 10, 48), chrome, 0, 0.468, 0).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.35, 0.014, 8, 48), gold("candyshopMachGold"), 0, 0.05, 0).rotation.x = Math.PI / 2;
    // the gumballs: a shell of real balls against the glass, a heap on top, a dark core behind them
    const gy = 0.73, GR = 0.36, rho = 0.27, N = 64, rnd = rng(23), lists: THREE.BufferGeometry[][] = mats.map(() => []);
    const gum = (x: number, y: number, z: number) => lists[Math.floor(rnd() * lists.length)].push(new THREE.SphereGeometry(0.07, 14, 10).translate(x, y, z));
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, a = i * 2.39996, rr = Math.sqrt(1 - y * y);
      if (y * rho < 0.085 && y * rho > -0.245) gum(Math.cos(a) * rr * rho, gy + y * rho, Math.sin(a) * rr * rho);
    }
    for (let k = 0; k < 6; k++) gum(Math.cos(k * 1.047 + 0.3) * 0.14, gy + 0.1 + (k % 2) * 0.015, Math.sin(k * 1.047 + 0.3) * 0.14);
    gum(0.01, gy + 0.13, 0);
    batch(g, lists, mats);
    S(g, 0.215, mat("candyshopGumCore", 0x7a1030, 0.5), 0, gy - 0.04, 0, 1, 0.9, 1, 20, 14);
    S(g, GR, glassShell("candyshopGlobe", 0xe6f8ff, 0.2), 0, gy, 0, 1, 1, 1, 40, 28);
    lathe(g, [[0.2, 1.03], [0.216, 1.045], [0.2, 1.07], [0.14, 1.105], [0.06, 1.125], [0, 1.128]], red, 40);
    C(g, 0.02, 0.032, 0.03, chrome, 0, 1.14, 0, 14); S(g, 0.04, chrome, 0, 1.17, 0, 1, 1, 1, 16, 12);
    // coin plate, turn handle, coin slot, chute
    RB(g, 0.22, 0.2, 0.06, 0.02, chrome, 0, 0.255, 0.225, 3);
    C(g, 0.052, 0.052, 0.035, dark, 0, 0.24, 0.268, 24).rotation.x = Math.PI / 2;
    RB(g, 0.15, 0.038, 0.032, 0.012, chrome, 0, 0.24, 0.298, 3).rotation.z = 0.6;
    RB(g, 0.012, 0.045, 0.012, 0.003, dark, 0, 0.322, 0.252, 1);
    RB(g, 0.17, 0.1, 0.1, 0.03, chrome, 0, 0.1, 0.3, 3);
    RB(g, 0.12, 0.055, 0.02, 0.008, dark, 0, 0.092, 0.343, 2);
    // a few that already came out
    S(g, 0.07, mats[2], 0.3, 0.07, 0.36, 1, 1, 1, 20, 14); S(g, 0.07, mats[1], -0.42, 0.07, 0.3, 1, 1, 1, 20, 14); S(g, 0.07, mats[5], 0.47, 0.07, 0.16, 1, 1, 1, 20, 14);
    eyesAt(g, 0.085, [[-0.1, gy + 0.07, 0.339, -0.28, 0.19, 0.94], [0.1, gy + 0.07, 0.339, 0.28, 0.19, 0.94]]);
  },
};

