// Zone 18: Prank Shop. Joke-shop toys: cheeky, never gross.
import {
  THREE, M, Phys, V3, add, S, C, B, RB, lathe, sub, mat, gloss, gold, silver, jelly, glassShell, blobGeo, taperTube, eyesAt,
  dustTex, canvasTex, type Builder, type G,
} from "./kit";

// ----- local helpers -----
const UP = V3(0, 1, 0), FRONT = V3(0, 0, 1);
const curve = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));
/** Smooth value through [t, value] keys (flat at every key, so tiers and bulges settle instead of zigzagging). */
function keys(k: number[][]) {
  return (t: number) => {
    for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
      const u = Math.max(0, (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0] || 1)), s = u * u * (3 - 2 * u);
      return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * s;
    }
    return k[k.length - 1][1];
  };
}
/** Top-down print that reads the right way up from the front, even when the part is turned by `yaw` about y. */
function printUV<T extends THREE.BufferGeometry>(geo: T, size: number, yaw = 0): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); uv.setXY(i, (x * c + z * s) / size + 0.5, 0.5 + (x * s - z * c) / size); }
  uv.needsUpdate = true;
  return geo;
}
/** Point an object's +y (or +z) axis along a direction. */
function aim(o: THREE.Object3D, from: THREE.Vector3, x: number, y: number, z: number) { o.quaternion.setFromUnitVectors(from, V3(x, y, z).normalize()); return o; }
const water = () => jelly("prankWater", 0x45c8ff, 0.62);
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, n = 5, inner = 0.45) {
  c.beginPath();
  for (let i = 0; i <= n * 2; i++) { const rr = i % 2 ? r * inner : r, a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}

// ----- whoopee cushion -----
/** Printed rubber: mottled base (optionally a two-tone sunburst), a ring near the seam, the word across the middle, stars round it. */
const whoopeeTex = (key: string, base: string, dark: string, ink: string, word: string, stars: number, ray?: string) => canvasTex(key, 512, 512, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  if (ray) { c.fillStyle = ray; for (let i = 0; i < 12; i++) { const a0 = (i / 12) * Math.PI * 2, a1 = a0 + Math.PI / 12; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a0) * w, h / 2 + Math.sin(a0) * w); c.lineTo(w / 2 + Math.cos(a1) * w, h / 2 + Math.sin(a1) * w); c.fill(); } }
  for (let i = 0; i < 600; i++) { c.globalAlpha = 0.06; c.fillStyle = i % 2 ? "#ffffff" : dark; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.strokeStyle = dark; c.lineWidth = 12; c.beginPath(); c.arc(w / 2, h / 2, w * 0.405, 0, 7); c.stroke();
  c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h / 2, w * 0.365, 0, 7); c.stroke();
  c.fillStyle = ink;
  for (let i = 0; i < stars; i++) { const a = (i / stars) * Math.PI * 2 + 0.3; star(c, w / 2 + Math.cos(a) * w * 0.305, h / 2 + Math.sin(a) * w * 0.305, i % 2 ? 15 : 21); }
  c.font = "900 90px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  c.lineWidth = 14; c.strokeStyle = dark; c.strokeText(word, w / 2, h * 0.38, 350); c.fillText(word, w / 2, h * 0.38, 350);
});
type Cushion = { key: string; a: number; b: number; lip: number; noz: number; yaw: number; tex: THREE.Texture; neck: number; pucker: number; eye: number; trim?: THREE.Material };
/**
 * Inflated whoopee cushion: a fat rubber lens with a welded seam flange and a flat flared nozzle sticking out to the side.
 * It rocks over onto its nozzle tip, which tips the printed face toward the viewer. Returns the tilted group and
 * helpers to place things on its top surface (`loc` turns a front-facing x/z into the group's own turned x/z).
 */
function cushion(g: G, o: Cushion) {
  const { a, b, lip } = o, s = o.noz, tipR = a - 0.05 + 0.36 * s, tipHalf = 0.073 * s;
  let tilt = 0.2, low = b;
  for (let i = 0; i < 8; i++) { low = Math.hypot(a * Math.sin(tilt), b * Math.cos(tilt)); tilt = Math.asin(Math.min(0.6, (low - tipHalf) / tipR)); }
  const t = sub(g, 0, low, 0); t.rotation.set(tilt, o.yaw, 0, "YXZ");
  const top = (rr: number) => b * Math.pow(Math.sin(Math.acos(Math.min(1, rr))), 0.85);
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), loc = (x: number, z: number) => [x * cy - z * sy, x * sy + z * cy];
  const pts: THREE.Vector2[] = [], N = 14, e = 0.1;
  for (let i = 0; i <= N; i++) { const u = Math.PI / 2 - (i / N) * (Math.PI / 2 - e); pts.push(new THREE.Vector2(Math.max(1e-4, a * Math.cos(u)), -b * Math.pow(Math.sin(u), 0.85))); }
  pts.push(new THREE.Vector2(a + lip, -0.007), new THREE.Vector2(a + lip + 0.01, 0), new THREE.Vector2(a + lip, 0.007));
  for (let i = 0; i <= N; i++) { const u = e + (i / N) * (Math.PI / 2 - e); pts.push(new THREE.Vector2(Math.max(1e-4, a * Math.cos(u)), b * Math.pow(Math.sin(u), 0.85))); }
  const geo = new THREE.LatheGeometry(pts, 72), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { // the seam puckers a little all the way round
    const x = pos.getX(i), z = pos.getZ(i), k = Math.pow(Math.hypot(x, z) / (a + lip), 6);
    pos.setY(i, pos.getY(i) + o.pucker * k * Math.sin(11 * Math.atan2(z, x) + 1));
  }
  geo.computeVertexNormals();
  add(t, printUV(geo, 2 * (a + lip) * 1.02, o.yaw), M(o.key, { map: o.tex, roughness: 0.72, envMapIntensity: 0.45 }));
  // nozzle: flat neck, two ribs, flared lip with a dark mouth
  const neck = M(o.key + "Neck", { color: o.neck, roughness: 0.72, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const prof = [[0.095, 0], [0.08, 0.1], [0.072, 0.2], [0.085, 0.265], [0.12, 0.32], [0.14, 0.345], [0.146, 0.36], [0.136, 0.37], [0.112, 0.362], [0.09, 0.335]];
  const ng = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * s, y * s)), 28); ng.rotateX(Math.PI / 2); ng.scale(1, 0.5, 1);
  add(t, ng, neck, 0, 0, a - 0.05);
  for (const d of [0.11, 0.19]) add(t, new THREE.TorusGeometry(0.079 * s, 0.013 * s, 8, 24), neck, 0, 0, a - 0.05 + d * s).scale.y = 0.5;
  if (o.trim) add(t, new THREE.TorusGeometry(0.143 * s, 0.016 * s, 8, 28), o.trim, 0, 0, a - 0.05 + 0.362 * s).scale.y = 0.5;
  add(t, new THREE.CircleGeometry(0.1 * s, 24), mat("prankDarkMouth", 0x3a0a14, 0.9), 0, 0, a - 0.05 + 0.34 * s).scale.y = 0.5;
  // eyes on the shoulder that faces the viewer
  const gap = o.eye * 1.25, spots = [-1, 1].map((sd) => {
    const [x, z] = loc(sd * gap, 0.66 * a), y = top(Math.hypot(x, z) / a);
    const n = V3(x / (a * a), y / (b * b), z / (a * a)).normalize().applyEuler(t.rotation).lerp(FRONT, 0.3).normalize().applyQuaternion(t.quaternion.clone().invert()); // back into t's own frame
    return [x, y, z, n.x, n.y, n.z];
  });
  eyesAt(t, o.eye, spots);
  return { t, top, loc };
}

export const prank: Record<string, Builder> = {
  // Classic red whoopee cushion, blown up and ready: printed face, puckered seam, flared nozzle.
  whoopee(g) {
    cushion(sub(g, -0.05, 0, 0), { key: "prankWhoopee", a: 0.4, b: 0.19, lip: 0.04, noz: 0.85, yaw: 0.95, neck: 0xa50d28, pucker: 0.008, eye: 0.07,
      tex: whoopeeTex("prankWhoopeeTex", "#c8102f", "#6e0519", "#ffe29a", "WHOOPEE", 8) });
  },
  // Rubber chicken flopped on its back: skinny neck craned up, red comb and wattle, beak wide open, legs sticking out.
  rubberchicken(g) {
    const c = sub(g); c.scale.setScalar(0.9);
    const skin = M("prankChickSkin", { map: dustTex("prankChickTex", "#e8a81c", ["#f7cf5a", "#c98810", "#f0bc3a"], 1100), roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4, envMapIntensity: 0.5 }, Phys);
    const red = gloss("prankChickRed", 0xe02626, 0.35, { clearcoat: 0.5 });
    const beak = gloss("prankChickBeak", 0xff8414, 0.35, { clearcoat: 0.5 });
    const spine = curve([[0.42, 0.16, 0], [0.22, 0.2, 0], [0.0, 0.2, 0], [-0.2, 0.25, 0], [-0.33, 0.42, 0], [-0.39, 0.62, 0], [-0.42, 0.82, 0]]);
    add(c, taperTube(spine, keys([[0, 0.035], [0.1, 0.12], [0.3, 0.2], [0.48, 0.175], [0.64, 0.09], [0.8, 0.068], [0.92, 0.08], [1, 0.08]]), 48, 18), skin);
    S(c, 0.036, skin, 0.42, 0.16, 0, 1, 1, 1, 12, 10);
    S(c, 0.125, skin, -0.43, 0.83, 0, 1.08, 1, 0.95, 24, 18);
    for (const s of [-1, 1]) {
      S(c, 0.14, skin, 0.02, 0.25, s * 0.17, 1.25, 0.62, 0.42, 18, 12).rotation.z = 0.2;             // moulded wing
      S(c, 0.1, skin, 0.25, 0.15, s * 0.1, 1.35, 0.9, 0.9, 16, 12);                                   // drumstick
      add(c, new THREE.TubeGeometry(curve([[0.28, 0.13, s * 0.1], [0.44, 0.07, s * 0.12], [0.58, 0.04, s * 0.13]]), 10, 0.03, 8), beak);
      for (const k of [-1, 0, 1]) { const a = k * 0.55; S(c, 0.03, beak, 0.58 + Math.cos(a) * 0.065, 0.024, s * 0.13 - Math.sin(a) * 0.065, 2.6, 0.75, 0.8, 10, 8).rotation.y = a; }
    }
    for (let i = 0; i < 3; i++) S(c, 0.052 - i * 0.004, red, -0.5 + i * 0.058, 0.955 - Math.abs(i - 0.8) * 0.02, 0, 1, 1.2, 0.5, 14, 10);  // comb
    S(c, 0.04, red, -0.53, 0.71, 0, 0.7, 1.45, 0.55, 12, 10);                                         // wattle
    const up = add(c, new THREE.ConeGeometry(0.062, 0.2, 16), beak, -0.625, 0.865, 0); up.rotation.z = Math.PI / 2 - 0.3; up.scale.z = 0.8;
    const lo = add(c, new THREE.ConeGeometry(0.055, 0.15, 16), beak, -0.6, 0.77, 0); lo.rotation.z = Math.PI / 2 + 0.35; lo.scale.z = 0.8;
    S(c, 0.045, mat("prankDarkMouth", 0x3a0a14, 0.9), -0.545, 0.815, 0, 1, 1, 1, 10, 8);
    eyesAt(c, 0.055, [[-0.49, 0.885, 0.095, -0.2, 0.3, 0.93], [-0.49, 0.885, -0.095, -0.75, 0.3, -0.59]]);
    g.rotation.y = 0.55;
  },
  // Tub of pink noise putty that will not stay in: lumps bulging over the rim, a fat tongue of goo down the side, lid leaning on it.
  noiseputty(g) {
    const tub = gloss("prankTub", 0x0a8fb0, 0.35, { envMapIntensity: 0.5 });
    lathe(g, [[0, 0], [0.27, 0], [0.285, 0.015], [0.3, 0.36], [0.325, 0.36], [0.33, 0.385], [0.325, 0.41], [0.285, 0.41], [0.28, 0.38], [0, 0.38]], tub, 48);
    const lbl = canvasTex("prankPuttyLbl", 1024, 128, (c, w, h) => {
      c.fillStyle = "#ffe14d"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff3fb4"; c.fillRect(0, 0, w, 12); c.fillRect(0, h - 12, w, 12);
      for (let i = 0; i < 12; i++) { if (i === 5 || i === 6) continue; star(c, (i + 0.5) * (w / 12), h / 2, i % 2 ? 22 : 30); }
      c.font = "900 96px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 10; c.strokeStyle = "#7a1050"; c.lineJoin = "round";
      c.strokeText("PUTTY", w / 2, h / 2 + 4); c.fillText("PUTTY", w / 2, h / 2 + 4);
    });
    C(g, 0.2975, 0.289, 0.17, M("prankPuttyLbl", { map: lbl, roughness: 0.5 }), 0, 0.135, 0, 48, 1, true).rotation.y = Math.PI;
    const goo = M("prankPutty", { color: 0xf5209e, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.4, emissive: 0xa00a60, emissiveIntensity: 0.4 }, Phys);
    add(g, blobGeo(0.275, 0.17, [[3, 0.12, 0.5], [5, 0.07, 2], [2, 0.08, 4]]), goo, 0, 0.39, 0);
    add(g, blobGeo(0.15, 0.14, [[3, 0.14, 1]]), goo, 0.06, 0.49, -0.07);
    add(g, blobGeo(0.09, 0.09, [[2, 0.15, 0]]), goo, -0.08, 0.5, 0.08);
    const dx = Math.sin(0.95), dz = Math.cos(0.95); // the goo escapes over the front-right rim
    S(g, 0.11, goo, dx * 0.29, 0.43, dz * 0.29, 1.15, 0.7, 1.15, 18, 12);
    const tongue = [[0.1, 0.5], [0.25, 0.49], [0.345, 0.43], [0.36, 0.3], [0.355, 0.15], [0.37, 0.06], [0.42, 0.035]].map(([r, y]) => [dx * r, y, dz * r]);
    add(g, taperTube(curve(tongue), keys([[0, 0.09], [0.3, 0.1], [0.55, 0.075], [0.82, 0.062], [1, 0.07]]), 32, 14), goo);
    add(g, blobGeo(0.15, 0.07, [[3, 0.15, 0], [2, 0.1, 2]]), goo, dx * 0.43, 0, dz * 0.43);
    const bubble = M("prankPuttyBubble", { color: 0xffb0e0, roughness: 0.05, transparent: true, opacity: 0.7, clearcoat: 1 }, Phys);
    for (const [x, y, z, r] of [[0.1, 0.6, 0.02, 0.04], [-0.1, 0.57, 0.12, 0.03], [-0.14, 0.52, -0.06, 0.035], [0.0, 0.53, 0.2, 0.026]]) S(g, r, bubble, x, y, z, 1, 1, 1, 12, 10);
    // the lid, pushed off and leaning on the rim
    const lidTex = canvasTex("prankPuttyLid", 256, 256, (c, w, h) => {
      c.fillStyle = "#0e93ad"; c.fillRect(0, 0, w, h); c.strokeStyle = "#7fe6f5"; c.lineWidth = 8; c.beginPath(); c.arc(w / 2, h / 2, w * 0.4, 0, 7); c.stroke();
      c.fillStyle = "#ffe14d"; star(c, w / 2, h / 2, 70);
    });
    const lg = sub(g); lg.rotation.y = Math.PI + 0.56;
    const side = gloss("prankTubLid", 0x0a8fb0, 0.35, { envMapIntensity: 0.5 });
    const lid = add(lg, new THREE.CylinderGeometry(0.335, 0.335, 0.045, 48), [side, M("prankPuttyLidTop", { map: lidTex, roughness: 0.3 }), side], 0.415, 0.3, 0);
    lid.rotation.z = -1.08;
    eyesAt(g, 0.065, [[-0.055, 0.3, 0.292, -0.15, 0, 1], [0.115, 0.3, 0.275, 0.3, 0, 0.95]]);
  },
  // Wind-up chattering teeth: two red gum arches full of big white teeth, mouth open, yellow walking feet, gold key.
  chatterteeth(g) {
    const m = sub(g, -0.16, 0, -0.08); m.rotation.y = -0.22;
    const gum = gloss("prankGum", 0xe8324f, 0.3, { clearcoat: 0.6 });
    const inner = mat("prankGumInner", 0x8f1430, 0.6);
    const tooth = gloss("prankTooth", 0xfff8ea, 0.18, { emissive: 0x554f44, emissiveIntensity: 0.35 });
    const R = 0.29, T = 0.095;
    const jaw = (grp: G, dir: number) => {
      const arc = new THREE.TorusGeometry(R, T, 12, 30, Math.PI); arc.rotateX(Math.PI / 2); arc.scale(1, 1.15, 1);
      add(grp, arc, gum);
      for (const s of [-1, 1]) { const arm = add(grp, new THREE.CapsuleGeometry(T, 0.24, 6, 14), gum, s * R, 0, -0.12); arm.rotation.x = Math.PI / 2; arm.scale.z = 1.15; }
      add(grp, new THREE.CylinderGeometry(R, R, 0.05, 28, 1, false, -Math.PI / 2, Math.PI), inner, 0, -dir * 0.03, 0);
      B(grp, 2 * R, 0.05, 0.3, inner, 0, -dir * 0.03, -0.15);
      for (let i = 0; i < 8; i++) {
        const u = ((12 + i * (156 / 7)) * Math.PI) / 180, big = i === 3 || i === 4 ? 1.12 : 1;
        RB(grp, 0.105, 0.2 * big, 0.08, 0.03, tooth, Math.cos(u) * R, dir * (0.04 + 0.1 * big), Math.sin(u) * R, 2).rotation.y = Math.PI / 2 - u;
      }
      for (const s of [-1, 1]) for (const z of [-0.09, -0.21]) RB(grp, 0.085, 0.17, 0.11, 0.03, tooth, s * R, dir * 0.125, z, 2);
    };
    jaw(sub(m, 0, 0.17, 0), 1);
    const hinge = sub(m, 0, 0.435, -0.3); hinge.rotation.x = -0.32;
    const upper = sub(hinge, 0, 0.265, 0.3); jaw(upper, -1);
    RB(m, 0.34, 0.34, 0.14, 0.04, inner, 0, 0.42, -0.27, 2);                                           // clockwork block at the back
    const shoe = gloss("prankShoe", 0xffc21a, 0.3);
    for (const s of [-1, 1]) { RB(m, 0.2, 0.09, 0.4, 0.045, shoe, s * 0.17, 0.045, 0.2, 3); S(m, 0.105, shoe, s * 0.17, 0.05, 0.4, 1, 0.6, 1, 16, 10); }
    const key = gold("prankKey");
    C(m, 0.022, 0.022, 0.3, key, 0.44, 0.42, -0.27, 12).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(m, new THREE.TorusGeometry(0.065, 0.02, 8, 20), key, 0.64, 0.42 + s * 0.07, -0.27);
    eyesAt(upper, 0.08, [[-0.11, 0, 0.37, -0.28, 0.1, 0.95], [0.11, 0, 0.37, 0.28, 0.1, 0.95]]); // front of the upper gum, in its own frame
  },
  // Joke "nuts" can with the lid knocked off and a striped spring snake leaping out of it.
  snakecan(g) {
    const cx = -0.08, cz = -0.2;
    const lbl = canvasTex("prankCanLbl", 1024, 256, (c, w, h) => {
      c.fillStyle = "#ffcf2e"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#d8262c"; c.fillRect(0, 0, w, h * 0.17); c.fillRect(0, h * 0.83, w, h * 0.17);
      c.fillStyle = "#fff4c2"; for (let x = 16; x < w; x += 32) { c.beginPath(); c.arc(x, h * 0.085, 7, 0, 7); c.fill(); c.beginPath(); c.arc(x, h * 0.915, 7, 0, 7); c.fill(); }
      for (let i = 0; i < 10; i++) { // peanuts round the back and sides
        if (i > 2 && i < 7) continue;
        const x = (i + 0.5) * (w / 10), y = h * (0.42 + (i % 2) * 0.16);
        c.save(); c.translate(x, y); c.rotate(i * 1.3); c.fillStyle = "#c98a3c"; c.strokeStyle = "#8a5a1e"; c.lineWidth = 3;
        for (const d of [-14, 14]) { c.beginPath(); c.arc(d, 0, 17, 0, 7); c.fill(); c.stroke(); }
        c.fillRect(-10, -9, 20, 18); c.restore();
      }
      c.font = "900 112px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
      c.lineWidth = 12; c.strokeStyle = "#fff4c2"; c.strokeText("NUTS", w / 2, h * 0.52); c.fillStyle = "#d8262c"; c.fillText("NUTS", w / 2, h * 0.52);
    });
    const tin = silver("prankTin"), dark = mat("prankCanInside", 0x2a2a30, 0.8);
    add(g, new THREE.CylinderGeometry(0.27, 0.27, 0.5, 48), [M("prankCanSide", { map: lbl, roughness: 0.35, metalness: 0.25 }), dark, tin], cx, 0.25, cz).rotation.y = Math.PI;
    for (const y of [0.014, 0.488]) add(g, new THREE.TorusGeometry(0.27, 0.016, 8, 48), tin, cx, y, cz).rotation.x = Math.PI / 2;
    // the lid, leaning against the can
    const lg = sub(g, cx, 0, cz); lg.rotation.y = Math.PI - 0.35;   // left-back, clear of the NUTS label
    const lid = add(lg, new THREE.CylinderGeometry(0.275, 0.275, 0.03, 40), tin, 0.412, 0.245, 0); lid.rotation.z = -Math.PI / 3;
    add(lid, new THREE.TorusGeometry(0.262, 0.016, 8, 40), tin, 0, 0.012, 0).rotation.x = Math.PI / 2;
    // spring snake: ridged cloth-covered coil
    const skin = canvasTex("prankSnakeTex", 512, 64, (c, w, h) => {
      c.fillStyle = "#2fc23c"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        const x = (i / 24) * w; c.fillStyle = "#178a28"; c.fillRect(x - 3, 0, 6, h);
        c.fillStyle = i % 2 ? "#ffe23a" : "#ff7a1a";
        for (const y of [h * 0.25, h * 0.75]) { c.beginPath(); c.moveTo(x + w / 48, y - 11); c.lineTo(x + w / 48 + 6, y); c.lineTo(x + w / 48, y + 11); c.lineTo(x + w / 48 - 6, y); c.fill(); }
      }
    });
    const cloth = M("prankSnake", { map: skin, roughness: 0.6, sheen: 0.5, sheenColor: 0xd8ffd0 }, Phys);
    const path = [[0, 0.3, 0], [0.02, 0.55, 0], [-0.07, 0.75, 0.02], [-0.02, 0.94, 0.06], [0.16, 1.05, 0.12], [0.31, 0.98, 0.22], [0.37, 0.85, 0.34]].map(([x, y, z]) => [x + cx, y, z + cz]);
    add(g, taperTube(curve(path), (t) => 0.105 * (1 + 0.09 * Math.sin(t * Math.PI * 2 * 24 + Math.PI)), 192, 12), cloth);
    const end = path[path.length - 1], head = aim(sub(g, end[0], end[1], end[2]), FRONT, 0.2, -0.45, 0.87);
    S(head, 0.145, gloss("prankSnakeHead", 0x2fc23c, 0.4, { clearcoat: 0.4 }), 0, 0, 0.07, 1, 0.82, 1.2, 24, 16);
    const tongue = mat("prankSnakeTongue", 0xe8202a, 0.5);
    B(head, 0.035, 0.01, 0.16, tongue, 0, -0.03, 0.29);
    for (const s of [-1, 1]) B(head, 0.02, 0.01, 0.075, tongue, s * 0.02, -0.03, 0.39).rotation.y = s * 0.45;
    eyesAt(head, 0.06, [[-0.075, 0.095, 0.12, -0.3, 0.5, 0.8], [0.075, 0.095, 0.12, 0.3, 0.5, 0.8]]);
  },
  // Four fat water balloons, heavy and sagging, knots pointing every which way, dripping on the plate.
  waterballoon(g) {
    const balloonGeo = (r: number) => { // body is a sphere round the origin, the neck and knot stick out along +y
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 22; i++) { const a = -Math.PI / 2 + (i / 22) * Math.PI * 0.8; pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.cos(a)), r * Math.sin(a) * (a > 0 ? 1.12 : 1))); }
      for (const [x, y] of [[0.42, 1.12], [0.26, 1.27], [0.15, 1.38], [0.105, 1.46], [0.1, 1.5], [0.15, 1.53], [0.165, 1.58], [0.12, 1.62], [0.085, 1.64], [0.1, 1.68], [0.17, 1.76], [0.19, 1.8], [0.15, 1.8], [0, 1.77]]) pts.push(new THREE.Vector2(x * r, y * r));
      return new THREE.LatheGeometry(pts, 36);
    };
    const one = (col: number, r: number, x: number, z: number, sag: number, kx: number, ky: number, kz: number) => {
      const s = sub(g, x, r * sag, z); s.scale.set(1.07, sag, 1.07);
      const m = M("prankBalloon" + col, { color: col, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 0.4, emissive: col, emissiveIntensity: 0.12 }, Phys);
      aim(add(s, balloonGeo(r), m), UP, kx, ky, kz);
    };
    one(0x1466e8, 0.31, 0.02, -0.29, 0.9, -0.12, 1, 0.1);     // big blue one standing at the back
    one(0xf0207a, 0.24, -0.3, 0.15, 0.84, -0.45, 0.1, 0.9);   // pink, knot toward the front left
    one(0xf5aa00, 0.22, 0.32, 0.15, 0.84, 0.55, 0.12, 0.83);  // yellow
    one(0x1fae3e, 0.16, 0.03, 0.4, 0.86, 0.95, 0.15, 0.3);    // little green one in front
    const w = water();
    add(g, blobGeo(0.2, 0.02, [[3, 0.2, 0], [2, 0.12, 2]]), w, 0.36, 0, 0.42);
    add(g, blobGeo(0.12, 0.016, [[3, 0.2, 1]]), w, -0.3, 0, 0.47);
    for (const [x, z, r] of [[0.5, 0.46, 0.03], [-0.12, 0.54, 0.025], [0.2, 0.57, 0.02], [-0.46, 0.4, 0.022]]) S(g, r, w, x, r * 0.5, z, 1, 0.6, 1, 10, 8);
    for (const [dx, dy, dz, r] of [[-0.55, 0.45, 0.7, 0.028], [0.6, 0.2, 0.77, 0.022], [0.3, 0.75, 0.59, 0.02]]) S(g, r, w, 0.02 + dx * 0.335, 0.279 + dy * 0.282, -0.29 + dz * 0.335, 1, 1.25, 0.6, 10, 8);
    eyesAt(g, 0.075, [[-0.08, 0.43, -0.02, -0.25, 0.4, 0.88], [0.12, 0.43, -0.02, 0.25, 0.4, 0.88]]);
  },
  // Clown's squirt flower: big orange daisy with a nozzle in the middle spitting an arc of water, tube running to a rubber squeeze bulb.
  squirtflower(g) {
    const tilt = 0.4, fx = -0.08, fy = 0.43, fz = -0.02, F = sub(g, fx, fy, fz); F.rotation.x = -tilt;
    const petal = M("prankPetal", { map: canvasTex("prankPetalGrad", 8, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, "#8f0c04"); gr.addColorStop(0.45, "#e02a0a"); gr.addColorStop(1, "#ff5a0a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    }), roughness: 0.7, envMapIntensity: 0.45 });
    const N = 10;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + 0.15, len = 1.5 + (k % 3) * 0.05;
      const p = S(F, 0.13, petal, Math.cos(a) * 0.25, Math.sin(a) * 0.25, (k % 2) * 0.03 - 0.015, 1, len, 0.3, 20, 14);
      p.rotation.set(0, 0, a - Math.PI / 2 + (k % 2 ? 0.06 : -0.04));
    }
    const leaf = mat("prankLeaf", 0x2f9a34, 0.5);
    for (const a of [3.6, 0.3]) S(F, 0.12, leaf, Math.cos(a) * 0.33, Math.sin(a) * 0.33, -0.045, 1.5, 0.5, 0.14, 16, 10).rotation.z = a;
    S(F, 0.17, M("prankFlowerEye", { map: dustTex("prankFlowerDots", "#ffcc14", ["#e08a06", "#fff1a0", "#f2b414"], 1500), roughness: 0.6 }), 0, 0, 0.05, 1, 1, 0.5, 28, 18);
    C(F, 0.026, 0.036, 0.045, silver("prankNozzle"), 0, -0.12, 0.115, 14).rotation.x = Math.PI / 2;
    C(F, 0.12, 0.05, 0.1, leaf, 0, 0, -0.06, 20).rotation.x = Math.PI / 2;                              // green cup behind the petals
    eyesAt(F, 0.06, [[-0.07, 0.075, 0.125, -0.1, 0.38, 0.92], [0.07, 0.075, 0.125, 0.1, 0.38, 0.92]]);
    const back = [fx, fy - 0.08 * Math.sin(tilt), fz - 0.08 * Math.cos(tilt)];
    add(g, new THREE.TubeGeometry(curve([back, [fx - 0.02, 0.2, fz - 0.25], [fx, 0.035, fz - 0.38], [fx + 0.06, 0.026, fz - 0.45]]), 20, 0.026, 8), leaf); // stem it leans on
    // rubber squeeze bulb beside it, neck up, hose running in behind the petals
    const bulb = gloss("prankBulb", 0x2a6cf0, 0.35, { clearcoat: 0.5 });
    const bp: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) { const a = -Math.PI / 2 + (i / 18) * Math.PI * 0.82; bp.push(new THREE.Vector2(Math.max(1e-4, 0.165 * Math.cos(a)), 0.165 * Math.sin(a))); }
    for (const [x, y] of [[0.075, 0.2], [0.05, 0.24], [0.048, 0.3], [0.062, 0.305], [0.062, 0.33], [0, 0.33]]) bp.push(new THREE.Vector2(x, y));
    const bx = 0.43, bz = 0.16, nd = V3(0.12, 0.85, -0.35).normalize();
    aim(add(g, new THREE.LatheGeometry(bp, 28), bulb, bx, 0.165, bz), UP, nd.x, nd.y, nd.z);
    const tip = [bx + nd.x * 0.32, 0.165 + nd.y * 0.32, bz + nd.z * 0.32];
    add(g, new THREE.TubeGeometry(curve([tip, [tip[0] + nd.x * 0.14, tip[1] + nd.y * 0.14, tip[2] + nd.z * 0.14], [0.38, 0.74, -0.14], [0.12, 0.62, -0.2], back]), 40, 0.022, 8), mat("prankHose", 0x2b303c, 0.4));
    // the squirt: one arc of water from the nozzle down to a splash on the plate
    const w = water(), nz = [fx, fy - 0.12 * Math.cos(tilt) + 0.12 * Math.sin(tilt), fz + 0.12 * Math.sin(tilt) + 0.12 * Math.cos(tilt)];
    add(g, taperTube(curve([nz, [-0.22, 0.46, 0.30], [-0.33, 0.42, 0.42], [-0.40, 0.22, 0.49], [-0.42, 0.02, 0.52]]), keys([[0, 0.016], [0.5, 0.03], [1, 0.024]]), 32, 10), w);
    add(g, blobGeo(0.11, 0.022, [[3, 0.2, 0], [5, 0.1, 1]]), w, -0.42, 0, 0.52);
    for (const [x, z, r] of [[-0.5, 0.6, 0.022], [-0.3, 0.6, 0.018], [-0.5, 0.42, 0.016]]) S(g, r, w, x, r * 0.5, z, 1, 0.6, 1, 10, 8);
  },
  // Joke-shop rubber poop: a glossy chocolate-brown cartoon swirl with a curl on top and a friendly smile.
  rubberpoop(g) {
    const turns = 3.25, rise = keys([[0, 0.19], [0.5, 0.19], [1.5, 0.46], [2.5, 0.64], [3.25, 0.83]]);
    class Coil extends THREE.Curve<THREE.Vector3> {
      constructor() { super(); }
      getPoint(t: number, target = new THREE.Vector3()) {
        const n = t * turns, a = n * Math.PI * 2;
        const rc = n < 0.9 ? 0.3 : 0.3 * Math.pow(Math.max(0, 1 - (n - 0.9) / (turns - 0.9)), 0.9);
        return target.set(Math.sin(a) * rc, rise(n), -Math.cos(a) * rc); // starts at the back, so every tier is level at the front
      }
    }
    const rubber = M("prankPoop", { color: 0x8a5224, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.55, emissive: 0x2e1505, emissiveIntensity: 0.5 }, Phys);
    add(g, taperTube(new Coil(), keys([[0, 0.19], [0.3, 0.19], [0.667, 0.16], [0.93, 0.105], [0.985, 0.05], [1, 0.012]]), 220, 16), rubber);
    S(g, 0.19, rubber, 0, 0.19, -0.3, 1, 1, 1, 20, 14);
    const smile = add(g, new THREE.TorusGeometry(0.08, 0.014, 8, 20, Math.PI * 0.9), mat("prankPoopSmile", 0x3a1e0a, 0.5), 0, 0.3, 0.462);
    smile.rotation.set(-0.34, 0, Math.PI + 0.157);
    eyesAt(g, 0.075, [[-0.09, 0.5, 0.375, -0.2, 0.15, 0.97], [0.09, 0.5, 0.375, 0.2, 0.15, 0.97]]);
  },
  // Stink bomb: a corked glass vial of bright green stink with a warning label, a whiff already leaking out, two spare ampoules.
  stinkbomb(g) {
    const glass = glassShell("prankVialGlass", 0xb8f5c8, 0.26, { emissiveIntensity: 0.03, envMapIntensity: 0.6 });
    const liquid = M("prankStinkLiquid", { color: 0x52c400, roughness: 0.5, envMapIntensity: 0.4, emissive: 0x2f9000, emissiveIntensity: 0.6 });
    const v = sub(g); v.scale.setScalar(0.9);
    lathe(v, [[0, 0.02], [0.19, 0.02], [0.228, 0.045], [0.233, 0.09], [0.233, 0.555], [0, 0.555]], liquid, 40);
    for (const [x, y, z, r] of [[0.12, 0.2, 0.19, 0.022], [-0.15, 0.43, 0.165, 0.018], [0.05, 0.4, 0.222, 0.014], [-0.2, 0.16, 0.1, 0.02]]) S(v, r, mat("prankStinkBubble", 0xdcff8a, 0.2, 0, { emissive: 0x8fdc1e, emissiveIntensity: 0.5 }), x, y, z, 1, 1, 1, 10, 8);
    const lbl = canvasTex("prankStinkLbl", 512, 256, (c, w, h) => {
      c.fillStyle = "#fff3cf"; c.fillRect(0, 0, w, h); c.strokeStyle = "#3d8a1a"; c.lineWidth = 14; c.strokeRect(12, 12, w - 24, h - 24);
      c.fillStyle = "#2c6b12"; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "900 104px sans-serif"; c.fillText("STINK", w / 2, h * 0.4); c.font = "900 70px sans-serif"; c.fillText("BOMB", w / 2, h * 0.76);
      c.lineWidth = 7; c.lineCap = "round"; c.strokeStyle = "#6fbf1c";
      for (const x0 of [56, 92, 420, 456]) { c.beginPath(); for (let y = 150; y <= 226; y += 6) c.lineTo(x0 + Math.sin(y * 0.16) * 9, y); c.stroke(); }
    });
    add(v, new THREE.CylinderGeometry(0.254, 0.254, 0.26, 32, 1, true, -1.15, 2.3), M("prankStinkLbl", { map: lbl, roughness: 0.6 }), 0, 0.23, 0);
    lathe(v, [[0, 0], [0.2, 0], [0.24, 0.025], [0.25, 0.08], [0.25, 0.57], [0.235, 0.63], [0.16, 0.69], [0.1, 0.72], [0.095, 0.8], [0.115, 0.82], [0.115, 0.85], [0.09, 0.85]], glass, 40);
    const corkTex = dustTex("prankCorkTex", "#c98f4e", ["#a56a2c", "#e0b074", "#8a5622"], 900);
    lathe(v, [[0, 0.78], [0.088, 0.78], [0.108, 0.94], [0.095, 0.96], [0, 0.96]], M("prankCork", { map: corkTex, roughness: 0.9 }), 24);
    // the whiff that is already leaking past the cork: a little green cloud and two wavy stink lines
    const puff = M("prankStinkPuff", { color: 0xa4e62a, roughness: 1, emissive: 0x5c9a08, emissiveIntensity: 0.6 });
    for (const [x, y, z, r] of [[0, 1.0, 0, 0.085], [0.085, 1.04, 0.015, 0.068], [-0.075, 1.05, -0.01, 0.062], [0.01, 1.1, 0, 0.055]]) S(v, r, puff, x, y, z, 1, 1, 1, 16, 12);
    for (const [x0, ph] of [[-0.085, 0], [0.095, 2]]) {
      const pts: number[][] = []; for (let i = 0; i <= 6; i++) pts.push([x0 + Math.sin(i * 1.7 + ph) * 0.035, 1.07 + i * 0.042, 0]);
      add(v, taperTube(curve(pts), keys([[0, 0.022], [0.5, 0.02], [1, 0.006]]), 24, 8), puff);
    }
    const ampoule = (x: number, z: number, turn: number, k: number) => { // sealed glass ampoule lying on its side
      const s = sub(g, x, 0.065 * k, z); s.rotation.set(0, turn, Math.PI / 2, "YXZ"); s.scale.setScalar(k);
      const prof = [[0, -0.22], [0.02, -0.2], [0.03, -0.17], [0.06, -0.13], [0.065, -0.09], [0.065, 0.09], [0.06, 0.13], [0.03, 0.17], [0.02, 0.2], [0, 0.22]];
      add(s, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * 0.8, y * 0.8)), 20), liquid);
      add(s, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20), glass);
    };
    ampoule(-0.38, 0.2, 0.6, 1); ampoule(0.4, 0.12, -0.9, 0.9);
    eyesAt(v, 0.07, [[-0.085, 0.47, 0.236, -0.3, 0, 0.95], [0.085, 0.47, 0.236, 0.3, 0, 0.95]]);
  },
  // Finale: a monster whoopee cushion pumped up fit to burst, violet with gold stars, a huge trumpet nozzle and a repair patch.
  giantwhoopee(g) {
    const a = 0.56, b = 0.42;
    const { t, top, loc } = cushion(g, { key: "prankGiant", a, b, lip: 0.045, noz: 0.95, yaw: 0.9, neck: 0x4a18b8, pucker: 0.016, eye: 0.11, trim: gold("prankGiantTrim"),
      tex: whoopeeTex("prankGiantTex", "#6a2ae0", "#2a0c78", "#ffd62e", "WHOOPEE", 12, "#8a4cff") });
    const [px, pz] = loc(-0.37, 0.2), py = top(Math.hypot(px, pz) / a), tape = mat("prankPatch", 0xffd9a0, 0.8);
    for (const r of [0.6, -0.6]) { // sticking-plaster cross over an old puncture
      const p = aim(RB(t, 0.25, 0.02, 0.075, 0.01, tape, px, py, pz, 2), UP, px / (a * a), py / (b * b), pz / (a * a)); p.rotateY(r);
    }
  },
};
