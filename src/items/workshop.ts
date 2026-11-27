// Zone 15: Workshop. Steel folds slowly, bulbs pop, the anvil shrugs off the first press.
import {
  THREE, M, V3, add, S, C, B, RB, lathe, sub, mat, gloss, gold, silver, glassShell, taper, taperTube, blobGeo, eyesAt, dustTex,
  RoundedBoxGeometry, canvasTex, type Builder, type G,
} from "./kit";

// ----- shared looks (always fetched inside a builder: the material cache is keyed per world) -----
const zinc = () => M("workshopZinc", { color: 0xb2bfcf, metalness: 0.78, roughness: 0.3, emissive: 0x1e232a, emissiveIntensity: 0.5 });
const brass = () => M("workshopBrass", { color: 0xf2b632, metalness: 0.72, roughness: 0.3, emissive: 0x5a3600, emissiveIntensity: 0.55 });
const iron = () => M("workshopIron", { color: 0x56616f, metalness: 0.6, roughness: 0.42, emissive: 0x181c22, emissiveIntensity: 0.5 });
const hole = () => mat("workshopHole", 0x14161b, 0.9);
const tile = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** Hexagonal prism with bevelled edges, centred, axis along y, flats facing +-x. `bore` > 0 makes it a nut. */
function hexGeo(r: number, h: number, bore = 0) {
  const b = Math.min(h * 0.2, r * 0.14);
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = Math.cos(a) * (r - b), y = Math.sin(a) * (r - b);
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  if (bore) { const p = new THREE.Path(); p.absarc(0, 0, bore + b, 0, Math.PI * 2, true); s.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 18 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, b - h / 2, 0);
  return geo;
}
/** Lathe profile points for a threaded stretch from y0 to y1 (n ridges). */
function threads(r: number, y0: number, y1: number, n: number, depth = 0.14) {
  const p: number[][] = [];
  for (let i = 0; i <= n * 2; i++) p.push([i % 2 ? r : r * (1 - depth), y0 + (i / (n * 2)) * (y1 - y0)]);
  return p;
}
/** Hex bolt standing on its head: head y = 0..1.3 r, shank up to 1.3 r + len, the far part threaded. */
function bolt(g: G, m: THREE.Material, r: number, len: number) {
  const hh = r * 1.3, top = hh + len;
  add(g, hexGeo(r * 1.9, hh), m, 0, hh / 2, 0);
  lathe(g, [[r, hh - 0.004], [r, hh + len * 0.3], ...threads(r, hh + len * 0.3, top - r * 0.25, Math.max(5, Math.round((len * 0.7) / (r * 0.5)))), [r * 0.7, top], [0, top]], m, 14);
}
/** Rounded rectangle outline centred on the origin. */
function rrect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Pipe-fitting collar: a thick band with a raised bead at each end (lathe profile along y). */
const collar = (ri: number, R: number, y0: number, len: number) =>
  [[ri, y0], [R, y0], [R, y0 + 0.035], [R * 0.93, y0 + 0.045], [R * 0.93, y0 + len - 0.045], [R, y0 + len - 0.035], [R, y0 + len], [ri, y0 + len]];

/** Stack of rounded-rectangle rings [y, half width, half depth] skinned into one smooth solid (cast feet, plinths). */
function loftGeo(rows: number[][], n = 5, seg = 44) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], e = 2 / n;
  for (const [y, hx, hz] of rows) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a); // seam at the back
    pos.push(hx * Math.sign(c) * Math.pow(Math.abs(c), e), y, hz * Math.sign(s) * Math.pow(Math.abs(s), e));
    uv.push((j / seg) * 3, y * 1.5);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export const workshop: Record<string, Builder> = {
  // A loose heap of zinc, brass and black hex bolts, nuts and a washer. Two fat nuts lean at the front: the eyes sit in their holes.
  bolts(g) {
    const zn = zinc(), br = brass();
    const bk = M("workshopBlackOxide", { color: 0x5b6470, metalness: 0.65, roughness: 0.4, emissive: 0x181c22, emissiveIntensity: 0.5 });
    const p = sub(g); p.scale.setScalar(1.25);
    // a bolt lying on its side rests on one flat of its head and on the tip of its thread
    const lay = (m: THREE.Material, r: number, len: number, x: number, z: number, yaw: number, lift = 0, tiltAdd = 0) => {
      const flat = r * 1.9 * 0.866, tilt = Math.atan((flat - r) / (r * 1.3 + len)) + tiltAdd;
      const o = sub(p, x, flat + lift, z); o.rotation.y = yaw;
      const i = sub(o); i.rotation.z = -Math.PI / 2 - tilt; bolt(i, m, r, len);
    };
    lay(zn, 0.062, 0.42, -0.37, -0.16, 0.1);
    lay(bk, 0.05, 0.34, 0.385, 0.3, Math.PI / 2 + 0.2);
    lay(br, 0.045, 0.4, 0.2, 0.06, Math.PI - 0.7, 0.19, 0.3); // lies across the top of the heap
    const up = sub(p, 0.28, 0, -0.22); up.rotation.y = 0.4; bolt(up, br, 0.06, 0.36); // one standing on its head at the back
    const nut = (m: THREE.Material, R: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, bore = R * 0.5) => {
      add(p, hexGeo(R, h, bore), m, x, y, z).rotation.set(rx, ry, rz);
    };
    nut(zn, 0.14, 0.11, 0.02, 0.055, 0.08, 0, 0.2);
    nut(br, 0.115, 0.09, -0.27, 0.045, 0.12, 0, 0.7);
    nut(bk, 0.11, 0.09, 0.26, 0.045, 0.1, 0, 1.1);
    nut(zn, 0.12, 0.1, 0.15, 0.155, 0.06, 0.25, 0.5, 0.12);
    nut(bk, 0.105, 0.085, -0.13, 0.14, 0.08, -0.15, 0.1, -0.3);
    nut(br, 0.09, 0.075, 0.0, 0.235, 0.03, 0.2, 0.9, 0.1);
    nut(zn, 0.075, 0.06, 0.27, 0.03, 0.4, 0, 0.9);
    lathe(p, [[0.048, 0], [0.1, 0], [0.1, 0.018], [0.048, 0.018], [0.048, 0]], zn, 28).position.set(-0.36, 0, 0.33);
    const lean = 0.35, ny = Math.sin(lean), nz = Math.cos(lean);
    for (const s of [-1, 1]) nut(s < 0 ? zn : br, 0.15, 0.1, s * 0.155, 0.138, 0.3, Math.PI / 2 - lean, Math.PI / 6, 0, 0.072);
    eyesAt(p, 0.09, [-1, 1].map((s) => [s * 0.155, 0.138 + ny * 0.055, 0.3 + nz * 0.055, 0, ny, nz]));
  },
  // Offcut of a pine post: growth rings on the sawn ends, long grain and knots on the sides.
  woodblock(g) {
    const side = canvasTex("workshopWoodSide", 256, 256, (c, w, h) => {
      c.fillStyle = "#d39547"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 80; i++) {
        c.strokeStyle = ["#b0702c", "#e8b76c", "#bf8038", "#9c5f22"][i % 4]; c.globalAlpha = 0.3 + Math.random() * 0.45; c.lineWidth = 0.8 + Math.random() * 2.4;
        const y = Math.random() * h, k = (Math.random() - 0.5) * 16;
        c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + k, w * 0.65, y - k, w, y + k * 0.4); c.stroke();
      }
      c.globalAlpha = 1;
      for (const [x, y, r] of [[78, 150, 15], [196, 66, 9]]) { // knots, the grain flowing round them
        for (let k = 5; k >= 1; k--) { c.strokeStyle = k % 2 ? "#8a5320" : "#b0702c"; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y, (r + k * 6) * 1.5, (r + k * 6) * 0.6, 0, 0, 7); c.stroke(); }
        c.fillStyle = "#6a3b14"; c.beginPath(); c.ellipse(x, y, r * 1.25, r * 0.8, 0, 0, 7); c.fill();
        c.fillStyle = "#4a280c"; c.beginPath(); c.ellipse(x, y, r * 0.5, r * 0.3, 0, 0, 7); c.fill();
      }
    });
    const end = canvasTex("workshopWoodEnd", 256, 256, (c, w, h) => {
      c.fillStyle = "#e6b96f"; c.fillRect(0, 0, w, h);
      const cx = w * 0.4, cy = h * 0.58;
      for (let r = 5, i = 0; r < w * 1.1; r += 7 + Math.random() * 6, i++) {
        c.strokeStyle = i % 2 ? "#b27430" : "#c98d45"; c.lineWidth = 2 + Math.random() * 3; c.globalAlpha = 0.9;
        c.beginPath(); c.ellipse(cx, cy, r, r * 0.9, 0.4, 0, 7); c.stroke();
      }
      c.globalAlpha = 0.8; c.strokeStyle = "#6e4117"; c.lineCap = "round";
      for (let i = 0; i < 7; i++) { // drying cracks running out from the heart
        const a = i * 0.9 + 0.3, r0 = 4 + (i % 3) * 14, r1 = r0 + 30 + (i % 4) * 22;
        c.lineWidth = 1 + (i % 2); c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a + 0.05) * r1, cy + Math.sin(a + 0.05) * r1); c.stroke();
      }
      c.fillStyle = "#6a3b14"; c.beginPath(); c.arc(cx, cy, 4, 0, 7); c.fill();
      c.globalAlpha = 0.25;
      for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? "#8a5a24" : "#fff0c8"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
      c.globalAlpha = 1;
    });
    const sm = M("workshopWoodSideM", { map: side, roughness: 0.78 }), em = M("workshopWoodEndM", { map: end, roughness: 0.9 });
    const blk = add(g, new RoundedBoxGeometry(0.9, 0.58, 0.62, 3, 0.022), [em, em, sm, sm, sm, sm], 0, 0.29, 0); // faces: +x -x +y -y +z -z
    eyesAt(blk, 0.1, [[-0.16, 0.06, 0.31], [0.1, 0.06, 0.31]].map(([x, y, z]) => [x, y, z, -0.39, 0, 0.92]));
    blk.rotation.y = -0.4;
  },
  // Red clay brick: wire-cut faces, softened edges, three core holes.
  brick(g) {
    const tex = tile(canvasTex("workshopBrickTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#b8452a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? "rgba(140,44,24,0.22)" : "rgba(214,104,62,0.2)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 14 + Math.random() * 30, 0, 7); c.fill(); }
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = ["#8f2f1c", "#d0603c", "#a23a22", "#5a2416", "#e08a62"][i % 5]; c.globalAlpha = 0.3 + Math.random() * 0.5;
        const s = 0.8 + Math.random() * 2.2; c.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
      c.globalAlpha = 0.18; c.strokeStyle = "#7a2814"; c.lineWidth = 1;
      for (let y = 3; y < h; y += 5 + Math.random() * 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (Math.random() - 0.5) * 4); c.stroke(); } // wire-cut drag marks
      c.globalAlpha = 1;
    }));
    const W = 1.04, D = 0.5, H = 0.4, b = 0.022;
    const s = rrect(W - 2 * b, D - 2 * b, 0.03);
    for (const x of [-0.31, 0, 0.31]) { const p = new THREE.Path(); p.absarc(x, 0, 0.09 + b, 0, Math.PI * 2, true); s.holes.push(p); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: H - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 20 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, b, 0);
    const br = sub(g); br.rotation.y = 0.32;
    add(br, geo, M("workshopBrickM", { map: tex, roughness: 0.92 }));
    const core = M("workshopBrickCore", { color: 0x3a1610, roughness: 1, side: THREE.DoubleSide });
    for (const x of [-0.31, 0, 0.31]) { C(br, 0.086, 0.086, H - 0.03, core, x, H / 2, 0, 24, 1, true); C(br, 0.086, 0.086, 0.01, core, x, H - 0.11, 0, 24); } // shadowed cores
  },
  // Galvanised water pipe with threaded ends, a black iron elbow turning up and a coupling on the open end.
  pipe(g) {
    const galv = M("workshopGalv", { map: dustTex("workshopGalvTex", "#b9c5d3", ["#e2e9f0", "#8e9cad", "#cfd8e2"], 2400), metalness: 0.65, roughness: 0.32, emissive: 0x22272e, emissiveIntensity: 0.5 });
    const fit = iron(), dk = hole();
    const R = 0.2, ro = 0.15, ri = 0.112, Rb = 0.21;
    const p = sub(g, 0.07, 0, 0); p.scale.setScalar(0.95);
    // the long run: built along y, then laid on its side so local +y points to +x
    const run = sub(p, -0.24, R, 0); run.rotation.z = -Math.PI / 2;
    lathe(run, [[ro, 0], [ro, 0.48], ...threads(ro, 0.48, 0.64, 6, 0.1)], galv, 32);
    lathe(run, [...collar(ri, R, 0.6, 0.22), [ri, 0.7]], fit, 32);
    C(run, ri, ri, 0.01, dk, 0, 0.72, 0, 24);
    // elbow: lower collar, quarter bend, upper collar
    lathe(run, collar(ro, R, -0.1, 0.13), fit, 32);
    const bend = add(p, new THREE.TorusGeometry(Rb, 0.17, 18, 22, Math.PI / 2), fit, -0.34, R + Rb, 0); bend.rotation.z = Math.PI;
    const up = sub(p, -0.34 - Rb, R + Rb, 0);
    lathe(up, collar(ro, R, -0.02, 0.13), fit, 32);
    lathe(up, [[ro, 0.08], [ro, 0.2], ...threads(ro, 0.2, 0.36, 6, 0.1), [ri, 0.36], [ri, 0.26]], galv, 32);
    C(up, ri, ri, 0.01, dk, 0, 0.27, 0, 24);
    eyesAt(p, 0.075, [[-0.06, R + 0.01, ro], [0.13, R + 0.01, ro]]);
    g.rotation.y = -0.3;
  },
  // Tin of paint: rolled rims, wire handle, a paper label, and blue paint running over the edge.
  paintcan(g) {
    const tin = zinc(), R = 0.4, H = 0.8;
    lathe(g, [[0, 0], [R - 0.02, 0], [R, 0.015], [R + 0.012, 0.03], [R, 0.05], [R, H - 0.05], [R + 0.012, H - 0.03], [R, H - 0.012], [R - 0.03, H],
      [R - 0.05, H - 0.02], [R - 0.08, H - 0.02], [R - 0.09, H - 0.005], [R - 0.11, H - 0.005], [R - 0.12, H - 0.03], [0, H - 0.03]], tin, 48);
    const label = canvasTex("workshopPaintLabel", 512, 256, (c, w, h) => {
      c.fillStyle = "#f6f1e4"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1f5fff"; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.42); // paint pouring down from the top edge
      for (let x = w; x >= 0; x -= 4) c.lineTo(x, h * 0.42 + Math.pow(Math.abs(Math.sin((x / w) * Math.PI * 8)), 2.5) * h * 0.15);
      c.closePath(); c.fill();
      c.fillStyle = "#17306e"; c.font = "bold 62px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      for (const x of [w * 0.25, w * 0.75]) c.fillText("PAINT", x, h * 0.77);
      c.fillStyle = "#ffb400"; c.fillRect(0, h * 0.93, w, h * 0.07);
    });
    C(g, R + 0.004, R + 0.004, 0.6, M("workshopPaintLabelM", { map: label, roughness: 0.55 }), 0, 0.4, 0, 48, 1, true).rotation.y = -Math.PI / 2;
    for (const s of [-1, 1]) { C(g, 0.05, 0.05, 0.03, tin, s * (R + 0.012), 0.62, 0, 16).rotation.z = Math.PI / 2; S(g, 0.022, tin, s * (R + 0.03), 0.62, 0, 1, 1, 1, 10, 8); }
    const bail = sub(g, 0, 0.62, 0); bail.rotation.x = -0.32;
    add(bail, new THREE.TorusGeometry(R + 0.03, 0.013, 8, 40, Math.PI), tin);
    C(bail, 0.03, 0.03, 0.2, mat("workshopBailGrip", 0xf4f1ea, 0.5), 0, R + 0.03, 0, 14).rotation.z = Math.PI / 2;
    const paint = gloss("workshopPaintBlue", 0x1f5fff, 0.15, { emissive: 0x0a2a9a, emissiveIntensity: 0.4 });
    add(g, blobGeo(0.24, 0.03, [[3, 0.18, 1], [5, 0.1, 0.4]]), paint, 0.03, H - 0.032, 0.1); // slopped on the lid
    // runs over the rim and down the side: [angle from the front, length, width]
    for (const [a, len, wd] of [[-0.8, 0.2, 0.034], [-0.52, 0.4, 0.04], [0.04, 0.11, 0.032], [0.5, 0.3, 0.038], [0.76, 0.48, 0.036]]) {
      const sx = Math.sin(a), cz = Math.cos(a);
      S(g, wd * 1.5, paint, sx * (R - 0.03), H - 0.012, cz * (R - 0.03), 1.1, 0.5, 1.1, 12, 8).rotation.y = a;                 // bridge over the rim
      S(g, wd, paint, sx * (R + 0.004), H - 0.02 - len / 2, cz * (R + 0.004), 1, len / (2 * wd), 0.55, 12, 12).rotation.y = a; // the run
      S(g, wd * 1.25, paint, sx * (R + 0.008), H - 0.02 - len, cz * (R + 0.008), 1, 1.25, 0.7, 12, 10).rotation.y = a;         // bead at its end
    }
    add(g, blobGeo(0.1, 0.022, [[3, 0.2, 2], [4, 0.1, 0]]), paint, 0.24, 0, 0.47);
    add(g, blobGeo(0.045, 0.015, [[3, 0.2, 1]]), paint, 0.03, 0, 0.5);
    eyesAt(g, 0.1, [[-0.13, 0.5, 0.385, -0.3, 0, 0.95], [0.13, 0.5, 0.385, 0.3, 0, 0.95]]);
  },
  // Old-style filament bulb standing on its screw cap, lit warm from inside.
  lightbulb(g) {
    const cap = silver("workshopBulbCap");
    C(g, 0.05, 0.04, 0.03, gold("workshopBulbTip"), 0, 0.015, 0, 20);
    lathe(g, [[0.045, 0.022], [0.075, 0.03], [0.125, 0.085], [0.132, 0.1]], gloss("workshopBulbInsul", 0x23252b, 0.3), 32);
    const screw: number[][] = [[0.128, 0.09]];
    for (let i = 0; i <= 40; i++) screw.push([0.142 + 0.012 * Math.sin((i / 40) * Math.PI * 2 * 4.5), 0.1 + (i / 40) * 0.17]);
    screw.push([0.158, 0.275], [0.16, 0.3], [0.15, 0.318], [0.12, 0.322]);
    lathe(g, screw, cap, 40);
    // what is inside the glass: stem, two lead wires, the glowing filament
    C(g, 0.022, 0.06, 0.26, M("workshopBulbStem", { color: 0xe6f0f6, roughness: 0.15, emissive: 0x6f7f8a, emissiveIntensity: 0.5 }), 0, 0.44, 0, 16);
    const wire = mat("workshopBulbWire", 0x8a8f96, 0.4, 0.6);
    for (const s of [-1, 1]) add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(s * 0.015, 0.56, 0), V3(s * 0.05, 0.7, 0), V3(s * 0.12, 0.78, 0)), 10, 0.007, 6), wire);
    const zig: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) zig.push(V3(-0.12 + i * 0.02, 0.78 + (i % 2 ? 0.035 : -0.01) * (i > 0 && i < 12 ? 1 : 0), 0));
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zig), 48, 0.013, 6), M("workshopFilament", { color: 0xffc040, roughness: 0.4, emissive: 0xff9a10, emissiveIntensity: 2.4 }));
    S(g, 0.1, M("workshopBulbGlow", { color: 0xfff0a8, roughness: 0.4, emissive: 0xffc832, emissiveIntensity: 1.1 }), 0, 0.775, -0.02, 1.25, 0.8, 0.8, 20, 14); // the glow round the filament
    const glass: number[][] = [[0.13, 0.3], [0.14, 0.34], [0.162, 0.4], [0.195, 0.44]];
    for (let i = 0; i <= 22; i++) { const a = (-52 + (i / 22) * 142) * Math.PI / 180; glass.push([Math.max(0.0001, 0.36 * Math.cos(a)), 0.74 + 0.36 * Math.sin(a)]); }
    lathe(g, glass, glassShell("workshopBulbGlass", 0xffc933, 0.6, { emissive: 0xffa200, emissiveIntensity: 0.6 }), 48);
    eyesAt(g, 0.09, [[-0.12, 0.8, 0.335, -0.33, 0.16, 0.93], [0.12, 0.8, 0.335, 0.33, 0.16, 0.93]]);
  },
  // Brass padlock, locked shut: thick steel shackle, riveted body, keyhole for a mouth.
  padlock(g) {
    const br = brass(), st = zinc(), dk = hole();
    RB(g, 0.76, 0.6, 0.36, 0.1, br, 0, 0.3, 0, 5);
    const band = M("workshopBrassDark", { color: 0xc98a1a, metalness: 0.72, roughness: 0.34, emissive: 0x4a2c00, emissiveIntensity: 0.5 });
    RB(g, 0.772, 0.07, 0.372, 0.03, band, 0, 0.56, 0, 3);
    RB(g, 0.772, 0.07, 0.372, 0.03, band, 0, 0.05, 0, 3);
    for (const sx of [-1, 1]) for (const y of [0.12, 0.48]) S(g, 0.028, st, sx * 0.31, y, 0.176, 1, 1, 0.5, 12, 8); // rivets
    C(g, 0.1, 0.1, 0.02, st, 0, 0.2, 0.182, 28).rotation.x = Math.PI / 2;                                           // keyhole plate
    C(g, 0.036, 0.036, 0.01, dk, 0, 0.215, 0.19, 18).rotation.x = Math.PI / 2;
    B(g, 0.03, 0.075, 0.01, dk, 0, 0.17, 0.19);
    const SR = 0.22, tr = 0.062, sy = 0.8;
    add(g, new THREE.TorusGeometry(SR, tr, 16, 32, Math.PI), st, 0, sy, 0);
    for (const s of [-1, 1]) {
      C(g, tr, tr, sy - 0.55, st, s * SR, (sy + 0.55) / 2, 0, 20);
      lathe(g, [[tr, 0.59], [tr + 0.03, 0.595], [tr + 0.035, 0.61], [tr + 0.02, 0.625], [tr, 0.628]], dk, 20).position.x = s * SR;
    }
    eyesAt(g, 0.095, [[-0.15, 0.4, 0.18], [0.15, 0.4, 0.18]]);
    g.rotation.y = -0.22;
  },
  // Yellow site helmet: ribbed crown, rolled edge, peak at the front, accessory slots on the sides.
  hardhat(g) {
    const shell = gloss("workshopHatYellow", 0xffab00, 0.28, { emissive: 0x7a4400, emissiveIntensity: 0.3 });
    const R = 0.47, H = 0.56, K = 1.13, y0 = 0.05;
    const rho = (a: number) => R * Math.pow(Math.cos(a), 0.7), hy = (a: number) => y0 + H * Math.pow(Math.sin(a), 0.92);
    const h = sub(g, 0, 0, -0.055); h.scale.setScalar(0.94);
    const pts: number[][] = [];
    for (let i = 0; i <= 26; i++) { const a = (i / 26) * Math.PI / 2; pts.push([Math.max(0.0001, rho(a)), hy(a)]); }
    lathe(h, pts, shell, 56).scale.z = K;
    // brim: a thin oval plate, short at the back and sides, long at the front
    const bg = new THREE.SphereGeometry(1, 48, 12), bp = bg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) { const z = bp.getZ(i); bp.setXYZ(i, bp.getX(i) * 0.53, 0.03 + bp.getY(i) * 0.03, z * (z > 0 ? 0.76 : 0.57)); }
    bg.computeVertexNormals();
    add(h, bg, shell);
    const rim = add(h, new THREE.TorusGeometry(R, 0.024, 8, 56), shell, 0, y0 + 0.012, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(1, K, 1);
    // raised ribs running front to back over the crown
    const rib = (x0: number, rad: number, a0: number) => {
      const aMax = Math.acos(Math.pow(Math.min(1, Math.abs(x0) / R), 1 / 0.7)), P: THREE.Vector3[] = [], N = 14;
      for (const s of [1, -1]) for (let i = s > 0 ? 0 : 1; i <= N; i++) {
        const t = i / N, a = s > 0 ? a0 + (aMax - a0) * t : aMax - (aMax - a0) * t;
        P.push(V3(x0, hy(a) + rad * 0.2, s * K * Math.sqrt(Math.max(0, rho(a) ** 2 - x0 * x0))));
      }
      add(h, taperTube(new THREE.CatmullRomCurve3(P), (t) => rad * (0.15 + 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.4)), 48, 10), shell);
    };
    rib(0, 0.062, 0.5); rib(0.2, 0.046, 0.5); rib(-0.2, 0.046, 0.5);
    const dk = hole();
    for (const s of [-1, 1]) RB(h, 0.03, 0.05, 0.14, 0.012, dk, s * (rho(0.2) - 0.004), hy(0.2), -0.02, 2);
    const ez = K * Math.sqrt(rho(0.3) ** 2 - 0.0132) + 0.004;
    eyesAt(h, 0.09, [[-0.115, hy(0.3), ez, -0.22, 0.28, 0.93], [0.115, hy(0.3), ez, 0.22, 0.28, 0.93]]);
    g.rotation.y = -0.42;
  },
  // Red steel toolbox: hipped lid, pressed ribs, chrome latches and a carry handle with a black grip.
  toolbox(g) {
    const red = gloss("workshopBoxRed", 0xd8201c, 0.3, { emissive: 0x5a0500, emissiveIntensity: 0.3, clearcoat: 0.6 });
    const cr = zinc(), dk = hole();
    const t = sub(g); t.rotation.y = -0.3;
    RB(t, 1.04, 0.42, 0.5, 0.04, red, 0, 0.21, 0, 4);
    for (const y of [0.1, 0.19]) RB(t, 0.9, 0.036, 0.524, 0.018, red, 0, y, 0, 3);     // pressed ribs, front and back
    const lid = taper(new RoundedBoxGeometry(1.07, 0.25, 0.53, 4, 0.05), 0.74); lid.translate(0, 0.125, 0);
    add(t, lid, red, 0, 0.415, 0);
    RB(t, 1.075, 0.03, 0.535, 0.012, M("workshopBoxRedDark", { color: 0x9c1410, roughness: 0.4 }), 0, 0.42, 0, 2); // lid lip
    for (const s of [-1, 1]) {                                                          // latches over the seam
      RB(t, 0.11, 0.17, 0.03, 0.012, cr, s * 0.34, 0.4, 0.262, 3);
      RB(t, 0.07, 0.05, 0.05, 0.012, cr, s * 0.34, 0.34, 0.262, 3);
      B(t, 0.05, 0.014, 0.01, dk, s * 0.34, 0.455, 0.2775);
    }
    // handle: two brackets, a bent chrome bar and a black grip
    for (const s of [-1, 1]) RB(t, 0.07, 0.035, 0.1, 0.012, cr, s * 0.21, 0.672, 0, 3);
    const bar = new THREE.CatmullRomCurve3([V3(-0.21, 0.66, 0), V3(-0.205, 0.76, 0), V3(-0.16, 0.81, 0), V3(0.16, 0.81, 0), V3(0.205, 0.76, 0), V3(0.21, 0.66, 0)], false, "catmullrom", 0.2);
    add(t, new THREE.TubeGeometry(bar, 40, 0.02, 10), cr);
    C(t, 0.037, 0.037, 0.27, gloss("workshopBoxGrip", 0x1c1e24, 0.5, { clearcoat: 0.3 }), 0, 0.81, 0, 16).rotation.z = Math.PI / 2;
    eyesAt(t, 0.1, [[-0.13, 0.25, 0.262, 0.3, 0, 0.95], [0.13, 0.25, 0.262, 0.3, 0, 0.95]].map(([x, y, z]) => [x, y, z, -0.29, 0, 0.96]));
  },
  // Blacksmith's anvil (zone finale): long horn, step, polished face with hardy and pritchel holes, waist, flared cast foot.
  // A cross-peen hammer rests on the face and a horseshoe, still glowing from the forge, leans against the foot.
  anvil(g) {
    const tex = tile(canvasTex("workshopAnvilTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#44506a"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) { c.fillStyle = i % 2 ? "rgba(30,36,52,0.16)" : "rgba(110,126,156,0.14)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 0, 7); c.fill(); }
      for (let i = 0; i < 1200; i++) { c.fillStyle = i % 3 ? "#333c50" : "#7d8ba6"; c.globalAlpha = 0.15 + Math.random() * 0.25; c.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
      c.globalAlpha = 0.3; c.strokeStyle = "#b4c0d6"; c.lineWidth = 1;
      for (let i = 0; i < 22; i++) { const x = Math.random() * w, y = Math.random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 14); c.stroke(); }
      c.globalAlpha = 1;
    }));
    const body = M("workshopAnvilM", { map: tex, metalness: 0.6, roughness: 0.42, emissive: 0x141a2a, emissiveIntensity: 0.6 });
    const face = M("workshopAnvilFace", { color: 0xd3dbe6, metalness: 0.8, roughness: 0.2, emissive: 0x2a3038, emissiveIntensity: 0.6 });
    const dk = hole();
    // foot: wide and deep on the plate, sweeping in to the waist
    const rows: number[][] = [[0, 0.43, 0.295], [0.02, 0.455, 0.315], [0.11, 0.455, 0.315], [0.13, 0.45, 0.31]];
    for (let i = 1; i <= 9; i++) { const t = i / 9, u = 1 - t, hx = u * u * 0.45 + 2 * t * u * 0.26 + t * t * 0.2; rows.push([u * u * 0.13 + 2 * t * u * 0.17 + t * t * 0.38, hx, 0.212 + (hx - 0.2) * 0.4]); }
    add(g, loftGeo(rows), body, -0.02, 0, 0);
    // waist and body: side profile (horn end on the left, heel on the right), extruded front to back
    const s = new THREE.Shape();
    s.moveTo(-0.21, 0.3); s.lineTo(0.17, 0.3); s.lineTo(0.17, 0.44); s.quadraticCurveTo(0.2, 0.6, 0.52, 0.66); s.lineTo(0.52, 0.86);
    s.lineTo(-0.3, 0.86); s.lineTo(-0.3, 0.8); s.lineTo(-0.4, 0.8); s.lineTo(-0.4, 0.62); s.quadraticCurveTo(-0.25, 0.58, -0.21, 0.44); s.closePath();
    const bev = 0.03, dep = 0.38;
    const geo = new THREE.ExtrudeGeometry(s, { depth: dep, bevelEnabled: true, bevelSize: bev * 0.6, bevelThickness: bev, bevelSegments: 3, curveSegments: 24 });
    geo.translate(0, 0, -dep / 2);
    add(g, geo, body);
    // horn: a long cone whose top stays level with the step, tip lifting a little
    const hr = (t: number) => 0.02 + 0.165 * Math.pow(1 - t, 0.8), hp: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; hp.push(V3(-0.34 - 0.44 * t, 0.8 - hr(t) + 0.035 * t * t, 0)); }
    add(g, taperTube(new THREE.CatmullRomCurve3(hp), hr, 30, 20), body);
    S(g, 0.021, body, -0.78, 0.815, 0, 1, 1, 1, 12, 8);
    // face plate and its two holes
    RB(g, 0.82, 0.035, 0.43, 0.014, face, 0.11, 0.868, 0, 3);
    B(g, 0.07, 0.004, 0.07, dk, 0.43, 0.886, 0.0);
    C(g, 0.024, 0.024, 0.004, dk, 0.35, 0.886, 0.13, 14);
    // hammer lying on the face
    const hm = sub(g, -0.14, 0.886, -0.04); hm.rotation.y = 0.2;
    const head = M("workshopHammerHead", { color: 0x8f9bb0, metalness: 0.7, roughness: 0.3, emissive: 0x20252e, emissiveIntensity: 0.55 });
    RB(hm, 0.11, 0.11, 0.18, 0.024, head, 0, 0.055, 0.04, 3);
    add(hm, taper(new RoundedBoxGeometry(0.11, 0.13, 0.11, 2, 0.015), 0.4).rotateX(-Math.PI / 2), head, 0, 0.055, -0.1);
    const haft = C(hm, 0.022, 0.028, 0.52, M("workshopHaft", { color: 0xd08c40, roughness: 0.6 }), 0.28, 0.04, 0, 12); haft.rotation.z = Math.PI / 2 + 0.03; haft.scale.z = 0.8;
    // hot horseshoe leaning against the foot, open end up
    const hot = M("workshopHotIron", { color: 0xff6410, roughness: 0.5, emissive: 0xff3c00, emissiveIntensity: 0.85 });
    const sg = new THREE.TorusGeometry(0.11, 0.028, 8, 30, Math.PI * 1.3).rotateZ(-Math.PI * 1.15).scale(1, 1.3, 0.55);
    add(g, sg, hot, -0.17, 0.17, 0.29).rotation.x = -0.4;
    eyesAt(g, 0.095, [[-0.03, 0.735, 0.222], [0.22, 0.735, 0.222]]);
    g.rotation.y = 0.28;
  },
};
