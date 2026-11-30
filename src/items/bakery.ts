// Zone 6: Bakery. Bread and cakes: soft ones sink, crusty ones crumble.
import {
  THREE, M, Phys, V3, add, S, RB, lathe, sub, mat, gloss, gold, pillowProfile, pillowCyl, flute, planarUV, taperTube, strawberryGeo, eyesAt,
  dustTex, fadeTex, canvasTex, type Builder, type G,
} from "./kit";

// ---------- helpers ----------
const TAU = Math.PI * 2, UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Repeatable random numbers, so a model looks the same every time it spawns. */
function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
/** Rest a tilted part on the plate: lift it until its lowest point is at y = 0 (the part must hang directly under the item group). */
function ground<T extends G>(o: T): T { o.updateMatrixWorld(true); o.position.y -= new THREE.Box3().setFromObject(o, true).min.y; return o; }
/** Indexed surface from flat arrays, with smooth normals. */
function surface(pos: number[], idx: number[], uv?: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Uneven hand-made surface: pushes every vertex in or out along its normal. */
function lumpy<T extends THREE.BufferGeometry>(geo: T, amp: number, f: number, seed = 0): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const d = amp * (Math.sin(x * f + seed) * Math.sin(y * f * 1.13 + seed * 2.1) * Math.sin(z * f * 0.91 + seed * 3.3) + 0.5 * Math.sin(x * f * 2.3 + z * f * 1.7 + y * f * 1.9 + seed));
    pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** Tube whose thickness changes along its length, with piping-nozzle ridges running along it (frosting, icing roses). */
function pipedTube(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, tub: number, rad: number, ridges = 0, amp = 0) {
  const geo = new THREE.TubeGeometry(curve, tub, 1, rad, false);
  const pos = geo.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / (rad + 1)) / tub, j = i % (rad + 1);
    curve.getPointAt(Math.min(1, t), c);
    const k = Math.max(0.002, radius(t)) * (1 + amp * Math.cos((j / rad) * TAU * ridges));
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** Rising spiral that tightens toward the top (piped frosting, rolled icing rose). */
function swirlCurve(r0: number, r1: number, h: number, turns: number, a0 = 0) {
  const pts: THREE.Vector3[] = [], n = Math.ceil(turns * 16);
  for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + t * turns * TAU, r = r0 + (r1 - r0) * t; pts.push(V3(Math.cos(a) * r, h * t, Math.sin(a) * r)); }
  return new THREE.CatmullRomCurve3(pts);
}
/** 0 at both ends of a tube, 1 in between: closes the ends to a rounded point. */
const ends = (t: number, a = 0.05, b = 0.06) => Math.sqrt(clamp01(Math.min(t / a, (1 - t) / b)));
/** Piped cream "kiss": a twisted star-nozzle dollop, base at y = 0. */
function kissGeo(r: number, h: number, n = 7, twist = 1.1) {
  const prof = [[0, 0], [r * 0.82, 0], [r, h * 0.14], [r * 0.92, h * 0.32], [r * 0.66, h * 0.55], [r * 0.34, h * 0.76], [r * 0.1, h * 0.93], [0, h]];
  const geo = flute(new THREE.LatheGeometry(prof.map(([x, y]) => V2(x, y)), 42), n, 0.14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), a = (pos.getY(i) / h) * twist, c = Math.cos(a), s = Math.sin(a);
    pos.setX(i, x * c - z * s); pos.setZ(i, x * s + z * c);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
const sprinkleMat = (c: number) => gloss("bakerySprinkle" + c, c, 0.35);
const RAINBOW = [0xffe14d, 0x4fc3ff, 0xffffff, 0x7be05a, 0xff8a1f, 0xb06cff];
const cherryRed = () => gloss("bakeryCherry", 0xd3122c, 0.12, { emissive: 0x5a0010, emissiveIntensity: 0.3 });
const creamMat = () => M("bakeryCream", { color: 0xfff3d4, roughness: 0.5, sheen: 0.6, sheenColor: 0xffffff, emissive: 0x6a5a30, emissiveIntensity: 0.25 }, Phys);
const butterMat = () => M("bakeryButter", { color: 0xffd84a, roughness: 0.4, clearcoat: 0.4, emissive: 0x6a5200, emissiveIntensity: 0.3 }, Phys);
const syrupMat = () => M("bakerySyrup", { color: 0xb85a0c, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x7a3000, emissiveIntensity: 0.45 }, Phys);

// ---------- donut ----------
/** Fried dough: golden brown, with the pale band a ring donut gets round its middle. Maps around the tube of a torus. */
const doughTex = () => canvasTex("bakeryDonutDough", 32, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  const stops: [number, string][] = [[0, "#f2cd84"], [0.05, "#d99a3c"], [0.16, "#c07a24"], [0.4, "#b87222"], [0.5, "#d9a24a"], [0.6, "#b87222"], [0.84, "#c07a24"], [0.95, "#d99a3c"], [1, "#f2cd84"]];
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.25;
  for (let i = 0; i < 300; i++) { c.fillStyle = i % 2 ? "#8f5516" : "#f0c070"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  c.globalAlpha = 1;
});
/** Icing on a ring donut (ring in the XY plane, icing on the +z side): a thick coat with an uneven, dripping edge. */
function glazeGeo(R: number, r: number, sz: number, th: number, seed: number) {
  const N = 96, MS = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const out = 1.2 + 0.2 * Math.sin(3 * a + seed) + 0.3 * Math.pow(Math.max(0, Math.sin(5 * a + seed * 1.7)), 3) + 0.07 * Math.sin(11 * a + seed);
    const inn = 1.15 + 0.12 * Math.sin(4 * a + seed * 2.3);
    for (let j = 0; j <= MS; j++) {
      const s = j / MS, ph = -inn + (out + inn) * s;
      const rr = r - 0.002 + (th + 0.002) * Math.pow(Math.sin(Math.PI * s), 0.35);
      const rad = R + rr * Math.sin(ph);
      pos.push(Math.cos(a) * rad, Math.sin(a) * rad, rr * Math.cos(ph) * sz);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < MS; j++) {
    const a = i * (MS + 1) + j, b = ((i + 1) % N) * (MS + 1) + j;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return surface(pos, idx);
}
/** One iced ring donut in the XY plane (icing faces +z), with sprinkles pressed into the icing. */
function ringDonut(grp: G, R: number, r: number, glaze: THREE.Material, seed: number, nSpr: number, cols: number[]) {
  const SZ = 0.86, TH = 0.016;
  add(grp, new THREE.TorusGeometry(R, r, 22, 64), M("bakeryDonutDough", { map: doughTex(), roughness: 0.8 })).scale.z = SZ;
  add(grp, glazeGeo(R, r, SZ, TH, seed), glaze);
  const rand = rng(seed * 10 + 3), nrm = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  for (let i = 0; i < nSpr; i++) {
    const a = ((i + rand() * 0.8) / nSpr) * TAU, ph = (rand() - 0.5) * 1.5, rad = R + (r + TH) * Math.sin(ph), col = cols[i % cols.length];
    const m = add(grp, new THREE.CapsuleGeometry(0.012, 0.045, 3, 8), sprinkleMat(col), Math.cos(a) * rad, Math.sin(a) * rad, (r + TH) * Math.cos(ph) * SZ);
    nrm.set(Math.sin(ph) * Math.cos(a), Math.sin(ph) * Math.sin(a), Math.cos(ph));
    t1.set(-Math.sin(a), Math.cos(a), 0); t2.crossVectors(nrm, t1);
    const psi = rand() * Math.PI;
    m.quaternion.setFromUnitVectors(UP, t1.multiplyScalar(Math.cos(psi)).addScaledVector(t2, Math.sin(psi)).normalize());
  }
}

// ---------- pancakes ----------
const pancakeTex = () => canvasTex("bakeryPancakeTex", 256, 256, (c, w, h) => {
  const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  const stops: [number, string][] = [[0, "#b56a20"], [0.55, "#c07726"], [0.74, "#a55c1a"], [0.8, "#c88c3a"], [0.86, "#dcab52"], [1, "#e0b45e"]];
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 34; i++) { // griddle blotches on the browned face
    const a = Math.random() * TAU, d = Math.random() * w * 0.34;
    c.fillStyle = i % 2 ? "rgba(222,160,78,0.3)" : "rgba(136,72,18,0.25)";
    c.beginPath(); c.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 5 + Math.random() * 14, 0, 7); c.fill();
  }
  c.globalAlpha = 0.3;
  for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? "#8f5516" : "#f6dca0"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  c.globalAlpha = 1;
});
/** One pancake: a soft disc with an uneven outline; browned face, pale edge (top-down texture). */
function pancakeGeo(r: number, h: number, phase: number, wob = 1) {
  const geo = new THREE.LatheGeometry(pillowProfile(r, h, h * 0.48, 0.012), 56);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ang = Math.atan2(z, x);
    const k = 1 + wob * (0.03 * Math.sin(3 * ang + phase) + 0.022 * Math.sin(5 * ang + phase * 2.1) + 0.012 * Math.sin(9 * ang + phase * 0.7));
    pos.setXYZ(i, x * k, y + (y > h * 0.5 ? wob * 0.006 * Math.sin(x * 9 + phase) * Math.cos(z * 8 + phase) : 0), z * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return planarUV(geo, r * 2.2);
}
/**
 * Syrup poured on a round cake: an uneven pool on top that runs over the edge in a few places and hangs down the side
 * in fat drips. Origin = centre of the top face. `re` = cake radius, `c` = how round its top edge is. drips: [angle, half width, length].
 */
function pourGeo(re: number, c: number, th: number, seed: number, drips: number[][]) {
  const N = 240, MS = 26, pos: number[] = [], idx: number[] = [];
  const corner = (c * Math.PI) / 2, flat = re - c;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const pool = re * (0.66 + 0.09 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + seed * 2));
    let L = pool;
    for (const [da, hw, len] of drips) {
      const d = Math.abs(((a - da + Math.PI * 5) % TAU) - Math.PI);
      if (d < hw) L = Math.max(L, pool + (1 - Math.pow(d / hw, 3)) * (flat + corner + len - pool));
    }
    const hang = smooth(flat + corner, flat + corner + 0.05, L);
    for (let j = 0; j <= MS; j++) {
      const l = L * (j / MS);
      let rad: number, y: number, nr: number, ny: number;
      if (l < flat) { rad = l; y = 0; nr = 0; ny = 1; }
      else if (l < flat + corner) { const t = (l - flat) / c; rad = flat + c * Math.sin(t); y = -c + c * Math.cos(t); nr = Math.sin(t); ny = Math.cos(t); }
      else { const dn = l - flat - corner; rad = re + 0.02 * smooth(0.04, 0.1, dn); y = -c - dn; nr = 1; ny = 0; }
      const tt = th * Math.sqrt(clamp01((L - l) / 0.035)) * (1 + 0.9 * hang * Math.exp(-(((L - l - 0.035) / 0.03) ** 2)));
      pos.push((rad + nr * tt) * ca, y + ny * tt, (rad + nr * tt) * sa);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < MS; j++) {
    const a = i * (MS + 1) + j, b = ((i + 1) % N) * (MS + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return surface(pos, idx);
}

// ---------- waffle ----------
const waffleTex = (n: number) => canvasTex("bakeryWaffleTex" + n, 256, 256, (c, w, h) => {
  c.fillStyle = "#ca801c"; c.fillRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72);
  gr.addColorStop(0, "rgba(170,96,24,0)"); gr.addColorStop(1, "rgba(150,80,20,0.6)");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  const x0 = w * 0.06, cs = (w * 0.88) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { // the pockets bake darker than the ridges
    const px = x0 + i * cs, py = x0 + j * cs;
    c.fillStyle = "rgba(172,100,24,0.8)"; c.fillRect(px + cs * 0.12, py + cs * 0.12, cs * 0.76, cs * 0.76);
    c.fillStyle = "#9c5814"; c.fillRect(px + cs * 0.2, py + cs * 0.2, cs * 0.6, cs * 0.6);
    c.fillStyle = "#8c4c0e"; c.fillRect(px + cs * 0.3, py + cs * 0.3, cs * 0.4, cs * 0.4);
  }
  c.globalAlpha = 0.3;
  for (let i = 0; i < 1200; i++) { c.fillStyle = i % 2 ? "#8f5516" : "#ffd98a"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  c.globalAlpha = 1;
});
/** Square Belgian waffle lying flat, centred on the origin: rounded edge, deep square pockets on both faces. */
function waffleGeo(size: number, thick: number, cells: number, N = 48) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], half = size / 2, H = thick / 2;
  const wall = (w: number) => { // 0 on a ridge, 1 on the pocket floor
    if (Math.abs(w) >= 0.88) return 0;
    const a = ((w / 0.88) * 0.5 + 0.5) * cells, f = a - Math.floor(a);
    return smooth(0.1, 0.3, f) * smooth(0.1, 0.3, 1 - f);
  };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, m = Math.max(Math.abs(u), Math.abs(v));
      const pn = Math.pow(Math.pow(Math.abs(u), 5) + Math.pow(Math.abs(v), 5), 0.2) || 1;
      const k = 1 + (m / pn - 1) * smooth(0.55, 1, m); // round the corners only near the edge, so the grid stays straight
      const e = clamp01((m - 0.86) / 0.14);
      pos.push(u * k * half, side * H * Math.sqrt(1 - e * e) * (1 - 0.62 * wall(u) * wall(v)), v * k * half);
      uv.push(u * 0.5 + 0.5, v * 0.5 + 0.5);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = base + i * (N + 1) + j, b = a + N + 1;
      if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return surface(pos, idx, uv);
}

// ---------- baguette ----------
// One loaf shape and one crust texture share these numbers, so the painted scores sit exactly on the modelled ones.
const LOAF = { len: 1.2, rad: 0.14, sy: 0.88, phi0: 0.35, beta: 0.42, hl: 0.16, hw: 0.04, cuts: [0.2, 0.35, 0.5, 0.65, 0.8] };
const loafTex = () => canvasTex("bakeryLoafTex", 512, 256, (c, w, h) => {
  const { len, rad, phi0, beta, hl, hw, cuts } = LOAF;
  const gr = c.createLinearGradient(0, 0, 0, h); // around the loaf: pale underside (edges), deep brown on top (middle)
  const stops: [number, string][] = [[0, "#d9a44c"], [0.2, "#c5802c"], [0.42, "#a55a14"], [0.5, "#98500f"], [0.62, "#ae661a"], [0.82, "#cb8c34"], [1, "#d9a44c"]];
  for (const [o, col] of stops) gr.addColorStop(o, col);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { // crust blisters
    c.fillStyle = i % 2 ? "rgba(236,180,90,0.35)" : "rgba(130,68,14,0.3)";
    c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, 7); c.fill();
  }
  for (let i = 0; i < 380; i++) { // flour dusted along the top
    c.fillStyle = "rgba(255,250,236," + (0.25 + Math.random() * 0.4) + ")";
    const s = 1 + Math.random() * 2;
    c.fillRect(Math.random() * w, h * (0.42 + (Math.random() + Math.random() - 1) * 0.2), s, s);
  }
  for (const tk of cuts) { // the scores: pale bloomed crumb with a dark crisp lip
    c.save(); c.translate(tk * w, h * (0.5 - phi0 / TAU)); c.scale(w / len, -h / (TAU * rad)); c.rotate(beta);
    c.beginPath(); c.ellipse(0, 0, hl, hw, 0, 0, TAU);
    c.fillStyle = "#f6e2ad"; c.fill();
    c.lineWidth = 0.013; c.strokeStyle = "#6e360a"; c.stroke();
    c.strokeStyle = "rgba(206,150,70,0.75)"; c.lineWidth = 0.004;
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(-hl * 0.78, k * hw * 0.28); c.lineTo(hl * 0.78, k * hw * 0.28 + 0.004); c.stroke(); }
    c.restore();
  }
});
/** Baguette along x with a flat underside (bottom at y = 0), rounded ends and five scores that have burst open. */
function loafGeo() {
  const { len, rad, sy, phi0, beta, hl, hw, cuts } = LOAF, NL = 96, NR = 48, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const cb = Math.cos(beta), sb = Math.sin(beta);
  for (let i = 0; i <= NL; i++) {
    const t = i / NL, x = (t - 0.5) * len;
    const r = rad * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 3.2))) * (1 + 0.035 * Math.sin(t * 21));
    for (let j = 0; j <= NR; j++) {
      const ph = -Math.PI + (j / NR) * TAU, q = (ph - phi0) * rad;
      let puff = 0;
      for (const tk of cuts) {
        const p = x - (tk - 0.5) * len, pa = p * cb + q * sb, qa = -p * sb + q * cb, along = 1 - (pa / hl) ** 2;
        if (along <= 0) continue;
        const inside = Math.max(0, 1 - (qa / hw) ** 2);
        puff = Math.max(puff, 0.012 * Math.sqrt(inside * along) + 0.014 * along * Math.exp(-(((qa - hw * 1.15) / 0.012) ** 2)));
      }
      const rr = r * (1 + puff / rad);
      pos.push(x, rr * sy * Math.max(Math.cos(ph), -0.62) + 0.62 * rad * sy, rr * Math.sin(ph));
      uv.push(t, j / NR);
    }
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return surface(pos, idx, uv);
}

// ---------- cream puff / wedding cake ----------
/** Choux pastry under a craquelin cookie crust: golden islands baked apart by dark cracks. Wraps a sphere. */
const chouxTex = () => canvasTex("bakeryChouxTex", 512, 256, (c, w, h) => {
  const rnd = rng(37), N = 200, GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  // island centres are spread evenly over the ball itself (not over the flat canvas), so the crackle does not pinch toward the top
  const sx: number[] = [], sy: number[] = [], sz: number[] = [], tone: number[] = [];
  for (let i = 0; i < N; i++) {
    const y0 = 1 - (2 * (i + 0.5)) / N, r0 = Math.sqrt(1 - y0 * y0), a = i * GOLDEN;
    const p = V3(Math.cos(a) * r0 + (rnd() - 0.5) * 0.2, y0 + (rnd() - 0.5) * 0.2, Math.sin(a) * r0 + (rnd() - 0.5) * 0.2).normalize();
    sx.push(p.x); sy.push(p.y); sz.push(p.z); tone.push(rnd());
  }
  const img = c.createImageData(w, h), d = img.data;
  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h, th = v * Math.PI, st = Math.sin(th), y = Math.cos(th);
    // browner where the oven caught it (top), golden underneath: #8f520e -> #b06c18 -> #c98a2c
    const k = clamp01(v / 0.55), k2 = clamp01((v - 0.55) / 0.45);
    const gr = lerp(lerp(0x8f, 0xb0, k), 0xc9, k2), gg = lerp(lerp(0x52, 0x6c, k), 0x8a, k2), gb = lerp(lerp(0x0e, 0x18, k), 0x2c, k2);
    for (let px = 0; px < w; px++) {
      const ph = ((px + 0.5) / w) * TAU, x = st * Math.cos(ph), z = st * Math.sin(ph);
      let d1 = 9, d2 = 9, d3 = 9, i1 = 0, i2 = 0, i3 = 0;
      for (let i = 0; i < N; i++) {
        const dx = x - sx[i], dy = y - sy[i], dz = z - sz[i], q = dx * dx + dy * dy + dz * dz;
        if (q < d1) { d3 = d2; i3 = i2; d2 = d1; i2 = i1; d1 = q; i1 = i; }
        else if (q < d2) { d3 = d2; i3 = i2; d2 = q; i2 = i; }
        else if (q < d3) { d3 = q; i3 = i; }
      }
      // distance to the border with the two nearest neighbours, blended so the island corners come out rounded
      const e2 = (d2 - d1) / (2 * Math.hypot(sx[i2] - sx[i1], sy[i2] - sy[i1], sz[i2] - sz[i1]));
      const e3 = (d3 - d1) / (2 * Math.hypot(sx[i3] - sx[i1], sy[i3] - sy[i1], sz[i3] - sz[i1]));
      const hk = Math.max(0.045 - Math.abs(e2 - e3), 0) / 0.045, e = Math.min(e2, e3) - hk * hk * 0.011;
      const half = 0.014 + 0.007 * Math.sin(x * 7 + y * 5) * Math.sin(z * 6 - y * 4); // the cracks gape wider in places
      const isl = smooth(half, half + 0.009, e), dome = 0.82 + 0.18 * smooth(half, half + 0.05, e), t = tone[i1], n = (0.95 + 0.1 * rnd()) * dome;
      // island #c58428 .. #d39a3e, pulled toward the oven gradient, its edge baked darker; crack #8a4c0c
      const o = (py * w + px) * 4;
      d[o] = lerp(0x8a, lerp(lerp(0xc5, 0xd3, t), gr, 0.4) * n, isl);
      d[o + 1] = lerp(0x4c, lerp(lerp(0x84, 0x9a, t), gg, 0.4) * n, isl);
      d[o + 2] = lerp(0x0c, lerp(lerp(0x28, 0x3e, t), gb, 0.4) * n, isl);
      d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  for (let i = 0; i < 40; i++) { // soft uneven browning; drawn three times across so it wraps round the ball without a seam
    c.fillStyle = i % 2 ? "rgba(240,196,110,0.15)" : "rgba(150,88,20,0.22)";
    const bx = rnd() * w, by = rnd() * h, br = 8 + rnd() * 18;
    for (const ox of [-w, 0, w]) { c.beginPath(); c.ellipse(bx + ox, by, br * 2, br, 0, 0, 7); c.fill(); }
  }
});
/** The same crust dusted with icing sugar: a light white bloom on the crown only, thinning to a few specks (more would wash the lid out pale under the studio light). */
const chouxSugarTex = () => canvasTex("bakeryChouxCapTex", 512, 256, (c, w, h) => {
  const rnd = rng(71), sg = c.createLinearGradient(0, 0, 0, h * 0.3);
  c.drawImage(chouxTex().image as HTMLCanvasElement, 0, 0); // the crust is costly to paint: reuse it
  sg.addColorStop(0, "rgba(255,255,255,0.4)"); sg.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = sg; c.fillRect(0, 0, w, h * 0.3);
  for (let i = 0; i < 4200; i++) {
    c.fillStyle = "rgba(255,255,255," + (0.3 + rnd() * 0.5) + ")";
    const s = 0.7 + rnd() * 1.2;
    c.fillRect(rnd() * w, Math.pow(rnd(), 1.8) * h * 0.5, s * 1.6, s);
  }
});
/** One piped swag (repeats around a cake tier): a draped double line with a dot where the drapes meet. */
function swagTex(key: string, bg: string, line: string, dot: string) {
  const t = canvasTex(key, 128, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.lineCap = "round"; c.strokeStyle = line;
    c.lineWidth = 8; c.beginPath(); c.moveTo(0, 30); c.quadraticCurveTo(w / 2, 112, w, 30); c.stroke();
    c.lineWidth = 3.5; c.beginPath(); c.moveTo(0, 30); c.quadraticCurveTo(w / 2, 74, w, 30); c.stroke();
    c.fillStyle = dot;
    for (const x of [0, w]) { c.beginPath(); c.arc(x, 28, 12, 0, 7); c.fill(); }
    c.beginPath(); c.arc(w / 2, 98, 5, 0, 7); c.fill();
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function heartShape(s: number) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.42 * s); h.bezierCurveTo(-0.5 * s, -0.05 * s, -0.5 * s, 0.35 * s, -0.22 * s, 0.4 * s); h.bezierCurveTo(-0.08 * s, 0.42 * s, 0, 0.32 * s, 0, 0.25 * s);
  h.bezierCurveTo(0, 0.32 * s, 0.08 * s, 0.42 * s, 0.22 * s, 0.4 * s); h.bezierCurveTo(0.5 * s, 0.35 * s, 0.5 * s, -0.05 * s, 0, -0.42 * s);
  return h;
}

export const bakery: Record<string, Builder> = {
  // A pink sprinkle donut propped against two more (chocolate and vanilla), so the ring and its hole face the viewer.
  donut(g) {
    const pink = gloss("bakeryGlazePink", 0xff4f9d, 0.2, { emissive: 0x7a0f3c, emissiveIntensity: 0.25 });
    const choc = gloss("bakeryGlazeChoc", 0x4f2812, 0.22);
    const vanilla = gloss("bakeryGlazeVanilla", 0xfff0c8, 0.25);
    const flat = (x: number, y: number, z: number, turn: number, glaze: THREE.Material, seed: number, n: number) => {
      const s = sub(g, x, y, z); s.rotation.set(-Math.PI / 2, turn, 0, "YXZ");
      ringDonut(s, 0.25, 0.145, glaze, seed, n, RAINBOW);
    };
    flat(-0.17, 0.125, -0.23, 0.4, choc, 1.3, 0);
    flat(-0.13, 0.36, -0.2, 2.1, vanilla, 4.2, 14);
    const front = sub(g, 0.06, 0, 0.3); front.rotation.set(-0.38, 0.15, 0, "YXZ");
    ringDonut(front, 0.26, 0.15, pink, 2.4, 26, RAINBOW);
    ground(front);
    eyesAt(front, 0.085, [[-0.16, 0.2, 0.15], [0.16, 0.2, 0.15]]); // normal = +Z of the tilted ring
  },
  // Butter croissant: a fat crescent of rolled layers, horns curling toward the viewer, a few flakes shed on the plate.
  croissant(g) {
    const K = 3.2, SPAN = 1.45, RC = 0.44;
    const bulge = (s: number) => Math.pow(Math.sin(Math.PI * ((s * K + 0.5) % 1)), 0.6); // 1 on the belly of a layer, 0 in the crease
    const girth = (s: number) => Math.max(0.002, 0.225 * Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.62) * (0.78 + 0.22 * bulge(s)));
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 48; k++) { const u = (k / 48) * 2 - 1, a = u * SPAN; pts.push(V3(Math.sin(a) * RC, girth(Math.abs(u)), 0.26 - Math.cos(a) * RC)); }
    const tex = canvasTex("bakeryCroissantTex", 512, 32, (c, w, h) => {
      for (let x = 0; x < w; x++) {
        const s = Math.abs((x / (w - 1)) * 2 - 1), f = (s * K + 0.5) % 1, b = bulge(s);
        c.fillStyle = `rgb(${Math.round(106 + 106 * b)},${Math.round(48 + 86 * b)},${Math.round(8 + 30 * b)})`; c.fillRect(x, 0, 1, h);
        if (Math.abs(f - 0.3) < 0.02 || Math.abs(f - 0.64) < 0.02) { c.fillStyle = "rgba(120,62,14,0.35)"; c.fillRect(x, 0, 1, h); } // lamination lines
      }
      c.globalAlpha = 0.25;
      for (let i = 0; i < 500; i++) { c.fillStyle = i % 2 ? "#8a4810" : "#ffd98a"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
      c.globalAlpha = 1;
    });
    const body = add(g, taperTube(new THREE.CatmullRomCurve3(pts), (t) => girth(Math.abs(2 * t - 1)), 150, 20),
      M("bakeryCroissant", { map: tex, roughness: 0.58, clearcoat: 0.22, clearcoatRoughness: 0.4 }, Phys));
    body.scale.y = 0.86;
    const flake = mat("bakeryFlake", 0xc98a34, 0.6);
    for (const [x, z, r, a] of [[0.3, 0.52, 0.035, 0.4], [-0.42, 0.46, 0.028, 1.3], [0.56, 0.36, 0.022, 2.2], [-0.12, 0.56, 0.025, 0.9], [-0.58, 0.2, 0.02, 2.7]]) {
      S(g, r * 0.8, flake, x, 0.005, z, 1.4, 0.2, 0.7, 8, 6).rotation.y = a;
    }
  },
  // Cupcake: pleated paper case, golden cake edge, a tall swirl of pink frosting with sprinkles and a cherry on top.
  cupcake(g) {
    const paper = M("bakeryCupPaper", { map: fadeTex("bakeryCupPaperTex", [[0, "#0d86ad"], [0.75, "#22b4d6"], [1, "#9be9f5"]]), roughness: 0.55 });
    add(g, flute(new THREE.CylinderGeometry(0.4, 0.28, 0.44, 96, 3), 24, 0.04), paper, 0, 0.22, 0);
    lathe(g, [[0, 0.4], [0.385, 0.4], [0.43, 0.45], [0.425, 0.51], [0.34, 0.59], [0, 0.63]],
      M("bakeryCupCake", { map: dustTex("bakeryCupCakeTex", "#b47024", ["#935618", "#d2923e"], 1200), roughness: 0.85 }), 48);
    const icing = M("bakeryFrosting", { color: 0xff86b6, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.5, sheen: 0.5, sheenColor: 0xffffff, emissive: 0x7a1840, emissiveIntensity: 0.18 }, Phys);
    lathe(g, [[0, 0.5], [0.3, 0.5], [0.27, 0.62], [0.17, 0.78], [0.06, 0.9], [0, 0.92]], icing, 32); // fills the middle of the swirl
    const Y0 = 0.57, curve = swirlCurve(0.265, 0.01, 0.38, 3.1, -1.2), thick = (t: number) => (0.118 - 0.07 * t) * ends(t, 0.04, 0.05);
    add(g, pipedTube(curve, thick, 180, 14, 7, 0.07), icing, 0, Y0, 0);
    const rand = rng(7), p = new THREE.Vector3(), d = new THREE.Vector3(), cols = [0xffe14d, 0x4fc3ff, 0xffffff, 0x7be05a, 0xb06cff];
    for (let i = 0; i < 16; i++) {
      const t = 0.06 + 0.8 * ((i + rand() * 0.7) / 16);
      curve.getPointAt(t, p);
      d.set(p.x, 0, p.z).normalize().multiplyScalar(0.8).setY(0.6).normalize(); // outward and a little up
      p.addScaledVector(d, thick(t));
      add(g, new THREE.CapsuleGeometry(0.011, 0.04, 3, 8), sprinkleMat(cols[i % cols.length]), p.x, Y0 + p.y, p.z).rotation.set(rand() * 3, rand() * 3, rand() * 3);
    }
    S(g, 0.085, cherryRed(), 0.01, 0.99, 0, 1, 0.95, 1, 20, 16);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0.01, 1.06, 0), V3(0.03, 1.13, 0), V3(0.1, 1.17, 0.02)), 8, 0.009, 6), mat("bakeryStem", 0x5a7a22, 0.6));
    eyesAt(g, 0.085, [[-0.105, 0.25, 0.35, -0.3, -0.25, 0.92], [0.105, 0.25, 0.35, 0.3, -0.25, 0.92]]);
  },
  // Cream puff: a round craquelin-crusted choux split open by a big ruffle of piped cream, its sugar-dusted top set back on crooked.
  creampuff(g) {
    const bake = { roughness: 0.85, emissive: 0x5a3000, emissiveIntensity: 0.25 }; // keeps it golden-brown under the bright studio light
    const shell = M("bakeryChoux", { map: chouxTex(), ...bake });
    const cap = M("bakeryChouxCap", { map: chouxSugarTex(), ...bake });
    const cream = creamMat();
    const base = lumpy(new THREE.SphereGeometry(0.44, 40, 28), 0.018, 5, 1), bp = base.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) if (bp.getY(i) < -0.415) bp.setY(i, -0.415); // baked flat where it sat on the tray
    base.computeVertexNormals();
    add(g, base, shell, 0, 0.3, 0).scale.y = 0.72;
    S(g, 0.35, cream, 0, 0.5, 0, 1, 0.5, 1, 32, 14);
    const pipe = (n: number, rad: number, y: number, tilt: number, size: number, a0: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + a0, t = tilt + (i % 3) * 0.06;
        const k = add(g, kissGeo(size + (i % 2) * 0.012, size * 1.4, 6), cream, Math.cos(a) * rad, y, Math.sin(a) * rad);
        k.quaternion.setFromUnitVectors(UP, V3(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)));
      }
    };
    pipe(9, 0.25, 0.42, 1.05, 0.15, 0.2); // the ruffle squeezing out all round
    pipe(7, 0.17, 0.52, 0.75, 0.14, 0.5); // a second ring piled on top of it
    const lid = add(g, lumpy(new THREE.SphereGeometry(0.37, 36, 24), 0.018, 6, 4), cap, -0.02, 0.74, -0.03);
    lid.scale.y = 0.6; lid.rotation.set(-0.12, 0, 0.2);
    eyesAt(lid, 0.075, [[-0.11, 0.12, 0.34, -0.25, 0.5, 0.83], [0.11, 0.12, 0.34, 0.25, 0.5, 0.83]]);
  },
  // Roll cake: browned sponge rolled round a spiral of cream, turned so the spiral end shows; cream kisses and strawberries on top.
  rollcake(g) {
    const end = canvasTex("bakeryRollEnd", 256, 256, (c, w, h) => {
      c.fillStyle = "#a05c16"; c.fillRect(0, 0, w, h); // the browned skin shows as a thin ring
      c.fillStyle = "#eab030"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.468, 0, 7); c.fill();
      for (let i = 0; i < 600; i++) { c.fillStyle = i % 2 ? "rgba(210,150,36,0.5)" : "rgba(255,228,144,0.5)"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.strokeStyle = "#fffaf0"; c.lineWidth = 20; c.lineCap = "round"; c.beginPath();
      for (let k = 0; k <= 140; k++) {
        const t = k / 140, a = t * TAU * 2.15 + 0.6, r = w * (0.03 + 0.385 * t), x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
        if (k) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    });
    const skin = canvasTex("bakeryRollSkin", 256, 256, (c, w, h) => {
      c.fillStyle = "#a8641a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? "rgba(200,130,50,0.3)" : "rgba(120,64,14,0.25)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 16, 0, 7); c.fill(); }
      c.strokeStyle = "rgba(226,160,74,0.55)"; c.lineWidth = 3; // the baking-paper pattern pressed into the skin
      for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + h, h); c.stroke(); c.beginPath(); c.moveTo(i * 32 + h, 0); c.lineTo(i * 32, h); c.stroke(); }
    });
    const s = sub(g); s.rotation.y = -0.6;
    const R = 0.3, L = 0.86, top = 2 * R * 0.93 - 0.012;
    const endM = M("bakeryRollEnd", { map: end, roughness: 0.8 });
    const log = add(s, new THREE.CylinderGeometry(R, R, L, 56, 1), [M("bakeryRollSkin", { map: skin, roughness: 0.7 }), endM, endM], 0, R * 0.93 - 0.012, 0);
    log.rotation.z = Math.PI / 2; log.scale.x = 0.93; // lying down, sagging a little under its own weight
    const cream = creamMat();
    const berry = M("bakeryBerry", { map: dustTex("bakeryBerryTex", "#de1f3c", ["#ffd76a", "#ffe9a0"], 420), roughness: 0.3, clearcoat: 0.7, emissive: 0x4a0010, emissiveIntensity: 0.25 }, Phys);
    [-0.27, 0, 0.27].forEach((x, i) => {
      add(s, kissGeo(0.11, 0.13, 7), cream, x, top - 0.025, (i - 1) * 0.012).rotation.y = i * 1.3;
      const bg = strawberryGeo(0.62); bg.rotateX(Math.PI); bg.translate(0, 0.161, 0); // tip up
      add(s, bg, berry, x + 0.005, top + 0.045, (i - 1) * 0.012).rotation.set(0.1 * (i - 1), i * 2, 0.12 * (1 - i));
    });
    eyesAt(s, 0.085, [[-0.055, 0.34, 0.295, 0, 0.24, 0.97], [0.155, 0.34, 0.295, 0, 0.24, 0.97]]); // log normal in the frame of s
  },
  // A tall, slightly crooked stack of pancakes with a pat of butter melting on top and maple syrup running down the sides.
  pancakes(g) {
    const cake = M("bakeryPancake", { map: pancakeTex(), roughness: 0.8 });
    const H = 0.096, STEP = 0.088, RT = 0.47;
    const stack = [[0.47, 0.01, 0], [0.485, -0.015, 0.012], [0.46, 0.02, -0.01], [0.475, -0.01, -0.012], [0.455, 0.012, 0.008]];
    stack.forEach(([r, x, z], i) => { add(g, pancakeGeo(r, H, i * 1.9 + 0.4), cake, x, i * STEP, z).rotation.y = i * 1.1; });
    const y0 = stack.length * STEP, yT = y0 + H;
    add(g, pancakeGeo(RT, H, 0, 0), cake, 0, y0, 0);
    const drips = [[0.85, 0.11, 0.2], [2.35, 0.12, 0.3], [1.6, 0.09, 0.05], [0.05, 0.1, 0.13], [3.3, 0.11, 0.16], [4.5, 0.1, 0.22], [5.5, 0.09, 0.08]];
    add(g, pourGeo(RT + 0.004, 0.05, 0.018, 0.8, drips), syrupMat(), 0, yT + 0.001, 0);
    const butter = butterMat();
    S(g, 0.15, butter, 0.02, yT + 0.02, -0.02, 1.1, 0.14, 0.95, 20, 10); // the melted edge
    RB(g, 0.19, 0.07, 0.17, 0.022, butter, 0.02, yT + 0.055, -0.02, 3).rotation.set(0.04, 0.5, -0.05);
    eyesAt(g, 0.09, [[-0.105, 0.3, 0.478, -0.2, 0, 0.98], [0.105, 0.3, 0.478, 0.2, 0, 0.98]]);
  },
  // Belgian waffles: two stacked with butter and syrup in the pockets, a third leaning on them so its grid faces the viewer.
  waffle(g) {
    const wm = M("bakeryWaffle", { map: waffleTex(4), roughness: 0.75 });
    add(g, waffleGeo(0.74, 0.17, 4), wm, -0.2, 0.085, -0.2).rotation.y = 0.1;
    const upper = add(g, waffleGeo(0.74, 0.17, 4), wm, -0.17, 0.235, -0.22); upper.rotation.y = -0.14;
    const syrup = syrupMat();
    for (const [x, z] of [[-0.244, 0.081], [-0.244, -0.081], [-0.081, -0.244]]) RB(upper, 0.105, 0.04, 0.105, 0.018, syrup, x, 0.05, z, 2);
    RB(upper, 0.15, 0.05, 0.14, 0.018, butterMat(), -0.21, 0.108, -0.14, 3).rotation.set(0.05, 0.4, 0.04);
    const lean = sub(g, 0.1, 0, 0.26); lean.rotation.set(1.13, -0.2, 0, "YXZ");
    add(lean, waffleGeo(0.8, 0.17, 4), wm);
    ground(lean);
    eyesAt(lean, 0.085, [[-0.176, 0.088, -0.176, 0, 1, 0], [0.176, 0.088, -0.176, 0, 1, 0]]); // grid face = +Y of lean
  },
  // Two crusty baguettes, one resting across the other: flour-dusted, with scores that have burst open in the oven.
  baguette(g) {
    const crust = M("bakeryLoaf", { map: loafTex(), roughness: 0.78 });
    add(g, loafGeo(), crust, -0.02, 0, 0).rotation.y = 0.12;
    const top = sub(g, 0.02, 0, 0.06); top.rotation.set(0, 0.62, 0.39, "YXZ"); top.scale.setScalar(0.93);
    add(top, loafGeo(), crust);
    ground(top);
    eyesAt(top, 0.08, [[-0.05, 0.115, 0.136, 0, 0.34, 0.94], [0.15, 0.115, 0.136, 0, 0.34, 0.94]]); // crust normal in the frame of top
    const crumb = mat("bakeryCrumb", 0xb9792a, 0.8);
    for (const [x, z, r] of [[0.42, 0.34, 0.022], [0.2, 0.46, 0.016], [-0.1, 0.5, 0.02], [0.55, 0.2, 0.014]]) S(g, r * 0.8, crumb, x, r * 0.3, z, 1.2, 0.5, 0.9, 8, 6);
  },
  // Cherry pie: crimped golden crust, a woven lattice over glossy red filling, and a pair of cherries on top.
  pie(g) {
    const crust = M("bakeryPieCrust", { map: fadeTex("bakeryPieCrustTex", [[0, "#d69a40"], [0.5, "#c47e26"], [1, "#a25c14"]]), roughness: 0.7 });
    const pastry = M("bakeryPastry", { map: dustTex("bakeryPastryTex", "#cf8a28", ["#a96a1a", "#e6ae50", "#98570f"], 1300), roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.5 }, Phys);
    lathe(g, [[0, 0], [0.44, 0], [0.47, 0.02], [0.535, 0.25], [0.5, 0.275], [0, 0.275]], crust, 64);
    const dome = (x: number, z: number) => 0.262 + 0.085 * Math.max(0, 1 - (x * x + z * z) / 0.25);
    lathe(g, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [0.5 * (1 - i / 8), dome(0.5 * (1 - i / 8), 0)]), gloss("bakeryCherryFill", 0xb0101e, 0.12, { emissive: 0x5a0008, emissiveIntensity: 0.4 }), 48);
    const fruit = gloss("bakeryPieCherry", 0x8f0c1c, 0.1, { emissive: 0x4a0008, emissiveIntensity: 0.35 });
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { // cherries showing in the gaps of the lattice
      const x = i * 0.2, z = j * 0.2;
      if (x * x + z * z < 0.21) S(g, 0.05, fruit, x, dome(x, z) + 0.008, z, 1, 0.75, 1, 12, 8);
    }
    for (const [dir, lift] of [[0, 0.012], [1, 0.03]]) for (const off of [-0.3, -0.1, 0.1, 0.3]) {
      const L = 2 * Math.sqrt(0.26 - off * off) - 0.02;
      const sg = dir ? new THREE.BoxGeometry(0.095, 0.022, L, 2, 1, 18) : new THREE.BoxGeometry(L, 0.022, 0.095, 18, 1, 2);
      sg.translate(dir ? off : 0, 0, dir ? 0 : off);
      const pos = sg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + dome(pos.getX(i), pos.getZ(i)) + lift); // drape it over the filling
      sg.computeVertexNormals();
      add(g, sg, pastry);
    }
    const rim = new THREE.TorusGeometry(0.505, 0.058, 12, 110); rim.rotateX(Math.PI / 2);
    add(g, flute(rim, 22, 0.035), pastry, 0, 0.272, 0).scale.y = 0.85;
    const ch = cherryRed(), stem = mat("bakeryStem", 0x5a7a22, 0.6);
    S(g, 0.075, ch, -0.065, 0.455, 0.05, 1, 0.95, 1, 18, 14); S(g, 0.07, ch, 0.075, 0.45, -0.01, 1, 0.95, 1, 18, 14);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(-0.065, 0.52, 0.05), V3(-0.05, 0.6, 0.03), V3(0.03, 0.64, 0)), 8, 0.008, 6), stem);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0.075, 0.51, -0.01), V3(0.08, 0.59, -0.01), V3(0.03, 0.64, 0)), 8, 0.008, 6), stem);
    S(g, 0.07, mat("bakeryLeaf", 0x3f9a34, 0.5), 0.09, 0.645, 0.01, 1, 0.16, 0.5, 12, 8).rotation.set(0, 0.3, -0.25);
    eyesAt(g, 0.08, [[-0.1, 0.14, 0.496, -0.2, -0.25, 0.95], [0.1, 0.14, 0.496, 0.2, -0.25, 0.95]]);
  },
  // Three-tier wedding cake: ivory and blush fondant, piped swags and rope borders, a cascade of sugar roses, a gold heart on top.
  weddingcake(g) {
    const ivory = M("bakeryFondant", { color: 0xfff0da, roughness: 0.6, sheen: 0.4, sheenColor: 0xffffff }, Phys);
    const blush = M("bakeryFondantPink", { color: 0xffb3cc, roughness: 0.6, sheen: 0.4, sheenColor: 0xffffff }, Phys);
    const ivoryBand = M("bakerySwagIvory", { map: swagTex("bakerySwagIvoryTex", "#fff0da", "#ff7fa8", "#ff5b8f"), roughness: 0.6 });
    const blushBand = M("bakerySwagPink", { map: swagTex("bakerySwagPinkTex", "#ffb3cc", "#ffffff", "#fff6e6"), roughness: 0.6 });
    const pinkPipe = mat("bakeryPipingPink", 0xff7fa8, 0.5), whitePipe = mat("bakeryPipingWhite", 0xfffaf0, 0.5);
    const tier = (r: number, h: number, y: number, body: THREE.Material, band: THREE.Material, trim: THREE.Material, n: number) => {
      add(g, pillowCyl(r, h, 0.04, 0), body, 0, y, 0);
      const bg = new THREE.CylinderGeometry(r + 0.004, r + 0.004, h - 0.1, 64, 1, true), uv = bg.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n);
      add(g, bg, band, 0, y + h / 2 + 0.01, 0);
      const rope = (rr: number, tube: number, yy: number) => { // piped rope border
        const t = new THREE.TorusGeometry(rr, tube, 10, 120); t.rotateX(Math.PI / 2);
        add(g, flute(t, Math.round(rr * 58), 0.035), trim, 0, yy, 0);
      };
      rope(r + 0.012, 0.04, y + 0.032); rope(r - 0.018, 0.024, y + h - 0.004);
    };
    tier(0.54, 0.34, 0, ivory, ivoryBand, pinkPipe, 12);
    tier(0.4, 0.3, 0.34, blush, blushBand, whitePipe, 9);
    tier(0.27, 0.26, 0.64, ivory, ivoryBand, pinkPipe, 6);
    const deep = M("bakeryRoseDeep", { color: 0xd81b4a, roughness: 0.45, sheen: 0.5, sheenColor: 0xffc0d8, emissive: 0x5a0018, emissiveIntensity: 0.3 }, Phys);
    const coral = M("bakeryRoseCoral", { color: 0xff4f86, roughness: 0.45, sheen: 0.5, sheenColor: 0xffd0e0, emissive: 0x5a1028, emissiveIntensity: 0.2 }, Phys);
    const leafM = mat("bakeryLeaf", 0x3f9a34, 0.5);
    const rose = (x: number, y: number, z: number, r: number, m: THREE.Material, a0: number) => { // rolled sugar rose
      S(g, r * 0.78, m, x, y + r * 0.3, z, 1, 0.55, 1, 14, 10);
      add(g, pipedTube(swirlCurve(r * 0.8, r * 0.1, r * 0.5, 2.3, a0), (t) => r * (0.4 - 0.16 * t) * ends(t, 0.06, 0.08), 46, 7), m, x, y + r * 0.32, z);
    };
    const leaf = (x: number, y: number, z: number, ry: number, rz: number) => { S(g, 0.07, leafM, x, y, z, 1, 0.2, 0.5, 10, 8).rotation.set(0, ry, rz); };
    // the cascade runs from the top tier down the front right to the plate
    rose(-0.1, 0.9, 0.11, 0.06, coral, 0.5); rose(0.1, 0.9, 0.12, 0.07, deep, 2.1);
    rose(0.24, 0.64, 0.25, 0.08, deep, 1.0); rose(0.34, 0.64, 0.1, 0.06, coral, 3.0);
    rose(0.39, 0.34, 0.3, 0.085, deep, 0.2); rose(0.25, 0.34, 0.43, 0.065, coral, 4.0); rose(0.5, 0.34, 0.1, 0.065, deep, 2.6);
    rose(0.5, 0, 0.44, 0.08, deep, 1.4); rose(-0.38, 0.34, 0.31, 0.07, coral, 5.0);
    leaf(0.17, 0.66, 0.32, 0.9, 0.25); leaf(0.33, 0.37, 0.4, 0.5, 0.2); leaf(0.45, 0.37, 0.2, 2.0, 0.25); leaf(0.4, 0.02, 0.52, 0.7, 0.1);
    leaf(-0.31, 0.37, 0.37, 2.4, 0.2); leaf(0.18, 0.92, 0.14, 0.2, 0.3); leaf(0.56, 0.02, 0.34, 2.2, 0.1);
    const hg = new THREE.ExtrudeGeometry(heartShape(0.27), { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 16 });
    hg.translate(0, 0, -0.02);
    add(g, hg, gold("bakeryGold", { color: 0xffd24a, metalness: 0.5, roughness: 0.3, emissive: 0x8a5600, emissiveIntensity: 0.85 }), 0, 1.005, -0.02);
    eyesAt(g, 0.085, [[-0.105, 0.5, 0.412, -0.25, 0, 0.97], [0.105, 0.5, 0.412, 0.25, 0, 0.97]]);
  },
};
