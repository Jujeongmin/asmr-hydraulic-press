// Zone 21: Burger Joint. Fast food: buns squash, fried things crumble, sauce squirts.
// Baked and fried surfaces get their colour from vertex tints (browner where the oven or the fryer caught them)
// plus code-drawn speckle textures. The burger and the mega burger share the same bun, patty, cheese and lettuce.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { THREE, M, Phys, V3, add, S, C, sub, mat, gloss, pillowCyl, chipGeo, flute, taperTube, eyesAt, canvasTex, type Builder, type G } from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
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
/** Smooth 3D wobble in -1..1 (lumps on fried batter, uneven edges). */
const wob = (x: number, y: number, z: number, f: number, p: number) => Math.sin(f * x + p) * Math.sin(f * y + p * 1.7) * Math.sin(f * z + p * 0.6);
/** Move a loose geometry into place (scale, rotate, then translate) before it is merged with others. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s)));
  return geo;
}
/** Recompute normals and make them agree wherever vertices share a position (no crease at seams, poles or box edges). */
function smooth<T extends THREE.BufferGeometry>(geo: T): T {
  geo.computeVertexNormals();
  const pos = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute;
  const acc = new Map<string, number[]>(), keys: string[] = [];
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round(pos.getX(i) * 4000) + "," + Math.round(pos.getY(i) * 4000) + "," + Math.round(pos.getZ(i) * 4000);
    keys.push(k);
    const a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a);
  }
  for (let i = 0; i < pos.count; i++) { const a = acc.get(keys[i])!, l = Math.hypot(a[0], a[1], a[2]) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  return geo;
}
/** Push every vertex around, then smooth the result. */
function warp<T extends THREE.BufferGeometry>(geo: T, f: (p: THREE.Vector3) => void): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); f(p); pos.setXYZ(i, p.x, p.y, p.z); }
  pos.needsUpdate = true;
  return smooth(geo);
}
/** Bake a colour per vertex (use with a `vertexColors` material). */
function tint<T extends THREE.BufferGeometry>(geo: T, f: (p: THREE.Vector3) => THREE.Color): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); const c = f(p); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}
/** Colour ramp through [position, hex] stops. */
function ramp(stops: [number, number][]) {
  const cs = stops.map(([t, h]) => ({ t, c: new THREE.Color(h) })), out = new THREE.Color();
  return (t: number) => {
    let i = 0;
    while (i < cs.length - 2 && t > cs[i + 1].t) i++;
    const a = cs[i], b = cs[i + 1];
    return out.copy(a.c).lerp(b.c, Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1))));
  };
}
/** Round rope through the given points, with rounded ends. */
function rope(pts: number[][], r: number, tub = 64, rad = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t);
    return Math.max(0.0006, r * (d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2))));
  }, tub, rad);
}
/** Random soft dots on a base colour (grill marks, batter, toasted spots). */
const blotchTex = (key: string, base: string, cols: string[], n: number, r0: number, r1: number, alpha = 0.6) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[i % cols.length]; c.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
    c.beginPath(); c.arc(Math.random() * w, Math.random() * h, r0 + Math.random() * (r1 - r0), 0, 7); c.fill();
  }
  c.globalAlpha = 1;
});

// ---------- burger parts ----------
/** Thin round slice with softened edges (tomato, pickle, pepperoni). Bottom at y = 0. */
const discGeo = (r: number, h: number, seg = 28) => { const b = Math.min(h * 0.4, r * 0.2); return new THREE.LatheGeometry([[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]].map(([x, y]) => V2(x, y)), seg); };
const BUN_E = 0.07; // radius of the rounded lip under the top bun
const bunMat = () => M("fastfoodBun", { vertexColors: true, roughness: 0.58, clearcoat: 0.3, clearcoatRoughness: 0.45 }, Phys);
const cheeseMat = () => gloss("fastfoodCheese", 0xffb01c, 0.38, { emissive: 0xff9500, emissiveIntensity: 0.16 });
const tomatoMat = () => gloss("fastfoodTomato", 0xe2271b, 0.2, { emissive: 0xc01208, emissiveIntensity: 0.14 });
const lettuceMat = () => M("fastfoodLettuce", { vertexColors: true, roughness: 0.85, envMapIntensity: 0.35, side: THREE.DoubleSide, emissive: 0x2f7a08, emissiveIntensity: 0.12 });
const pattyMat = () => {
  const t = blotchTex("fastfoodPattyTex", "#6e3719", ["#3f1d0c", "#8c4f27", "#532710", "#2e1408"], 1100, 1, 4.5, 0.75);
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return M("fastfoodPatty", { map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.82 });
};
/** Point on the bun dome: a = elevation (0 rim .. PI/2 pole), ph = angle round the bun measured from +z. */
const domeAt = (R: number, H: number, a: number, ph: number) => {
  const cr = R * Math.pow(Math.max(0, Math.cos(a)), 0.7);
  return V3(cr * Math.sin(ph), BUN_E + (H - BUN_E) * Math.sin(a), cr * Math.cos(ph));
};
const domeNormal = (R: number, H: number, a: number, ph: number) => {
  const p = domeAt(R, H, a, ph);
  return domeAt(R, H, a, ph + 0.01).sub(p).cross(domeAt(R, H, a + 0.01, ph).sub(p)).normalize();
};
/** Top bun: a full dome with a rounded lip, baked darker toward the crown. Flat cut face at y = 0. */
function bunTopGeo(R: number, H: number) {
  const e = BUN_E, pts = [V2(0, 0), V2(R - e, 0)];
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(V2(R - e + Math.cos(a) * e, e + Math.sin(a) * e)); }
  for (let i = 1; i <= 22; i++) { const a = (i / 22) * (Math.PI / 2); pts.push(V2(Math.max(1e-4, R * Math.pow(Math.cos(a), 0.7)), e + (H - e) * Math.sin(a))); }
  const col = ramp([[0, 0xf2dcaa], [0.1, 0xe6b566], [0.3, 0xd08a30], [0.7, 0xb96c20], [1, 0xa85a16]]);
  return tint(new THREE.LatheGeometry(pts, 64), (p) => col(p.y / H));
}
function bunBottomGeo(R: number, h: number) {
  const col = ramp([[0, 0xa85c18], [0.5, 0xbf7424], [1, 0xcc8430]]), pale = new THREE.Color(0xf2dcaa); // pale only on the cut face
  return tint(pillowCyl(R, h, 0.055, 0.05, 64), (p) => col(p.y / h).lerp(pale, sstep(h * 0.8, h, p.y) * sstep(R * 0.98, R * 0.85, Math.hypot(p.x, p.z))));
}
/** Sesame seeds lying flat on the dome, none closer than a few seed lengths; `skip` keeps spots clear (the eyes). */
function seedsGeo(R: number, H: number, n: number, seed: number, skip?: (p: THREE.Vector3) => boolean) {
  const rnd = rng(seed), parts: THREE.BufferGeometry[] = [], spots: THREE.Vector3[] = [], s = 0.021 * (R / 0.46), m4 = new THREE.Matrix4();
  for (let k = 0; k < n * 25 && parts.length < n; k++) {
    const a = Math.asin(0.22 + rnd() * 0.75), ph = rnd() * TAU, p = domeAt(R, H, a, ph);
    if (spots.some((q) => q.distanceTo(p) < s * 4.4) || (skip && skip(p))) continue;
    spots.push(p.clone());
    const nrm = domeNormal(R, H, a, ph), up = domeAt(R, H, a + 0.02, ph).sub(p).normalize();
    const side = up.clone().cross(nrm).normalize(), tw = (rnd() - 0.5) * 1.8;
    const x = up.multiplyScalar(Math.cos(tw)).addScaledVector(side, Math.sin(tw)).normalize(), z = x.clone().cross(nrm).normalize();
    const geo = new THREE.SphereGeometry(1, 6, 4); geo.scale(s * 1.55, s * 0.5, s * 0.85);
    parts.push(geo.applyMatrix4(m4.makeBasis(x, nrm, z).setPosition(p.addScaledVector(nrm, s * 0.2))));
  }
  return mergeGeometries(parts);
}
/** Seeded top bun with its cut face at height y. The googly eyes go on the front of the dome. */
function bunTop(g: G, R: number, H: number, y: number, nSeeds: number, seed: number, eyeR: number) {
  const top = sub(g, 0, y, 0);
  const eyes = [-1, 1].map((s) => ({ p: domeAt(R, H, 0.46, s * 0.25), n: domeNormal(R, H, 0.46, s * 0.25) }));
  add(top, bunTopGeo(R, H), bunMat());
  add(top, seedsGeo(R, H, nSeeds, seed, (p) => eyes.some((e) => e.p.distanceTo(p) < eyeR * 1.55)), mat("fastfoodSesame", 0xf8e7b6, 0.5));
  eyesAt(top, eyeR, eyes.map((e) => [e.p.x, e.p.y, e.p.z, e.n.x, e.n.y, e.n.z]));
  return top;
}
/** Hand-pressed patty: a thick disc with an uneven edge. Bottom at y = 0. */
function pattyGeo(R: number, h: number, seed: number) {
  return warp(pillowCyl(R, h, h * 0.45, 0.05, 64), (p) => {
    const a = Math.atan2(p.z, p.x), e = sstep(R * 0.55, R, Math.hypot(p.x, p.z));
    const k = 1 + e * (0.03 * Math.sin(5 * a + seed) + 0.025 * Math.sin(11 * a + seed * 2.3) + 0.018 * Math.sin(23 * a + seed * 0.7));
    p.x *= k; p.z *= k;
  });
}
/** Square cheese slice melted over a round patty of radius R: the four corners hang down the side. */
function cheeseGeo(hs: number, R: number, drop: number) {
  return warp(new THREE.BoxGeometry(hs * 2, 0.024, hs * 2, 16, 1, 16), (p) => {
    const rr = Math.hypot(p.x, p.z), over = rr - R;
    if (over > 0) { const k = (R + over * 0.3) / rr; p.x *= k; p.z *= k; p.y -= Math.min(drop, over * 1.2 + over * over * 5); }
  });
}
/** Frilly lettuce leaf: a ring that ruffles more and more toward its pale outer edge. */
function lettuceGeo(R0: number, R1: number, waves: number, amp: number, seed: number) {
  const rings = 7, seg = 144, pos: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const t = i / rings, a = (j / seg) * TAU;
    const r = R0 + (R1 * (1 + 0.05 * Math.sin(3 * a + seed) + 0.035 * Math.sin(7 * a + seed * 2)) - R0) * t;
    const y = amp * Math.pow(t, 1.5) * (Math.sin(waves * a + seed) + 0.45 * Math.sin((waves * 2 + 1) * a + seed * 2)) - 0.035 * t * t;
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const col = ramp([[0, 0x2e8a14], [0.55, 0x48ad1e], [1, 0x86cf34]]);
  return tint(smooth(geo), (p) => col((Math.hypot(p.x, p.z) - R0) / (R1 - R0)));
}
/** Tomato slices laid in a ring so their red rims show past the patty. */
function tomatoGeo(n: number, dist: number, r: number, a0: number) {
  return mergeGeometries(Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * TAU;
    return place(discGeo(r * (0.92 + 0.08 * Math.sin(i * 2.1)), 0.045), Math.cos(a) * dist, 0, Math.sin(a) * dist);
  }));
}

// ---------- fried things ----------
/** Golden batter with darker and paler flecks; `key` picks the shade (nuggets are browner than onion rings). */
const batterMat = (key: string, base: string, color: number) => {
  const t = blotchTex(key + "Tex", base, ["#a9651a", "#eab04a", "#8f5212", "#f6c868"], 1500, 0.8, 3.2, 0.7);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return M(key, { map: t, bumpMap: t, bumpScale: 1.6, color, roughness: 0.86, emissive: 0x5a2f00, emissiveIntensity: 0.14 });
};
/** Chicken nugget: a lumpy flat pebble. kind 0 = oval, 1 = boot, 2 = bell, 3 = bone. About 0.4 * s long. */
function nuggetGeo(kind: number, seed: number, s = 1) {
  return warp(new THREE.SphereGeometry(1, 30, 20), (p) => {
    p.multiplyScalar(1 + 0.07 * wob(p.x, p.y, p.z, 4.3, seed) + 0.045 * wob(p.x, p.y, p.z, 9, seed * 1.9) + 0.02 * wob(p.x, p.y, p.z, 19, seed * 0.7));
    if (kind === 1) p.z += 0.6 * sstep(0.1, 1, p.x) - 0.12;            // boot: the toe kicks out to one side
    else if (kind === 2) p.z *= 0.7 + 0.45 * sstep(-1, 1, p.x);        // bell: narrow at one end
    else if (kind === 3) p.z *= 1 - 0.32 * Math.exp(-((p.x * 2.2) ** 2)); // bone: pinched in the middle
    p.set(p.x * 0.2 * s, Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.7) * 0.085 * s, p.z * 0.14 * s);
  });
}
/** Battered onion ring lying flat: a craggy, slightly out-of-round hoop. */
function ringGeo(R: number, r: number, seed: number) {
  const geo = new THREE.TorusGeometry(R, r, 14, 64); geo.rotateX(Math.PI / 2);
  const c = new THREE.Vector3();
  return warp(geo, (p) => {
    const a = Math.atan2(p.z, p.x), RR = R * (1 + 0.05 * Math.sin(2 * a + seed) + 0.03 * Math.sin(5 * a + seed * 2));
    c.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    const k = 1 + 0.26 * wob(p.x, p.y, p.z, 19, seed) + 0.14 * wob(p.x, p.y, p.z, 41, seed * 1.7);
    p.sub(c).multiplyScalar(k); p.y *= 0.82;
    p.x += Math.cos(a) * RR; p.z += Math.sin(a) * RR;
  });
}
/** Red paper fry scoop: a rounded sleeve that widens upward, tall at the back and scooped low at the front. Open top. */
function cartonGeo() {
  const rows = 12, seg = 80, pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const t = i / rows, a = (j / seg) * TAU, cx = Math.cos(a), sz = Math.sin(a);
    const k = Math.pow(Math.pow(Math.abs(cx), 4) + Math.pow(Math.abs(sz), 4), -0.25); // rounded rectangle
    const top = 0.66 - 0.2 * sstep(-0.3, 0.85, sz);
    pos.push(cx * k * (0.2 + 0.12 * t), t * top, sz * k * (0.105 + 0.075 * t)); uv.push(j / seg, t);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return smooth(geo);
}
/**
 * Hard taco shell: a round tortilla of radius R folded into a U along x. The fold sits on the plate, both flaps
 * lean outward by `lean` and end in an arc that is highest in the middle. Has real thickness `th`.
 */
function shellGeo(R: number, rb: number, lean: number, th: number) {
  const N = 30, Mx = 44, W = Mx + 1, phi0 = Math.PI / 2 - lean, arc = rb * phi0;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= Mx; j++) {
    const u = (j / Mx) * Math.PI, x = -R * Math.cos(u), q = (2 * i / N - 1) * R * Math.sin(u) * (1 + 0.02 * Math.sin(u * 9)), a = Math.abs(q);
    let y: number, z: number;
    if (a < arc) { z = rb * Math.sin(a / rb); y = rb * (1 - Math.cos(a / rb)); }
    else { z = rb * Math.sin(phi0) + (a - arc) * Math.cos(phi0); y = rb * (1 - Math.cos(phi0)) + (a - arc) * Math.sin(phi0); }
    pos.push(x, y, Math.sign(q) * z); uv.push(x / (2 * R) + 0.5, q / (2 * R) + 0.5);
  }
  const quads = (o: number, flip: boolean) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < Mx; j++) {
      const a = o + i * W + j, b = a + W;
      if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  const outer = new THREE.BufferGeometry();
  outer.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  quads(0, false); outer.setIndex(idx.slice()); outer.computeVertexNormals();
  const n = outer.attributes.normal as THREE.BufferAttribute, count = pos.length / 3, sgn = n.getY(Math.floor(N / 2) * W + Math.floor(Mx / 2)) < 0 ? 1 : -1; // inward = up at the fold
  for (let k = 0; k < count; k++) {
    const j = k % W, d = j === 0 || j === Mx ? 0 : th * sgn;
    pos.push(pos[k * 3] + n.getX(k) * d, pos[k * 3 + 1] + n.getY(k) * d, pos[k * 3 + 2] + n.getZ(k) * d); uv.push(uv[k * 2], uv[k * 2 + 1]);
  }
  quads(count, true);
  for (const i of [0, N]) for (let j = 0; j < Mx; j++) { const a = i * W + j, b = a + count; idx.push(a, a + 1, b, b, a + 1, b + 1); } // the rim
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return smooth(geo);
}

export const fastfood: Record<string, Builder> = {
  // Classic cheeseburger: seeded bun, frilly lettuce, tomato, a cheese slice melting over a hand-pressed patty.
  burger(g) {
    const R = 0.45;
    add(g, bunBottomGeo(R, 0.15), bunMat());
    add(g, pattyGeo(R + 0.02, 0.13, 1.7), pattyMat(), 0, 0.14, 0);
    add(g, cheeseGeo(0.4, R + 0.04, 0.11), cheeseMat(), 0, 0.282, 0).rotation.y = 0.55;
    add(g, tomatoGeo(3, 0.28, 0.2, 0.5), tomatoMat(), 0, 0.29, 0);
    add(g, lettuceGeo(0.2, R + 0.085, 9, 0.028, 2.1), lettuceMat(), 0, 0.345, 0);
    bunTop(g, R + 0.01, 0.33, 0.35, 44, 5, 0.08);
  },
  // Fries in a red paper scoop: a crowd of golden sticks fanning out of the top, every one a different length and lean.
  fries(g) {
    const paper = canvasTex("fastfoodCartonTex", 512, 128, (c, w, h) => {
      c.fillStyle = "#d91c1c"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff3d6"; for (let i = 0; i < 16; i++) c.fillRect(i * 32 + 13, 0, 6, h);
      c.fillStyle = "#ffcf2e"; c.fillRect(0, h - 12, w, 12);
    });
    add(g, cartonGeo(), M("fastfoodCarton", { map: paper, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: paper, emissiveIntensity: 0.16 }));
    const fill = add(g, new THREE.CircleGeometry(1, 32), mat("fastfoodFryShade", 0xc98a1e, 0.8), 0, 0.42, 0);
    fill.rotation.x = -Math.PI / 2; fill.scale.set(0.28, 0.15, 1);
    const rnd = rng(11), col = ramp([[0, 0xdf9a1e], [0.8, 0xeaaa26], [0.93, 0xd48c1c], [1, 0xb06c12]]), sticks: THREE.BufferGeometry[] = [], q = new THREE.Quaternion();
    for (let i = 0; i < 38; i++) {
      const u = (rnd() * 2 - 1) * 0.92, v = (rnd() * 2 - 1) * 0.92, w = 0.044 + rnd() * 0.012, L = 0.6 + rnd() * 0.24 - 0.13 * v, bend = (rnd() - 0.5) * 0.14;
      const geo = new THREE.BoxGeometry(w, L, w * (0.85 + rnd() * 0.3), 1, 6, 1);
      geo.translate(0, L / 2, 0); geo.rotateY(rnd() * 3);
      warp(geo, (p) => { p.x += bend * (p.y / L) ** 2 * L; });
      tint(geo, (p) => col(p.y / L));
      const d = V3(u * 0.3 + (rnd() - 0.5) * 0.1, 1, v * 0.2 - 0.03 + (rnd() - 0.5) * 0.08).normalize();
      geo.applyQuaternion(q.setFromUnitVectors(UP, d)); geo.translate(u * 0.17, 0.1, v * 0.085);
      sticks.push(geo);
    }
    add(g, mergeGeometries(sticks), M("fastfoodFry", { vertexColors: true, roughness: 0.62, emissive: 0x7a4a00, emissiveIntensity: 0.2 }));
    eyesAt(g, 0.07, [[-0.095, 0.25, 0.158, 0, -0.14, 1], [0.095, 0.25, 0.158, 0, -0.14, 1]]);
  },
  // Hot dog rolled a little toward the viewer: a glossy sausage tucked into a soft split bun, poking out of both ends,
  // with a zigzag of mustard along the top.
  hotdog(g) {
    const roll = sub(g); roll.rotation.x = 0.66;
    const bun = ramp([[0, 0xf3dcaa], [0.55, 0xd9953c], [1, 0xbf7224]]);
    for (const s of [-1, 1]) { // the two halves of the split bun, opened like a V; pale on the cut faces, baked brown outside
      const geo = new THREE.CapsuleGeometry(0.16, 0.72, 10, 28); geo.rotateZ(Math.PI / 2); geo.scale(1, 1, 0.84);
      geo.rotateX(s * 0.3); geo.translate(0, 0, s * 0.125);
      add(roll, tint(geo, (p) => bun(sstep(-0.02, 0.1, s * p.z - Math.max(0, p.y) * 0.35) * (0.8 + 0.2 * sstep(-0.16, 0.1, p.y)))), bunMat());
    }
    const cy = (x: number) => 0.115 + 0.05 * (x / 0.6) ** 2; // the sausage curls up a little at the ends
    const meat = ramp([[0, 0xd4552f], [0.75, 0xc64425], [1, 0x8e2a12]]);
    add(roll, tint(rope([-0.6, -0.33, 0, 0.33, 0.6].map((x) => [x, cy(x), 0]), 0.096, 64, 16), (p) => meat(Math.abs(p.x) / 0.6)),
      M("fastfoodSausage", { vertexColors: true, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0x7a1c08, emissiveIntensity: 0.2 }, Phys));
    const zig: number[][] = [];
    for (let i = 0; i <= 14; i++) { const x = -0.45 + (i / 14) * 0.9, z = i === 0 || i === 14 ? 0 : (i % 2 ? 0.055 : -0.055); zig.push([x, cy(x) + Math.sqrt(0.096 ** 2 - z * z) + 0.012, z]); }
    add(roll, rope(zig, 0.023, 140, 8), gloss("fastfoodMustard", 0xffd21c, 0.25, { emissive: 0xd99a00, emissiveIntensity: 0.25 }));
    let low = 0; // rest it on the plate: lowest vertex once rolled
    for (const o of roll.children) { const pos = (o as THREE.Mesh).geometry.attributes.position; for (let i = 0; i < pos.count; i++) low = Math.min(low, pos.getY(i) * Math.cos(0.66) - pos.getZ(i) * Math.sin(0.66)); }
    roll.position.y = -low;
    eyesAt(roll, 0.07, [[-0.105, 0.085, 0.243, 0, 0.6, 0.8], [0.105, 0.085, 0.243, 0, 0.6, 0.8]]);
  },
  // Pepperoni pizza slice standing on its thick crust and leaning back, so the whole cheesy face shows:
  // sauce peeking out under blistered cheese, four cupped pepperoni, a puffy baked crust along the bottom.
  pizza(g) {
    const L = 0.95, A = Math.atan(0.43 / 0.95), sag = 0.03, lean = 0.3;
    const turn = sub(g, 0, 0, -0.22), stand = sub(turn, 0, 0.89, 0), s = sub(stand);
    turn.rotation.y = -0.2; turn.scale.setScalar(1.1); stand.rotation.x = Math.PI / 2 - lean; s.rotation.y = Math.PI; // s: slice lying flat, tip at z = 0, crust at z = -L
    /** Wedge lying flat: tip at z = 0, gently curved back edge `len` away, both cut sides moved in by `inset`. */
    const wedge = (len: number, inset: number, depth: number, bevel: number, wobble = 0) => {
      const tip = inset / Math.sin(A), A2 = A - Math.asin(inset / len), w = (len - sag) * Math.tan(A2), pts: THREE.Vector2[] = [V2(0, tip)];
      for (let i = 1; i <= 8; i++) { const t = i / 9; pts.push(V2(-w * t - wobble * Math.sin(i * 2.3), tip + (len - sag - tip) * t)); }
      for (let i = 0; i <= 18; i++) { const x = -w + (i / 18) * 2 * w; pts.push(V2(x, len - sag * (x / w) ** 2 - wobble * (0.5 + 0.5 * Math.sin(i * 1.9)))); }
      for (let i = 8; i >= 1; i--) { const t = i / 9; pts.push(V2(w * t + wobble * Math.sin(i * 3.1 + 1), tip + (len - sag - tip) * t)); }
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, bevel, 0);
      return geo;
    };
    add(s, wedge(L - 0.07, 0.012, 0.09, 0.012), mat("fastfoodDough", 0xdfae5e, 0.8));
    add(s, wedge(L - 0.15, 0.022, 0.014, 0), mat("fastfoodPizzaSauce", 0xc4260f, 0.45), 0, 0.112, 0);
    const melt = blotchTex("fastfoodPizzaCheeseTex", "#f0a01a", ["#ffcc50", "#fbb830", "#e07e1c", "#ffdf80", "#5d7a1c"], 420, 1.2, 9, 0.6);
    melt.wrapS = melt.wrapT = THREE.RepeatWrapping;
    add(s, wedge(L - 0.175, 0.045, 0.022, 0.01, 0.012), M("fastfoodPizzaCheese", { map: melt, roughness: 0.58, clearcoat: 0.2, clearcoatRoughness: 0.5, envMapIntensity: 0.45, emissive: 0xff9a00, emissiveIntensity: 0.06 }, Phys), 0, 0.12, 0);
    // crust: a lumpy roll along the back edge, browner where it faced the oven
    const W = (L - 0.1) * Math.tan(A) - 0.02, crustPts: number[][] = [];
    for (let i = 0; i <= 10; i++) { const x = (i / 10 * 2 - 1) * W; crustPts.push([x, 0.1, -(L - 0.1 - sag * (x / W) ** 2)]); }
    const bake = ramp([[0, 0xe2b162], [0.45, 0xd48c34], [0.8, 0xbf7424], [1, 0xa65c18]]);
    const crust = warp(rope(crustPts, 0.1, 60, 14), (p) => { const k = 0.07 * wob(p.x, p.y, p.z, 17, 2) + 0.04 * wob(p.x, p.y, p.z, 37, 5); p.y += (p.y - 0.1) * k; p.z *= 1 + k * 0.1; });
    add(s, tint(crust, (p) => bake(p.y / 0.2)), bunMat());
    // pepperoni, each one a little tilted
    const pep = blotchTex("fastfoodPepperoniTex", "#a01c12", ["#7c140c", "#bf3322", "#680f08", "#dc8a74"], 260, 1.5, 6, 0.7);
    const pepMat = M("fastfoodPepperoni", { map: pep, roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 0.4, emissive: 0x7a0c04, emissiveIntensity: 0.12 }, Phys);
    for (const [x, v, r, rx, rz] of [[0.0, 0.29, 0.072, 0.05, -0.04], [-0.2, 0.675, 0.08, -0.06, 0.05], [0.2, 0.685, 0.076, 0.04, 0.07], [0.0, 0.71, 0.08, -0.04, -0.05]]) {
      add(s, discGeo(r, 0.026), pepMat, x, 0.147, -v).rotation.set(rx, v * 9, rz);
    }
    eyesAt(s, 0.08, [[-0.088, 0.166, -0.485, 0, 1, 0], [0.088, 0.166, -0.485, 0, 1, 0]]);
  },
  // A pile of golden nuggets in the four classic shapes, with a little tub of ketchup for dipping.
  nuggets(g) {
    const m = batterMat("fastfoodNugget", "#bd7620", 0xffffff), pile = sub(g, -0.07, 0, -0.04);
    const put = (kind: number, seed: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1) => add(pile, nuggetGeo(kind, seed, s), m, x, y, z).rotation.set(rx, ry, rz);
    put(1, 1.3, -0.27, 0.1, 0.12, 0, 0.4, 0, 1.2);
    put(2, 2.9, 0.2, 0.1, 0.06, 0, -0.9, 0, 1.25);
    put(0, 4.1, -0.02, 0.1, -0.27, 0, 1.5, 0, 1.2);
    put(3, 5.6, -0.11, 0.25, -0.04, 0.12, 2.2, 0.22, 1.2);
    put(0, 7.2, 0.15, 0.26, -0.15, -0.28, 0.5, -0.12, 1.15);
    put(1, 8.8, 0.0, 0.41, -0.06, 0.3, -0.25, 0.06, 1.25);
    const cup = sub(g, 0.36, 0, 0.36);
    add(cup, flute(new THREE.LatheGeometry([[0, 0], [0.098, 0], [0.104, 0.012], [0.136, 0.1], [0.142, 0.108], [0.132, 0.108], [0.126, 0.094], [0, 0.094]].map(([x, y]) => V2(x, y)), 48), 24, 0.018), gloss("fastfoodDipCup", 0xf6f3ec, 0.3));
    S(cup, 0.127, gloss("fastfoodKetchup", 0xd0201a, 0.15, { emissive: 0xa01008, emissiveIntensity: 0.25 }), 0, 0.094, 0, 1, 0.13, 1);
    eyesAt(pile, 0.075, [[-0.09, 0.482, 0.066, 0, 0.62, 0.78], [0.09, 0.478, 0.066, 0, 0.62, 0.78]]);
  },
  // Crunchy taco standing on its fold: corn shell packed with beef, lettuce, cheese shreds and tomato, sour cream on top.
  taco(g) {
    const R = 0.52, rb = 0.08, lean = 0.3, t = sub(g); t.rotation.y = -0.32;
    const corn = canvasTex("fastfoodTacoTex", 256, 256, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.5);
      gr.addColorStop(0, "#f4bd3a"); gr.addColorStop(0.7, "#eeab2c"); gr.addColorStop(1, "#cf8420");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.25 + Math.random() * 0.4; c.fillStyle = ["#fbd66a", "#d18a22", "#b06a16"][i % 3]; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 2.2, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    });
    add(t, shellGeo(R, rb, lean, 0.016), M("fastfoodTacoShell", { map: corn, bumpMap: corn, bumpScale: 1, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x6a3a00, emissiveIntensity: 0.25 }));
    S(t, 1, pattyMat(), 0, 0.2, 0, 0.44, 0.19, 0.105, 28, 18);
    const top = (x: number) => 0.2 + 0.19 * Math.sqrt(Math.max(0, 1 - (x / 0.44) ** 2)); // top of the beef along the taco
    const rnd = rng(31), leaves: THREE.BufferGeometry[] = [], shreds: THREE.BufferGeometry[] = [], cubes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) { const x = -0.38 + (i / 15) * 0.76 + (rnd() - 0.5) * 0.04; leaves.push(place(chipGeo(0.075 + rnd() * 0.03, 0.035, i + 3), x, top(x) + 0.015 + rnd() * 0.03, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 1.2, rnd() * 6, (rnd() - 0.5) * 1.2)); }
    for (let i = 0; i < 26; i++) { const x = (rnd() * 2 - 1) * 0.38; shreds.push(place(new THREE.BoxGeometry(0.11 + rnd() * 0.05, 0.014, 0.014), x, top(x) + 0.04 + rnd() * 0.035, (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.9, rnd() * 6, (rnd() - 0.5) * 0.9)); }
    for (let i = 0; i < 9; i++) { const x = -0.34 + (i / 8) * 0.68 + (rnd() - 0.5) * 0.05; cubes.push(place(new THREE.BoxGeometry(0.058, 0.05, 0.058), x, top(x) + 0.045 + rnd() * 0.02, (rnd() - 0.5) * 0.15, rnd() * 3, rnd() * 3, rnd() * 3)); }
    add(t, mergeGeometries(leaves), M("fastfoodTacoLettuce", { color: 0x46ac1c, roughness: 0.85, envMapIntensity: 0.35, side: THREE.DoubleSide, emissive: 0x2f7a08, emissiveIntensity: 0.12 }));
    add(t, smooth(mergeGeometries(shreds)), cheeseMat());
    add(t, smooth(mergeGeometries(cubes)), tomatoMat());
    S(t, 0.055, mat("fastfoodSourCream", 0xfbf7ee, 0.35), 0.03, top(0) + 0.055, 0.01, 1.2, 0.6, 0.95, 16, 12);
    eyesAt(t, 0.07, [[-0.1, 0.23, 0.14, 0, -0.29, 0.96], [0.1, 0.23, 0.14, 0, -0.29, 0.96]]);
  },
  // Onion rings: a crooked stack of craggy golden hoops with one more leaning against it.
  onionrings(g) {
    const m = batterMat("fastfoodRing", "#c9801c", 0xffffff), pile = sub(g, -0.12, 0, 0);
    const put = (R: number, seed: number, x: number, y: number, z: number, rx: number, rz: number) => add(pile, ringGeo(R, 0.068, seed), m, x, y, z).rotation.set(rx, seed, rz);
    put(0.27, 1.2, 0.0, 0.056, 0.0, 0, 0);
    put(0.22, 2.7, 0.04, 0.16, -0.03, 0.05, -0.04);
    put(0.25, 4.4, -0.03, 0.264, 0.02, -0.06, 0.05);
    put(0.19, 6.1, 0.03, 0.368, -0.015, 0.07, 0.1);
    add(pile, ringGeo(0.19, 0.062, 7.7), m, 0.435, 0.228, 0.05).rotation.set(0.12, 0, -1.15);
    eyesAt(pile, 0.07, [[-0.115, 0.264, 0.33, 0, 0.1, 1], [0.055, 0.264, 0.335, 0, 0.1, 1]]);
  },
  // Red squeeze bottle of ketchup with a pointed nozzle and a tomato on the label.
  ketchup(g) {
    const red = gloss("fastfoodBottle", 0xd3201a, 0.22, { emissive: 0xa00c06, emissiveIntensity: 0.22 });
    const k = 1.14, prof = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x * k, y)), 48);
    add(g, prof([[0, 0], [0.165, 0], [0.195, 0.025], [0.203, 0.1], [0.198, 0.33], [0.203, 0.52], [0.192, 0.64], [0.15, 0.74], [0.09, 0.8], [0.078, 0.84], [0, 0.84]]), red);
    add(g, prof([[0.098, 0.82], [0.102, 0.835], [0.102, 0.885], [0.09, 0.9], [0.03, 1.1], [0.022, 1.125], [0.012, 1.135], [0, 1.137]]), gloss("fastfoodBottleCap", 0xb5140f, 0.25));
    const label = canvasTex("fastfoodKetchupLabel", 512, 256, (c, w, h) => {
      c.fillStyle = "#fff4dc"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1f8a3a"; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
      c.fillStyle = "#e3261c"; c.beginPath(); c.ellipse(w / 2, 96, 64, 56, 0, 0, 7); c.fill();
      c.fillStyle = "#ff8a76"; c.beginPath(); c.ellipse(w / 2 - 26, 76, 15, 9, -0.5, 0, 7); c.fill();
      c.fillStyle = "#2c9c3f"; c.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 30, a = (i / 10) * TAU - Math.PI / 2; c.lineTo(w / 2 + Math.cos(a) * r, 44 + Math.sin(a) * r * 0.6); }
      c.fill();
      c.fillStyle = "#c81e16"; c.font = "bold 62px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("KETCHUP", w / 2, 200);
    });
    add(g, new THREE.CylinderGeometry(0.204 * k, 0.204 * k, 0.25, 40, 1, true, -1.0, 2.0), M("fastfoodKetchupLabelMat", { map: label, roughness: 0.55, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 0.12 }), 0, 0.245, 0);
    eyesAt(g, 0.07, [[-0.085, 0.5, 0.213, -0.3, 0, 0.95], [0.085, 0.5, 0.213, 0.3, 0, 0.95]]);
  },
  // Big paper cup of cola: blue cup with white bubbles and two plain bands (no wave: keep it brand-neutral), a snap-on lid and a striped bendy straw.
  sodacup(g) {
    const wrap = canvasTex("fastfoodCupTex2", 512, 256, (c, w, h) => {
      c.fillStyle = "#1f6fd0"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff"; c.fillRect(0, h * 0.7, w, h * 0.1);
      c.fillStyle = "#ffd23f"; c.fillRect(0, h * 0.82, w, h * 0.04);
      c.fillStyle = "#ffffff";
      for (let i = 0; i < 46; i++) { c.globalAlpha = 0.55 + Math.random() * 0.4; c.beginPath(); c.arc(Math.random() * w, h * (0.08 + Math.random() * 0.5), 3 + Math.random() * 9, 0, 7); c.fill(); }
      c.globalAlpha = 1; c.fillStyle = "#ffd23f"; c.fillRect(0, 0, w, 12); c.fillRect(0, h - 16, w, 16);
    });
    add(g, new THREE.CylinderGeometry(0.3, 0.205, 0.75, 56, 1, false, Math.PI), M("fastfoodCup", { map: wrap, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: wrap, emissiveIntensity: 0.14 }, Phys), 0, 0.375, 0);
    add(g, new THREE.LatheGeometry([[0, 0.8], [0.19, 0.8], [0.225, 0.778], [0.287, 0.778], [0.312, 0.768], [0.32, 0.745], [0.32, 0.715], [0.3, 0.715]].map(([x, y]) => V2(x, y)), 56), gloss("fastfoodLid", 0xf3f6fa, 0.25, { side: THREE.DoubleSide }));
    const stripes = canvasTex("fastfoodStrawTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#fffaf2"; c.fillRect(0, 0, w, h); c.fillStyle = "#e3142a";
      for (const o of [-w, 0, w]) { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + 30, 0); c.lineTo(o + 30 + w, h); c.lineTo(o + w, h); c.closePath(); c.fill(); }
    });
    stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.repeat.set(9, 1);
    add(g, rope([[0.06, 0.74, 0.03], [0.075, 0.9, 0.028], [0.09, 1.04, 0.026], [0.13, 1.115, 0.024], [0.21, 1.15, 0.02], [0.3, 1.16, 0.016]], 0.025, 72, 12), M("fastfoodStraw", { map: stripes, roughness: 0.3, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: 0.14 }));
    eyesAt(g, 0.075, [[-0.095, 0.44, 0.247, -0.3, -0.12, 0.95], [0.095, 0.44, 0.247, 0.3, -0.12, 0.95]]);
  },
  // The finale: a teetering triple cheeseburger with bacon, pickles, tomato and two frills of lettuce, pinned with a flag pick.
  megaburger(g) {
    const R = 0.5, b = sub(g); b.scale.setScalar(0.95);
    add(b, bunBottomGeo(R, 0.16), bunMat());
    add(b, lettuceGeo(0.25, R + 0.1, 10, 0.03, 0.7), lettuceMat(), 0, 0.165, 0);
    add(b, pattyGeo(R + 0.02, 0.13, 0.4), pattyMat(), 0.01, 0.16, 0);
    add(b, cheeseGeo(0.445, R + 0.045, 0.11), cheeseMat(), 0.01, 0.302, 0).rotation.y = 0.3;
    add(b, tomatoGeo(4, 0.31, 0.21, 0.2), tomatoMat(), 0, 0.31, 0);
    add(b, pattyGeo(R + 0.015, 0.13, 3.1), pattyMat(), -0.025, 0.352, 0.01).rotation.y = 1;
    add(b, cheeseGeo(0.445, R + 0.04, 0.11), cheeseMat(), -0.025, 0.494, 0.01).rotation.y = 1.15;
    const fat = canvasTex("fastfoodBaconTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#a02d18"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#f0c3a2"; c.fillRect(0, 12, w, 9); c.fillRect(0, 40, w, 7);
      c.fillStyle = "#74200f"; c.fillRect(0, 28, w, 5); c.fillRect(0, 56, w, 4);
    });
    const bacon = [0.35, 2.3, 4.2].map((a, i) => {
      const geo = warp(new THREE.BoxGeometry(0.56, 0.014, 0.12, 28, 1, 2), (p) => { p.y += 0.016 * Math.sin(p.x * 38 + i * 2) - Math.max(0, p.x - 0.2) ** 2; p.z += 0.012 * Math.sin(p.x * 17 + i); });
      return place(geo, Math.cos(a) * 0.33, 0.016, -Math.sin(a) * 0.33, 0, a, 0);
    });
    add(b, mergeGeometries(bacon), M("fastfoodBacon", { map: fat, roughness: 0.4, clearcoat: 0.5, emissive: 0x5a1206, emissiveIntensity: 0.2 }, Phys), -0.02, 0.506, 0);
    add(b, pattyGeo(R + 0.02, 0.13, 5.2), pattyMat(), 0.02, 0.535, -0.01).rotation.y = 2.2;
    add(b, cheeseGeo(0.445, R + 0.045, 0.11), cheeseMat(), 0.02, 0.677, -0.01).rotation.y = 0.75;
    const pickles = [0.9, 2.0, 3.3, 4.5, 5.6].map((a, i) => place(flute(discGeo(0.1, 0.03, 42), 14, 0.035), Math.cos(a) * 0.41, (i % 2) * 0.012, Math.sin(a) * 0.41, 0, a, 0));
    add(b, mergeGeometries(pickles), gloss("fastfoodPickle", 0x86a81c, 0.3, { emissive: 0x3a5200, emissiveIntensity: 0.25 }), 0.02, 0.688, -0.01);
    add(b, lettuceGeo(0.25, R + 0.09, 11, 0.028, 4.4), lettuceMat(), 0.01, 0.74, 0);
    const top = bunTop(b, R + 0.01, 0.37, 0.745, 60, 9, 0.1);
    top.rotation.set(0.03, 0, -0.05);
    C(top, 0.011, 0.011, 0.24, mat("fastfoodPick", 0xd9a55c, 0.6), 0.05, 0.44, -0.02, 8);
    const flag = new THREE.Shape([V2(0, 0), V2(0.15, -0.055), V2(0, -0.11)]);
    add(top, new THREE.ShapeGeometry(flag), M("fastfoodFlag", { color: 0xe3142a, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xa00c10, emissiveIntensity: 0.3 }), 0.058, 0.555, -0.02);
  },
};
