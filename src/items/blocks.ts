// Zone 26: Block Room. classic toys: plastic cracks, wood splits, glass marbles scatter.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, soft, pillowCyl, flute,
  taperTube, eyesAt, canvasTex, dustTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2;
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
/** Round cord through the given points with rounded ends (string, stitching). */
function rope(pts: number[][], r: number, tub = 80, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const e = Math.min(0.2, r / curve.getLength());
  return taperTube(curve, (t) => {
    const d = Math.min(t, 1 - t), cap = d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2));
    return Math.max(0.0006, r * cap);
  }, tub, rad);
}
/** A point on the front (+z) of an ellipsoid and its outward normal: [x, y, z, nx, ny, nz] for eyesAt and for sticking details on. */
function onEll(c: number[], r: number[], x: number, y: number, lift = 0) {
  const dx = (x - c[0]) / r[0], dy = (y - c[1]) / r[1], dz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
  const n = V3(dx / r[0], dy / r[1], dz / r[2]).normalize();
  return [x + n.x * lift, y + n.y * lift, c[2] + dz * r[2] + n.z * lift, n.x, n.y, n.z];
}

// toy plastic in the classic primary colours (shared by the bricks, the train and the top)
const RED = 0xe3142a, YEL = 0xffc21a, BLU = 0x1b84f5, GRN = 0x23a83f, ORG = 0xff7414, WHT = 0xf7f1e6;
const plastic = (c: number) => gloss("blocksPlastic" + c.toString(16), c, 0.24, { emissive: c, emissiveIntensity: 0.12 });

// studded building bricks
/** One stud standing on a brick top at height y. Non-indexed, so it merges with rounded boxes. */
const studGeo = (p: number, x: number, y: number, z: number, seg = 14) =>
  new THREE.CylinderGeometry(p * 0.3, p * 0.3, 0.034, seg).toNonIndexed().translate(x, y + 0.015, z);
/** A brick nx by nz studs (stud pitch p, height h), centred, bottom at y = 0. */
function brickGeo(nx: number, nz: number, p: number, h: number, studs = true, seg = 2, studSeg = 14) {
  const parts: THREE.BufferGeometry[] = [new RoundedBoxGeometry(nx * p - 0.004, h, nz * p - 0.004, seg, Math.min(0.014, h * 0.25)).translate(0, h / 2, 0)];
  if (studs) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) parts.push(studGeo(p, (i - (nx - 1) / 2) * p, h, (k - (nz - 1) / 2) * p, studSeg));
  return mergeGeometries(parts);
}
/** Collects bricks by colour and draws each colour as one mesh. */
function brickSet(g: G) {
  const by = new Map<number, THREE.BufferGeometry[]>();
  return {
    put(col: number, geo: THREE.BufferGeometry) { if (!by.has(col)) by.set(col, []); by.get(col)!.push(geo); },
    done() { by.forEach((list, col) => add(g, mergeGeometries(list), plastic(col))); },
  };
}

// wooden blocks
function drawGrain(c: CanvasRenderingContext2D, w: number, h: number, base: string, dark: string, light: string, seed: number) {
  const rnd = rng(seed);
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = i % 3 ? dark : light; c.globalAlpha = 0.35 + rnd() * 0.4; c.lineWidth = 1 + rnd() * 2.2;
    const y = rnd() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 8 * (rnd() - 0.5), w * 0.65, y + 10 * (rnd() - 0.5), w, y + 6 * (rnd() - 0.5)); c.stroke();
  }
  c.globalAlpha = 1;
}
/** One printed face of an alphabet block: pale wood, a coloured frame and a big letter ("" = frame only). */
function faceMat(ch: string, ink: string) {
  const tex = canvasTex("blocksFaceTex" + ch + ink, 256, 256, (c, w, h) => {
    drawGrain(c, w, h, "#e7bf80", "#cf9f5c", "#f3d8a6", 7 + ch.charCodeAt(0) || 3);
    c.strokeStyle = ink; c.lineWidth = 16; c.lineJoin = "round"; c.strokeRect(30, 30, w - 60, h - 60);
    c.fillStyle = ink; c.font = "bold 150px 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    if (ch) c.fillText(ch, w / 2, h / 2 + 8);
  });
  return M("blocksFace" + ch + ink, { map: tex, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 }, Phys);
}
/** Painted wood: the grain still shows through the colour. */
function paintedWood(key: string, color: number, upright = false) {
  const tex = canvasTex("blocksPaintGrain" + (upright ? "V" : "H"), 256, 256, (c, w, h) => {
    if (upright) { c.translate(w, 0); c.rotate(Math.PI / 2); } // grain running up a turned column instead of round it
    drawGrain(c, w, h, "#ffffff", "#e2dbd0", "#ffffff", 21);
  });
  return M(key, { map: tex, color, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35, emissive: color, emissiveIntensity: 0.1 }, Phys);
}

/** Wavy bands of colour that tile round a ball (swirled rubber, cat's-eye glass). */
const bandsTex = (key: string, cols: string[], seed: number, n = 7) => canvasTex(key, 256, 128, (c, w, h) => {
  const rnd = rng(seed);
  c.fillStyle = cols[0]; c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const yc = ((i + 0.5 + (rnd() - 0.5) * 0.7) / n) * h, amp = 5 + rnd() * 13, k = 1 + Math.floor(rnd() * 3), ph = rnd() * TAU, th = 3 + rnd() * 8;
    const mid = (x: number) => yc + amp * Math.sin((k * x * TAU) / w + ph), half = (x: number) => th * (0.6 + 0.4 * Math.sin((2 * x * TAU) / w + ph));
    c.fillStyle = cols[1 + (i % (cols.length - 1))]; c.beginPath();
    for (let x = 0; x <= w; x += 4) c.lineTo(x, mid(x) - half(x));
    for (let x = w; x >= 0; x -= 4) c.lineTo(x, mid(x) + half(x));
    c.fill();
  }
});

/** The part of a lathe profile (points going up) between heights y0 and y1. */
function bandOf(prof: THREE.Vector2[], y0: number, y1: number) {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const a = prof[i], b = prof[i + 1];
    if (b.y <= y0 || a.y >= y1) continue;
    const cut = (y: number) => a.clone().lerp(b, (y - a.y) / (b.y - a.y || 1));
    if (!out.length) out.push(a.y < y0 ? cut(y0) : a.clone());
    out.push(b.y > y1 ? cut(y1) : b.clone());
  }
  return out;
}

export const blocks: Record<string, Builder> = {
  // A tower of studded plastic bricks stacked crosswise, the way a child builds one, with two loose bricks left over.
  bricktower(g) {
    const p = 0.15, h = 0.155, tz = -0.2, set = brickSet(g);
    const put = (col: number, nx: number, nz: number, x: number, layer: number, z: number) => set.put(col, brickGeo(nx, nz, p, h).translate(x, layer * h, tz + z));
    put(BLU, 4, 2, 0, 0, -p); put(GRN, 4, 2, 0, 0, p);         // base: two long bricks side by side
    put(RED, 2, 4, 0, 1, 0); put(YEL, 4, 2, 0, 2, 0); put(BLU, 2, 4, 0, 3, 0); put(ORG, 4, 2, 0, 4, 0);
    put(GRN, 2, 2, 0, 5, 0); put(RED, 2, 2, 0, 6, 0);
    set.put(YEL, place(brickGeo(2, 2, p, h), -0.17, 0, 0.31, 0, 0.4, 0));
    set.put(BLU, place(brickGeo(1, 2, p, h), 0.3, 0, 0.29, 0, -0.6, 0));
    set.done();
    const ez = tz + 2 * p - 0.001;
    eyesAt(g, 0.062, [[-0.072, 3.5 * h, ez], [0.072, 3.5 * h, ez]]); // on the end of the blue brick that sticks out to the front
  },
  // Wooden alphabet blocks: A and B with C on top, a red roof block on that and a yellow column beside them.
  woodblocks(g) {
    const s = 0.36, off = -0.09;
    const cube = (x: number, y: number, z: number, ry: number, front: string, side: string, ink: string, ink2: string) => {
      const pg = sub(g, x + off, y, z); pg.rotation.y = ry;
      const f = faceMat(front, ink), sd = faceMat(side, ink2), top = faceMat(front || side, front ? ink : ink2);
      add(pg, new RoundedBoxGeometry(s, s, s, 4, 0.035).translate(0, s / 2, 0), [sd, sd, top, faceMat("", ink), f, faceMat(front || side, ink)]); // +x -x +y -y +z -z
      return pg;
    };
    cube(-0.215, 0, 0.05, 0.18, "A", "1", "#d9252b", "#f08a12");
    cube(0.215, 0, 0.0, -0.22, "B", "2", "#1d6fd6", "#8a3fd0");
    const th = 0.4, c3 = cube(-0.02, s, 0.02, th, "", "C", "#22963a", "#22963a"); // its front face is left clear for the eyes
    // roof block: a triangular prism with softened edges
    const tri = new THREE.Shape(); tri.moveTo(-0.17, 0); tri.lineTo(0.17, 0); tri.lineTo(0, 0.18); tri.closePath();
    const roof = new THREE.ExtrudeGeometry(tri, { depth: 0.31, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3 }).translate(0, 0.018, -0.155);
    add(c3, roof, paintedWood("blocksWoodRed", 0xe02a22), 0.01, s, 0).rotation.y = 0.12;
    // column block
    add(g, pillowCyl(0.125, 0.36, 0.022, 0), paintedWood("blocksWoodYellow", 0xffc21a, true), 0.47 + off, 0, 0.2);
    // half-round block lying in front
    const half = new THREE.Shape(); half.absarc(0, 0, 0.15, 0, Math.PI, false); half.closePath();
    const arch = new THREE.ExtrudeGeometry(half, { depth: 0.1, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 24 }).rotateX(-Math.PI / 2).translate(0, 0.014, 0);
    add(g, arch, paintedWood("blocksWoodBlue", 0x1b84f5), -0.36 + off, 0, 0.42).rotation.y = -0.5;
    eyesAt(c3, 0.066, [[-0.082, s * 0.54, s / 2 + 0.002, Math.sin(th), 0, Math.cos(th)], [0.082, s * 0.54, s / 2 + 0.002, Math.sin(th), 0, Math.cos(th)]]);
  },
  // A glass jar with a brass screw lid, full to the shoulder with cat's-eye marbles; three have rolled out.
  marbles(g) {
    const cols = [["#0f3fc4", "#7fd0ff", "#ffffff"], ["#0b8a38", "#b9f25a", "#ffffff"], ["#c20f1d", "#ffb04a", "#ffffff"], ["#e08400", "#fff2a0", "#b84a00"],
      ["#08a0b6", "#d8fbff", "#0b4fa8"], ["#6a2bd0", "#ff8ae0", "#ffffff"]];
    const mats = cols.map((cc, i) => {
      const tex = bandsTex("blocksMarbleTex" + i, cc, 40 + i, 4);
      return M("blocksMarble" + i, { map: tex, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.24, envMapIntensity: 1.3 }, Phys);
    });
    const rnd = rng(11), lists: THREE.BufferGeometry[][] = mats.map(() => []), r = 0.058, rho = 0.25;
    const ball = (x: number, y: number, z: number) =>
      lists[Math.floor(rnd() * lists.length)].push(place(new THREE.SphereGeometry(r, 12, 9), x, y, z, rnd() * TAU, rnd() * TAU, rnd() * TAU));
    for (let row = 0; row < 6; row++) for (let k = 0; k < 13; k++) {
      const a = ((k + (row % 2) * 0.5) / 13) * TAU + row * 0.3, rr = rho - rnd() * 0.012;
      ball(Math.cos(a) * rr, 0.078 + row * 0.1 + (rnd() - 0.5) * 0.012, Math.sin(a) * rr);
    }
    for (let k = 0; k < 6; k++) ball(Math.cos(k * 1.047 + 0.4) * 0.13, 0.615 + (k % 2) * 0.02, Math.sin(k * 1.047 + 0.4) * 0.13);
    ball(0.01, 0.66, 0.0);
    batch(g, lists, mats);
    C(g, 0.2, 0.2, 0.57, mat("blocksMarbleCore", 0x1c2f66, 0.55), 0, 0.3, 0, 24);
    lathe(g, [[0, 0.012], [0.27, 0.012], [0.305, 0.03], [0.32, 0.08], [0.32, 0.6], [0.305, 0.67], [0.262, 0.735], [0.24, 0.77], [0.24, 0.84]], glassShell("blocksJar", 0xd8f2ff, 0.2), 48);
    add(g, new THREE.TorusGeometry(0.321, 0.008, 8, 48), glassShell("blocksJar", 0xd8f2ff, 0.2), 0, 0.6, 0).rotation.x = Math.PI / 2;
    const brass = gold("blocksBrass");
    add(g, flute(new THREE.CylinderGeometry(0.262, 0.262, 0.085, 72, 1), 36, 0.012), brass, 0, 0.845, 0);
    add(g, new THREE.TorusGeometry(0.2, 0.012, 8, 40), brass, 0, 0.888, 0).rotation.x = Math.PI / 2;
    // the ones that got away
    for (const [x, z, i] of [[0.43, 0.2, 2], [-0.41, 0.27, 0], [0.33, 0.37, 3]]) S(g, 0.06, mats[i], x, 0.06, z, 1, 1, 1, 20, 14).rotation.set(x * 9, z * 7, 1);
    eyesAt(g, 0.078, [[-0.1, 0.42, 0.306, -0.31, 0, 0.95], [0.1, 0.42, 0.306, 0.31, 0, 0.95]]);
  },
  // A red yo-yo standing on its rim: star sticker on the face, cotton string wound in the gap and trailing off to a finger loop.
  yoyo(g) {
    const R = 0.42, turn = 0.6;
    const y = sub(g, 0, R, 0); y.rotation.y = turn;
    const red = plastic(RED);
    const star = canvasTex("blocksYoyoFace", 256, 256, (c, w) => {
      const gr = c.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2); gr.addColorStop(0, "#2a8cff"); gr.addColorStop(1, "#0d3fb0");
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#ffffff"; c.lineWidth = 9; c.beginPath(); c.arc(w / 2, w / 2, w * 0.455, 0, 7); c.stroke();
      c.fillStyle = "#ffd21a"; c.beginPath();
      for (let i = 0; i <= 10; i++) { const rr = i % 2 ? w * 0.19 : w * 0.41, a = (i / 10) * TAU - Math.PI / 2; c.lineTo(w / 2 + Math.cos(a) * rr, w / 2 + Math.sin(a) * rr); }
      c.fill();
    });
    const sticker = M("blocksYoyoFaceMat", { map: star, roughness: 0.35, clearcoat: 0.6, emissive: 0xffffff, emissiveMap: star, emissiveIntensity: 0.14 }, Phys);
    const prof = [[0, 0.02], [0.3, 0.02], [0.37, 0.03], [0.405, 0.06], [0.42, 0.105], [0.412, 0.15], [0.38, 0.185], [0.32, 0.203], [0.28, 0.207], [0, 0.207]];
    for (const sd of [1, -1]) {
      lathe(y, prof, red, 56).rotation.x = (sd * Math.PI) / 2;
      const f = add(y, new THREE.CircleGeometry(0.275, 48), sticker, 0, 0, sd * 0.2085); if (sd < 0) f.rotation.y = Math.PI;
      const ring = add(y, new THREE.TorusGeometry(0.283, 0.009, 8, 48), gold("blocksBrass"), 0, 0, sd * 0.205); ring.scale.z = 0.6;
    }
    C(y, 0.05, 0.05, 0.06, silver("blocksSteel"), 0, 0, 0, 16).rotation.x = Math.PI / 2;
    const cord = mat("blocksString", 0xf6ecd6, 0.95, 0, { emissive: 0x5a5040, emissiveIntensity: 0.3 });
    C(y, 0.2, 0.2, 0.036, cord, 0, 0, 0, 32).rotation.x = Math.PI / 2;           // the string wound up inside
    const fl = -R + 0.016;
    add(y, rope([[-0.13, 0.14, 0], [-0.3, 0.3, 0], [-0.43, 0.345, 0], [-0.55, 0.22, 0.01], [-0.61, -0.1, 0.03], [-0.585, -0.34, 0.07], [-0.5, fl, 0.15],
      [-0.36, fl, 0.3], [-0.16, fl, 0.39], [0.02, fl, 0.36]], 0.016, 120, 8), cord);
    add(y, new THREE.TorusGeometry(0.06, 0.016, 8, 28).rotateX(Math.PI / 2), cord, 0.078, fl, 0.375);   // finger loop
    S(y, 0.02, cord, 0.022, fl + 0.004, 0.362, 1, 0.8, 1, 10, 8);                                        // its knot
    const n = [Math.sin(turn), 0, Math.cos(turn)];
    eyesAt(y, 0.078, [[-0.1, 0.06, 0.212, ...n], [0.1, 0.06, 0.212, ...n]]);
  },
  // A striped tin-style spinning top, caught mid-spin on its steel tip and leaning a little.
  spintop(g) {
    const top = sub(g); top.rotation.z = -0.13;
    const prof = new THREE.SplineCurve([[0.004, 0], [0.016, 0.012], [0.026, 0.045], [0.034, 0.07], [0.07, 0.1], [0.2, 0.2], [0.33, 0.3], [0.405, 0.375], [0.435, 0.44], [0.42, 0.5],
      [0.36, 0.565], [0.26, 0.63], [0.15, 0.68], [0.075, 0.71], [0.05, 0.735], [0.042, 0.78], [0.04, 0.86], [0.04, 0.94]].map(([x, yy]) => new THREE.Vector2(x, yy))).getPoints(160);
    for (let i = 1; i < prof.length; i++) prof[i].y = Math.max(prof[i].y, prof[i - 1].y + 1e-5); // keep it climbing so it can be cut into bands
    const zig = canvasTex("blocksTopZig", 512, 128, (c, w, h) => {
      c.fillStyle = "#e3142a"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#ffd21a"; c.lineWidth = 9; c.lineJoin = "round"; c.beginPath();
      for (let i = 0; i <= 32; i++) c.lineTo((i / 32) * w, i % 2 ? h * 0.3 : h * 0.62);
      c.stroke();
      c.fillStyle = "#ffffff"; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(((i + 0.5) / 16) * w, h * 0.82, 6, 0, 7); c.fill(); }
    });
    const rim = M("blocksTopRim", { map: zig, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: zig, emissiveIntensity: 0.14 }, Phys);
    const bands: [number, number, THREE.Material][] = [[0, 0.075, silver("blocksSteel")], [0.075, 0.185, plastic(GRN)], [0.185, 0.3, plastic(YEL)], [0.3, 0.555, rim],
      [0.555, 0.575, plastic(WHT)], [0.575, 0.665, plastic(BLU)], [0.665, 0.735, plastic(YEL)], [0.735, 0.94, plastic(RED)]];
    for (const [y0, y1, m] of bands) add(top, new THREE.LatheGeometry(bandOf(prof, y0, y1), 56), m);
    S(top, 0.072, plastic(YEL), 0, 0.985, 0, 1, 0.9, 1, 24, 16);
    add(top, new THREE.TorusGeometry(0.043, 0.012, 8, 24), plastic(YEL), 0, 0.74, 0).rotation.x = Math.PI / 2;
    // eyes on the broad red band, on the slope just above the widest part
    const ey = 0.5, i0 = prof.findIndex((q) => q.y >= ey), a = prof[i0 - 3], b = prof[i0 + 3], tn = V3(b.y - a.y, a.x - b.x, 0).normalize(), er = prof[i0].x + 0.002;
    eyesAt(top, 0.07, [-0.27, 0.27].map((f) => [Math.sin(f) * er, ey, Math.cos(f) * er, Math.sin(f) * tn.x, tn.y, Math.cos(f) * tn.x]));
  },
  // A rainbow spring toy doing its trick: both ends flat on the plate, the coils arching over between them.
  slinky(g) {
    const A = 0.3, rc = 0.2, pitch = 0.02, nS = 5, nA = 16, wr = 0.028, wa = 0.0072, y0 = 0.009, sH = nS * pitch;
    const turns = nS * 2 + nA, per = 30, n = turns * per, K = 8;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const P = V3(0, 0, 0), T = V3(0, 0, 0), N = V3(0, 0, 0), e = V3(0, 0, 0), c = V3(0, 0, 0);
    for (let i = 0; i <= n; i++) {
      const u = i / per;
      if (u < nS) { P.set(-A, y0 + u * pitch, 0); T.set(0, 1, 0); N.set(-1, 0, 0); }
      else if (u <= nS + nA) { const ph = Math.PI * (1 - (u - nS) / nA); P.set(A * Math.cos(ph), y0 + sH + A * Math.sin(ph), 0); N.set(Math.cos(ph), Math.sin(ph), 0); T.set(Math.sin(ph), -Math.cos(ph), 0); }
      else { P.set(A, y0 + sH - (u - nS - nA) * pitch, 0); T.set(0, -1, 0); N.set(1, 0, 0); }
      const th = u * TAU;
      e.copy(N).multiplyScalar(Math.cos(th)); e.z = Math.sin(th);
      c.copy(P).addScaledVector(e, rc);
      for (let k = 0; k < K; k++) { // flat wire: wide across the coil, thin along it
        const q = (k / K) * TAU, cr = Math.cos(q) * wr, ca = Math.sin(q) * wa;
        pos.push(c.x + e.x * cr + T.x * ca, c.y + e.y * cr + T.y * ca, c.z + e.z * cr + T.z * ca); uv.push(i / n, k / K);
      }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) {
      const a = i * K + k, b = i * K + ((k + 1) % K), a2 = a + K, b2 = b + K;
      idx.push(a, a2, b, b, a2, b2);
    }
    for (let k = 1; k < K - 1; k++) { idx.push(0, k, k + 1); idx.push(n * K, n * K + k + 1, n * K + k); } // close the two cut ends
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const tex = canvasTex("blocksSlinkyTex", 256, 4, (cx, w, h) => {
      const gr = cx.createLinearGradient(0, 0, w, 0);
      ["#e3142a", "#ff7414", "#ffc21a", "#2bb843", "#12b5c9", "#1b6ff5", "#8540e0", "#ff3f9a"].forEach((col, i, arr) => gr.addColorStop(i / (arr.length - 1), col));
      cx.fillStyle = gr; cx.fillRect(0, 0, w, h);
    });
    add(g, geo, M("blocksSlinky", { map: tex, metalness: 0.55, roughness: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, side: THREE.DoubleSide }));
    const ex = 0.09, ey = y0 + sH + Math.sqrt(A * A - ex * ex);
    eyesAt(g, 0.07, [[-ex, ey, rc + wr + 0.002], [ex, ey, rc + wr + 0.002]]);
  },
  // A chunky toy steam engine: red boiler, blue cab with a yellow roof, yellow wheels joined by a steel rod, brass dome and bands.
  toytrain(g) {
    const red = plastic(RED), blue = plastic(BLU), yel = plastic(YEL), navy = gloss("blocksNavy", 0x22304f, 0.3, { emissive: 0x0a1020, emissiveIntensity: 0.4 });
    const brass = gold("blocksBrass"), steel = silver("blocksSteel");
    RB(g, 0.34, 0.06, 0.96, 0.02, navy, 0, 0.2, 0);
    const wheels: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [], hubs: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const z of [-0.31, 0, 0.31]) {
      wheels.push(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 32).rotateZ(Math.PI / 2).translate(sx * 0.205, 0.125, z));
      rims.push(new THREE.TorusGeometry(0.104, 0.021, 8, 32).rotateY(Math.PI / 2).translate(sx * 0.236, 0.125, z));
      hubs.push(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 16).rotateZ(Math.PI / 2).translate(sx * 0.212, 0.125, z));
    }
    batch(g, [wheels, rims, hubs], [yel, red, navy]);
    for (const sx of [-1, 1]) RB(g, 0.022, 0.036, 0.7, 0.01, steel, sx * 0.268, 0.1, 0, 2);          // coupling rods
    C(g, 0.17, 0.17, 0.6, red, 0, 0.4, 0.16, 40).rotation.x = Math.PI / 2;                            // boiler
    for (const z of [0.02, 0.26]) add(g, new THREE.TorusGeometry(0.171, 0.011, 8, 40), brass, 0, 0.4, z);
    S(g, 0.17, navy, 0, 0.4, 0.46, 1, 1, 0.26, 32, 20);                                               // smokebox door
    add(g, new THREE.TorusGeometry(0.162, 0.014, 8, 40), brass, 0, 0.4, 0.462);
    const stack = sub(g, 0, 0, 0.34);
    lathe(stack, [[0.054, 0.55], [0.046, 0.62], [0.046, 0.71], [0.076, 0.765], [0.083, 0.785], [0.07, 0.797], [0.05, 0.782], [0, 0.778]], navy, 28);
    add(stack, new THREE.TorusGeometry(0.048, 0.01, 8, 24), brass, 0, 0.62, 0).rotation.x = Math.PI / 2;
    S(g, 0.064, brass, 0, 0.568, 0.14, 1, 0.95, 1, 24, 16);                                           // steam dome
    C(g, 0.014, 0.018, 0.08, brass, 0, 0.6, -0.05, 12);                                               // whistle
    RB(g, 0.4, 0.44, 0.34, 0.035, blue, 0, 0.45, -0.29, 4);                                           // cab
    RB(g, 0.41, 0.15, 0.17, 0.03, gloss("blocksTrainWindow", 0xbfe9ff, 0.1, { emissive: 0x7fbfe0, emissiveIntensity: 0.35 }), 0, 0.53, -0.29, 3);
    RB(g, 0.47, 0.055, 0.42, 0.027, yel, 0, 0.695, -0.29, 3);                                         // roof
    RB(g, 0.36, 0.085, 0.045, 0.015, red, 0, 0.2, 0.49, 2);                                           // buffer beam
    for (const sx of [-1, 1]) C(g, 0.036, 0.036, 0.045, steel, sx * 0.11, 0.2, 0.53, 16).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.03, 0.01, 8, 20).rotateX(Math.PI / 2), steel, 0, 0.2, -0.5);     // coupling ring
    g.rotation.y = 0.55;
    const c0 = [0, 0.4, 0.46], r0 = [0.17, 0.17, 0.0442];
    eyesAt(g, 0.066, [onEll(c0, r0, -0.072, 0.425, 0.002), onEll(c0, r0, 0.072, 0.425, 0.002)]);
  },
  // A sitting plush bear: honey-brown fur, cream muzzle, tummy and paw pads, round ears and a red bow.
  teddy(g) {
    const fur = soft("blocksTeddyFur", dustTex("blocksTeddyFurTex2", "#ad6827", ["#b87632", "#a25f20", "#bd7c38"], 2600), 0xffd9a0);
    const cream = soft("blocksTeddyCream", dustTex("blocksTeddyCreamTex2", "#e2bc82", ["#ebc992", "#d8b074"], 1400), 0xfff0d0);
    const dark = gloss("blocksTeddyNose", 0x2a160c, 0.25);
    const bow = M("blocksTeddyBow", { color: 0xd8141f, roughness: 0.55, sheen: 0.8, sheenColor: 0xff9aa0, emissive: 0x5a0408, emissiveIntensity: 0.3 }, Phys);
    S(g, 0.3, fur, 0, 0.326, 0, 1, 1.08, 0.92);                                // body
    S(g, 0.2, cream, 0, 0.31, 0.145, 0.95, 1.02, 0.72, 28, 20);                // tummy
    const hc = [0, 0.8, 0.02], hr = [0.2835, 0.2565, 0.2565];
    S(g, 0.27, fur, hc[0], hc[1], hc[2], 1.05, 0.95, 0.95);                    // head
    for (const sx of [-1, 1]) {
      S(g, 0.1, fur, sx * 0.215, 1.0, 0.0, 1, 1, 0.55, 24, 16);                // ears
      S(g, 0.062, cream, sx * 0.215, 1.0, 0.034, 1, 1, 0.5, 20, 12);
      const arm = S(g, 0.095, fur, sx * 0.31, 0.43, 0.1, 1, 1.8, 1, 24, 16); arm.rotation.set(-0.35, 0, sx * 0.42);
      const leg = S(g, 0.125, fur, sx * 0.19, 0.122, 0.27, 1, 0.97, 1.5, 24, 16); leg.rotation.y = sx * 0.28;
      const pad = S(g, 0.082, cream, sx * 0.238, 0.126, 0.442, 1, 1, 0.28, 20, 12); pad.rotation.y = sx * 0.28;
      S(g, 0.07, bow, sx * 0.078, 0.588, 0.2, 1, 0.78, 0.45, 20, 12).rotation.z = sx * 0.25; // bow wings
    }
    S(g, 0.036, bow, 0, 0.588, 0.215, 1, 1, 0.8, 16, 12);                       // bow knot
    const mc = [0, 0.742, 0.235], mr = [0.132, 0.1035, 0.0862];
    S(g, 0.115, cream, mc[0], mc[1], mc[2], 1.15, 0.9, 0.75, 28, 20);          // muzzle
    S(g, 0.04, dark, 0, 0.782, 0.312, 1.25, 0.8, 0.7, 16, 12);                 // nose
    const mp = (x: number, y: number) => onEll(mc, mr, x, y, 0.002).slice(0, 3);
    const stitch = mat("blocksTeddyStitch", 0x3a2010, 0.8);
    add(g, rope([mp(0, 0.765), mp(0, 0.74), mp(0, 0.716)], 0.0065, 12, 6), stitch);
    add(g, rope([mp(-0.055, 0.722), mp(-0.03, 0.704), mp(0, 0.716), mp(0.03, 0.704), mp(0.055, 0.722)], 0.0065, 28, 6), stitch);
    eyesAt(g, 0.06, [onEll(hc, hr, -0.097, 0.872, 0.002), onEll(hc, hr, 0.097, 0.872, 0.002)]);
  },
  // Rubber super balls in a heap: big swirled ones underneath, one perched on top, two little ones that bounced clear.
  bouncyballs(g) {
    const pile = sub(g, 0.02, 0, 0.02);
    const rubber = (key: string, tex: THREE.Texture) =>
      M(key, { map: tex, roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.14, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }, Phys);
    const mats = [
      rubber("blocksBallPink", bandsTex("blocksBallPinkTex", ["#ff2f8e", "#ffe23a", "#ffffff", "#ff7a1a"], 3)),
      rubber("blocksBallBlue", bandsTex("blocksBallBlueTex", ["#1668f0", "#39d7ff", "#ffffff", "#0b2fae"], 8)),
      rubber("blocksBallGreen", bandsTex("blocksBallGreenTex", ["#1fb23a", "#d8f531", "#0e7d54", "#ffffff"], 15, 5)),
      rubber("blocksBallOrange", bandsTex("blocksBallOrangeTex", ["#ff6a12", "#8a2be2", "#ffd21a"], 22, 6)),
      rubber("blocksBallGlitter", dustTex("blocksBallGlitterTex", "#6a22c9", ["#ffffff", "#ffd0ff", "#b9f6ff", "#ffe98a"], 900)),
      rubber("blocksBallRed", bandsTex("blocksBallRedTex", ["#e3142a", "#ffffff", "#ffd21a"], 31, 4)),
    ];
    // [x, y, z, radius]; the top one rests in the dip between the three big ones
    const balls = [[-0.27, 0.25, 0.1, 0.25], [0.2, 0.22, 0.08, 0.22], [-0.03, 0.2, -0.3, 0.2], [0.003, 0.532, -0.098, 0.19], [0.0, 0.11, 0.4, 0.11], [0.46, 0.09, -0.2, 0.09]];
    balls.forEach(([x, y, z, r], i) => S(pile, r, mats[i], x, y, z, 1, 1, 1, 40, 28).rotation.set(i * 1.3 + 0.4, i * 2.1, i * 0.7 + 0.5));
    const [ax, ay, az, ar] = balls[0];
    const eye = (dx: number, dy: number) => { const dz = Math.sqrt(ar * ar - dx * dx - dy * dy); return [ax + dx, ay + dy, az + dz, dx / ar, dy / ar, dz / ar]; };
    eyesAt(pile, 0.075, [eye(-0.095, 0.07), eye(0.095, 0.07)]);
  },
  // Finale: a castle built of studded bricks on a green baseplate. Red corner towers with white battlements, blue-roofed
  // towers behind, a tall blue keep with a red spire and pennant, and a gate in the yellow wall.
  blockcastle(g) {
    const p = 0.125, h = 0.11, y0 = 0.04, set = brickSet(g);
    const YEL2 = 0xf2a40c, RED2 = 0xc40f20, BLU2 = 0x1568d0, STONE = 0xaeb9c9;
    const brick = (col: number, nx: number, nz: number, x: number, course: number, z: number) => set.put(col, brickGeo(nx, nz, p, h, false, 1).translate(x, y0 + course * h, z));
    const merlon = (x: number, y: number, z: number) => set.put(STONE, brickGeo(1, 1, p, 0.09, true, 1, 10).translate(x, y, z));
    // baseplate
    set.put(GRN, new RoundedBoxGeometry(10 * p, y0, 8 * p, 1, 0.012).translate(0, y0 / 2, 0));
    for (let i = 0; i < 10; i++) for (let k = 0; k < 8; k++) set.put(GRN, studGeo(p, (i - 4.5) * p, y0, (k - 3.5) * p, 10));
    // corner towers: the front pair are crenellated, the back pair are taller and roofed
    const cones: [number, number, number, number, number, number][] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * 3 * p, z = sz * 2 * p, n = sz > 0 ? 5 : 6, top = y0 + n * h;
      for (let c = 0; c < n; c++) brick(c % 2 ? RED2 : RED, 2, 2, x, c, z);
      set.put(STONE, brickGeo(3, 3, p, 0.04, false, 1).translate(x, top, z));
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        if (sz > 0) merlon(x + dx * p, top + 0.04, z + dz * p); else set.put(STONE, studGeo(p, x + dx * p, top + 0.04, z + dz * p, 10));
      }
      if (sz < 0) cones.push([x, top + 0.04, z, 0.165, 0.23, BLU]);
    }
    // the keep
    for (let c = 0; c < 7; c++) brick(c % 2 ? BLU2 : BLU, 2, 2, 0, c, 0);
    const kt = y0 + 7 * h;
    set.put(STONE, brickGeo(3, 3, p, 0.04, false, 1).translate(0, kt, 0));
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) set.put(STONE, studGeo(p, dx * p, kt + 0.04, dz * p, 10));
    cones.push([0, kt + 0.04, 0, 0.172, 0.26, RED]);
    // walls: the front one is a gatehouse (four courses with a doorway), the others are three courses
    const zf = 1.5 * p;
    for (const c of [0, 1]) for (const sx of [-1, 1]) brick((c + (sx > 0 ? 1 : 0)) % 2 ? YEL2 : YEL, 1, 1, sx * 1.5 * p, c, zf);
    brick(YEL2, 4, 1, 0, 2, zf); brick(YEL, 2, 1, -p, 3, zf); brick(YEL2, 2, 1, p, 3, zf);
    merlon(-0.5 * p, y0 + 4 * h, zf); merlon(0.5 * p, y0 + 4 * h, zf);
    for (const c of [0, 1, 2]) {
      if (c % 2) { brick(YEL2, 1, 1, -1.5 * p, c, -zf); brick(YEL, 2, 1, 0, c, -zf); brick(YEL2, 1, 1, 1.5 * p, c, -zf); }
      else { brick(YEL, 2, 1, -p, c, -zf); brick(YEL2, 2, 1, p, c, -zf); }
      for (const sx of [-1, 1]) {
        if (c % 2) { brick(YEL, 1, 1, sx * 2.5 * p, c, -0.5 * p); brick(YEL2, 1, 1, sx * 2.5 * p, c, 0.5 * p); }
        else brick(sx > 0 ? YEL : YEL2, 1, 2, sx * 2.5 * p, c, 0);
      }
    }
    for (const sx of [-1, 1]) { merlon(sx * 1.5 * p, y0 + 3 * h, -zf); merlon(sx * 2.5 * p, y0 + 3 * h, 0.5 * p); }
    set.done();
    // roofs with gold finials
    const brass = gold("blocksBrass");
    for (const [x, y, z, r, hh, col] of cones) {
      add(g, new THREE.ConeGeometry(r, hh, 40, 1), plastic(col), x, y + hh / 2, z);
      if (col === BLU) S(g, 0.026, brass, x, y + hh, z, 1, 1, 1, 14, 10);
    }
    // pennant on the keep
    const tip = kt + 0.04 + 0.26;
    C(g, 0.008, 0.008, 0.13, brass, 0, tip + 0.04, 0, 8);
    const pen = new THREE.Shape(); pen.moveTo(0, 0); pen.lineTo(0.12, -0.032); pen.lineTo(0, -0.064); pen.closePath();
    add(g, new THREE.ExtrudeGeometry(pen, { depth: 0.008, bevelEnabled: false }).translate(0.006, 0, -0.004), plastic(YEL), 0, tip + 0.105, 0).rotation.y = -0.3;
    // wooden gate and little dark windows
    const door = canvasTex("blocksCastleDoor", 128, 128, (c, w, hh) => {
      c.fillStyle = "#8a5326"; c.fillRect(0, 0, w, hh);
      c.strokeStyle = "#5e3514"; c.lineWidth = 3; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo((i / 6) * w, 0); c.lineTo((i / 6) * w, hh); c.stroke(); }
      c.fillStyle = "#3a3f4a"; c.fillRect(0, hh * 0.2, w, 10); c.fillRect(0, hh * 0.68, w, 10);
      c.fillStyle = "#ffcf3f"; c.beginPath(); c.arc(w * 0.42, hh * 0.5, 5, 0, 7); c.arc(w * 0.58, hh * 0.5, 5, 0, 7); c.fill();
    });
    RB(g, 2 * p - 0.006, 2 * h - 0.004, 0.05, 0.012, M("blocksCastleDoorMat", { map: door, roughness: 0.6, emissive: 0xffffff, emissiveMap: door, emissiveIntensity: 0.12 }), 0, y0 + h - 0.002, zf - 0.02, 2);
    const slit = mat("blocksCastleSlit", 0x1a2238, 0.5);
    for (const sx of [-1, 1]) RB(g, 0.05, 0.1, 0.012, 0.022, slit, sx * 3 * p, y0 + 3.3 * h, 3 * p - 0.001, 2);
    RB(g, 0.06, 0.11, 0.012, 0.026, slit, 0, y0 + 5.9 * h, p - 0.001, 2);
    eyesAt(g, 0.062, [[-0.085, y0 + 3 * h, zf + p / 2 + 0.001], [0.085, y0 + 3 * h, zf + p / 2 + 0.001]]); // above the gate, so the gate is the mouth
  },
};
