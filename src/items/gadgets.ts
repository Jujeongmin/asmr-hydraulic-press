// Zone 14: Gadgets. Screens crack, plastic cases snap, the laptop and the tin robot fold.
import {
  THREE, RoundedBoxGeometry, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, silver, gold, glassShell, flute, pillowCyl, eyesAt, canvasTex,
  type Builder, type G,
} from "./kit";

const PI = Math.PI;
type Ctx = CanvasRenderingContext2D;

// ---------- local helpers ----------
/** Rounded-rectangle slab (phone, lid, bezel): w x h in XY, thickness d in Z, centred, with softened edges. */
function slab(w: number, h: number, d: number, r: number, bevel = Math.min(0.012, d * 0.3)) {
  const b = bevel, x = w / 2 - b, y = h / 2 - b, q = Math.max(0.001, Math.min(r - b, x, y));
  const s = new THREE.Shape();
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -PI / 2, 0, false);
  s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, PI / 2, false);
  s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, PI / 2, PI, false);
  s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, PI, PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 8 });
  geo.translate(0, 0, -(d - 2 * b) / 2);
  return geo;
}
/** Flat picture stuck on a surface (faces +z). */
function panel(g: G, w: number, h: number, m: THREE.Material, x: number, y: number, z: number) {
  const p = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z); p.castShadow = false; return p;
}
/** A display that is switched on: lit by its own picture so it stays bright under the press. */
const screenMat = (key: string, tex: THREE.Texture, glow = 0.55) =>
  M(key, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }, Phys);
/** Eye spots given in the space of a part `p` of the model: [x, y, z, nx, ny, nz] (kit.eyesAt wants the model's own space). */
function eyesOn(g: G, p: G, r: number, pts: number[][]) {
  g.updateMatrixWorld(true);
  const m = new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(p.matrixWorld);
  eyesAt(g, r, pts.map(([x, y, z, nx, ny, nz]) => {
    const q = V3(x, y, z).applyMatrix4(m), n = V3(nx, ny, nz).transformDirection(m);
    return [q.x, q.y, q.z, n.x, n.y, n.z];
  }));
}
function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const blackGlass = () => gloss("gadgetsBlackGlass", 0x0b0c12, 0.08);
const darkRubber = () => mat("gadgetsDarkRubber", 0x2b2d36, 0.85);
const ICONS = ["#ff5a5f", "#ffb400", "#2ecc71", "#27a4ff", "#b05cff", "#ff7ad1", "#19d3c5", "#ff8a3d"];

// ---------- pictures ----------
const phoneTex = () => canvasTex("gadgetsPhoneScreen", 256, 512, (c, w, h) => {
  c.fillStyle = "#05060a"; c.fillRect(0, 0, w, h);
  c.save(); rrect(c, 3, 3, w - 6, h - 6, 34); c.clip();
  const gr = c.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, "#2a35e0"); gr.addColorStop(0.5, "#b52fd0"); gr.addColorStop(1, "#ff7a2a");
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(70,225,255,0.4)"; c.beginPath(); c.arc(40, 190, 120, 0, 7); c.fill();
  c.fillStyle = "rgba(255,225,90,0.32)"; c.beginPath(); c.arc(230, 300, 110, 0, 7); c.fill();
  c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = "bold 64px sans-serif"; c.fillText("10:30", w / 2, 88);
  c.font = "bold 19px sans-serif"; c.fillText("FRI 27", w / 2, 132);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
    const x = 20 + k * 57, y = 300 + r * 58;
    if (r === 2 && k === 0) { c.fillStyle = "rgba(255,255,255,0.28)"; rrect(c, 10, y - 8, w - 20, 62, 20); c.fill(); } // dock
    c.fillStyle = ICONS[(r * 5 + k * 3) % ICONS.length]; rrect(c, x, y, 44, 44, 12); c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)"; c.beginPath(); c.arc(x + 22, y + 22, 9, 0, 7); c.fill();
  }
  c.restore();
  c.fillStyle = "#05060a"; c.beginPath(); c.arc(w / 2, 26, 8, 0, 7); c.fill(); // camera hole
});
const watchTex = () => canvasTex("gadgetsWatchScreen", 256, 300, (c, w, h) => {
  c.fillStyle = "#05060a"; c.fillRect(0, 0, w, h);
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillStyle = "#ff9a3d"; c.font = "bold 22px sans-serif"; c.fillText("FRI 27", w / 2, 34);
  c.fillStyle = "#d6ff3d"; c.font = "bold 70px sans-serif"; c.fillText("10:09", w / 2, 204);
  ["#ff3b5c", "#3dff8a", "#3dc8ff"].forEach((col, i) => { // three little activity dials
    const x = 68 + i * 60, y = 266;
    c.lineWidth = 8; c.lineCap = "round";
    c.strokeStyle = "rgba(255,255,255,0.16)"; c.beginPath(); c.arc(x, y, 16, 0, 7); c.stroke();
    c.strokeStyle = col; c.beginPath(); c.arc(x, y, 16, -PI / 2, -PI / 2 + 2.6 + i * 1.2); c.stroke();
  });
});
const laptopTex = () => canvasTex("gadgetsLaptopScreen", 512, 320, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1b2fd8"); sky.addColorStop(0.55, "#8a3df0"); sky.addColorStop(0.85, "#ff6fa8"); sky.addColorStop(1, "#ffb05a");
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffe45a"; c.beginPath(); c.arc(428, 96, 36, 0, 7); c.fill();                       // sun
  const hill = (col: string, pts: number[][]) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (const [x, y] of pts) c.lineTo(x, y); c.lineTo(w, h); c.fill(); };
  hill("#5a2bb8", [[0, 230], [90, 178], [170, 226], [280, 160], [390, 232], [470, 190], [512, 214]]);
  hill("#2a1670", [[0, 262], [120, 222], [230, 264], [340, 226], [440, 266], [512, 240]]);
  c.fillStyle = "rgba(255,255,255,0.92)"; rrect(c, 22, 44, 112, 122, 10); c.fill();                  // a little window
  c.fillStyle = "#ff5a5f"; c.fillRect(22, 44, 112, 16);
  ["#27a4ff", "#2ecc71", "#ffb400", "#b05cff"].forEach((col, i) => { c.fillStyle = col; rrect(c, 34, 72 + i * 22, 44 + ((i * 37) % 44), 12, 5); c.fill(); });
  c.fillStyle = "rgba(10,12,30,0.55)"; c.fillRect(0, 0, w, 16);                                       // menu bar
  c.fillStyle = "rgba(255,255,255,0.3)"; rrect(c, 126, 268, 260, 44, 14); c.fill();                   // dock
  for (let i = 0; i < 6; i++) { c.fillStyle = ICONS[i]; rrect(c, 138 + i * 41, 275, 30, 30, 8); c.fill(); }
});
const keysTex = () => canvasTex("gadgetsLaptopKeys", 512, 192, (c, w, h) => {
  c.fillStyle = "#262933"; c.fillRect(0, 0, w, h);
  for (let r = 0; r < 5; r++) for (let k = 0; k < 14; k++) {
    if (r === 4 && k > 3 && k < 10) continue;
    c.fillStyle = "#0f1116"; rrect(c, 8 + k * 35.6, 8 + r * 36, 30, 30, 6); c.fill();
    c.fillStyle = "rgba(255,255,255,0.75)"; c.fillRect(8 + k * 35.6 + 12, 8 + r * 36 + 11, 6, 7);  // legend
  }
  c.fillStyle = "#0f1116"; rrect(c, 8 + 4 * 35.6, 152, 6 * 35.6 - 6, 30, 6); c.fill();               // space bar
});
const lensGlassTex = () => canvasTex("gadgetsLensGlass", 256, 256, (c, w) => {
  const m = w / 2, gr = c.createRadialGradient(m, m, 4, m, m, m);
  gr.addColorStop(0, "#020308"); gr.addColorStop(0.3, "#10206a"); gr.addColorStop(0.55, "#5a24c8"); gr.addColorStop(0.78, "#0f6f9a"); gr.addColorStop(1, "#04050a");
  c.fillStyle = gr; c.fillRect(0, 0, w, w);
  c.lineCap = "round";
  for (const r of [34, 62, 100]) { c.strokeStyle = "rgba(255,255,255,0.1)"; c.lineWidth = 2; c.beginPath(); c.arc(m, m, r, 0, 7); c.stroke(); }
  c.strokeStyle = "rgba(110,255,200,0.6)"; c.lineWidth = 12; c.beginPath(); c.arc(m, m, 92, 2.3, 3.2); c.stroke();
  c.strokeStyle = "rgba(255,120,230,0.55)"; c.lineWidth = 10; c.beginPath(); c.arc(m, m, 70, 0.4, 1.3); c.stroke();
  c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.ellipse(84, 190, 24, 12, -0.7, 0, 7); c.fill();
  c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.ellipse(176, 172, 10, 6, 0.6, 0, 7); c.fill();
});
const lensScaleTex = () => canvasTex("gadgetsLensScale", 512, 64, (c, w, h) => {
  c.fillStyle = "#1d1f26"; c.fillRect(0, 0, w, h);
  c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 26px sans-serif";
  ["18", "24", "35", "50", "70", "18", "24", "35", "50", "70"].forEach((t, i) => {
    c.fillStyle = i % 5 === 3 ? "#ff8a3d" : "#f2f4f8"; c.fillText(t, 26 + i * 51, 24);
    c.fillStyle = "#f2f4f8"; c.fillRect(24 + i * 51, 46, 3, 18); c.fillRect(49 + i * 51, 54, 2, 10);
  });
});
const botPanelTex = () => canvasTex("gadgetsBotPanel", 256, 160, (c, w, h) => {
  c.fillStyle = "#0f3d52"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff7e0"; c.beginPath(); c.arc(70, 80, 54, 0, 7); c.fill();                          // gauge
  c.strokeStyle = "#23262e"; c.lineWidth = 4;
  for (let i = 0; i <= 8; i++) { const a = PI + (i / 8) * PI; c.beginPath(); c.moveTo(70 + Math.cos(a) * 46, 80 + Math.sin(a) * 46); c.lineTo(70 + Math.cos(a) * 36, 80 + Math.sin(a) * 36); c.stroke(); }
  c.strokeStyle = "#e02a2a"; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(70, 86); c.lineTo(100, 46); c.stroke();
  c.fillStyle = "#23262e"; c.beginPath(); c.arc(70, 86, 9, 0, 7); c.fill();
  ["#ff3b3b", "#ffd21f", "#35e06a"].forEach((col, i) => {                                             // lamps
    c.fillStyle = col; c.beginPath(); c.arc(156 + i * 36, 42, 14, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,0.7)"; c.beginPath(); c.arc(152 + i * 36, 37, 4, 0, 7); c.fill();
  });
  c.fillStyle = "#08222e"; for (let i = 0; i < 4; i++) { rrect(c, 142, 74 + i * 20, 100, 10, 5); c.fill(); } // vents
});
const dotsTex = () => {
  const t = canvasTex("gadgetsSpeakerCloth", 64, 64, (c, w, h) => {
    c.fillStyle = "#272b3a"; c.fillRect(0, 0, w, h); c.fillStyle = "#454b62";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.beginPath(); c.arc(x * 8 + (y % 2 ? 6 : 2), y * 8 + 4, 1.7, 0, 7); c.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 11);
  return t;
};

// ---------- shapes ----------
/** A point on the mouse shell for a direction on the unit sphere: humped at the back, low at the buttons (+z), with a blunt rounded front end instead of a pointed nose. */
const mousePt = (x: number, y: number, z: number) => {
  const f = z > 0 ? z * z : 0; // fattens only the front half, smoothly from the middle
  return V3(x * 0.34 * (1 - 0.14 * z) * (1 + 0.55 * f), (y >= 0 ? y * 0.30 * (1 - 0.36 * z) * (1 + 0.4 * f) : y * 0.05) + 0.05, z * 0.56);
};
/** The whole shell, or (keys) only the button plate on top of the front end, a hair outside the shell so it can take its own colour. */
function mouseShell(keys: boolean) {
  const geo = keys ? new THREE.SphereGeometry(1.015, 28, 14, PI * 1.5 - 1.2, 2.4, 0, Math.acos(0.3)) : new THREE.SphereGeometry(1, 48, 32);
  if (keys) geo.rotateX(PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const p = mousePt(pos.getX(i), pos.getY(i), pos.getZ(i)); pos.setXYZ(i, p.x, p.y, p.z); }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}
/** One earbud: round head at the origin, stem hanging down (-y), soft tip toward +z. */
function earbud(p: G) {
  const white = gloss("gadgetsBudWhite", 0xf6f7f9, 0.2, { emissive: 0x3a3d44, emissiveIntensity: 0.35 });
  S(p, 0.1, white, 0, 0, 0, 1, 0.95, 1.08, 24, 18);
  add(p, new THREE.CapsuleGeometry(0.038, 0.2, 6, 14), white, 0, -0.16, -0.025);
  C(p, 0.04, 0.04, 0.026, silver("gadgetsBudMetal"), 0, -0.285, -0.025, 14);
  S(p, 0.064, mat("gadgetsBudTip", 0xb9c6d2, 0.75), 0, 0.01, 0.085, 1, 1, 0.75, 16, 12);
  S(p, 0.02, darkRubber(), 0, -0.12, -0.062, 0.7, 2.2, 0.4, 8, 6);
}

export const gadgets: Record<string, Builder> = {
  // Smartphone in a coral case, switched on, leaning back on its ring grip.
  phone(g) {
    const W = 0.62, H = 1.16, D = 0.08;
    const o = sub(g, 0, 0, 0.14); o.rotation.y = -0.22;
    const p = sub(o, 0, 0.006, 0); p.rotation.x = -0.2;
    const shell = gloss("gadgetsPhoneCase", 0xff4a68, 0.3);
    const body = slab(W, H, D, 0.11, 0.02); body.translate(0, H / 2, 0);
    add(p, body, shell);
    add(p, slab(W - 0.035, H - 0.035, 0.012, 0.095, 0.004), blackGlass(), 0, H / 2, D / 2 + 0.001);
    panel(p, W - 0.07, H - 0.07, screenMat("gadgetsPhoneScreen", phoneTex()), 0, H / 2, D / 2 + 0.0085);
    const key = gloss("gadgetsPhoneKey", 0xd62f50, 0.35);
    RB(p, 0.022, 0.14, 0.032, 0.01, key, W / 2, 0.8, 0);
    RB(p, 0.022, 0.09, 0.032, 0.01, key, -W / 2, 0.88, 0); RB(p, 0.022, 0.09, 0.032, 0.01, key, -W / 2, 0.76, 0);
    // back: camera island and the ring grip it stands on
    add(p, slab(0.24, 0.3, 0.03, 0.07, 0.008), key, 0.14, H - 0.22, -D / 2 - 0.008);
    for (const dy of [-0.065, 0.065]) C(p, 0.05, 0.05, 0.014, blackGlass(), 0.14, H - 0.22 + dy, -D / 2 - 0.026, 20).rotation.x = PI / 2;
    const metal = silver("gadgetsPhoneRing");
    C(p, 0.085, 0.085, 0.03, metal, 0, 0.42, -D / 2 - 0.012, 24).rotation.x = PI / 2;
    add(o, new THREE.TorusGeometry(0.217, 0.015, 8, 40), metal, 0, 0.21, -0.235).rotation.x = 0.453;
    eyesOn(g, p, 0.085, [[-0.105, 0.68, D / 2 + 0.012, 0, 0, 1], [0.105, 0.68, D / 2 + 0.012, 0, 0, 1]]);
  },
  // Wireless earbuds: mint charging case with the lid flipped open, one bud in its socket, one taken out.
  earbuds(g) {
    const W = 0.8, H = 0.62, D = 0.4, cut = 0.4;
    const k = sub(g, -0.1, 0, 0.05); k.rotation.y = 0.15;
    const shell = gloss("gadgetsBudCase", 0x14b89a, 0.25), inner = mat("gadgetsBudInner", 0x62cdb8, 0.55);
    const half = (top: boolean) => { // the capsule cut flat at the lid line
      const geo = new RoundedBoxGeometry(W, H, D, 6, 0.19); geo.translate(0, H / 2, 0);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (top ? y < cut : y > cut) pos.setY(i, cut); }
      pos.needsUpdate = true;
      return geo;
    };
    const deck = () => { const d = slab(W - 0.05, D - 0.05, 0.02, 0.17, 0.005); d.rotateX(-PI / 2); return d; };
    add(k, half(false), shell);
    add(k, deck(), inner, 0, cut + 0.003, 0);
    const lidGeo = half(true); lidGeo.translate(0, -cut, D / 2);
    const lid = sub(k, 0, cut + 0.012, -D / 2); lid.rotation.x = -1.85;
    add(lid, lidGeo, shell); add(lid, deck(), inner, 0, -0.003, D / 2);
    for (const sx of [-1, 1]) C(lid, 0.085, 0.085, 0.006, mat("gadgetsBudNest", 0x2f9f8c, 0.6), sx * 0.19, -0.014, D / 2, 24); // the nests the bud heads sit in
    C(k, 0.022, 0.022, 0.34, silver("gadgetsBudMetal"), 0, cut + 0.004, -D / 2 - 0.004, 12).rotation.z = PI / 2;
    S(k, 0.02, M("gadgetsBudLed", { color: 0x7dff8a, emissive: 0x35ff5a, emissiveIntensity: 1.4, roughness: 0.3 }), 0, 0.345, D / 2, 1, 1, 0.5, 10, 8);
    const seated = sub(k, -0.19, cut + 0.1, 0); seated.rotation.y = 0.5; earbud(seated);
    C(k, 0.075, 0.075, 0.008, darkRubber(), 0.19, cut + 0.014, 0, 24);                   // the empty socket
    const loose = sub(g, 0.2, 0.1, 0.45); loose.rotation.y = 0.35;
    const lying = sub(loose); lying.rotation.z = PI / 2 - 0.21; earbud(lying);
    eyesOn(g, k, 0.085, [[-0.1, 0.215, D / 2 + 0.002, 0, 0, 1], [0.1, 0.215, D / 2 + 0.002, 0, 0, 1]]);
  },
  // Wired computer mouse: blue shell, two buttons, a glowing scroll wheel, thumb buttons, a cable curling round to its USB plug.
  mouse(g) {
    const m = sub(g, -0.02, 0, -0.06); m.rotation.y = -0.85; m.scale.setScalar(1.06);
    add(m, mouseShell(false), gloss("gadgetsMouseShell", 0x1f6fff, 0.22));
    add(m, mouseShell(true), M("gadgetsMouseKeys", { color: 0xeef2f8, roughness: 0.45, clearcoat: 0.2, clearcoatRoughness: 0.3 }, Phys));
    const seam = mat("gadgetsMouseSeam", 0x0b1746, 0.6), k = 1.015;
    const line = (pts: THREE.Vector3[]) => add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.013, 6), seam);
    line(Array.from({ length: 12 }, (_, i) => { const z = 0.3 + i * 0.06; return mousePt(0, Math.sqrt(1 - z * z) * k, z * k); }));                           // between the buttons
    line(Array.from({ length: 17 }, (_, i) => { const a = 0.2 + (i / 16) * (PI - 0.4), s = 0.954 * k; return mousePt(Math.cos(a) * s, Math.sin(a) * s, 0.3 * k); })); // buttons / palm rest
    const wp = mousePt(0, 0.8 * k, 0.6 * k);
    S(m, 0.07, seam, 0, wp.y - 0.006, wp.z, 0.8, 0.2, 1.9, 12, 8);                                    // the slot the wheel sits in
    const wheel = add(m, new THREE.TorusGeometry(0.06, 0.032, 10, 24), mat("gadgetsMouseWheelRubber", 0x23262e, 0.8), 0, wp.y - 0.018, wp.z);
    for (const [x, y, z] of [[0.88, 0.45, 0.1], [0.9, 0.42, -0.16]]) { const t = mousePt(x, y, z); S(m, 0.05, seam, t.x, t.y, t.z, 0.3, 0.55, 1.5, 12, 8); } // thumb buttons
    wheel.rotation.y = PI / 2;
    const ring = add(m, new THREE.TorusGeometry(0.087, 0.008, 8, 28), M("gadgetsMouseWheelRing", { color: 0x00d8b0, roughness: 0.4, emissive: 0x00d8b0, emissiveIntensity: 0.5 }), 0, wp.y - 0.018, wp.z); // thin lit band round the tread
    ring.rotation.y = PI / 2;
    const cable = new THREE.CatmullRomCurve3([[0, 0.07, 0.52], [0, 0.035, 0.61], [0.12, 0.024, 0.66], [0.3, 0.024, 0.6], [0.41, 0.024, 0.4], [0.4, 0.024, 0.16], [0.45, 0.024, -0.08], [0.46, 0.024, -0.2]].map(([x, y, z]) => V3(x, y, z)));
    add(m, new THREE.TubeGeometry(cable, 56, 0.022, 8), darkRubber());
    RB(m, 0.075, 0.046, 0.12, 0.015, darkRubber(), 0.46, 0.024, -0.25, 3);
    RB(m, 0.058, 0.028, 0.08, 0.006, silver("gadgetsMousePlug"), 0.46, 0.024, -0.34, 2);
    // on the flank that faces the viewer, above the thumb buttons (on the crown they lay flat and could not be seen)
    const e1 = mousePt(0.7, 0.71, 0.36), e2 = mousePt(0.74, 0.67, -0.2);
    eyesOn(g, m, 0.085, [[e1.x + 0.01, e1.y + 0.008, e1.z, 0.8, 0.58, 0.14], [e2.x + 0.01, e2.y + 0.008, e2.z, 0.8, 0.58, -0.06]]);
  },
  // TV remote standing on its end: red power button, ring pad, rockers, number keys and the four colour keys.
  remote(g) {
    const W = 0.42, H = 1.16, Z = 0.062;
    const r = sub(g, 0, 0.006, 0.1); r.rotation.set(-0.15, -0.3, 0, "YXZ");
    const body = slab(W, H, 0.12, 0.13, 0.03); body.translate(0, H / 2, 0);
    add(r, body, gloss("gadgetsRemoteBody", 0x2b3350, 0.35, { emissive: 0x10142a, emissiveIntensity: 0.6 }));
    const rub = (key: string, color: number) => mat("gadgetsRemote" + key, color, 0.5, 0, { emissive: color, emissiveIntensity: 0.14 });
    const grey = rub("Grey", 0xc9d0dc), white = rub("White", 0xf4f6fa);
    const round = (x: number, y: number, rad: number, m: THREE.Material) => { C(r, rad * 0.85, rad, 0.03, m, x, y, Z, 20).rotation.x = PI / 2; };
    const pill = (x: number, y: number, w: number, h: number, m: THREE.Material) => RB(r, w, h, 0.03, 0.014, m, x, y, Z, 3);
    S(r, 0.05, gloss("gadgetsRemoteIr", 0x6a0a18, 0.1), 0, H - 0.012, 0, 1.7, 0.4, 0.8, 16, 10);
    round(-0.1, 1.04, 0.046, rub("Red", 0xff2a3a)); round(0.1, 1.04, 0.034, grey);
    add(r, new THREE.TorusGeometry(0.1, 0.032, 10, 32), grey, 0, 0.66, Z - 0.006);
    round(0, 0.66, 0.055, rub("Blue", 0x2a8cff));
    pill(-0.115, 0.42, 0.075, 0.17, grey); pill(0.115, 0.42, 0.075, 0.17, grey); round(0, 0.42, 0.034, rub("Orange", 0xff8a1f));
    for (let i = 0; i < 9; i++) pill((i % 3 - 1) * 0.115, 0.27 - Math.floor(i / 3) * 0.07, 0.08, 0.046, white);
    [0xff2a3a, 0x2ecc55, 0xffd21f, 0x2a8cff].forEach((col, i) => pill(-0.135 + i * 0.09, 0.058, 0.066, 0.032, rub("Key" + i, col)));
    eyesOn(g, r, 0.07, [[-0.085, 0.9, Z + 0.002, 0, 0, 1], [0.085, 0.9, Z + 0.002, 0, 0, 1]]);
  },
  // Zoom lens lying on its side: ribbed rubber rings, a red band, focal-length numbers, big coated front glass.
  cameralens(g) {
    const L = sub(g, -0.02, 0.398, 0.02); L.rotation.y = 0.82;
    const a = sub(L, 0, 0, -0.41); // the lens axis is z here: mount at z = 0, front rim at z = 0.82
    const along = <T extends THREE.Object3D>(o: T) => { o.rotation.x = PI / 2; return o; };
    const body = mat("gadgetsLensBody", 0x282a33, 0.4, 0.4, { emissive: 0x0e0f16, emissiveIntensity: 1 });
    const rubber = mat("gadgetsLensRubber", 0x3d4049, 0.9), steel = silver("gadgetsLensSteel");
    along(lathe(a, [[0, 0.02], [0.22, 0.02], [0.22, 0.06], [0.3, 0.08], [0.31, 0.2], [0.33, 0.21], [0.33, 0.5], [0.35, 0.5], [0.35, 0.54], [0.335, 0.54], [0.335, 0.71],
      [0.39, 0.73], [0.4, 0.82], [0.365, 0.82], [0.3, 0.75], [0, 0.75]], body, 64));
    along(C(a, 0.2, 0.2, 0.05, steel, 0, 0, 0.005, 40));
    along(C(a, 0.314, 0.314, 0.09, M("gadgetsLensScale", { map: lensScaleTex(), roughness: 0.5 }), 0, 0, 0.14, 48, 1, true));
    along(add(a, flute(new THREE.CylinderGeometry(0.385, 0.385, 0.26, 120, 1), 40, 0.018), rubber, 0, 0, 0.35));
    along(C(a, 0.353, 0.353, 0.03, steel, 0, 0, 0.52, 48));
    along(C(a, 0.398, 0.396, 0.028, M("gadgetsLensRed", { color: 0xff2a2a, roughness: 0.3, emissive: 0xc01010, emissiveIntensity: 0.6 }), 0, 0, 0.748, 64, 1, true));
    along(add(a, flute(new THREE.CylinderGeometry(0.376, 0.376, 0.13, 120, 1), 60, 0.012), rubber, 0, 0, 0.63));
    const glassTex = lensGlassTex();
    add(a, new THREE.CircleGeometry(0.3, 48), M("gadgetsLensGlassIn", { map: glassTex, emissive: 0xffffff, emissiveMap: glassTex, emissiveIntensity: 0.45, roughness: 0.1 }), 0, 0, 0.752);
    along(add(a, new THREE.SphereGeometry(0.62, 40, 10, 0, PI * 2, 0, 0.5), glassShell("gadgetsLensDome", 0x7fa8ff, 0.13), 0, 0, 0.208));
    add(a, new THREE.TorusGeometry(0.3, 0.009, 6, 48), steel, 0, 0, 0.756);
    RB(a, 0.05, 0.022, 0.09, 0.008, mat("gadgetsLensSwitch", 0xd8dde6, 0.5), -0.133, 0.287, 0.14, 2).rotation.z = 0.44;
    RB(a, 0.014, 0.012, 0.045, 0.004, mat("gadgetsLensMark", 0xffffff, 0.5), 0, 0.33, 0.185, 2);
    eyesOn(g, a, 0.085, [[-0.1, 0.08, 0.832, 0, 0, 1], [0.1, 0.08, 0.832, 0, 0, 1]]);
  },
  // Smart watch standing on its closed orange strap, the square face tipped up: time, date and three activity dials.
  smartwatch(g) {
    const R = 0.4, t = 0.036, cy = R + t, tilt = 0.3;
    const w = sub(g, 0, 0, -0.04); w.rotation.y = -0.32;
    const strap = mat("gadgetsWatchStrap", 0xff6a1a, 0.55, 0, { emissive: 0x7a2a00, emissiveIntensity: 0.25 });
    const band = new THREE.TorusGeometry(R, t, 10, 72); band.scale(1, 1, 6); band.rotateY(PI / 2);
    add(w, band, strap, 0, cy, 0);
    for (const a of [-0.42, -0.62, -0.82]) S(w, 0.024, darkRubber(), 0, cy + Math.sin(a) * (R + t), Math.cos(a) * (R + t), 1, 1, 0.35, 10, 8).rotation.x = -a; // strap holes
    const steel = silver("gadgetsWatchCase");
    RB(w, 0.47, 0.08, 0.1, 0.03, strap, 0, cy + Math.sin(-1.1) * R, Math.cos(-1.1) * R, 3).rotation.x = 1.1;   // keeper loop
    RB(w, 0.48, 0.13, 0.1, 0.03, steel, 0, cy, -R, 3);                                                          // clasp at the back
    const c = sub(w, 0, cy + Math.sin(tilt) * (R + 0.06), Math.cos(tilt) * (R + 0.06)); c.rotation.x = -tilt;
    add(c, slab(0.56, 0.66, 0.15, 0.16, 0.03), steel);
    add(c, slab(0.52, 0.62, 0.02, 0.14, 0.006), blackGlass(), 0, 0, 0.072);
    panel(c, 0.44, 0.52, screenMat("gadgetsWatchScreen", watchTex(), 0.7), 0, 0, 0.0835);
    add(c, flute(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 24), 12, 0.06), M("gadgetsWatchCrown", { color: 0xff3b2a, metalness: 0.4, roughness: 0.35 }), 0.295, 0.12, 0).rotation.z = PI / 2;
    RB(c, 0.03, 0.15, 0.05, 0.012, steel, 0.283, -0.1, 0, 2);
    eyesOn(g, c, 0.075, [[-0.095, 0.085, 0.086, 0, 0, 1], [0.095, 0.085, 0.086, 0, 0, 1]]);
  },
  // Bookshelf speaker: yellow cabinet, dotted cloth front, a big woofer with an orange surround and a small tweeter.
  speaker(g) {
    const s = sub(g, 0, 0, -0.02); s.rotation.y = -0.3;
    const zf = 0.32, face = <T extends THREE.Object3D>(o: T) => { o.rotation.x = PI / 2; return o; };
    RB(s, 0.72, 1.0, 0.46, 0.07, gloss("gadgetsSpeakerBox", 0xffb000, 0.3), 0, 0.5, 0.06, 5);
    RB(s, 0.62, 0.9, 0.05, 0.025, M("gadgetsSpeakerBaffle", { map: dotsTex(), roughness: 0.85 }), 0, 0.5, 0.295, 3);
    const steel = silver("gadgetsSpeakerSteel"), cone = mat("gadgetsSpeakerCone", 0x3a3f52, 0.7);
    face(C(s, 0.262, 0.262, 0.014, steel, 0, 0.33, zf + 0.004, 48));
    add(s, new THREE.TorusGeometry(0.205, 0.04, 12, 48), mat("gadgetsSpeakerSurround", 0xff6a1a, 0.6, 0, { emissive: 0x802a00, emissiveIntensity: 0.3 }), 0, 0.33, zf + 0.012);
    face(lathe(s, [[0.19, 0.04], [0.075, 0.008], [0, 0.008]], cone, 48)).position.set(0, 0.33, zf + 0.008);
    S(s, 0.08, steel, 0, 0.33, zf + 0.016, 1, 1, 0.45, 24, 16);
    face(C(s, 0.1, 0.1, 0.014, cone, 0, 0.755, zf + 0.004, 32));
    S(s, 0.055, steel, 0, 0.755, zf + 0.008, 1, 1, 0.6, 20, 14);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) S(s, 0.016, steel, sx * 0.215, 0.33 + sy * 0.215, zf + 0.002, 1, 1, 0.5, 8, 6);
    S(s, 0.016, M("gadgetsSpeakerLed", { color: 0x7dd0ff, emissive: 0x2aa0ff, emissiveIntensity: 1.5, roughness: 0.3 }), 0.25, 0.905, zf, 1, 1, 0.5, 8, 6);
    eyesOn(g, s, 0.085, [[-0.195, 0.755, zf + 0.003, 0, 0, 1], [0.195, 0.755, zf + 0.003, 0, 0, 1]]);
  },
  // Over-ear headphones standing on their cups: purple shells with gold rings, dark cushions, padded band, steel yokes.
  headphones(g) {
    const h = sub(g, 0, 0, 0); h.rotation.y = -0.58;
    const shell = gloss("gadgetsPhonesShell", 0x7a3cff, 0.25), pad = mat("gadgetsPhonesPad", 0x2a2438, 0.9);
    const steel = silver("gadgetsPhonesSteel"), ring = gold("gadgetsPhonesGold");
    const oval = <T extends THREE.BufferGeometry>(geo: T) => { geo.scale(1, 1.15, 1); return geo; };
    const cups = [-1, 1].map((s) => {
      const cup = sub(h, s * 0.36, 0.31, 0); cup.rotation.y = s < 0 ? PI : 0;       // +x is the outside of each cup
      const sg = pillowCyl(0.27, 0.16, 0.06, 0, 40); sg.rotateZ(-PI / 2); add(cup, oval(sg), shell);
      const cg = new THREE.TorusGeometry(0.19, 0.075, 12, 40); cg.rotateY(PI / 2); add(cup, oval(cg), pad, -0.035, 0, 0);
      const ig = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 32); ig.rotateZ(PI / 2); add(cup, oval(ig), pad, -0.04, 0, 0);
      const rg = new THREE.TorusGeometry(0.17, 0.014, 8, 40); rg.rotateY(PI / 2); add(cup, oval(rg), ring, 0.153, 0, 0);
      const yg = new THREE.TorusGeometry(0.315, 0.022, 8, 28, PI); yg.rotateY(PI / 2); yg.scale(1, 1.12, 1); add(cup, yg, steel, 0.07, 0, 0);
      for (const k of [-1, 1]) C(cup, 0.03, 0.03, 0.07, steel, 0.07, 0, k * 0.285, 12).rotation.x = PI / 2;
      return cup;
    });
    const arc = (t0: number, t1: number, rx: number, ry: number, r: number, wide: number, m: THREE.Material) => {
      const pts = Array.from({ length: 17 }, (_, i) => { const t = (t0 + ((t1 - t0) * i) / 16) * PI; return V3(Math.cos(t) * rx, 0.66 + Math.sin(t) * ry, 0); });
      add(h, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 10), m).scale.z = wide;
      for (const p of [pts[0], pts[16]]) S(h, r, m, p.x, p.y, 0, 1, 1, wide, 12, 8);       // round off the ends
    };
    arc(0.12, 0.88, 0.43, 0.39, 0.032, 2.8, shell);
    arc(0, 0.14, 0.43, 0.39, 0.02, 2.6, steel); arc(0.86, 1, 0.43, 0.39, 0.02, 2.6, steel);
    arc(0.27, 0.73, 0.4, 0.355, 0.045, 2.2, pad);
    eyesOn(g, cups[1], 0.075, [[0.166, 0.03, 0.09, 1, 0, 0], [0.166, 0.03, -0.09, 1, 0, 0]]);
  },
  // Open aluminium laptop: sunset desktop with a window and a dock, keyboard, trackpad.
  laptop(g) {
    const W = 1.06, Dp = 0.72, LH = 0.72;
    const lp = sub(g, 0, 0, 0.1); lp.rotation.y = -0.28;
    const alu = M("gadgetsLaptopAlu", { color: 0xc4cedb, metalness: 0.7, roughness: 0.3, emissive: 0x2a3038, emissiveIntensity: 0.5 });
    const dark = mat("gadgetsLaptopDark", 0x262933, 0.6);
    const base = slab(W, Dp, 0.05, 0.06); base.rotateX(-PI / 2); add(lp, base, alu, 0, 0.025, 0);
    const keys = M("gadgetsLaptopKeys", { map: keysTex(), roughness: 0.6 });
    RB(lp, 0.94, 0.012, 0.35, 0.005, [dark, dark, keys, dark, dark, dark], 0, 0.052, -0.1, 2);
    RB(lp, 0.34, 0.006, 0.2, 0.002, M("gadgetsLaptopPad", { color: 0xaab4c2, metalness: 0.6, roughness: 0.22 }), 0, 0.0515, 0.21, 2);
    C(lp, 0.024, 0.024, 0.86, dark, 0, 0.05, -Dp / 2 + 0.012, 16).rotation.z = PI / 2;
    for (const z of [-0.2, -0.12]) RB(lp, 0.01, 0.014, 0.05, 0.004, dark, -W / 2, 0.026, z, 2); // ports
    const lid = sub(lp, 0, 0.052, -Dp / 2 + 0.012); lid.rotation.x = -0.32;
    const shell = slab(W, LH, 0.028, 0.06); shell.translate(0, LH / 2, 0); add(lid, shell, alu);
    add(lid, slab(W - 0.03, LH - 0.03, 0.006, 0.045, 0.002), blackGlass(), 0, LH / 2, 0.013);
    panel(lid, W - 0.09, LH - 0.1, screenMat("gadgetsLaptopScreen", laptopTex(), 0.6), 0, LH / 2 + 0.005, 0.017);
    C(lid, 0.07, 0.07, 0.004, gloss("gadgetsLaptopLogo", 0xf2f6fb, 0.15), 0, LH / 2, -0.015, 32).rotation.x = PI / 2;
    eyesOn(g, lid, 0.1, [[-0.125, LH * 0.6, 0.02, 0, 0, 1], [0.125, LH * 0.6, 0.02, 0, 0, 1]]);
  },
  // Finale: a wind-up tin robot waving one claw. Red body, blue limbs, a chest full of dials and lamps, a glowing antenna.
  robot(g) {
    const b = sub(g, -0.08, 0, 0.04); b.scale.setScalar(0.98);
    const paint = (key: string, color: number) => M(key, { color, metalness: 0.3, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 }, Phys);
    const red = paint("gadgetsBotRed", 0xe2312b), blue = paint("gadgetsBotBlue", 0x1f6fe0), yel = paint("gadgetsBotYellow", 0xffc21f);
    const tin = silver("gadgetsBotTin");
    for (const s of [-1, 1]) { // big feet and bellows legs
      RB(b, 0.25, 0.11, 0.38, 0.045, blue, s * 0.17, 0.055, 0.04, 4);
      C(b, 0.07, 0.07, 0.2, tin, s * 0.17, 0.2, 0, 20);
      for (let k = 0; k < 3; k++) add(b, new THREE.TorusGeometry(0.075, 0.02, 8, 20), tin, s * 0.17, 0.14 + k * 0.055, 0).rotation.x = PI / 2;
    }
    RB(b, 0.64, 0.44, 0.44, 0.07, red, 0, 0.5, 0, 5);                              // body
    RB(b, 0.66, 0.06, 0.46, 0.02, yel, 0, 0.325, 0, 3);                            // belt
    RB(b, 0.46, 0.3, 0.03, 0.012, tin, 0, 0.54, 0.215, 3);                         // chest panel in its frame
    panel(b, 0.42, 0.26, screenMat("gadgetsBotPanel", botPanelTex(), 0.4), 0, 0.54, 0.2315);
    for (const sx of [-1, 1]) for (const y of [0.67, 0.4]) S(b, 0.018, tin, sx * 0.275, y, 0.216, 1, 1, 0.6, 8, 6); // rivets
    C(b, 0.1, 0.12, 0.06, tin, 0, 0.745, 0, 24);                                   // neck
    RB(b, 0.5, 0.3, 0.38, 0.07, red, 0, 0.92, 0, 5);                               // head
    add(b, slab(0.42, 0.16, 0.03, 0.07, 0.008), blackGlass(), 0, 0.955, 0.195);    // visor (the eyes go here)
    RB(b, 0.2, 0.05, 0.02, 0.01, yel, 0, 0.83, 0.192, 2);                          // mouth grille
    for (let i = 0; i < 4; i++) RB(b, 0.018, 0.034, 0.01, 0.004, darkRubber(), -0.06 + i * 0.04, 0.83, 0.2, 2);
    for (const s of [-1, 1]) {                                                     // ear bolts
      C(b, 0.075, 0.075, 0.05, blue, s * 0.265, 0.92, 0, 20).rotation.z = PI / 2;
      S(b, 0.035, yel, s * 0.3, 0.92, 0, 1, 1, 1, 12, 10);
    }
    C(b, 0.05, 0.065, 0.024, tin, 0, 1.08, 0, 16);                                 // antenna
    C(b, 0.012, 0.012, 0.12, tin, 0, 1.14, 0, 8);
    S(b, 0.05, M("gadgetsBotBulb", { color: 0xffe14d, emissive: 0xffa800, emissiveIntensity: 1.2, roughness: 0.25 }), 0, 1.21, 0, 1, 1, 1, 16, 12);
    const arm = (s: number, rz: number, rx: number) => {                           // shoulder ball, arm, cuff, C-clamp hand
      S(b, 0.085, tin, s * 0.385, 0.62, 0, 1, 1, 1, 16, 12);
      const a = sub(b, s * 0.4, 0.62, 0); a.rotation.set(rx, 0, rz);
      C(a, 0.055, 0.055, 0.24, blue, 0, -0.16, 0, 16);
      C(a, 0.068, 0.068, 0.045, tin, 0, -0.29, 0, 16);
      add(a, new THREE.TorusGeometry(0.065, 0.024, 8, 18, PI * 1.5), red, 0, -0.375, 0).rotation.z = -PI / 4;
    };
    arm(-1, -0.14, 0); arm(1, 2.6, 0.3);
    const key = gold("gadgetsBotKey");                                             // wind-up key in its back
    C(b, 0.022, 0.022, 0.16, tin, 0, 0.5, -0.29, 10).rotation.x = PI / 2;
    for (const s of [-1, 1]) add(b, new THREE.TorusGeometry(0.06, 0.02, 8, 20), key, s * 0.07, 0.5, -0.37);
    eyesOn(g, b, 0.075, [[-0.105, 0.955, 0.213, 0, 0, 1], [0.105, 0.955, 0.213, 0, 0, 1]]);
  },
};
