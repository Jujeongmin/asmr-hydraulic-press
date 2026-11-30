// Zone 8: Bath Time. Soap, suds and bottles: soft things that squash, powders that crumble, one jar that shatters.
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, B, RB, lathe, sub, mat, gloss, soft, jelly, glassShell, pillowCyl, blobGeo, flute,
  taperTube, eyesAt, dustTex, fadeTex, canvasTex, type Builder, type G,
} from "./kit";

type Ctx = CanvasRenderingContext2D;
/** Repeatable random numbers: textures that come in pairs (colour + bump) must line up. */
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rnd = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
const roundRect = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
};

/**
 * Superellipsoid: the pillow shape of a soap bar. e -> 0 is a box, e = 1 an ellipsoid (e1 = side profile, e2 = outline
 * seen from above). Centre at the origin, half sizes a/b/c on x/y/z. UVs are top-down, so a face drawn on a canvas
 * lands on the top (canvas top = far side).
 */
function superGeo(a: number, b: number, c: number, e1: number, e2: number, seg = 56, rings = 28) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const pw = (t: number, e: number) => Math.sign(t) * Math.pow(Math.abs(t), e);
  for (let i = 0; i <= rings; i++) {
    const v = -Math.PI / 2 + (i / rings) * Math.PI, cv = pw(Math.cos(v), e1), sv = pw(Math.sin(v), e1);
    for (let j = 0; j <= seg; j++) {
      const u = (j / seg) * Math.PI * 2 - Math.PI / 2; // seam at the back
      const x = a * cv * pw(Math.cos(u), e2), z = c * cv * pw(Math.sin(u), e2);
      pos.push(x, b * sv, z); uv.push(x / (2 * a) + 0.5, 0.5 - z / (2 * c));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const p = i * (seg + 1) + j, q = p + seg + 1;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

type Face = { base: string; lo: string; hi: string; veins?: string[]; word: string; wordY: number; font: number; crown?: number; seed: number };
/** The stamped face of a soap bar: a pressed-in frame and word (plus marbling). `bump` draws the matching height map. */
function soapFace(c: Ctx, w: number, h: number, f: Face, bump: boolean) {
  const r = seeded(f.seed), u = Math.min(w, h);
  c.fillStyle = bump ? "#909090" : f.base; c.fillRect(0, 0, w, h);
  if (!bump && f.veins) {
    c.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = f.veins[i % f.veins.length]; c.globalAlpha = 0.22 + r() * 0.3; c.lineWidth = 3 + r() * 20;
      const y = r() * h; c.beginPath(); c.moveTo(-20, y);
      c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * h * 0.8, w * 0.65, y + (r() - 0.5) * h * 0.8, w + 20, y + (r() - 0.5) * h * 0.5); c.stroke();
    }
    c.globalAlpha = 1;
  }
  const m = u * 0.13;
  c.lineWidth = u * 0.042; c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = "900 " + f.font + "px 'Arial Black', Arial, sans-serif";
  const stamp = (dx: number, dy: number) => {
    roundRect(c, m + dx, m + dy, w - 2 * m, h - 2 * m, u * 0.17); c.stroke();
    c.fillText(f.word, w / 2 + dx, h * f.wordY + dy);
    if (f.crown) { // little crown above the face
      const s = u * 0.085, cx = w / 2 + dx, cy = h * f.crown + dy;
      c.beginPath(); c.moveTo(cx - s, cy + s * 0.55); c.lineTo(cx - s * 1.1, cy - s * 0.4); c.lineTo(cx - s * 0.5, cy + s * 0.05); c.lineTo(cx, cy - s * 0.7);
      c.lineTo(cx + s * 0.5, cy + s * 0.05); c.lineTo(cx + s * 1.1, cy - s * 0.4); c.lineTo(cx + s, cy + s * 0.55); c.closePath(); c.fill();
    }
  };
  if (bump) { c.strokeStyle = c.fillStyle = c.shadowColor = "#101010"; c.shadowBlur = u * 0.012; stamp(0, 0); c.shadowBlur = 0; }
  else { c.strokeStyle = c.fillStyle = f.hi; stamp(u * 0.008, u * 0.011); c.strokeStyle = c.fillStyle = f.lo; stamp(0, 0); }
}
const soapMat = (key: string, w: number, h: number, f: Face) => M(key, {
  map: canvasTex(key + "Face", w, h, (c, cw, ch) => soapFace(c, cw, ch, f, false)),
  bumpMap: canvasTex(key + "Bump", w, h, (c, cw, ch) => soapFace(c, cw, ch, f, true)), bumpScale: 2.5,
  roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: 0.2, sheenColor: 0xffffff,
}, Phys);

/** Marbled handmade soap: a base colour with a few soft veins of its own lighter and darker shades swirled through it. */
const marbleTex = (key: string, base: string, veins: string[], seed: number) => canvasTex(key, 256, 256, (c, w, h) => {
  const r = seeded(seed);
  c.fillStyle = base; c.fillRect(0, 0, w, h); c.lineCap = "round";
  for (let i = 0; i < 16; i++) {
    c.save(); c.translate(w / 2, h / 2); c.rotate((r() - 0.5) * 2.6); c.translate(-w / 2, -h / 2); // swirls, not straight bands
    c.strokeStyle = veins[i % veins.length]; c.globalAlpha = 0.22 + r() * 0.3; c.lineWidth = 3 + r() * 10;
    const y = r() * h; c.beginPath(); c.moveTo(-60, y);
    c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * h * 1.4, w * 0.65, y + (r() - 0.5) * h * 1.4, w + 60, y + (r() - 0.5) * h * 0.8); c.stroke();
    c.restore();
  }
});

// ----- suds -----
const foamM = () => M("bathFoam", { color: 0xf4faff, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.2, emissive: 0x8fa6c4, emissiveIntensity: 0.3 }, Phys);
const bubbleM = () => M("bathBubble", { color: 0x9fdcff, roughness: 0.03, transparent: true, opacity: 0.6, depthWrite: false, clearcoat: 1,
  emissive: 0x4fc0ff, emissiveIntensity: 0.55 }, Phys);
/** Soap suds: white foam balls [x, y, z, r]; a negative r makes a see-through bubble instead. */
function suds(g: G, pts: number[][]) {
  for (const [x, y, z, r] of pts) S(g, Math.abs(r), r < 0 ? bubbleM() : foamM(), x, y, z, 1, 1, 1, 16, 12);
}

// ----- toothpaste tube -----
const TUBE_R = 0.23, TUBE_L = 0.74;
const tubeHalfH = (t: number) => 0.012 + (TUBE_R - 0.012) * (1 - Math.pow(t, 1.2)); // round at the shoulder, flat at the crimp
const tubeHalfW = (t: number) => TUBE_R * (1 + 0.5 * Math.pow(t, 1.15));
/** Squeezable tube lying along x: shoulder at -L/2, crimped flat end at +L/2, resting on the plate. UV: u along, v around. */
function tubeGeo(seg = 40, rings = 24) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, a = tubeHalfH(t), b = tubeHalfW(t);
    for (let j = 0; j <= seg; j++) {
      const ph = Math.PI / 3 - Math.PI + (j / seg) * Math.PI * 2; // label centre faces up and forward; seam underneath at the back
      pos.push(-TUBE_L / 2 + t * TUBE_L, a + Math.sin(ph) * a, Math.cos(ph) * b); uv.push(t, j / seg);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const p = i * (seg + 1) + j, q = p + seg + 1;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ----- shower puff -----
/** How far a ruffle of the puff sticks out in a given direction (0 = crease, 1 = crest). */
function ruffle(x: number, y: number, z: number) {
  const w1 = Math.sin(x * 2.6 + y * 1.7 + 1) * 1.2, w2 = Math.sin(z * 2.2 - x * 1.9 + 2) * 1.2;
  const a = Math.abs(Math.sin(x * 7.5 + y * 4.1 + z * 1.3 + w2)), b = Math.abs(Math.sin(-x * 2.2 + y * 6.6 + z * 7.2 + w1));
  const c = Math.abs(Math.sin(x * 4.3 - y * 5.9 + z * 4.8 + 0.7));
  return Math.pow(a * b, 0.35) * (0.78 + 0.22 * c);
}

export const bath: Record<string, Builder> = {
  // Pink bar of soap with a stamped face, propped up on a heap of suds.
  soap(g) {
    const bar = sub(g, 0, 0.292, 0.1); bar.rotation.x = 0.9;
    add(bar, superGeo(0.47, 0.15, 0.31, 0.5, 0.42), soapMat("bathSoapBar", 512, 336,
      { base: "#ff5f9f", lo: "#b8246c", hi: "#ffb0d0", veins: ["#ff8cbc", "#ffc4dc"], word: "SOAP", wordY: 0.66, font: 96, seed: 3 }));
    eyesAt(bar, 0.075, [[-0.11, 0.15, -0.085, 0, 1, 0], [0.11, 0.15, -0.085, 0, 1, 0]]);
    suds(bar, [[-0.36, 0.17, -0.2, 0.07], [-0.42, 0.14, -0.09, 0.05], [-0.27, 0.17, -0.25, 0.045], [-0.33, 0.2, -0.13, -0.04]]); // foam sliding down the face
    suds(g, [ // the heap behind it, and stray foam around the foot
      [-0.25, 0.17, -0.22, 0.17], [0.06, 0.19, -0.27, 0.19], [0.32, 0.15, -0.2, 0.15], [-0.08, 0.36, -0.24, 0.13], [0.2, 0.33, -0.26, 0.12],
      [-0.47, 0.1, -0.06, 0.1], [0.5, 0.09, -0.02, 0.09], [-0.5, 0.07, 0.2, 0.07], [-0.4, 0.05, 0.32, 0.05], [0.47, 0.06, 0.24, 0.06],
      [0.38, 0.04, 0.35, 0.04], [0.56, 0.05, 0.12, -0.05], [-0.56, 0.045, 0.08, -0.045], [0.34, 0.47, -0.2, -0.07], [-0.3, 0.42, -0.2, -0.05],
    ]);
  },
  // Soap cubes: a scored bar of marbled pink soap standing on edge, one corner already broken up into little cubes
  // (mint and cream ones mixed in) heaped beside it, suds round the foot and a few curled shavings.
  soapcubes(g) {
    const kinds: [number, string, string[]][] = [[0xf0206e, "#f0206e", ["#ff6aa6", "#ffb0d0", "#d01258"]],
      [0x0fb58c, "#0fb58c", ["#4fdcb8", "#b4f7e4", "#079470"]], [0xffd88a, "#ffd88a", ["#fff1cc", "#ffc062", "#ffe9b0"]]];
    const ms = kinds.map(([c, base, veins], i) => M("bathSoapCube" + i, { map: marbleTex("bathSoapCubeTex" + i, base, veins, 31 + i * 7),
      roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.25, emissive: c, emissiveIntensity: 0.18 }, Phys));
    /** One cube showing its own window of the marbling (u0, v0 = corner, du/dv = size of the window). */
    const cube = (p: G, s: number, c: number, x: number, y: number, z: number, u0: number, v0: number, du = 0.3, dv = du) => {
      const m = RB(p, s, s, s, 0.021, ms[c], x, y, z, 3), uv = m.geometry.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
      return m;
    };
    // the mother bar: 4 x 3 cubes still joined along the score lines (the veins run on from cube to cube), top right corner snapped off in steps
    const A = 0.17, P = 0.177, rows = [4, 3, 1];
    const bar = sub(g, -0.21, 0, -0.22); bar.rotation.y = 0.25;
    const score = mat("bathSoapCubeScore", 0x9c0c46, 0.6); // darker soap down in the score lines
    rows.forEach((cnt, j) => { for (let i = 0; i < cnt; i++) cube(bar, A, 0, (i - 1.5) * P, A / 2 + j * P, 0, i / 4, j / 3, 1 / 4, 1 / 3); });
    B(bar, 3 * P + A - 0.04, A - 0.02, A - 0.02, score, 0, A / 2, 0);                          // the soap between the cubes: bottom row,
    B(bar, 2 * P + A - 0.04, P + A - 0.04, A - 0.022, score, -0.5 * P, A / 2 + P / 2, 0);      // the 3 x 2 block above it,
    B(bar, A - 0.022, 2 * P + A - 0.04, A - 0.024, score, -1.5 * P, A / 2 + P, 0);             // and the left column
    cube(bar, A, 0, -0.08, 0.454, 0.012, 0.25, 0.66, 0.25, 0.33).rotation.set(0, 0.12, 0.2); // one more working loose, tipped against its neighbour
    suds(bar, [[-0.27, 0.6, 0, 0.09], [-0.18, 0.565, 0.05, 0.05], [-0.34, 0.55, 0.07, 0.045], [-0.36, 0.42, 0.06, 0.05], [-0.37, 0.3, 0.07, 0.04],
      [0.09, 0.39, 0.02, 0.045], [-0.24, 0.71, 0.03, -0.055]]); // lather on top, running down the end
    // the loose heap beside the cut corner
    const HX = 0.24, HZ = 0.1, mix = [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 1];
    const cubes: number[][] = []; // [x, centre y (0 = flat on the plate), z, size, rx, ry, rz, colour]
    let n = 0;
    const ring = (count: number, rad: number, y: number, s: number, tilt: number, a0: number, span = 6.2832) => {
      for (let i = 0; i < count; i++, n++) {
        const a = a0 + (i / count) * span + (rnd(n) - 0.5) * 0.3, rr = rad * (0.9 + rnd(n + 50) * 0.2);
        cubes.push([HX + Math.sin(a) * rr, y ? y + (rnd(n + 20) - 0.5) * 0.03 : 0, HZ + Math.cos(a) * rr, s * (0.94 + rnd(n + 9) * 0.12),
          (rnd(n + 30) - 0.5) * tilt, rnd(n + 40) * 1.57, (rnd(n + 60) - 0.5) * tilt, mix[n % mix.length]]);
      }
    };
    ring(1, 0, 0, 0.19, 0, 0); ring(6, 0.2, 0, 0.185, 0, 0.3); ring(3, 0.38, 0, 0.175, 0, -0.9, 2.1); // on the plate
    ring(3, 0.12, 0.285, 0.185, 0.5, 1.6, 4.2);                                                        // second layer, behind the two below
    cubes.push([HX - 0.125, 0.29, HZ + 0.27, 0.2, 0, 0, -0.1, 0], [HX + 0.125, 0.287, HZ + 0.265, 0.2, 0, 0, 0.12, 0]); // the two that face the front and carry the eyes
    ring(1, 0.03, 0.465, 0.18, 0.7, 2.5);                                                              // top of the heap
    cubes.push([-0.44, 0, 0.25, 0.18, 0, 0.6, 0, 1], [-0.21, 0, 0.48, 0.17, 0, 0.35, 0, 2]);              // strays that rolled away
    cubes.forEach(([x, y, z, s, rx, ry, rz, c], i) => cube(g, s, c, x, y || s / 2, z, rnd(i + 70) * 0.7, rnd(i + 80) * 0.7).rotation.set(rx, ry, rz, "YXZ"));
    suds(g, [[-0.47, 0.08, 0, 0.08], [-0.38, 0.055, 0.05, 0.055], [-0.5, 0.045, 0.11, 0.045], [-0.42, 0.135, 0.06, -0.04],            // lather at the foot of the bar
      [0.07, 0.08, -0.12, 0.08], [-0.03, 0.05, -0.08, 0.05], [0.24, 0.09, -0.21, 0.09], [0.38, 0.11, -0.2, 0.11], [0.5, 0.07, -0.08, 0.07], [0.53, 0.045, 0.29, 0.045], [0.3, 0.04, 0.5, 0.04], [-0.27, 0.05, 0.3, 0.05],
      [HX + 0.1, 0.425, HZ - 0.1, 0.05], [HX + 0.16, 0.42, HZ - 0.01, 0.04], [HX - 0.1, 0.43, HZ - 0.03, -0.05], [HX + 0.02, 0.63, HZ + 0.03, -0.055]]); // and on the heap
    add(g, blobGeo(0.2, 0.012, [[3, 0.18, 1], [5, 0.08, 2]]), jelly("bathWater", 0x8fd6ff, 0.55), -0.36, 0, 0.14); // soapy water it left on the plate
    const curl = (x: number, z: number, ry: number, rho: number) => { // soap shaving: a flat ribbon curled up on itself
      const s = sub(g, x, 0, z), pts: THREE.Vector3[] = []; s.rotation.y = ry;
      for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * 9.42, r = rho * (1 - 0.35 * t); pts.push(V3(t * 0.03, rho + 0.008 - Math.cos(a) * r, Math.sin(a) * r)); }
      add(s, taperTube(new THREE.CatmullRomCurve3(pts), () => 0.008, 48, 8), ms[0]).scale.x = 3.5;
    };
    curl(-0.46, 0.45, 0.5, 0.04); curl(0.46, -0.32, -0.4, 0.035); curl(0, 0.57, 1.75, 0.03);
    eyesAt(g, 0.078, [[HX - 0.125, 0.295, HZ + 0.374], [HX + 0.125, 0.292, HZ + 0.369]]);
  },
  // Bath bomb: a powdery ball pressed from swirled colours, mould seam round the middle, dried petals on top,
  // already fizzing a little where it touches the wet plate.
  bathbomb(g) {
    const tex = canvasTex("bathBombSwirl", 512, 256, (c, w, h) => {
      const r = seeded(7), cols = ["#19c9cf", "#ffd23f", "#8a5cf6", "#ff4fa3", "#ffffff", "#19c9cf", "#ff7a3d", "#8a5cf6", "#ff4fa3", "#ffd23f"];
      c.fillStyle = "#ff4fa3"; c.fillRect(0, 0, w, h); c.lineCap = "round";
      for (let i = 0; i < 20; i++) { // wavy ribbons; whole numbers of waves so the wrap-around matches
        c.strokeStyle = cols[i % cols.length]; c.lineWidth = 8 + r() * 18;
        const y0 = ((i + 0.5) / 20) * h, ph = r() * 6.28, amp = 10 + r() * 26, f = 2 + Math.floor(r() * 3);
        c.beginPath();
        for (let x = -8; x <= w + 8; x += 6) c.lineTo(x, y0 + Math.sin((x / w) * 6.2832 * f + ph) * amp + Math.sin((x / w) * 6.2832 * 7 + ph * 2) * 4);
        c.stroke();
      }
      for (let i = 0; i < 3600; i++) { // pressed powder
        c.globalAlpha = 0.15 + r() * 0.35; c.fillStyle = i % 3 ? "#ffffff" : "#5a3a7a";
        const s = 0.8 + r() * 1.8; c.fillRect(r() * w, r() * h, s, s);
      }
      c.globalAlpha = 1;
    });
    const R = 0.45, ball = sub(g, 0, R, 0); ball.rotation.set(0.5, 0.3, 0.45);
    S(ball, R, soft("bathBombSkin", tex, 0xfff0fa), 0, 0, 0, 1, 1, 1, 48, 32);
    add(ball, new THREE.TorusGeometry(R + 0.001, 0.014, 8, 72), mat("bathBombSeam", 0xffe6f2, 0.9)).rotation.x = Math.PI / 2;
    const petals = [mat("bathPetalRose", 0xd4144f, 0.7), mat("bathPetalPink", 0xff9cc0, 0.7), mat("bathPetalBud", 0x6a3fd0, 0.7)];
    for (let i = 0; i < 13; i++) { // petals and lavender buds pressed into the top (the real top, not the tilted pole)
      const p = sub(g, 0, R, 0); p.rotation.order = "YXZ"; p.rotation.set(0.1 + (i % 5) * 0.11 + (i % 2) * 0.05, i * 2.4, 0);
      const bud = i % 3 === 2;
      S(p, bud ? 0.022 : 0.05, petals[i % 3], 0, R + 0.004, 0, bud ? 1 : 1.25, bud ? 0.7 : 0.2, bud ? 2 : 0.8, 10, 8).rotation.y = i * 1.3;
    }
    add(g, blobGeo(0.46, 0.014, [[3, 0.12, 1], [5, 0.07, 3], [2, 0.08, 0]]), jelly("bathBombFizz", 0xff8fd6, 0.55));    // tinted water it sits in
    add(g, blobGeo(0.1, 0.012, [[3, 0.15, 2]]), jelly("bathBombFizzB", 0x6fe0ea, 0.55), 0.5, 0, 0.22);
    const fizz: number[][] = []; // a ring of fizz round the foot
    for (let i = 0; i < 16; i++) { const a = i * 0.41 + rnd(i) * 0.2, rr = 0.2 + rnd(i + 7) * 0.16, s = 0.028 + rnd(i + 3) * 0.035; fizz.push([Math.sin(a) * rr, s, Math.cos(a) * rr, i % 6 === 5 ? -s : s]); }
    suds(g, fizz);
  },
  // Yellow bath sponge with a waist, full of holes, foam on one corner and a little water under it.
  sponge(g) {
    const pores = (bump: boolean) => (c: Ctx, w: number, h: number) => {
      const r = seeded(11);
      c.fillStyle = bump ? "#b0b0b0" : "#ffc41a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 230; i++) {
        const x = r() * w, y = r() * h, s = i < 26 ? 7 + r() * 7 : 1.5 + r() * 4.5;
        if (!bump) { c.fillStyle = "#ffe07a"; c.beginPath(); c.ellipse(x - 0.8, y - 1.2, s * 0.68, s * 1.06, 0, 0, 7); c.fill(); } // lit lip of the hole
        c.fillStyle = bump ? "#000000" : i % 3 ? "#c9820a" : "#a8660a"; c.beginPath(); c.ellipse(x, y, s * 0.6, s, r() * 0.6, 0, 7); c.fill();
      }
    };
    const m = M("bathSponge", { map: canvasTex("bathSpongeTex", 256, 256, pores(false)), bumpMap: canvasTex("bathSpongeBump", 256, 256, pores(true)),
      bumpScale: 3, roughness: 0.95 });
    const W = 0.96, geo = new RoundedBoxGeometry(W, 0.42, 0.62, 6, 0.1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { // pinch the middle (the classic bath sponge outline) and soften the faces
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      pos.setXYZ(i, x, y + 0.012 * Math.sin(x * 11 + z * 7) * Math.sign(y), z * (1 - 0.17 * Math.cos((Math.PI * x) / W)) + 0.008 * Math.sin(x * 13 + y * 9));
    }
    pos.needsUpdate = true;
    const s = sub(g, 0, 0.222, 0); s.rotation.y = 0.16;
    add(s, geo, m);
    suds(s, [[0.27, 0.27, -0.1, 0.1], [0.38, 0.24, 0.03, 0.07], [0.15, 0.26, -0.17, 0.08], [0.3, 0.33, -0.05, 0.06], [0.2, 0.25, 0.02, 0.055],
      [0.46, 0.14, 0.14, 0.05], [0.4, 0.3, -0.12, -0.06], [0.1, 0.3, -0.08, -0.04]]);
    const water = jelly("bathWater", 0x8fd6ff, 0.55);
    add(g, blobGeo(0.26, 0.02, [[3, 0.16, 1], [5, 0.08, 2]]), water, -0.4, 0, 0.3);
    add(g, blobGeo(0.08, 0.018, [[3, 0.15, 0]]), water, -0.1, 0, 0.5);
    add(g, blobGeo(0.05, 0.014, [[2, 0.2, 2]]), water, 0.5, 0, 0.42);
  },
  // Toothpaste: a squeezed white tube lying on the plate, cap off, a striped worm of paste already out.
  toothpaste(g) {
    const t = sub(g, 0.11, 0, -0.1); t.rotation.y = 0.14;
    const label = canvasTex("bathPasteLabel", 512, 256, (c, w, h) => { // x = along the tube, y = around it (middle = facing up/front)
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1f6fe0"; c.beginPath(); c.moveTo(0, h * 0.74);
      c.bezierCurveTo(w * 0.3, h * 0.6, w * 0.6, h * 0.86, w, h * 0.66); c.lineTo(w, h); c.lineTo(0, h); c.fill();           // blue belly
      c.strokeStyle = "#ff2f4f"; c.lineWidth = 16; c.beginPath(); c.moveTo(0, h * 0.72);
      c.bezierCurveTo(w * 0.3, h * 0.58, w * 0.6, h * 0.84, w, h * 0.64); c.stroke();                                         // red swoosh
      c.fillStyle = "#1f6fe0"; c.font = "900 64px 'Arial Black', Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("MINT", w * 0.7, h * 0.44);
      c.fillStyle = "#19c9b8"; for (const [x, y, r] of [[0.5, 0.3, 7], [0.9, 0.3, 6], [0.52, 0.54, 5]]) { c.beginPath(); c.arc(w * x, h * y, r, 0, 7); c.fill(); }
      c.fillStyle = "#1f6fe0"; c.fillRect(0, 0, w, h * 0.12);
    });
    add(t, tubeGeo(), M("bathPasteTube", { map: label, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2 }, Phys));
    const white = gloss("bathPasteWhite", 0xf4f6f8, 0.35), x0 = -TUBE_L / 2;
    C(t, 0.085, TUBE_R, 0.1, white, x0 - 0.05, TUBE_R, 0, 32).rotation.z = Math.PI / 2;                 // shoulder
    C(t, 0.066, 0.066, 0.12, white, x0 - 0.15, TUBE_R, 0, 20).rotation.z = Math.PI / 2;                 // threaded nozzle
    for (const dx of [0.125, 0.155, 0.185]) add(t, new THREE.TorusGeometry(0.068, 0.01, 6, 20), white, x0 - dx, TUBE_R, 0).rotation.y = Math.PI / 2;
    const crimp = canvasTex("bathPasteCrimp", 64, 16, (c, w, h) => { c.fillStyle = "#e8edf2"; c.fillRect(0, 0, w, h); c.fillStyle = "#b4bec9"; for (let i = 0; i < 5; i++) c.fillRect(6 + i * 12, 0, 4, h); });
    B(t, 0.075, 0.022, tubeHalfW(1) * 2 + 0.012, M("bathPasteCrimp", { map: crimp, roughness: 0.4 }), TUBE_L / 2 + 0.03, 0.013, 0);
    // the paste: out of the nozzle, down onto the plate, then a lazy squiggle toward the viewer
    const stripes = canvasTex("bathPasteStripes", 16, 64, (c, w, h) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); c.fillStyle = "#12c9bd"; c.fillRect(0, 8, w, 9); c.fillStyle = "#ff3355"; c.fillRect(0, 28, w, 8); c.fillStyle = "#1f6fe0"; c.fillRect(0, 48, w, 8);
    });
    const nx = x0 - 0.2, paste = M("bathPaste", { map: stripes, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.2 }, Phys);
    const worm = new THREE.CatmullRomCurve3([V3(nx + 0.03, TUBE_R, 0), V3(nx - 0.03, TUBE_R - 0.005, 0.005), V3(nx - 0.075, 0.14, 0.05), V3(nx - 0.05, 0.06, 0.17),
      V3(nx + 0.03, 0.05, 0.31), V3(nx + 0.12, 0.05, 0.43), V3(nx + 0.2, 0.05, 0.35), V3(nx + 0.29, 0.05, 0.45), V3(nx + 0.38, 0.05, 0.37), V3(nx + 0.46, 0.055, 0.45), V3(nx + 0.48, 0.1, 0.47)]);
    add(t, taperTube(worm, (k) => 0.05 * (k > 0.9 ? 1 - ((k - 0.9) / 0.1) * 0.8 : 1), 80, 12), paste);
    // the cap, standing on the plate next to it
    const cap = gloss("bathPasteCap", 0xff2f4f, 0.3);
    add(t, flute(new THREE.CylinderGeometry(0.066, 0.086, 0.13, 32, 1), 16, 0.045), cap, 0.36, 0.065, 0.52);
    S(t, 0.066, cap, 0.36, 0.128, 0.52, 1, 0.22, 1, 20, 8);
    eyesAt(t, 0.08, [[-0.281, tubeHalfH(0.12) * 1.5, tubeHalfW(0.12) * 0.868, 0.12, 0.5, 0.86], [-0.096, tubeHalfH(0.37) * 1.5, tubeHalfW(0.37) * 0.868, 0.12, 0.5, 0.86]]);
  },
  // Shampoo: a glossy pink pump bottle with a paper label.
  shampoo(g) {
    const sx = 1.08, sz = 0.64;
    const body = lathe(g, [[0, 0], [0.25, 0], [0.29, 0.02], [0.31, 0.08], [0.315, 0.4], [0.305, 0.62], [0.27, 0.72], [0.2, 0.79], [0.13, 0.82], [0.115, 0.84], [0.115, 0.88], [0, 0.88]],
      gloss("bathShampooBody", 0xff2f93, 0.2, { emissive: 0x7a0038, emissiveIntensity: 0.25 }), 56);
    body.scale.set(sx, 1, sz);
    const label = canvasTex("bathShampooLabel", 512, 256, (c, w, h) => {
      c.fillStyle = "#fff6ea"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff2f93"; c.fillRect(0, 0, w, 22); c.fillRect(0, h - 22, w, 22);
      c.fillStyle = "#c2186e"; c.font = "900 72px 'Arial Black', Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("SHAMPOO", w / 2, h * 0.6, w * 0.86);
      c.strokeStyle = "#2fb8e6"; c.lineWidth = 5; // bubbles
      for (const [x, y, r] of [[0.2, 0.28, 18], [0.3, 0.2, 10], [0.5, 0.25, 14], [0.72, 0.22, 11], [0.82, 0.3, 17], [0.62, 0.3, 7]]) { c.beginPath(); c.arc(w * x, h * y, r, 0, 7); c.stroke(); }
    });
    const lbl = add(g, new THREE.CylinderGeometry(0.319, 0.319, 0.32, 32, 1, true, -1.0, 2.0), M("bathShampooLabel", { map: label, roughness: 0.55 }), 0, 0.29, 0);
    lbl.scale.set(sx, 1, sz);
    const white = gloss("bathPumpWhite", 0xf3f1f6, 0.3);
    add(g, flute(new THREE.CylinderGeometry(0.125, 0.135, 0.1, 40, 1), 20, 0.03), white, 0, 0.9, 0);  // screw collar
    C(g, 0.036, 0.036, 0.14, white, 0, 1.01, 0, 16);                                                 // pump stem
    const head = sub(g, 0, 1.08, 0); head.rotation.y = -0.45;
    RB(head, 0.36, 0.075, 0.14, 0.035, white, 0.09, 0.035, 0, 4);
    C(head, 0.026, 0.03, 0.07, white, 0.245, -0.01, 0, 14);                                          // spout
    S(head, 0.022, gloss("bathShampooDrop", 0xff6fb8, 0.15), 0.245, -0.055, 0, 1, 1.5, 1, 12, 10);   // a drop about to fall
    // where the shampoo squirts out when the press pushes the pump down (game.ts squash): the spout tip, and out along it
    const ry = head.rotation.y, tipX = 0.245 + 0.03;
    g.userData.nozzle = { at: [tipX * Math.cos(ry), 1.08 - 0.06, -tipX * Math.sin(ry)], dir: [Math.cos(ry), -0.35, -Math.sin(ry)] };
    eyesAt(g, 0.08, [[-0.11, 0.6, 0.186, -0.2, 0, 0.98], [0.11, 0.6, 0.186, 0.2, 0, 0.98]]);
  },
  // Pillar candle: a chunky lavender pillar with a lit wick, wax running down the sides into a little puddle.
  candle(g) {
    const R = 0.34, H = 0.6;
    const wax = M("bathCandleWax", { color: 0x9565ff, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35, sheen: 0.5, sheenColor: 0xe6d6ff,
      emissive: 0x4a1fb0, emissiveIntensity: 0.3 }, Phys);
    const geo = new THREE.LatheGeometry([[0, 0], [R - 0.03, 0], [R, 0.03], [R, 0.2], [R, 0.4], [R, 0.54], [R - 0.012, H - 0.01], [R - 0.045, H], [R - 0.09, H - 0.03], [0, H - 0.05]]
      .map(([x, y]) => new THREE.Vector2(x, y)), 56);
    const rim = (a: number) => 0.022 * Math.sin(3 * a + 1) + 0.014 * Math.sin(5 * a + 2.2); // the melted rim is not level
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rr = Math.hypot(x, z);
      if (y > 0.46 && rr > 0.24) pos.setY(i, y + rim(Math.atan2(x, z)) * Math.min(1, (y - 0.46) / 0.1) * Math.min(1, (rr - 0.24) / 0.06));
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
    add(g, geo, wax);
    C(g, R - 0.085, R - 0.085, 0.012, gloss("bathCandlePool", 0xc7abff, 0.06, { emissive: 0x7a4fe0, emissiveIntensity: 0.5 }), 0, H - 0.028, 0, 32); // molten pool
    // drips: [angle from the front, length]. The long ones keep clear of the face.
    for (const [a, len] of [[0.55, 0.03], [-0.28, 0.022], [1.15, 0.29], [-1.0, 0.2], [1.95, 0.16], [-1.75, 0.35], [2.75, 0.24], [-2.6, 0.11]]) {
      const sx = Math.sin(a), cz = Math.cos(a), top = H + rim(a);
      const p = (rr: number, y: number) => V3(sx * rr, y, cz * rr);
      const curve = new THREE.CatmullRomCurve3([p(R - 0.06, top - 0.012), p(R - 0.02, top + 0.004), p(R + 0.008, top - 0.03), p(R + 0.012, top - 0.03 - len * 0.5), p(R + 0.012, top - 0.03 - len)]);
      add(g, taperTube(curve, (t) => 0.022 + 0.012 * t * t, 16, 10), wax);
      S(g, 0.037, wax, sx * (R + 0.012), top - 0.035 - len, cz * (R + 0.012), 1, 1.3, 1, 14, 10);
    }
    // puddle round the foot: kept short at the front (the icon camera looks down from there), wider to the sides
    add(g, blobGeo(0.38, 0.03, [[3, 0.06, 3.4], [5, 0.04, 0.3]]), wax, 0, 0, -0.04).scale.x = 1.14;
    add(g, blobGeo(0.07, 0.025, [[3, 0.15, 1]]), wax, 0.55, 0, 0.14);                                   // drops that landed further out
    add(g, blobGeo(0.055, 0.022, [[3, 0.15, 3]]), wax, -0.52, 0, -0.1);
    C(g, 0.012, 0.014, 0.1, mat("bathWick", 0x1c1512, 0.9), 0.005, H + 0.01, 0, 8).rotation.z = -0.12;
    const fire = fadeTex("bathFlameHot", [[0, "#3f7dff"], [0.16, "#ff5a00"], [0.55, "#ff9a00"], [1, "#ffd21a"]]);
    const flame = lathe(g, [[0, 0], [0.03, 0.008], [0.058, 0.045], [0.06, 0.085], [0.045, 0.13], [0.024, 0.175], [0.008, 0.21], [0, 0.225]],
      M("bathFlameHot", { map: fire, emissive: 0xffffff, emissiveMap: fire, emissiveIntensity: 0.8, roughness: 1 }), 24); flame.position.set(0.012, H + 0.045, 0); flame.scale.set(1.15, 1.15, 1.15);
    eyesAt(g, 0.085, [[-0.128, 0.38, 0.322, -0.37, 0, 0.93], [0.128, 0.38, 0.322, 0.37, 0, 0.93]]);
  },
  // Bath salts: a corked glass jar of coarse salt in pink, lilac and aqua layers, twine and a paper tag round the neck.
  bathsalt(g) {
    const layers = canvasTex("bathSaltLayers", 256, 256, (c, w, h) => {
      const r = seeded(21);
      c.fillStyle = "#ff4f9f"; c.fillRect(0, 0, w, h);
      for (const [col, y0, ph] of [["#a57bff", 0.36, 1], ["#22c4dc", 0.68, 3]] as [string, number, number][]) { // lower layers, uneven borders
        c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h * y0 + Math.sin((x / w) * 6.2832 * 2 + ph) * 9 + Math.sin((x / w) * 6.2832 * 5 + ph) * 4);
        c.lineTo(w, h); c.fill();
      }
      for (let i = 0; i < 2600; i++) { // coarse crystals
        c.globalAlpha = 0.2 + r() * 0.4; c.fillStyle = i % 4 ? "#ffffff" : "#3a2a6a";
        const s = 2 + r() * 4; c.fillRect(r() * w, r() * h, s, s * (0.6 + r() * 0.6));
      }
      c.globalAlpha = 1;
    });
    const side = M("bathSaltSide", { map: layers, roughness: 0.55, emissive: 0xffffff, emissiveMap: layers, emissiveIntensity: 0.18 });
    const pink = M("bathSaltTop", { map: dustTex("bathSaltPinkTex", "#ff4f9f", ["#ffffff", "#ffb3d6", "#c22a78"], 2400), roughness: 0.55 });
    C(g, 0.345, 0.345, 0.56, [side, pink, pink], 0, 0.32, 0, 40);
    S(g, 0.335, pink, 0, 0.6, 0, 1, 0.16, 1, 28, 12);                                                 // heaped top
    lathe(g, [[0, 0], [0.33, 0], [0.37, 0.015], [0.38, 0.07], [0.38, 0.6], [0.365, 0.68], [0.31, 0.75], [0.275, 0.78], [0.275, 0.86], [0.3, 0.87], [0.3, 0.9], [0.262, 0.9]],
      glassShell("bathJarGlass", 0xd8f4ff, 0.26), 48);
    add(g, pillowCyl(0.266, 0.2, 0.03, 0.01), M("bathCork", { map: dustTex("bathCorkTex", "#c8965a", ["#8f6230", "#e2bb85", "#a87840"], 1500), roughness: 0.9 }), 0, 0.84, 0);
    const twine = mat("bathTwine", 0xd8b27a, 0.9);
    for (const y of [0.805, 0.828]) add(g, new THREE.TorusGeometry(0.283, 0.012, 8, 40), twine, 0, y, 0).rotation.x = Math.PI / 2;
    const a = 0.98, tag = sub(g, Math.sin(a) * 0.392, 0.615, Math.cos(a) * 0.392); tag.rotation.set(-0.12, a, 0.1, "YXZ"); // tag hanging down the shoulder
    const paper = canvasTex("bathSaltTag", 128, 160, (c, w, h) => {
      c.fillStyle = "#e0b070"; c.fillRect(0, 0, w, h); c.strokeStyle = "#8a5a22"; c.lineWidth = 5; c.strokeRect(9, 9, w - 18, h - 18);
      c.fillStyle = "#6b4216"; c.beginPath(); c.arc(w / 2, 26, 8, 0, 7); c.fill();
      c.font = "900 38px 'Arial Black', Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SALT", w / 2, h * 0.58, w - 30);
    });
    RB(tag, 0.17, 0.21, 0.014, 0.02, M("bathSaltTag", { map: paper, roughness: 0.8 }), 0, 0, 0, 2);
    C(tag, 0.006, 0.006, 0.17, twine, 0, 0.165, -0.035, 6).rotation.x = 0.55;                          // its string, up to the neck
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.045, 0.011, 6, 16), twine, Math.sin(a) * 0.3 + s * 0.04, 0.83, Math.cos(a) * 0.3).rotation.set(0.3, a, s * 0.9, "YXZ"); // bow
    const cg = new THREE.IcosahedronGeometry(1, 0); // a few crystals spilled on the plate
    const grains = [0xff4f9f, 0xa57bff, 0x22c4dc].map((col, i) => M("bathSaltGrain" + i, { color: col, roughness: 0.25, flatShading: true, emissive: col, emissiveIntensity: 0.15 }));
    for (let i = 0; i < 11; i++) {
      const an = 0.5 + i * 0.47 + (i % 3) * 0.2, rr = 0.46 + (i % 4) * 0.045, s = 0.02 + (i % 3) * 0.008;
      const m = add(g, cg, grains[i % 3], Math.sin(an - 1.4) * rr, s * 0.75, Math.cos(an - 1.4) * rr * 0.9); m.scale.set(s, s * 0.9, s * 1.2); m.rotation.set(i, i * 2, i * 3);
    }
    eyesAt(g, 0.085, [[-0.12, 0.47, 0.363, -0.3, 0, 0.95], [0.12, 0.47, 0.363, 0.3, 0, 0.95]]);
  },
  // Shower puff: a ball of bunched-up netting with a rope loop to hang it by.
  loofah(g) {
    const R = 0.5, geo = new THREE.SphereGeometry(1, 112, 72); geo.rotateY(-Math.PI / 2); // seam to the back
    const pos = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3);
    const deep = new THREE.Color(0x0842b4), lite = new THREE.Color(0x45c4ff), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), f = ruffle(x, y, z), r = R * (0.8 + 0.24 * f);
      pos.setXYZ(i, x * r, y * r * 0.94, z * r);
      tmp.copy(deep).lerp(lite, Math.pow(f, 1.3)); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; // dark in the creases
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); geo.computeBoundingBox();
    const lift = -geo.boundingBox!.min.y, top = geo.boundingBox!.max.y + lift;
    const net = canvasTex("bathPuffNet", 64, 64, (c, w, h) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); c.strokeStyle = "#8fa9c4"; c.lineWidth = 2;
      for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + h, h); c.stroke(); c.beginPath(); c.moveTo(i * 16 + h, 0); c.lineTo(i * 16, h); c.stroke(); }
    });
    net.wrapS = net.wrapT = THREE.RepeatWrapping; net.repeat.set(20, 10);
    add(g, geo, M("bathPuff", { map: net, vertexColors: true, roughness: 0.6, sheen: 0.35, sheenColor: 0xffffff, sheenRoughness: 0.5 }, Phys), 0, lift, 0);
    const rope = mat("bathRope", 0xfff6e6, 0.85);
    add(g, new THREE.TorusGeometry(0.14, 0.021, 10, 36), rope, 0.02, top + 0.09, 0).rotation.set(0, 0.6, 0.15);
    S(g, 0.05, rope, 0.01, top - 0.02, 0, 1.1, 0.8, 1.1, 14, 10);
    const d = V3(0.2, 0.1, 0.97).normalize();
    eyesAt(g, 0.1, [[-d.x * R, lift + d.y * R, d.z * R, -d.x, d.y, d.z], [d.x * R, lift + d.y * R, d.z * R, d.x, d.y, d.z]]);
  },
  // Giant soap (zone finale): a huge marbled bar standing on end in a mountain of suds, crown stamped on its face.
  giantsoap(g) {
    const A = 0.58, T = 0.25, Hh = 0.5;
    const geo = superGeo(A, T, Hh, 0.4, 0.36, 72, 36); geo.rotateX(Math.PI / 2); geo.translate(0, Hh, 0); // stood up: the stamped top becomes the front
    add(g, geo, soapMat("bathGiantSoap", 512, 440,
      { base: "#06988b", lo: "#03655f", hi: "#5fe8d6", veins: ["#35d4c2", "#c8f9f1", "#057a71"], word: "SOAP", wordY: 0.72, font: 124, crown: 0.2, seed: 9 }));
    suds(g, [
      [-0.46, 0.11, 0.3, 0.11], [-0.3, 0.08, 0.37, 0.08], [-0.58, 0.09, 0.12, 0.09], [0.48, 0.12, 0.28, 0.12], [0.32, 0.07, 0.37, 0.07], [0.6, 0.08, 0.1, 0.08],
      [0.17, 0.05, 0.35, 0.05], [-0.14, 0.045, 0.34, 0.045], [-0.28, 0.2, -0.3, 0.2], [0.1, 0.22, -0.34, 0.22], [0.42, 0.17, -0.28, 0.17], [-0.54, 0.14, -0.18, 0.14],
      [0.56, 0.3, 0.13, 0.08], [0.585, 0.43, 0.09, 0.06], [0.53, 0.22, 0.22, 0.07],                                  // climbing the side
      [-0.45, 0.95, 0.05, 0.11], [-0.3, 1.02, 0.0, 0.09], [-0.55, 0.83, 0.08, 0.08], [-0.38, 0.92, 0.17, 0.07], [-0.17, 1.03, 0.03, 0.06], [-0.54, 0.72, 0.13, 0.05], // foam cap on one corner
      [-0.34, 1.12, 0.02, -0.065], [-0.5, 1.05, 0.1, -0.05], [0.62, 0.53, 0.11, -0.055], [0.46, 0.1, 0.43, -0.05], [-0.57, 0.22, 0.22, -0.06], [0.3, 0.36, -0.3, -0.08],
    ]);
    eyesAt(g, 0.11, [[-0.16, 0.6, T - 0.004], [0.16, 0.6, T - 0.004]]);
  },
};
