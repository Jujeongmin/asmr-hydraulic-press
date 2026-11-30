// Zone 10: Desk. Stationery: paper stacks sink, plastic snaps, the stapler folds.
import {
  THREE, M, Phys, V3, add, S, C, B, RB, sub, mat, gloss, silver, gold, flute, pillowCyl, starShape, eyesAt,
  canvasTex, type Builder, type G,
} from "./kit";

const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** Texture mapping from x/y position (extruded shapes come with UVs in world units; canvas textures do not repeat). */
function xyUV<T extends THREE.BufferGeometry>(geo: T, w: number, h: number): T {
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  uv.needsUpdate = true;
  return geo;
}
/** Rounded rectangle centred on x, standing on y = y0. */
function roundRect(w: number, h: number, r: number, y0 = 0) {
  const s = new THREE.Shape(), x = w / 2;
  s.moveTo(-x + r, y0); s.lineTo(x - r, y0); s.quadraticCurveTo(x, y0, x, y0 + r); s.lineTo(x, y0 + h - r); s.quadraticCurveTo(x, y0 + h, x - r, y0 + h);
  s.lineTo(-x + r, y0 + h); s.quadraticCurveTo(-x, y0 + h, -x, y0 + h - r); s.lineTo(-x, y0 + r); s.quadraticCurveTo(-x, y0, -x + r, y0);
  return s;
}
/** Edge of a paper stack: fine page lines. `across` = the lines run along u (stacked in v). */
const pagesTex = (key: string, base: string, line: string, across: boolean, n = 44) => canvasTex(key, 128, 128, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.2 + Math.random() * 0.45; c.fillStyle = line;
    const p = (i + Math.random() * 0.6) * (w / n);
    if (across) c.fillRect(0, p, w, 1); else c.fillRect(p, 0, 1, h);
  }
  c.globalAlpha = 1;
});
/** Woven cloth: base colour, fine diagonal weave, optional darker foot band with a stitched seam (v < 0.2). */
const fabricTex = (key: string, base: string, weave: string, foot?: string) => canvasTex(key, 256, 256, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  if (foot) { c.fillStyle = foot; c.fillRect(0, h * 0.8, w, h * 0.2); }
  c.globalAlpha = 0.2; c.strokeStyle = weave; c.lineWidth = 1;
  for (let i = -h; i < w; i += 5) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); }
  c.globalAlpha = 1;
  if (foot) { c.strokeStyle = "#ffffff"; c.globalAlpha = 0.7; c.lineWidth = 2; c.setLineDash([7, 5]); c.beginPath(); c.moveTo(0, h * 0.8 - 5); c.lineTo(w, h * 0.8 - 5); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
});

// ----- pencil -----
type PencilKind = "sharp" | "new" | "full"; // sharpened / unsharpened with eraser on top / eraser at the bottom and a point on top
/** One pencil standing on y = 0: hex barrel, sharpened wood cone and lead, metal ferrule and pink eraser. */
function pencil(g: G, color: number, len: number, r: number, kind: PencilKind = "sharp", leadColor = color) {
  const p = sub(g);
  const paint = M("deskPencil" + color, { color, roughness: 0.55, flatShading: true, envMapIntensity: 0.5 });
  const cone = r * 2.5, fer = r * 1.3, era = r * 1.25;
  let y = 0;
  const eraser = () => { add(p, pillowCyl(r * 0.86, era, r * 0.3, 0, 20), mat("deskPencilEraser", 0xff6f96, 0.75), 0, y, 0); y += era; };
  const ferrule = () => { add(p, flute(new THREE.CylinderGeometry(r * 0.92, r * 0.92, fer, 24, 1), 12, 0.035), silver("deskFerrule"), 0, y + fer / 2, 0); y += fer; };
  const barrel = (h: number) => { C(p, r, r, h, paint, 0, y + h / 2, 0, 6); y += h; };
  const point = () => {
    C(p, r * 0.32, r * 0.86, cone * 0.68, mat("deskPencilWood", 0xe9c08a, 0.8), 0, y + cone * 0.34, 0, 18);
    C(p, r * 0.03, r * 0.32, cone * 0.32, mat("deskLead" + leadColor, leadColor, 0.4), 0, y + cone * 0.84, 0, 12);
    y += cone;
  };
  if (kind === "sharp") { barrel(len - cone); point(); }
  else if (kind === "new") { barrel(len - fer - era * 0.9); ferrule(); y -= era * 0.1; eraser(); }
  else { eraser(); y -= era * 0.1; ferrule(); barrel(len - cone - fer - era * 0.9); point(); }
  return p;
}

// ----- sticky notes -----
/** A single note stuck down along its front edge and peeled up behind it, so its written side faces the viewer. */
function peelSheet(w: number, d: number, flat: number, bend: number, angle: number) {
  const geo = new THREE.PlaneGeometry(w, d, 4, 24); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute, z0 = d / 2 - flat * d;
  for (let i = 0; i < pos.count; i++) {
    const s = z0 - pos.getZ(i); // distance behind the glued strip, measured along the paper
    if (s <= 0) continue;
    const a = angle * (0.92 + 0.16 * (pos.getX(i) / w + 0.5)), R = bend / a, th = Math.min(s, bend) / R, rest = Math.max(0, s - bend); // a tight bend, then straight
    pos.setY(i, R * (1 - Math.cos(th)) + rest * Math.sin(a)); pos.setZ(i, z0 - R * Math.sin(th) - rest * Math.cos(a));
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  return geo;
}

// ----- playing cards -----
type Suit = "heart" | "diamond" | "spade" | "club";
function drawSuit(c: CanvasRenderingContext2D, kind: Suit, x: number, y: number, s: number) {
  c.beginPath();
  if (kind === "diamond") { c.moveTo(x, y - s); c.lineTo(x + 0.72 * s, y); c.lineTo(x, y + s); c.lineTo(x - 0.72 * s, y); c.closePath(); c.fill(); return; }
  if (kind === "club") {
    for (const [dx, dy] of [[0, -0.48], [-0.46, 0.14], [0.46, 0.14]]) { c.moveTo(x + dx * s + 0.42 * s, y + dy * s); c.arc(x + dx * s, y + dy * s, 0.42 * s, 0, Math.PI * 2); }
  } else {
    const k = kind === "heart" ? 1 : -1, oy = kind === "heart" ? 0 : -0.1 * s; // a spade is a heart upside down, plus a stem
    c.moveTo(x, y + oy + k * 0.92 * s);
    c.bezierCurveTo(x - 1.25 * s, y + oy + k * 0.1 * s, x - 0.62 * s, y + oy - k * 0.95 * s, x, y + oy - k * 0.32 * s);
    c.bezierCurveTo(x + 0.62 * s, y + oy - k * 0.95 * s, x + 1.25 * s, y + oy + k * 0.1 * s, x, y + oy + k * 0.92 * s);
  }
  c.fill();
  if (kind !== "heart") { c.beginPath(); c.moveTo(x, y + 0.1 * s); c.lineTo(x + 0.32 * s, y + s); c.lineTo(x - 0.32 * s, y + s); c.closePath(); c.fill(); }
}
const cardTex = (kind: Suit) => canvasTex("deskCard_" + kind, 256, 368, (c, w, h) => {
  const ink = kind === "heart" || kind === "diamond" ? "#d81f2f" : "#1c1c26";
  c.fillStyle = "#fbf7ee"; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#cfc8b8"; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
  c.fillStyle = ink; c.font = "bold 68px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText("A", 40, 50); drawSuit(c, kind, 40, 108, 20);
  c.save(); c.translate(w, h); c.rotate(Math.PI); c.fillText("A", 40, 50); drawSuit(c, kind, 40, 108, 20); c.restore();
  drawSuit(c, kind, w / 2, h / 2, 62);
});

export const desk: Record<string, Builder> = {
  // A fat bundle of coloured pencils standing points-up in two rubber bands, plus the classic yellow one lying in front.
  pencils(g) {
    const R = 0.1, ring = 0.186;
    // [angle (deg, from +x toward +z), colour, length]: front pair first, then round the back
    const round: [number, number, number][] = [
      [60, 0xe5322d, 0.98], [120, 0x2f6fe0, 1.03], [180, 0x2fae4e, 0.93], [240, 0x8b4fd6, 1.1], [300, 0xff7a1a, 1.06], [0, 0xff4f9a, 0.96],
    ];
    round.forEach(([deg, col, len], i) => {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * ring, z = Math.sin(a) * ring;
      const p = pencil(g, col, len, R);
      p.position.set(x, 0, z); p.rotation.set(z * 0.28, i < 2 ? Math.PI / 6 : i * 0.45, -x * 0.28); // splay out a little; front pair shows a flat side
    });
    pencil(g, 0xffc21a, 1.17, R, "new").rotation.y = 0.2; // the one in the middle is brand new: eraser end up
    for (const [y, col, tilt] of [[0.2, 0xe8343f, 0.05], [0.31, 0x2bb8a8, -0.04]]) {
      const geo = new THREE.TorusGeometry(0.272, 0.02, 8, 60); geo.rotateX(Math.PI / 2);
      const band = add(g, flute(geo, 6, 0.04), mat("deskBand" + col, col, 0.55), 0, y, 0);
      band.scale.y = 1.9; band.rotation.z = tilt;
    }
    const lie = sub(g, 0.02, 0.085 * 0.866, 0.42); lie.rotation.y = 0.16;
    const lp = pencil(lie, 0xffc21a, 0.88, 0.085, "full", 0x33333c); lp.rotation.z = -Math.PI / 2; lp.position.x = -0.44;
    eyesAt(g, 0.075, [[-0.095, 0.62, 0.285], [0.095, 0.62, 0.285]]);
  },
  // White block eraser standing on its long edge in a paper sleeve, one end rubbed grey, crumbs beside it.
  eraser(g) {
    const rub = canvasTex("deskEraserRub", 256, 128, (c, w, h) => {
      c.fillStyle = "#f3efe6"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const x = w * (0.8 + Math.random() * 0.2), y = Math.random() * h, r = 8 + Math.random() * 16;
        const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(90,90,100,0.22)"); gr.addColorStop(1, "rgba(90,90,100,0)");
        c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    RB(g, 0.92, 0.46, 0.27, 0.06, M("deskEraserBody", { map: rub, roughness: 0.7, sheen: 0.4, sheenColor: 0xffffff }, Phys), 0, 0.237, 0, 5);
    const lbl = M("deskEraserSleeve", { roughness: 0.55, map: canvasTex("deskEraserLbl", 512, 420, (c, w, h) => {
      c.fillStyle = "#1f5fd8"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffd21f"; c.fillRect(0, h * 0.05, w, h * 0.035); c.fillRect(0, h * 0.535, w, h * 0.03);
      c.fillStyle = "#fbf7ee"; c.fillRect(0, h * 0.58, w, h * 0.31);
      c.fillStyle = "#17409a"; c.font = "bold 96px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("ERASER", w / 2, h * 0.74);
    }) });
    const plain = mat("deskEraserSleeveSide", 0x1f5fd8, 0.55);
    RB(g, 0.58, 0.474, 0.284, 0.022, [plain, plain, plain, plain, lbl, lbl], -0.13, 0.237, 0, 3);
    const crumb = mat("deskEraserCrumb", 0x74747e, 0.8);
    for (const [x, z, l, ry] of [[0.36, 0.28, 0.07, 0.4], [0.5, 0.2, 0.05, 1.7], [0.24, 0.36, 0.045, 2.6], [0.56, 0.36, 0.06, 0.9], [0.42, 0.42, 0.035, 2.1]]) {
      const cr = S(g, l * 0.3, crumb, x, l * 0.13, z, 1.9, 0.45, 0.7, 8, 6); cr.rotation.y = ry;
    }
    eyesAt(g, 0.075, [[-0.235, 0.335, 0.145], [-0.025, 0.335, 0.145]]);
    g.rotation.y = -0.3;
  },
  // Three neon pads of sticky notes stacked a little crooked; the top yellow note is peeled up with a to-do list on it.
  stickynotes(g) {
    const pad = (grp: G, key: string, color: number, line: number, w: number, h: number) => {
      const top = mat(key + "Top", color, 0.8);
      const side = M(key + "Side", { map: pagesTex(key + "SideTex", css(color), css(line), true, 30), roughness: 0.85 });
      RB(grp, w, h, w, 0.012, [side, side, top, top, side, side], 0, h / 2, 0, 2);
    };
    const green = sub(g, 0, 0, 0); green.rotation.y = -0.1;
    pad(green, "deskNoteGreen", 0x3fd064, 0x178a36, 0.69, 0.15);
    const pink = sub(g, 0.02, 0.15, -0.01); pink.rotation.y = 0.13;
    pad(pink, "deskNotePink", 0xff4f9a, 0xc01f66, 0.66, 0.15);
    const yellow = sub(g, -0.01, 0.3, 0.01); yellow.rotation.y = -0.05;
    pad(yellow, "deskNoteYellow", 0xffd21f, 0xc99400, 0.64, 0.24);
    const todo = canvasTex("deskNoteTodo", 256, 256, (c, w, h) => {
      c.fillStyle = "#ffd21f"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1d2a6b"; c.strokeStyle = "#1d2a6b"; c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 7;
      c.font = "bold 46px 'Comic Sans MS', 'Marker Felt', cursive"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("TO DO", w / 2, 36);
      for (let i = 0; i < 4; i++) {
        const y = 88 + i * 44; c.strokeStyle = "#1d2a6b"; c.strokeRect(36, y - 13, 26, 26);
        c.beginPath(); c.moveTo(84, y + (i % 2 ? 3 : -2)); c.lineTo(206 - (i % 3) * 30, y + (i % 2 ? -3 : 3)); c.stroke();
        if (i < 2) { c.strokeStyle = "#e5322d"; c.beginPath(); c.moveTo(38, y - 2); c.lineTo(48, y + 9); c.lineTo(68, y - 18); c.stroke(); }
      }
    });
    add(yellow, peelSheet(0.64, 0.64, 0.2, 0.2, 1.25), M("deskNoteSheet", { map: todo, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: todo, emissiveIntensity: 0.18 }), 0, 0.246, 0);
    eyesAt(yellow, 0.07, [[-0.09, 0.118, 0.323], [0.09, 0.118, 0.323]]);
    g.rotation.y = -0.15;
  },
  // Desk tape dispenser seen from the side: weighted teal body, amber roll in the cradle, tape pulled to the cutter.
  tape(g) {
    const cx = -0.2, cy = 0.45, rc = 0.31, rr = 0.285, a0 = (-15 * Math.PI) / 180, a1 = (-165 * Math.PI) / 180;
    const s = new THREE.Shape();
    s.moveTo(-0.53, 0.03); s.lineTo(0.5, 0.03); s.quadraticCurveTo(0.6, 0.03, 0.6, 0.12); s.lineTo(0.6, 0.2); s.quadraticCurveTo(0.6, 0.25, 0.54, 0.26);
    s.lineTo(cx + rc * Math.cos(a0), cy + rc * Math.sin(a0)); s.absarc(cx, cy, rc, a0, a1, true);
    s.lineTo(-0.55, 0.37); s.quadraticCurveTo(-0.6, 0.37, -0.6, 0.3); s.lineTo(-0.6, 0.1); s.quadraticCurveTo(-0.6, 0.03, -0.53, 0.03);
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 28 });
    body.translate(0, 0, -0.17);
    add(g, body, gloss("deskTapeBody", 0x10a99b, 0.25));
    // the roll: layers of tape show as rings on its side
    const rings = canvasTex("deskTapeRings", 8, 128, (c, w, h) => {
      c.fillStyle = "#f0c24e"; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) { c.fillStyle = y % 8 ? "rgba(255,240,170,0.5)" : "rgba(170,110,20,0.35)"; c.fillRect(0, y, w, 1); }
    });
    const tapeM = M("deskTapeRoll", { map: rings, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x6a4a00, emissiveIntensity: 0.35 }, Phys);
    const prof = [[0.125, -0.1], [0.275, -0.1], [rr, -0.09], [rr, 0.09], [0.275, 0.1], [0.125, 0.1], [0.125, -0.1]].map(([x, y]) => new THREE.Vector2(x, y));
    add(g, new THREE.LatheGeometry(prof, 56), tapeM, cx, cy, 0).rotation.x = Math.PI / 2;
    C(g, 0.127, 0.127, 0.215, gloss("deskTapeHub", 0xfff3d6, 0.4), cx, cy, 0, 32).rotation.x = Math.PI / 2;
    C(g, 0.05, 0.05, 0.225, gloss("deskTapeHubPin", 0x0b6f66, 0.3), cx, cy, 0, 20).rotation.x = Math.PI / 2;
    // tape pulled from the top of the roll to the cutter on the nose
    const px = 0.585, py = 0.295, d = Math.hypot(cx - px, cy - py), L = Math.sqrt(d * d - rr * rr);
    const ang = Math.atan2(cy - py, cx - px) - Math.asin(rr / d);
    const strip = M("deskTapeStrip", { color: 0xf6d67a, roughness: 0.1, transparent: true, opacity: 0.8, emissive: 0x6a4a00, emissiveIntensity: 0.3 });
    B(g, L, 0.008, 0.2, strip, px + (Math.cos(ang) * L) / 2, py + (Math.sin(ang) * L) / 2, 0).rotation.z = ang;
    B(g, 0.09, 0.008, 0.2, strip, px + 0.028, py - 0.03, 0).rotation.z = -1.0; // the loose end hanging over the blade
    B(g, 0.022, 0.07, 0.25, silver("deskTapeBlade"), 0.575, 0.27, 0).rotation.z = -0.25;
    eyesAt(g, 0.068, [[0.26, 0.15, 0.205], [0.44, 0.15, 0.205]]);
    g.rotation.y = -0.1;
  },
  // Glue stick with the cap off: ridged twist knob, yellow label, white glue wound up out of the tube, the cap lying beside it.
  gluestick(g) {
    const tx = -0.17, orange = gloss("deskGlueCap", 0xff5a1f, 0.3);
    add(g, flute(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 48, 1), 24, 0.035), orange, tx, 0.065, 0);
    const lbl = canvasTex("deskGlueLbl", 512, 256, (c, w, h) => {
      c.fillStyle = "#ffcf1f"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#e5322d"; c.fillRect(0, 0, w, h * 0.09); c.fillRect(0, h * 0.91, w, h * 0.09);
      c.fillStyle = "#ffffff"; c.fillRect(0, h * 0.09, w, h * 0.025); c.fillRect(0, h * 0.885, w, h * 0.025);
      c.fillStyle = "#e5322d"; c.beginPath(); c.ellipse(w / 2, h * 0.67, 92, 40, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ffffff"; c.font = "bold 54px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GLUE", w / 2, h * 0.68);
    });
    C(g, 0.21, 0.21, 0.56, M("deskGlueTube", { map: lbl, roughness: 0.35, clearcoat: 0.5 }, Phys), tx, 0.41, 0, 48).rotation.y = Math.PI;
    C(g, 0.216, 0.216, 0.035, orange, tx, 0.7, 0, 48);
    const white = gloss("deskGlueNeck", 0xf7f4ec, 0.35);
    C(g, 0.185, 0.185, 0.07, white, tx, 0.75, 0, 40);
    for (const y of [0.735, 0.765]) add(g, new THREE.TorusGeometry(0.185, 0.008, 6, 40), white, tx, y, 0).rotation.x = Math.PI / 2; // screw thread
    const glue = M("deskGluePaste", { color: 0xf4f0e6, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.2, emissive: 0x55524a, emissiveIntensity: 0.25 }, Phys);
    const paste = add(g, pillowCyl(0.155, 0.22, 0.035, 0, 40), glue, tx, 0.74, 0); paste.rotation.z = 0.07; // worn a little slanted
    S(g, 0.05, glue, tx + 0.13, 0.71, 0.14, 1, 0.55, 1, 14, 10); // a blob that squeezed out over the rim
    // the cap, on its side, open end toward the viewer
    const cap = sub(g, 0.3, 0.232, 0.06); cap.rotation.set(Math.PI / 2, 0, 0.4);
    const capM = M("deskGlueCapOpen", { color: 0xff5a1f, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide }, Phys);
    add(cap, flute(new THREE.CylinderGeometry(0.225, 0.225, 0.3, 48, 1, true), 24, 0.03), capM);
    C(cap, 0.225, 0.2, 0.03, orange, 0, -0.165, 0, 48);
    C(cap, 0.215, 0.215, 0.01, mat("deskGlueCapIn", 0xb5380c, 0.6), 0, -0.14, 0, 40);
    eyesAt(g, 0.075, [[tx - 0.085, 0.53, 0.196, -0.4, 0, 0.92], [tx + 0.085, 0.53, 0.196, 0.4, 0, 0.92]]);
  },
  // Deck of cards: the red tuck box standing up, four aces fanned out and leaning against it.
  carddeck(g) {
    const boxArt = canvasTex("deskCardBox", 256, 384, (c, w, h) => {
      c.fillStyle = "#c81e2c"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,255,255,0.28)"; c.lineWidth = 3;
      for (let i = -12; i < 12; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + h, h); c.moveTo(i * 32 + h, 0); c.lineTo(i * 32, h); c.stroke(); }
      c.strokeStyle = "#fff6e0"; c.lineWidth = 8; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = "#fff6e0"; c.beginPath(); c.ellipse(w / 2, h * 0.6, 70, 92, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#1c1c26"; drawSuit(c, "spade", w / 2, h * 0.6, 52);
    });
    const red = mat("deskCardBoxSide", 0xc81e2c, 0.5), art = M("deskCardBoxArt", { map: boxArt, roughness: 0.45 });
    const box = sub(g, 0, 0, -0.14); box.rotation.y = 0.06;
    RB(box, 0.56, 0.86, 0.22, 0.02, [red, red, red, red, art, art], 0, 0.43, 0, 3);
    B(box, 0.565, 0.012, 0.225, mat("deskCardBoxFlap", 0x8f1220, 0.5), 0, 0.805, 0); // the seam of the lid flap
    const edge = mat("deskCardEdge", 0xf2ecde, 0.6), W = 0.37, H = 0.53, lean = -0.3;
    const fan = sub(g, 0, 0, 0.13); fan.rotation.x = lean;
    (["club", "heart", "spade", "diamond"] as Suit[]).forEach((kind, i) => {
      const th = (i - 1.5) * 0.2;
      const geo = xyUV(new THREE.ExtrudeGeometry(roundRect(W, H, 0.03), { depth: 0.006, bevelEnabled: false, curveSegments: 4 }), W, H);
      const card = add(fan, geo, [M("deskCardFace_" + kind, { map: cardTex(kind), roughness: 0.85, envMapIntensity: 0.3 }), edge], (i - 1.5) * 0.15, (W / 2) * Math.abs(Math.sin(th)), i * 0.012);
      card.rotation.z = -th;
    });
    eyesAt(box, 0.075, [[-0.1, 0.71, 0.112], [0.1, 0.71, 0.112]]);
  },
  // Thick hardcover standing up: green cloth cover with a gold frame and title, rounded spine with gold bands, page tabs.
  book(g) {
    const cover = canvasTex("deskBookCover", 512, 736, (c, w, h) => {
      c.fillStyle = "#12754f"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { c.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)"; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      c.strokeStyle = "#f4c542"; c.lineWidth = 10; c.strokeRect(34, 34, w - 68, h - 68);
      c.lineWidth = 3; c.strokeRect(54, 54, w - 108, h - 108);
      c.fillStyle = "#f4c542";
      for (const [x, y] of [[54, 54], [w - 54, 54], [54, h - 54], [w - 54, h - 54]]) { c.beginPath(); c.arc(x, y, 15, 0, 7); c.fill(); }
      c.font = "bold 84px Georgia, 'Times New Roman', serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("STORIES", w / 2, 150);
      c.fillRect(150, 208, w - 300, 6);
      c.save(); c.translate(w / 2, h * 0.76); // a gold star in a ring
      c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 88, 0, 7); c.stroke();
      c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 26 : 64, a = (i / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
      c.restore();
    });
    const cloth = mat("deskBookCloth", 0x12754f, 0.6);
    const art = M("deskBookArt", { map: cover, roughness: 0.5, emissive: 0xffffff, emissiveMap: cover, emissiveIntensity: 0.12 });
    const edgeU = M("deskBookPagesU", { map: pagesTex("deskBookPagesUTex", "#f4ecd6", "#b9a67c", false, 60), roughness: 0.9 });
    const edgeV = M("deskBookPagesV", { map: pagesTex("deskBookPagesVTex", "#f4ecd6", "#b9a67c", true, 60), roughness: 0.9 });
    RB(g, 0.63, 0.92, 0.3, 0.008, [edgeU, edgeU, edgeV, edgeV, edgeU, edgeU], 0, 0.49, 0, 1);
    RB(g, 0.69, 0.98, 0.036, 0.014, [cloth, cloth, cloth, cloth, art, cloth], 0.005, 0.49, 0.166, 3);
    RB(g, 0.69, 0.98, 0.036, 0.014, cloth, 0.005, 0.49, -0.166, 3);
    C(g, 0.184, 0.184, 0.98, cloth, -0.325, 0.49, 0, 24).scale.x = 0.3; // rounded spine
    const gilt = gold("deskBookGold");
    for (const y of [0.14, 0.22, 0.76, 0.84]) C(g, 0.188, 0.188, 0.022, gilt, -0.325, y, 0, 24).scale.x = 0.31;
    [[0.74, 0xff4f9a, -0.07], [0.6, 0xffd21f, 0.02], [0.45, 0x35c8f0, 0.09]].forEach(([y, col, z]) => {
      RB(g, 0.09, 0.06, 0.006, 0.003, mat("deskBookTab" + col, col, 0.6, 0, { emissive: col, emissiveIntensity: 0.15 }), 0.34, y, z, 1);
    });
    eyesAt(g, 0.085, [[-0.105, 0.56, 0.186], [0.115, 0.56, 0.186]]);
    g.rotation.y = -0.34;
  },
  // Chunky desk calculator on a wedge body: big LCD with digits, white number keys, orange operators, green equals.
  calculator(g) {
    // side profile (x = depth toward the viewer, y = height), extruded across the width
    const s = new THREE.Shape();
    s.moveTo(0.21, 0.03); s.quadraticCurveTo(0.25, 0.03, 0.25, 0.07); s.lineTo(0.25, 0.09); s.lineTo(-0.13, 0.875); s.quadraticCurveTo(-0.145, 0.9, -0.18, 0.9);
    s.lineTo(-0.2, 0.9); s.quadraticCurveTo(-0.24, 0.9, -0.242, 0.86); s.lineTo(-0.26, 0.07); s.quadraticCurveTo(-0.26, 0.03, -0.22, 0.03); s.lineTo(0.21, 0.03);
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 8 });
    body.rotateY(-Math.PI / 2); body.translate(0.35, 0, 0);
    add(g, body, gloss("deskCalcBody", 0x3558d6, 0.3));
    // everything on the sloped face lives in `f`: x across, y up the slope, z out of the face
    const f = sub(g, 0, 0.103, 0.277); f.rotation.x = -Math.atan2(0.38, 0.785);
    RB(f, 0.64, 0.19, 0.03, 0.02, gloss("deskCalcBezel", 0x1b2238, 0.3), 0, 0.755, 0.006, 3);
    const lcd = canvasTex("deskCalcLcd", 512, 128, (c, w, h) => {
      c.fillStyle = "#b7cfae"; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(40,60,45,0.13)"; c.font = "italic bold 104px 'Courier New', monospace"; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText("8888888", w - 18, h / 2 + 6);
      c.fillStyle = "#16241b"; c.fillText("12345", w - 18, h / 2 + 6);
    });
    const dark = mat("deskCalcLcdEdge", 0x1b2238, 0.4);
    B(f, 0.56, 0.125, 0.01, [dark, dark, dark, dark, M("deskCalcLcd", { map: lcd, roughness: 0.25, emissive: 0xffffff, emissiveMap: lcd, emissiveIntensity: 0.25 }), dark], 0, 0.755, 0.021);
    const keyTex = (ch: string, bg: string, fg: string) => canvasTex("deskCalcKey_" + ch + bg, 128, 96, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = "bold 66px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, w / 2, h / 2 + 4);
    });
    ["0.=+", "123-", "456x", "789/"].forEach((row, r) => [...row].forEach((ch, col) => {
      const bg = ch === "=" ? 0x2fbf5a : col === 3 ? 0xff8a1f : 0xf6f3ea, light = bg === 0xf6f3ea;
      const label = ch === "x" ? "\u00d7" : ch === "/" ? "\u00f7" : ch === "-" ? "\u2212" : ch;
      const side = M("deskCalcKeyBody" + bg, { color: bg, roughness: 0.4, clearcoat: 0.4 }, Phys);
      const top = M("deskCalcKeyTop" + ch, { map: keyTex(label, css(bg), light ? "#27304d" : "#ffffff"), roughness: 0.4, clearcoat: 0.4 }, Phys);
      RB(f, 0.132, 0.094, 0.07, 0.022, [side, side, side, side, top, side], (col - 1.5) * 0.162, 0.08 + r * 0.115, 0.02, 3);
    }));
    eyesAt(f, 0.068, [[-0.1, 0.575, 0.012, 0, 0.436, 0.9], [0.1, 0.575, 0.012, 0, 0.436, 0.9]]);
    g.rotation.y = -0.12;
  },
  // Classic red stapler seen from the side, jaw a little open: black base with a steel anvil, steel magazine, hinge pin, staples beside it.
  stapler(g) {
    const black = gloss("deskStaplerBase", 0x2a2d36, 0.4), steel = silver("deskStaplerSteel");
    RB(g, 1.1, 0.07, 0.3, 0.03, black, 0, 0.035, 0, 4);
    RB(g, 0.17, 0.014, 0.17, 0.006, steel, 0.42, 0.074, 0, 2);          // anvil plate
    RB(g, 0.2, 0.25, 0.3, 0.05, black, -0.43, 0.125, 0, 4);             // hinge tower
    const hx = -0.43, hy = 0.2;
    C(g, 0.045, 0.045, 0.335, steel, hx, hy + 0.03, 0, 20).rotation.x = Math.PI / 2; // hinge pin through the cover
    const mag = sub(g, hx, hy, 0); mag.rotation.z = 0.07;
    RB(mag, 0.93, 0.07, 0.15, 0.015, steel, 0.445, -0.02, 0, 2);        // staple magazine
    RB(mag, 0.03, 0.1, 0.16, 0.01, steel, 0.9, -0.03, 0, 2);            // its nose plate
    const top = sub(g, hx, hy, 0); top.rotation.z = 0.135;
    const s = new THREE.Shape();
    s.moveTo(-0.1, 0.03); s.lineTo(0.85, 0.03); s.lineTo(0.86, -0.045); s.lineTo(0.94, -0.045); s.quadraticCurveTo(0.99, -0.02, 0.985, 0.07);
    s.quadraticCurveTo(0.975, 0.19, 0.84, 0.2); s.quadraticCurveTo(0.4, 0.245, 0.0, 0.17); s.quadraticCurveTo(-0.11, 0.15, -0.12, 0.08); s.lineTo(-0.1, 0.03);
    const cover = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 16 });
    cover.translate(0, 0, -0.1);
    add(top, cover, gloss("deskStaplerRed", 0xe01f2d, 0.2));
    RB(top, 0.34, 0.02, 0.15, 0.01, mat("deskStaplerGrip", 0x9c0f1c, 0.7), 0.6, 0.245, 0, 2).rotation.z = -0.04; // thumb pad
    // a strip of staples and two strays on the plate
    const strip = sub(g, 0.05, 0, 0.32); strip.rotation.y = 0.35;
    RB(strip, 0.3, 0.034, 0.04, 0.004, steel, 0, 0.017, 0, 1);
    eyesAt(top, 0.062, [[0.5, 0.115, 0.132], [0.68, 0.115, 0.132]]);
    // the press first shuts the cover onto the magazine, then the stapler crumples (game.ts squash): the cover turns
    // about the hinge pin from its open tilt to lying on the magazine, which brings its top down by about a fifth
    g.userData.hinge = { obj: top, open: top.rotation.z, closed: 0.06, drop: 0.2 };
    g.rotation.y = -0.22;
  },
  // School bag (finale): arched blue backpack with a yellow front pocket, zips, grab handle, padded straps, a pencil and ruler in one side pocket and a bottle in the other, a gold star charm.
  schoolbag(g) {
    /** Front outline of a bag panel: flat bottom, arched top, sides leaning in a little. */
    const outline = (w: number, h: number, rt: number, rb: number, y0: number, k = 0.93) => {
      const s = new THREE.Shape(), x = w / 2, xt = x * k;
      s.moveTo(-x + rb, y0); s.lineTo(x - rb, y0); s.quadraticCurveTo(x, y0, x, y0 + rb); s.lineTo(xt, y0 + h - rt);
      s.bezierCurveTo(xt, y0 + h - rt * 0.45, xt - rt * 0.55, y0 + h, xt - rt, y0 + h); s.lineTo(-xt + rt, y0 + h);
      s.bezierCurveTo(-xt + rt * 0.55, y0 + h, -xt, y0 + h - rt * 0.45, -xt, y0 + h - rt); s.lineTo(-x, y0 + rb); s.quadraticCurveTo(-x, y0, -x + rb, y0);
      return s;
    };
    const panel = (s: THREE.Shape, depth: number, bevel: number, thick: number) =>
      xyUV(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: thick, bevelSegments: 6, curveSegments: 18 }), 1.1, 1.1);
    const blue = M("deskBagBlue", { map: fabricTex("deskBagBlueTex", "#2458e6", "#0e2c8f", "#16307e"), roughness: 0.75, sheen: 0.5, sheenColor: 0x9db8ff }, Phys);
    const yellow = M("deskBagYellow", { map: fabricTex("deskBagYellowTex", "#ffb81f", "#b56a00"), roughness: 0.75, sheen: 0.4, sheenColor: 0xfff0b8 }, Phys);
    const navy = mat("deskBagNavy", 0x16307e, 0.8), red = mat("deskBagRed", 0xe8343f, 0.55), steel = silver("deskBagZip");
    const zc = 0.21; // z of the main front panel
    add(g, panel(outline(0.84, 0.9, 0.32, 0.12, 0.07), 0.34, 0.07, 0.09), blue, 0, 0, -0.22);
    // main zip: runs over the arch around the side wall
    const zipPts = outline(0.98, 1.04, 0.39, 0.19, 0).getPoints(30).filter((p) => p.y > 0.42).map((p) => V3(p.x, p.y, 0.09));
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 60, 0.024, 8), red);
    for (const [x, y, rz] of [[0.3, 0.955, -0.9], [0.385, 0.86, -0.5]]) {
      const pull = sub(g, x, y, 0.105); pull.rotation.z = rz;
      RB(pull, 0.035, 0.11, 0.03, 0.01, steel, 0.03, 0, 0.02, 2);
    }
    // front pocket with its own zip, an ABC patch and a star charm on the zip pull
    add(g, panel(outline(0.6, 0.44, 0.13, 0.08, 0.1, 0.96), 0.07, 0.04, 0.05), yellow, 0, 0, zc + 0.02);
    const pz = zc + 0.142;
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(-0.25, 0.43, pz), V3(0, 0.485, pz), V3(0.25, 0.43, pz)), 20, 0.014, 8), navy);
    RB(g, 0.03, 0.07, 0.016, 0.006, steel, 0.24, 0.4, pz + 0.012, 2);
    add(g, new THREE.TorusGeometry(0.022, 0.006, 6, 14), steel, 0.24, 0.345, pz + 0.012);
    const star = new THREE.ExtrudeGeometry(starShape(0.062, 0.03), { depth: 0.014, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
    add(g, star, gold("deskBagStar"), 0.24, 0.265, pz + 0.004).rotation.z = 0.2;
    const patch = canvasTex("deskBagPatch", 256, 128, (c, w, h) => {
      c.fillStyle = "#fbf7ee"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e8343f"; c.lineWidth = 8; c.setLineDash([14, 9]); c.strokeRect(10, 10, w - 20, h - 20);
      c.font = "bold 84px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      ["A", "B", "C"].forEach((ch, i) => { c.fillStyle = ["#e8343f", "#2458e6", "#1fa64a"][i]; c.fillText(ch, 62 + i * 66, h / 2 + 6); });
    });
    const white = mat("deskBagPatchEdge", 0xfbf7ee, 0.7);
    RB(g, 0.27, 0.135, 0.012, 0.005, [white, white, white, white, M("deskBagPatch", { map: patch, roughness: 0.7 }), white], -0.06, 0.25, pz, 2).rotation.z = 0.05;
    // grab handle
    add(g, new THREE.TorusGeometry(0.11, 0.028, 10, 24, Math.PI), navy, 0, 1.02, -0.1);
    for (const sd of [-1, 1]) RB(g, 0.08, 0.05, 0.08, 0.015, red, sd * 0.11, 1.035, -0.1, 2);
    // padded shoulder straps looping out behind
    for (const sd of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([V3(sd * 0.2, 1.0, -0.3), V3(sd * 0.47, 0.82, -0.37), V3(sd * 0.57, 0.45, -0.34), V3(sd * 0.44, 0.1, -0.27)]);
      add(g, new THREE.TubeGeometry(path, 28, 0.045, 10), navy);
    }
    // side pockets: pencil and ruler on one side, a drink bottle on the other
    RB(g, 0.16, 0.34, 0.3, 0.06, yellow, 0.455, 0.19, -0.06, 4);
    const pc = pencil(g, 0xffc21a, 0.52, 0.036, "sharp", 0x33333c); pc.position.set(0.5, 0.3, -0.02); pc.rotation.z = -0.14;
    const ruler = canvasTex("deskBagRuler", 64, 256, (c, w, h) => {
      c.fillStyle = "#35c8f0"; c.fillRect(0, 0, w, h); c.fillStyle = "#0b4f6b";
      for (let i = 0; i < 26; i++) c.fillRect(0, i * 10 + 3, i % 5 ? 16 : 30, 2);
    });
    const rl = B(g, 0.014, 0.52, 0.09, M("deskBagRuler", { map: ruler, roughness: 0.3, emissive: 0x0a5a78, emissiveIntensity: 0.3 }), 0.5, 0.52, -0.13); rl.rotation.z = -0.05;
    RB(g, 0.16, 0.34, 0.3, 0.06, yellow, -0.455, 0.19, -0.06, 4);
    C(g, 0.075, 0.075, 0.4, gloss("deskBagBottle", 0x19c2a8, 0.2), -0.5, 0.42, -0.06, 24);
    C(g, 0.045, 0.06, 0.07, gloss("deskBagBottleCap", 0xfbf7ee, 0.3), -0.5, 0.655, -0.06, 20);
    eyesAt(g, 0.1, [[-0.13, 0.77, zc + 0.006], [0.13, 0.77, zc + 0.006]]);
    g.rotation.y = -0.14;
  },
};
