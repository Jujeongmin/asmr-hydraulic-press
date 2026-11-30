// Zone 23: Chocolate Factory. Chocolate snaps when it is hard and oozes when it is soft.
// Milk, dark, white and ruby chocolate share four glossy materials; foil, paper cups and labels are drawn in code.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, pillowCyl, flute, planarUV,
  eyesAt, canvasTex, dustTex, coinTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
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
/** Straight round stick from a to b. */
function rod(g: G, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 10) {
  const d = b.clone().sub(a), o = C(g, r, r, d.length(), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, seg);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  return o;
}
const spin = (pts: number[][], seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// the four chocolates
const milk = () => gloss("chocoMilk", 0x6e3c1b, 0.26, { clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0x2c1305, emissiveIntensity: 0.3 });
const dark = () => gloss("chocoDark", 0x3d1f0e, 0.24, { clearcoat: 0.8, clearcoatRoughness: 0.16, emissive: 0x1c0b03, emissiveIntensity: 0.25 });
const white = () => gloss("chocoWhite", 0xf4dfb2, 0.38, { clearcoat: 0.4, emissive: 0x5c4a28, emissiveIntensity: 0.28 });
const ruby = () => gloss("chocoRuby", 0xe8517c, 0.34, { clearcoat: 0.5, emissive: 0x5c0f26, emissiveIntensity: 0.3 });
const nutM = () => mat("chocoNut", 0xdca45e, 0.7);
const goldCup = () => M("chocoCupGold", { color: 0xf2b83c, metalness: 0.62, roughness: 0.34, emissive: 0x4c2e00, emissiveIntensity: 0.55, side: THREE.DoubleSide });

/** Lumpy hand-rolled ball (keeps the ball's smooth normals so it shades soft). */
function lumpGeo(r: number, seed: number, amp = 0.05, detail = 4) {
  const geo = new THREE.IcosahedronGeometry(r, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute, a = seed * 1.7, b = seed * 2.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r, y = pos.getY(i) / r, z = pos.getZ(i) / r;
    const k = 1 + amp * Math.sin(4 * x + a) * Math.sin(4 * y + b) * Math.sin(4 * z + a * 0.6) + amp * 0.5 * Math.sin(9 * x + b) * Math.sin(10 * y + a) * Math.sin(8 * z + b);
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  return geo;
}
/** A zigzag of piped chocolate lying over the top of a ball of radius r (ball centre at the origin). */
function drizzleGeo(r: number, n: number, span = 0.8, tube = 0.012) {
  const pts: THREE.Vector3[] = [], N = n * 10;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = (t * 2 - 1) * span * 0.86, tri = Math.abs(((t * n) % 1) * 2 - 1) * 2 - 1;
    const z = tri * span * 0.78 * Math.sqrt(Math.max(0.1, 1 - (x / span) ** 2));
    pts.push(V3(x, Math.sqrt(Math.max(0.02, 1 - x * x - z * z)), z).normalize().multiplyScalar(r + tube * 0.35));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 3, tube, 6, false);
}
/** Fluted paper cup (open top, flat floor), bottom at y = 0. */
function cupGeo(rt: number, rb: number, h: number, n = 16) {
  const wall = flute(new THREE.CylinderGeometry(rt, rb, h, n * 4, 2, true), n, 0.05); wall.translate(0, h / 2, 0);
  const floor = new THREE.CircleGeometry(rb * 1.02, n * 4); floor.rotateX(-Math.PI / 2); floor.translate(0, 0.001, 0);
  return mergeGeometries([wall, floor]);
}
/** Tube whose thickness changes along it and whose cross-section is a star (piped cream). */
function piped(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, lobes: number, amp: number, tub = 140, rad = 24) {
  const geo = new THREE.TubeGeometry(curve, tub, 1, rad, false);
  const pos = geo.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (rad + 1)) / tub, j = i % (rad + 1);
    curve.getPointAt(Math.min(1, t), c);
    const k = radius(t) * (1 + amp * Math.cos((j / rad) * TAU * lobes));
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** Heart outline, `w` wide, point toward -y, centred; `k` < 1 makes it shorter than a true heart. */
function heartShape(w: number, n = 56, k = 1) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * TAU, x = (16 * Math.sin(t) ** 3 * w) / 32;
    const y = ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * w * k) / 32;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  return s;
}
/** Thin gold coin with a raised rim, bottom at y = 0; the face texture is mapped from above. */
function coinGeo(R: number, H: number) {
  const geo = spin([[0, 0.005], [R - 0.034, 0.005], [R - 0.028, 0], [R - 0.01, 0], [R - 0.003, 0.004], [R, 0.012], [R, H - 0.012], [R - 0.003, H - 0.004], [R - 0.01, H], [R - 0.028, H], [R - 0.034, H - 0.005], [0, H - 0.005]], 64);
  return planarUV(flute(geo, 32, 0.006), R * 2.04);
}

/**
 * Cocoa pod skin: a ribbed spindle around the y axis (stalk end at y = -L/2), swept from angle a0 to a1.
 * `rim` holds [y, radius] of the outline on a ridge (angle 0 and PI are both ridges), one entry per row:
 * it is the edge of the cut face when only half the pod is swept.
 */
function podShell(L: number, R: number, a0: number, a1: number, rows: number, seg: number) {
  const prof = new THREE.SplineCurve([[0, 0], [0.4, 0.004], [0.78, 0.08], [1, 0.3], [0.97, 0.55], [0.72, 0.8], [0.34, 0.94], [0.13, 0.99], [0, 1]].map(([r, t]) => new THREE.Vector2(r * R, t * L)));
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], rim: number[][] = [], v = new THREE.Vector2(), W = seg + 1;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows; prof.getPoint(t, v);
    const fade = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.6);
    const at = (a: number) => {
      const ridge = Math.pow(0.5 + 0.5 * Math.cos(10 * a), 0.55), wart = 0.02 * Math.sin(31 * a + t * 40) * Math.sin(t * 57 + a * 3);
      return i === 0 || i === rows ? 0 : Math.max(0, v.x) * (1 + fade * (0.2 * ridge - 0.13 + wart));
    };
    rim.push([v.y - L / 2, at(0)]);
    for (let j = 0; j <= seg; j++) {
      const a = a0 + (j / seg) * (a1 - a0), k = at(a);
      pos.push(Math.cos(a) * k, v.y - L / 2, Math.sin(a) * k); uv.push(a / TAU, t);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  if (a1 - a0 > TAU - 1e-3) { // no crease where the surface closes on itself
    const nr = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= rows; i++) {
      const a = i * W, b = a + seg, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
      nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
    }
  }
  return { geo, rim };
}

export const choco: Record<string, Builder> = {
  // Six hand-made truffles in gold foil cups, heaped: cocoa-dusted, white with dark piping, pink with white piping,
  // rolled in nuts, dark with pink piping, and a milk one with white piping sitting on top.
  truffles(g) {
    const r = 0.18, cy = r + 0.02, rnd = rng(11), cupM = goldCup();
    const cocoa = M("chocoCocoa", { map: dustTex("chocoCocoaTex", "#52290f", ["#75421f", "#2f1508", "#8a5730"], 2600), roughness: 0.96 });
    // [x, z, kind]
    const spots = [[-0.385, 0.1, 0], [0.0, 0.15, 1], [0.385, 0.09, 4], [-0.195, -0.215, 2], [0.2, -0.22, 3]];
    for (const [x, z, kind] of spots) {
      const t = sub(g, x, 0, z); t.rotation.y = rnd() * TAU;
      add(t, cupGeo(r * 1.12, r * 0.7, 0.13), cupM, 0, 0.004, 0);
      if (kind === 0) add(t, lumpGeo(r, 3, 0.05), cocoa, 0, cy, 0);
      else if (kind === 1) { S(t, r, white(), 0, cy, 0); add(t, drizzleGeo(r, 6), dark(), 0, cy, 0); }
      else if (kind === 2) {
        S(t, r * 0.95, milk(), 0, cy, 0);
        const bits: THREE.BufferGeometry[] = [];
        for (let k = 0; k < 90; k++) {
          const y = 1 - ((k + 0.5) / 90) * 1.7, a = k * 2.39996, rr = Math.sqrt(1 - y * y) * r * 0.96, s = 0.03 + rnd() * 0.028;
          bits.push(place(new THREE.BoxGeometry(s, s * 0.7, s * 0.85), Math.cos(a) * rr, cy + y * r * 0.96, Math.sin(a) * rr, rnd() * 3, rnd() * 3, rnd() * 3));
        }
        add(t, mergeGeometries(bits), nutM());
      } else if (kind === 3) { S(t, r, dark(), 0, cy, 0); add(t, drizzleGeo(r, 5), ruby(), 0, cy, 0); }
      else { S(t, r, ruby(), 0, cy, 0); add(t, drizzleGeo(r, 5), white(), 0, cy, 0); }
    }
    const tx = 0.0, tz = -0.085;
    let ty = 0;
    for (const [x, z] of spots) ty = Math.max(ty, cy + Math.sqrt(Math.max(0, 4 * r * r - (x - tx) ** 2 - (z - tz) ** 2)));
    ty -= 0.012;
    S(g, r, milk(), tx, ty, tz);
    add(g, drizzleGeo(r, 6, 0.62), white(), tx, ty, tz).rotation.y = 0.5;
    const eye = (sd: number) => { const n = V3(sd * 0.42, 0.1, 0.9).normalize(); return [tx + n.x * r, ty + n.y * r, tz + n.z * r, n.x, n.y, n.z]; };
    eyesAt(g, 0.066, [eye(-1), eye(1)]);
  },
  // Three fudgy brownie squares in a stack with a fourth leaning on it: papery crackled tops, dark moist sides, walnuts.
  brownie(g) {
    const top = canvasTex("chocoBrownieTop", 256, 256, (c, w, h) => {
      c.fillStyle = "#7c4a28"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 110; i++) {
        c.globalAlpha = 0.4; c.fillStyle = i % 2 ? "#a06a3e" : "#5c3217";
        c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 22, 4 + Math.random() * 12, Math.random() * 3, 0, 7); c.fill();
      }
      c.globalAlpha = 0.92; c.strokeStyle = "#2c1306"; c.lineCap = "round"; c.lineJoin = "round";
      for (let i = 0; i < 20; i++) {
        c.lineWidth = 2.5 + Math.random() * 5; c.beginPath();
        let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70; c.lineTo(x, y); }
        c.stroke();
      }
      c.globalAlpha = 0.5; c.fillStyle = "#c79468";
      for (let i = 0; i < 160; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      c.globalAlpha = 1;
    });
    const side = canvasTex("chocoBrownieSide", 256, 128, (c, w, h) => {
      c.fillStyle = "#45210e"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.45; c.fillStyle = i % 3 ? "#2b1206" : "#6e3d1d"; const s = 1 + Math.random() * 3; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
      c.globalAlpha = 1; c.fillStyle = "#6f4124"; c.beginPath(); c.moveTo(0, 0);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.09 + Math.sin(x * 0.21) * 2 + Math.random() * 3);
      c.lineTo(w, 0); c.closePath(); c.fill();
    });
    const topM = M("chocoBrownieTopM", { map: top, bumpMap: top, bumpScale: 1.2, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35 }, Phys);
    const sideM = M("chocoBrownieSideM", { map: side, roughness: 0.85 });
    const mats = [sideM, sideM, topM, sideM, sideM, sideM]; // box faces: +x -x +y -y +z -z
    const pile = sub(g, 0.04, 0, 0); pile.scale.setScalar(0.92);
    const W = 0.62, H = 0.2, X0 = 0.18, rnd = rng(4);
    const piece = (x: number, y: number, z: number, ry: number, rz = 0) => { const p = RB(pile, W, H, W, 0.028, mats, x, y, z, 3); p.rotation.set(0, ry, rz); return p; };
    piece(X0, H / 2, 0, 0.3); piece(X0 + 0.02, H * 1.5 - 0.004, -0.01, -0.1); piece(X0 - 0.02, H * 2.5 - 0.008, 0.02, 0.12);
    piece(X0 - 0.577, 0.312, 0.03, 0.0, 1.047); // the leaning one: bottom corner on the plate, top corner against the stack
    // walnut pieces pressed into the top, crumbs on the plate
    const nut = mat("chocoWalnut", 0x9a6a3c, 0.8), ty = H * 3 - 0.008;
    for (const [x, z, s] of [[0.1, 0.12, 0.06], [-0.15, -0.05, 0.05], [0.16, -0.17, 0.054]]) {
      const n = add(pile, lumpGeo(s, x * 40, 0.3, 3), nut, X0 - 0.02 + x, ty + s * 0.35, 0.02 + z); n.scale.set(1.25, 0.75, 0.9); n.rotation.y = x * 20;
    }
    for (let i = 0; i < 9; i++) {
      const a = rnd() * TAU, rr = 0.45 + rnd() * 0.12, s = 0.016 + rnd() * 0.016;
      const cr = add(pile, new THREE.DodecahedronGeometry(s, 0), sideM, X0 * 0.4 + Math.cos(a) * rr * 1.1, s * 0.7, Math.sin(a) * rr * 0.75 + 0.08); cr.rotation.set(a, a * 2, a * 3);
    }
    const th = -0.1, cx = X0 + 0.02 + Math.sin(th) * (W / 2), cz = -0.01 + Math.cos(th) * (W / 2), ey = H * 1.5 + 0.004;
    eyesAt(pile, 0.058, [[cx - Math.cos(th) * 0.085, ey, cz + Math.sin(th) * 0.085, Math.sin(th), 0, Math.cos(th)], [cx + Math.cos(th) * 0.085, ey, cz - Math.sin(th) * 0.085, Math.sin(th), 0, Math.cos(th)]]);
  },
  // Gold foil chocolate coins: a tall stack, loose ones in front, and one stood up with its foil peeled back to show the chocolate.
  chococoins(g) {
    const R = 0.23, H = 0.052, rnd = rng(8);
    const foil = M("chocoCoinFoil", { map: coinTex(), color: 0xffdc6a, metalness: 0.68, roughness: 0.3, emissive: 0x5a3a00, emissiveIntensity: 0.6 });
    const plain = gold("chocoFoilPlain", { side: THREE.DoubleSide, roughness: 0.34, emissiveIntensity: 0.4 });
    const coin = (grp: G, x: number, y: number, z: number) => { const c = add(grp, coinGeo(R, H), foil, x, y, z); c.rotation.y = rnd() * TAU; return c; };
    for (let i = 0; i < 7; i++) coin(g, -0.28 + (rnd() - 0.5) * 0.045, i * H, -0.08 + (rnd() - 0.5) * 0.045);
    for (let i = 0; i < 3; i++) coin(g, 0.25 + (rnd() - 0.5) * 0.03, i * H, -0.14 + (rnd() - 0.5) * 0.03);
    coin(g, -0.3, 0, 0.39);
    const tilt = sub(g, -0.035, 0.048, 0.4); tilt.rotation.z = -0.2; coin(tilt, 0, 0, 0); // one edge on the plate, the other on its neighbour
    // the opened one: standing on its edge, leaning back on the short stack
    const lean = 0.45, p = sub(g, 0.22, 0.9 * R + 0.014, 0.097); p.rotation.x = Math.PI / 2 - lean;
    const emboss = canvasTex("chocoCoinChocTex", 128, 128, (c, w) => {
      c.fillStyle = "#4a230c"; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#241005"; c.lineWidth = 5; c.beginPath(); c.arc(w / 2, w / 2, w * 0.39, 0, 7); c.stroke();
      c.strokeStyle = "#5a3319"; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, w / 2, w * 0.35, 0, 7); c.stroke();
      c.fillStyle = "#261106"; c.beginPath();
      for (let i = 0; i <= 10; i++) { const r = i % 2 ? 11 : 26, a = (i / 10) * TAU - Math.PI / 2; const x = w / 2 + Math.cos(a) * r, y = w * 0.68 + Math.sin(a) * r * 0.9; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.fill();
    });
    add(p, coinGeo(R, H), M("chocoCoinChoc", { map: emboss, roughness: 0.6, envMapIntensity: 0.25, emissive: 0x3a1806, emissiveIntensity: 0.5 }), 0, -H / 2, 0);
    add(p, new THREE.CylinderGeometry(R + 0.008, R + 0.008, H + 0.014, 36, 1, false, -Math.PI / 2, Math.PI), plain); // lower half still wrapped
    // the peeled foil: a crinkled half disc folding out and down from the middle of the coin
    const nx = 14, ns = 10, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= ns; i++) {
      const s = i / ns, a = s * 2.3, hw = R * 0.99 * Math.sqrt(Math.max(0, 1 - s * s * 0.96));
      for (let j = 0; j <= nx; j++) {
        const u = (j / nx) * 2 - 1, cr = 0.006 * Math.sin(u * 9 + i * 1.7) * Math.sin(s * 3.1);
        pos.push(u * hw, H / 2 + 0.008 + 0.085 * Math.sin(a) + cr, 0.012 + 0.1 * (1 - Math.cos(a)) + 0.02 * u * u * s);
      }
    }
    for (let i = 0; i < ns; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + nx + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const flap = new THREE.BufferGeometry();
    flap.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); flap.setIndex(idx); flap.computeVertexNormals();
    add(p, flap, plain);
    const n = [0, 1, 0]; // the coin face, in the coin's own frame (eyes.ts applies the lean)
    eyesAt(p, 0.056, [[-0.085, H / 2 + 0.002, -0.105, ...n], [0.085, H / 2 + 0.002, -0.105, ...n]]);
  },
  // A red mug of hot cocoa: a tall swirl of whipped cream, mini marshmallows bobbing at the rim, a wafer roll stuck in.
  cocoamug(g) {
    const red = gloss("chocoMugRed", 0xd8222b, 0.2, { emissive: 0x5a0508, emissiveIntensity: 0.32 });
    lathe(g, [[0, 0.02], [0.2, 0.02], [0.205, 0], [0.26, 0], [0.295, 0.025], [0.315, 0.09], [0.33, 0.3], [0.335, 0.5], [0.342, 0.535], [0.336, 0.55], [0.322, 0.554]], red, 56);
    lathe(g, [[0.322, 0.554], [0.308, 0.546], [0.302, 0.5]], M("chocoMugInner", { color: 0xfff1dc, roughness: 0.3, side: THREE.DoubleSide }), 56);
    const h = add(g, new THREE.TorusGeometry(0.15, 0.042, 12, 28, Math.PI), red, 0.335, 0.285, 0); h.rotation.z = -Math.PI / 2; h.scale.set(1, 0.92, 1);
    C(g, 0.304, 0.304, 0.02, gloss("chocoCocoaDrink", 0x7a4520, 0.2, { emissive: 0x2c1305, emissiveIntensity: 0.35 }), 0, 0.515, 0, 48);
    // whipped cream piped in a rising spiral
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 2.7 * TAU + 0.6, rr = 0.15 * Math.pow(1 - t, 0.8); pts.push(V3(Math.cos(a) * rr, 0.57 + t * 0.27, Math.sin(a) * rr)); }
    pts.push(V3(0.006, 0.875, 0.004));
    const dust = dustTex("chocoCreamTex", "#fff6e8", ["#9a6634", "#c9a074", "#fff6e8"], 420);
    dust.wrapS = dust.wrapT = THREE.RepeatWrapping; dust.repeat.set(6, 1);
    add(g, piped(new THREE.CatmullRomCurve3(pts), (t) => 0.08 * (1 - 0.74 * t) * Math.sqrt(Math.min(1, t / 0.03 + 0.05, (1 - t) / 0.05 + 0.02)), 7, 0.1),
      M("chocoCream", { map: dust, roughness: 0.6, emissive: 0x6a5a48, emissiveIntensity: 0.35 }));
    // mini marshmallows floating in the gap between the cream and the rim
    const mm = [mat("chocoMallowW", 0xfffaf2, 0.8, 0, { emissive: 0x6a6460, emissiveIntensity: 0.3 }), mat("chocoMallowP", 0xff9ec2, 0.8, 0, { emissive: 0x6a2038, emissiveIntensity: 0.3 })];
    [[0.9, 0], [1.75, 1], [2.5, 0], [-0.3, 1], [0.25, 0], [3.6, 1]].forEach(([a, k], i) => {
      const m = add(g, pillowCyl(0.047, 0.075, 0.02, 0.05, 20), mm[k], Math.cos(a) * 0.245, 0.5, Math.sin(a) * 0.245); m.rotation.set(0.3 * Math.sin(i * 2.1), i, 0.3 * Math.cos(i * 1.3));
    });
    const wafer = canvasTex("chocoWaferTex", 64, 64, (c, w, hh) => {
      c.fillStyle = "#c98a4a"; c.fillRect(0, 0, w, hh); c.strokeStyle = "#5b2f14"; c.lineWidth = 9;
      for (let i = -2; i < 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 64, hh); c.stroke(); }
    });
    wafer.wrapS = wafer.wrapT = THREE.RepeatWrapping; wafer.repeat.set(2, 5);
    rod(g, V3(0.06, 0.52, -0.06), V3(0.27, 0.93, -0.16), 0.027, M("chocoWafer", { map: wafer, roughness: 0.6 }), 16);
    eyesAt(g, 0.08, [[-0.105, 0.3, 0.313, -0.3, 0, 0.95], [0.105, 0.3, 0.313, 0.3, 0, 0.95]]);
  },
  // A moulded milk chocolate bunny sitting up: white chocolate tummy, muzzle and ear linings, a red ribbon with a gold bell.
  chocobunny(g) {
    const m = milk(), w = white(), b = sub(g, 0, 0, 0);
    add(b, pillowCyl(0.31, 0.05, 0.02, 0, 40), m).scale.set(1, 1, 0.84);                      // the flat foot of the mould
    S(b, 0.26, m, 0, 0.32, -0.01, 1, 1.1, 0.92);                                             // body
    S(b, 0.15, m, -0.2, 0.2, 0.03, 0.85, 1.1, 1.2); S(b, 0.15, m, 0.2, 0.2, 0.03, 0.85, 1.1, 1.2); // haunches
    S(b, 0.085, m, -0.15, 0.095, 0.2, 0.9, 0.72, 1.45, 20, 14); S(b, 0.085, m, 0.15, 0.095, 0.2, 0.9, 0.72, 1.45, 20, 14); // big feet
    S(b, 0.165, w, 0, 0.31, 0.105, 1, 1.15, 0.86);                                           // tummy
    const armL = S(b, 0.062, m, -0.15, 0.43, 0.185, 0.85, 1.35, 0.8, 18, 12); armL.rotation.z = -0.5;
    const armR = S(b, 0.062, m, 0.15, 0.43, 0.185, 0.85, 1.35, 0.8, 18, 12); armR.rotation.z = 0.5;
    S(b, 0.085, w, 0, 0.17, -0.25, 1, 1, 0.9, 18, 12);                                       // tail
    const hy = 0.715, hz = 0.03, hr = [0.245, 0.215, 0.215];
    S(b, 1, m, 0, hy, hz, hr[0], hr[1], hr[2], 36, 26);                                      // head
    S(b, 0.07, w, -0.058, hy - 0.055, hz + 0.175, 1, 0.85, 0.8, 18, 12); S(b, 0.07, w, 0.058, hy - 0.055, hz + 0.175, 1, 0.85, 0.8, 18, 12); // muzzle
    S(b, 0.03, ruby(), 0, hy - 0.012, hz + 0.232, 1.2, 0.85, 0.8, 14, 10);                   // nose
    for (const sd of [-1, 1]) {
      const ear = sub(b, sd * 0.105, hy + 0.14, hz - 0.02); ear.rotation.z = -sd * (sd > 0 ? 0.16 : 0.3);
      S(ear, 0.085, m, 0, 0.17, 0, 0.82, 2.35, 0.5, 20, 16);
      S(ear, 0.05, w, 0, 0.17, 0.025, 0.8, 2.9, 0.42, 16, 12);
    }
    // ribbon, bow and bell
    const red = gloss("chocoRibbon", 0xe0182c, 0.3, { emissive: 0x5a0408, emissiveIntensity: 0.35 });
    const band = add(b, new THREE.TorusGeometry(0.172, 0.03, 10, 36), red, 0, 0.552, 0.012); band.rotation.x = Math.PI / 2; band.scale.set(1, 0.94, 1.25);
    for (const sd of [-1, 1]) {
      const loop = add(b, new THREE.TorusGeometry(0.058, 0.026, 8, 20), red, sd * 0.078, 0.56, 0.2); loop.rotation.z = sd * 0.35; loop.scale.set(1, 0.72, 0.6);
      RB(b, 0.05, 0.13, 0.016, 0.006, red, sd * 0.045, 0.47, 0.215, 2).rotation.z = sd * 0.4;
    }
    S(b, 0.034, red, 0, 0.555, 0.215, 1, 1, 0.8, 14, 10);
    S(b, 0.042, gold("chocoBell"), 0, 0.49, 0.235, 1, 1, 1, 16, 12);
    const eye = (sd: number) => { const n = V3(sd * 0.36, 0.3, 0.88).normalize(); return [n.x * hr[0], hy + n.y * hr[1], hz + n.z * hr[2], n.x, n.y, n.z]; };
    eyesAt(b, 0.062, [eye(-1), eye(1)]);
  },
  // A heap of thick fudge cubes in three flavours (chocolate, caramel, marbled), cut clean, walnuts pressed into the top one.
  fudge(g) {
    const marble = (key: string, base: string, a: string, bcol: string, n: number) => {
      const tex = canvasTex(key + "Tex", 128, 128, (c, w, h) => {
        c.fillStyle = base; c.fillRect(0, 0, w, h); c.lineCap = "round";
        for (let i = 0; i < n; i++) {
          c.strokeStyle = i % 2 ? a : bcol; c.globalAlpha = 0.55 + Math.random() * 0.35; c.lineWidth = 3 + Math.random() * 9;
          const y = Math.random() * h; c.beginPath(); c.moveTo(-10, y);
          c.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 70, w * 0.7, y + (Math.random() - 0.5) * 70, w + 10, y + (Math.random() - 0.5) * 40); c.stroke();
        }
        c.globalAlpha = 1;
      });
      return M(key, { map: tex, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: 0xffd9a0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 }, Phys);
    };
    const kinds = [
      marble("chocoFudgeDark", "#5a2f15", "#6c3a1c", "#48240e", 8),
      marble("chocoFudgeCaramel", "#c27a34", "#d6954e", "#a96624", 8),
      marble("chocoFudgeMarble", "#e0b672", "#5a2f15", "#7a4422", 10),
    ];
    const pile = sub(g, 0, 0, 0.03), s = 0.3, hh = 0.25;
    // [x, y, z, turn, flavour, tilt]
    const cubes = [
      [-0.335, 0, 0.12, 0.14, 0, 0], [0.0, 0, 0.15, -0.16, 1, 0], [0.335, 0, 0.11, 0.26, 2, 0],
      [-0.17, 0, -0.2, -0.2, 2, 0], [0.175, 0, -0.2, 0.1, 0, 0],
      [-0.168, hh - 0.004, -0.02, 0.32, 1, 0.02], [0.168, hh - 0.004, -0.03, -0.24, 2, -0.02],
      [0.0, hh * 2 - 0.01, -0.03, 0.1, 0, 0.015],
    ];
    cubes.forEach(([x, y, z, ry, k, rz], i) => {
      const top = i === cubes.length - 1;
      const c = RB(pile, top ? s : s * (0.95 + (i % 3) * 0.035), hh, top ? s : s * (1 - (i % 2) * 0.05), 0.03, kinds[k], x, y + hh / 2, z, 3); c.rotation.set(0, ry, rz);
    });
    const ty = hh * 3 - 0.012, nut = mat("chocoWalnut", 0x9a6a3c, 0.8);
    for (const [x, z, r] of [[-0.06, -0.04, 0.046], [0.07, 0.05, 0.04], [0.05, -0.09, 0.034]]) {
      const n = add(pile, lumpGeo(r, x * 50, 0.3, 3), nut, x, ty + r * 0.3, -0.03 + z); n.scale.set(1.25, 0.75, 0.9); n.rotation.y = x * 30;
    }
    const th = 0.1, fx = Math.sin(th) * (s / 2), fz = -0.03 + Math.cos(th) * (s / 2), ey = hh * 2.5 - 0.005;
    eyesAt(pile, 0.058, [[fx - Math.cos(th) * 0.075, ey, fz + Math.sin(th) * 0.075, Math.sin(th), 0, Math.cos(th)], [fx + Math.cos(th) * 0.075, ey, fz - Math.sin(th) * 0.075, Math.sin(th), 0, Math.cos(th)]]);
  },
  // An open red heart box of assorted chocolates in paper cups (domes, squares, a foil ball, a pink heart, a swirl),
  // with its lid stood up behind it, gold bow on the front.
  pralines(g) {
    const W = 0.96, K = 0.88, rim = 0.17, fy = 0.07; // K: the heart is a little wider than it is long
    const red = gloss("chocoBoxRed", 0xd3152b, 0.25, { emissive: 0x5a0408, emissiveIntensity: 0.36 });
    const gd = gold("chocoBoxGold"), m = milk(), d = dark(), w = white(), rb = ruby();
    const flat = (geo: THREE.BufferGeometry) => geo.rotateX(-Math.PI / 2); // heart drawn in x/y -> lying on the plate, point to the front
    const box = sub(g, 0, 0, 0.09);
    const ring = (wOut: number, wIn: number, depth: number) => { const s = heartShape(wOut, 56, K); s.holes.push(new THREE.Path(heartShape(wIn, 56, K).getPoints())); return flat(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })); };
    add(box, ring(W, W * 0.93, rim), red);
    add(box, ring(W * 1.012, W * 0.922, 0.014), gd, 0, rim - 0.004, 0);
    add(box, flat(new THREE.ExtrudeGeometry(heartShape(W * 0.94, 56, K), { depth: fy, bevelEnabled: false })), M("chocoBoxTray", { color: 0xe9b548, metalness: 0.45, roughness: 0.45, emissive: 0x4c2e00, emissiveIntensity: 0.4 }));
    // the chocolates, row by row from the back
    const slots: number[][] = [];
    for (const [z, xs, r] of [[-0.262, [-0.3, -0.115, 0.115, 0.3], 0.064], [-0.118, [-0.3, -0.1, 0.1, 0.3], 0.066], [0.027, [-0.2, 0, 0.2], 0.068], [0.156, [-0.08, 0.08], 0.058], [0.258, [0], 0.038]] as [number, number[], number][])
      for (const x of xs) slots.push([x, z, r]);
    const cups: THREE.BufferGeometry[] = [], y0 = fy + 0.004;
    slots.forEach(([x, z, r], i) => {
      cups.push(place(cupGeo(r * 1.15, r * 0.85, 0.07, 14), x, fy + 0.001, z, 0, i * 1.3, 0));
      const k = (i * 3 + 1) % 7, c = sub(box, x, y0, z); c.rotation.y = (i * 2.4) % 1 - 0.5;
      if (k === 0) { S(c, r, m, 0, r * 1.05, 0, 1, 1, 1, 24, 18); add(c, drizzleGeo(r, 4, 0.8, 0.009), w, 0, r * 1.05, 0); }
      else if (k === 1) { RB(c, r * 1.75, r * 1.6, r * 1.75, 0.02, d, 0, r * 0.8, 0, 3); S(c, 0.016, gd, 0, r * 1.6 + 0.008, 0, 1, 0.8, 1, 10, 8); }
      else if (k === 2) { S(c, r, w, 0, r * 1.05, 0, 1, 1, 1, 24, 18); add(c, drizzleGeo(r, 4, 0.8, 0.009), d, 0, r * 1.05, 0); }
      else if (k === 3) S(c, r * 1.02, gd, 0, r * 1.07, 0, 1, 1, 1, 24, 18);
      else if (k === 4) add(c, flat(new THREE.ExtrudeGeometry(heartShape(r * 2.1, 28), { depth: r * 1.2, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 2 })), rb, 0, 0.014, 0);
      else if (k === 5) { RB(c, r * 1.75, r * 1.5, r * 1.75, 0.022, m, 0, r * 0.75, 0, 3); S(c, 0.03, nutM(), 0, r * 1.5 + 0.008, 0, 0.8, 0.55, 1.3, 12, 8); }
      else add(c, spin([[0, 0], [r, 0.004], [r * 1.05, 0.035], [r * 0.82, 0.085], [r * 0.42, 0.125], [r * 0.14, 0.16], [0, 0.168]], 28), d);
    });
    add(box, mergeGeometries(cups), M("chocoCupPaper", { color: 0xfff0d4, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x5c4a28, emissiveIntensity: 0.25 }));
    // the lid: stood on its point behind the box, leaning back a little
    const lw = W * 1.03, foot = 0.4531 * lw * K + 0.014, tip = 0.13;
    const lid = sub(box, 0, 0, -0.425); lid.rotation.x = -tip;
    add(lid, new THREE.ExtrudeGeometry(heartShape(lw, 56, K), { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), red, 0, foot, 0);
    add(lid, new THREE.ExtrudeGeometry(heartShape(lw * 1.045, 56, K), { depth: 0.022, bevelEnabled: false }), gd, 0, foot, 0.004);
    for (const sd of [-1, 1]) {
      const loop = add(lid, new THREE.TorusGeometry(0.075, 0.03, 8, 22), gd, sd * 0.1, 0.305, 0.075); loop.rotation.z = sd * 0.35; loop.scale.set(1, 0.72, 0.55);
      RB(lid, 0.06, 0.17, 0.016, 0.006, gd, sd * 0.055, 0.19, 0.068, 2).rotation.z = sd * 0.38;
    }
    S(lid, 0.042, gd, 0, 0.3, 0.085, 1, 1, 0.8, 14, 10);
    const n = [0, Math.sin(tip), Math.cos(tip)];
    eyesAt(lid, 0.075, [[-0.115, 0.565, 0.06, ...n], [0.115, 0.565, 0.06, ...n]]);
  },
  // A ripe golden cocoa pod lying on its side (fat ribbed spindle, woody stalk) with a second pod split lengthwise
  // leaning against it: cream rind, two rows of white pulp beans. A few roasted cocoa beans lie in front.
  cocoapod(g) {
    const L = 0.86, R = 0.25;
    const skin = canvasTex("chocoPodTex", 640, 256, (c, w, h) => {
      for (let x = 0; x < w; x++) {
        const k = Math.pow(0.5 + 0.5 * Math.cos((x / w) * TAU * 10), 0.55);
        c.fillStyle = `rgb(${Math.round(206 + 38 * k)},${Math.round(86 + 72 * k)},${Math.round(16 + 4 * k)})`; c.fillRect(x, 0, 1, h);
      }
      for (let i = 0; i < 70; i++) { c.globalAlpha = 0.16; c.fillStyle = i % 3 ? "#de661a" : "#ffcf3a"; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 26, 10 + Math.random() * 40, 0, 0, 7); c.fill(); }
      const gr = c.createLinearGradient(0, 0, 0, h); // canvas top = pointed end, bottom = stalk end
      gr.addColorStop(0, "rgba(176,78,20,0.6)"); gr.addColorStop(0.14, "rgba(176,78,20,0)"); gr.addColorStop(0.8, "rgba(130,70,20,0)"); gr.addColorStop(1, "rgba(120,70,20,0.7)");
      c.globalAlpha = 1; c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "#8a4a12";
      for (let i = 0; i < 520; i++) { c.globalAlpha = 0.22 + Math.random() * 0.3; const s = 1 + Math.random() * 2.4; c.fillRect(Math.random() * w, Math.random() * h, s, s * 1.5); }
      c.globalAlpha = 1;
    });
    const skinM = M("chocoPod", { map: skin, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.08 }, Phys);

    // the whole pod, at the back
    const whole = podShell(L, R, 0, TAU, 48, 80).geo;
    whole.rotateZ(-Math.PI / 2); // stalk end at -x, pointed end at +x
    whole.rotateX(-0.105);       // a ridge faces front and up: that is where the eyes sit
    const pod = sub(g, -0.05, R * 1.065, -0.12); pod.rotation.y = 0.14;
    add(pod, whole, skinM);
    const wood = mat("chocoPodStalk", 0x6b4a26, 0.85);
    rod(pod, V3(-L / 2 + 0.03, 0, 0), V3(-L / 2 - 0.085, 0.045, 0), 0.034, wood, 12);
    S(pod, 0.045, wood, -L / 2 - 0.09, 0.047, 0, 0.7, 1, 1, 14, 10);
    S(pod, 0.07, wood, -L / 2 + 0.035, 0, 0, 0.5, 1, 1, 16, 10);
    eyesAt(pod, 0.075, [[-0.2, 0.109, 0.2445, 0, 0.407, 0.914], [-0.02, 0.109, 0.2445, 0, 0.407, 0.914]]);

    // half a pod, cut lengthwise: cut face up, tipped toward the camera, its back edge resting on the whole pod
    const Lh = 0.55, Rh = 0.165, rows = 30;
    const shell = podShell(Lh, Rh, 0, Math.PI, rows, 40), rim = shell.rim;
    shell.geo.rotateZ(-Math.PI / 2); shell.geo.rotateX(Math.PI / 2); // length along x, skin below y = 0, cut face = the plane y = 0
    const half = sub(g, 0.22, Rh * 1.02, 0.29); half.rotation.order = "YXZ"; half.rotation.set(0.61, -0.2, 0);
    add(half, shell.geo, skinM);
    const cap = (sx: number, sz: number, dome: number) => { // flat lid in the outline of the cut, facing +y
      const p: number[] = [], ix: number[] = [];
      rim.forEach(([x, k], i) => p.push(x * sx, 0, -k * sz, x * sx, dome * Math.sin((Math.PI * i) / rows), 0, x * sx, 0, k * sz));
      for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; ix.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); geo.computeVertexNormals();
      return geo;
    };
    const Rm = Math.max(...rim.map((q) => q[1])), band = 0.035, inX = (Lh - band * 2) / Lh, inZ = (Rm - band) / Rm;
    add(half, cap(1, 1, 0), mat("chocoPodRind", 0xf0d08a, 0.7, 0, { emissive: 0x5c4a28, emissiveIntensity: 0.12 }));
    add(half, cap(inX, inZ, 0.014), mat("chocoPodBed", 0xd6ae80, 0.6), 0, 0.004, 0);
    const rimAt = (x: number) => { // half width of the cut face at x
      let i = 1; while (i < rows && rim[i][0] < x) i++;
      const [x0, k0] = rim[i - 1], [x1, k1] = rim[i];
      return k0 + ((k1 - k0) * (x - x0)) / (x1 - x0 || 1);
    };
    const rnd = rng(23), pulp: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { // two rows of five white pulp beans, packed tight
      const x = (-0.33 + i * 0.165 + s * 0.012) * Lh + (rnd() - 0.5) * 0.012, w = rimAt(x / inX) * inZ;
      const b = new THREE.SphereGeometry(0.055, 18, 12), k = Math.min(1.25, (0.52 * w) / 0.055);
      b.scale((i === 0 || i === 4 ? 0.9 : 1) * (0.96 + rnd() * 0.1), 0.8 * Math.min(1, k * 0.9), k);
      pulp.push(place(b, x, 0.012, s * w * 0.46, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3));
    }
    add(half, mergeGeometries(pulp), gloss("chocoPodPulp", 0xfdf2de, 0.3, { clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: 0x6a5a40, emissiveIntensity: 0.1 }));

    // roasted cocoa beans, front left: three on the plate and one lying across them
    const beans: THREE.BufferGeometry[] = [], grooves: THREE.BufferGeometry[] = [];
    for (const [x, y, z, ry, rz] of [[-0.42, 0.042, 0.31, 0.4, 0], [-0.24, 0.042, 0.35, -0.5, 0], [-0.35, 0.042, 0.46, 1.3, 0], [-0.335, 0.098, 0.375, -0.15, 0.22]]) {
      const b = new THREE.SphereGeometry(0.06, 18, 12); b.scale(1.4, 0.7, 0.95);
      const gv = new THREE.SphereGeometry(0.06, 12, 8); gv.scale(1.28, 0.725, 0.13);
      beans.push(place(b, x, y, z, 0, ry, rz)); grooves.push(place(gv, x, y, z, 0, ry, rz));
    }
    add(g, mergeGeometries(beans), gloss("chocoBeanRoast", 0x5a2a14, 0.5, { clearcoat: 0.3, clearcoatRoughness: 0.4, emissive: 0x2c0f05, emissiveIntensity: 0.35 }));
    add(g, mergeGeometries(grooves), mat("chocoBeanGroove", 0x2e1208, 0.7));
  },
  // A fat glass jar of chocolate hazelnut spread: red ribbed lid, bright yellow label, two hazelnuts at its foot.
  chocospread(g) {
    const prof = [[0, 0.004], [0.29, 0.004], [0.335, 0.03], [0.352, 0.1], [0.352, 0.5], [0.34, 0.57], [0.305, 0.635], [0.262, 0.672], [0.252, 0.7], [0.252, 0.735]];
    add(g, spin([[0, 0.016], [0.276, 0.016], [0.32, 0.04], [0.338, 0.1], [0.338, 0.5], [0.326, 0.568], [0.292, 0.628], [0.25, 0.662], [0, 0.662]], 56), gloss("chocoSpread", 0x5a2c12, 0.22, { emissive: 0x2c1305, emissiveIntensity: 0.4 }));
    add(g, spin(prof, 56), glassShell("chocoJarGlass", 0xfff2dc, 0.1, { emissiveIntensity: 0.04 }));
    const label = canvasTex("chocoSpreadLabel", 1024, 256, (c, w, h) => {
      c.fillStyle = "#ffcf2e"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#d81e2c"; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) c.lineTo(x, h * 0.86 + Math.sin((x / w) * TAU * 4) * 9);
      c.lineTo(w, h); c.closePath(); c.fill();
      c.fillStyle = "#fff6d8"; c.fillRect(0, 0, w, 10);
      c.textAlign = "center"; c.textBaseline = "middle";
      for (const x of [0, w / 2, w]) {
        c.fillStyle = "#4a2410"; c.font = "bold 70px sans-serif"; c.fillText("CHOCO", x, h * 0.62);
        for (const sd of [-1, 1]) { // a hazelnut either side of the word
          const nx = x + sd * 172, ny = h * 0.6;
          c.fillStyle = "#a8642a"; c.beginPath(); c.ellipse(nx, ny, 19, 22, 0, 0, 7); c.fill();
          c.fillStyle = "#e3c08a"; c.beginPath(); c.ellipse(nx, ny + 14, 13, 7, 0, 0, 7); c.fill();
        }
      }
    });
    const lb = add(g, new THREE.CylinderGeometry(0.3545, 0.3545, 0.38, 56, 1, true), M("chocoSpreadLabelM", { map: label, roughness: 0.55, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 0.12 }), 0, 0.305, 0);
    lb.rotation.y = Math.PI; // the word faces the front
    const lid = add(g, flute(pillowCyl(0.272, 0.135, 0.022, 0, 80), 40, 0.012), gloss("chocoSpreadLid", 0xd81e2c, 0.3, { emissive: 0x5a0408, emissiveIntensity: 0.35 }), 0, 0.715, 0);
    lid.rotation.y = 0.04;
    const shell = mat("chocoHazel", 0xa8642a, 0.5, 0, { emissive: 0x2c1305, emissiveIntensity: 0.3 }), cap = mat("chocoHazelCap", 0xe3c08a, 0.8);
    for (const [x, z, rz, s] of [[0.47, 0.14, 0.5, 1], [0.4, 0.3, -1.2, 0.86], [-0.46, 0.2, 0.9, 0.94]]) {
      const n = sub(g, x, 0.058 * s, z); n.rotation.set(0.9, x * 9, rz * 0.3); n.scale.setScalar(s);
      S(n, 0.06, shell, 0, 0, 0, 1, 1.05, 1, 20, 14); S(n, 0.043, cap, 0, 0.03, 0, 1, 0.62, 1, 16, 10); C(n, 0.014, 0.0, 0.03, shell, 0, -0.068, 0, 8);
    }
    eyesAt(g, 0.075, [[-0.1, 0.405, 0.342, -0.28, 0, 0.96], [0.1, 0.405, 0.342, 0.28, 0, 0.96]]);
  },
  // Finale: a three-tier chocolate fountain. Melted chocolate wells up in the steel crown and pours down three rippling
  // curtains into a steel basin; a strawberry and a marshmallow on skewers are being dipped.
  chocofountain(g) {
    const steel = silver("chocoSteel"), darkM = mat("chocoKnob", 0x1c1a1e, 0.5);
    lathe(g, [[0, 0], [0.36, 0], [0.385, 0.02], [0.39, 0.05], [0.39, 0.16], [0.375, 0.19], [0.33, 0.205], [0.33, 0.22], [0.4, 0.245], [0.52, 0.3], [0.585, 0.36], [0.6, 0.395], [0.59, 0.408], [0.575, 0.398], [0.555, 0.37], [0.46, 0.33], [0, 0.33]], steel, 64);
    const streak = canvasTex("chocoFlowTex", 256, 32, (c, w, h) => {
      c.fillStyle = "#74401d"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + Math.random() * 0.3; c.fillStyle = i % 2 ? "#8c5228" : "#572c12"; c.fillRect(Math.random() * w, 0, 1 + Math.random() * 5, h); }
      c.globalAlpha = 1;
    });
    streak.wrapS = THREE.RepeatWrapping; streak.repeat.set(2, 1);
    const flow = M("chocoFlow", { map: streak, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x2c1305, emissiveIntensity: 0.45 }, Phys);
    C(g, 0.508, 0.5, 0.02, flow, 0, 0.34, 0, 56);                                            // the pool in the basin
    // one sheet of chocolate from the crown to the pool: each curtain flares a little as it falls, each tier top is a shallow cone
    const tower = spin([[0.34, 0.34], [0.378, 0.352], [0.392, 0.39], [0.388, 0.5], [0.378, 0.6], [0.372, 0.634], [0.355, 0.648], [0.3, 0.668], [0.27, 0.676],
      [0.278, 0.7], [0.276, 0.78], [0.268, 0.845], [0.263, 0.866], [0.248, 0.878], [0.2, 0.895], [0.18, 0.902],
      [0.186, 0.925], [0.184, 0.99], [0.176, 1.03], [0.172, 1.046], [0.158, 1.058], [0.11, 1.076], [0.082, 1.09], [0.08, 1.12]], 84);
    add(g, flute(tower, 21, 0.014), flow);
    const ripple = add(g, new THREE.TorusGeometry(0.4, 0.022, 8, 56), flow, 0, 0.348, 0); ripple.rotation.x = Math.PI / 2; ripple.scale.z = 0.5;
    // steel showing through: the lip of each tier and the crown the chocolate wells out of
    for (const [r, y] of [[0.377, 0.642], [0.268, 0.872], [0.177, 1.052]]) add(g, new THREE.TorusGeometry(r, 0.011, 8, 56), steel, 0, y, 0).rotation.x = Math.PI / 2;
    lathe(g, [[0.07, 1.1], [0.092, 1.112], [0.1, 1.15], [0.104, 1.19], [0.094, 1.2], [0.084, 1.19], [0.08, 1.16]], steel, 40);
    S(g, 0.086, flow, 0, 1.17, 0, 1, 0.55, 1, 24, 14);
    // the machine: dial, pilot light
    C(g, 0.05, 0.05, 0.03, darkM, 0, 0.105, 0.395, 24).rotation.x = Math.PI / 2;
    RB(g, 0.014, 0.05, 0.012, 0.004, steel, 0, 0.115, 0.412, 1);
    S(g, 0.02, M("chocoPilot", { color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.2, roughness: 0.3 }), 0.13, 0.105, 0.37, 1, 1, 0.6, 12, 8);
    // dipping: each treat stands in the pool, leaning out on the rim with its skewer pointing up and away
    const wood = mat("chocoSkewer", 0xd9b47a, 0.7);
    const dip = (ang: number, lean: number, build: (s: G) => number) => {
      const e = V3(Math.cos(ang), 0, Math.sin(ang)), s = sub(g, e.x * 0.45, 0.34, e.z * 0.45);
      s.quaternion.setFromUnitVectors(UP, V3(e.x * Math.sin(lean), Math.cos(lean), e.z * Math.sin(lean)));
      const top = build(s);
      C(s, 0.011, 0.011, 0.36, wood, 0, top + 0.16, 0, 8);
    };
    dip(2.26, 0.42, (s) => { // strawberry, tip dipped
      const k = 0.78, pr = [[0, 0], [0.06, 0.02], [0.11, 0.08], [0.13, 0.15], [0.12, 0.21], [0.07, 0.25], [0, 0.26]].map(([x, y]) => [x * k, y * k]);
      add(s, spin(pr, 28), gloss("chocoBerry", 0xe8152c, 0.25, { emissive: 0x6a0410, emissiveIntensity: 0.35 }));
      add(s, spin([[0, -0.004], [0.064 * k, 0.016 * k], [0.117 * k, 0.08 * k], [0.136 * k, 0.135 * k], [0.13 * k, 0.142 * k]], 28), flow);
      const leaf = mat("chocoBerryLeaf", 0x2fa33a, 0.6);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, l = S(s, 0.03, leaf, Math.cos(a) * 0.045, 0.255 * k, Math.sin(a) * 0.045, 1.6, 0.3, 0.7, 10, 6); l.rotation.y = -a; }
      return 0.25 * k;
    });
    dip(0.9, 0.38, (s) => { // marshmallow, bottom half dipped
      add(s, pillowCyl(0.068, 0.125, 0.026, 0.05, 28), mat("chocoMallowW", 0xfffaf2, 0.8, 0, { emissive: 0x6a6460, emissiveIntensity: 0.3 }));
      add(s, pillowCyl(0.072, 0.066, 0.026, 0.04, 28), flow, 0, -0.003, 0);
      return 0.125;
    });
    eyesAt(g, 0.085, [[-0.105, 0.5, 0.385, -0.27, 0, 0.96], [0.105, 0.5, 0.385, 0.27, 0, 0.96]]);
  },
};
