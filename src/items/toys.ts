// Zone 3: Keycaps & Toys. Plastic that creaks, then snaps and scatters.
import {
  THREE, M, Phys, V3, add, S, C, B, RB, lathe, sub, mat, gloss, gold, silver, taper, pointInShape, keycap,
  RoundedBoxGeometry, woodTex, labelTex, canvasTex, type Builder,
} from "./kit";

export const toys: Record<string, Builder> = {
  // One big keycap on a clear display wedge so the legend on top faces the viewer.
  keycap(g) {
    const tri = new THREE.Shape(); tri.moveTo(-0.5, 0); tri.lineTo(0.5, 0); tri.lineTo(0.5, 0.62); tri.lineTo(-0.5, 0.06); tri.closePath();
    const wedge = new THREE.ExtrudeGeometry(tri, { depth: 0.95, bevelEnabled: false });
    wedge.rotateY(Math.PI / 2); wedge.translate(-0.475, 0, 0); // high at the back, low at the front
    add(g, wedge, M("acrylic", { color: 0xeaf6ff, roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false, clearcoat: 1 }, Phys));
    const tilt = Math.atan2(0.56, 1.0);
    const s = sub(g, 0, 0.34, 0); s.rotation.x = tilt;
    keycap(s, 0, 0, 0, 0.92, 0xb39cff, "A");
    const lip = RB(g, 0.9, 0.07, 0.05, 0.02, gloss("acrylicLip", 0xdfefff, 0.1), 0, 0.105, 0.44, 2); lip.rotation.x = tilt;
  },
  crayons(g) {
    RB(g, 0.74, 0.46, 0.26, 0.03, M("crayonBox", { map: labelTex("crayLbl", "CRAYONS", "#2fae55", "#ffffff", "#ffd23f"), roughness: 0.6 }), 0, 0.23, 0, 2);
    const cols = ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#ec407a", "#6d4c41"];
    cols.forEach((c, i) => {
      const x = -0.29 + i * 0.083, h = 0.3 + (i % 3) * 0.05, n = parseInt(c.slice(1), 16);
      C(g, 0.034, 0.034, h, M("crayWrap" + c, { map: labelTex("crayW" + c, "", c, "#000", "#222"), roughness: 0.7 }), x, 0.3 + h / 2, 0, 12);
      add(g, new THREE.ConeGeometry(0.034, 0.08, 12), gloss("crayon" + c, n, 0.5, { clearcoat: 0.3 }), x, 0.34 + h, 0);
    });
  },
  // Heart-shaped bubble popper in rainbow rows.
  popper(g) {
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.42); heart.bezierCurveTo(-0.5, -0.05, -0.5, 0.35, -0.22, 0.4); heart.bezierCurveTo(-0.08, 0.42, 0, 0.32, 0, 0.25);
    heart.bezierCurveTo(0, 0.32, 0.08, 0.42, 0.22, 0.4); heart.bezierCurveTo(0.5, 0.35, 0.5, -0.05, 0, -0.42);
    const tiltGrp = sub(g, 0, 0.08, 0); tiltGrp.rotation.x = 0.5; tiltGrp.position.y = 0.26; // propped up so the bubbles face the viewer
    const base = add(tiltGrp, new THREE.ExtrudeGeometry(heart, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }), gloss("popBase", 0xffffff, 0.4, { clearcoat: 0.5 }), 0, 0.03, 0);
    base.rotation.x = -Math.PI / 2;
    const cols = [0xff5c8a, 0xffb02e, 0xffe14d, 0x5ad66f, 0x4fa8ff, 0xb06cff];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const x = -0.36 + c * 0.12, z = -0.36 + r * 0.12;
      if (!pointInShape(heart, x, -z)) continue;
      add(tiltGrp, new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), gloss("pop" + cols[r % 6], cols[r % 6], 0.35, { clearcoat: 0.6 }), x, 0.14, z);
    }
    RB(g, 0.5, 0.2, 0.2, 0.04, M("board", { map: woodTex(), roughness: 0.7 }), 0, 0.1, -0.22, 2);
  },
  // 3x3 puzzle cube built from 27 rounded cubies with glossy stickers.
  cube(g) {
    const body = mat("cubeBlack", 0x151515, 0.4);
    const cols = [0xffffff, 0xffd500, 0xb71234, 0xff5800, 0x0046ad, 0x009b48];
    const st = (i: number) => gloss("sticker" + cols[i % 6], cols[i % 6], 0.25, { clearcoat: 0.6 });
    let n = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
      const x = -0.23 + a * 0.23, y = 0.12 + b * 0.23, z = -0.23 + c * 0.23;
      RB(g, 0.22, 0.22, 0.22, 0.035, body, x, y, z, 2);
      if (c === 2) RB(g, 0.18, 0.18, 0.02, 0.02, st(n++), x, y, z + 0.115, 2);
      if (b === 2) RB(g, 0.18, 0.02, 0.18, 0.02, st(n++ + 2), x, y + 0.115, z, 2);
      if (a === 2) RB(g, 0.02, 0.18, 0.18, 0.02, st(n++ + 4), x + 0.115, y, z, 2);
    }
    g.rotation.y = -0.5;
  },
  toycar(g) {
    const red = gloss("carRed", 0xe53935, 0.25, { metalness: 0.4 });
    const glassM = gloss("carGlass", 0x9fd8ff, 0.05, { metalness: 0.2 });
    RB(g, 1.0, 0.24, 0.5, 0.1, red, 0, 0.27, 0, 4);
    RB(g, 0.52, 0.22, 0.44, 0.09, red, -0.08, 0.47, 0, 4);
    RB(g, 0.03, 0.14, 0.36, 0.01, glassM, 0.185, 0.47, 0, 2).rotation.z = -0.25;   // windshield
    RB(g, 0.03, 0.14, 0.36, 0.01, glassM, -0.345, 0.47, 0, 2).rotation.z = 0.25;   // rear window
    for (const s of [-1, 1]) RB(g, 0.36, 0.13, 0.02, 0.01, glassM, -0.08, 0.48, s * 0.215, 2);
    const light = mat("@headlight", 0xfff6c8, 0.2, 0, { emissive: 0xfff1a8, emissiveIntensity: 0.9 });
    for (const s of [-1, 1]) C(g, 0.045, 0.045, 0.02, light, 0.5, 0.29, s * 0.15, 16).rotation.z = Math.PI / 2;
    RB(g, 0.06, 0.06, 0.52, 0.02, silver("chromeTrim"), 0.52, 0.18, 0, 2);
    RB(g, 0.06, 0.06, 0.52, 0.02, silver("chromeTrim"), -0.52, 0.18, 0, 2);
    const tire = mat("tire", 0x151515, 0.85), hub = silver("hub");
    for (const [x, z] of [[0.3, 0.25], [-0.3, 0.25], [0.3, -0.25], [-0.3, -0.25]]) {
      C(g, 0.14, 0.14, 0.1, tire, x, 0.14, z, 24).rotation.x = Math.PI / 2;
      C(g, 0.07, 0.07, 0.11, hub, x, 0.14, z, 16).rotation.x = Math.PI / 2;
    }
    g.rotation.y = 0.35;
  },
  gamepad(g) {
    const p = sub(g, 0, 0.1, 0); p.rotation.x = 0.55; p.position.y = 0.2; p.scale.setScalar(1.3); // propped up so the buttons face the viewer
    const body = gloss("padBody", 0x7b5cff, 0.4, { clearcoat: 0.5 });
    RB(p, 0.78, 0.2, 0.42, 0.09, body, 0, 0.13, 0, 4);
    for (const s of [-1, 1]) S(p, 0.2, body, s * 0.36, 0.12, 0.1, 1, 0.55, 1.2).rotation.y = s * 0.3;
    [0x4caf50, 0xf44336, 0x2196f3, 0xffeb3b].forEach((c, i) => S(p, 0.04, gloss("btn" + c, c, 0.2), 0.26 + [0, 0.07, -0.07, 0][i], 0.24, [-0.07, 0, 0, 0.07][i], 1, 0.6, 1, 14, 10));
    const dark = mat("padDark", 0x1e1e24, 0.4);
    RB(p, 0.17, 0.04, 0.055, 0.015, dark, -0.26, 0.24, 0, 2); RB(p, 0.055, 0.04, 0.17, 0.015, dark, -0.26, 0.24, 0, 2);
    for (const x of [-0.1, 0.1]) { C(p, 0.05, 0.06, 0.05, dark, x, 0.26, 0.1, 16); C(p, 0.06, 0.06, 0.02, dark, x, 0.29, 0.1, 16); }
    RB(g, 0.5, 0.16, 0.2, 0.04, M("board", { map: woodTex(), roughness: 0.7 }), 0, 0.08, -0.26, 2);
  },
  // Wobbly tower of pastel keycaps spelling HELLO!
  keytower(g) {
    const cols = [0xffb8d4, 0xa8e4ff, 0xffe98a, 0xbdf0a0, 0xd6c6ff, 0xffc79a];
    ["H", "E", "L", "L", "O", "!"].forEach((ch, i) => keycap(g, (i % 2) * 0.05 - 0.025, i * 0.205, 0, 0.42, cols[i], ch, Math.sin(i * 2.1) * 0.25));
  },
  clock(g) {
    const red = gloss("clockRed", 0xd32f2f, 0.25, { metalness: 0.5 });
    C(g, 0.36, 0.36, 0.22, red, 0, 0.5, 0, 48).rotation.x = Math.PI / 2;
    const dialTex = canvasTex("dialTex", 256, 256, (c, w) => {
      c.fillStyle = "#faf7ef"; c.fillRect(0, 0, w, w); c.fillStyle = "#222";
      for (let i = 0; i < 12; i++) { c.save(); c.translate(w / 2, w / 2); c.rotate((i / 12) * Math.PI * 2); c.fillRect(-3, -w * 0.45, 6, i % 3 ? 14 : 26); c.restore(); }
    });
    const dial = add(g, new THREE.CircleGeometry(0.3, 48), M("dial", { map: dialTex, roughness: 0.4 }), 0, 0.5, 0.112); dial.castShadow = false;
    const hand = mat("hand", 0x111111, 0.4);
    B(g, 0.02, 0.2, 0.01, hand, 0, 0.58, 0.118); B(g, 0.15, 0.02, 0.01, hand, 0.06, 0.5, 0.118);
    add(g, new THREE.CircleGeometry(0.31, 48), M("dialGlass", { color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, roughness: 0.02, clearcoat: 1 }, Phys), 0, 0.5, 0.125).castShadow = false;
    const bell = silver("bell");
    for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.13, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), bell, s * 0.22, 0.82, 0).rotation.z = -s * 0.4;
    C(g, 0.012, 0.012, 0.18, bell, 0, 0.9, 0, 8); S(g, 0.03, bell, 0, 0.98, 0, 1, 1, 1, 10, 8);
    for (const s of [-1, 1]) C(g, 0.03, 0.03, 0.24, red, s * 0.22, 0.12, 0, 8).rotation.z = s * 0.4;
  },
  globe(g) {
    lathe(g, [[0, 0], [0.42, 0], [0.42, 0.04], [0.38, 0.16], [0.4, 0.2], [0.33, 0.24], [0, 0.24]], M("globeBase", { map: woodTex(), roughness: 0.5, clearcoat: 0.5 }, Phys), 48);
    add(g, new THREE.TorusGeometry(0.385, 0.02, 8, 48), gold("goldTrim"), 0, 0.18, 0).rotation.x = Math.PI / 2;
    S(g, 0.3, mat("snow", 0xffffff, 0.9), 0, 0.27, 0, 1.1, 0.2, 1.1);
    add(g, new THREE.ConeGeometry(0.12, 0.3, 14), mat("tree", 0x2e7d32, 0.7), -0.08, 0.45, 0);
    S(g, 0.06, mat("snowman", 0xffffff, 0.9), 0.12, 0.35, 0.05); S(g, 0.045, mat("snowman", 0xffffff, 0.9), 0.12, 0.44, 0.05);
    const flake = mat("@flake", 0xffffff, 0.5, 0, { emissive: 0xffffff, emissiveIntensity: 0.4 });
    for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 0.05 + (i % 5) * 0.05; S(g, 0.012, flake, Math.cos(a) * r, 0.42 + (i % 7) * 0.06, Math.sin(a) * r, 1, 1, 1, 6, 4); }
    S(g, 0.4, M("globeGlass", { color: 0xe8f7ff, roughness: 0.02, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide }, Phys), 0, 0.6, 0);
  },
  // Pastel mechanical keyboard, propped up so the keys face the viewer.
  keyboard(g) {
    const k = sub(g, 0, 0.3, 0); k.rotation.x = 0.6;
    RB(k, 1.34, 0.14, 0.58, 0.05, gloss("kbCase", 0xf4f1ec, 0.4, { clearcoat: 0.3 }), 0, 0.07, 0, 3);
    const cols = [0xffb8d4, 0xa8e4ff, 0xffe98a, 0xd6c6ff];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) {
      const accent = r === 0 && c === 0 ? 0xff5c8a : r === 2 && c === 10 ? 0xffd23f : cols[(r + c) % 4];
      add(k, taper(new RoundedBoxGeometry(0.095, 0.08, 0.095, 2, 0.02), 0.8), M("capBody" + accent, { color: accent, roughness: 0.42, clearcoat: 0.35 }, Phys), -0.55 + c * 0.11, 0.18, -0.2 + r * 0.115);
    }
    add(k, taper(new RoundedBoxGeometry(0.55, 0.08, 0.095, 2, 0.02), 0.9), M("capBody" + 0xffffff, { color: 0xffffff, roughness: 0.42, clearcoat: 0.35 }, Phys), 0, 0.18, 0.26);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0.5, -0.2), V3(0, 0.3, -0.45), V3(0.25, 0.03, -0.5)]), 12, 0.02, 8), mat("cable", 0x333333, 0.6));
    RB(g, 0.9, 0.24, 0.16, 0.04, M("board", { map: woodTex(), roughness: 0.7 }), 0, 0.12, -0.2, 2);
  },
};
