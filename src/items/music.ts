// Zone 27: Music Room. Small instruments: wood cracks, metal folds, plastic snaps.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, sub, mat, gloss, silver, taper, eyesAt, canvasTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const UP = V3(0, 1, 0);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
/** Move a loose geometry into place (rotate, then translate) before it is merged with others. */
function place<T extends THREE.BufferGeometry>(geo: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  geo.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
  return geo;
}
/** Many small pieces drawn as one mesh. */
const batch = (g: G, list: THREE.BufferGeometry[], m: THREE.Material) => add(g, mergeGeometries(list), m);
/** Loose thin rod between two points (for merging). */
function rodGeo(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 8) {
  const d = b.clone().sub(a), geo = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
  geo.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V3(1, 1, 1)));
  return geo;
}
/** Short cylinder whose flat faces look along z (knobs, discs, screws). */
function zDisc(g: G, r: number, h: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, seg = 32) {
  const o = C(g, r, r, h, m, x, y, z, seg); o.rotation.x = Math.PI / 2; return o;
}
const zDiscGeo = (r: number, h: number, x: number, y: number, z: number, seg = 16) => place(new THREE.CylinderGeometry(r, r, h, seg), x, y, z, Math.PI / 2);
/** Texture mapping straight from x / y (for faces that look along z). */
function faceUV<T extends THREE.BufferGeometry>(geo: T, w: number, h = w): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return geo;
}
/** Ring with a rounded-rectangle section, turned round the y axis: radius r0..r1, height y0..y1. */
function ringGeo(r0: number, r1: number, y0: number, y1: number, f: number, seg = 56) {
  const pts: THREE.Vector2[] = [], N = 4;
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= N; i++) { const a = a0 + (i / N) * (Math.PI / 2); pts.push(V2(cx + Math.cos(a) * f, cy + Math.sin(a) * f)); } };
  corner(r1 - f, y0 + f, -Math.PI / 2); corner(r1 - f, y1 - f, 0); corner(r0 + f, y1 - f, Math.PI / 2); corner(r0 + f, y0 + f, Math.PI);
  pts.push(pts[0].clone());
  return new THREE.LatheGeometry(pts, seg);
}
/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box.
 */
function flatten(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    m.geometry.applyMatrix4(m.matrixWorld);
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); g.add(m); m.updateMatrix();
  }
  for (const c of [...g.children]) if (!(c as THREE.Mesh).isMesh) g.remove(c);
  g.updateMatrixWorld(true);
}
/** Settle a tilted piece on the plate: move `grp` so its lowest point is at y = 0. */
function rest(grp: THREE.Object3D) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(grp, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
/** An eye spot [x, y, z, nx, ny, nz] given in the space of part `src`, turned into item space. */
function spot(g: THREE.Group, src: THREE.Object3D, p: number[]) {
  g.updateMatrixWorld(true);
  const rel = new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(src.matrixWorld);
  const a = V3(p[0], p[1], p[2]).applyMatrix4(rel), n = V3(p[3] ?? 0, p[4] ?? 0, p[5] ?? 1).transformDirection(rel);
  return [a.x, a.y, a.z, n.x, n.y, n.z];
}
/** Wood grain running along v; tiles in both directions. */
const grainTex = (key: string, base: string, dark: string, light: string) => {
  const t = canvasTex(key, 256, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      c.strokeStyle = i % 3 ? dark : light; c.globalAlpha = 0.22 + Math.random() * 0.35; c.lineWidth = 0.8 + Math.random() * 2.4;
      const x = Math.random() * w, k = (Math.random() - 0.5) * 12;
      c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + k, h * 0.33, x - k, h * 0.66, x, h); c.stroke();
    }
    c.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** Brass that stays yellow under the studio lights (the kit gold glows too pale for jingles). */
const brass = (key: string) => M(key, { color: 0xe2a11c, metalness: 0.8, roughness: 0.3, emissive: 0x5a3600, emissiveIntensity: 0.35 });
/** Chrome that keeps some grey in it instead of blowing out to white. */
const steel = (key: string) => M(key, { color: 0xb9c2ce, metalness: 0.85, roughness: 0.26, emissive: 0x20262e, emissiveIntensity: 0.3 });
const paleWood = () => M("musicPaleWood", { map: grainTex("musicPaleWoodTex", "#dfa35c", "#bd7c3c", "#f3c98f"), roughness: 0.55 });
/** Drum skin / parchment seen face-on: warm centre, darker rim, a painted ring. */
const skinTex = (key: string, ring: string) => canvasTex(key, 256, 256, (c, w) => {
  const m = w / 2, gr = c.createRadialGradient(m, m, 6, m, m, m);
  gr.addColorStop(0, "#e6c688"); gr.addColorStop(0.7, "#d9b36c"); gr.addColorStop(1, "#b8863f");
  c.fillStyle = gr; c.fillRect(0, 0, w, w);
  for (let i = 0; i < 500; i++) { c.globalAlpha = 0.12; c.fillStyle = i % 2 ? "#b08440" : "#f6e2b4"; const s = 1 + Math.random() * 4; c.fillRect(Math.random() * w, Math.random() * w, s, s); }
  c.globalAlpha = 1; c.strokeStyle = ring; c.lineWidth = 7; c.beginPath(); c.arc(m, m, m * 0.84, 0, 7); c.stroke();
  c.lineWidth = 2.5; c.beginPath(); c.arc(m, m, m * 0.75, 0, 7); c.stroke();
});

// maracas
/** Maraca head: an egg, fatter at the top, narrowing to the handle. Height 2.25 R, widest at 1.3 R; bottom at y = 0. */
function maracaHead(R: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 28; i++) {
    const th = -Math.PI / 2 + (i / 28) * Math.PI, low = th < 0;
    pts.push(V2(Math.max(0.0001, R * Math.cos(th) * (low ? 1 - 0.14 * Math.sin(th) ** 2 : 1)), 1.3 * R + (low ? 1.3 : 0.95) * R * Math.sin(th)));
  }
  return new THREE.LatheGeometry(pts, 40);
}
/** Painted bands for a maraca head (the canvas bottom is the handle end). */
const maracaTex = (key: string, base: string, band: string, zig: string, dot: string) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  const stripe = (y: number, hh: number, col: string) => { c.fillStyle = col; c.fillRect(0, y * h, w, hh * h); };
  stripe(0.38, 0.26, band); stripe(0.345, 0.035, "#fff3d0"); stripe(0.64, 0.035, "#fff3d0");
  c.strokeStyle = zig; c.lineWidth = 10; c.lineJoin = "miter"; c.beginPath();
  for (let i = 0; i <= 16; i++) { const x = (i / 16) * w, y = h * (i % 2 ? 0.425 : 0.595); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.stroke();
  c.fillStyle = dot;
  for (let i = 0; i < 10; i++) for (const y of [0.25, 0.77]) { c.beginPath(); c.ellipse(((i + 0.5) / 10) * w, y * h, 9, 7, 0, 0, 7); c.fill(); }
  stripe(0.86, 0.14, band); stripe(0, 0.11, band);
});

// harmonica
/** Stamped cover plate: flat on top, sloping down to the mouth side (+z). `up` = 1 for the top plate, -1 for the bottom one. */
function harpCover(wc: number, up: number) {
  const s = new THREE.Shape(), Y = (y: number) => y * up;
  s.moveTo(0.17, 0); s.lineTo(0.17, Y(0.11)); s.quadraticCurveTo(0.17, Y(0.16), 0.12, Y(0.16));
  s.lineTo(0, Y(0.16)); s.lineTo(-0.115, Y(0.03)); s.lineTo(-0.12, 0); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: wc, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 });
  geo.translate(0, 0, -wc / 2); geo.rotateY(Math.PI / 2); // the shape's x runs to the back, the extrusion runs along x
  return geo;
}

/** Rounded rectangle outline centred on the origin (a Shape, or a Path for a hole in one). */
function roundRect<T extends THREE.Path>(p: T, w: number, h: number, r: number): T {
  const x = w / 2, y = h / 2, q = Math.PI / 2;
  p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -q, 0, false);
  p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, q, false);
  p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, q, 2 * q, false);
  p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, 2 * q, 3 * q, false);
  return p;
}

export const music: Record<string, Builder> = {
  // A pair of painted maracas crossed in an X, heads up.
  maracas(g) {
    const R = 0.2, HL = 0.5; // head radius, handle length
    const wood = paleWood();
    const one = (footX: number, z: number, lean: number, pitch: number, key: string, base: string, band: string, zig: string, dot: string, ringCol: number) => {
      const m = sub(g, footX, 0, z); m.rotation.set(pitch, 0, lean);
      const tex = maracaTex(key + "Tex", base, band, zig, dot);
      add(m, new THREE.CylinderGeometry(0.03, 0.04, HL, 18), wood, 0, HL / 2 + 0.02, 0);
      S(m, 0.05, wood, 0, 0.04, 0, 1, 0.8, 1, 16, 12);
      const ring = gloss(key + "Ring", ringCol, 0.3);
      C(m, 0.05, 0.042, 0.05, ring, 0, HL - 0.01, 0, 20); C(m, 0.045, 0.045, 0.025, ring, 0, 0.11, 0, 18);
      add(m, maracaHead(R), M(key, { map: tex, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, Phys), 0, HL - 0.02, 0);
      rest(m);
      return m;
    };
    const a = one(-0.21, 0.045, -0.66, 0.05, "musicMaracaRed", "#e3142a", "#ffc21a", "#1f8a3a", "#fff3d0", 0x1f8a3a);
    const b = one(0.2, -0.045, 0.58, -0.04, "musicMaracaTeal", "#12a5a0", "#ffc21a", "#e3142a", "#fff3d0", 0xe3142a);
    const hy = HL - 0.02 + 1.3 * R;
    eyesAt(g, 0.085, [spot(g, b, [0, hy + 0.03, R * 0.99, 0, 0.1, 1]), spot(g, a, [0, hy + 0.03, R * 0.99, 0, 0.1, 1])]);
    flatten(g);
  },
  // Tambourine standing on its rim: wooden hoop, tacked skin, pairs of brass jingles in the slots.
  tambourine(g) {
    const R = 0.45, wall = 0.04, D = 0.2;
    const t = sub(g);
    const hoop = M("musicTambHoop", { map: grainTex("musicTambHoopTex", "#c9742c", "#a2551a", "#e39a4e"), roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }, Phys);
    const hoopGeo = ringGeo(R - wall, R, -D / 2, D / 2, 0.012, 72); hoopGeo.rotateX(Math.PI / 2);
    add(t, hoopGeo, hoop);
    // skin on the front, wrapped over the edge of the hoop and tacked down
    const skinMap = skinTex("musicTambSkinTex", "#d8362a");
    const skin = M("musicTambSkin", { map: skinMap, roughness: 0.8 });
    const edge = mat("musicTambSkinEdge2", 0xcfa860, 0.8);
    const head = new THREE.CylinderGeometry(R - 0.004, R + 0.004, 0.012, 72); head.rotateX(Math.PI / 2); faceUV(head, 2 * R);
    add(t, head, [edge, skin, edge], 0, 0, D / 2 + 0.004);
    const wrap = new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.045, 72, 1, true); wrap.rotateX(Math.PI / 2);
    add(t, wrap, edge, 0, 0, D / 2 - 0.02);
    const tacks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; tacks.push(place(new THREE.SphereGeometry(0.012, 8, 6), Math.cos(a) * (R + 0.006), Math.sin(a) * (R + 0.006), D / 2 - 0.03)); }
    batch(t, tacks, brass("musicTambTack"));
    // jingles: two cupped brass discs on a pin in every slot (none at the bottom, where it stands)
    const cup = [[0.0001, 0.018], [0.024, 0.018], [0.044, 0.013], [0.074, 0.003], [0.086, 0], [0.076, -0.004], [0.0001, -0.004]].map(([x, y]) => V2(x, y));
    const zils: THREE.BufferGeometry[] = [], slots: THREE.BufferGeometry[] = [], pins: THREE.BufferGeometry[] = [];
    for (const deg of [0, 45, 90, 135, 180, 225, 315]) {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * (R + 0.004), y = Math.sin(a) * (R + 0.004);
      for (const s of [-1, 1]) zils.push(place(new THREE.LatheGeometry(cup, 20), x, y, s * 0.014, (s * Math.PI) / 2, 0, 0));
      slots.push(place(new THREE.BoxGeometry(0.23, 0.05, 0.086), Math.cos(a) * (R - 0.024), Math.sin(a) * (R - 0.024), -0.012, 0, 0, a - Math.PI / 2));
      pins.push(zDiscGeo(0.01, 0.086, x, y, -0.012, 8));
    }
    batch(t, slots, mat("musicTambSlot", 0x3a1c0a, 0.9));
    batch(t, zils, brass("musicTambZil"));
    batch(t, pins, silver("musicTambPin"));
    t.rotation.set(-0.3, -0.24, 0, "YXZ"); rest(t);
    const ez = D / 2 + 0.011;
    eyesAt(g, 0.085, [spot(g, t, [-0.115, 0.08, ez]), spot(g, t, [0.115, 0.08, ez])]);
    flatten(g);
  },
  // Chunky harmonica: brushed-steel cover plates with a stamped label panel, a red comb with ten square holes on the mouth side.
  harmonica(g) {
    const h = sub(g);
    // its own brushed steel: soft enough not to blow out to white under the studio lights
    const steelOpts = { color: 0x8794a3, metalness: 0.4, roughness: 0.55, envMapIntensity: 0.6 };
    const chrome = M("musicHarpSteel2", { ...steelOpts, emissive: 0x2a323c, emissiveIntensity: 0.45 });
    // the bottom plate only ever sees the dark press plate: more self-light so it stays the same silver instead of going black
    const chromeLow = M("musicHarpSteelLow", { ...steelOpts, emissive: 0x7a838e, emissiveIntensity: 0.75 });
    const panel = M("musicHarpPanel", { color: 0x4c5662, metalness: 0.2, roughness: 0.7, emissive: 0x161b21, emissiveIntensity: 0.4 });
    const stamp = M("musicHarpStamp", { color: 0x2b3139, metalness: 0.2, roughness: 0.7 });
    const cy = 0.172, ch = 0.13; // where the comb starts, how tall it is
    add(h, harpCover(0.96, -1), chromeLow, 0, cy, 0);
    add(h, harpCover(0.96, 1), chrome, 0, cy + ch, 0);
    RB(h, 1.12, ch + 0.004, 0.33, 0.03, gloss("musicHarpComb", 0xd3202c, 0.3, { emissive: 0x5a0a10, emissiveIntensity: 0.3 }), 0, cy + ch / 2, 0.012, 4);
    const holes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 10; i++) holes.push(place(new THREE.BoxGeometry(0.066, 0.074, 0.01), (i - 4.5) * 0.094, cy + ch / 2, 0.174));
    batch(h, holes, mat("musicHarpHole", 0x190a0a, 0.95));
    // stamped on the sloped front of the top plate: a darker label panel in a raised frame, and a number tick over every hole
    const sy = cy + ch + 0.103, sz = 0.0665, ny = 0.662, nz = 0.749; // middle of the slope, and which way it faces
    const sl = sub(h, 0, sy, sz); sl.rotation.x = -0.7238; // local z looks out of the slope, local y runs up it
    const PW = 0.64, PH = 0.11, py = 0.006, ext = { depth: 0.006, bevelEnabled: false, curveSegments: 6 };
    add(sl, new THREE.ExtrudeGeometry(roundRect(new THREE.Shape(), PW, PH, 0.032), ext), panel, 0, py, -0.004);
    const fr = roundRect(new THREE.Shape(), PW, PH, 0.032);
    fr.holes.push(roundRect(new THREE.Path(), PW - 0.026, PH - 0.026, 0.02));
    const marks: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(fr, ext).translate(0, py, -0.002)];
    for (let i = 0; i < 10; i++) marks.push(place(new THREE.BoxGeometry(0.026, 0.022, 0.006).toNonIndexed(), (i - 4.5) * 0.094, -0.07, 0));
    batch(sl, marks, stamp);
    // flat top: two stamped ribs, a row of vent slots along the back edge, screws
    const top = cy + ch + 0.172;
    for (const z of [-0.028, -0.064]) RB(h, 0.6, 0.014, 0.022, 0.007, stamp, 0, top, z, 2);
    const vents: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) vents.push(place(new THREE.BoxGeometry(0.12, 0.01, 0.02), (i - 1.5) * 0.16, top - 0.004, -0.104));
    batch(h, vents, mat("musicHarpVent", 0x2a2f36, 0.8));
    const screws: THREE.BufferGeometry[] = [];
    for (const x of [-0.42, 0.42]) screws.push(place(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 14), x, top, -0.07));
    for (const x of [-0.525, 0.525]) screws.push(place(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 14), x, cy + ch + 0.004, 0.03));
    batch(h, screws, mat("musicHarpScrew", 0x8d949c, 0.35, 0.8));
    h.rotation.y = 0.28;
    // eyes on the label panel, lifted just clear of its frame
    const ey = sy + (py * 0.749 + 0.003 * ny), ez = sz + (-py * 0.662 + 0.003 * nz);
    eyesAt(g, 0.075, [spot(g, h, [-0.1, ey, ez, 0, ny, nz]), spot(g, h, [0.1, ey, ez, 0, ny, nz])]);
    flatten(g);
  },
  // School recorder lying on its side: cream body, brown beak and rings, a row of finger holes, flared foot.
  recorder(g) {
    const cream = gloss("musicRecCream2", 0xe8c67c, 0.34, { emissive: 0x3a2a08, emissiveIntensity: 0.2 });
    const brown = gloss("musicRecBrown", 0x6f3716, 0.3, { emissive: 0x2a1206, emissiveIntensity: 0.3 });
    const dark = mat("musicRecHole", 0x1f1108, 0.9);
    const pose = sub(g), r = sub(pose);
    const al = 0.96, s = Math.sin(al), c = Math.cos(al); // the holes look up and forward by this angle
    r.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, -c, s), V3(1, 0, 0), V3(0, s, c))); // built along +y, laid along +x
    r.position.set(-0.6, 0, 0);
    const K = 1.25; r.scale.set(K, 1, K); // a chunky toy recorder: fatter than the real thing so it shows on the press
    // beak: round where it meets the head, cut away underneath toward the tip
    const beak = new THREE.LatheGeometry([[0.0001, 0], [0.03, 0.002], [0.06, 0.012], [0.078, 0.035], [0.085, 0.08], [0.085, 0.16]].map(([x, y]) => V2(x, y)), 32);
    const bp = beak.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const t = Math.min(1, bp.getY(i) / 0.15), z = bp.getZ(i);
      bp.setX(i, bp.getX(i) * (0.7 + 0.3 * t)); if (z < 0) bp.setZ(i, z * (0.1 + 0.9 * Math.pow(t, 1.2)));
    }
    beak.computeVertexNormals();
    add(r, beak, brown);
    add(r, new THREE.LatheGeometry([[0.083, 0.15], [0.088, 0.17], [0.088, 0.43], [0.078, 0.445], [0.078, 0.49], [0.07, 0.95], [0.07, 1.0], [0.072, 1.06], [0.086, 1.13], [0.1, 1.172], [0.06, 1.172]].map(([x, y]) => V2(x, y)), 36), cream);
    add(r, ringGeo(0.07, 0.1, 0.43, 0.49, 0.014, 36), brown);
    add(r, ringGeo(0.06, 0.086, 0.95, 0.995, 0.012, 36), brown);
    add(r, ringGeo(0.056, 0.108, 1.16, 1.196, 0.01, 36), brown);
    C(r, 0.058, 0.058, 0.004, dark, 0, 1.18, 0, 20);
    // window and its ramp, then seven finger holes (the last one is a pair)
    RB(r, 0.042, 0.045, 0.012, 0.004, dark, 0, 0.25, 0.085, 2);
    RB(r, 0.042, 0.075, 0.008, 0.003, mat("musicRecRamp2", 0xc9a45c, 0.5), 0, 0.31, 0.0855, 2);
    const holes: THREE.BufferGeometry[] = [];
    const rad = (y: number) => 0.078 + ((0.07 - 0.078) * (y - 0.49)) / 0.46;
    for (const y of [0.55, 0.61, 0.67, 0.75, 0.81, 0.87]) holes.push(zDiscGeo(0.024, 0.012, 0, y, rad(y) - 0.003).scale(1 / K, 1, 1));
    for (const x of [-0.02, 0.02]) holes.push(zDiscGeo(0.014, 0.012, x, 0.925, rad(0.925) - 0.004).scale(1 / K, 1, 1));
    batch(r, holes, dark);
    pose.rotation.y = 0.26; rest(pose);
    const d = [s, 0, c]; // straight at the viewer, in the recorder's own space
    eyesAt(g, 0.064, [0.21, 0.357].map((y) => spot(g, r, [d[0] * 0.089, y, d[2] * 0.089, d[0], 0, d[2]])));
    flatten(g);
  },
  // Toy marching drum: red shell, blue hoops, white zigzag cord with brass studs, two sticks resting on the head.
  toydrum(g) {
    const R = 0.43;
    C(g, R, R, 0.46, gloss("musicDrumRed", 0xdc1a2c, 0.25, { emissive: 0x5a060e, emissiveIntensity: 0.3 }), 0, 0.31, 0, 56);
    const blue = gloss("musicDrumBlue", 0x1a52d8, 0.25, { emissive: 0x08205e, emissiveIntensity: 0.35 });
    add(g, ringGeo(R - 0.05, R + 0.028, 0, 0.1, 0.02, 64), blue);
    add(g, ringGeo(R - 0.05, R + 0.028, 0.52, 0.62, 0.02, 64), blue);
    const headMap = skinTex("musicDrumHeadTex", "#e9d3a0");
    const edge = mat("musicDrumHeadEdge", 0xe6c98d, 0.75);
    C(g, R - 0.03, R - 0.03, 0.02, [edge, M("musicDrumHead", { map: headMap, roughness: 0.65, emissive: 0xffffff, emissiveMap: headMap, emissiveIntensity: 0.1 }), edge], 0, 0.6, 0, 56);
    // cord laced up and down round the shell (a V opens at the front, where the eyes go)
    const N = 10, yb = 0.135, yt = 0.485, rc = R + 0.01, path: THREE.Vector3[] = [], studs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < N; k++) {
      for (let j = 0; j < 4; j++) {
        const t = j / 4, a = ((k + t) / N) * Math.PI * 2, y = k % 2 ? yt + (yb - yt) * t : yb + (yt - yb) * t;
        path.push(V3(Math.sin(a) * rc, y, Math.cos(a) * rc));
      }
      const a = (k / N) * Math.PI * 2;
      studs.push(place(new THREE.SphereGeometry(0.028, 12, 8), Math.sin(a) * (R + 0.008), k % 2 ? yt + 0.005 : yb - 0.005, Math.cos(a) * (R + 0.008)));
    }
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true, "catmullrom", 0.25), 240, 0.011, 6, true), mat("musicDrumCord", 0xfff6e0, 0.7, 0, { emissive: 0x4a4636, emissiveIntensity: 0.4 }));
    batch(g, studs, brass("musicDrumStud"));
    // drumsticks crossed on top, one lying over the other
    const wood = paleWood();
    const stick = (x: number, y: number, z: number, yaw: number, tilt: number) => {
      const s = sub(g, x, y, z); s.rotation.set(0, yaw, Math.PI / 2 + tilt, "YXZ");
      add(s, new THREE.CylinderGeometry(0.013, 0.024, 0.66, 12), wood);
      S(s, 0.024, wood, 0, -0.33, 0, 1, 0.6, 1, 10, 8); S(s, 0.036, wood, 0, 0.345, 0, 1, 1.25, 1, 14, 10);
    };
    stick(0.02, 0.645, 0.06, 0.5, 0.0); stick(-0.03, 0.672, 0.02, -0.42, 0.045);
    const a = 0.2, ey = 0.385;
    eyesAt(g, 0.075, [[-Math.sin(a) * R, ey, Math.cos(a) * R, -Math.sin(a), 0, Math.cos(a)], [Math.sin(a) * R, ey, Math.cos(a) * R, Math.sin(a), 0, Math.cos(a)]]);
    flatten(g);
  },
  // Toy xylophone: eight rainbow bars, long to short, on a wooden frame propped up at the back; two mallets on top.
  xylophone(g) {
    const x = sub(g); x.rotation.x = 0.6; // the back is raised so the bars face the player
    const frame = M("musicXyloFrame", { map: grainTex("musicXyloFrameTex", "#e2b06a", "#c08a44", "#f4d49c"), roughness: 0.5 });
    const cols = [0xd60f24, 0xf26308, 0xf2b000, 0x1fa637, 0x0c9c96, 0x1470e0, 0x7430d0, 0xf02f86];
    const pegs: THREE.BufferGeometry[] = [], top = 0.064;
    cols.forEach((col, i) => {
      const len = 0.72 - i * 0.04, bx = (i - 3.5) * 0.13;
      RB(x, 0.106, 0.036, len, 0.014, mat("musicXyloBarM" + i, col, 0.42, 0, { emissive: col, emissiveIntensity: 0.22, envMapIntensity: 0.5 }), bx, 0.046, 0, 3);
      for (const s of [-1, 1]) pegs.push(place(new THREE.SphereGeometry(0.017, 10, 6), bx, top, s * (len / 2 - 0.055)));
    });
    batch(x, pegs, silver("musicXyloPeg")); // domes half sunk in the bars
    // two rails that close in toward the short bars, and a board at each end
    for (const s of [-1, 1]) RB(x, 1.2, 0.06, 0.07, 0.02, frame, 0, -0.004, s * 0.2, 3).rotation.y = s * 0.094;
    RB(x, 0.07, 0.06, 0.6, 0.02, frame, -0.585, -0.004, 0, 3); RB(x, 0.07, 0.06, 0.39, 0.02, frame, 0.585, -0.004, 0, 3);
    // mallets: one lying along the back of the bars, the other resting across it
    const wood = paleWood();
    const mallet = (head: THREE.Vector3, end: THREE.Vector3, key: string, col: number) => {
      add(x, rodGeo(end, head, 0.013, 0.013, 10), wood);
      S(x, 0.046, gloss(key, col, 0.3, { emissive: col, emissiveIntensity: 0.15 }), head.x, head.y, head.z, 1, 1, 1, 18, 12);
      S(x, 0.014, wood, end.x, end.y, end.z, 1, 1, 1, 8, 6);
    };
    mallet(V3(0.47, top + 0.046, -0.1), V3(-0.08, top + 0.014, -0.25), "musicXyloMalletA", 0xe3142a);
    mallet(V3(-0.2, top + 0.046, -0.27), V3(0.4, top + 0.066, -0.08), "musicXyloMalletB", 0x1b84f5);
    rest(x);
    // two legs under the back rail
    for (const lx of [-0.5, 0.5]) {
      const p = x.localToWorld(V3(lx, -0.02, -0.2 - lx * 0.094));
      C(g, 0.034, 0.042, p.y, frame, p.x, p.y / 2, p.z, 16);
    }
    eyesAt(g, 0.058, [spot(g, x, [-0.075, top + 0.001, 0.07, 0, 1, 0]), spot(g, x, [0.075, top + 0.001, 0.07, 0, 1, 0])]);
    flatten(g);
  },
  // Ukulele standing on its end: honey-coloured top, dark sides, sound hole, four strings, white tuning pegs.
  ukulele(g) {
    const u = sub(g); u.scale.setScalar(1.03);
    const half = [[0, 0], [0.13, 0.006], [0.225, 0.06], [0.262, 0.16], [0.24, 0.27], [0.19, 0.345], [0.186, 0.41], [0.208, 0.475], [0.186, 0.54], [0.11, 0.585], [0, 0.595]];
    const outline = [...half, ...half.slice(1, -1).reverse().map(([px, py]) => [-px, py]), [0, 0]].map(([px, py]) => V2(px * 1.1, py));
    const body = new THREE.ExtrudeGeometry(new THREE.Shape(new THREE.SplineCurve(outline).getPoints(160)), { depth: 0.13, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4 });
    body.translate(0, 0, -0.065);
    const topTex = grainTex("musicUkeTopTex", "#f0a53a", "#d5821e", "#ffc970");
    const topM = M("musicUkeTop", { map: topTex, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: topTex, emissiveIntensity: 0.1 }, Phys);
    const sideM = gloss("musicUkeSide", 0x8a4318, 0.32, { emissive: 0x2e1204, emissiveIntensity: 0.4 });
    const darkM = gloss("musicUkeDark", 0x3a1f0e, 0.4);
    const white = mat("musicUkeWhite", 0xfff3da, 0.4, 0, { emissive: 0x4a4636, emissiveIntensity: 0.4 });
    add(u, body, [topM, sideM]);
    const zf = 0.085; // the front face of the body
    zDisc(u, 0.062, 0.004, mat("musicUkeHole", 0x1a0d06, 0.95), 0, 0.415, zf + 0.001, 32);
    add(u, new THREE.TorusGeometry(0.076, 0.008, 6, 40), gloss("musicUkeRose", 0x9c2a14, 0.35), 0, 0.415, zf).scale.z = 0.4;
    add(u, new THREE.TorusGeometry(0.09, 0.004, 6, 40), white, 0, 0.415, zf).scale.z = 0.4;
    RB(u, 0.2, 0.042, 0.024, 0.008, darkM, 0, 0.13, zf + 0.008, 2); RB(u, 0.14, 0.01, 0.012, 0.003, white, 0, 0.142, zf + 0.022, 1);
    // neck, fretboard, frets, nut
    RB(u, 0.074, 0.36, 0.05, 0.02, sideM, 0, 0.74, zf - 0.024, 3);
    const board = taper(new RoundedBoxGeometry(0.094, 0.42, 0.02, 2, 0.004), 0.82); add(u, board, darkM, 0, 0.69, zf + 0.008);
    const frets: THREE.BufferGeometry[] = [], dots: THREE.BufferGeometry[] = [], SL = 0.758;
    for (let k = 1; k <= 12; k++) {
      const y = 0.9 - SL * (1 - Math.pow(2, -k / 12)), w = 0.079 + ((0.9 - y) / 0.42) * 0.013;
      frets.push(place(new THREE.BoxGeometry(w, 0.006, 0.006), 0, y, zf + 0.019));
      if (k === 5 || k === 7 || k === 10) dots.push(zDiscGeo(0.008, 0.003, 0, y + SL * (Math.pow(2, -(k - 1) / 12) - Math.pow(2, -k / 12)) / 2, zf + 0.0185, 10));
    }
    batch(u, frets, silver("musicUkeFret")); batch(u, dots, white);
    RB(u, 0.082, 0.014, 0.026, 0.004, white, 0, 0.905, zf + 0.01, 1);
    // headstock, leaning back a little, with four pegs
    const hs = sub(u, 0, 0.905, zf - 0.02); hs.rotation.x = -0.16;
    const head = taper(new RoundedBoxGeometry(0.135, 0.21, 0.034, 3, 0.016), 1.22); head.translate(0, 0.105, 0); add(hs, head, sideM);
    const posts: THREE.BufferGeometry[] = [], strings: THREE.BufferGeometry[] = [];
    [[-0.036, 0.065], [0.036, 0.065], [-0.042, 0.145], [0.042, 0.145]].forEach(([px, py]) => {
      posts.push(zDiscGeo(0.011, 0.03, px, py, 0.022, 10));
      const sx = Math.sign(px);
      posts.push(place(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8), sx * 0.088, py, -0.004, 0, 0, Math.PI / 2));
      S(hs, 0.024, white, sx * 0.118, py, -0.004, 0.75, 1, 0.55, 12, 8);
    });
    batch(hs, posts, silver("musicUkePost"));
    u.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(u.matrixWorld).invert();
    [[-0.036, 0.065], [-0.042, 0.145], [0.042, 0.145], [0.036, 0.065]].forEach(([px, py], i) => {
      const bx = (i - 1.5) * 0.034, nx = (i - 1.5) * 0.019;
      const bridge = V3(bx, 0.142, zf + 0.03), nut = V3(nx, 0.91, zf + 0.026), post = hs.localToWorld(V3(px, py, 0.03)).applyMatrix4(inv);
      strings.push(rodGeo(bridge, nut, 0.0042, 0.0042, 6), rodGeo(nut, post, 0.0042, 0.0042, 6));
    });
    batch(u, strings, mat("musicUkeString", 0xfffbee, 0.35, 0, { emissive: 0x77705c, emissiveIntensity: 0.5 }));
    u.rotation.set(-0.17, 0.3, 0, "YXZ"); rest(u);
    eyesAt(g, 0.072, [spot(g, u, [-0.126, 0.262, zf + 0.002]), spot(g, u, [0.126, 0.262, zf + 0.002])]);
    flatten(g);
  },
  // Cassette tape standing on its long edge: orange shell, a hand-written label with stripes, two white reels.
  cassette(g) {
    const c = sub(g), W = 1.0, H = 0.64, T = 0.1;
    const face = canvasTex("musicTapeFace", 512, 328, (x, w, h) => {
      x.fillStyle = "#ff7a1a"; x.fillRect(0, 0, w, h);
      const rr = (x0: number, y0: number, ww: number, hh: number, r: number) => { x.beginPath(); x.roundRect(x0, y0, ww, hh, r); x.fill(); };
      x.fillStyle = "#fff3d6"; rr(w * 0.055, h * 0.07, w * 0.89, h * 0.63, 14);                  // paper label
      [["#ff4f8b", 0.555], ["#ffc21a", 0.6], ["#12b0aa", 0.645]].forEach(([col, y]) => { x.fillStyle = col as string; x.fillRect(w * 0.055, h * (y as number), w * 0.89, h * 0.045); });
      x.fillStyle = "#e3142a"; rr(w * 0.085, h * 0.105, 34, 34, 6);
      x.fillStyle = "#fff3d6"; x.font = "bold 28px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("A", w * 0.085 + 17, h * 0.105 + 19);
      x.fillStyle = "#2a2f6b"; x.font = "italic bold 38px 'Comic Sans MS', 'Segoe Print', cursive"; x.textAlign = "left"; x.fillText("MIX TAPE", w * 0.18, h * 0.165);
      x.strokeStyle = "#b9c4d8"; x.lineWidth = 2; x.beginPath(); x.moveTo(w * 0.09, h * 0.235); x.lineTo(w * 0.91, h * 0.235); x.stroke();
      // the two hub holes and the little window between them
      const cy = h * (1 - 0.36 / 0.64);
      x.fillStyle = "#2a1c14"; for (const u of [0.3, 0.7]) { x.beginPath(); x.arc(w * u, cy, w * 0.122, 0, 7); x.fill(); }
      rr(w * 0.405, cy - h * 0.085, w * 0.19, h * 0.17, 6);
      x.fillStyle = "#6b3d22"; x.beginPath(); x.arc(w * 0.3, cy, w * 0.185, -0.42, 0.42); x.lineTo(w * 0.41, cy); x.fill();  // wound tape showing in the window
      x.beginPath(); x.arc(w * 0.7, cy, w * 0.145, Math.PI - 0.5, Math.PI + 0.5); x.lineTo(w * 0.59, cy); x.fill();
      x.fillStyle = "#2a1c14"; x.fillRect(w * 0.4, cy - h * 0.2, w * 0.006, h * 0.4); x.fillRect(w * 0.594, cy - h * 0.2, w * 0.006, h * 0.4);
      x.fillStyle = "#fff3d6"; x.fillRect(w * 0.34, cy - h * 0.2, w * 0.066, h * 0.115); x.fillRect(w * 0.594, cy - h * 0.2, w * 0.066, h * 0.115);
      x.fillRect(w * 0.34, cy + h * 0.085, w * 0.066, h * 0.07); x.fillRect(w * 0.594, cy + h * 0.085, w * 0.066, h * 0.07);
    });
    const shell = gloss("musicTapeShell", 0xff7a1a, 0.3, { emissive: 0x6a2a00, emissiveIntensity: 0.3 });
    const front = M("musicTapeFront", { map: face, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.12 }, Phys);
    RB(c, W, H, T, 0.035, [shell, shell, shell, shell, front, front], 0, H / 2, 0, 4);
    // reels: white hubs with teeth, sunk a little into their holes
    const hubTex = canvasTex("musicTapeHub", 128, 128, (x, w) => {
      x.fillStyle = "#fffaf0"; x.fillRect(0, 0, w, w); x.fillStyle = "#2a1c14";
      x.beginPath(); x.arc(w / 2, w / 2, w * 0.2, 0, 7); x.fill();
      for (let i = 0; i < 6; i++) { x.save(); x.translate(w / 2, w / 2); x.rotate((i / 6) * Math.PI * 2); x.fillRect(-5, w * 0.16, 10, w * 0.14); x.restore(); }
    });
    const hubSide = mat("musicTapeHubSide", 0xfffaf0, 0.4, 0, { emissive: 0x555044, emissiveIntensity: 0.4 });
    const hubM = M("musicTapeHubM", { map: hubTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: hubTex, emissiveIntensity: 0.25 });
    for (const s of [-1, 1]) zDisc(c, 0.1, 0.02, [hubSide, hubM, hubSide], s * 0.2, 0.36, T / 2 - 0.002, 32);
    // raised foot of the shell with its guide holes, and five screws
    const tr = new THREE.Shape(); tr.moveTo(-0.3, 0); tr.lineTo(0.3, 0); tr.lineTo(0.245, 0.135); tr.lineTo(-0.245, 0.135); tr.closePath();
    add(c, new THREE.ExtrudeGeometry(tr, { depth: 0.008, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), gloss("musicTapeFoot", 0xe2600c, 0.35, { emissive: 0x5a2000, emissiveIntensity: 0.3 }), 0, 0.022, T / 2 - 0.002);
    const holes: THREE.BufferGeometry[] = [], screws: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) { holes.push(zDiscGeo(0.024, 0.006, s * 0.175, 0.085, T / 2 + 0.01)); holes.push(zDiscGeo(0.014, 0.006, s * 0.075, 0.06, T / 2 + 0.01, 4)); }
    batch(c, holes, mat("musicTapeHole", 0x2a1c14, 0.9));
    for (const [sx, sy] of [[-0.455, 0.045], [0.455, 0.045], [-0.455, 0.595], [0.455, 0.595], [0, 0.115]]) screws.push(zDiscGeo(0.016, 0.008, sx, sy, sy === 0.115 ? T / 2 + 0.011 : T / 2 + 0.001, 12));
    batch(c, screws, silver("musicTapeScrew"));
    c.rotation.set(-0.15, 0.26, 0, "YXZ"); rest(c);
    eyesAt(g, 0.072, [spot(g, c, [-0.2, 0.36, T / 2 + 0.009]), spot(g, c, [0.2, 0.36, T / 2 + 0.009])]);
    flatten(g);
  },
  // Vinyl record standing on its edge: glossy black grooves with a sheen, a bright orange label in the middle.
  vinyl(g) {
    const R = 0.5, v = sub(g);
    const tex = canvasTex("musicVinylTex", 512, 512, (c, w) => {
      const m = w / 2;
      c.fillStyle = "#14141a"; c.fillRect(0, 0, w, w);
      for (let r = m * 0.38; r < m * 0.965; r += 1.5) { c.strokeStyle = Math.floor(r * 2) % 3 ? "#20202a" : "#09090c"; c.lineWidth = 1; c.beginPath(); c.arc(m, m, r, 0, 7); c.stroke(); }
      for (const k of [0.4, 0.53, 0.66, 0.78, 0.89]) { c.strokeStyle = "#3a3a48"; c.lineWidth = 2.5; c.beginPath(); c.arc(m, m, m * k, 0, 7); c.stroke(); }
      for (const a0 of [-0.75, Math.PI - 0.75]) for (let i = 0; i < 30; i++) { // the light catching the grooves in two wedges
        const a = a0 + (i - 15) * 0.02;
        c.fillStyle = "rgba(235,240,255," + (0.035 * (1 - Math.abs(i - 15) / 15)).toFixed(4) + ")";
        c.beginPath(); c.moveTo(m, m); c.arc(m, m, m * 0.965, a, a + 0.05); c.closePath(); c.fill();
      }
      c.fillStyle = "#ff5a1f"; c.beginPath(); c.arc(m, m, m * 0.35, 0, 7); c.fill();                // label
      c.fillStyle = "#ffc21a"; c.beginPath(); c.arc(m, m, m * 0.35, Math.PI * 0.08, Math.PI * 0.92); c.fill();
      c.strokeStyle = "#fff3d6"; c.lineWidth = 3; c.beginPath(); c.arc(m, m, m * 0.31, 0, 7); c.stroke();
      c.fillStyle = "#3a1408"; c.font = "bold 26px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("HI-FI", m, m - m * 0.17); c.font = "bold 15px sans-serif"; c.fillText("STEREO  33 RPM", m, m + m * 0.2);
      c.fillStyle = "#101014"; c.beginPath(); c.arc(m, m, m * 0.028, 0, 7); c.fill();
    });
    const rim = gloss("musicVinylRim", 0x15151b, 0.25);
    const disc = new THREE.CylinderGeometry(R, R, 0.02, 72); disc.rotateX(Math.PI / 2); faceUV(disc, 2 * R);
    const faceM = M("musicVinyl", { map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.18, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }, Phys);
    add(v, disc, [rim, faceM, faceM]);
    add(v, new THREE.TorusGeometry(R, 0.011, 8, 72), rim);
    v.rotation.set(-0.2, 0.3, 0, "YXZ"); rest(v);
    eyesAt(g, 0.078, [spot(g, v, [-0.105, 0.275, 0.012]), spot(g, v, [0.105, 0.275, 0.012])]);
    flatten(g);
  },
  // Boombox (zone finale): turquoise body, two big chrome-ringed speakers, tape deck, tuner, buttons, handle and aerial.
  boombox(g) {
    const W = 1.24, H = 0.66, D = 0.34, y0 = 0.03, zf = D / 2;
    const body = gloss("musicBoomBody", 0x10a2c2, 0.28, { emissive: 0x054252, emissiveIntensity: 0.4 });
    const dark = gloss("musicBoomDark", 0x1c2029, 0.4);
    const chrome = silver("musicBoomChrome", { roughness: 0.18 });
    const yellow = gloss("musicBoomYellow", 0xffc21a, 0.3, { emissive: 0x6a4a00, emissiveIntensity: 0.3 });
    RB(g, W, H, D, 0.06, body, 0, y0 + H / 2, 0, 5);
    const feet: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) feet.push(place(new RoundedBoxGeometry(0.14, 0.05, 0.07, 2, 0.015), sx * 0.44, 0.025, sz * 0.1));
    batch(g, feet, dark);
    // speakers
    const grille = canvasTex("musicBoomGrille", 256, 256, (c, w) => {
      const m = w / 2, gr = c.createRadialGradient(m, m, 4, m, m, m);
      gr.addColorStop(0, "#2c303a"); gr.addColorStop(1, "#14161b");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.fillStyle = "#454b59";
      for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(i * 10 + (j % 2 ? 5 : 0), j * 10, 2.6, 0, 7); c.fill(); }
      c.strokeStyle = "#ff8a1f"; c.lineWidth = 9; c.beginPath(); c.arc(m, m, m * 0.88, 0, 7); c.stroke();
      c.strokeStyle = "#0c0d10"; c.lineWidth = 5; c.beginPath(); c.arc(m, m, m * 0.56, 0, 7); c.stroke();
    });
    const grilleM = M("musicBoomGrilleM", { map: grille, roughness: 0.6, emissive: 0xffffff, emissiveMap: grille, emissiveIntensity: 0.2 });
    const sy = y0 + 0.275, sx = 0.375, sr = 0.235;
    for (const s of [-1, 1]) {
      zDisc(g, sr + 0.012, 0.02, dark, s * sx, sy, zf, 48);
      const cone = new THREE.CylinderGeometry(sr - 0.01, sr - 0.01, 0.012, 48); cone.rotateX(Math.PI / 2); faceUV(cone, 2 * (sr - 0.01));
      add(g, cone, [dark, grilleM, dark], s * sx, sy, zf + 0.012);
      add(g, new THREE.TorusGeometry(sr, 0.02, 10, 56), chrome, s * sx, sy, zf + 0.012);
    }
    // middle: tuner dial, tape door, a row of keys
    RB(g, 0.25, 0.56, 0.016, 0.02, dark, 0, y0 + 0.33, zf, 2);
    const dial = canvasTex("musicBoomDial", 256, 80, (c, w, h) => {
      c.fillStyle = "#fff0c4"; c.fillRect(0, 0, w, h); c.fillStyle = "#3a2a10";
      for (let i = 0; i <= 24; i++) c.fillRect(14 + i * 9.5, i % 4 ? h * 0.5 : h * 0.3, 2, i % 4 ? h * 0.22 : h * 0.42);
      c.font = "bold 20px sans-serif"; c.textBaseline = "middle"; c.fillText("FM", 14, h * 0.18);
      c.fillStyle = "#e3142a"; c.fillRect(w * 0.62, 4, 5, h - 8);
    });
    const dialM = M("musicBoomDialM", { map: dial, roughness: 0.4, emissive: 0xffffff, emissiveMap: dial, emissiveIntensity: 0.45 });
    RB(g, 0.21, 0.066, 0.012, 0.006, [dark, dark, dark, dark, dialM, dark], 0, y0 + 0.555, zf + 0.008, 2);
    const door = canvasTex("musicBoomDoor", 256, 200, (c, w, h) => {
      c.fillStyle = "#2a303d"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff7a1a"; c.fillRect(w * 0.1, h * 0.22, w * 0.8, h * 0.56);
      c.fillStyle = "#fff3d6"; c.fillRect(w * 0.15, h * 0.28, w * 0.7, h * 0.16);
      c.fillStyle = "#1a1210"; c.fillRect(w * 0.26, h * 0.5, w * 0.48, h * 0.22);
      c.fillStyle = "#fffaf0"; for (const u of [0.36, 0.64]) { c.beginPath(); c.arc(w * u, h * 0.61, h * 0.085, 0, 7); c.fill(); }
      c.strokeStyle = "#8d949c"; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
    });
    const doorM = M("musicBoomDoorM", { map: door, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveMap: door, emissiveIntensity: 0.2 }, Phys);
    RB(g, 0.21, 0.165, 0.016, 0.008, [dark, dark, dark, dark, doorM, dark], 0, y0 + 0.4, zf + 0.01, 2);
    const keyCols = [0xe3142a, 0xf2f5f8, 0xf2f5f8, 0xf2f5f8, 0xffc21a];
    keyCols.forEach((col, i) => RB(g, 0.036, 0.05, 0.036, 0.008, gloss("musicBoomKey" + col, col, 0.3, { emissive: col, emissiveIntensity: 0.12 }), (i - 2) * 0.042, y0 + 0.255, zf + 0.018, 2));
    const eq = canvasTex("musicBoomEq", 128, 128, (c, w, h) => {
      c.fillStyle = "#101216"; c.fillRect(0, 0, w, h);
      const lv = [3, 5, 7, 4, 6, 3, 5], cs = ["#3be06a", "#3be06a", "#3be06a", "#ffd21f", "#ffd21f", "#ff8a1f", "#ff3b3b"];
      lv.forEach((n, i) => { for (let k = 0; k < n; k++) { c.fillStyle = cs[k]; c.fillRect(8 + i * 16.5, h - 14 - k * 15, 12, 10); } });
    });
    const eqM = M("musicBoomEqM", { map: eq, roughness: 0.3, emissive: 0xffffff, emissiveMap: eq, emissiveIntensity: 0.9 });
    RB(g, 0.2, 0.125, 0.012, 0.006, [dark, dark, dark, dark, eqM, dark], 0, y0 + 0.125, zf + 0.008, 2);
    // top corners above the speakers: knobs on the left, a badge on the right
    const knobs: THREE.BufferGeometry[] = [];
    for (const kx of [-0.52, -0.42]) knobs.push(zDiscGeo(0.034, 0.04, kx, y0 + 0.585, zf + 0.014, 20));
    batch(g, knobs, chrome);
    const badge = canvasTex("musicBoomBadge", 256, 64, (c, w, h) => {
      c.fillStyle = "#ffc21a"; c.fillRect(0, 0, w, h); c.fillStyle = "#1c2029"; c.font = "italic bold 44px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("BOOM!", w / 2, h / 2 + 3);
    });
    const badgeM = M("musicBoomBadgeM", { map: badge, roughness: 0.4, emissive: 0xffffff, emissiveMap: badge, emissiveIntensity: 0.25 });
    RB(g, 0.2, 0.05, 0.01, 0.005, [yellow, yellow, yellow, yellow, badgeM, yellow], 0.47, y0 + 0.59, zf + 0.004, 2);
    // top: buttons, carrying handle, aerial
    const top = y0 + H;
    [0xe3142a, 0xf2f5f8, 0xf2f5f8, 0xffc21a, 0x2bb843].forEach((col, i) => RB(g, 0.06, 0.035, 0.075, 0.012, gloss("musicBoomKey" + col, col, 0.3, { emissive: col, emissiveIntensity: 0.12 }), (i - 2) * 0.072, top + 0.008, 0.07, 2));
    const arch = new THREE.CatmullRomCurve3([[-0.43, top - 0.03], [-0.43, top + 0.09], [-0.4, top + 0.15], [-0.33, top + 0.172], [0.33, top + 0.172], [0.4, top + 0.15], [0.43, top + 0.09], [0.43, top - 0.03]].map(([px, py]) => V3(px, py, -0.03)), false, "catmullrom", 0.3);
    add(g, new THREE.TubeGeometry(arch, 72, 0.028, 10), dark);
    C(g, 0.04, 0.04, 0.44, yellow, 0, top + 0.172, -0.03, 20).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) RB(g, 0.1, 0.04, 0.1, 0.012, chrome, s * 0.43, top + 0.012, -0.03, 2);
    const base = V3(0.54, top + 0.01, -0.1), dir = V3(0.2, 1, 0).normalize(), mid = base.clone().addScaledVector(dir, 0.24), tip = base.clone().addScaledVector(dir, 0.45);
    add(g, mergeGeometries([rodGeo(base, mid, 0.012, 0.012, 10), rodGeo(mid, tip, 0.007, 0.007, 8), place(new THREE.SphereGeometry(0.02, 12, 8), tip.x, tip.y, tip.z), place(new THREE.SphereGeometry(0.026, 12, 8), base.x, base.y, base.z)]), chrome);
    eyesAt(g, 0.105, [[-sx, sy, zf + 0.02, 0, 0, 1], [sx, sy, zf + 0.02, 0, 0, 1]]);
    flatten(g);
  },
};
