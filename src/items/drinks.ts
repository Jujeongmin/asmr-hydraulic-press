// Zone 12: Drink Bar. Cartons, cups, bottles and cans: everything here is full of something that squirts.
// See-through containers are built the same way: an opaque, slightly glowing liquid core with a thin clear shell
// drawn over it (no transmission, so it stays cheap on phones). The shell is what the googly eyes stick to.
import {
  THREE, M, Phys, V3, add, S, C, RB, sub, mat, gloss, silver, glassShell, flute, eyesAt, canvasTex, type Builder, type G,
} from "./kit";

type Ctx = CanvasRenderingContext2D;
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const LG = (pts: number[][], seg = 48, phi0 = 0, phiLen = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg, phi0, phiLen);
/** Smooth a hand-drawn bottle profile. */
const spline = (pts: number[][], n = 64) => new THREE.SplineCurve(pts.map(([x, y]) => V2(x, y))).getPoints(n).map((p) => [Math.max(0, p.x), Math.max(0, p.y)]);

/** The part of a profile's outer wall between two heights, moved in or out by `off`. */
function wall(pts: number[][], y0: number, y1: number, off = 0): number[][] {
  const out: number[][] = [];
  const at = (a: number[], b: number[], y: number) => [a[0] + (b[0] - a[0]) * ((y - a[1]) / (b[1] - a[1] || 1)) + off, y];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (b[1] <= y0 || a[1] >= y1) continue;
    if (!out.length) out.push(a[1] < y0 ? at(a, b, y0) : [a[0] + off, a[1]]);
    out.push(b[1] > y1 ? at(a, b, y1) : [b[0] + off, b[1]]);
  }
  return out;
}
/** The liquid inside a container: its wall moved in by `d`, closed flat at the bottom and at the fill line. */
const fill = (pts: number[][], d: number, y0: number, y1: number) => [[0, y0], ...wall(pts, y0, y1, -d), [0, y1]];
/** Radius of a profile at a height. */
function rAt(pts: number[][], y: number) {
  for (let i = pts.length - 1; i > 0; i--) {
    const a = pts[i - 1], b = pts[i];
    if (b[1] > a[1] && a[1] <= y && b[1] >= y) return a[0] + (b[0] - a[0]) * ((y - a[1]) / (b[1] - a[1]));
  }
  return pts[pts.length - 1][0];
}
/** Texture v = height (lathe geometry maps v along the profile, which smears gradients and labels). */
function yUV<T extends THREE.BufferGeometry>(geo: T, y0: number, y1: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
  return geo;
}
/** Petal feet of a blown plastic bottle: the base swells into `n` lobes that fade out by `yTop`. */
function petal<T extends THREE.BufferGeometry>(geo: T, n: number, amp: number, yTop: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y >= yTop || Math.hypot(x, z) < 1e-4) continue;
    const k = 1 + amp * Math.cos(n * Math.atan2(z, x)) * (1 - y / yTop);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}

// ----- materials -----
const clear = () => glassShell("drinksClear", 0xeaf6ff, 0.13, { emissiveIntensity: 0.05 });
const thick = () => glassShell("drinksThick", 0xd2eaff, 0.5);
const liquid = (key: string, color: number, glow: number, k = 0.4, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.2, envMapIntensity: 0.5, emissive: glow, emissiveIntensity: k, ...extra }, Phys);
/** Air bubbles and beads of condensation. */
const bead = () => M("drinksBead", { color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.62, emissive: 0xcfeaff, emissiveIntensity: 0.6 });
/** Clear shell drawn after everything inside it. */
const shell = (g: G, geo: THREE.BufferGeometry, m: THREE.Material) => { const o = add(g, geo, m); o.renderOrder = 2; return o; };
/** Clear container wall over a profile. The part in front of the drink is tinted with the drink's colour, so the
 *  haze of the plastic deepens the drink instead of greying it; above the fill line it is plain clear. */
function vessel(g: G, prof: number[][], yT: number, key: string, color: number, shape: (geo: THREE.LatheGeometry) => THREE.BufferGeometry = (x) => x, seg = 48) {
  shell(g, shape(LG(wall(prof, -1, yT), seg)), glassShell(key, color, 0.16, { emissiveIntensity: 0.06 }));
  shell(g, shape(LG(wall(prof, yT, 99), seg)), clear());
}
/** Small flat blob stuck on a round wall at angle `a` (0 = front). */
const stuck = (g: G, r: number, m: THREE.Material, R: number, a: number, y: number, sy = 1, thin = 0.42, ws = 10, hs = 8) => {
  const o = S(g, r, m, Math.sin(a) * R, y, Math.cos(a) * R, 1, sy, thin, ws, hs); o.rotation.y = a; return o;
};
/** Eyes on a round cup wall: `r` = wall radius at height y, `slope` = how fast the wall widens upward. */
const eyesOnCup = (g: G, er: number, y: number, r: number, slope: number, dx: number) =>
  eyesAt(g, er, [-1, 1].map((s) => { const x = s * dx, z = Math.sqrt(r * r - x * x); return [x, y, z, x, -slope * r, z]; }));

// ----- textures -----
const word = (c: Ctx, t: string, x: number, y: number, px: number, col: string, italic = false) => {
  c.fillStyle = col; c.font = `${italic ? "italic " : ""}900 ${px}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y);
};
/** Label that wraps right round: the motif is drawn on the front (u = 0) and on the back. */
const wrapTex = (key: string, w: number, h: number, bg: (c: Ctx, w: number, h: number) => void, motif: (c: Ctx, cx: number, h: number) => void) =>
  canvasTex(key, w, h, (c, cw, ch) => { bg(c, cw, ch); for (const cx of [0, cw / 2, cw]) motif(c, cx, ch); });
/** Cut citrus: rind, pith and juicy wedges. */
function citrus(c: Ctx, x: number, y: number, r: number, rind: string, pith: string, flesh: string, n = 9) {
  c.fillStyle = rind; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = pith; c.beginPath(); c.arc(x, y, r * 0.87, 0, 7); c.fill();
  c.fillStyle = flesh;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + 0.08, a1 = ((i + 1) / n) * Math.PI * 2 - 0.08, am = (a0 + a1) / 2;
    c.beginPath(); c.moveTo(x + Math.cos(am) * r * 0.12, y + Math.sin(am) * r * 0.12); c.arc(x, y, r * 0.79, a0, a1); c.closePath(); c.fill();
  }
}
function dropShape(c: Ctx, x: number, y: number, s: number, col: string) {
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - s);
  c.bezierCurveTo(x + s * 0.95, y + s * 0.15, x + s * 0.7, y + s, x, y + s);
  c.bezierCurveTo(x - s * 0.7, y + s, x - s * 0.95, y + s * 0.15, x, y - s); c.fill();
}
/** Candy-striped drinking straw (the stripes spiral, and join up round the back). */
const strawMat = (key: string, a: string, b: string) => M(key, {
  map: canvasTex(key + "Tex", 256, 32, (c, w, h) => {
    c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b;
    for (let x = -h; x < w + h; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 15, h); c.lineTo(x + 47, 0); c.lineTo(x + 32, 0); c.closePath(); c.fill(); }
  }), roughness: 0.35, side: THREE.DoubleSide,
});
function straw(g: G, pts: number[][], r: number, m: THREE.Material) {
  const v = pts.map(([x, y, z]) => V3(x, y, z));
  const curve = v.length > 2 ? new THREE.CatmullRomCurve3(v) : new THREE.LineCurve3(v[0], v[1]);
  add(g, new THREE.TubeGeometry(curve, v.length > 2 ? 32 : 2, r, 12), m);
  return curve;
}
/** The concertina of a bendy straw: little rings threaded on the curve. */
function bendRings(g: G, curve: THREE.Curve<THREE.Vector3>, ts: number[], r: number, m: THREE.Material) {
  for (const t of ts) {
    const p = curve.getPointAt(t);
    const o = add(g, new THREE.TorusGeometry(r, r * 0.32, 6, 16), m, p.x, p.y, p.z);
    o.quaternion.setFromUnitVectors(V3(0, 0, 1), curve.getTangentAt(t).normalize());
  }
}

export const drinks: Record<string, Builder> = {
  // Orange juice box: printed carton, folded ears at the top, foil hole with a bendy striped straw.
  juicebox(g) {
    const W = 0.7, H = 0.84, D = 0.48;
    const paint = (c: Ctx, w: number, h: number) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffa81c"); gr.addColorStop(1, "#ee5f00");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    };
    const front = canvasTex("drinksJuiceFront", 256, 352, (c, w, h) => {
      paint(c, w, h);
      c.fillStyle = "#ffd866"; c.beginPath(); c.arc(w * 0.5, h * 0.83, 118, 0, 7); c.fill();                     // pale sun behind the fruit
      c.fillStyle = "#1f9a3c"; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.2);              // green header with a wavy edge
      c.bezierCurveTo(w * 0.66, h * 0.29, w * 0.33, h * 0.13, 0, h * 0.23); c.closePath(); c.fill();
      word(c, "JUICE", w / 2, h * 0.105, 52, "#ffffff");
      const ox = w * 0.33, oy = h * 0.79, or = 60;                                                              // a whole orange with a leaf
      const og = c.createRadialGradient(ox - 18, oy - 20, 6, ox, oy, or); og.addColorStop(0, "#ffc14a"); og.addColorStop(0.6, "#ff8a0a"); og.addColorStop(1, "#dd6400");
      c.fillStyle = og; c.beginPath(); c.arc(ox, oy, or, 0, 7); c.fill();
      c.fillStyle = "#23a03e"; c.beginPath(); c.ellipse(ox + 24, oy - or + 2, 27, 11, -0.5, 0, 7); c.fill();
      citrus(c, w * 0.73, h * 0.85, 46, "#f07800", "#fff1cc", "#ffa51e");                                        // and a cut half
    });
    const side = canvasTex("drinksJuiceSide", 128, 352, (c, w, h) => {
      paint(c, w, h); c.fillStyle = "#1f9a3c"; c.fillRect(0, 0, w, h * 0.21);
      c.fillStyle = "#fff3d6"; c.fillRect(w * 0.18, h * 0.42, w * 0.64, h * 0.36);                               // the small print
      c.fillStyle = "#c86a10"; for (let i = 0; i < 7; i++) c.fillRect(w * 0.24, h * (0.45 + i * 0.045), w * (i % 3 ? 0.52 : 0.36), 4);
      c.fillStyle = "#3a2a1a"; for (let i = 0; i < 12; i++) c.fillRect(w * 0.24 + i * 5.5, h * 0.84, i % 3 ? 2 : 4, h * 0.08);
    });
    const fm = M("drinksJuiceF", { map: front, roughness: 0.38 }), sm = M("drinksJuiceS", { map: side, roughness: 0.38 });
    const green = mat("drinksJuiceTop", 0x1f9a3c, 0.4);
    RB(g, W, H, D, 0.03, [sm, sm, green, green, fm, fm], 0, H / 2, 0);
    // the corners of the top are folded down and glued flat on the sides
    for (const s of [-1, 1]) {
      const ear = new THREE.ExtrudeGeometry(new THREE.Shape([V2(-0.19, 0), V2(0.19, 0), V2(0, -0.15)]), { depth: 0.008, bevelEnabled: false });
      ear.rotateY(Math.PI / 2);
      add(g, ear, mat("drinksJuiceEar", 0x2bb24c, 0.45), s > 0 ? W / 2 - 0.003 : -W / 2 - 0.005, H - 0.03, 0);
    }
    C(g, 0.05, 0.05, 0.004, silver("drinksFoil"), -0.17, H + 0.002, -0.08, 20);
    const sw = strawMat("drinksStrawRed", "#ffffff", "#e8273a");
    const curve = straw(g, [[-0.17, H - 0.12, -0.08], [-0.17, 0.96, -0.08], [-0.16, 1.05, -0.075], [-0.1, 1.125, -0.05], [0.02, 1.17, 0.0]], 0.027, sw);
    bendRings(g, curve, [0.5, 0.57, 0.64], 0.03, mat("drinksStrawRing", 0xffffff, 0.4));
    eyesAt(g, 0.088, [[-0.125, 0.5, D / 2], [0.125, 0.5, D / 2]]);
  },

  // Gable-top milk carton: cow patches, a blue wave, a pinched fin on the roof and a red screw cap.
  milkcarton(root) {
    const g = sub(root); g.scale.setScalar(1.15);
    const W = 0.58, H = 0.7, RH = 0.2;
    const patch = (c: Ctx, x: number, y: number, r: number) => {
      c.fillStyle = "#23262e";
      for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(x + Math.cos(i * 2.2) * r * 0.45, y + Math.sin(i * 1.7) * r * 0.4, r * (0.55 + (i % 3) * 0.15), r * (0.45 + (i % 2) * 0.2), i, 0, 7); c.fill(); }
    };
    const waves = (c: Ctx, w: number, h: number) => {
      c.fillStyle = "#59b0ff"; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.76); c.bezierCurveTo(w * 0.3, h * 0.66, w * 0.65, h * 0.9, w, h * 0.74); c.lineTo(w, h); c.fill();
      c.fillStyle = "#1560d8"; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.84); c.bezierCurveTo(w * 0.35, h * 0.74, w * 0.6, h * 0.98, w, h * 0.82); c.lineTo(w, h); c.fill();
    };
    const front = canvasTex("drinksMilkFront", 256, 310, (c, w, h) => {
      c.fillStyle = "#f1f4f9"; c.fillRect(0, 0, w, h);
      patch(c, w * 0.04, h * 0.08, 34); patch(c, w * 0.97, h * 0.5, 30); patch(c, w * 0.02, h * 0.62, 20);
      waves(c, w, h);
      word(c, "MILK", w / 2, h * 0.6, 66, "#1451bd");
    });
    const side = canvasTex("drinksMilkSide", 256, 310, (c, w, h) => {
      c.fillStyle = "#f1f4f9"; c.fillRect(0, 0, w, h);
      patch(c, w * 0.3, h * 0.2, 44); patch(c, w * 0.8, h * 0.52, 36); patch(c, w * 0.1, h * 0.58, 22);
      waves(c, w, h);
    });
    const fm = M("drinksMilkF", { map: front, roughness: 0.42 }), sm = M("drinksMilkS", { map: side, roughness: 0.42 });
    const white = mat("drinksMilkWhite", 0xeef2f8, 0.45), blue = mat("drinksMilkBlue", 0x1560d8, 0.4);
    RB(g, W, H, W, 0.025, [sm, sm, white, white, fm, fm], 0, H / 2, 0);
    // roof: two blue slopes, white folded gables at the sides, and the glued fin along the ridge
    const L = W - 0.012, hw = W / 2 - 0.006;
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([V2(-hw, 0), V2(hw, 0), V2(0.02, RH), V2(-0.02, RH)]), { depth: L, bevelEnabled: false });
    roof.rotateY(Math.PI / 2); roof.translate(-L / 2, 0, 0);
    add(g, roof, [white, blue], 0, H - 0.008, 0);
    RB(g, L, 0.11, 0.042, 0.008, blue, 0, H + RH + 0.04, 0, 2);
    RB(g, L - 0.04, 0.014, 0.05, 0.004, mat("drinksMilkCrimp", 0x0e47a8, 0.5), 0, H + RH + 0.035, 0, 1);
    // screw cap on the front slope
    const tilt = Math.atan2(RH, hw - 0.02), nz = Math.sin(tilt), ny = Math.cos(tilt);
    const cz = (hw + 0.02) / 2, cy = H - 0.008 + RH / 2;
    const base = C(g, 0.085, 0.09, 0.02, white, 0, cy + ny * 0.008, cz + nz * 0.008, 28); base.rotation.x = tilt;
    const cap = add(g, flute(new THREE.CylinderGeometry(0.068, 0.072, 0.06, 36, 1), 18, 0.035), gloss("drinksMilkCap", 0xe8312f, 0.3), 0, cy + ny * 0.045, cz + nz * 0.045);
    cap.rotation.x = tilt;
    eyesAt(g, 0.1, [[-0.125, 0.5, W / 2], [0.125, 0.5, W / 2]]);
  },

  // Clear plastic water bottle: ribbed body, petal feet, blue wrap label and a blue screw cap.
  waterbottle(root) {
    const g = sub(root); g.scale.set(1.2, 1, 1.2); // a little chubbier than life, so it holds its own on the press
    const prof: number[][] = [[0, 0.035], [0.1, 0.014], [0.19, 0], [0.234, 0.025], [0.25, 0.085]];
    for (let i = 0; i <= 24; i++) prof.push([0.25 - 0.017 * (0.5 - 0.5 * Math.cos((i / 24) * Math.PI * 6)), 0.1 + i * 0.0085]); // three ribs
    prof.push([0.246, 0.32], [0.246, 0.58], [0.25, 0.6], [0.25, 0.78]);
    for (let i = 1; i <= 16; i++) { const t = i / 16; prof.push([0.08 + 0.17 * (0.5 + 0.5 * Math.cos(Math.PI * t)), 0.78 + 0.22 * t]); }
    prof.push([0.08, 1.07]);
    const water = liquid("drinksWater", 0x5cc0f8, 0x1b8fe6, 0.4);
    add(g, petal(LG(fill(prof, 0.012, 0.02, 0.9)), 5, 0.05, 0.09), water);
    const label = wrapTex("drinksWaterLbl", 768, 128, (c, w, h) => {
      c.fillStyle = "#0f62d6"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#37a4ff"; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) c.lineTo(x, h * 0.72 + Math.sin((x / w) * Math.PI * 12) * 10); c.lineTo(w, h); c.fill();
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, 7);
    }, (c, cx, h) => {
      c.fillStyle = "#cfeaff"; c.beginPath(); c.moveTo(cx - 150, h * 0.7); c.lineTo(cx - 112, h * 0.22); c.lineTo(cx - 92, h * 0.46); c.lineTo(cx - 72, h * 0.32); c.lineTo(cx - 40, h * 0.7); c.fill(); // mountain
      word(c, "WATER", cx + 44, h * 0.47, 50, "#ffffff");
    });
    C(g, 0.2515, 0.2515, 0.26, M("drinksWaterLblM", { map: label, roughness: 0.4 }), 0, 0.45, 0, 48, 1, true);
    vessel(g, prof, 0.9, "drinksTintWater", 0x7fcfff, (x) => petal(x, 5, 0.05, 0.09));
    const capM = gloss("drinksWaterCap", 0x1466e0, 0.3);
    add(g, flute(new THREE.CylinderGeometry(0.098, 0.1, 0.085, 48, 1), 24, 0.03), capM, 0, 1.075, 0);
    add(g, new THREE.TorusGeometry(0.088, 0.013, 8, 28), capM, 0, 1.018, 0).rotation.x = Math.PI / 2;
    const b = bead();
    for (const [a, y, r] of [[0.5, 0.86, 0.016], [-0.7, 0.83, 0.012], [1.6, 0.87, 0.014], [-2.2, 0.85, 0.012], [2.9, 0.84, 0.015]]) stuck(g, r, b, rAt(prof, y) - 0.012, a, y);
  },

  // Bubble tea: clear cup of milk tea with brown-sugar streaks, black pearls piled at the bottom, dome lid, fat straw.
  bubbletea(g) {
    const R0 = 0.24, R1 = 0.36, H = 0.8, rw = (y: number) => R0 + ((R1 - R0) * y) / H;
    const tea = canvasTex("drinksTeaTex", 128, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, "#6a300c"); gr.addColorStop(0.3, "#a45f28"); gr.addColorStop(0.62, "#c58545"); gr.addColorStop(1, "#dcab70");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { // syrup running down the inside of the cup
        const x = (i + 0.5) * (w / 9) + (Math.random() - 0.5) * 8, top = h * (0.25 + Math.random() * 0.35), wd = 3 + Math.random() * 5;
        const sg = c.createLinearGradient(0, top, 0, h); sg.addColorStop(0, "rgba(110,50,12,0)"); sg.addColorStop(1, "rgba(96,42,10,0.85)");
        c.fillStyle = sg; c.beginPath(); c.moveTo(x - wd, h); c.quadraticCurveTo(x - wd * 0.4, (top + h) / 2, x, top); c.quadraticCurveTo(x + wd * 0.4, (top + h) / 2, x + wd, h); c.fill();
      }
    });
    const yT = 0.69, d = 0.018;
    add(g, yUV(LG([[0, 0.012], [rw(0.012) - d, 0.012], [rw(0.3) - d, 0.3], [rw(yT) - d, yT], [0, yT]]), 0.012, yT), liquid("drinksTea", 0xffffff, 0x5a2c0c, 0.3, { map: tea }));
    const pearl = gloss("drinksPearl", 0x1d100b, 0.18);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 10; i++) {
      const y = 0.06 + row * 0.082 + ((i * 7 + row * 3) % 5) * 0.009, a = (i / 10) * Math.PI * 2 + row * 0.33 + ((i * 3) % 4) * 0.05;
      stuck(g, 0.046 + ((i + row) % 3) * 0.004, pearl, rw(y) - d, a, y);
    }
    for (const [a, y] of [[0.4, 0.33], [-0.9, 0.36], [2.0, 0.34], [-2.6, 0.37], [1.2, 0.42], [3.3, 0.33]]) stuck(g, 0.044, pearl, rw(y) - d, a, y);
    const pink = gloss("drinksBobaStraw", 0xff3f8e, 0.3, { side: THREE.DoubleSide });
    straw(g, [[0.05, 0.5, -0.02], [-0.11, 1.19, -0.05]], 0.052, pink);
    vessel(g, [[0, 0], [R0, 0], [R1, H]], yT, "drinksTintTea", 0xc07a3a);
    shell(g, LG([[R1 + 0.006, H], [R1 - 0.01, H + 0.045], [0.29, H + 0.115], [0.18, H + 0.165], [0.075, H + 0.18]]), clear());
    add(g, new THREE.TorusGeometry(R1 + 0.004, 0.017, 8, 48), M("drinksCupRim", { color: 0xf4fbff, roughness: 0.2, transparent: true, opacity: 0.8 }), 0, H, 0).rotation.x = Math.PI / 2;
    eyesOnCup(g, 0.085, 0.5, rw(0.5), (R1 - R0) / H, 0.12);
  },

  // Take-away coffee: paper cup, corrugated kraft sleeve with a coffee-bean badge, dark sip lid.
  coffeecup(root) {
    const g = sub(root); g.scale.setScalar(1.2);
    const R0 = 0.25, R1 = 0.36, H = 0.84, rw = (y: number) => R0 + ((R1 - R0) * y) / H;
    add(g, LG([[0, 0.02], [R0 - 0.02, 0.02], [R0 - 0.012, 0], [R0, 0], [R1, H], [0, H]]), mat("drinksPaperCup", 0xf1e6d2, 0.6));
    const y0 = 0.2, y1 = 0.56;
    const sleeve = wrapTex("drinksSleeveTex", 768, 144, (c, w, h) => {
      c.fillStyle = "#a9713c"; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { c.fillStyle = "rgba(92,54,22,0.35)"; c.fillRect(x, 0, 3, h); c.fillStyle = "rgba(226,172,116,0.35)"; c.fillRect(x + 4, 0, 2, h); }
      c.fillStyle = "rgba(92,54,22,0.5)"; c.fillRect(0, 0, w, 5); c.fillRect(0, h - 5, w, 5);
    }, (c, cx, h) => {
      c.fillStyle = "#f6e7cf"; c.beginPath(); c.arc(cx, h / 2, 56, 0, 7); c.fill();
      c.strokeStyle = "#5a3113"; c.lineWidth = 5; c.beginPath(); c.arc(cx, h / 2, 49, 0, 7); c.stroke();
      c.save(); c.translate(cx, h / 2); c.rotate(-0.6);                                                          // coffee bean
      c.fillStyle = "#5a3113"; c.beginPath(); c.ellipse(0, 0, 34, 23, 0, 0, 7); c.fill();
      c.strokeStyle = "#f6e7cf"; c.lineWidth = 5; c.beginPath(); c.moveTo(-32, 0); c.bezierCurveTo(-12, -14, 12, 14, 32, 0); c.stroke();
      c.restore();
    });
    add(g, yUV(LG([[rw(y0), y0], [rw(y0) + 0.012, y0], [rw(y1) + 0.012, y1], [rw(y1), y1]]), y0, y1), M("drinksSleeve", { map: sleeve, roughness: 0.85 }));
    const lid = gloss("drinksLid", 0x33261f, 0.32);
    add(g, LG([[R1 + 0.004, H - 0.03], [R1 + 0.024, H - 0.025], [R1 + 0.028, H + 0.012], [R1 + 0.012, H + 0.028], [R1 - 0.004, H + 0.032], [R1 - 0.02, H + 0.09],
      [R1 - 0.034, H + 0.105], [R1 - 0.07, H + 0.105], [R1 - 0.082, H + 0.085], [R1 - 0.09, H + 0.06], [0, H + 0.06]]), lid);
    S(g, 0.03, mat("drinksSipHole", 0x0c0908, 0.6), 0, H + 0.104, R1 - 0.052, 1.5, 0.25, 0.7, 12, 8);              // sip hole
    S(g, 0.014, lid, 0, H + 0.064, -0.12, 1, 0.5, 1, 10, 6);                                                     // vent dimple
    eyesOnCup(g, 0.098, 0.7, rw(0.7), (R1 - R0) / H, 0.115);
  },

  // Cola in a curvy plastic bottle: dark fizzy drink, petal feet, red wrap label round the waist, red cap.
  sodabottle(root) {
    const g = sub(root); g.scale.set(1.2, 1, 1.2);
    const prof = spline([[0, 0.04], [0.11, 0.012], [0.2, 0], [0.252, 0.04], [0.27, 0.13], [0.265, 0.26], [0.232, 0.43], [0.262, 0.6], [0.27, 0.7], [0.24, 0.82],
      [0.16, 0.93], [0.095, 1.0], [0.08, 1.04], [0.08, 1.1]], 80);
    const yT = 0.87;
    add(g, petal(LG(fill(prof, 0.012, 0.02, yT)), 5, 0.06, 0.14), liquid("drinksCola", 0x1c0904, 0x4a1206, 0.4));
    const rf = rAt(prof, yT) - 0.012;
    C(g, rf - 0.008, rf, 0.03, mat("drinksColaFoam", 0xc99556, 0.6), 0, yT + 0.012, 0, 32);                       // fizz at the fill line
    const label = wrapTex("drinksColaLbl", 768, 128, (c, w, h) => {
      c.fillStyle = "#d4141f"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "#ffffff"; c.lineWidth = 9; c.beginPath();
      for (let x = 0; x <= w; x += 12) c.lineTo(x, h * 0.84 + Math.sin((x / w) * Math.PI * 8) * 8); c.stroke();
      c.fillStyle = "#ffd23c"; c.fillRect(0, 0, w, 8);
    }, (c, cx, h) => word(c, "COLA", cx, h * 0.44, 66, "#ffffff", true));
    add(g, yUV(LG(wall(prof, 0.3, 0.56, 0.004)), 0.3, 0.56), M("drinksColaLblM", { map: label, roughness: 0.4 }));
    vessel(g, prof, yT, "drinksTintCola", 0x3a1206, (x) => petal(x, 5, 0.06, 0.14));
    const capM = gloss("drinksColaCap", 0xe01826, 0.3);
    add(g, flute(new THREE.CylinderGeometry(0.098, 0.1, 0.085, 48, 1), 24, 0.03), capM, 0, 1.105, 0);
    add(g, new THREE.TorusGeometry(0.088, 0.013, 8, 28), capM, 0, 1.045, 0).rotation.x = Math.PI / 2;
    const b = bead();
    for (const [a, y, r] of [[0.3, 0.8, 0.014], [-0.5, 0.76, 0.011], [0.9, 0.72, 0.012], [-1.4, 0.8, 0.013], [2.4, 0.78, 0.012], [-2.8, 0.74, 0.011]]) stuck(g, r, b, rAt(prof, y) - 0.012, a, y);
  },

  // Tall glass of red juice: thick glass base, ice cubes, an orange slice on the rim and a bendy straw.
  juiceglass(g) {
    const R0 = 0.26, R1 = 0.35, H = 0.82, rw = (y: number) => R0 + ((R1 - R0) * y) / H, yT = 0.68;
    add(g, LG([[0, 0.075], [rw(0.075) - 0.014, 0.075], [rw(yT) - 0.014, yT], [0, yT]]), liquid("drinksRedJuice", 0xc8061c, 0xa00010, 0.4));
    const ice = M("drinksIce", { color: 0xe4f4ff, roughness: 0.08, transparent: true, opacity: 0.72, clearcoat: 1, emissive: 0xbfe2ff, emissiveIntensity: 0.35 }, Phys);
    for (const [x, z, s, r] of [[-0.09, 0.08, 0.15, 0.4], [0.1, 0.02, 0.14, 1.1], [-0.02, -0.12, 0.13, 2.0]]) RB(g, s, s, s, 0.03, ice, x, yT + 0.015, z, 3).rotation.set(r * 0.5, r, r * 0.3);
    const lime = strawMat("drinksStrawLime", "#ffffff", "#2fb344");
    const curve = straw(g, [[0.04, 0.3, -0.06], [0.1, 0.8, -0.07], [0.125, 0.97, -0.075], [0.19, 1.075, -0.08], [0.32, 1.13, -0.08]], 0.03, lime);
    bendRings(g, curve, [0.66, 0.72, 0.78], 0.033, mat("drinksStrawRing", 0xffffff, 0.4));
    add(g, LG([[0, 0], [R0 - 0.015, 0], [R0, 0.015], [rw(0.075), 0.075], [0, 0.075]]), thick()).renderOrder = 1;
    vessel(g, [[R0 - 0.015, 0], [R0, 0.015], [R1, H]], yT, "drinksTintRed", 0xe0102a);
    add(g, new THREE.TorusGeometry(R1, 0.011, 8, 48), thick(), 0, H, 0).rotation.x = Math.PI / 2;
    // orange slice sitting on the rim
    const face = M("drinksSliceFace", { map: canvasTex("drinksSliceTex", 128, 128, (c, w) => citrus(c, w / 2, w / 2, w / 2, "#f47c00", "#fff1cc", "#ffa41c", 10)), roughness: 0.3, emissive: 0x5a2a00, emissiveIntensity: 0.4 });
    const slice = add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.035, 40), [mat("drinksSliceRind", 0xf47c00, 0.5), face, face], -R1 + 0.01, H + 0.055, 0.02);
    slice.rotation.set(Math.PI / 2, 0, 0.12);
    eyesOnCup(g, 0.088, 0.4, rw(0.4), (R1 - R0) / H, 0.12);
  },

  // Slim green soda can: printed wrap with bubbles and a lime, silver rim and pull tab, beads of condensation.
  fizzycan(root) {
    const g = sub(root); g.scale.setScalar(1.14);
    const R = 0.215;
    const tex = wrapTex("drinksCanTex", 512, 336, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#27c44c"); gr.addColorStop(1, "#08782a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(190,255,120,0.3)";
      for (let x = -h; x < w + h; x += 128) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 34, h); c.lineTo(x + 34 + h * 0.5, 0); c.lineTo(x + h * 0.5, 0); c.closePath(); c.fill(); }
      for (let i = 0; i < 70; i++) { // bubbles rising
        const x = Math.random() * w, y = Math.random() * h, r = 2 + Math.random() * 7;
        c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
        c.fillStyle = "rgba(255,255,255,0.22)"; c.fill();
      }
      c.fillStyle = "#f2f5f8"; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8);
    }, (c, cx, h) => {
      word(c, "FIZZ", cx, h * 0.62, 58, "#ffffff", true);
      citrus(c, cx, h * 0.84, 30, "#c8f04a", "#f4ffd0", "#8fdc2a", 8);
    });
    C(g, R, R, 0.88, M("drinksCanBody", { map: tex, metalness: 0.45, roughness: 0.28, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }), 0, 0.49, 0, 48, 1, true);
    const alu = silver("drinksAlu");
    add(g, LG([[0, 0.03], [0.13, 0.03], [0.15, 0.004], [0.172, 0], [R, 0.05]]), alu);
    add(g, LG([[R, 0.93], [0.203, 0.962], [0.186, 0.995]]), M("drinksCanNeck", { color: 0x1fb043, metalness: 0.45, roughness: 0.28, emissive: 0x0a5a1c, emissiveIntensity: 0.5 }));
    add(g, LG([[0.186, 0.995], [0.194, 1.003], [0.196, 1.015], [0.189, 1.021], [0.18, 1.015], [0.176, 0.999], [0, 0.999]]), alu);
    RB(g, 0.075, 0.009, 0.125, 0.004, alu, 0, 1.006, 0.025, 2);                                                  // pull tab
    S(g, 0.016, alu, 0, 1.008, -0.012, 1, 0.5, 1, 10, 6);
    C(g, 0.05, 0.05, 0.002, mat("drinksCanMouth", 0x5d666e, 0.4, 0.6), 0, 1.0005, 0.1, 20).scale.set(0.8, 1, 1);
    const b = bead();
    for (const [a, y, r, sy] of [[0.75, 0.82, 0.017, 1.5], [-0.8, 0.74, 0.014, 1.3], [0.95, 0.5, 0.013, 1.2], [-0.95, 0.42, 0.016, 1.6], [1.9, 0.66, 0.015, 1.4], [-2.1, 0.8, 0.014, 1.3],
      [2.8, 0.36, 0.016, 1.5], [-0.6, 0.2, 0.012, 1.2], [0.5, 0.14, 0.013, 1.3]]) stuck(g, r, b, R, a, y, sy);
  },

  // Strawberry milkshake in a footed soda-fountain glass: whipped cream swirl, sprinkles, cherry, striped straw.
  milkshake(root) {
    const g = sub(root); g.scale.set(1.15, 1, 1.15);
    const foot = [[0, 0], [0.2, 0], [0.212, 0.012], [0.2, 0.026], [0.09, 0.046], [0.06, 0.07], [0.055, 0.1]];
    const bowl = spline([[0.055, 0.1], [0.1, 0.135], [0.17, 0.23], [0.22, 0.4], [0.262, 0.58], [0.3, 0.74]], 28);
    const yT = 0.7;
    const shakeTex = canvasTex("drinksShakeTex", 128, 128, (c, w, h) => {
      c.fillStyle = "#f4408a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { c.globalAlpha = 0.3 + Math.random() * 0.4; c.fillStyle = i % 3 ? "#ffa3c6" : "#e83f7f"; const s = 1 + Math.random() * 2.4; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
      c.globalAlpha = 1;
    });
    add(g, LG(fill(bowl, 0.014, 0.15, yT), 44), M("drinksShake", { map: shakeTex, roughness: 0.45, emissive: 0xb0185a, emissiveIntensity: 0.22 }));
    // whipped cream: three ruffled dollops, each smaller and turned a little
    const cream = M("drinksCream", { color: 0xfff4e2, roughness: 0.6, sheen: 0.5, sheenColor: 0xffffff, emissive: 0x4a3a28, emissiveIntensity: 0.35 }, Phys);
    const dollops = [[0.255, 0.74, 0.115, 0], [0.195, 0.83, 0.09, 0.3], [0.13, 0.905, 0.07, 0.6]];
    for (const [r, y, ry, turn] of dollops) {
      const dl = add(g, flute(new THREE.SphereGeometry(r, 40, 14), 9, 0.07), cream, 0, y, 0);
      dl.scale.y = ry / r; dl.rotation.y = turn;
    }
    const cols = [0xff3d6e, 0x35b8ff, 0xffd02a, 0x4fd66a];
    for (let i = 0; i < 12; i++) { // sprinkles lying on the cream
      const [r, y, ry] = dollops[i % 2], a = i * 2.4 + 0.5, e = 0.45 + (i % 3) * 0.2;
      const sp = C(g, 0.009, 0.009, 0.04, gloss("drinksSprinkle" + (i % 4), cols[i % 4], 0.3), Math.sin(a) * r * Math.cos(e) * 0.96, y + ry * Math.sin(e) * 0.98, Math.cos(a) * r * Math.cos(e) * 0.96, 6);
      sp.rotation.set(1.2 + i * 0.3, i * 1.9, i * 0.7);
    }
    S(g, 0.072, gloss("drinksCherry", 0xc4102a, 0.12), -0.02, 0.995, 0.02, 1, 0.95, 1, 20, 16);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(-0.02, 1.05, 0.02), V3(-0.03, 1.13, 0.02), V3(-0.1, 1.17, 0.03)), 8, 0.008, 6), mat("drinksCherryStem", 0x4a6b1f, 0.6));
    straw(g, [[0.08, 0.5, -0.04], [0.29, 1.16, -0.09]], 0.032, strawMat("drinksStrawRed", "#ffffff", "#e8273a"));
    add(g, LG(foot, 44), thick()).renderOrder = 1;
    vessel(g, bowl, yT, "drinksTintPink", 0xff4f95, undefined, 44);
    add(g, new THREE.TorusGeometry(0.3, 0.011, 8, 48), thick(), 0, 0.74, 0).rotation.x = Math.PI / 2;
    const r5 = rAt(bowl, 0.47);
    eyesOnCup(g, 0.08, 0.47, r5, 0.22, 0.105);
  },

  // Zone finale: a tall blue water-cooler jug, ribbed above and below a smooth label band, round shoulder,
  // short neck with a fluted cap, full past the shoulder line, bubbles glugging up.
  waterjug(root) {
    const g = sub(root);
    const R = 0.47;
    const prof: number[][] = [[0, 0.03], [0.27, 0.012], [0.39, 0], [0.448, 0.025], [R, 0.08]];
    const groove = (y: number) => [0.2, 0.28, 0.36, 0.9, 0.98].reduce((s, yc) => s + 0.036 * Math.exp(-(((y - yc) / 0.021) ** 2)), 0);
    for (let i = 1; i <= 96; i++) {                                  // straight wall; the smooth band needs few rings
      const y = 0.08 + i * 0.01;
      if (y > 0.435 && y < 0.855 && i % 6) continue;
      prof.push([R - groove(y), y]);
    }
    for (let i = 1; i <= 16; i++) { const a = ((i / 16) * Math.PI) / 2; prof.push([0.14 + 0.33 * Math.cos(a), 1.04 + 0.24 * Math.sin(a)]); }
    prof.push([0.14, 1.36]);
    const yT = 1.12;
    const waterTex = canvasTex("drinksJugWater", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#0a48cc"); gr.addColorStop(0.55, "#1c7df0"); gr.addColorStop(1, "#4fb6ff");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { // soft light patches, like light through water
        c.fillStyle = "rgba(150,215,255,0.16)"; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 26, 5 + Math.random() * 9, Math.random() * 0.6 - 0.3, 0, 7); c.fill();
      }
    });
    add(g, yUV(LG(fill(prof, 0.02, 0.02, yT), 44), 0.02, yT), liquid("drinksJugWaterM", 0xffffff, 0x0b46c8, 0.45, { map: waterTex }));
    const b = bead();
    for (const [a, y, r] of [[-0.92, 0.5, 0.03], [-0.8, 0.61, 0.022], [-1.0, 0.71, 0.036], [-0.86, 0.82, 0.026], [-0.74, 0.94, 0.018], [-1.08, 1.02, 0.02],
      [0.75, 0.12, 0.02], [0.82, 0.55, 0.016], [0.98, 0.76, 0.024], [1.12, 0.94, 0.018], [2.4, 0.64, 0.03], [-2.6, 0.8, 0.024], [3.1, 0.52, 0.02]]) stuck(g, r, b, rAt(prof, y) - 0.019, a, y, 1, 0.5, 12, 10);
    // paper sticker on the smooth band
    const sticker = canvasTex("drinksJugSticker", 256, 80, (c, w, h) => {
      c.fillStyle = "#0d50c4"; c.fillRect(0, 0, w, h); c.fillStyle = "#f4f9ff"; c.fillRect(6, 6, w - 12, h - 12);
      dropShape(c, 42, h / 2 + 2, 22, "#1c7df0"); word(c, "WATER", 150, h / 2 + 2, 46, "#0d50c4");
    });
    add(g, LG([[R + 0.0035, 0.5], [R + 0.0035, 0.635]], 16, -0.468, 0.936), M("drinksJugStickerM", { map: sticker, roughness: 0.5 }));
    shell(g, LG(prof, 44), glassShell("drinksJugShell", 0x2a86ff, 0.42));
    const capM = gloss("drinksJugCap", 0x0f4cc8, 0.3);
    add(g, flute(new THREE.CylinderGeometry(0.158, 0.162, 0.11, 48, 1), 30, 0.02), capM, 0, 1.395, 0);
    add(g, new THREE.TorusGeometry(0.15, 0.02, 8, 32), capM, 0, 1.32, 0).rotation.x = Math.PI / 2;
    C(g, 0.1, 0.1, 0.012, mat("drinksJugSeal", 0xf4f9ff, 0.4), 0, 1.453, 0, 28);                                 // tamper seal
    const ez = Math.sqrt(R * R - 0.17 * 0.17);
    eyesAt(g, 0.13, [[-0.17, 0.82, ez, -0.17, 0, ez], [0.17, 0.82, ez, 0.17, 0, ez]]);
  },
};
