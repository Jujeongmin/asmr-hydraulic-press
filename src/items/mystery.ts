// Zone 19: Mystery Box. Made-up things from nowhere: space rocks, strange eggs, magic glass and glowing jelly.
import {
  THREE, M, Phys, V3, add, S, lathe, sub, mat, gold, glassShell, pillowCyl, taper, blobGeo, eggGeo, starShape, eyesAt,
  dustTex, fadeTex, canvasTex, RoundedBoxGeometry, type Builder, type G,
} from "./kit";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------- local helpers ----------
type V = [number, number, number];
const Z = V3(0, 0, 1);
/** Seeded random numbers, so a texture and the shape under it agree and every spawn looks the same. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** n random directions on the unit sphere. */
function dirs(n: number, seed: number): V[] {
  const r = rng(seed), out: V[] = [];
  for (let i = 0; i < n; i++) { const y = r() * 2 - 1, a = r() * 6.2832, k = Math.sqrt(1 - y * y); out.push([Math.cos(a) * k, y, Math.sin(a) * k]); }
  return out;
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Smooth lumps over a sphere: direction in, roughly -1..1 out. */
const lump = (x: number, y: number, z: number, p: number) =>
  0.5 * Math.sin(x * 2.3 + p) * Math.cos(y * 1.9 + p * 1.3) + 0.35 * Math.sin(z * 2.7 + x * 1.2 + p * 0.7)
  + 0.22 * Math.sin(x * 4.6 + y * 3.9 + p * 2) * Math.cos(z * 5.1 + p) + 0.1 * Math.sin(y * 8.3 + z * 7.1 + p * 3);
/** Per-pixel grain for textures (0..1). */
const grain = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Cracked plates on a sphere: `edge` is 0 on a crack and grows toward the middle of a plate; `id` is the plate. */
function plates(seeds: V[], x: number, y: number, z: number) {
  let d1 = 9, d2 = 9, id = 0;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i], d = (x - s[0]) ** 2 + (y - s[1]) ** 2 + (z - s[2]) ** 2;
    if (d < d1) { d2 = d1; d1 = d; id = i; } else if (d < d2) d2 = d;
  }
  return { edge: Math.sqrt(d2) - Math.sqrt(d1), id };
}
/** Texture painted per direction on a sphere (matches the UVs of ballGeo), so patterns wrap with no seam or pinching. */
function sphereTex(key: string, w: number, h: number, fn: (x: number, y: number, z: number) => number[]) {
  return canvasTex(key, w, h, (c) => {
    const img = c.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const th = ((py + 0.5) / h) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let px = 0; px < w; px++) {
        const ph = ((px + 0.5) / w) * Math.PI * 2, col = fn(-Math.cos(ph) * st, ct, Math.sin(ph) * st), i = (py * w + px) * 4;
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
}
/** A sphere grid has doubled vertices along its seam and at its poles: give them one shared normal so no line shows. */
function weld(geo: THREE.BufferGeometry, ws: number, hs: number, top = true, bottom = true) {
  const n = geo.attributes.normal as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let iy = 0; iy <= hs; iy++) {
    const a = iy * (ws + 1), pole = (iy === 0 && top) || (iy === hs && bottom);
    const ids = pole ? Array.from({ length: ws + 1 }, (_, k) => a + k) : [a, a + ws];
    v.set(0, 0, 0);
    for (const i of ids) { v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); }
    v.normalize();
    for (const i of ids) n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}
/** Sphere whose every point is moved by `place` (unit direction in, position out). Its lowest `flat` is pressed flat onto y = 0. */
function ballGeo(ws: number, hs: number, place: (x: number, y: number, z: number) => V, flat = 0) {
  const geo = new THREE.SphereGeometry(1, ws, hs), pos = geo.attributes.position as THREE.BufferAttribute;
  let min = 1e9;
  for (let i = 0; i < pos.count; i++) { const p = place(pos.getX(i), pos.getY(i), pos.getZ(i)); pos.setXYZ(i, p[0], p[1], p[2]); min = Math.min(min, p[1]); }
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(pos.getY(i), min + flat) - min - flat);
  pos.needsUpdate = true; geo.computeVertexNormals(); weld(geo, ws, hs);
  return geo;
}
/** Point on an egg (radius r, round below, 1.35x longer above, bottom at y = 0) in direction (x, y, z), pushed out by k. */
const eggPoint = (r: number, x: number, y: number, z: number, k = 1): V => [x * r * k, r + (y > 0 ? y * 1.35 : y) * r * k, z * r * k];
/** Googly-eye spots on the front of such an egg: at height y, `gap` either side of the middle, lifted `out` off the shell. */
function eggEyes(g: G, r: number, y: number, gap: number, er: number, out = 0) {
  const ky = y > r ? 1.35 : 1, sy = (y - r) / (ky * r), rad = r * Math.sqrt(Math.max(0, 1 - sy * sy));
  eyesAt(g, er, [-1, 1].map((s) => {
    const x = s * gap, z = Math.sqrt(Math.max(0, rad * rad - gap * gap)), n = V3(x, (y - r) / (ky * ky), z).normalize();
    return [x + n.x * out, y + n.y * out, z + n.z * out, n.x, n.y, n.z];
  }));
}
/** Painted-on shine: a small white streak lying on a round surface (centre c, radius R) in direction d. */
function glint(g: G, c: V, R: number, d: V, size: number, roll = 0.6) {
  const n = V3(d[0], d[1], d[2]).normalize();
  const m = S(g, size, M("mysteryGlint", { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.2 }),
    c[0] + n.x * R, c[1] + n.y * R, c[2] + n.z * R, 1.7, 0.7, 0.1, 12, 8);
  m.quaternion.setFromUnitVectors(Z, n); m.rotateZ(roll); m.castShadow = false;
  return m;
}
/** Goo poured over the top of an egg: hugs the shell and runs down in drips. drip(phi) = how far down (radians from the top). */
function gooCap(r: number, drip: (phi: number) => number, rows = 20, seg = 72) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const phi = (j / seg) * Math.PI * 2, t = i / rows, th = t * drip(phi);
    const thick = 0.034 * (1 - t ** 6) + 0.024 * Math.exp(-(((t - 0.86) / 0.1) ** 2)); // fat rounded edge, thin where it ends
    const p = eggPoint(r, Math.sin(th) * Math.cos(phi), Math.cos(th), Math.sin(th) * Math.sin(phi), 1 + thick / r);
    pos.push(p[0], p[1], p[2]);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Fat gummy star, puffed up like a pillow (no flat face to mirror the lights): rounded points, thickest in the middle.
 *  Centred on the origin, facing +z; T = half its thickness. */
function puffyStar(R: number, r: number, T: number) {
  const pts: number[][] = [];
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r : R, a = (i / 10) * Math.PI * 2 + Math.PI / 2; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const s = new THREE.Shape(), f = 0.34;
  pts.forEach((p, i) => {
    const a = pts[(i + 9) % 10], b = pts[(i + 1) % 10];
    const ax = p[0] + (a[0] - p[0]) * f, ay = p[1] + (a[1] - p[1]) * f;
    if (i) s.lineTo(ax, ay); else s.moveTo(ax, ay);
    s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) * f, p[1] + (b[1] - p[1]) * f);
  });
  s.closePath();
  const out = s.getSpacedPoints(150), n = out.length - 1, rings = 12, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings * 2; i++) { // front middle -> rim -> back middle; every ring is the outline, shrunk
    const u = (i / (rings * 2)) * Math.PI, fr = Math.pow(Math.sin(u), 0.72), z = T * Math.sign(Math.cos(u)) * Math.pow(Math.abs(Math.cos(u)), 0.7);
    for (let j = 0; j < n; j++) pos.push(out[j].x * fr, out[j].y * fr, z);
  }
  for (let i = 0; i < rings * 2; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, a1 = i * n + ((j + 1) % n), b = a + n, b1 = a1 + n;
    idx.push(a, b, a1, b, b1, a1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Moon craters: a dish with a raised lip around each centre. */
type Crater = { c: V; a: number; d: number; lim: number };
const crater = (x: number, y: number, z: number, a: number, d: number): Crater => { const l = Math.hypot(x, y, z); return { c: [x / l, y / l, z / l], a, d, lim: Math.cos(Math.min(3.1, a * 1.6)) }; };
function craterAt(cs: Crater[], x: number, y: number, z: number) {
  let dish = 0, rim = 0, dent = 0;
  for (const k of cs) {
    const dot = x * k.c[0] + y * k.c[1] + z * k.c[2];
    if (dot < k.lim) continue;
    const t = Math.acos(Math.min(1, dot)) / k.a, bowl = t < 1 ? 1 - t * t : 0, lip = Math.exp(-(((t - 1.08) / 0.17) ** 2));
    dish = Math.max(dish, bowl); rim = Math.max(rim, lip);
    dent += k.d * (0.4 * lip - bowl);
  }
  return { dish, rim: rim * (1 - dish), dent };
}
/** Six-sided quartz point growing from `p` along `dir`. */
function crystalGeo(p: THREE.Vector3, dir: THREE.Vector3, rad: number, len: number) {
  const geo = new THREE.LatheGeometry([new THREE.Vector2(rad, -0.03), new THREE.Vector2(rad * 0.88, len * 0.62), new THREE.Vector2(0.0001, len)], 6);
  geo.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir), V3(1, 1, 1)));
  return geo;
}

export const mystery: Record<string, Builder> = {
  // Grey lump of the Moon: dusty, pitted with craters (real dents, painted to match), a tiny flag planted on top.
  moonrock(g) {
    const rnd = rng(31);
    const cs: Crater[] = [
      crater(0.72, 0.4, 0.57, 0.3, 0.07), crater(-0.7, 0.5, 0.5, 0.25, 0.065), crater(-0.45, -0.38, 0.82, 0.2, 0.05), crater(0.42, -0.42, 0.8, 0.16, 0.045),
      crater(0.05, 0.9, 0.42, 0.24, 0.06), crater(-0.96, 0, 0.28, 0.2, 0.05), crater(0.97, -0.12, 0.2, 0.18, 0.05), crater(-0.2, 0.6, -0.75, 0.3, 0.06),
      crater(0.7, 0.3, -0.6, 0.25, 0.05), crater(-0.75, 0.4, -0.5, 0.2, 0.05),
    ];
    for (const c of dirs(26, 7)) cs.push(crater(c[0], c[1], c[2], 0.05 + rnd() * 0.06, 0.02));
    const tex = sphereTex("mysteryMoonTex", 512, 256, (x, y, z) => {
      const k = craterAt(cs, x, y, z), n = (grain(x, y, z) - 0.5) * 24;
      let col = mix([168, 172, 188], [116, 121, 142], smooth(0.05, 0.5, lump(x, y, z, 5.3)) * 0.7); // darker "seas"
      col = mix(col, [80, 84, 104], k.dish * 0.8);
      col = mix(col, [230, 232, 240], k.rim * 0.75);
      return [col[0] + n, col[1] + n, col[2] + n];
    });
    add(g, ballGeo(96, 64, (x, y, z) => {
      const k = 0.47 * (1 + 0.09 * lump(x, y, z, 1.7) + craterAt(cs, x, y, z).dent);
      return [x * k * 1.04, y * k * 0.8, z * k * 0.9];
    }, 0.03), M("mysteryMoon", { map: tex, roughness: 0.95 }));
    const f = sub(g, 0.15, 0.6, -0.04); f.rotation.z = -0.1;
    add(f, new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), mat("mysteryFlagPole", 0xf4f6fa, 0.4, 0.3), 0, 0.22, 0);
    S(f, 0.02, gold("mysteryFlagKnob"), 0, 0.45, 0, 1, 1, 1, 10, 8);
    const cloth = new THREE.PlaneGeometry(0.2, 0.125, 10, 1), cp = cloth.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.012 * Math.sin((cp.getX(i) + 0.1) * 30));
    cloth.computeVertexNormals();
    add(f, cloth, M("mysteryFlag", { map: canvasTex("mysteryFlagTex", 96, 60, (c, w, h) => {
      c.fillStyle = "#ff4d5e"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffffff"; c.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 8 : 19, a = (i / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
      c.fill();
    }), roughness: 0.7, side: THREE.DoubleSide }), 0.1, 0.37, 0);
  },
  // Slimy purple egg from somewhere else: glowing green warts, green goo running down it into a puddle.
  alienegg(g) {
    const R = 0.4, rnd = rng(77);
    const spots = dirs(44, 13).filter((c) => c[1] < 0.7).slice(0, 26).map((c) => ({ c, a: 0.13 + rnd() * 0.12 }));
    const spot = (x: number, y: number, z: number) => {
      let s = 0;
      for (const k of spots) { const dot = x * k.c[0] + y * k.c[1] + z * k.c[2]; if (dot > 0.96) s = Math.max(s, 1 - Math.acos(Math.min(1, dot)) / k.a); }
      return s;
    };
    const tex = sphereTex("mysteryAlienTex", 512, 256, (x, y, z) => {
      const s = spot(x, y, z);
      let col = mix([62, 26, 126], [146, 62, 224], (y + 1) / 2);
      col = mix(col, [40, 14, 90], smooth(0.25, 0.8, Math.abs(lump(x, y, z, 8.1))) * 0.5);  // darker mottling
      col = mix(col, [24, 8, 58], smooth(0, 0.14, s) * (1 - smooth(0.2, 0.34, s)));         // dark ring round each wart
      col = mix(col, [150, 255, 40], smooth(0.2, 0.36, s));
      return mix(col, [236, 255, 150], smooth(0.6, 0.95, s));
    });
    const glow = sphereTex("mysteryAlienGlow", 256, 128, (x, y, z) => { const k = smooth(0.2, 0.5, spot(x, y, z)); return [90 * k, 220 * k, 20 * k]; });
    add(g, ballGeo(72, 56, (x, y, z) => eggPoint(R, x, y, z, 1 + 0.06 * smooth(0.05, 0.7, spot(x, y, z))), 0.015),
      M("mysteryAlienShell", { map: tex, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0.9, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }, Phys));
    const goo = M("mysteryGoo", { color: 0x46d412, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x1f8a06, emissiveIntensity: 0.5, envMapIntensity: 0.45 }, Phys);
    const drip = (p: number) => 0.6 + 0.5 * Math.max(0, Math.sin(3 * p + 0.5)) ** 2 + 0.36 * Math.max(0, Math.sin(5 * p + 2)) ** 3;
    add(g, gooCap(R, drip), goo);
    for (let j = 0; j < 96; j++) { // a bead hanging at the end of every long drip
      const p = (j / 96) * Math.PI * 2, d = drip(p);
      if (d < 0.92 || d < drip(p - 0.065) || d <= drip(p + 0.065)) continue;
      const th = d * 0.98, q = eggPoint(R, Math.sin(th) * Math.cos(p), Math.cos(th), Math.sin(th) * Math.sin(p), 1.07);
      S(g, 0.04, goo, q[0], q[1], q[2], 0.9, 1.5, 0.9, 14, 10);
    }
    add(g, blobGeo(0.41, 0.05, [[3, 0.14, 0.6], [5, 0.08, 2.1], [2, 0.07, 4]]), goo);
    add(g, blobGeo(0.09, 0.045, [[3, 0.16, 0]]), goo, 0.5, 0, 0.3);
    add(g, blobGeo(0.06, 0.035, [[2, 0.2, 1]]), goo, -0.48, 0, 0.34);
    eggEyes(g, R, 0.5, 0.12, 0.09, 0.012);
  },
  // Glowing gummy star: a fat amber jelly pillow, clear in the middle so the lemon star shining inside shows through,
  // with air bubbles caught under the skin of the arms and two wet glints.
  starjelly(g) {
    const s = sub(g, 0, 0.44, 0); s.rotation.x = -0.05;
    add(s, puffyStar(0.43, 0.23, 0.13), M("mysteryStarCore", { color: 0xffdc30, emissive: 0xffc810, emissiveIntensity: 0.6, roughness: 0.4 }));
    // skin: every ring of puffyStar is the outline shrunk, so a texture read ring by ring (v = 0 in the middle, 1 at the rim)
    // gives a clear yellow star-shaped window over the core and a solid, deeper amber rim around it
    const skin = puffyStar(0.56, 0.3, 0.17), n = skin.attributes.position.count / 25, uv: number[] = [];
    for (let i = 0; i < 25; i++) {
      const v = i > 12 ? 1 : Math.pow(Math.sin((i / 24) * Math.PI), 0.72);
      for (let j = 0; j < n; j++) uv.push(0.5, v);
    }
    skin.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const skinTex = canvasTex("mysteryStarSkinTex", 8, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      for (const [o, col] of [[0, "rgba(255,198,0,0.32)"], [0.52, "rgba(255,198,0,0.32)"], [0.62, "rgba(255,186,0,0.4)"], [0.78, "rgba(255,152,0,1)"], [0.88, "rgba(255,126,0,1)"], [1, "rgba(255,118,0,1)"]] as [number, string][]) gr.addColorStop(o, col);
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    const jelly = M("mysteryStarJelly", { map: skinTex, roughness: 0.14, transparent: true, opacity: 0.9,
      clearcoat: 0.6, clearcoatRoughness: 0.1, emissive: 0xff7400, emissiveIntensity: 0.3, envMapIntensity: 0.1 }, Phys);
    add(s, skin, jelly);
    // where a straight line from the front meets the skin, and which way the skin faces there
    const probe = new THREE.Mesh(skin, jelly), ray = new THREE.Raycaster();
    const onSkin = (x: number, y: number) => {
      ray.set(V3(x, y, 1), V3(0, 0, -1));
      const h = ray.intersectObject(probe, false)[0];
      return h && h.face ? { p: h.point, n: h.face.normal.clone().normalize() } : { p: V3(x, y, 0.1), n: V3(0, 0, 1) };
    };
    const lens = (x: number, y: number, r: number, m: THREE.Material, out: number, sx = 1, sy = 1, roll = 0) => {
      const { p, n: nn } = onSkin(x, y), o = S(s, r, m, p.x + nn.x * out, p.y + nn.y * out, p.z + nn.z * out, sx, sy, 0.1, 14, 10);
      o.quaternion.setFromUnitVectors(Z, nn); o.rotateZ(roll); o.castShadow = false;
      return o;
    };
    const rim = M("mysteryStarBubbleRim", { color: 0xe07800, emissive: 0xc05a00, emissiveIntensity: 0.35, roughness: 0.3 });
    const bub = M("mysteryStarBubble", { color: 0xffdc6a, emissive: 0xffc830, emissiveIntensity: 0.55, roughness: 0.1 });
    const white = M("mysteryGlint", { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.2 });
    for (const [x, y, r] of [[0.36, 0.13, 0.04], [0.225, -0.3, 0.045], [-0.235, -0.33, 0.034], [0.06, 0.37, 0.03], [-0.42, 0.15, 0.03], [0.13, -0.19, 0.026]]) {
      lens(x, y, r * 1.22, rim, 0.0005); lens(x, y, r, bub, 0.002);
      lens(x - r * 0.32, y + r * 0.36, r * 0.3, white, 0.004);
    }
    lens(-0.07, 0.27, 0.06, white, 0.002, 1.6, 0.6, 0.45);
    lens(-0.33, 0.07, 0.03, white, 0.002, 1.4, 0.6, 0.3);
    eyesAt(s, 0.1, [[-0.115, 0.03, 0.166, -0.14, 0.04, 0.99], [0.115, 0.03, 0.166, 0.14, 0.04, 0.99]]);
  },
  // Geode: a rough grey stone with one side broken off, showing a white rind and a hollow packed with purple crystals.
  geode(g) {
    const R = 0.5, cut = 0.45, Rr = R * Math.sqrt(1 - cut * cut), tilt = 1.12, yaw = -0.5, rnd = rng(5);
    const st = Math.sin(tilt), ct = Math.cos(tilt), sy = Math.sin(yaw), cyw = Math.cos(yaw);
    // local +y looks out of the opening; the group is turned so the opening faces forward, a little up and to one side
    const s = sub(g, 0.06 + sy * st * cut * R, R - 0.02 + ct * cut * R, 0.04 + cyw * st * cut * R); s.rotation.set(tilt, yaw, 0, "YXZ");
    const wob = (x: number, z: number) => { const a = Math.atan2(z, x); return 1 + 0.04 * Math.sin(3 * a + 1) + 0.022 * Math.sin(5 * a + 2.5); };
    const bend = <T extends THREE.BufferGeometry>(geo: T) => { // the same uneven outline for every layer
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const k = wob(p.getX(i), p.getZ(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      p.needsUpdate = true; return geo;
    };
    // outside: most of a chunky, faceted stone ball (even where it meets the break)
    const ws = 28, hs = 11, th0 = Math.acos(cut);
    const shell = new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, th0, Math.PI - th0), sp = shell.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), f = Math.min(1, (cut - y) * 2.2), j = 0.13 * f; // f = 0 at the break
      const k = R * (1 + (0.13 * lump(x, y, z, 4.2) + 0.09 * (grain(x, y, z) - 0.5)) * f);
      const jx = x + (grain(y, z, x) - 0.5) * j, jz = z + (grain(z, x, y) - 0.5) * j, jy = y + (grain(x, z, y) - 0.5) * j * 0.6; // knock the neat grid about
      sp.setXYZ(i, jx * k, jy * k - cut * R, jz * k);
    }
    bend(shell).computeVertexNormals(); weld(shell, ws, hs, false, true);
    add(s, shell, M("mysteryGeodeRock", { map: dustTex("mysteryGeodeRockTex", "#8b8983", ["#65625d", "#b3afa6", "#524e49", "#a39480"], 3200), roughness: 0.95, flatShading: true }));
    // the broken face: grey crust, a thin white rind, blue and lilac agate bands, then the hollow
    const ring = (r0: number, r1: number, key: string, color: number) => {
      const geo = new THREE.RingGeometry(r0, r1, 56); geo.rotateX(-Math.PI / 2);
      add(s, bend(geo), mat(key, color, 0.5));
    };
    ring(Rr - 0.035, Rr + 0.004, "mysteryGeodeCrust", 0x6d6964); ring(Rr - 0.062, Rr - 0.035, "mysteryGeodeRind", 0xf6f2ea);
    ring(Rr - 0.092, Rr - 0.062, "mysteryGeodeBlue", 0x93aee0); ring(Rr - 0.125, Rr - 0.092, "mysteryGeodeBand", 0xc0a8f5);
    const Rc = Rr - 0.125, deep = 0.95;
    const hollow = new THREE.SphereGeometry(Rc, 40, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hollow.scale(1, deep, 1);
    add(s, bend(hollow), M("mysteryGeodeDeep", { color: 0x35106a, roughness: 0.6, emissive: 0x2a0b55, emissiveIntensity: 0.6, side: THREE.BackSide }));
    // crystals: rings of six-sided points growing from the wall toward the middle, three shades of amethyst
    const shades: THREE.BufferGeometry[][] = [[], [], []];
    [[0, 1], [0.42, 5], [0.8, 9], [1.12, 12], [1.4, 16]].forEach(([a, n], k) => {
      for (let j = 0; j < n; j++) {
        const phi = ((j + (k % 2) * 0.5 + (rnd() - 0.5) * 0.4) / n) * Math.PI * 2, w = wob(Math.cos(phi), Math.sin(phi));
        const p = V3(Math.sin(a) * Math.cos(phi) * Rc * w, -Math.cos(a) * Rc * deep, Math.sin(a) * Math.sin(phi) * Rc * w);
        const dir = V3((rnd() - 0.5) * 0.14, 0.02 + rnd() * 0.05, (rnd() - 0.5) * 0.14).sub(p).normalize();
        const len = k < 2 ? 0.2 + rnd() * 0.04 : k < 4 ? 0.14 + rnd() * 0.09 : 0.08 + rnd() * 0.05, pick = rnd() + (k - 2) * 0.22; // paler toward the rind
        shades[pick < 0.45 ? 0 : pick < 0.95 ? 1 : 2].push(crystalGeo(p, dir, 0.05 + rnd() * 0.03, len));
      }
    });
    [0x6f22d8, 0x9a4dff, 0xcfa6ff].forEach((color, i) => {
      if (shades[i].length) add(s, mergeGeometries(shades[i])!, M("mysteryAmethyst" + i, { color, roughness: 0.08, flatShading: true, clearcoat: 1, emissive: color, emissiveIntensity: 0.3 }, Phys));
    });
    eyesAt(s, 0.1, [[-0.12, 0.01, -0.03, 0, 1, 0], [0.12, 0.01, -0.03, 0, 1, 0]]); // on the cut face, in s's own frame (+y looks out of the opening)
  },
  // Lava rock: black crusted plates with the molten glow showing through every crack, and two chips that fell off.
  lavarock(g) {
    const seeds = dirs(30, 23), rnd = rng(9), lift = seeds.map(() => rnd());
    const heat = (x: number, y: number, z: number) => 0.55 + 0.45 * Math.max(-1, Math.min(1, lump(x, y, z, 2.2) * 1.4));
    const tex = sphereTex("mysteryLavaTex", 512, 256, (x, y, z) => {
      const p = plates(seeds, x, y, z), b = 34 + lift[p.id] * 26 + grain(x, y, z) * 14; // each plate a slightly different charcoal
      return mix([b * 1.06, b * 0.96, b], [130, 22, 0], (1 - smooth(0, 0.11, p.edge)) * 0.9); // scorched toward the cracks
    });
    const glow = sphereTex("mysteryLavaGlow", 512, 256, (x, y, z) => {
      const e = plates(seeds, x, y, z).edge, h = heat(x, y, z);
      return mix(mix([0, 0, 0], [255, 72, 0], (1 - smooth(0, 0.12, e)) * h), [255, 228, 96], (1 - smooth(0, 0.04, e)) * h);
    });
    const m = M("mysteryLava", { map: tex, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1.3, roughness: 0.85 });
    const rock = (r: number, ws: number, hs: number, ph: number, sx: number, sy: number, sz: number) => ballGeo(ws, hs, (x, y, z) => {
      const p = plates(seeds, x, y, z), k = r * (1 + 0.12 * lump(x, y, z, ph) + 0.035 * lift[p.id] - 0.05 * (1 - smooth(0, 0.09, p.edge)));
      return [x * k * sx, y * k * sy, z * k * sz];
    }, r * 0.07);
    add(g, rock(0.45, 96, 64, 3.1, 1.05, 0.86, 0.92), m);
    add(g, rock(0.085, 28, 18, 1.2, 1.2, 0.8, 1), m, 0.5, 0, 0.32).rotation.y = 1;
    add(g, rock(0.055, 24, 16, 5.4, 1, 0.85, 1.1), m, -0.47, 0, 0.36).rotation.y = 2.4;
  },
  // Magic potion: round glass flask two-thirds full of glowing purple brew with stars in it, cork, twine and a tag.
  magicpotion(root) {
    const g = sub(root); g.scale.setScalar(1.08);
    const cy = 0.37, R = 0.37, Ri = 0.335, fill = 0.5;
    const arc = (r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n; return [Math.max(0.0001, r * Math.cos(a)), cy + r * Math.sin(a)];
    });
    const af = Math.asin((fill - cy) / Ri);
    lathe(g, arc(Ri, -Math.PI / 2, af, 20), M("mysteryPotionBrew", { map: fadeTex("mysteryPotionFade", [[0, "#35088a"], [0.6, "#7414d6"], [1, "#a52cf2"]]),
      emissive: 0x6a14d0, emissiveIntensity: 0.45, roughness: 0.2 }), 48);
    add(g, new THREE.CircleGeometry(Ri * Math.cos(af), 40), M("mysteryPotionTop", { color: 0xc45cff, emissive: 0xa030f0, emissiveIntensity: 0.55, roughness: 0.15 }), 0, fill, 0).rotation.x = -Math.PI / 2;
    const bub = M("mysteryPotionBubble", { color: 0xf3dcff, emissive: 0xd9a6ff, emissiveIntensity: 0.5, roughness: 0.08 });
    for (const [x, z, r] of [[0.1, 0.16, 0.04], [-0.08, 0.2, 0.028], [0.2, 0.02, 0.03], [-0.17, 0.04, 0.036], [0.0, -0.08, 0.045], [-0.02, 0.1, 0.02]]) S(g, r, bub, x, fill, z, 1, 0.8, 1, 12, 8);
    const onBrew = (d: V) => V3(d[0], d[1], d[2]).normalize(); // a spot on the brew, seen through the glass
    const star = M("mysteryPotionStar", { color: 0xffe45c, emissive: 0xffc400, emissiveIntensity: 0.9, roughness: 0.4 });
    for (const [x, y, z, sz, roll] of [[0.52, -0.3, 0.8, 0.062, 0.3], [-0.55, -0.5, 0.67, 0.048, -0.4], [0.1, -0.78, 0.62, 0.04, 0.9], [-0.8, -0.05, 0.6, 0.034, 0.2], [0.85, 0.12, 0.5, 0.03, -0.2]]) {
      const n = onBrew([x, y, z]);
      const st = add(g, new THREE.ExtrudeGeometry(starShape(sz, sz * 0.45), { depth: 0.008, bevelEnabled: false }), star, n.x * Ri, cy + n.y * Ri, n.z * Ri);
      st.quaternion.setFromUnitVectors(Z, n); st.rotateZ(roll);
    }
    for (const [x, y, z, r] of [[-0.3, -0.2, 0.93, 0.02], [0.3, -0.62, 0.72, 0.016], [-0.15, -0.72, 0.68, 0.022], [0.7, -0.5, 0.5, 0.018]]) {
      const n = onBrew([x, y, z]); S(g, r, bub, n.x * Ri, cy + n.y * Ri, n.z * Ri, 1, 1, 1, 10, 8);
    }
    lathe(g, [[0, 0.002], [0.1, 0.002], ...arc(R, -1.28, 1.255, 28), [0.105, 0.77], [0.1, 0.9], [0.118, 0.935], [0.135, 0.95], [0.13, 0.965], [0.1, 0.965]],
      glassShell("mysteryFlaskGlass", 0xe6dcff, 0.16), 48);
    add(g, taper(pillowCyl(0.088, 0.18, 0.02, 0.0, 24), 1.2), M("mysteryCork", { map: dustTex("mysteryCorkTex", "#c79a62", ["#a67a45", "#e0bb86", "#8f6435"], 1200), roughness: 0.9 }), 0, 0.89, 0);
    const twine = mat("mysteryTwine", 0xe0b25a, 0.8);
    add(g, new THREE.TorusGeometry(0.109, 0.013, 8, 28), twine, 0, 0.8, 0).rotation.x = Math.PI / 2;
    const tn = V3(0.2, 0.26, 0.24).normalize();
    const tag = add(g, new RoundedBoxGeometry(0.13, 0.17, 0.012, 2, 0.005), M("mysteryTag", { map: canvasTex("mysteryTagTex", 96, 128, (c, w, h) => {
      c.fillStyle = "#f6e3b4"; c.fillRect(0, 0, w, h); c.strokeStyle = "#b98a3e"; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = "#7a2be0"; c.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 13 : 30, a = (i / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(w / 2 + Math.cos(a) * r, h * 0.58 + Math.sin(a) * r); }
      c.fill(); c.fillStyle = "#8a6a3a"; c.beginPath(); c.arc(w / 2, 18, 6, 0, 7); c.fill();
    }), roughness: 0.75 }), tn.x * (R + 0.012), cy + tn.y * (R + 0.012), tn.z * (R + 0.012));
    tag.quaternion.setFromUnitVectors(Z, tn); tag.rotateZ(-0.3);
    const end = tag.position.clone().addScaledVector(V3(0, 1, 0).applyQuaternion(tag.quaternion), 0.07), start = V3(0.07, 0.8, 0.085);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, start.clone().lerp(end, 0.5).addScaledVector(tn, 0.03), end), 8, 0.006, 6), twine);
    glint(g, [0, cy, 0], R, [-0.5, 0.5, 0.7], 0.06, 0.7);
    const en = [0.11 / R, 0.05 / R, 0.35 / R];
    eyesAt(g, 0.085, [[-0.11, cy + 0.05, 0.35, -en[0], en[1], en[2]], [0.11, cy + 0.05, 0.35, en[0], en[1], en[2]]]);
  },
  // Fortune teller's crystal ball: clear glass with a storm of blue and pink mist inside, on a small gold foot.
  crystalball(root) {
    const g = sub(root); g.scale.setScalar(1.12);
    const cy = 0.595, R = 0.4;
    lathe(g, [[0, 0], [0.33, 0], [0.345, 0.025], [0.33, 0.05], [0.24, 0.075], [0.17, 0.12], [0.15, 0.16], [0.19, 0.2], [0.27, 0.235], [0.3, 0.27], [0.3, 0.3], [0.27, 0.3], [0.2, 0.2], [0, 0.18]], gold("mysteryBallFoot"), 48);
    const gem = M("mysteryBallGem", { color: 0x9b30ff, roughness: 0.1, emissive: 0x7a1fe0, emissiveIntensity: 0.5, flatShading: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; S(g, 0.03, gem, Math.cos(a) * 0.3, 0.27, Math.sin(a) * 0.3, 1, 1, 0.8, 8, 6).rotation.y = -a + Math.PI / 2; }
    const mist = sphereTex("mysteryBallMist", 256, 128, (x, y, z) => {
      const a = Math.atan2(z, x), t = 0.5 + 0.5 * Math.sin(3 * a + 7 * y + 2.5 * Math.sin(5 * y + 2 * a));
      let col = mix(mix([26, 16, 112], [44, 96, 250], smooth(0.2, 0.65, t)), [110, 240, 255], smooth(0.72, 0.98, t));
      col = mix(col, [255, 84, 208], smooth(0.66, 1, 0.5 + 0.5 * Math.sin(2 * a - 4 * y + 1.3 + 1.5 * Math.sin(3 * a))) * 0.75);
      return grain(x, y, z) > 0.992 ? [255, 255, 255] : col;
    });
    S(g, 0.33, M("mysteryBallCore", { map: mist, emissive: 0xffffff, emissiveMap: mist, emissiveIntensity: 0.45, roughness: 0.4 }), 0, cy, 0, 1, 1, 1, 40, 28).rotation.set(0.2, 0.4, 0.25);
    S(g, R, glassShell("mysteryBallGlass", 0xcfeaff, 0.2), 0, cy, 0, 1, 1, 1, 48, 32);
    glint(g, [0, cy, 0], R, [-0.45, 0.55, 0.7], 0.075, 0.75); glint(g, [0, cy, 0], R, [-0.62, 0.3, 0.72], 0.028, 0.75);
  },
  // Rainbow cube: a wobbly jelly block in six clean colour layers, sagging a little under its own weight.
  rainbowcube(g) {
    const w = 0.8, h = 0.72;
    const geo = new RoundedBoxGeometry(w, h, w, 6, 0.15); geo.translate(0, h / 2, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / h, k = 1 + 0.1 * (1 - t) ** 2 + 0.025 * Math.sin(t * Math.PI);
      uv.setXY(i, pos.getX(i) / w + 0.5, t);                               // layers follow the height on every side; the top is one colour
      pos.setX(i, pos.getX(i) * k + 0.035 * t * t); pos.setZ(i, pos.getZ(i) * k);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    const tex = canvasTex("mysteryRainbowTex", 16, 384, (c, cw, ch) => {
      const cols = ["#8f4dff", "#2b86ff", "#22c96a", "#ffd21f", "#ff8a1a", "#ff3355"], gr = c.createLinearGradient(0, ch, 0, 0);
      cols.forEach((col, i) => { gr.addColorStop(i / 6 + 0.012, col); gr.addColorStop((i + 1) / 6 - 0.012, col); });
      c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
    });
    const cube = add(g, geo, M("mysteryRainbowJelly", { map: tex, roughness: 0.07, transparent: true, opacity: 0.92, clearcoat: 1, clearcoatRoughness: 0.04,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2, envMapIntensity: 0.45 }, Phys));
    cube.rotation.y = 0.3;
  },
  // Cloud puff: a fat little cloud with a flat bottom, blue in its shadows, with rosy cheeks.
  cloudpuff(g) {
    const tex = fadeTex("mysteryCloudFade", [[0, "#6f96ee"], [0.25, "#b4c9fb"], [0.5, "#f1f5ff"], [1, "#ffffff"]]);
    const m = M("mysteryCloud", { map: tex, roughness: 0.9, sheen: 0.6, sheenColor: 0xffffff, sheenRoughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 }, Phys);
    // [x, y, z, radius, stretch x, y, z]
    for (const [x, y, z, r, sx, sy, sz] of [
      [0, 0.3, 0, 0.34, 1.3, 0.95, 1.05], [-0.34, 0.2, 0.03, 0.23, 1.05, 1, 1], [0.36, 0.22, 0.0, 0.24, 1, 1, 1], [-0.18, 0.5, -0.03, 0.24, 1, 1, 1],
      [0.13, 0.56, 0, 0.27, 1, 1, 1], [0.37, 0.43, -0.03, 0.17, 1, 1, 1], [0, 0.34, -0.2, 0.3, 1.2, 1, 1], [-0.4, 0.38, -0.06, 0.15, 1, 1, 1],
    ]) {
      const geo = new THREE.SphereGeometry(r, 28, 20); geo.scale(sx, sy, sz); geo.translate(x, y, z);
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
      add(g, geo, m);
    }
    const nx = 0.512, ny = 0.575, nz = 2.676, nl = Math.hypot(nx, ny, nz);
    eyesAt(g, 0.085, [[-0.1, 0.36, 0.345, -nx / nl, ny / nl, nz / nl], [0.1, 0.36, 0.345, nx / nl, ny / nl, nz / nl]]);
    const blush = mat("mysteryBlush", 0xff8fb0, 0.8);
    for (const s of [-1, 1]) S(g, 0.05, blush, s * 0.25, 0.27, 0.292, 1.2, 0.65, 0.3, 12, 8).rotation.y = s * 0.6;
  },
  // Dragon egg (finale): tall egg armoured in overlapping crimson scales, molten light glowing out from under every one.
  dragonegg(g) {
    const R = 0.47, H = 2.35 * R, step = 0.115;
    add(g, eggGeo(R * 0.985), M("mysteryDragonCore", { color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 1.1, roughness: 0.5 }), 0, 0.006, 0);
    const grad = (key: string, stops: [number, string][]) => canvasTex(key, 8, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); for (const [o, col] of stops) gr.addColorStop(o, col);
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    const skin = M("mysteryDragonScale", {
      map: grad("mysteryScaleTex", [[0, "#dc2440"], [0.3, "#980f26"], [0.52, "#4c0616"], [0.66, "#ff6a1a"], [1, "#ffd040"]]),
      emissive: 0xffffff, emissiveMap: grad("mysteryScaleGlow", [[0, "#000000"], [0.5, "#000000"], [0.66, "#ff5a00"], [1, "#ffc030"]]),
      emissiveIntensity: 1.2, roughness: 0.28, metalness: 0.25, clearcoat: 0.8,
    }, Phys);
    const scale = (w: number, len: number, t: number) => { // shield shape: round shoulders above, a point below
      const s = new THREE.SphereGeometry(1, 8, 6), p = s.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), k = y < 0 ? 1 - 0.85 * Math.pow(-y, 1.6) : 1 - 0.25 * y * y;
        p.setXYZ(i, (p.getX(i) * k * w) / 2, (y * len) / 2, p.getZ(i) * t);
      }
      s.computeVertexNormals();
      return s;
    };
    const prof = (th: number) => { // the egg's outline: radius, height and outward normal at latitude th
      const k = th > 0 ? 1.35 : 1, nr = k * Math.cos(th), ny = Math.sin(th), l = Math.hypot(nr, ny);
      return { rad: R * Math.cos(th), y: R + k * R * Math.sin(th), nr: nr / l, ny: ny / l };
    };
    const parts: THREE.BufferGeometry[] = [], mtx = new THREE.Matrix4();
    let arc = 0, next = 0.09, prev = prof(Math.PI / 2), row = 0;
    for (let i = 1; i <= 400; i++) { // walk down the outline; start a ring of scales every `step`
      const th = Math.PI / 2 - (i / 400) * Math.PI, p = prof(th);
      arc += Math.hypot(p.rad - prev.rad, p.y - prev.y); prev = p;
      if (arc < next || th < -1.12) continue;
      next += step;
      const n = Math.max(5, Math.round((Math.PI * 2 * p.rad) / 0.2)), w = ((Math.PI * 2 * p.rad) / n) * 1.12, len = step * (row ? 2.05 : 1.7);
      for (let j = 0; j < n; j++) {
        const phi = ((j + (row % 2) * 0.5) / n) * Math.PI * 2 + row * 0.21, c = Math.cos(phi), s = Math.sin(phi);
        const nrm = V3(p.nr * c, p.ny, p.nr * s), up = V3(-p.ny * c, p.nr, -p.ny * s), geo = scale(w, len, 0.036);
        geo.rotateX(-0.2); geo.translate(0, -len * 0.12, 0.018);
        parts.push(geo.applyMatrix4(mtx.makeBasis(up.clone().cross(nrm), up, nrm).setPosition(p.rad * c, p.y, p.rad * s)));
      }
      row++;
    }
    add(g, mergeGeometries(parts)!, skin);
    S(g, 0.085, M("mysteryDragonCap", { color: 0xc81e36, roughness: 0.28, metalness: 0.25, clearcoat: 0.8 }, Phys), 0, H - 0.012, 0, 1, 0.5, 1, 16, 10);
    eggEyes(g, R, 0.64, 0.14, 0.1, 0.05);
  },
};
