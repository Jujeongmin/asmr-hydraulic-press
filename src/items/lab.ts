// Zone 31: Science Lab. Glassware pops, metal folds.
// A rack of test tubes, a bubbling beaker, a horseshoe magnet, batteries, petri dishes, a school volcano,
// safety goggles, a magnifier, a jar of goo and (finale) a microscope.
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, pillowCyl, blobGeo, flute, taper, taperTube,
  planarUV, eyesAt, canvasTex, dustTex, woodTex, type Builder, type G,
} from "./kit";

// ---------- local helpers ----------
const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lighter = (c: number, k: number) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();

/**
 * Bake every part's own position / turn / scale into its geometry and hang it straight on the item.
 * The game measures an item by its parts' boxes, and a tilted part would count as its whole turned box:
 * the press would stop in thin air above it. After this the measured outline is the real one.
 */
function flatten(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    m.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); g.add(m); m.updateMatrix();
  }
  for (const c of [...g.children]) if (!(c as THREE.Mesh).isMesh) g.remove(c);
  g.updateMatrixWorld(true);
}
/** Settle a tilted piece on the plate: move `grp` so its lowest point is at y = 0. */
function rest(grp: THREE.Object3D, solid: THREE.Object3D = grp) {
  grp.updateMatrixWorld(true);
  grp.position.y -= new THREE.Box3().setFromObject(solid, true).min.y;
  grp.updateMatrixWorld(true);
  return grp;
}
const ray = new THREE.Raycaster();
/** Googly eyes exactly where a ray from the front meets `target`, at the [x, y] spots given in item space. */
function eyesOn(g: THREE.Group, target: THREE.Object3D, r: number, xy: number[][]) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), dir = V3(0, 0, -1).transformDirection(g.matrixWorld), pts: number[][] = [];
  for (const [x, y] of xy) {
    ray.set(g.localToWorld(V3(x, y, 4)), dir);
    const hit = ray.intersectObject(target, true)[0];
    if (!hit || !hit.face) return; // nothing there: the game falls back to its own search
    const p = hit.point.clone().applyMatrix4(inv);
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv).lerp(V3(0, 0, 1), 0.45).normalize();
    pts.push([p.x, p.y, p.z, n.x, n.y, n.z]);
  }
  eyesAt(g, r, pts);
}
/** Eye spots given in the space of a turned child group `o` (point and outward normal), stored on the item. */
function eyesFrom(g: THREE.Group, o: THREE.Object3D, r: number, spots: number[][]) {
  o.updateMatrix();
  eyesAt(g, r, spots.map(([x, y, z, nx, ny, nz]) => {
    const p = V3(x, y, z).applyMatrix4(o.matrix), n = V3(nx, ny, nz).applyQuaternion(o.quaternion);
    return [p.x, p.y, p.z, n.x, n.y, n.z];
  }));
}
/** Surface of revolution from rows of [radius, height]; `mod` lets the radius change with the angle (lumps, gullies). */
function surf(rows: number[][], seg = 64, mod?: (a: number, i: number) => number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = seg + 1, n = rows.length - 1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * TAU, k = Math.max(0, rows[i][0]) * (mod ? mod(j === seg ? 0 : a, i) : 1);
    pos.push(Math.cos(a) * k, rows[i][1], Math.sin(a) * k); uv.push(j / seg, i / n);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const nr = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= n; i++) { // same normal on both sides of the seam
    const a = i * W, b = a + seg, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  return geo;
}
/** Round rope through the given points; `rad(t)` is its radius along the way and both ends are rounded off. */
function rope(pts: number[][], rad: (t: number) => number, tub = 48, seg = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
  const len = curve.getLength();
  return taperTube(curve, (t) => {
    const r = rad(t), e = Math.min(0.3, r / len), d = Math.min(t, 1 - t);
    return Math.max(0.0006, r * (d >= e ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2))));
  }, tub, seg);
}
/** A drip: thin where it runs, with a fat drop hanging at the end. */
const dripRad = (r0: number, r1: number, drop: number) => (t: number) => r0 + (r1 - r0) * Math.min(1, t * 1.6) + (drop - r1) * Math.exp(-(((1 - t) / 0.12) ** 2));
/** Quarter circle from the bottom pole out to the wall: the round end of a tube or the foot of a jar. */
const bowl = (r: number, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + (i / n) * (Math.PI / 2); return [Math.max(0.0001, r * Math.cos(a)), r + r * Math.sin(a)]; });
const glass = () => glassShell("labGlass", 0xd4f1ff, 0.2);
/** Thinner-looking glass for things whose contents must keep their colour (tubes, dishes). */
const clear = () => glassShell("labGlassClear", 0xe6f7ff, 0.12, { emissiveIntensity: 0.04 });
/** Bright edge of a piece of glass (rims, lips), so clear things keep an outline. */
const glassEdge = () => M("labGlassEdge", { color: 0xf2fbff, roughness: 0.05, transparent: true, opacity: 0.6, depthWrite: false, emissive: 0xbfe6ff, emissiveIntensity: 0.35 });
const shineM = () => M("labShine", { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, transparent: true, opacity: 0.75, depthWrite: false });
/** A soft white reflection streak lying on a surface at (x, y, z); `ry` turns it to face outward. */
function shine(g: G, x: number, y: number, z: number, w: number, h: number, ry = 0, rz = 0) {
  const o = S(g, 1, shineM(), x, y, z, w, h, 0.003, 10, 8); o.rotation.set(0, ry, rz, "YZX"); o.castShadow = false; return o;
}
const ringY = (g: G, R: number, r: number, m: THREE.Material, x: number, y: number, z: number, seg = 40) => {
  const o = add(g, new THREE.TorusGeometry(R, r, 8, seg), m, x, y, z); o.rotation.x = Math.PI / 2; return o;
};
const corkM = () => M("labCork", { map: dustTex("labCorkTex", "#c79a62", ["#a67a45", "#e0bb86", "#8f6435"], 1200), roughness: 0.9 });

export const lab: Record<string, Builder> = {
  // Wooden rack with four test tubes: blue, green, pink and orange liquids at different levels, one corked.
  testtubes(g) {
    const wood = M("labRackWood", { map: woodTex(), color: 0xf2c88e, roughness: 0.7 });
    const hole = mat("labRackHole", 0x5a3a1c, 0.8);
    const W = 1.0, D = 0.3, shelf = 0.46;
    RB(g, W - 0.06, 0.05, D, 0.018, wood, 0, 0.028, 0);
    RB(g, W - 0.06, 0.05, D, 0.018, wood, 0, shelf, 0);
    for (const s of [-1, 1]) RB(g, 0.06, 0.6, D + 0.04, 0.025, wood, s * (W / 2 - 0.03), 0.3, 0);
    const gl = clear(), edge = glassEdge();
    const cols = [0x0a78f0, 0x32bc0a, 0xf01c84, 0xff8800], levels = [0.6, 0.77, 0.53, 0.69];
    const r = 0.082, ri = 0.067, y0 = 0.054, len = 0.85;
    cols.forEach((col, i) => {
      const x = -0.315 + i * 0.21;
      const t = sub(g, x, y0, 0); t.rotation.set((hash(i + 3) - 0.5) * 0.05, 0, (hash(i + 7) - 0.5) * 0.07);
      const lv = levels[i] - y0, pale = lighter(col, 0.4);
      lathe(t, [...bowl(ri).map(([px, py]) => [px, py + 0.014]), [ri, lv]], M("labLiquid" + i, { color: col, emissive: col, emissiveIntensity: 0.32, roughness: 0.15 }), 24);
      const top = M("labLiquidTop" + i, { color: pale, emissive: col, emissiveIntensity: 0.5, roughness: 0.1 });
      add(t, new THREE.CircleGeometry(ri, 24), top, 0, lv, 0).rotation.x = -Math.PI / 2;
      for (let k = 0; k < 3; k++) S(t, 0.014 + hash(i * 5 + k) * 0.012, top, Math.cos(k * 2.3 + i) * 0.035, lv + 0.004, Math.sin(k * 2.3 + i) * 0.035, 1, 1, 1, 10, 8);
      lathe(t, [...bowl(r), [r, len - 0.03], [r + 0.004, len - 0.012], [r + 0.014, len]], gl, 28);
      ringY(t, r + 0.012, 0.007, edge, 0, len, 0, 28);
      shine(t, -0.045, 0.6, 0.071, 0.009, 0.15, -0.55);
      ringY(g, r + 0.007, 0.008, hole, x, shelf + 0.024, 0, 24);
      if (i === 2) add(t, taper(pillowCyl(0.066, 0.11, 0.015, 0, 20), 1.22), corkM(), 0, len - 0.055, 0);
    });
    eyesAt(g, 0.064, [[-0.107, 0.67, 0.084], [0.105, 0.67, 0.084]]);
  },
  // Glass beaker with a pouring lip and white measuring marks, half full of fizzing green liquid.
  beaker(g) {
    const R = 0.33, H = 0.86, lv = 0.54;
    const rows: number[][] = [[0, 0.008], [R - 0.05, 0.008], [R - 0.012, 0.022], [R, 0.06], [R, 0.3], [R, H - 0.2]];
    for (let i = 1; i <= 8; i++) { const t = i / 8; rows.push([R + 0.03 * t ** 4, H - 0.2 + 0.2 * t]); } // the rim flares a little
    const geo = new THREE.LatheGeometry(rows.map(([x, y]) => new THREE.Vector2(x, y)), 72);
    const pos = geo.attributes.position as THREE.BufferAttribute, sp = V3(-0.93, 0, 0.36).normalize(); // the spout points left, a little forward
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rr = Math.hypot(x, z);
      if (rr < 1e-4 || y < H - 0.2) continue;
      const d = Math.acos(Math.max(-1, Math.min(1, (x * sp.x + z * sp.z) / rr)));
      const k = 1 + 0.3 * sstep(H - 0.2, H, y) ** 2 * Math.exp(-((d / 0.27) ** 2));
      pos.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    add(g, geo, clear());
    const liqTex = canvasTex("labBeakerLiqTex", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#1c7c04"); gr.addColorStop(0.6, "#42bc0a"); gr.addColorStop(1, "#74e024");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { // bubbles rising: more and bigger toward the top
        const y = h * Math.pow(Math.random(), 1.6), r = 2 + Math.random() * 6 * (1 - y / h) + 1;
        c.strokeStyle = "#d8ffa0"; c.globalAlpha = 0.75; c.lineWidth = 1.6; c.beginPath(); c.arc(Math.random() * w, y, r, 0, 7); c.stroke();
        c.fillStyle = "#b6ff66"; c.globalAlpha = 0.3; c.fill();
      }
      c.globalAlpha = 1;
    });
    const side = M("labBeakerLiq", { map: liqTex, roughness: 0.12, emissive: 0xffffff, emissiveMap: liqTex, emissiveIntensity: 0.26 });
    const top = M("labBeakerLiqTop", { color: 0x8cee3a, emissive: 0x4fc010, emissiveIntensity: 0.45, roughness: 0.08 });
    C(g, R - 0.022, R - 0.03, lv - 0.03, [side, top, side], 0, 0.03 + (lv - 0.03) / 2, 0, 56);
    const bub = M("labBeakerBubble", { color: 0xdcffa6, emissive: 0x9be84a, emissiveIntensity: 0.45, roughness: 0.05 });
    for (let i = 0; i < 16; i++) { // froth on the surface, thickest against the glass
      const a = hash(i) * TAU, rad = (R - 0.07) * Math.sqrt(0.35 + 0.65 * hash(i + 20)), r = 0.022 + hash(i + 40) * 0.03;
      S(g, r, bub, Math.cos(a) * rad, lv + r * 0.25, Math.sin(a) * rad, 1, 1, 1, 12, 10);
    }
    const marks = canvasTex("labBeakerMarks", 160, 288, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = "#ffffff"; c.strokeStyle = "#ffffff";
      c.fillRect(26, 30, 6, h - 52);
      c.font = "bold 34px sans-serif"; c.textBaseline = "middle"; c.textAlign = "left";
      for (let i = 0; i < 9; i++) {
        const y = h - 26 - i * 29, big = i % 2 === 0;
        c.fillRect(26, y - 3, big ? 46 : 26, 6);
        if (big && i) c.fillText(String(i * 50), 80, y + 1);
      }
      c.font = "bold 30px sans-serif"; c.fillText("mL", 84, h - 24);
    });
    add(g, new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.56, 24, 1, true, 0.5, 0.85),
      M("labBeakerMarksM", { map: marks, transparent: true, alphaTest: 0.4, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.3 }), 0, 0.4, 0);
    shine(g, -0.232, 0.7, 0.239, 0.013, 0.1, -0.77);
    // glass stirring rod: foot in the bottom corner, resting on the rim, a little ball on the end
    const rodM = M("labBeakerRod", { color: 0xf4fbff, roughness: 0.05, transparent: true, opacity: 0.8, emissive: 0xbfe6ff, emissiveIntensity: 0.4 });
    const foot = V3(-0.24, 0.04, -0.06), tip = V3(0.47, 1.02, -0.1), dir = tip.clone().sub(foot);
    const rod = C(g, 0.017, 0.017, dir.length(), rodM, (foot.x + tip.x) / 2, (foot.y + tip.y) / 2, (foot.z + tip.z) / 2, 12);
    rod.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize());
    S(g, 0.03, rodM, tip.x, tip.y, tip.z, 1, 1, 1, 14, 10);
    eyesAt(g, 0.085, [[-0.2, 0.33, 0.264, -0.2, 0, 0.264], [-0.005, 0.33, 0.331, -0.005, 0, 0.331]]);
    flatten(g);
  },
  // Classic red horseshoe magnet standing on its steel poles (N and S), with paper clips and a nut stuck to it.
  magnet(g) {
    const Ro = 0.42, Ri = 0.23, leg = 0.2, cy = 0.42, bev = 0.03, dep = 0.2, zf = dep / 2 + bev;
    const sh = new THREE.Shape();
    sh.moveTo(-Ro, leg); sh.lineTo(-Ro, cy); sh.absarc(0, cy, Ro, Math.PI, 0, true); sh.lineTo(Ro, leg); sh.lineTo(Ri, leg);
    sh.lineTo(Ri, cy); sh.absarc(0, cy, Ri, 0, Math.PI, false); sh.lineTo(-Ri, leg); sh.closePath();
    const arch = new THREE.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 40 });
    arch.translate(0, 0, -dep / 2);
    add(g, toCreasedNormals(arch, 0.7), gloss("labMagnetRed", 0xdc0f1e, 0.2, { emissive: 0x5a0408, emissiveIntensity: 0.35 }));
    const steel = silver("labMagnetSteel");
    const pole = (ch: string) => M("labMagnetPole" + ch, { map: canvasTex("labMagnetPoleTex" + ch, 128, 128, (c, w, h) => {
      c.fillStyle = "#e9edf2"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#c2121f"; c.font = "bold 92px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, w / 2, h / 2 + 6);
    }), metalness: 0.55, roughness: 0.28, emissive: 0x2c3036, emissiveIntensity: 0.5 });
    const tw = Ro - Ri + 2 * bev, tx = (Ro + Ri) / 2;
    [["N", -1], ["S", 1]].forEach(([ch, s]) => {
      RB(g, tw, leg + 0.006, dep + 2 * bev, bev, [steel, steel, steel, steel, pole(ch as string), steel], (s as number) * tx, (leg + 0.006) / 2, 0, 4);
    });
    // paper clips (bent wire: big loop, small loop inside it) and hex nuts, pulled onto the poles
    const clip = () => {
      const p: number[][] = [[0.02, 0], [0.17, 0]];
      const arc = (cx: number, cyy: number, r: number, a0: number, a1: number) => { for (let i = 1; i <= 6; i++) { const a = a0 + ((a1 - a0) * i) / 6; p.push([cx + Math.cos(a) * r, cyy + Math.sin(a) * r]); } };
      arc(0.17, 0.0275, 0.0275, -Math.PI / 2, Math.PI / 2); p.push([0.03, 0.055]);
      arc(0.03, 0.035, 0.02, Math.PI / 2, Math.PI * 1.5); p.push([0.15, 0.015]);
      arc(0.15, 0.03, 0.015, -Math.PI / 2, Math.PI / 2); p.push([0.07, 0.045]);
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([x, y]) => V3(x - 0.1, y - 0.0275, 0)), false, "catmullrom", 0.2), 80, 0.0075, 6);
      return geo;
    };
    const clipM = [gloss("labClipBlue", 0x1a7fff, 0.25, { emissive: 0x0a3a9a, emissiveIntensity: 0.4 }), gloss("labClipYellow", 0xffc414, 0.25, { emissive: 0x7a5200, emissiveIntensity: 0.4 }), steel];
    add(g, clip(), clipM[0], -0.4, 0.11, zf + 0.008).rotation.z = 0.9;                            // hanging off the front of the N pole
    const c2 = add(g, clip(), clipM[1], 0.3, 0.009, zf + 0.115); c2.rotation.set(-Math.PI / 2, 0, 1.25); // on the plate, nose against the S pole
    const c3 = add(g, clip(), clipM[2], -0.23, 0.009, zf + 0.1); c3.rotation.set(-Math.PI / 2, 0, 2.2);
    const nut = () => new THREE.TorusGeometry(0.03, 0.015, 6, 6);
    add(g, nut(), steel, 0.37, 0.075, zf + 0.014).rotation.z = 0.3;
    add(g, nut(), steel, -0.5, 0.016, 0.02).rotation.x = Math.PI / 2;
    const ey = cy + Math.sqrt(((Ro + Ri) / 2) ** 2 - 0.135 ** 2);
    eyesAt(g, 0.088, [[-0.135, ey, zf], [0.135, ey, zf]]);
    g.rotation.y = 0.18;
  },
  // A handful of batteries: a fat red D cell, a blue AA standing next to it, an orange 9-volt block and a green AA lying in front.
  batteries(g) {
    const steel = silver("labCellSteel");
    /** Wrap-around label: colour body, black foot, lightning bolts on two sides, + marks in between. `ax` = how much the wrap squeezes the drawing. */
    const label = (key: string, body: string, ax: number) => M(key, { map: canvasTex(key + "Tex", 512, 256, (c, w, h) => {
      c.fillStyle = body; c.fillRect(0, 0, w, h);
      c.fillStyle = "#17181d"; c.fillRect(0, h * 0.72, w, h * 0.28);
      c.fillStyle = "#ffd21f"; c.fillRect(0, h * 0.68, w, h * 0.04);
      c.fillStyle = "rgba(255,255,255,0.22)"; c.fillRect(0, 0, w, h * 0.07);
      for (const u of [0.25, 0.75]) {
        const x = u * w, y = h * 0.36, s = h * 0.25, k = ax;
        c.beginPath(); c.moveTo(x + 0.22 * s * k, y - s); c.lineTo(x - 0.46 * s * k, y + 0.14 * s); c.lineTo(x - 0.04 * s * k, y + 0.14 * s);
        c.lineTo(x - 0.22 * s * k, y + s); c.lineTo(x + 0.46 * s * k, y - 0.14 * s); c.lineTo(x + 0.04 * s * k, y - 0.14 * s); c.closePath();
        c.fillStyle = "#ffd21f"; c.fill(); c.strokeStyle = "#17181d"; c.lineWidth = 5; c.lineJoin = "round"; c.stroke();
      }
      c.fillStyle = "#ffffff";
      for (const u of [0, 0.5, 1]) { const x = u * w, y = h * 0.2; c.fillRect(x - 20 * ax, y - 5, 40 * ax, 10); c.fillRect(x - 5 * ax, y - 20, 10 * ax, 40); }
    }), roughness: 0.3, metalness: 0.25, emissive: 0x181818, emissiveIntensity: 0.6 });
    /** One round cell standing on y = 0: steel foot, label, steel shoulder and the + button on top. */
    const cell = (p: G, r: number, h: number, lab: THREE.Material) => {
      const nub = Math.max(0.034, r * 0.3);
      lathe(p, [[0, 0], [r * 0.86, 0], [r * 0.97, 0.012], [r * 0.99, 0.034]], steel, 36);
      lathe(p, [[r * 0.99, h - 0.1], [r * 0.97, h - 0.078], [r * 0.86, h - 0.064], [nub + 0.012, h - 0.06], [nub, h - 0.052], [nub, h - 0.012], [nub - 0.01, h], [0, h]], steel, 36);
      C(p, r, r, h - 0.126, lab, 0, 0.03 + (h - 0.126) / 2, 0, 40, 1, true);
    };
    const d = sub(g, 0, 0, -0.1); cell(d, 0.2, 0.7, label("labCellRed", "#e21b26", 0.95));
    const a1 = sub(g, -0.36, 0, -0.03); a1.rotation.y = -Math.PI / 2 + 0.35; cell(a1, 0.1, 0.68, label("labCellBlue", "#1877f0", 1.9));
    const a2 = sub(g, 0.4, 0.1, 0.3); a2.rotation.set(0, 0.22, Math.PI / 2); a2.rotateY(2.2); cell(a2, 0.1, 0.68, label("labCellGreen", "#1fae45", 1.9));
    // the 9-volt block: label on the front and back, two snap terminals on top
    const face9 = M("labCell9Face", { map: canvasTex("labCell9Tex", 160, 256, (c, w, h) => {
      c.fillStyle = "#ff8412"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#17181d"; c.fillRect(0, h * 0.72, w, h * 0.28);
      c.fillStyle = "#ffd21f"; c.fillRect(0, h * 0.68, w, h * 0.04);
      const x = w / 2, y = h * 0.36, s = h * 0.23;
      c.beginPath(); c.moveTo(x + 0.22 * s, y - s); c.lineTo(x - 0.46 * s, y + 0.14 * s); c.lineTo(x - 0.04 * s, y + 0.14 * s);
      c.lineTo(x - 0.22 * s, y + s); c.lineTo(x + 0.46 * s, y - 0.14 * s); c.lineTo(x + 0.04 * s, y - 0.14 * s); c.closePath();
      c.fillStyle = "#ffd21f"; c.fill(); c.strokeStyle = "#17181d"; c.lineWidth = 5; c.lineJoin = "round"; c.stroke();
      c.fillStyle = "#ffffff"; c.font = "bold 44px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("9V", w / 2, h * 0.86);
    }), roughness: 0.3, metalness: 0.25, emissive: 0x181818, emissiveIntensity: 0.6 });
    const side9 = M("labCell9Side", { color: 0xff8412, roughness: 0.3, metalness: 0.25, emissive: 0x3a1a00, emissiveIntensity: 0.4 }), dark = mat("labCellDark", 0x1c1d22, 0.5);
    const nine = sub(g, 0.36, 0, -0.1); nine.rotation.y = -0.3;
    RB(nine, 0.27, 0.44, 0.17, 0.028, [side9, side9, dark, dark, face9, face9], 0, 0.22, 0, 4);
    RB(nine, 0.245, 0.02, 0.145, 0.008, dark, 0, 0.445, 0, 2);
    C(nine, 0.036, 0.04, 0.05, steel, -0.065, 0.475, 0, 20);
    add(nine, flute(new THREE.CylinderGeometry(0.05, 0.042, 0.05, 36, 1), 6, 0.07), steel, 0.065, 0.475, 0);
    C(nine, 0.03, 0.03, 0.01, dark, 0.065, 0.497, 0, 20);
    const ez = Math.sqrt(0.2 * 0.2 - 0.088 * 0.088);
    eyesAt(g, 0.078, [[-0.088, 0.43, -0.1 + ez, -0.088, 0, ez], [0.088, 0.43, -0.1 + ez, 0.088, 0, ez]]);
  },
  // Petri dishes: a stack of three with coloured jelly inside, one leaning on the stack showing its mouldy culture, and a cotton swab in front.
  petridish(g) {
    const gl = clear(), edge = glassEdge(), R = 0.35, pitch = 0.088;
    /** Jelly seen from above: strong flat colour, big fuzzy mould colonies with growth rings, the zigzag streak of the loop and small colonies along it. */
    const agar = (key: string, base: string, spots: [number, number, number, string][], streak: string, dot: string) => {
      const tex = canvasTex(key + "Tex", 256, 256, (c, w, h) => {
        c.fillStyle = base; c.fillRect(0, 0, w, h);
        const deep = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.5); deep.addColorStop(0, "rgba(0,0,0,0)"); deep.addColorStop(1, "rgba(0,0,0,0.2)");
        c.fillStyle = deep; c.fillRect(0, 0, w, h); // the jelly looks deeper towards the wall
        spots.forEach(([x, y, r, col], k) => {
          const halo = c.createRadialGradient(x, y, r * 0.7, x, y, r * 1.14); halo.addColorStop(0, col); halo.addColorStop(1, "rgba(255,255,255,0)");
          c.globalAlpha = 0.55; c.fillStyle = halo; c.beginPath(); c.arc(x, y, r * 1.14, 0, 7); c.fill(); // fuzz around the colony
          c.globalAlpha = 1;
          const patch = (q: number) => { // lumpy outline: uneven lobes all the way round the rim
            c.beginPath(); c.arc(x, y, q * 0.85, 0, 7); c.fill();
            for (let i = 0; i < 12; i++) {
              const a = ((i + (hash(i * 3 + k * 7) - 0.5) * 0.7) / 12) * TAU + k * 0.7, s = q * (0.13 + 0.13 * hash(i + k * 13));
              c.beginPath(); c.arc(x + Math.cos(a) * (q - s), y + Math.sin(a) * (q - s), s, 0, 7); c.fill();
            }
          };
          c.fillStyle = "rgba(255,255,255,0.5)"; patch(r * 1.08); // pale young edge
          c.fillStyle = col; patch(r);
          c.strokeStyle = "rgba(0,0,0,0.36)"; c.lineWidth = Math.max(2.5, r * 0.09); // two darker growth rings
          for (const f of [0.62, 0.34]) { c.beginPath(); c.arc(x, y, r * f, 0, 7); c.stroke(); }
          c.fillStyle = "rgba(0,0,0,0.3)"; c.beginPath(); c.arc(x, y, r * 0.12, 0, 7); c.fill();
          c.fillStyle = "rgba(255,255,255,0.24)";
          for (let i = 0; i < 20; i++) { // fluff
            const a = hash(i * 5 + k) * TAU, d = Math.sqrt(hash(i * 9 + k * 3)) * r * 0.9;
            c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4, 0, 7); c.fill();
          }
        });
        const zz = [[104, 154], [152, 143], [106, 130], [152, 119], [110, 106], [148, 95], [116, 84]]; // where the loop was streaked across
        c.strokeStyle = streak; c.lineWidth = 7; c.lineJoin = "round"; c.lineCap = "round"; c.beginPath();
        for (const [x, y] of zz) c.lineTo(x, y);
        c.stroke();
        for (let i = 0; i < 18; i++) { // small round colonies growing along the streak
          const t = hash(i * 3 + 2) * (zz.length - 1.001), a = Math.floor(t), f = t - a;
          const x = zz[a][0] + (zz[a + 1][0] - zz[a][0]) * f + (hash(i * 7 + 1) - 0.5) * 12, y = zz[a][1] + (zz[a + 1][1] - zz[a][1]) * f + (hash(i * 11 + 5) - 0.5) * 12;
          c.fillStyle = dot; c.beginPath(); c.arc(x, y, 2.6 + hash(i * 13) * 2.8, 0, 7); c.fill();
        }
      });
      return M(key, { map: tex, roughness: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 });
    };
    const dish = (p: G, jelly: THREE.Material, e1 = 0.011, e2 = 0.008) => {
      const d = sub(p);
      lathe(d, [[0, 0.004], [R, 0.004], [R, 0.062]], gl, 48);
      add(d, planarUV(new THREE.CylinderGeometry(R - 0.03, R - 0.03, 0.032, 48), 2 * (R - 0.03)), jelly, 0, 0.022, 0);
      lathe(d, [[R + 0.012, 0.018], [R + 0.012, 0.072], [R + 0.004, 0.084], [0, 0.084]], gl, 48);
      ringY(d, R + 0.006, e1, edge, 0, 0.076, 0, 48); ringY(d, R + 0.01, e2, edge, 0, 0.022, 0, 48);
      return d;
    };
    const red = agar("labAgarRed", "#c81434", [[60, 70, 28, "#ffe08a"], [200, 190, 24, "#ffc2d6"]], "#5a0a1c", "#fff3c4");
    const teal = agar("labAgarTeal", "#008f84", [[196, 70, 28, "#ffe36a"], [58, 186, 24, "#d8ff9a"]], "#00463f", "#fff3c4");
    const violet = agar("labAgarViolet", "#6a22c8", [[58, 80, 28, "#ff9ad8"], [198, 176, 24, "#ffe07a"]], "#2c0a66", "#fff3c4");
    // canvas top = the low edge of the leaning dish: the colonies fill its lower two thirds, the eyes sit above them
    const amber = agar("labAgarAmber", "#e07a00",
      [[44, 160, 34, "#eef0e6"], [216, 158, 34, "#5a2ac0"], [118, 40, 36, "#d81b78"], [196, 84, 42, "#0f7fa8"], [56, 100, 46, "#1f8a2a"]], "#7a2a10", "#fff3c4");
    // the leaning one: its back rests on the front edge of the stack
    const tilt = 0.8, lean = dish(g, amber, 0.014, 0.011);
    lean.rotation.x = tilt; lean.position.set(-0.03, 0, 0.17); rest(lean);
    const hs = 2 * pitch + 0.084, zs = lean.position.z - (R + 0.012) + (0.006 - Math.cos(tilt) * (hs - lean.position.y)) / Math.sin(tilt);
    [red, teal, violet].forEach((m, i) => {
      const d = dish(g, m); d.position.set(0.13 + (i === 1 ? -0.035 : 0.01), i * pitch, zs - (i === 2 ? 0 : 0.012 + i * 0.01)); d.rotation.y = i * 1.3;
    });
    // cotton swab lying on the plate in front
    const sw = sub(g, 0.08, 0, 0.5); sw.rotation.y = 0.35;
    C(sw, 0.011, 0.011, 0.5, mat("labSwabStick", 0xe2b878, 0.7), 0, 0.011, 0, 10).rotation.z = Math.PI / 2;
    S(sw, 0.027, M("labSwabCotton", { color: 0xffffff, roughness: 0.95, emissive: 0x555555, emissiveIntensity: 0.5 }), 0.235, 0.027, 0, 2.1, 1, 1, 16, 12);
    eyesFrom(g, lean, 0.07, [[-0.085, 0.086, -0.15, 0, 1, 0], [0.085, 0.086, -0.15, 0, 1, 0]]);
    g.rotation.y = -0.22;
    flatten(g);
  },
  // School science-fair volcano: lumpy brown cone on a green board, orange lava foaming out of the crater and running down.
  volcano(g) {
    const grass = M("labVolcBoard", { map: dustTex("labVolcGrassTex", "#3c9c34", ["#2c7c26", "#62c44c", "#7a6a34"], 1500), roughness: 0.85 });
    add(g, pillowCyl(0.54, 0.05, 0.02, 0, 56), grass);
    const H = 0.7, y0 = 0.045, Rb = 0.45, Rc = 0.125, N = 40;
    const rad = (t: number) => Rc + (Rb - Rc) * Math.pow(1 - t, 1.7);
    const lump = (a: number, t: number) => 1 + (0.055 * Math.sin(5 * a + 1.3 + 2 * t) + 0.035 * Math.sin(9 * a - 4 * t + 0.4) + 0.018 * Math.sin(17 * a + 7 * t)) * (1 - 0.65 * t);
    const rows: number[][] = [];
    for (let i = 0; i <= N; i++) rows.push([rad(i / N), y0 + H * (i / N)]);
    rows.push([Rc * 0.88, y0 + H + 0.014], [Rc * 0.62, y0 + H - 0.015], [Rc * 0.3, y0 + H - 0.045], [0, y0 + H - 0.05]); // over the rim, into the crater
    const rock = canvasTex("labVolcRockTex", 256, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#96623a"); gr.addColorStop(0.55, "#7c4a2a"); gr.addColorStop(1, "#4e2c18");
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.lineCap = "round";
      for (let i = 0; i < 420; i++) { // gullies running down the slope
        c.strokeStyle = i % 3 ? "#3e2412" : "#b98250"; c.globalAlpha = 0.25 + Math.random() * 0.3; c.lineWidth = 1 + Math.random() * 2.5;
        const x = Math.random() * w, y = Math.random() * h, l = 20 + Math.random() * 50;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (Math.random() - 0.5) * 12, y + l / 2, x + (Math.random() - 0.5) * 14, y + l); c.stroke();
      }
      c.globalAlpha = 1;
    });
    const cone = add(g, surf(rows, 96, (a, i) => lump(a, Math.min(1, i / N))), M("labVolcRock", { map: rock, bumpMap: rock, bumpScale: 1.5, roughness: 0.92 }));
    const lava = gloss("labLava", 0xff4408, 0.2, { emissive: 0xff5a00, emissiveIntensity: 0.6 });
    const hot = M("labLavaHot", { color: 0xffb41a, emissive: 0xff9500, emissiveIntensity: 0.85, roughness: 0.25 });
    const on = (a: number, t: number, out = 0.004) => { const r = rad(t) * lump(a, t) + out; return [Math.cos(a) * r, y0 + H * t, Math.sin(a) * r]; };
    const F = Math.PI / 2; // the angle that faces the viewer
    // [angle at the rim, how far down it gets (0 = the board), thickness, wobble]
    const streams = [[F - 1.02, 0.3, 0.046, 1], [F + 0.98, 0, 0.05, 2.4], [F + 0.22, 0.74, 0.04, 4], [F + 2.5, 0.42, 0.045, 5.5], [F - 2.3, 0.14, 0.046, 0.3]];
    for (const [a0, end, r, ph] of streams) {
      const pts: number[][] = [[Math.cos(a0) * 0.03, y0 + H - 0.01, Math.sin(a0) * 0.03], [Math.cos(a0) * Rc * 0.75, y0 + H + 0.02, Math.sin(a0) * Rc * 0.75]];
      for (let i = 0; i <= 9; i++) { const t = 0.985 - (0.985 - end) * (i / 9); pts.push(on(a0 + 0.11 * Math.sin(t * 8 + ph) * (1 - t), t)); }
      if (end === 0) { // this one reaches the board and pools there
        const px = Math.cos(a0) * (Rb + 0.005), pz = Math.sin(a0) * (Rb + 0.005);
        pts.push([px, 0.066, pz]);
        add(g, blobGeo(0.082, 0.04, [[3, 0.12, 1], [4, 0.07, 2.5]]), lava, px, 0.047, pz);
      }
      add(g, rope(pts, dripRad(r, r * 0.8, r * 1.3), 60, 12), lava);
    }
    add(g, blobGeo(Rc * 0.98, 0.075, [[3, 0.07, 1], [5, 0.05, 2.2]]), hot, 0, y0 + H - 0.03, 0);
    for (let i = 0; i < 7; i++) { // foam boiling over the top
      const a = i * 0.9 + 0.4, rr = i < 5 ? Rc * 0.62 : 0.02, r = 0.032 + hash(i) * 0.02;
      S(g, r, i % 2 ? hot : lava, Math.cos(a) * rr, y0 + H + 0.03 + (i >= 5 ? 0.035 : 0) + hash(i + 9) * 0.012, Math.sin(a) * rr, 1, 1, 1, 14, 10);
    }
    // sponge bushes and a paper flag on a toothpick, the way a school model has them
    const bush = M("labVolcBush", { map: dustTex("labVolcBushTex", "#2c8a3c", ["#1f6a2c", "#4fb85a"], 900), roughness: 0.95 });
    for (const [a, rr, s] of [[F - 0.5, 0.455, 1], [F - 0.72, 0.47, 0.7], [F + 0.45, 0.47, 0.8], [F + 2.0, 0.46, 0.9], [F - 1.7, 0.47, 0.8]]) {
      S(g, 0.055 * s, bush, Math.cos(a) * rr, 0.05 + 0.04 * s, Math.sin(a) * rr, 1, 0.9, 1, 12, 10);
      S(g, 0.038 * s, bush, Math.cos(a + 0.09) * (rr - 0.01), 0.05 + 0.085 * s, Math.sin(a + 0.09) * (rr - 0.01), 1, 1, 1, 10, 8);
    }
    eyesOn(g, cone, 0.088, [[-0.105, 0.325], [0.105, 0.325]]);
  },
  // Lab safety goggles: chunky orange wrap-around frame, one clear lens with a nose notch, vent caps and a black elastic strap.
  goggles(g) {
    const a = 0.58, b = 0.25, Rb = 0.62, dep = 0.13, bev = 0.022;
    /** The goggle outline seen from the front, `inset` further in: a rounded box with a notch for the nose. */
    const outline = (inset: number, n = 96) => {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU, cs = Math.cos(th), sn = Math.sin(th);
        const x = (a - inset) * Math.sign(cs) * Math.pow(Math.abs(cs), 0.62);
        let y = (b - inset) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.62);
        if (sn < 0) y += (0.17 + inset * 0.4) * Math.exp(-((x / (0.1 + inset * 0.5)) ** 2)) * Math.min(1, -sn * 3);
        else y -= 0.035 * Math.exp(-((x / 0.2) ** 2));
        pts.push(new THREE.Vector2(x, y));
      }
      return pts;
    };
    /** Wrap a flat piece round an upright cylinder so the sides sweep back. */
    const bend = <T extends THREE.BufferGeometry>(geo: T): T => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const th = pos.getX(i) / Rb, rr = Rb + pos.getZ(i); pos.setXYZ(i, rr * Math.sin(th), pos.getY(i), rr * Math.cos(th) - Rb); }
      pos.needsUpdate = true; geo.computeVertexNormals();
      return geo;
    };
    const at = (x: number, y: number, z: number) => { const th = x / Rb, rr = Rb + z; return V3(rr * Math.sin(th), y, rr * Math.cos(th) - Rb); };
    const o = sub(g);
    // the frame: a soft band with a rounded-box section, swept round the outline
    const outer = outline(-bev), inner = outline(0.06), FN = outer.length, SS = 18, fp: number[] = [], fi: number[] = [];
    for (let j = 0; j < FN; j++) for (let k = 0; k < SS; k++) {
      const ph = (k / SS) * TAU, cs = Math.cos(ph), sn = Math.sin(ph);
      const u = 0.5 + 0.5 * Math.sign(cs) * Math.pow(Math.abs(cs), 0.45), z = dep / 2 + (dep / 2 + bev) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.45);
      fp.push(inner[j].x + (outer[j].x - inner[j].x) * u, inner[j].y + (outer[j].y - inner[j].y) * u, z);
    }
    for (let j = 0; j < FN; j++) for (let k = 0; k < SS; k++) {
      const j1 = (j + 1) % FN, k1 = (k + 1) % SS, p0 = j * SS + k, p1 = j1 * SS + k, p2 = j * SS + k1, p3 = j1 * SS + k1;
      fi.push(p0, p1, p2, p1, p3, p2);
    }
    const frame = new THREE.BufferGeometry(); frame.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); frame.setIndex(fi);
    const orange = gloss("labGoggleFrame", 0xff6a0c, 0.3, { emissive: 0x7a2600, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    add(o, bend(frame), orange);
    // the lens: a fan of rings from the middle out to just under the frame, bent the same way
    const rim = outline(0.045), K = 8, n = rim.length, lp: number[] = [], li: number[] = [];
    for (let k = 0; k <= K; k++) for (let j = 0; j <= n; j++) { const p = rim[j % n]; lp.push((p.x * k) / K, 0.1 + ((p.y - 0.1) * k) / K, dep - 0.03); }
    for (let k = 0; k < K; k++) for (let j = 0; j < n; j++) { const p0 = k * (n + 1) + j, p1 = p0 + n + 1; li.push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1); }
    const lens = new THREE.BufferGeometry(); lens.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lens.setIndex(li);
    add(o, bend(lens), M("labGoggleLens", { color: 0xbfe6ff, roughness: 0.05, transparent: true, opacity: 0.4, depthWrite: false, clearcoat: 1, emissive: 0x6fc8ff, emissiveIntensity: 0.18, side: THREE.DoubleSide }, Phys));
    // round vent caps on top, strap lugs at the temples
    const grey = mat("labGoggleGrey", 0x3a3d46, 0.5);
    for (const x of [-0.36, -0.2, 0.2, 0.36]) { const p = at(x, b + bev - 0.012, dep * 0.45); C(o, 0.03, 0.034, 0.03, grey, p.x, p.y + 0.012, p.z, 16); }
    for (const s of [-1, 1]) {
      const p = at(s * (a + bev), 0, dep * 0.3), lug = RB(o, 0.05, 0.16, 0.1, 0.018, grey, p.x, p.y, p.z, 3);
      lug.rotation.y = (s * (a + bev)) / Rb;
    }
    // elastic strap: a band from temple to temple that holds its loop behind the goggles
    const t0 = at(-(a + bev + 0.02), 0, dep * 0.25);
    const half = [[t0.x, 0, t0.z], [t0.x + 0.02, 0.08, t0.z - 0.2], [-0.34, 0.2, -0.62], [0, 0.26, -0.72]];
    const curve = new THREE.CatmullRomCurve3([...half, ...half.slice(0, 3).reverse().map(([x, y, z]) => [-x, y, z])].map(([x, y, z]) => V3(x, y, z)));
    const sp: number[] = [], su: number[] = [], si: number[] = [], SN = 60, bw = 0.05;
    for (let i = 0; i <= SN; i++) { const p = curve.getPoint(i / SN); sp.push(p.x, p.y - bw, p.z, p.x, p.y + bw, p.z); su.push((i / SN) * 12, 0, (i / SN) * 12, 1); }
    for (let i = 0; i < SN; i++) { const q = i * 2; si.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    const band = new THREE.BufferGeometry(); band.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); band.setAttribute("uv", new THREE.Float32BufferAttribute(su, 2));
    band.setIndex(si); band.computeVertexNormals();
    const weave = canvasTex("labGoggleStrapTex", 64, 64, (c, w, h) => {
      c.fillStyle = "#1d1e24"; c.fillRect(0, 0, w, h); c.fillStyle = "#ff8a1c"; c.fillRect(0, h * 0.4, w, h * 0.2);
      c.fillStyle = "rgba(255,255,255,0.12)"; for (let x = 0; x < w; x += 8) c.fillRect(x, 0, 3, h);
    });
    weave.wrapS = THREE.RepeatWrapping;
    add(o, band, M("labGoggleStrap", { map: weave, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x101014, emissiveIntensity: 0.6 }));
    o.position.y = b + bev; o.rotation.x = -0.12; rest(o);
    const e = (x: number) => { const p = at(x, 0.035, dep - 0.022), th = x / Rb; return [p.x, p.y, p.z, Math.sin(th), 0, Math.cos(th)]; };
    eyesFrom(g, o, 0.105, [e(-0.255), e(0.255)]);
    flatten(g);
  },
  // Magnifying glass propped on its rim and the end of its handle: brass ring, big clear lens, turned red handle.
  magnifier(g) {
    const Rl = 0.3, tube = 0.036, Ro = Rl + tube, th = 0.4, L = (Ro - 0.05) / Math.sin(th); // L = centre of the lens to the end of the handle
    const m = sub(g, -(L * Math.cos(th) + 0.05 - Ro) / 2, Ro, 0);
    const brass = gold("labMagBrass");
    add(m, new THREE.TorusGeometry(Rl, tube, 16, 72), brass);
    add(m, new THREE.TorusGeometry(Rl - 0.03, 0.012, 8, 72), brass, 0, 0, 0.022);
    S(m, Rl - 0.02, M("labMagLens", { color: 0xc4eaff, roughness: 0.03, transparent: true, opacity: 0.42, depthWrite: false, clearcoat: 1, emissive: 0x86d0ff, emissiveIntensity: 0.22 }, Phys), 0, 0, 0, 1, 1, 0.13, 48, 24);
    const s1 = add(m, new THREE.TorusGeometry(0.2, 0.013, 6, 20, 0.85), shineM(), 0, 0, 0.03); s1.rotation.z = 2.05; s1.castShadow = false;
    const s2 = add(m, new THREE.TorusGeometry(0.2, 0.011, 6, 8, 0.2), shineM(), 0, 0, 0.03); s2.rotation.z = 3.05; s2.castShadow = false;
    const h = sub(m); h.rotation.z = -(Math.PI / 2 + th); // the handle runs along this group's +y: out to the right and down
    C(h, 0.03, 0.036, 0.09, brass, 0, Ro + 0.03, 0, 18);
    C(h, 0.052, 0.052, 0.05, brass, 0, Ro + 0.09, 0, 24);
    ringY(h, 0.052, 0.008, brass, 0, Ro + 0.115, 0, 24);
    const y1 = Ro + 0.112, len = L - y1;
    const grip = lathe(h, [[0.04, 0], [0.05, 0.02], [0.06, len * 0.4], [0.055, len * 0.75], [0.05, len - 0.012], [0.05, len], [0.046, len + 0.03], [0.03, len + 0.046], [0, len + 0.05]],
      gloss("labMagHandle", 0xc8101c, 0.25, { emissive: 0x4a0408, emissiveIntensity: 0.35 }), 28);
    grip.position.y = y1;
    ringY(h, 0.05, 0.007, brass, 0, y1 + len - 0.006, 0, 24);
    m.rotation.set(-0.13, 0.12, 0); rest(m);
    eyesFrom(g, m, 0.108, [[-0.112, 0.03, 0.04, 0, 0, 1], [0.112, 0.03, 0.04, 0, 0, 1]]);
    flatten(g);
  },
  // Jar of green goo that will not stay in: it domes out of the top, runs down the glass in fat drips and pools on the plate.
  // The purple lid leans against the jar.
  goojar(g) {
    const j = sub(g, -0.1, 0, 0), R = 0.36, neck = 0.3, top = 0.66, F = Math.PI / 2;
    const gooTex = canvasTex("labGooTex", 256, 256, (c, w, h) => {
      c.fillStyle = "#58cc14"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? "#3ea60a" : "#7fe82c"; c.globalAlpha = 0.45; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 26, 8 + Math.random() * 14, Math.random() * 3, 0, 7); c.fill(); }
      for (let i = 0; i < 30; i++) { c.strokeStyle = "#d2ff8a"; c.globalAlpha = 0.8; c.lineWidth = 2; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 7, 0, 7); c.stroke(); }
      c.globalAlpha = 1;
    });
    const inside = M("labGooInside", { map: gooTex, roughness: 0.15, emissive: 0xffffff, emissiveMap: gooTex, emissiveIntensity: 0.34 });
    const goo = gloss("labGoo", 0x5fd416, 0.1, { emissive: 0x2f9a00, emissiveIntensity: 0.45 });
    const pale = gloss("labGooPale", 0xb4f55a, 0.08, { emissive: 0x6fcf1a, emissiveIntensity: 0.45 });
    lathe(j, [[0, 0.02], [R - 0.05, 0.02], [R - 0.022, 0.07], [R - 0.022, 0.5], [neck - 0.02, 0.59], [neck - 0.02, top]], inside, 40);
    lathe(j, [[0, 0.004], [R - 0.05, 0.004], [R - 0.008, 0.02], [R, 0.06], [R, 0.5], [R - 0.012, 0.555], [neck, 0.6], [neck, top - 0.004], [neck + 0.014, top]], glass(), 48);
    for (const y of [0.612, 0.638]) ringY(j, neck + 0.004, 0.008, glassEdge(), 0, y, 0, 48);
    // the heap on top: lopsided, slumping to the left, with a second lump riding on it
    const heap = blobGeo(neck + 0.03, 0.27, [[2, 0.07, 0.5], [3, 0.06, 2], [5, 0.03, 1]], 16, 64), hp = heap.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); hp.setXYZ(i, x - 0.12 * y, y * (1 + 0.22 * x - 0.5 * x * x + 0.1 * Math.sin(9 * x + 4 * z)), z); }
    heap.computeVertexNormals();
    const dome = add(j, heap, goo, 0, top - 0.004, 0);
    S(j, 0.15, goo, 0.13, top + 0.2, -0.05, 1.1, 0.75, 1, 24, 16);
    S(j, 0.1, goo, -0.3, top + 0.04, 0.1, 1, 0.8, 1.1, 20, 14);
    for (const [x, y, z, r] of [[0.1, 0.3, -0.06, 0.055], [0.22, 0.25, 0.02, 0.035], [-0.1, 0.265, 0.03, 0.04], [-0.2, 0.215, -0.1, 0.032]]) S(j, r, pale, x, top + y, z, 1, 0.8, 1, 14, 10);
    // drips: [angle, where the drop hangs (0 = it reached the plate), thickness]
    for (const [a, end, r] of [[F + 0.72, 0.3, 0.04], [F - 0.95, 0.14, 0.044], [F - 0.2, 0.5, 0.034], [F + 1.5, 0, 0.046], [F + 2.6, 0.36, 0.04], [F - 2.1, 0.22, 0.04]]) {
      const c = Math.cos(a), s = Math.sin(a), at = (rad: number, y: number) => [c * rad, y, s * rad];
      const pts = [at(neck - 0.08, top + 0.07), at(neck + 0.022, top + 0.03), at(neck + 0.034, 0.61), at(R + 0.014, 0.52), at(R + 0.02, Math.max(end, 0.03) * 0.5 + 0.26), at(R + 0.02, Math.max(end, 0.03))];
      add(j, rope(pts, dripRad(r, r * 0.72, r * 1.25), 56, 12), goo);
      if (!end) add(j, blobGeo(0.13, 0.036, [[3, 0.16, a], [5, 0.08, 1]]), goo, c * (R + 0.07), 0, s * (R + 0.07));
    }
    // paper label stuck on the front
    const label = canvasTex("labGooLabel", 256, 144, (c, w, h) => {
      c.fillStyle = "#fff1cc"; c.fillRect(0, 0, w, h); c.strokeStyle = "#2f8a12"; c.lineWidth = 10; c.strokeRect(9, 9, w - 18, h - 18);
      c.fillStyle = "#2f8a12"; c.font = "bold 84px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GOO", w / 2, h / 2 + 6);
    });
    add(j, new THREE.CylinderGeometry(R + 0.005, R + 0.005, 0.24, 24, 1, true, -0.58, 1.16), M("labGooLabelM", { map: label, roughness: 0.75 }), 0, 0.27, 0);
    // the lid, leaning on the jar
    const holder = sub(j); holder.rotation.y = -0.6;
    const lid = sub(holder, 0.47, 0, 0); lid.rotation.z = -1.13;
    const purple = gloss("labGooLid", 0x7a3be6, 0.25, { emissive: 0x2a0f6a, emissiveIntensity: 0.45 });
    add(lid, flute(pillowCyl(0.325, 0.075, 0.02, 0, 80), 40, 0.01), purple);
    ringY(lid, 0.2, 0.012, purple, 0, 0.075, 0, 40);
    rest(lid);
    eyesOn(g, dome, 0.088, [[-0.2, 0.8], [0.0, 0.8]]);
    flatten(g);
  },
  // Finale: a proper lab microscope seen from the side. Heavy blue foot with a glowing lamp, curved arm with focus knobs,
  // black stage with a glass slide under clips, a turret of three objectives and a slanted eyepiece tube.
  microscope(g) {
    const m = sub(g);
    const body = gloss("labScopeBody", 0x1463dc, 0.2, { emissive: 0x08245e, emissiveIntensity: 0.45 });
    const black = mat("labScopeBlack", 0x1b1d23, 0.42), chrome = silver("labScopeChrome"), brass = gold("labScopeBrass");
    const ax = -0.13; // the light path: lamp, slide and the working objective are all on this line
    // foot and lamp
    add(m, taper(new RoundedBoxGeometry(0.86, 0.1, 0.56, 5, 0.045), 0.92), body, 0, 0.05, 0);
    C(m, 0.105, 0.122, 0.07, black, ax, 0.13, 0, 28);
    S(m, 0.088, M("labScopeLamp", { color: 0xffdf6a, emissive: 0xffb800, emissiveIntensity: 1.0, roughness: 0.2 }), ax, 0.16, 0, 1, 0.4, 1, 24, 12);
    const dial = C(m, 0.04, 0.04, 0.03, black, -0.3, 0.052, 0.272, 20); dial.rotation.x = Math.PI / 2;
    S(m, 0.016, M("labScopeLed", { color: 0x6dff5a, emissive: 0x38e02a, emissiveIntensity: 1.2 }), -0.18, 0.055, 0.268, 1, 1, 0.5, 10, 8);
    // arm: a C-shaped bar from the back of the foot up and over to the head
    const line = new THREE.SplineCurve([[0.3, 0.07], [0.345, 0.3], [0.35, 0.5], [0.31, 0.68], [0.2, 0.8], [0.03, 0.84]].map(([x, y]) => new THREE.Vector2(x, y)));
    const left: THREE.Vector2[] = [], right: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, p = line.getPoint(t), tg = line.getTangent(t), w = (0.2 - 0.06 * sstep(0, 0.45, t) + 0.03 * sstep(0.6, 1, t)) / 2;
      left.push(new THREE.Vector2(p.x - tg.y * w, p.y + tg.x * w)); right.push(new THREE.Vector2(p.x + tg.y * w, p.y - tg.x * w));
    }
    const arm = new THREE.ExtrudeGeometry(new THREE.Shape([...left, ...right.reverse()]), { depth: 0.15, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 1 });
    arm.translate(0, 0, -0.075);
    add(m, toCreasedNormals(arm, 0.8), body);
    // focus knobs on both sides: big ribbed coarse wheel, small chrome fine wheel on top of it
    for (const s of [-1, 1]) {
      add(m, flute(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 48, 1), 24, 0.035), black, 0.335, 0.25, s * 0.125).rotation.x = Math.PI / 2;
      C(m, 0.055, 0.055, 0.04, chrome, 0.335, 0.25, s * 0.168, 24).rotation.x = Math.PI / 2;
      C(m, 0.03, 0.03, 0.012, brass, 0.335, 0.25, s * 0.192, 16).rotation.x = Math.PI / 2;
    }
    // stage, condenser, slide and clips
    RB(m, 0.5, 0.036, 0.46, 0.012, black, -0.06, 0.39, 0, 2);
    RB(m, 0.16, 0.075, 0.16, 0.02, body, 0.22, 0.36, 0, 3);
    C(m, 0.062, 0.046, 0.08, black, ax, 0.332, 0, 24); ringY(m, 0.063, 0.008, chrome, ax, 0.3, 0, 24);
    const slideM = M("labScopeSlide", { color: 0xd9f3ff, roughness: 0.05, transparent: true, opacity: 0.6, emissive: 0x9fdcff, emissiveIntensity: 0.3 });
    RB(m, 0.1, 0.01, 0.32, 0.003, slideM, ax, 0.413, 0.02, 1).rotation.y = 0.07;
    C(m, 0.03, 0.03, 0.005, M("labScopeSample", { color: 0xe83fc8, emissive: 0xb01a9a, emissiveIntensity: 0.6, roughness: 0.3 }), ax, 0.4195, 0.02, 16);
    for (const s of [-1, 1]) {
      RB(m, 0.2, 0.007, 0.028, 0.003, chrome, ax + 0.1, 0.4215, 0.02 + s * 0.118, 1).rotation.y = s * 0.12;
      C(m, 0.017, 0.017, 0.022, chrome, ax + 0.2, 0.419, 0.02 + s * 0.13, 12);
    }
    // head, turret and the three objectives (the long one points straight down at the slide)
    RB(m, 0.36, 0.2, 0.24, 0.05, body, -0.04, 0.8, 0, 4);
    const nose = sub(m, ax + 0.03, 0.688, 0); nose.rotation.z = 0.3;
    C(nose, 0.125, 0.1, 0.05, black, 0, 0, 0, 32); ringY(nose, 0.125, 0.011, chrome, 0, 0.024, 0, 32);
    [[0.22, 0xe3142a], [0.17, 0xffc21a], [0.14, 0x1b84f5]].forEach(([len, col], k) => {
      const o = sub(nose, 0, 0.1, 0); o.rotation.set(0, (k * TAU) / 3, -0.3, "YZX");
      const y = -0.125;
      lathe(o, [[0.05, y], [0.05, y - 0.07], [0.043, y - 0.08], [0.043, y - len + 0.06], [0.032, y - len + 0.04], [0.032, y - len + 0.015], [0.02, y - len], [0, y - len]], chrome, 20);
      C(o, 0.052, 0.052, 0.016, M("labScopeBand" + k, { color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.35 }), 0, y - 0.05, 0, 20);
    });
    // slanted eyepiece tube
    const tube = sub(m, -0.14, 0.87, 0); tube.rotation.z = 0.6;
    C(tube, 0.07, 0.078, 0.07, black, 0, 0.025, 0, 24);
    C(tube, 0.058, 0.058, 0.2, chrome, 0, 0.14, 0, 24);
    ringY(tube, 0.06, 0.009, brass, 0, 0.075, 0, 24); ringY(tube, 0.06, 0.009, brass, 0, 0.215, 0, 24);
    C(tube, 0.07, 0.062, 0.07, black, 0, 0.265, 0, 24);
    C(tube, 0.084, 0.07, 0.035, black, 0, 0.315, 0, 24);
    S(tube, 0.058, M("labScopeEye", { color: 0x9fd8ff, emissive: 0x4aa8ff, emissiveIntensity: 0.4, roughness: 0.05 }), 0, 0.33, 0, 1, 0.22, 1, 20, 10);
    eyesAt(g, 0.072, [[-0.127, 0.805, 0.121], [0.047, 0.805, 0.121]]);
    g.rotation.y = 0.32;
    flatten(g);
  },
};
