// Zone 1: Crunchy Snacks. Brittle things that crack and crumble almost at once.
import {
  THREE, M, Phys, add, S, C, B, RB, lathe, sub, mat, gloss, gold, pillowProfile, pillowCyl, domeGeo, flute, planarUV, chipGeo, eggGeo, eyesAt,
  starShape, dustTex, cookieTopTex, crumbTex, honeyTex, swirlTex, labelTex, canvasTex, type Builder, type G,
} from "./kit";

// ----- cookie -----
/** Chunky cookie: irregular outline, bumpy top, top-down baked texture. `half` builds one broken half (x >= 0). */
function cookieGeo(r: number, h: number, phase: number, half = false) {
  const prof = pillowProfile(r, h, h * 0.45, 0.02);
  const seg = half ? 30 : 60;
  const geo = new THREE.LatheGeometry(prof, seg, 0, half ? Math.PI : Math.PI * 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x), rad = Math.hypot(x, z) / r;
    const wob = 1 + (0.04 * Math.sin(3 * ang + phase) + 0.03 * Math.sin(5 * ang + phase * 2.1) + 0.015 * Math.sin(11 * ang + phase * 0.7)) * rad;
    const bump = y > h * 0.5 ? (0.02 * Math.sin(x * 21 + phase) * Math.cos(z * 17 + phase * 1.3) + 0.012 * Math.sin(x * 43 + z * 39 + phase)) * (1 - rad * rad * 0.6) : 0;
    pos.setXYZ(i, x * wob, y + bump, z * wob);
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
  planarUV(geo, r * 2.2);
  return { geo, n: prof.length, seg };
}
/** Flat cap that closes the broken side of a half cookie (shows the crumb inside). */
function cookieCut(c: { geo: THREE.BufferGeometry; n: number; seg: number }, r: number, h: number) {
  const pos = c.geo.attributes.position as THREE.BufferAttribute, pts: THREE.Vector2[] = [];
  for (let j = 0; j < c.n; j++) pts.push(new THREE.Vector2(pos.getZ(j), pos.getY(j)));                       // phi = 0 edge, bottom -> top
  for (let j = c.n - 2; j >= 1; j--) pts.push(new THREE.Vector2(pos.getZ(c.seg * c.n + j), pos.getY(c.seg * c.n + j))); // phi = PI edge, top -> bottom
  const cap = new THREE.ShapeGeometry(new THREE.Shape(pts));
  const cp = cap.attributes.position as THREE.BufferAttribute, uv = cap.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) uv.setXY(i, cp.getX(i) / (2 * r) + 0.5, cp.getY(i) / h);
  cap.rotateY(-Math.PI / 2); // shape x -> world z; the face looks toward -x (outside of the half)
  return cap;
}
function chunks(g: G, geo: THREE.BufferGeometry, m: THREE.Material, r: number, y: number, n: number, phase: number, half = false) {
  for (let k = 0; k < n; k++) {
    const a = half ? 0.25 + ((k * 0.618 + phase) % 1) * (Math.PI - 0.5) : phase + k * 2.4;
    const rr = r * (0.18 + 0.62 * ((k * 0.37 + phase) % 1));
    const c = add(g, geo, m, Math.sin(a) * rr, y, Math.cos(a) * rr);
    c.scale.set(0.05 + (k % 3) * 0.012, 0.03, 0.045); c.rotation.set(k, k * 1.7, k * 0.6);
  }
}

export const snacks: Record<string, Builder> = {
  // Speckled brown egg in a white egg cup.
  egg(g) {
    lathe(g, [[0, 0], [0.22, 0], [0.22, 0.03], [0.1, 0.08], [0.09, 0.14], [0.2, 0.2], [0.24, 0.34], [0.22, 0.34], [0.18, 0.22], [0, 0.2]], gloss("eggCup", 0xfbfaf7, 0.25), 40);
    add(g, eggGeo(0.25), M("eggShell", { map: dustTex("eggTex", "#e8c39a", ["#c9935e", "#b07a46", "#f4dcbf"], 900), roughness: 0.6 }), 0, 0.16, 0);
  },
  // A loose pile of potato chips, the way they fall out of the bag: every chip a different size, curl and tilt.
  chips(g) {
    const tex = canvasTex("chipGold", 256, 256, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "#ecb840"); gr.addColorStop(0.7, "#e2a634"); gr.addColorStop(0.9, "#d08a26"); gr.addColorStop(1, "#b36e1a");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) { // toasted patches
        c.fillStyle = "rgba(196,126,38,0.16)"; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 12 + Math.random() * 22, 0, 7); c.fill();
      }
      for (let i = 0; i < 30; i++) { // oil blisters: a pale bubble with a darker edge
        const x = Math.random() * w, y = Math.random() * h, r = 3 + Math.random() * 6;
        c.fillStyle = "rgba(255,224,128,0.5)"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        c.strokeStyle = "rgba(186,122,36,0.4)"; c.lineWidth = 1; c.stroke();
      }
      for (let i = 0; i < 260; i++) { // salt and darker specks
        c.fillStyle = i % 4 ? "rgba(255,255,255,0.75)" : "rgba(150,92,24,0.6)"; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
      }
    });
    // lit a little by its own colours, so undersides stay golden instead of going dark (thin chips let light through)
    const m = M("chipGold", { map: tex, roughness: 0.58, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 });
    // [x, y, z, radius, curl, tiltX, tiltZ, turn]
    const pile = [
      [-0.2, 0.06, 0.05, 0.3, 0.07, 0.12, -0.1, 0.4], [0.22, 0.07, -0.06, 0.31, 0.08, -0.15, 0.12, 1.9], [0.02, 0.07, 0.24, 0.28, 0.06, 0.2, 0.05, 3.1],
      [-0.02, 0.08, -0.24, 0.29, 0.08, -0.18, -0.08, 4.4],
      [-0.12, 0.17, -0.02, 0.3, 0.09, 0.3, 0.25, 0.9], [0.14, 0.19, 0.08, 0.27, 0.07, -0.35, 0.2, 2.6], [0.0, 0.21, -0.1, 0.26, 0.08, 0.28, -0.3, 5.2],
      [-0.04, 0.3, 0.04, 0.27, 0.09, -0.2, 0.32, 1.4], [0.06, 0.46, -0.1, 0.24, 0.07, 1.0, 0, 0],
    ];
    pile.forEach(([x, y, z, r, curl, tx, tz, turn], i) => {
      const c = add(g, chipGeo(r, curl, i + 1), m, x, y, z); c.rotation.set(tx, turn, tz, "YXZ");
      // the top chip is propped up toward the viewer and wears the eyes (in its own frame: the chip's face is +Y)
      if (i === pile.length - 1) eyesAt(c, 0.095, [[-0.095, 0.015, 0.01, 0, 1, 0], [0.095, 0.015, 0.01, 0, 1, 0]]);
    });
    // one leaning on the pile, one that slid off, and a few crumbs
    add(g, chipGeo(0.27, 0.08, 21), m, 0.5, 0.2, 0.16).rotation.set(0.2, 0.6, -1.05, "YXZ");
    add(g, chipGeo(0.25, 0.06, 22), m, -0.52, 0.05, 0.3).rotation.set(0.1, 2.2, 0.12, "YXZ");
    for (const [x, z, s] of [[0.3, 0.5, 0.05], [-0.2, 0.55, 0.04], [0.62, -0.2, 0.045], [-0.62, -0.1, 0.035], [0.05, 0.62, 0.03]]) {
      add(g, chipGeo(s, s * 0.2, 30 + x * 10), m, x, 0.012, z).rotation.y = x * 9;
    }
  },
  // Chunky chocolate-chip cookies: two stacked, one broken in half so the crumb and melted chocolate show.
  cookie(g) {
    const top = M("cookieTop", { map: cookieTopTex(), roughness: 0.82 });
    const crumb = M("cookieCrumb", { map: crumbTex(), roughness: 0.9 });
    const choc = gloss("chocChunk", 0x3a1f10, 0.3);
    const cg = new THREE.DodecahedronGeometry(1, 0); // shared by the chunks and crumbs of this cookie pile only
    const a = sub(g, 0.02, 0, -0.02); add(a, cookieGeo(0.46, 0.15, 0.3).geo, top); chunks(a, cg, choc, 0.46, 0.15, 5, 0.2);
    const b = sub(g, -0.05, 0.14, 0.0); b.rotation.set(0.04, 1.1, -0.03); add(b, cookieGeo(0.43, 0.15, 1.7).geo, top); chunks(b, cg, choc, 0.43, 0.15, 7, 0.55);
    const half = (x: number, y: number, z: number, ry: number, rx: number, phase: number) => {
      const s = sub(g, x, y, z); s.rotation.set(rx, ry, 0);
      const c = cookieGeo(0.42, 0.16, phase, true);
      add(s, c.geo, top); add(s, cookieCut(c, 0.42, 0.16), crumb);
      chunks(s, cg, choc, 0.42, 0.16, 4, phase, true);
      for (const zz of [-0.2, 0.02, 0.22]) S(s, 0.035, choc, -0.004, 0.07 + (zz + 0.2) * 0.08, zz, 0.3, 0.9, 1.3, 10, 8); // melted chocolate on the break
    };
    half(0.0, 0.29, -0.02, Math.PI / 2, 0.05, 2.3);        // on top of the stack, broken side toward the viewer
    half(0.34, 0.0, 0.46, Math.PI / 2 - 0.5, 0, 4.1);      // the other half fell in front
    for (let i = 0; i < 12; i++) { const an = i * 1.3, rr = 0.55 + (i % 4) * 0.07; const c = add(g, cg, i % 3 ? top : choc, Math.cos(an) * rr, 0.015, Math.sin(an) * rr * 0.8 + 0.1); c.scale.setScalar(0.015 + (i % 3) * 0.008); c.rotation.set(i, i * 2, i); }
  },
  // Two plump macarons with ruffled feet and cream, one leaning on the other.
  macaron(g) {
    const one = (grp: G, r: number, key: string, shell: number, fill: number) => {
      const sm = M(key, { color: shell, roughness: 0.55, sheen: 0.4, sheenColor: 0xffffff }, Phys);
      const foot = () => flute(new THREE.TorusGeometry(r - 0.035, 0.022, 8, 56), 44, 0.03);
      add(grp, pillowCyl(r, 0.13, 0.064, 0.0), sm);
      add(grp, foot(), sm, 0, 0.125, 0).rotation.x = Math.PI / 2;
      C(grp, r - 0.045, r - 0.045, 0.08, mat(key + "Fill", fill, 0.6), 0, 0.17, 0, 40);
      add(grp, foot(), sm, 0, 0.215, 0).rotation.x = Math.PI / 2;
      add(grp, pillowCyl(r, 0.15, 0.074, 0.0), sm, 0, 0.21, 0);
    };
    one(sub(g, -0.12, 0, 0), 0.4, "macPink", 0xff9ec7, 0xfff1e0);
    const lean = sub(g, 0.36, 0.3, 0.12); lean.rotation.set(0.15, 0.3, -1.05); one(lean, 0.34, "macMint", 0x9fe3c8, 0xfff8e8);
    const topOne = sub(g, -0.2, 0.36, -0.02); topOne.rotation.y = 0.8; one(topOne, 0.3, "macLemon", 0xffe27a, 0xffffff);
  },
  // Dalgona honeycomb candy with a star stamp, leaning on a short stack of plain dalgona discs.
  dalgona(g) {
    // bubbly, semi-matte sugar: a glossy coat turned the tilted face white in the wide shot
    const honey = M("dalgonaHoney", { map: honeyTex(), roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5 }, Phys);
    const plain = planarUV(pillowCyl(0.24, 0.09, 0.04, 0.01), 0.48);
    for (let i = 0; i < 4; i++) add(g, plain, honey, 0.02 * (i % 2), i * 0.09, -0.33).rotation.y = i * 1.3;
    const disc = add(g, planarUV(pillowCyl(0.45, 0.09, 0.04, 0.01), 0.9), honey, 0, 0.42, -0.1);
    disc.rotation.x = 1.15;
    // the star sits a little below the middle of the face, the eyes in the upper third (face normal 0, 0.41, 0.91)
    const st = add(g, new THREE.ExtrudeGeometry(starShape(0.17, 0.075), { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), mat("dalStar", 0x9a5d1a, 0.6), 0, 0.41, 0.015);
    st.rotation.x = 1.15 - Math.PI / 2;
    eyesAt(g, 0.08, [[-0.12, 0.70, -0.125, 0, 0.41, 0.91], [0.12, 0.70, -0.125, 0, 0.41, 0.91]]);
    C(g, 0.012, 0.012, 0.42, mat("stick", 0xf0e0c0, 0.8), 0.32, 0.18, 0.14, 8).rotation.z = 0.9;
  },
  // Chocolate bars, the top one half out of its wrapper.
  chocolate(g) {
    const ch = gloss("chocGloss", 0x5a3215, 0.3, { clearcoat: 0.45 });
    const bar = (y: number, rot: number, wrapped: boolean) => {
      const grp = sub(g, 0, y, 0); grp.rotation.y = rot;
      RB(grp, 0.9, 0.08, 0.44, 0.02, ch, 0, 0.04, 0, 3);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) RB(grp, 0.16, 0.06, 0.19, 0.025, ch, -0.36 + i * 0.18, 0.11, -0.1 + j * 0.2, 3);
      if (wrapped) {
        RB(grp, 0.46, 0.18, 0.47, 0.02, M("chocWrap", { map: labelTex("chocLbl", "CHOCO", "#7a1426", "#ffd36b", "#ffd36b"), roughness: 0.5 }), 0.23, 0.08, 0, 2);
        RB(grp, 0.08, 0.17, 0.46, 0.01, mat("foil", 0xe6eaee, 0.25, 0.8, { emissive: 0x2c3036, emissiveIntensity: 0.4 }), -0.02, 0.08, 0, 2);
      }
    };
    bar(0, 0, false); bar(0.15, 0.45, true);
  },
  // Peppermint swirl candies in twisted clear wrappers.
  candy(g) {
    const swirl = M("pepSwirl", { map: swirlTex("pepTex", "#e3233c", "#ffffff", 6, 1.2), roughness: 0.1, clearcoat: 1 }, Phys);
    const wrap = M("candyWrap", { color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide }, Phys);
    const one = (x: number, y: number, z: number, s: number, ry: number, rx: number) => {
      const grp = sub(g, x, y, z); grp.rotation.set(rx, ry, 0); grp.scale.setScalar(s);
      add(grp, planarUV(pillowCyl(0.3, 0.16, 0.075, 0.04), 0.6), swirl, 0, -0.08, 0);
      for (const sd of [-1, 1]) {
        const tw = add(grp, flute(new THREE.ConeGeometry(0.2, 0.28, 28, 3, true), 9, 0.22), wrap, sd * 0.43, 0, 0);
        tw.rotation.z = sd * Math.PI / 2; tw.scale.z = 0.45;
      }
    };
    one(0, 0.42, 0, 1.15, 0.2, 1.3);
    one(-0.34, 0.1, 0.3, 0.7, 1.2, 0);
    one(0.38, 0.1, 0.24, 0.7, -0.6, 0);
  },
  // Big swirl lollipop standing in a candy cup, tied with a ribbon.
  lollipop(g) {
    C(g, 0.2, 0.24, 0.16, gloss("lolliCup", 0x8fd3ff, 0.35), 0, 0.08, 0, 32);
    C(g, 0.025, 0.025, 0.55, mat("stickW", 0xffffff, 0.6), 0, 0.42, 0, 12);
    const disc = add(g, planarUV(pillowCyl(0.42, 0.14, 0.07, 0.03), 0.84), M("lolliSwirl", { map: swirlTex("lolliTex", "#ff4f8b", "#ffe14d", 4, 2.2), roughness: 0.08, clearcoat: 1 }, Phys), 0, 0.98, -0.07);
    disc.rotation.x = Math.PI / 2;
    const ribbon = gloss("ribbon", 0x4fc3ff, 0.4);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.06, 0.018, 8, 16), ribbon, s * 0.07, 0.56, 0.03).rotation.y = s * 0.4;
  },
  // Creme brulee: fluted ramekin, glassy burnt-sugar top, raspberries and mint.
  brulee(g) {
    add(g, flute(new THREE.CylinderGeometry(0.46, 0.42, 0.34, 64, 2), 24, 0.025), gloss("ramekin", 0xfbfaf7, 0.25), 0, 0.17, 0);
    add(g, planarUV(new THREE.CylinderGeometry(0.43, 0.43, 0.04, 48), 0.86), M("burntSugar", { map: honeyTex(), color: 0xe09a45, roughness: 0.05, clearcoat: 1 }, Phys), 0, 0.355, 0);
    const rasp = gloss("raspberry", 0xd1124f, 0.4);
    for (const [x, z] of [[0.12, 0.05], [0.02, -0.12], [-0.1, 0.08]]) for (let k = 0; k < 7; k++) S(g, 0.028, rasp, x + Math.cos(k) * 0.035, 0.42 + (k % 2) * 0.03, z + Math.sin(k) * 0.035, 1, 1, 1, 8, 6);
    S(g, 0.07, mat("mint", 0x3fae4a, 0.5), -0.02, 0.43, 0.0, 1.4, 0.2, 0.7, 12, 8).rotation.y = 0.8;
  },
  // Giant chocolate egg on a gold stand, iced with pastel zigzags, bow on top.
  chocegg(g) {
    lathe(g, [[0, 0], [0.3, 0], [0.3, 0.05], [0.14, 0.1], [0.12, 0.18], [0.26, 0.22], [0, 0.22]], gold("goldStand"), 40);
    const icing = canvasTex("eggIcing", 256, 256, (c, w, h) => {
      c.fillStyle = "#6b3a1a"; c.fillRect(0, 0, w, h);
      const cols = ["#ff9ec7", "#9fe3c8", "#fff1a8"];
      cols.forEach((col, k) => { c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * (0.3 + k * 0.2) + ((x / 16) % 2 ? 12 : -12)); c.stroke(); });
      for (let i = 0; i < 90; i++) { c.fillStyle = cols[i % 3]; c.fillRect(Math.random() * w, Math.random() * h, 5, 2); }
    });
    add(g, eggGeo(0.47), M("chocEggIced", { map: icing, roughness: 0.25, clearcoat: 0.7 }, Phys), 0, 0.2, 0);
    const bow = gold("bowGold");
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.09, 0.03, 8, 20), bow, s * 0.1, 1.33, 0).rotation.y = s * 0.5;
    S(g, 0.045, bow, 0, 1.32, 0);
  },
};
