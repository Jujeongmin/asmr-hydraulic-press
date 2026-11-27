// Zone 16: Sports. Balls squash or pop, pins crack, iron folds. The bowling ball is the finale.
import {
  THREE, M, Phys, V3, add, S, C, lathe, sub, mat, gloss, silver, pillowCyl, eyesAt, canvasTex, dustTex, diamondTex, type Builder, type G,
} from "./kit";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const UP = V3(0, 1, 0);

// ----- shared by the balls -----
/**
 * The seam of a tennis ball, baseball or basketball: one closed curve that stays on a sphere of radius R.
 * Seen from the front (+z) it shows two arcs bulging in from the left and the right; `k` sets how far they reach in.
 */
class Seam extends THREE.Curve<THREE.Vector3> {
  R: number; k: number;
  constructor(R: number, k = 0.25) { super(); this.R = R; this.k = k; }
  getPoint(t: number, out = new THREE.Vector3()) {
    const a = 1 - this.k, b = this.k, c = 2 * Math.sqrt(a * b), u = t * Math.PI * 2;
    const x = a * Math.cos(u) + b * Math.cos(3 * u), y = a * Math.sin(u) - b * Math.sin(3 * u), z = c * Math.sin(2 * u);
    return out.set((x + y) * Math.SQRT1_2 * this.R, (y - x) * Math.SQRT1_2 * this.R, z * this.R);
  }
}
/** Turn a geometry in place. Unlike turning the mesh, this keeps its bounding box tight (the press and the icons measure it). */
function turned<T extends THREE.BufferGeometry>(geo: T, rx: number, ry: number, rz: number): T {
  geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return geo;
}
/** Eye spots on the front of a ball centred at (cx, cy, cz). `up` lifts them above the middle (in radii). */
function ballEyes(g: G, R: number, cx: number, cy: number, cz: number, r: number, up = 0.2) {
  eyesAt(g, r, [-1, 1].map((s) => {
    const x = s * r * 1.15, y = up * R, z = Math.sqrt(Math.max(1e-4, R * R - x * x - y * y));
    return [cx + x, cy + y, cz + z, x / R, y / R, z / R];
  }));
}
/** Baseball stitching: a row of little red V shapes along the seam, merged into one mesh. */
function stitchGeo(curve: Seam, R: number, n: number) {
  const parts: THREE.BufferGeometry[] = [];
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), nor = new THREE.Vector3(), bin = new THREE.Vector3();
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), m = new THREE.Matrix4(), len = 0.062;
  for (let i = 0; i < n; i++) {
    curve.getPointAt(i / n, p); curve.getTangentAt(i / n, tan);
    nor.copy(p).normalize(); bin.crossVectors(nor, tan).normalize();
    for (const s of [-1, 1]) {
      dir.copy(bin).multiplyScalar(s).addScaledVector(tan, 0.6).normalize(); // out from the seam and a little forward
      side.crossVectors(dir, nor).normalize();
      const at = p.clone().addScaledVector(dir, len * 0.5 + 0.004).normalize().multiplyScalar(R + 0.002);
      nor.copy(at).normalize(); dir.crossVectors(nor, side).normalize();
      const geo = new THREE.BoxGeometry(len, 0.012, 0.015);
      geo.applyMatrix4(m.makeBasis(dir, nor, side).setPosition(at));
      parts.push(geo);
      nor.copy(p).normalize();
    }
  }
  return mergeGeometries(parts)!; // the loose parts were never drawn, so they hold no GPU memory
}

// ----- golf ball -----
/** Dimples laid out in rows whose count shrinks toward the poles, so they stay round and evenly spaced on the ball. */
function dimples(c: CanvasRenderingContext2D, w: number, h: number, paint: (r: number) => void) {
  const rows = 17, r = h * 0.021;
  for (let i = 0; i < rows; i++) {
    const lat = ((-80 + (160 * i) / (rows - 1)) * Math.PI) / 180, k = Math.cos(lat);
    const n = Math.max(6, Math.round(38 * k)), y = h * (0.5 - lat / Math.PI);
    for (let j = 0; j < n; j++) for (const dx of [0, -w, w]) {
      const x = ((j + (i % 2) * 0.5) / n) * w + dx;
      if (x < -r / k - 2 || x > w + r / k + 2) continue;
      c.save(); c.translate(x, y); c.scale(1 / k, 1); paint(r); c.restore();
    }
  }
}

// ----- soccer ball -----
// The 32 panels of a football (12 pentagons, 20 hexagons), worked out once per pixel of a wrap-around texture.
const SW = 768, SH = 384;
let soccerData: { black: Uint8Array; seam: Uint8Array } | null = null;
function soccerPanels() {
  if (soccerData) return soccerData;
  const phi = (1 + Math.sqrt(5)) / 2, vs: THREE.Vector3[] = [], fs: THREE.Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) vs.push(V3(0, a, b).normalize(), V3(a, b, 0).normalize(), V3(b, 0, a).normalize());
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (vs[i].dot(vs[j]) > 0.4 && vs[j].dot(vs[k]) > 0.4 && vs[i].dot(vs[k]) > 0.4) fs.push(vs[i].clone().add(vs[j]).add(vs[k]).normalize());
  }
  // turn the ball so one black panel faces the viewer, just below the middle (the eyes sit above it)
  const q = new THREE.Quaternion().setFromUnitVectors(vs[0].clone(), V3(0.1, -0.3, 1).normalize());
  const pl = new Float32Array(32 * 3);
  [...vs, ...fs].forEach((v, k) => { v.applyQuaternion(q).multiplyScalar(1 / (k < 12 ? 2.32744 : 2.26728)); pl.set([v.x, v.y, v.z], k * 3); });
  const black = new Uint8Array(SW * SH), seam = new Uint8Array(SW * SH);
  for (let y = 0; y < SH; y++) {
    const th = ((y + 0.5) / SH) * Math.PI, st = Math.sin(th), dy = Math.cos(th);
    for (let x = 0; x < SW; x++) {
      const ph = ((x + 0.5) / SW) * Math.PI * 2, dx = -Math.cos(ph) * st, dz = Math.sin(ph) * st;
      let s1 = -9, s2 = -9, best = 0;
      for (let k = 0; k < 32; k++) {
        const s = dx * pl[k * 3] + dy * pl[k * 3 + 1] + dz * pl[k * 3 + 2];
        if (s > s1) { s2 = s1; s1 = s; best = k; } else if (s > s2) s2 = s;
      }
      const e = 1 - Math.min(1, Math.max(0, (s1 - s2 - 0.0022) / 0.0026));
      black[y * SW + x] = best < 12 ? 1 : 0; seam[y * SW + x] = e * 255;
    }
  }
  return (soccerData = { black, seam });
}

// ----- bowling pin -----
/** One pin, 1.05 tall, standing at the origin: fat belly, thin neck with two red stripes, round head. */
function pin(g: G) {
  const ctrl = [[0.078, 0.012], [0.1, 0.09], [0.15, 0.21], [0.175, 0.33], [0.16, 0.45], [0.112, 0.58], [0.074, 0.68], [0.068, 0.75], [0.084, 0.84], [0.1, 0.93], [0.092, 1.0], [0.06, 1.037]];
  const curve = new THREE.SplineCurve(ctrl.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60);
  const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(0.064, 0), ...curve, new THREE.Vector2(0.03, 1.048), new THREE.Vector2(0, 1.05)];
  add(g, new THREE.LatheGeometry(prof, 40), gloss("sportsPinWhite", 0xf3eee2, 0.18));
  const rAt = (y: number) => { // radius of the pin at height y
    for (let i = 3; i < prof.length; i++) if (prof[i].y >= y) { const a = prof[i - 1], b = prof[i]; return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1); }
    return 0.06;
  };
  const red = gloss("sportsPinRed", 0xd8182b, 0.22);
  for (const [y0, y1] of [[0.652, 0.694], [0.722, 0.764]]) {
    const pts: number[][] = [[rAt(y0) - 0.004, y0 - 0.003]];
    for (let i = 0; i <= 5; i++) { const y = y0 + ((y1 - y0) * i) / 5; pts.push([rAt(y) + 0.004, y]); }
    pts.push([rAt(y1) - 0.004, y1 + 0.003]);
    lathe(g, pts, red, 40);
  }
}

// ----- shuttlecock -----
/** The ring of 16 overlapping feathers: each one tilts a little, starts as a point on its quill and ends in a rounded tip. */
function vaneGeo(n = 16) {
  const per = 6, rings = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k < n; k++) {
    const base = pos.length / 3;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= per; j++) {
      const f = j / per, e = 2 * f - 1, t = i / rings;
      const y0 = 0.35 + 0.12 * Math.abs(e), y1 = 0.7 - 0.12 * e * e, y = y0 + (y1 - y0) * t;
      const r = 0.074 + (0.225 * (y - 0.17)) / 0.49 + 0.05 * (f - 0.5) * (0.4 + t * 0.6);
      const a = ((k + f * 1.1) / n) * Math.PI * 2; // 1.1: each feather runs a little past the next one
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(f, t);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < per; j++) {
      const a = base + i * (per + 1) + j, b = a + per + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** The 16 quills and the two rows of thread that tie them, as one mesh. */
function quillGeo(n = 16) {
  const parts: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.55) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const p0 = V3(c * 0.07, 0.16, s * 0.07), p1 = V3(c * 0.295, 0.66, s * 0.295), d = p1.clone().sub(p0);
    const geo = new THREE.CylinderGeometry(0.006, 0.011, d.length(), 5);
    geo.applyMatrix4(m.compose(p0.clone().add(p1).multiplyScalar(0.5), q.setFromUnitVectors(UP, d.clone().normalize()), one));
    parts.push(geo);
  }
  for (const [y, r] of [[0.255, 0.114], [0.325, 0.146]]) {
    const ring = new THREE.TorusGeometry(r, 0.008, 5, 40); ring.rotateX(Math.PI / 2); ring.translate(0, y, 0); parts.push(ring);
  }
  return mergeGeometries(parts)!; // the loose parts were never drawn, so they hold no GPU memory
}
/** One shuttlecock, 0.7 long: cork tip at the origin, feathers toward +y. */
function shuttle(g: G, band: number) {
  const corkPts: number[][] = [];
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * (Math.PI / 2); corkPts.push([Math.max(1e-4, 0.1 * Math.cos(a)), 0.1 + 0.1 * Math.sin(a)]); }
  corkPts.push([0.1, 0.125]);
  lathe(g, corkPts, M("sportsShuttleCork", { map: dustTex("sportsCorkTex", "#cf9450", ["#b47a38", "#e2b074", "#a86c2c"], 1100), roughness: 0.7 }), 32); // natural cork nose
  lathe(g, [[0.1, 0.122], [0.104, 0.127], [0.104, 0.178], [0.094, 0.188], [0, 0.188]], gloss("sportsShuttleTape", 0xfbf8f0, 0.4), 32);          // white tape collar
  C(g, 0.1065, 0.1065, 0.022, gloss("sportsShuttleBand" + band, band, 0.35), 0, 0.152, 0, 32);
  add(g, quillGeo(), mat("sportsShuttleQuill", 0xd8cfb8, 0.7));
  const tex = canvasTex("sportsFeather", 64, 128, (c, w, h) => {
    c.fillStyle = "#fbf9f2"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#b9af96"; c.lineWidth = 1.6;
    for (let y = -20; y < h + 20; y += 8) { c.beginPath(); c.moveTo(0, y - 18); c.lineTo(w / 2, y); c.lineTo(w, y - 18); c.stroke(); } // barbs sweep up and out
    c.strokeStyle = "#a99f86"; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();                   // the quill
  });
  add(g, vaneGeo(), M("sportsShuttleVane", { map: tex, color: 0xeeebe2, roughness: 0.8, side: THREE.DoubleSide }));
}

export const sports: Record<string, Builder> = {
  // Fuzzy optic-yellow ball with the white rubber seam curving round it.
  tennisball(g) {
    const R = 0.42, rot: [number, number, number] = [0.12, 0.3, 0.3];
    const fuzz = canvasTex("sportsTennisFuzz", 256, 256, (c, w, h) => {
      c.fillStyle = "#bcd90e"; c.fillRect(0, 0, w, h); c.lineWidth = 1.2;
      for (let i = 0; i < 5200; i++) { // short felt hairs in every direction
        c.globalAlpha = 0.25 + Math.random() * 0.4; c.strokeStyle = i % 3 === 0 ? "#8fae00" : i % 3 === 1 ? "#e9f862" : "#d2ea2c";
        const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.28, l = 2 + Math.random() * 4;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
      }
      c.globalAlpha = 1;
    });
    const felt = M("sportsTennisFelt", { map: fuzz, bumpMap: fuzz, bumpScale: 1.2, roughness: 0.95, sheen: 1, sheenColor: 0xf2ff8a, sheenRoughness: 0.5, emissive: 0x3c4a00, emissiveIntensity: 0.3 }, Phys);
    add(g, turned(new THREE.SphereGeometry(R, 48, 32), 0, 0, Math.PI / 2), felt, 0, R, 0);
    add(g, turned(new THREE.TubeGeometry(new Seam(R - 0.013, 0.24), 180, 0.026, 8, true), ...rot), mat("sportsTennisSeam", 0xf6f5ea, 0.9), 0, R, 0);
    ballEyes(g, R, 0, R, 0, 0.1);
  },
  // White dimpled ball, with a red tee lying in front of it.
  golfball(g) {
    const R = 0.42;
    const skin = canvasTex("sportsGolfSkin", 1024, 512, (c, w, h) => {
      c.fillStyle = "#f3f4f6"; c.fillRect(0, 0, w, h);
      dimples(c, w, h, (r) => { // shaded as a hollow lit from above: dark under the top lip, bright at the bottom
        const gr = c.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, "#98a2b4"); gr.addColorStop(0.55, "#dfe3ea"); gr.addColorStop(1, "#ffffff");
        c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      });
    });
    const bump = canvasTex("sportsGolfBump", 1024, 512, (c, w, h) => {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
      dimples(c, w, h, (r) => {
        const gr = c.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, "#3a3a3a"); gr.addColorStop(0.7, "#8a8a8a"); gr.addColorStop(1, "#ffffff");
        c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      });
    });
    add(g, turned(new THREE.SphereGeometry(R, 64, 40), 0.25, 0.4, 0.1), M("sportsGolfBall", { map: skin, bumpMap: bump, bumpScale: 2.5, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 }, Phys), 0, R, 0);
    // the tee rests on the rim of its cup and its point
    const lie = sub(g, -0.16, 0.004, 0.43); lie.rotation.y = -0.3;
    const tee = sub(lie); tee.rotation.z = -(Math.PI / 2 - 0.155);
    lathe(tee, [[0, 0], [0.014, 0.035], [0.021, 0.3], [0.028, 0.365], [0.06, 0.415], [0.068, 0.44], [0.056, 0.44], [0.024, 0.412], [0, 0.408]], gloss("sportsGolfTee", 0xe6242c, 0.3), 20);
    ballEyes(g, R, 0, R, 0, 0.105);
  },
  // Cream leather ball with two rows of red stitching.
  baseball(g) {
    const R = 0.4, rot: [number, number, number] = [-0.15, -0.2, -0.3];
    const leather = M("sportsBaseballLeather", { map: dustTex("sportsBaseballTex", "#eadcbe", ["#f7eeda", "#d6c39c", "#e0cfab"], 1500), roughness: 0.6, sheen: 0.4, sheenColor: 0xfff4dc }, Phys);
    add(g, turned(new THREE.SphereGeometry(R, 48, 32), 0, 0, Math.PI / 2), leather, 0, R, 0);
    add(g, turned(new THREE.TubeGeometry(new Seam(R - 0.004, 0.25), 180, 0.007, 6, true), ...rot), mat("sportsBaseballSeam", 0xb9a47c, 0.8), 0, R, 0);
    add(g, turned(stitchGeo(new Seam(R, 0.25), R, 70), ...rot), mat("sportsBaseballStitch", 0xd3122a, 0.5), 0, R, 0);
    ballEyes(g, R, 0, R, 0, 0.1);
  },
  // Pebbled orange ball with the black channels: a cross and two side arcs.
  basketball(g) {
    const R = 0.5, rot: [number, number, number] = [-0.12, 0.3, 0.22];
    const skin = canvasTex("sportsBballSkin", 512, 256, (c, w, h) => {
      c.fillStyle = "#da5f10"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { // pebble grain
        c.globalAlpha = 0.3 + Math.random() * 0.3; c.fillStyle = i % 3 ? "#ad4204" : "#f28d3c";
        c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 1.1, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    });
    add(g, turned(new THREE.SphereGeometry(R, 56, 36), 0, 0, Math.PI / 2), M("sportsBballRubber", { map: skin, bumpMap: skin, bumpScale: 1.5, roughness: 0.72, emissive: 0x4a1800, emissiveIntensity: 0.25 }), 0, R, 0);
    const line = mat("sportsBballLine", 0x17110e, 0.75), ring = () => new THREE.TorusGeometry(R - 0.004, 0.015, 6, 96);
    add(g, turned(turned(ring(), 0, Math.PI / 2, 0), ...rot), line, 0, R, 0); // up and over
    add(g, turned(turned(ring(), Math.PI / 2, 0, 0), ...rot), line, 0, R, 0); // round the middle
    add(g, turned(new THREE.TubeGeometry(new Seam(R - 0.004, 0.27), 200, 0.015, 6, true), ...rot), line, 0, R, 0);
    ballEyes(g, R, 0, R, 0, 0.12, 0.24);
  },
  // Classic football: black pentagons and white hexagons with stitched seams.
  soccerball(g) {
    const R = 0.47;
    const paint = (c: CanvasRenderingContext2D, bump: boolean) => {
      const img = c.createImageData(SW, SH), d = soccerPanels();
      for (let i = 0; i < SW * SH; i++) {
        const e = d.seam[i] / 255, o = i * 4;
        if (bump) { img.data[o] = img.data[o + 1] = img.data[o + 2] = 255 - 215 * e; }
        else {
          const base = d.black[i] ? [22, 22, 28] : [240, 240, 234], sc = d.black[i] ? [60, 62, 72] : [92, 96, 108];
          for (let k = 0; k < 3; k++) img.data[o + k] = base[k] + (sc[k] - base[k]) * e;
        }
        img.data[o + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    };
    const skin = canvasTex("sportsSoccerSkin", SW, SH, (c) => paint(c, false)), bump = canvasTex("sportsSoccerBump", SW, SH, (c) => paint(c, true));
    soccerData = null; // only needed while the two textures are drawn (once)
    S(g, R, M("sportsSoccerBall", { map: skin, bumpMap: bump, bumpScale: 3, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25 }, Phys), 0, R, 0, 1, 1, 1, 64, 40);
    ballEyes(g, R, 0, R, 0, 0.115, 0.24);
  },
  // Three pins: two standing, one just knocked over in front of them.
  bowlingpin(g) {
    pin(sub(g, -0.27, 0, -0.04));
    pin(sub(g, 0.2, 0, -0.24));
    const o = sub(g, 0.5, 0, 0.2); o.rotation.y = 0.14;
    const lying = sub(o, 0, 0.215, 0); lying.rotation.z = Math.PI / 2 + 0.1253; // rests on its belly and its head
    pin(lying);
    eyesAt(g, 0.062, [[-0.34, 0.4, 0.113, -0.4, 0, 0.92], [-0.2, 0.4, 0.113, 0.4, 0, 0.92]]);
  },
  // Feather shuttlecocks: a big one lying on its side the way they come to rest (cork down, skirt tipped up), one standing on its skirt behind.
  shuttlecock(g) {
    const stand = sub(g, -0.34, 0.665, -0.3); stand.scale.setScalar(0.95); stand.rotation.set(0, 0.4, Math.PI);
    shuttle(stand, 0x1f6fe0);
    const o = sub(g, -0.51, 0, 0.07); o.rotation.y = -0.12; o.scale.setScalar(1.35);
    const hero = sub(o, 0, 0.075, 0); hero.rotation.z = -(Math.PI / 2 - 0.338); // it rests on its cork and the rim of its skirt
    shuttle(hero, 0xd8182b);
    eyesAt(g, 0.085, [[0.005, 0.39, 0.422, -0.45, 0.13, 0.88], [0.152, 0.47, 0.517, -0.45, 0.13, 0.88]]); // on the feathers, so the cork stays in view
  },
  // Black rubber puck: knurled edge, crossed sticks printed on top.
  puck(g) {
    const R = 0.5, H = 0.33, rubber = { roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.4 };
    add(g, pillowCyl(R, H, 0.035, 0, 64), M("sportsPuckRubber", { color: 0x2b2d36, ...rubber }, Phys));
    const knurl = diamondTex("sportsPuckKnurl", "#23252d", "#646878");
    knurl.wrapS = knurl.wrapT = THREE.RepeatWrapping; knurl.repeat.set(16, 1);
    lathe(g, [[R - 0.002, 0.05], [R + 0.004, 0.056], [R + 0.004, H - 0.056], [R - 0.002, H - 0.05]], M("sportsPuckSide", { map: knurl, bumpMap: knurl, bumpScale: 1.5, roughness: 0.7 }), 64);
    const logo = canvasTex("sportsPuckLogo", 256, 256, (c, w) => {
      c.fillStyle = "#2b2d36"; c.fillRect(0, 0, w, w);
      c.strokeStyle = "#ff7a1a"; c.lineWidth = 18; c.beginPath(); c.arc(w / 2, w / 2, 106, 0, 7); c.stroke();
      c.strokeStyle = "#f4f4f0"; c.lineWidth = 15; c.lineCap = "round"; c.lineJoin = "round";
      for (const s of [-1, 1]) { // two crossed sticks, blades at the bottom
        c.beginPath(); c.moveTo(w / 2 - s * 52, 62); c.lineTo(w / 2 + s * 34, 176); c.lineTo(w / 2 + s * 70, 170); c.stroke();
      }
      c.fillStyle = "#ff7a1a"; c.beginPath(); c.ellipse(w / 2, 196, 17, 9, 0, 0, 7); c.fill();
    });
    add(g, new THREE.CircleGeometry(R - 0.06, 48), M("sportsPuckTop", { map: logo, ...rubber }, Phys), 0, H + 0.002, 0).rotation.x = -Math.PI / 2;
  },
  // Hex dumbbell: blue enamelled iron heads on a knurled chrome handle, the weight painted on both end faces.
  // The googly eyes sit on the upper front flat of the near head, which is turned towards the viewer.
  dumbbell(g) {
    const ay = 0.259, hx = 0.36, hd = 0.28; // height of the handle (the heads rest on a flat), where the heads sit, how thick they are
    const hex = new THREE.Shape();
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2; if (i) hex.lineTo(Math.cos(a) * 0.27, Math.sin(a) * 0.27); else hex.moveTo(0.27, 0); }
    const head = M("sportsDbHead", { color: 0x1f63d6, metalness: 0.35, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: 0x06245e, emissiveIntensity: 0.35 }, Phys);
    const chrome = silver("sportsDbChrome");
    const num = M("sportsDbNum", { map: canvasTex("sportsDbNumTex", 128, 112, (c, w, h) => {
      c.fillStyle = "#ffffff"; c.font = "bold 88px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("10", w / 2, h / 2 + 4);
    }), alphaTest: 0.5, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const geo = new THREE.ExtrudeGeometry(hex, { depth: hd, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3 });
      geo.translate(0, 0, -hd / 2); geo.rotateY(Math.PI / 2);
      add(g, geo, head, s * hx, ay, 0);
      C(g, 0.085, 0.085, 0.04, chrome, s * (hx - hd / 2 - 0.043), ay, 0, 24).rotation.z = Math.PI / 2;
      add(g, new THREE.PlaneGeometry(0.2, 0.175), num, s * (hx + hd / 2 + 0.027), ay, 0).rotation.y = s * Math.PI / 2; // painted on the end face
    }
    C(g, 0.047, 0.047, 2 * hx, chrome, 0, ay, 0, 20).rotation.z = Math.PI / 2;
    const knurl = diamondTex("sportsDbKnurl", "#dfe3e8", "#7a808a");
    knurl.wrapS = knurl.wrapT = THREE.RepeatWrapping; knurl.repeat.set(4, 4);
    C(g, 0.054, 0.054, 0.31, M("sportsDbGrip", { map: knurl, bumpMap: knurl, bumpScale: 1.5, metalness: 0.7, roughness: 0.35, emissive: 0x2c3036, emissiveIntensity: 0.4 }), 0, ay, 0, 24).rotation.z = Math.PI / 2;
    g.rotation.y = -0.4;
    const fl = 0.259, ny = 0.5, nz = 0.866; // the upper front flat: its distance from the axis (apothem + bevel) and its outward normal
    add(g, new THREE.PlaneGeometry(0.17, 0.149), num, -hx, ay + (fl + 0.002) * ny, (fl + 0.002) * nz).rotation.x = -Math.PI / 6; // and once more on the far head, where the near one has its eyes
    eyesAt(g, 0.061, [-1, 1].map((s) => [hx + s * 0.067, ay + fl * ny, fl * nz, 0, ny, nz]));
  },
  // Finale: a big, heavy, mirror-polished ball with a purple-pink marble swirl and three finger holes.
  bowlingball(g) {
    const R = 0.58;
    const swirl = canvasTex("sportsBowlSwirl", 1024, 512, (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#5a17c4"); bg.addColorStop(0.5, "#7422e0"); bg.addColorStop(1, "#4a12ad");
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      const cols = ["#ff3db0", "#b06bff", "#ff7ad1", "#3a0d9c", "#ffffff", "#ff3db0", "#35c8ff"];
      c.lineCap = "round"; c.filter = "blur(4px)"; // (ignored where canvas filters are missing: the veins are just sharper)
      for (let i = 0; i < 42; i++) { // wavy veins that wrap all the way round
        const col = cols[i % cols.length], white = col === "#ffffff", y0 = Math.random() * h;
        const k1 = 1 + Math.floor(Math.random() * 2), k2 = 3 + Math.floor(Math.random() * 3), p1 = Math.random() * 6.28, p2 = Math.random() * 6.28;
        const a1 = 40 + Math.random() * 80, a2 = 8 + Math.random() * 20;
        c.strokeStyle = col; c.globalAlpha = white ? 0.55 : 0.35 + Math.random() * 0.35; c.lineWidth = white ? 2 + Math.random() * 5 : 10 + Math.random() * 40;
        c.beginPath();
        for (let x = -16; x <= w + 16; x += 8) {
          const u = (x / w) * Math.PI * 2, y = y0 + a1 * Math.sin(k1 * u + p1) + a2 * Math.sin(k2 * u + p2);
          if (x === -16) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      c.filter = "none"; c.globalAlpha = 1;
      for (const [y0, y1, col] of [[0, 0.17, "#5a17c4"], [1, 0.83, "#4a12ad"]] as [number, number, string][]) { // plain caps: the wrap pinches at the two ends
        const cap = c.createLinearGradient(0, y0 * h, 0, y1 * h); cap.addColorStop(0, col); cap.addColorStop(0.45, col); cap.addColorStop(1, col + "00");
        c.fillStyle = cap; c.fillRect(0, Math.min(y0, y1) * h, w, 0.17 * h);
      }
      c.fillStyle = "#ffffff";
      for (let i = 0; i < 600; i++) { c.globalAlpha = 0.25 + Math.random() * 0.5; c.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); } // pearl flecks
      c.globalAlpha = 1;
    });
    const shell = M("sportsBowlBall", { map: swirl, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: swirl, emissiveIntensity: 0.2 }, Phys);
    add(g, turned(new THREE.SphereGeometry(R, 64, 44), 0.9, 0.3, 0.5), shell, 0, R, 0);
    // finger holes on the upper right: dark discs with the far wall catching a little light, each in a chamfered rim
    const holeTex = canvasTex("sportsBowlHoleTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#040208"; c.fillRect(0, 0, w, h);
      const gr = c.createLinearGradient(0, 0, 0, h * 0.5); gr.addColorStop(0, "#4a2496"); gr.addColorStop(1, "rgba(4,2,8,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, h * 0.5);
    });
    const dark = M("sportsBowlHole", { map: holeTex, roughness: 0.9 }), rim = gloss("sportsBowlRim", 0x2c0f78, 0.2);
    const dir = V3(0.34, 0.72, 0.6).normalize(), u = new THREE.Vector3().crossVectors(UP, dir).normalize(), v = new THREE.Vector3().crossVectors(dir, u);
    for (const [a, b, r] of [[-0.105, 0.085, 0.07], [0.105, 0.085, 0.07], [0, -0.155, 0.082]]) {
      const n = dir.clone().addScaledVector(u, a / R).addScaledVector(v, b / R).normalize();
      const ux = new THREE.Vector3().crossVectors(UP, n).normalize(), uy = new THREE.Vector3().crossVectors(n, ux);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ux, uy, n));
      add(g, new THREE.CircleGeometry(r, 28), dark, n.x * (R + 0.006), R + n.y * (R + 0.006), n.z * (R + 0.006)).quaternion.copy(q);
      add(g, new THREE.TorusGeometry(r, 0.01, 8, 28), rim, n.x * (R + 0.001), R + n.y * (R + 0.001), n.z * (R + 0.001)).quaternion.copy(q);
    }
    ballEyes(g, R, 0, R, 0, 0.125, 0.0);
  },
};
