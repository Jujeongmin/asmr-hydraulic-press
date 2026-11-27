// Zone 17: Veggie Garden. crisp vegetables snap, soft ones squash.
import { THREE, M, Phys, V3, add, S, C, sub, mat, gloss, taperTube, flute, canvasTex, fadeTex, eyesAt, type Builder, type G } from "./kit";

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type Prof = (t: number) => readonly [number, number];

// ---------- local geometry helpers ----------
/** Average the normals of vertex pairs that share a seam, so a closed surface shades without a line. */
function weld(geo: THREE.BufferGeometry, n: number, a: (k: number) => number, b: (k: number) => number) {
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  for (let k = 0; k < n; k++) {
    const i = a(k), j = b(k);
    const x = nor.getX(i) + nor.getX(j), y = nor.getY(i) + nor.getY(j), z = nor.getZ(i) + nor.getZ(j), l = Math.hypot(x, y, z) || 1;
    nor.setXYZ(i, x / l, y / l, z / l); nor.setXYZ(j, x / l, y / l, z / l);
  }
}
/** Grid surface from a function of (u, v), both 0..1 (u = around / across, v = along). `closed` hides the u seam. */
function surf(nu: number, nv: number, f: (u: number, v: number, p: THREE.Vector3) => void, closed = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i / nu, j / nv, p); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (closed) weld(g, nv + 1, (k) => k * (nu + 1), (k) => k * (nu + 1) + nu);
  return g;
}
/** Smooth outline through a few [radius, height] points, read by t = 0..1. */
function profile(pts: number[][]): Prof {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))), v = new THREE.Vector2();
  return (t) => { c.getPoint(t, v); return [Math.max(0.0005, v.x), v.y]; };
}
/** Body of revolution. `mod(angle, t)` scales the radius (lobes, ridges); `bend(y)` pushes it sideways (curved necks). */
function body(prof: Prof, nu = 48, nv = 36, mod?: (a: number, t: number) => number, bend?: (y: number) => number) {
  return surf(nu, nv, (u, v, p) => {
    const a = u * TAU, [r, y] = prof(v), k = mod ? mod(a, v) : 1;
    p.set(Math.cos(a) * r * k + (bend ? bend(y) : 0), y, Math.sin(a) * r * k);
  }, true);
}
/** Lumpy ball (broccoli floret). */
function lumpGeo(r: number, amp: number, freq: number, seed: number, ws = 28, hs = 18) {
  const geo = new THREE.SphereGeometry(r, ws, hs), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r, y = pos.getY(i) / r, z = pos.getZ(i) / r;
    const k = 1 + amp * (Math.sin(x * freq + seed) * Math.cos(y * freq + seed * 1.3) + Math.sin(z * freq + seed * 2.1) * Math.cos(x * freq * 0.7 + seed));
    pos.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  weld(geo, hs + 1, (k) => k * (ws + 1), (k) => k * (ws + 1) + ws);
  return geo;
}
/** Drop a tilted group so its lowest point rests on the plate. */
function settle(grp: THREE.Object3D, y = 0) {
  let min = Infinity; const v = new THREE.Vector3();
  const walk = (o: THREE.Object3D, parent: THREE.Matrix4) => {
    o.updateMatrix(); const m = parent.clone().multiply(o.matrix);
    const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (geo) { const p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); if (v.y < min) min = v.y; } }
    o.children.forEach((c) => walk(c, m));
  };
  walk(grp, new THREE.Matrix4());
  if (min < Infinity) grp.position.y += y - min;
  return grp;
}
/** Eye spots given in the space of a direct child group: [x, y, z, nx, ny, nz]. */
function eyesOn(g: G, grp: THREE.Object3D, r: number, pts: number[][]) {
  grp.updateMatrix();
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  eyesAt(g, r, pts.map(([x, y, z, nx, ny, nz]) => {
    p.set(x, y, z).applyMatrix4(grp.matrix); n.set(nx, ny, nz).applyQuaternion(grp.quaternion).normalize();
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
/** Stand a group that was modelled along +y between two points (its origin goes to `from`). */
function aim(grp: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  grp.position.copy(from); grp.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
  return grp;
}

// ---------- shapes ----------
/** Carrot along +y: pointed tip at y = 0, rounded shoulder at about 0.9 len. */
function carrotGeo(len: number, r: number, seed: number) {
  return surf(20, 30, (u, v, p) => {
    const a = u * TAU;
    let rr = r * (0.1 + 0.9 * Math.pow(v, 0.62)) * Math.min(1, v / 0.04), y = v * len;
    if (v > 0.9) { const s = ((v - 0.9) / 0.1) * (Math.PI / 2); rr = Math.max(0.0005, rr * Math.cos(s)); y = len * 0.9 + r * 0.42 * Math.sin(s); }
    p.set(Math.cos(a) * rr + Math.sin(v * 5 + seed) * r * 0.1, y, Math.sin(a) * rr);
  }, true);
}
/** Feathery carrot top: a thin stalk that opens into a jagged blade. Along +y, facing +z. */
function frondGeo(len: number, w: number, seed: number) {
  return surf(8, 28, (u, v, p) => {
    const s = u * 2 - 1;
    const blade = v < 0.2 ? 0.1 : 0.1 + 0.9 * Math.pow(Math.sin(((v - 0.2) / 0.8) * Math.PI), 0.6) * (0.5 + 0.5 * Math.abs(Math.sin(v * 17 + seed)));
    p.set(s * w * blade, v * len, Math.sin(v * 2.4 + seed) * len * 0.1 - s * s * w * blade * 0.35);
  });
}
const CORN_L = 0.95, CORN_R = 0.215;
/** Corn cob radius along its length (0 = stem end, 1 = tip). */
function cobR(v: number) {
  let r = CORN_R * (1 - 0.45 * Math.pow(smooth(0.5, 1, v), 1.5));
  if (v < 0.08) r *= Math.sqrt(1 - (1 - v / 0.08) ** 2);
  if (v > 0.95) r *= Math.sqrt(Math.max(0, 1 - ((v - 0.95) / 0.05) ** 2));
  return Math.max(0.0008, r);
}
const DENTS = [[0.3, 0.5, 0.81], [-0.5, 0.3, 0.81], [0.7, -0.1, 0.7], [-0.2, 0.9, 0.39], [0.5, 0.8, -0.33], [-0.8, 0.4, -0.45], [0.1, -0.3, 0.95]];
/** A point on the lumpy potato skin in direction (dx, dy, dz); the long axis is x. */
function potatoPoint(dx: number, dy: number, dz: number, sx: number, sy: number, sz: number, seed: number, p: THREE.Vector3) {
  let k = 1 + 0.09 * Math.sin(2.6 * dx + seed) + 0.07 * Math.sin(3.1 * dy + seed * 2.3) * Math.cos(2.2 * dz + seed) + 0.05 * Math.sin(4.3 * dz + 1.7 * dx + seed * 3.1);
  for (const [x, y, z] of DENTS) k -= 0.045 * Math.exp(-((dx - x) ** 2 + (dy - y) ** 2 + (dz - z) ** 2) / 0.03); // dimples where the eyes sit
  return p.set(dx * sx * k, dy * sy * k + 0.12 * sy * dx * dx, dz * sz * k);
}
function potatoGeo(sx: number, sy: number, sz: number, seed: number) {
  return surf(56, 36, (u, v, p) => {
    const th = v * Math.PI, a = u * TAU;
    potatoPoint(-Math.cos(th), -Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a), sx, sy, sz, seed, p);
  }, true);
}
/** Cabbage leaf wrapped on a ball of radius R: grows from the bottom pole up to polar angle T, centred on +z. */
function cabbageLeaf(R: number, T: number, W: number, lift: number, ruf: number, seed: number, floor = -9) {
  return surf(22, 22, (u, v, p) => {
    const s = u * 2 - 1, th = 0.1 + v * (T - 0.1), e = s * s;
    const ph = s * W * Math.sqrt(1 - v ** 6) * (0.3 + 0.7 * Math.min(1, v * 3));
    const rr = R * (1 + lift * v * v + 0.03 * e * e * v) + ruf * (e * v * Math.sin(v * 13 + seed) + v * v * v * Math.sin(s * 7 + seed * 2));
    p.set(rr * Math.sin(th) * Math.sin(ph), Math.max(floor, -rr * Math.cos(th)), rr * Math.sin(th) * Math.cos(ph));
  });
}
/** Leaf with a pale midrib and side veins (v = 0 is the stem end). */
const leafTex = (key: string, lo: string, hi: string, vein: string) => canvasTex(key, 256, 256, (c, w, h) => {
  const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, lo); gr.addColorStop(0.4, hi); gr.addColorStop(1, hi);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { c.fillStyle = i % 2 ? "rgba(255,255,220,0.07)" : "rgba(0,40,0,0.07)"; c.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 5, 3 + Math.random() * 5); }
  c.strokeStyle = vein; c.fillStyle = vein; c.lineCap = "round";
  for (let k = 0; k < 9; k++) for (const sd of [-1, 1]) {
    const y0 = h * (0.97 - k * 0.1), x1 = w / 2 + sd * w * 0.49, y1 = y0 - h * 0.3;
    c.globalAlpha = 0.9; c.lineWidth = 3.4 - k * 0.25;
    c.beginPath(); c.moveTo(w / 2, y0); c.quadraticCurveTo(w / 2 + sd * w * 0.2, y0 - h * 0.08, x1, y1); c.stroke();
    c.globalAlpha = 0.5; c.lineWidth = 1.2;
    for (const f of [0.35, 0.6, 0.82]) { const x = w / 2 + (x1 - w / 2) * f, y = y0 + (y1 - y0) * f * f; c.beginPath(); c.moveTo(x, y); c.lineTo(x + sd * 6, y - h * 0.13); c.stroke(); }
  }
  c.globalAlpha = 1;
  c.beginPath(); c.moveTo(w / 2 - 10, h); c.lineTo(w / 2 + 10, h); c.lineTo(w / 2 + 1.5, h * 0.05); c.lineTo(w / 2 - 1.5, h * 0.05); c.fill();
});

export const veggies: Record<string, Builder> = {
  // A bunch of three carrots lying on the plate, leafy tops fanning out at one end.
  carrot(g) {
    const tex = canvasTex("veggiesCarrotTex", 64, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#e5600a"); gr.addColorStop(0.6, "#f47a12"); gr.addColorStop(1, "#f0861c");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { // growth rings and little scars
        c.fillStyle = i % 4 ? "rgba(170,70,6,0.55)" : "rgba(255,176,90,0.5)";
        c.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 1 + Math.random() * 1.5);
      }
    });
    const skin = M("veggiesCarrotSkin", { map: tex, roughness: 0.5, emissive: 0x4a1a00, emissiveIntensity: 0.35 });
    const green = M("veggiesCarrotTop", { color: 0x3fa032, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x0c3006, emissiveIntensity: 0.4 });
    const bunch = sub(g, 0.02, 0, 0); bunch.rotation.y = -0.5; // turned so all three show
    // fronds: [lean up, lean sideways, length]
    const one = (tip: number[], top: number[], r: number, seed: number, fronds: number[][]) => {
      const from = V3(tip[0], tip[1], tip[2]), to = V3(top[0], top[1], top[2]), len = from.distanceTo(to);
      const grp = aim(sub(bunch), from, to);
      add(grp, carrotGeo(len, r, seed), skin);
      const yt = len * 0.9 + r * 0.36, x0 = Math.sin(4.5 + seed) * r * 0.1;
      C(grp, 0.035, 0.06, 0.07, green, x0, yt + 0.01, 0, 10);
      fronds.forEach(([lean, side, l], i) => { add(grp, frondGeo(l, 0.13, seed + i * 2.3), green, x0, yt, 0).rotation.set(side, 0, -lean); });
      return { grp, len };
    };
    one([0.62, 0.045, 0.26], [-0.2, 0.14, 0.13], 0.14, 0.5, [[0.12, 0.3, 0.42], [0.5, 0.1, 0.46], [0.95, 0.35, 0.4]]);
    one([0.6, 0.045, -0.24], [-0.22, 0.135, -0.13], 0.135, 2.1, [[0.2, -0.3, 0.44], [0.7, -0.15, 0.42], [1.1, -0.35, 0.36]]);
    const top = one([0.5, 0.13, 0.03], [-0.26, 0.37, 0], 0.14, 3.7, [[0.3, 0.05, 0.44], [0.75, -0.2, 0.46], [1.15, 0.2, 0.4]]);
    settle(bunch);
    // eyes on the top carrot, on the side that faces the viewer
    top.grp.updateMatrix();
    const m = bunch.matrix.clone().multiply(top.grp.matrix), d = V3(0.1, 0.35, 0.93).transformDirection(m.clone().invert());
    d.y = 0; d.normalize();
    eyesAt(g, 0.07, [0.56, 0.78].map((v) => {
      const r = 0.14 * (0.1 + 0.9 * Math.pow(v, 0.62)) * 0.97;
      const p = V3(d.x * r + Math.sin(v * 5 + 3.7) * 0.014, v * top.len, d.z * r).applyMatrix4(m), n = d.clone().transformDirection(m);
      return [p.x, p.y, p.z, n.x, n.y, n.z];
    }));
  },
  // Corn on the cob lying down: rows of fat kernels, green husk peeled back at the stem end, a tuft of silk at the tip.
  corn(g) {
    const rows = 14, cols = 20;
    const tex = canvasTex("veggiesCornTex", 64, 64, (c, w, h) => { // one kernel, repeated
      c.fillStyle = "#c2800c"; c.fillRect(0, 0, w, h);
      const gr = c.createRadialGradient(w * 0.44, h * 0.42, 2, w / 2, h / 2, w * 0.62);
      gr.addColorStop(0, "#ffe66a"); gr.addColorStop(0.55, "#ffcd2c"); gr.addColorStop(1, "#eba212");
      c.fillStyle = gr; const r = 17, m = 3;
      c.beginPath(); c.moveTo(m + r, m); c.arcTo(w - m, m, w - m, h - m, r); c.arcTo(w - m, h - m, m, h - m, r); c.arcTo(m, h - m, m, m, r); c.arcTo(m, m, w - m, m, r); c.fill();
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rows, cols);
    const kernel = M("veggiesCornKernel", { map: tex, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.25, emissive: 0x553300, emissiveIntensity: 0.35 }, Phys);
    const huskTex = canvasTex("veggiesHuskTex", 128, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#b9d977"); gr.addColorStop(0.3, "#7fba3c"); gr.addColorStop(1, "#5a9e2c");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? "rgba(60,120,30,0.35)" : "rgba(200,235,140,0.35)"; c.fillRect(Math.random() * w, 0, 1 + Math.random() * 1.5, h); }
    });
    const husk = M("veggiesCornHusk", { map: huskTex, roughness: 0.62, side: THREE.DoubleSide });
    const grp = aim(sub(g), V3(-0.5, 0, -0.08), V3(0.4, 0, 0.1)); // local +x points down at the plate, +z at the viewer
    add(grp, surf(rows * 6, cols * 4, (u, v, p) => {
      const a = u * TAU, fa = (u * rows) % 1, fv = (v * cols) % 1;
      const dome = Math.max(0, (1 - (2 * fa - 1) ** 2) * (1 - (2 * fv - 1) ** 2));
      const r = cobR(v) * (1 - 0.08 * (1 - Math.pow(dome, 0.35)));
      p.set(Math.cos(a) * r, v * CORN_L, Math.sin(a) * r);
    }, true), kernel);
    // husk leaves: [angle round the cob, length, how far the tip peels away, half width]
    [[0, 0.62, 0, 0.8], [1.15, 0.4, 0.55, 0.7], [2.4, 0.44, 0.7, 0.7], [3.6, 0.6, 0.5, 0.75], [4.9, 0.66, 0.3, 0.8]].forEach(([a0, hf, flare, W], k) => {
      const hl = hf * CORN_L, off = 0.014 + (k % 3) * 0.008;
      add(grp, surf(10, 18, (u, v, p) => {
        const s = u * 2 - 1, y = hl * (v - 0.18 * flare * v ** 3);
        const a = a0 + s * W * (1 - Math.pow(v, 1.7)) + 0.2 * v * (k % 2 ? 1 : -1);
        const rr = cobR(y / CORN_L) + off + flare * CORN_R * Math.pow(smooth(0.3, 1, v), 1.6) + 0.012 * s * s * v;
        p.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      }), husk);
    });
    C(grp, 0.055, 0.045, 0.12, mat("veggiesCornStub", 0xa9cf6a, 0.7), 0, -0.035, 0, 12);
    const silk = mat("veggiesCornSilk", 0xe6cf8a, 0.7);
    for (let k = 0; k < 6; k++) { // silk strands hanging out of the tip
      const a = k * 1.9 + 0.4, l = 0.12 + (k % 3) * 0.035, sx = Math.cos(a), sz = Math.sin(a);
      add(grp, taperTube(new THREE.QuadraticBezierCurve3(V3(sx * 0.03, CORN_L - 0.03, sz * 0.03), V3(sx * 0.06, CORN_L + l * 0.6, sz * 0.06), V3(sx * 0.11 + 0.05, CORN_L + l, sz * 0.11)), (t) => 0.016 - 0.01 * t, 8, 5), silk);
    }
    settle(grp);
    const ea = Math.PI / 2 + 0.45; // on the kernels, a little above the middle
    eyesOn(g, grp, 0.08, [0.57, 0.76].map((v) => { const r = cobR(v) * 0.985; return [Math.cos(ea) * r, v * CORN_L, Math.sin(ea) * r, Math.cos(ea), 0.1, Math.sin(ea)]; }));
  },
  // Broccoli standing like a little tree: thick pale stalk, branches, a crown of knobbly dark florets.
  broccoli(g) {
    const stalk = M("veggiesBrocStalk", { map: fadeTex("veggiesBrocStalkTex", [[0, "#c2dc86"], [0.45, "#93c24f"], [1, "#5c9a33"]]), roughness: 0.6 });
    const branch = mat("veggiesBrocBranch", 0x86b848, 0.6);
    const tex = canvasTex("veggiesBrocTex", 256, 256, (c, w, h) => { // tight little buds
      c.fillStyle = "#1f6420"; c.fillRect(0, 0, w, h);
      const cols = ["#2f8a2a", "#3d9c33", "#27782a", "#4fae3e"];
      for (let i = 0; i < 1500; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 2.5 + Math.random() * 3.5;
        c.fillStyle = "#184f1c"; c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.fill();
        c.fillStyle = cols[i % 4]; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
        c.fillStyle = "rgba(170,230,120,0.35)"; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, TAU); c.fill();
      }
    });
    const top = M("veggiesBrocTop", { map: tex, bumpMap: tex, bumpScale: 2.5, roughness: 0.88, emissive: 0x0a3008, emissiveIntensity: 0.4 });
    add(g, body(profile([[0, 0], [0.125, 0], [0.16, 0.025], [0.15, 0.13], [0.14, 0.27], [0.17, 0.4], [0.24, 0.52], [0.1, 0.58], [0, 0.58]]), 28, 22, (a) => 1 + 0.035 * Math.cos(a * 5 + 1)), stalk);
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 + (k * TAU) / 6, cx = Math.cos(a), sz = Math.sin(a);
      add(g, taperTube(new THREE.QuadraticBezierCurve3(V3(cx * 0.06, 0.34, sz * 0.06), V3(cx * 0.2, 0.42, sz * 0.2), V3(cx * 0.3, 0.6, sz * 0.3)), (t) => 0.075 - 0.02 * t, 8, 8), branch);
    }
    const floret = (x: number, y: number, z: number, r: number, seed: number, amp = 0.1) => { add(g, lumpGeo(r, amp, 7, seed), top, x, y, z).rotation.set(seed, seed * 2, 0); };
    floret(0, 0.66, 0.27, 0.24, 0, 0.05);                                  // front one carries the face
    for (let k = 1; k < 6; k++) { const a = Math.PI / 2 + (k * TAU) / 6; floret(Math.cos(a) * 0.27, 0.64 + (k % 2) * 0.04, Math.sin(a) * 0.27, 0.22 + (k % 3) * 0.015, k); }
    floret(0, 0.84, -0.02, 0.26, 7);
    for (let k = 0; k < 5; k++) { const a = 0.3 + (k * TAU) / 5; floret(Math.cos(a) * 0.17, 0.81 + (k % 2) * 0.03, Math.sin(a) * 0.17, 0.18, 10 + k); }
    for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + ((k + 0.5) * TAU) / 6; floret(Math.cos(a) * 0.37, 0.55 + (k % 2) * 0.03, Math.sin(a) * 0.37, 0.12, 20 + k); }
    eyesAt(g, 0.085, [[-0.1, 0.71, 0.487, -0.42, 0.21, 0.88], [0.1, 0.71, 0.487, 0.42, 0.21, 0.88]]);
  },
  // Golden onion: squat bulb in papery streaked skin, a dry twisted neck, one flake of skin peeling away.
  onion(g) {
    const tex = canvasTex("veggiesOnionTex", 512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#edc27a"); gr.addColorStop(0.18, "#dc9130"); gr.addColorStop(0.7, "#c9741a"); gr.addColorStop(1, "#b58a4a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 170; i++) {
        const x = Math.random() * w;
        c.strokeStyle = i % 3 ? "rgba(140,70,10,0.4)" : "rgba(255,214,130,0.45)"; c.lineWidth = 0.8 + Math.random() * 2.4;
        c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.7, x + (Math.random() - 0.5) * 8, h); c.stroke();
      }
    });
    const skin = M("veggiesOnionSkin", { map: tex, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.3, emissive: 0x3a1c00, emissiveIntensity: 0.3 }, Phys);
    const prof = profile([[0, 0], [0.12, 0.005], [0.24, 0.035], [0.34, 0.11], [0.42, 0.23], [0.445, 0.36], [0.42, 0.48], [0.35, 0.59], [0.25, 0.67], [0.16, 0.73], [0.1, 0.78], [0.065, 0.84], [0.045, 0.91], [0.03, 0.97], [0, 0.985]]);
    const grp = sub(g); grp.rotation.set(0.05, 0, 0.1);
    add(grp, body(prof, 56, 44, (a) => 1 + 0.012 * Math.cos(a * 9)), skin).rotation.y = Math.PI / 2; // texture seam to the back
    add(grp, taperTube(new THREE.QuadraticBezierCurve3(V3(0, 0.92, 0), V3(0.01, 1.03, 0), V3(0.09, 1.09, 0.03)), (t) => 0.032 - 0.024 * t, 10, 8), mat("veggiesOnionDry", 0xc9a264, 0.8));
    add(grp, surf(10, 12, (u, v, p) => { // a flake of dry skin curling away
      const a = 0.5 + (u - 0.5) * 0.7 * (1 - v * v), [r, y] = prof(0.3 + v * 0.24);
      const rr = r + 0.008 + 0.09 * v * v;
      p.set(Math.cos(a) * rr, y + 0.02 * v * v, Math.sin(a) * rr);
    }), M("veggiesOnionPeel", { map: tex, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x7a5210, emissiveIntensity: 0.55 }));
    settle(grp);
    eyesOn(g, grp, 0.1, [[-0.12, 0.42, 0.418, -0.27, 0.05, 0.96], [0.12, 0.42, 0.418, 0.27, 0.05, 0.96]]);
  },
  // Two knobbly potatoes, a big one and a small one beside it: dusty tan skin, freckles and eyes.
  potato(g) {
    const tex = canvasTex("veggiesPotatoTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#b78b52"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { c.fillStyle = i % 2 ? "rgba(140,92,44,0.16)" : "rgba(232,190,120,0.2)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 26, 0, TAU); c.fill(); }
      for (let i = 0; i < 1500; i++) { c.fillStyle = i % 3 ? "rgba(110,70,30,0.5)" : "rgba(240,208,150,0.5)"; const s = 0.8 + Math.random() * 1.8; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
      for (let i = 0; i < 16; i++) { // eyes: a dark dimple with a pale lip
        const x = Math.random() * w, y = 30 + Math.random() * (h - 60);
        c.fillStyle = "rgba(84,52,22,0.75)"; c.beginPath(); c.ellipse(x, y, 5, 2.6, 0, 0, TAU); c.fill();
        c.strokeStyle = "rgba(236,200,140,0.7)"; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y + 1, 6, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      }
    });
    const skin = M("veggiesPotatoSkin", { map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.92 });
    const big = sub(g, -0.08, 0, -0.04); big.rotation.set(0.1, 0.2, 0.06);
    add(big, potatoGeo(0.47, 0.33, 0.37, 1.3), skin); settle(big);
    const small = sub(g, 0.36, 0, 0.32); small.rotation.set(0.3, -0.8, -0.2);
    add(small, potatoGeo(0.28, 0.19, 0.22, 4.1), skin); settle(small);
    const p = new THREE.Vector3();
    eyesOn(g, big, 0.085, [-1, 1].map((s) => {
      const d = V3(s * 0.21 - 0.17, 0.22, 0.95).normalize(); potatoPoint(d.x, d.y, d.z, 0.47, 0.33, 0.37, 1.3, p);
      return [p.x, p.y, p.z, d.x / 0.47, d.y / 0.33, d.z / 0.37];
    }));
  },
  // Red bell pepper: four glossy lobes, a dimple on top with a thick green stem.
  pepper(g) {
    const red = gloss("veggiesPepperRed", 0xd6141c, 0.16, { emissive: 0x420000, emissiveIntensity: 0.4 });
    const green = mat("veggiesPepperStem", 0x4a9a2c, 0.5);
    const prof = profile([[0, 0.09], [0.1, 0.04], [0.21, 0], [0.3, 0.04], [0.35, 0.16], [0.385, 0.34], [0.41, 0.52], [0.415, 0.66], [0.38, 0.77], [0.3, 0.83], [0.19, 0.84], [0.1, 0.8], [0.04, 0.76], [0, 0.755]]);
    const grp = sub(g, -0.06, 0, 0); grp.rotation.set(0.06, 0, -0.1);
    add(grp, body(prof, 64, 44, (a) => 0.87 + 0.13 * Math.pow(Math.abs(Math.cos(2 * a)), 0.7) + 0.025 * Math.sin(3 * a + 1)), red);
    add(grp, flute(new THREE.ConeGeometry(0.15, 0.1, 20, 1), 5, 0.14), green, 0, 0.79, 0);
    add(grp, taperTube(new THREE.QuadraticBezierCurve3(V3(0, 0.76, 0), V3(0, 0.92, 0), V3(0.08, 1, 0.02)), (t) => 0.055 - 0.014 * t + 0.02 * smooth(0.8, 1, t), 12, 10), green);
    S(grp, 0.06, mat("veggiesPepperCut", 0x8fc060, 0.7), 0.08, 1, 0.02, 1, 0.35, 1, 12, 8).rotation.z = -0.8;
    settle(grp);
  },
  // Two cucumbers, one propped across the other: dark bumpy skin with pale streaks toward the blossom end.
  cucumber(g) {
    const tex = canvasTex("veggiesCukeTex", 256, 128, (c, w, h) => { // x runs along the cucumber
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#1f6a26"); gr.addColorStop(0.6, "#2c7f2c"); gr.addColorStop(1, "#6aa83e");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) { // pale streaks fading in from the blossom end
        const y = (i + Math.random() * 0.6) * (h / 16), l = w * (0.25 + Math.random() * 0.5);
        const sg = c.createLinearGradient(w - l, 0, w, 0); sg.addColorStop(0, "rgba(190,225,120,0)"); sg.addColorStop(1, "rgba(200,232,130,0.6)");
        c.fillStyle = sg; c.fillRect(w - l, y, l, 2 + Math.random() * 2.5);
      }
      for (let i = 0; i < 260; i++) { // warts
        const x = Math.random() * w, y = Math.random() * h;
        c.fillStyle = "rgba(20,70,24,0.55)"; c.beginPath(); c.arc(x, y, 2.2, 0, TAU); c.fill();
        c.fillStyle = "rgba(170,215,120,0.75)"; c.beginPath(); c.arc(x - 0.4, y - 0.4, 1.2, 0, TAU); c.fill();
      }
    });
    const skin = M("veggiesCukeSkin", { map: tex, bumpMap: tex, bumpScale: 2, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, emissive: 0x062a08, emissiveIntensity: 0.35 }, Phys);
    const stem = mat("veggiesCukeStem", 0x7a8f3a, 0.8), tip = mat("veggiesCukeTip", 0xc9b06a, 0.8);
    const pile = sub(g); pile.scale.setScalar(1.08);
    const one = (p0: THREE.Vector3, pm: THREE.Vector3, p1: THREE.Vector3, R: number) => {
      const curve = new THREE.QuadraticBezierCurve3(p0, pm, p1), tub = 44, rad = 16;
      const geo = taperTube(curve, (t) => { const e = Math.min(t, 1 - t) / 0.08; return Math.max(0.002, R * (0.86 + 0.14 * Math.sin(t * Math.PI)) * (e < 1 ? Math.sqrt(1 - (1 - e) ** 2) : 1)); }, tub, rad);
      weld(geo, tub + 1, (k) => k * (rad + 1), (k) => k * (rad + 1) + rad);
      add(pile, geo, skin);
      S(pile, R * 0.2, stem, p0.x, p0.y, p0.z, 1, 1, 1, 10, 8); S(pile, R * 0.16, tip, p1.x, p1.y, p1.z, 1, 1, 1, 10, 8);
    };
    one(V3(-0.56, 0.14, 0.02), V3(0, 0.14, 0.14), V3(0.56, 0.14, -0.04), 0.14);
    one(V3(-0.5, 0.065, 0.36), V3(-0.1, 0.33, 0.14), V3(0.3, 0.572, -0.14), 0.115);
    eyesOn(g, pile, 0.07, [[0.22, 0.207, 0.158, 0, 0.5, 0.87], [0.38, 0.205, 0.12, 0.05, 0.5, 0.87]]);
  },
  // Eggplant standing on its fat end: glossy deep purple, curved neck, a green star cap and stalk.
  eggplant(g) {
    const skin = gloss("veggiesEggplantSkin", 0x4c1878, 0.14, { emissive: 0x1e0636, emissiveIntensity: 0.5 });
    const green = M("veggiesEggplantCap", { color: 0x4d8a34, roughness: 0.6, side: THREE.DoubleSide });
    const prof = profile([[0, 0], [0.13, 0.005], [0.25, 0.05], [0.315, 0.15], [0.335, 0.28], [0.32, 0.42], [0.27, 0.56], [0.21, 0.68], [0.165, 0.78], [0.14, 0.86], [0.12, 0.92], [0.08, 0.96], [0, 0.97]]);
    const bend = (y: number) => 0.13 * (y / 0.97) ** 2;
    const tab = Array.from({ length: 121 }, (_, i) => prof(i / 120));
    const rAt = (y: number) => { for (let i = 1; i < tab.length; i++) if (tab[i][1] >= y) { const [r0, y0] = tab[i - 1], [r1, y1] = tab[i]; return r0 + (r1 - r0) * ((y - y0) / (y1 - y0 || 1)); } return 0.001; };
    const grp = sub(g, -0.03, 0, 0); grp.rotation.z = 0.04;
    add(grp, body(prof, 48, 44, undefined, bend), skin);
    add(grp, surf(50, 10, (u, v, p) => { // cap with five pointed sepals hugging the neck
      const a = u * TAU, y = 0.972 - v * (0.09 + 0.15 * Math.pow(0.5 + 0.5 * Math.cos(5 * a + 0.6), 2)), r = rAt(y) + 0.012 + 0.014 * v;
      p.set(Math.cos(a) * r + bend(y), y + 0.004, Math.sin(a) * r);
    }, true), green);
    add(grp, taperTube(new THREE.QuadraticBezierCurve3(V3(0.125, 0.95, 0), V3(0.16, 1.06, 0), V3(0.24, 1.12, 0.02)), (t) => 0.05 - 0.012 * t + 0.012 * smooth(0.8, 1, t), 10, 10), green);
    S(grp, 0.05, mat("veggiesEggplantCut", 0x9cb86a, 0.7), 0.24, 1.12, 0.02, 1, 0.35, 1, 12, 8).rotation.z = -0.9;
    settle(grp);
    eyesOn(g, grp, 0.09, [[-0.092, 0.36, 0.311, -0.33, 0.05, 0.94], [0.128, 0.36, 0.311, 0.33, 0.05, 0.94]]);
  },
  // Three brown mushrooms: a big one, a little one, and one tipped over so the gills show.
  mushroom(g) {
    const capTex = canvasTex("veggiesShroomCapTex", 256, 256, (c, w, h) => { // pale at the rim, browner on top, soft mottling
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#e6c08e"); gr.addColorStop(0.22, "#c98d52"); gr.addColorStop(0.65, "#a8683a"); gr.addColorStop(1, "#96562c");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 220; i++) { c.fillStyle = i % 2 ? "rgba(120,70,30,0.12)" : "rgba(240,200,150,0.14)"; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 8, 2 + Math.random() * 4, 0, 0, TAU); c.fill(); }
    });
    const cap = M("veggiesShroomCap", { map: capTex, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }, Phys);
    const stem = M("veggiesShroomStem", { map: fadeTex("veggiesShroomStemTex", [[0, "#cbb089"], [0.25, "#ead9bb"], [1, "#f0e2c8"]]), roughness: 0.75 });
    const gillTex = canvasTex("veggiesShroomGill", 256, 16, (c, w, h) => { c.fillStyle = "#9a6646"; c.fillRect(0, 0, w, h); c.fillStyle = "#5c3824"; for (let x = 0; x < w; x += 4) c.fillRect(x, 0, 1.6, h); });
    const gills = M("veggiesShroomGills", { map: gillTex, roughness: 0.85, side: THREE.DoubleSide });
    const one = (x: number, z: number, s: number, rx: number, ry: number, rz: number) => {
      const grp = sub(g, x, 0, z); grp.scale.setScalar(s); grp.rotation.set(rx, ry, rz, "YXZ");
      add(grp, body(profile([[0, 0], [0.1, 0], [0.128, 0.04], [0.108, 0.16], [0.092, 0.3], [0.088, 0.37]]), 24, 14), stem);
      add(grp, body(profile([[0.088, 0.365], [0.16, 0.345], [0.23, 0.335], [0.275, 0.33]]), 40, 4), gills);
      add(grp, body(profile([[0.265, 0.332], [0.315, 0.31], [0.348, 0.345], [0.352, 0.41], [0.32, 0.5], [0.24, 0.585], [0.12, 0.63], [0, 0.642]]), 40, 22, (a) => 1 + 0.015 * Math.sin(a * 3 + x * 9)), cap);
      return settle(grp);
    };
    const big = one(0, -0.13, 1.06, 0, 0, 0.03);
    one(-0.38, 0.19, 0.74, 0.08, 2, 0.14);
    one(0.4, 0.27, 0.64, -1.0, 0.4, 0);
    eyesOn(g, big, 0.09, [[-0.105, 0.43, 0.334, -0.3, 0.1, 0.95], [0.105, 0.43, 0.334, 0.3, 0.1, 0.95]]);
  },
  // Giant cabbage (zone finale): a heavy round head of tightly wrapped leaves, big veined outer leaves opening round it.
  cabbage(g) {
    const mk = (key: string, lo: string, hi: string, vein: string, em: number) => {
      const t = leafTex(key + "Tex", lo, hi, vein);
      return M(key, { map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.5, side: THREE.DoubleSide, emissive: em, emissiveIntensity: 0.35 });
    };
    const inner = mk("veggiesCabbageInner", "#e4efae", "#b4d862", "#f2f8d2", 0x1c3000);
    const mid = mk("veggiesCabbageMid", "#cfe690", "#86c048", "#e6f4bc", 0x143000);
    const outer = mk("veggiesCabbageOuter", "#a8d272", "#2f8a2c", "#d2ecaa", 0x0a2a04);
    const yc = 0.56, head = sub(g, 0, yc, 0);
    S(head, 0.468, mat("veggiesCabbageCore", 0xc4e070, 0.6), 0, 0, 0);
    // wrapped head leaves, inside to outside: [radius, how far over the top, half width, tilt x, tilt z, turn]
    const wraps = [[0.48, 2.95, 1.2, 0.2, 0.1, 2.6], [0.492, 2.9, 1.15, -0.22, 0.12, 0.5], [0.504, 2.7, 1.1, 0.15, -0.2, 4.4], [0.516, 2.55, 1.05, -0.1, 0.2, 1.6], [0.528, 2.4, 1.1, 0.12, 0, 5.4], [0.54, 2.2, 1, 0, 0, 0.1]];
    wraps.forEach(([R, T, W, tx, tz, ry], i) => { add(head, cabbageLeaf(R, T, W, 0, 0.007, i * 1.9), i < 3 ? inner : mid).rotation.set(tx, ry, tz, "YXZ"); });
    // loose outer leaves cupping the head, low in front so the face shows: [how far up, lift away from the head, turn]
    const loose = [[1.15, 0.26, -0.2], [1.95, 0.14, 1.25], [2.15, 0.16, 2.3], [2.25, 0.15, 3.3], [2.1, 0.17, 4.3], [1.7, 0.16, 5.25]];
    loose.forEach(([T, lift, ry], i) => { add(head, cabbageLeaf(0.556 + (i % 2) * 0.009, T, 0.85, lift, 0.03, 3 + i * 2.7, -yc + 0.003), outer).rotation.y = ry; });
    for (const [ry, sd] of [[0.65, 1], [-1.05, 2]]) add(head, cabbageLeaf(0.578, 1.08, 0.8, 0.3, 0.035, sd * 5, -yc + 0.006), outer).rotation.y = ry; // two lying flat on the plate
    const drop = M("veggiesCabbageDrop", { color: 0xf2fff4, roughness: 0.03, transparent: true, opacity: 0.6, clearcoat: 1 }, Phys);
    for (const [x, y, z, r] of [[0.324, 0.216, 0.373, 0.03], [-0.238, 0.324, 0.362, 0.024], [-0.389, -0.054, 0.378, 0.026]]) S(head, r, drop, x, y, z, 1, 0.8, 1, 10, 8);
    eyesAt(g, 0.12, [[-0.145, yc + 0.1, 0.51, -0.27, 0.19, 0.94], [0.145, yc + 0.1, 0.51, 0.27, 0.19, 0.94]]);
  },
};
