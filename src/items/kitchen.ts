// Zone 11: Kitchen. Cans crumple, crockery shatters, pots and appliances fold.
import {
  THREE, M, Phys, V3, add, S, C, RB, lathe, sub, mat, gloss, gold, silver, glassShell, flute, planarUV, eggGeo, taperTube, eyesAt,
  dustTex, fadeTex, canvasTex, type Builder, type G,
} from "./kit";

const PI = Math.PI;
const tube = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V3(x, y, z)));

/** Lathe from [radius, y] points whose texture runs evenly up the height; the middle of the texture faces the front (+z). */
function latheTex(g: G, pts: number[][], m: THREE.Material, seg = 48) {
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  let lo = Infinity, hi = -Infinity;
  for (const [, y] of pts) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - lo) / (hi - lo || 1));
  uv.needsUpdate = true;
  const o = add(g, geo, m); o.rotation.y = PI;
  return o;
}
/** Printed sleeve around a round body (open tube); the middle of the texture faces the front (+z). */
const wrap = (g: G, rt: number, rb: number, h: number, m: THREE.Material, y: number) => {
  const o = C(g, rt, rb, h, m, 0, y, 0, 56, 1, true); o.rotation.y = PI; return o;
};
/** Brushed stainless steel: fine streaks running round the part. */
const steel = () => M("kitchenSteel", {
  map: canvasTex("kitchenSteelTex", 256, 256, (c, w, h) => {
    c.fillStyle = "#e2e6ea"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      c.globalAlpha = 0.05 + Math.random() * 0.13; c.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#868e98";
      c.fillRect(0, Math.random() * h, w, 0.6 + Math.random() * 1.5);
    }
    c.globalAlpha = 1;
  }), metalness: 0.78, roughness: 0.3, emissive: 0x2c3036, emissiveIntensity: 0.5,
});
const black = () => gloss("kitchenBlack", 0x1b1c21, 0.32);
/** Text with a soft outline, drawn at x and again half a turn round (so the back of a can is not blank). */
function word(c: CanvasRenderingContext2D, text: string, font: string, fill: string, edge: string, w: number, y: number) {
  c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  for (const x of [w * 0.5, 0, w]) { c.strokeStyle = edge; c.lineWidth = 9; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y); }
}
function tomato(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.fillStyle = "#d6201f"; c.beginPath(); c.ellipse(x, y, r * 1.08, r, 0, 0, 7); c.fill();
  c.fillStyle = "rgba(255,255,255,0.45)"; c.beginPath(); c.ellipse(x - r * 0.4, y - r * 0.4, r * 0.24, r * 0.15, -0.6, 0, 7); c.fill();
  c.fillStyle = "#1f8a36"; c.beginPath();
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI * 2 - PI / 2, k = i % 2 ? r * 0.16 : r * 0.55; c.lineTo(x + Math.cos(a) * k, y - r * 0.82 + Math.sin(a) * k * 0.6); }
  c.fill();
}
function limeSlice(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.fillStyle = "#2f9e2f"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = "#f4ffd0"; c.beginPath(); c.arc(x, y, r * 0.84, 0, 7); c.fill();
  c.fillStyle = "#9bdc3c";
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; c.beginPath(); c.moveTo(x + Math.cos(a + 0.12) * r * 0.14, y + Math.sin(a + 0.12) * r * 0.14); c.arc(x, y, r * 0.74, a + 0.07, a + PI / 4 - 0.07); c.closePath(); c.fill(); }
}
/** One dinner plate of radius R: foot ring, flat well, wide rim. The pattern is printed from above. */
function plateGeo(R: number) {
  const k = R / 0.52;
  const pts = [[0, 0.015], [0.26, 0.015], [0.27, 0], [0.3, 0], [0.31, 0.015], [0.42, 0.045], [0.52, 0.082], [0.527, 0.092], [0.52, 0.102], [0.42, 0.07], [0.33, 0.048], [0.29, 0.045], [0, 0.045]];
  const geo = planarUV(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * k, y * k)), 56), R * 2.03);
  const uv = geo.attributes.uv as THREE.BufferAttribute; // the underside stays plain white: only the top and the lip carry the band
  for (let i = 0; i < uv.count; i++) if (i % pts.length < 7) uv.setXY(i, 0.5, 0.85);
  uv.needsUpdate = true;
  return geo;
}
const plateTex = (key: string, band: string) => canvasTex(key, 512, 512, (c, w) => {
  const R = w / 2 / 1.015, m = w / 2;
  c.fillStyle = band; c.fillRect(0, 0, w, w);
  c.fillStyle = "#f3eee2"; c.beginPath(); c.arc(m, m, R * 0.84, 0, 7); c.fill();
  c.strokeStyle = "#d9a520"; c.lineWidth = 5; c.beginPath(); c.arc(m, m, R * 0.79, 0, 7); c.stroke();
  c.strokeStyle = band; c.lineWidth = 4; c.beginPath(); c.arc(m, m, R * 0.6, 0, 7); c.stroke();
  c.fillStyle = band; // little flower in the well
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; c.beginPath(); c.ellipse(m + Math.cos(a) * R * 0.13, m + Math.sin(a) * R * 0.13, R * 0.085, R * 0.04, a, 0, 7); c.fill(); }
  c.fillStyle = "#d9a520"; c.beginPath(); c.arc(m, m, R * 0.05, 0, 7); c.fill();
});
/** Slice of toast: square loaf outline with a mushroom top. Faces are toasted, the edge is crust. */
function toastGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0); s.lineTo(0.2, 0); s.quadraticCurveTo(0.23, 0, 0.23, 0.03); s.lineTo(0.23, 0.27);
  s.bezierCurveTo(0.3, 0.3, 0.28, 0.46, 0.12, 0.46); s.lineTo(-0.12, 0.46);
  s.bezierCurveTo(-0.28, 0.46, -0.3, 0.3, -0.23, 0.27); s.lineTo(-0.23, 0.03); s.quadraticCurveTo(-0.23, 0, -0.2, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.02);
  const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.56 + 0.5, pos.getY(i) / 0.48);
  uv.needsUpdate = true;
  return geo;
}

export const kitchen: Record<string, Builder> = {
  // Cold soda can: printed red sleeve, bare aluminium rim, pull tab, a few drops of condensation.
  sodacan(g) {
    const R = 0.3;
    const art = canvasTex("kitchenSodaTex2", 768, 300, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#e8202e"); gr.addColorStop(1, "#b30d20");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { // fizz
        c.strokeStyle = "rgba(255,240,150,0.6)"; c.lineWidth = 2; c.beginPath(); c.arc(Math.random() * w, Math.random() * h * 0.72, 3 + Math.random() * 7, 0, 7); c.stroke();
      }
      c.fillStyle = "#ffffff"; c.fillRect(0, h * 0.78, w, h * 0.015); // thin white line over a flat yellow band
      c.fillStyle = "#ffd21f"; c.fillRect(0, h * 0.8, w, h * 0.09);
      c.fillStyle = "#d8dde2"; c.fillRect(0, h * 0.965, w, h * 0.035); c.fillRect(0, 0, w, h * 0.02);
      word(c, "SODA", "italic 900 74px sans-serif", "#ffffff", "#7a0612", w, h * 0.6);
    });
    lathe(g, [[0, 0.035], [0.17, 0.02], [0.2, 0], [0.235, 0], [0.272, 0.03], [R, 0.1]], steel(), 48);
    wrap(g, R, R, 0.74, M("kitchenSodaBody", { map: art, metalness: 0.3, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }, Phys), 0.47);
    lathe(g, [[R, 0.84], [0.296, 0.875], [0.272, 0.92], [0.25, 0.946]], M("kitchenSodaRed", { color: 0xe8202e, metalness: 0.3, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }, Phys), 48);
    lathe(g, [[0.25, 0.946], [0.248, 0.956], [0.262, 0.963], [0.268, 0.978], [0.262, 0.99], [0.25, 0.99], [0.243, 0.972], [0.235, 0.962], [0, 0.962]], steel(), 48);
    // lid: scored mouth, rivet and ring-pull
    const dark = mat("kitchenLidScore", 0x9aa1aa, 0.35, 0.8);
    C(g, 0.085, 0.085, 0.003, dark, 0, 0.9635, 0.1, 28).scale.set(0.8, 1, 1);
    C(g, 0.022, 0.026, 0.014, silver(), 0, 0.969, 0, 14);
    RB(g, 0.075, 0.01, 0.12, 0.005, silver(), 0, 0.977, -0.045, 2);
    const ring = add(g, new THREE.TorusGeometry(0.04, 0.012, 8, 22), silver(), 0, 0.977, -0.115); ring.rotation.x = PI / 2; ring.scale.set(1, 1.15, 0.5);
    const drop = M("kitchenDrop", { color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.4, clearcoat: 1 }, Phys);
    for (const [a, y, r] of [[0.75, 0.74, 0.024], [0.95, 0.5, 0.03], [0.6, 0.33, 0.02], [1.2, 0.3, 0.026], [-0.7, 0.68, 0.028], [-1.0, 0.44, 0.022], [-0.62, 0.22, 0.026], [-1.25, 0.76, 0.02], [1.3, 0.62, 0.018]]) {
      S(g, r, drop, Math.sin(a) * (R + 0.002), y, Math.cos(a) * (R + 0.002), 1, 1.35, 0.4, 10, 8).rotation.y = a;
    }
  },
  // Food can: ribbed tin with rolled rims, a paper tomato label and an easy-open ring.
  tincan(g) {
    const R = 0.37;
    const pts: number[][] = [[0, 0.012], [R - 0.03, 0.012], [R - 0.02, 0], [R + 0.012, 0], [R + 0.017, 0.015], [R + 0.004, 0.03]];
    for (let i = 0; i <= 70; i++) {
      const y = 0.03 + (i / 70) * 0.7, t = y < 0.38 ? (y - 0.045) / 0.105 : (0.715 - y) / 0.105; // two ribs above and below the label
      pts.push([R + (t > 0 && t < 1 ? 0.012 * (0.5 - 0.5 * Math.cos(t * PI * 4)) : 0), y]);
    }
    pts.push([R + 0.004, 0.73], [R + 0.017, 0.745], [R + 0.012, 0.76], [R - 0.012, 0.76], [R - 0.02, 0.742], [R - 0.06, 0.742], [R - 0.07, 0.75], [R - 0.09, 0.75], [R - 0.1, 0.742], [0.13, 0.742], [0.12, 0.748], [0, 0.748]);
    lathe(g, pts, steel(), 56);
    const label = canvasTex("kitchenTinLabel", 1024, 190, (c, w, h) => {
      c.fillStyle = "#ffc41f"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1e8a3c"; c.fillRect(0, 0, w, h * 0.11); c.fillRect(0, h * 0.91, w, h * 0.09);
      c.fillStyle = "#fff3c4"; c.fillRect(0, h * 0.11, w, h * 0.025);
      for (const x of [0.5, 0, 1]) for (const s of [-1, 1]) tomato(c, (x + s * 0.165) * w, h * 0.5, h * 0.27);
      word(c, "TOMATO", "900 46px sans-serif", "#c4161c", "#fff7d6", w, h * 0.74);
    });
    wrap(g, R + 0.006, R + 0.006, 0.44, M("kitchenTinPaper", { map: label, roughness: 0.55 }), 0.38);
    C(g, 0.02, 0.024, 0.012, silver(), 0, 0.75, 0.02, 14);
    RB(g, 0.06, 0.008, 0.1, 0.004, silver(), 0, 0.754, 0.07, 2);
    const ring = add(g, new THREE.TorusGeometry(0.06, 0.013, 8, 24), silver(), 0, 0.752, 0.16); ring.rotation.x = PI / 2; ring.scale.set(1, 1.1, 0.5);
  },
  // Half a dozen eggs in an open blue pulp carton: brown and cream eggs in their cups, the lid standing open behind.
  eggcarton(g) {
    const pulp = M("kitchenPulp", { map: dustTex("kitchenPulpTex", "#6199b3", ["#4d839c", "#8dbccd", "#41728a"], 2600), roughness: 0.95 });
    const shade = mat("kitchenPulpShade", 0x3d6b80, 0.95);
    const a = sub(g, 0, 0, 0.17);
    const cup = [[0, 0], [0.08, 0], [0.108, 0.02], [0.153, 0.2], [0.153, 0.235]].map(([x, y]) => new THREE.Vector2(x, y));
    const shells = [
      M("kitchenEggBrown", { map: dustTex("kitchenEggBrownTex", "#d48a48", ["#b8713a", "#e6ad78", "#a05f2c"], 700), roughness: 0.5 }),
      M("kitchenEggCream", { map: dustTex("kitchenEggCreamTex", "#f2e0c4", ["#e3cba6", "#fcf1df"], 500), roughness: 0.45 }),
    ];
    let i = 0;
    for (const z of [-0.155, 0.155]) for (const x of [-0.31, 0, 0.31]) {
      add(a, new THREE.LatheGeometry(cup, 22), pulp, x, 0, z);
      C(a, 0.132, 0.132, 0.004, shade, x, 0.251, z, 24);                    // shadowed mouth of the cup
      const e = add(a, eggGeo(0.109 + (i % 3) * 0.004, 28), shells[[0, 1, 0, 0, 0, 1][i]], x + Math.sin(i * 2.1) * 0.006, 0.085, z);
      e.rotation.set(Math.sin(i * 1.7) * 0.1, i * 1.3, Math.cos(i * 2.3) * 0.1);
      i++;
    }
    RB(a, 0.98, 0.05, 0.67, 0.022, pulp, 0, 0.225, 0, 3);                    // rim that joins the six cups
    for (const x of [-0.155, 0.155]) C(a, 0.028, 0.06, 0.15, pulp, x, 0.325, 0, 14); // the two posts that hold the lid up
    // lid, hinged along the back edge and opened past upright
    const lid = sub(a, 0, 0.245, -0.335); lid.rotation.x = -1.83;
    RB(lid, 0.98, 0.035, 0.67, 0.016, pulp, 0, 0.1525, 0.335, 3);
    RB(lid, 0.98, 0.17, 0.035, 0.016, pulp, 0, 0.085, 0.6525, 3);
    RB(lid, 0.98, 0.17, 0.035, 0.016, pulp, 0, 0.085, 0.0175, 3);
    for (const s of [-1, 1]) RB(lid, 0.035, 0.17, 0.67, 0.016, pulp, s * 0.4725, 0.085, 0.335, 3);
    RB(lid, 0.9, 0.008, 0.59, 0.003, shade, 0, 0.134, 0.335, 1);
    eyesAt(lid, 0.095, [[-0.12, 0.128, 0.37, 0, 0.26, 0.966], [0.12, 0.128, 0.37, 0, 0.26, 0.966]]);
  },
  // Tea cup on its saucer: blue glaze with white dots, gold rims, hot tea, a tea bag string and a spoon.
  teacup(g) {
    const dots = canvasTex("kitchenCupDots", 760, 160, (c, w, h) => {
      c.fillStyle = "#2f7fe6"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff";
      for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(((i + (r % 2) * 0.5) / 14) * w + 8, h * (0.24 + r * 0.27), 12, 0, 7); c.fill(); }
    });
    const glaze = { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 };
    const blue = M("kitchenCupBlue", { color: 0x2f7fe6, ...glaze }, Phys);
    const sauc = canvasTex("kitchenSaucerTex", 256, 256, (c, w) => {
      c.fillStyle = "#2f7fe6"; c.fillRect(0, 0, w, w); c.fillStyle = "#ffffff";
      for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; c.beginPath(); c.arc(w / 2 + Math.cos(a) * w * 0.385, w / 2 + Math.sin(a) * w * 0.385, 7, 0, 7); c.fill(); }
    });
    add(g, planarUV(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.22, 0.012], [0.3, 0.022], [0.42, 0.05], [0.5, 0.078], [0.508, 0.088], [0.5, 0.094], [0.42, 0.07], [0.3, 0.04], [0.19, 0.03], [0.17, 0.024], [0, 0.024]]
      .map(([x, y]) => new THREE.Vector2(x, y)), 56), 1.03), M("kitchenSaucer", { map: sauc, ...glaze }, Phys));
    const gd = gold();
    add(g, new THREE.TorusGeometry(0.505, 0.007, 6, 56), gd, 0, 0.093, 0).rotation.x = PI / 2;
    const cup = sub(g, 0, -0.005, 0);
    latheTex(cup, [[0, 0.032], [0.13, 0.03], [0.15, 0.03], [0.152, 0.06], [0.18, 0.08], [0.235, 0.13], [0.28, 0.2], [0.31, 0.28], [0.33, 0.35], [0.345, 0.4], [0.352, 0.415]], M("kitchenCupOut", { map: dots, ...glaze }, Phys), 56);
    lathe(cup, [[0.352, 0.415], [0.345, 0.422], [0.336, 0.415], [0.32, 0.36], [0.295, 0.28], [0.26, 0.2], [0.2, 0.13], [0.1, 0.1], [0, 0.095]], gloss("kitchenCupIn", 0xf6f1e6, 0.2), 56);
    add(cup, new THREE.TorusGeometry(0.349, 0.007, 6, 56), gd, 0, 0.42, 0).rotation.x = PI / 2;
    C(cup, 0.317, 0.313, 0.012, M("kitchenTea", { color: 0xa8480f, roughness: 0.05, clearcoat: 1, emissive: 0x6a2400, emissiveIntensity: 0.45 }, Phys), 0, 0.352, 0, 44);
    add(cup, new THREE.TubeGeometry(tube([[0.322, 0.357, 0], [0.43, 0.385, 0], [0.505, 0.33, 0], [0.5, 0.24, 0], [0.42, 0.17, 0], [0.246, 0.157, 0]]), 28, 0.026, 10), blue).scale.z = 1.15;
    // tea bag string over the rim, its paper tag resting on the saucer
    add(g, new THREE.TubeGeometry(tube([[0.16, 0.345, 0.13], [0.262, 0.428, 0.22], [0.296, 0.3, 0.25], [0.305, 0.12, 0.258], [0.32, 0.072, 0.27]]), 24, 0.005, 5), mat("kitchenString", 0xfaf6ea, 0.8));
    const tg = sub(g, 0.345, 0.083, 0.29); tg.rotation.y = 0.87; // turned so its far edge follows the saucer rim up
    RB(tg, 0.085, 0.008, 0.1, 0.003, mat("kitchenTeaTag", 0xffcf24, 0.6), 0, 0, 0, 1).rotation.x = -0.29;
    // teaspoon lying on the saucer rim
    const sp = sub(g, -0.262, 0.076, 0.31); sp.rotation.y = -0.7;
    RB(sp, 0.3, 0.01, 0.026, 0.005, silver(), -0.04, 0, 0, 2);
    S(sp, 0.05, silver(), 0.15, 0.002, 0, 1.35, 0.3, 0.9, 16, 10);
  },
  // A cupboard stack: nine dinner plates with a cobalt rim, six side plates with a coral rim on top, none quite centred.
  platestack(g) {
    const glaze = { roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 };
    const lit = (key: string, band: string) => { const t = plateTex(key + "Tex", band); return M(key, { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22, ...glaze }, Phys); }; // a little self-light keeps the shaded undersides white
    const big = lit("kitchenPlateBlue", "#1c49c2");
    const small = lit("kitchenPlateCoral", "#e2452f");
    let y = 0;
    for (let i = 0; i < 9; i++) {
      add(g, plateGeo(0.52), big, Math.sin(i * 2.3) * 0.009, y, Math.cos(i * 1.7) * 0.008 - 0.008).rotation.y = i * 1.7;
      y += 0.045;
    }
    const k = 0.39 / 0.52;
    for (let i = 0; i < 6; i++) {
      add(g, plateGeo(0.39), small, 0.03 + Math.sin(i * 1.9 + 1) * 0.014, y, -0.02 + Math.cos(i * 2.7) * 0.014).rotation.y = i * 2.1;
      y += 0.045 * k;
    }
    eyesAt(g, 0.095, [[-0.11, 0.21, 0.522, -0.2, 0, 0.98], [0.11, 0.21, 0.522, 0.2, 0, 0.98]]);
  },
  // Green glass bottle of lime soda: thick glass, drink up to the neck, crown cap, paper label and a gold neck band.
  bottle(g) {
    const R = 0.27;
    lathe(g, [[0, 0.036], [0.2, 0.03], [0.246, 0.07], [0.246, 0.55], [0.238, 0.62], [0.211, 0.69], [0.161, 0.76], [0.111, 0.82], [0.082, 0.88], [0.07, 0.93], [0, 0.932]],
      M("kitchenBottleDrink", { color: 0x53c626, roughness: 0.25, emissive: 0x2c8a0c, emissiveIntensity: 0.55 }), 44);
    lathe(g, [[0, 0.03], [0.1, 0.012], [0.17, 0], [0.23, 0], [0.262, 0.02], [R, 0.06], [R, 0.55], [0.262, 0.62], [0.235, 0.69], [0.185, 0.76], [0.135, 0.82], [0.105, 0.88], [0.092, 0.95], [0.088, 1.04], [0.088, 1.08], [0.104, 1.09], [0.106, 1.115], [0.09, 1.125], [0.08, 1.13], [0, 1.13]],
      glassShell("kitchenBottleGlass", 0x16a544, 0.5), 48);
    const label = canvasTex("kitchenBottleLabel", 768, 136, (c, w, h) => {
      c.fillStyle = "#ffd21f"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1c7d2c"; c.fillRect(0, 0, w, h * 0.1); c.fillRect(0, h * 0.9, w, h * 0.1);
      for (const x of [0.5, 0, 1]) for (const s of [-1, 1]) limeSlice(c, (x + s * 0.17) * w, h * 0.5, h * 0.3);
      word(c, "LIME", "900 62px sans-serif", "#156b25", "#fffbe0", w, h * 0.52);
    });
    wrap(g, R + 0.004, R + 0.004, 0.3, M("kitchenBottlePaper", { map: label, roughness: 0.55 }), 0.3);
    const gd = gold();
    wrap(g, 0.092, 0.097, 0.1, gd, 0.985);
    add(g, flute(new THREE.CylinderGeometry(0.1, 0.118, 0.05, 42, 1, true), 21, 0.045), gd, 0, 1.125, 0);
    lathe(g, [[0.1, 1.15], [0.092, 1.16], [0.05, 1.166], [0, 1.167]], gd, 28);
    eyesAt(g, 0.07, [[-0.085, 0.56, 0.258, -0.3, 0.05, 0.95], [0.085, 0.56, 0.258, 0.3, 0.05, 0.95]]);
  },
  // Enamel cooking pot: flame-orange body, steel rim and domed lid, black knob and side handles.
  pot(g) {
    const R = 0.43;
    const enamel = M("kitchenPotEnamel", { map: fadeTex("kitchenPotFade", [[0, "#b8260a"], [0.45, "#ea5210"], [1, "#ff7a14"]]), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }, Phys);
    const st = steel(), bk = black();
    latheTex(g, [[0, 0], [0.36, 0], [0.4, 0.012], [0.424, 0.045], [R, 0.1], [R, 0.2], [R, 0.3], [R, 0.4], [R, 0.445]], enamel, 56);
    lathe(g, [[R, 0.445], [R + 0.014, 0.452], [R + 0.017, 0.47], [R + 0.006, 0.482], [R - 0.02, 0.482]], st, 56);
    lathe(g, [[R + 0.004, 0.48], [R + 0.006, 0.492], [R - 0.015, 0.503], [0.33, 0.54], [0.2, 0.578], [0.08, 0.594], [0, 0.596]], st, 56);
    C(g, 0.03, 0.045, 0.05, st, 0, 0.615, 0, 18);
    lathe(g, [[0, 0.635], [0.05, 0.636], [0.078, 0.655], [0.08, 0.675], [0.06, 0.698], [0, 0.705]], bk, 28);
    for (const s of [-1, 1]) {
      add(g, new THREE.TubeGeometry(tube([[s * (R - 0.03), 0.355, -0.125], [s * (R + 0.1), 0.37, -0.11], [s * (R + 0.145), 0.375, 0], [s * (R + 0.1), 0.37, 0.11], [s * (R - 0.03), 0.355, 0.125]]), 24, 0.03, 10), bk);
      for (const z of [-0.125, 0.125]) S(g, 0.045, st, s * (R - 0.012), 0.355, z, 0.6, 1, 1, 12, 10);
    }
    eyesAt(g, 0.11, [[-0.13, 0.26, 0.412, -0.3, 0, 0.95], [0.13, 0.26, 0.412, 0.3, 0, 0.95]]);
  },
  // Chrome two-slot toaster with two slices popped up (one higher than the other), side lever and a browning dial.
  toaster(g) {
    const st = steel(), bk = black();
    RB(g, 0.94, 0.09, 0.52, 0.03, bk, 0, 0.045, 0, 3);
    RB(g, 0.92, 0.58, 0.5, 0.11, st, 0, 0.36, 0, 6);
    const slot = mat("kitchenToastSlot", 0x121216, 0.85);
    for (const z of [-0.085, 0.085]) RB(g, 0.66, 0.02, 0.085, 0.008, slot, 0, 0.6445, z, 2);
    const face = canvasTex("kitchenToastTex", 256, 256, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.62);
      gr.addColorStop(0, "#b8691c"); gr.addColorStop(0.55, "#d08a30"); gr.addColorStop(1, "#f0c070");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.globalAlpha = 0.35; c.fillStyle = Math.random() < 0.5 ? "#8f4c10" : "#f6d596"; const s = 1 + Math.random() * 2.5; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
      c.globalAlpha = 1;
    });
    const bread = [M("kitchenToastFace", { map: face, roughness: 0.85 }), mat("kitchenToastCrust", 0x8a4712, 0.8)];
    add(g, toastGeo(), bread, -0.03, 0.43, 0.085).rotation.z = -0.03;
    add(g, toastGeo(), bread, 0.035, 0.36, -0.085).rotation.z = 0.05;
    RB(g, 0.012, 0.32, 0.045, 0.004, slot, 0.461, 0.38, 0, 1);       // lever slot on the end
    RB(g, 0.08, 0.05, 0.13, 0.02, bk, 0.5, 0.49, 0, 3);              // lever (up, because the toast is up)
    const dial = C(g, 0.05, 0.05, 0.03, bk, 0.33, 0.19, 0.262, 24); dial.rotation.x = PI / 2;
    C(g, 0.058, 0.058, 0.008, silver(), 0.33, 0.19, 0.251, 24).rotation.x = PI / 2;
    RB(g, 0.012, 0.04, 0.006, 0.002, mat("kitchenDialMark", 0xff3b2f, 0.4, 0, { emissive: 0xff3b2f, emissiveIntensity: 0.4 }), 0.33, 0.21, 0.278, 1);
    eyesAt(g, 0.11, [[-0.16, 0.4, 0.252], [0.08, 0.4, 0.252]]);
  },
  // Whistling stove kettle: sunny yellow enamel, steel base, black arched handle, spout with a whistle cap.
  kettle(g) {
    const k = sub(g, -0.13, 0, 0);
    const yel = gloss("kitchenKettleYellow", 0xf6b300, 0.18, { emissive: 0x7a4a00, emissiveIntensity: 0.3 });
    const st = steel(), bk = black();
    lathe(k, [[0, 0], [0.4, 0], [0.44, 0.012], [0.454, 0.04], [0.454, 0.075]], st, 56);
    lathe(k, [[0.454, 0.075], [0.457, 0.14], [0.44, 0.24], [0.4, 0.34], [0.33, 0.42], [0.24, 0.475], [0.18, 0.497], [0.17, 0.51]], yel, 56);
    lathe(k, [[0.178, 0.5], [0.182, 0.515], [0.15, 0.537], [0.08, 0.556], [0, 0.56]], yel, 40);
    add(k, new THREE.TorusGeometry(0.18, 0.011, 8, 40), st, 0, 0.508, 0).rotation.x = PI / 2;
    C(k, 0.022, 0.03, 0.04, st, 0, 0.575, 0, 14);
    S(k, 0.055, bk, 0, 0.625, 0, 1, 0.8, 1, 20, 14);
    // spout and its whistle
    add(k, taperTube(tube([[0.33, 0.2, 0], [0.47, 0.27, 0], [0.59, 0.42, 0], [0.655, 0.56, 0]]), (t) => 0.095 - 0.05 * t, 24, 16), yel);
    const wh = sub(k, 0.662, 0.575, 0); wh.rotation.z = -0.44;
    C(wh, 0.052, 0.05, 0.05, bk, 0, 0.01, 0, 20);
    C(wh, 0.02, 0.03, 0.03, st, 0, 0.048, 0, 14);
    // handle over the top, on steel lugs
    add(k, new THREE.TubeGeometry(tube([[-0.3, 0.4, 0], [-0.34, 0.62, 0], [-0.21, 0.85, 0], [0, 0.93, 0], [0.21, 0.85, 0], [0.34, 0.62, 0], [0.3, 0.4, 0]]), 40, 0.032, 12), bk).scale.z = 1.25;
    for (const s of [-1, 1]) S(k, 0.055, st, s * 0.315, 0.43, 0, 0.8, 1, 0.9, 14, 10);
    eyesAt(k, 0.1, [[-0.12, 0.25, 0.422, -0.27, 0.16, 0.95], [0.12, 0.25, 0.422, 0.27, 0.16, 0.95]]);
  },
  // Microwave oven (zone finale): steel case, black glass front, lit window with the turntable going, keypad, clock and dial.
  microwave(g) {
    const W = 1.26, H = 0.74, zf = 0.43, y0 = 0.03, cy = y0 + H / 2;
    const st = steel(), bk = black();
    RB(g, W, H, zf * 2, 0.05, st, 0, cy, 0, 4);
    RB(g, W - 0.04, H - 0.04, 0.05, 0.022, bk, 0, cy, zf + 0.008, 3);
    for (const x of [-0.52, 0.52]) for (const z of [-0.33, 0.33]) C(g, 0.045, 0.05, 0.04, bk, x, 0.02, z, 14);
    const fz = zf + 0.033; // front surface of the glass
    const win = canvasTex("kitchenMwWindow", 512, 320, (c, w, h) => {
      c.fillStyle = "#3a1602"; c.fillRect(0, 0, w, h);
      const gr = c.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h * 0.45, w * 0.62);
      gr.addColorStop(0, "#ffe27a"); gr.addColorStop(0.45, "#ff9a1e"); gr.addColorStop(1, "rgba(120,40,0,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(255,244,200,0.55)"; c.beginPath(); c.ellipse(w / 2, h * 0.86, w * 0.36, h * 0.09, 0, 0, 7); c.fill(); // glass turntable
      // tub of popcorn on the turntable: striped tub, wider at the top, heaped with popped corn
      const tub = () => { c.beginPath(); c.moveTo(w * 0.37, h * 0.6); c.lineTo(w * 0.63, h * 0.6); c.lineTo(w * 0.595, h * 0.87); c.lineTo(w * 0.405, h * 0.87); c.closePath(); };
      c.save(); tub(); c.clip(); c.fillStyle = "#fff6e6"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#e0281e"; for (let i = 0; i < 4; i++) c.fillRect(w * (0.385 + i * 0.066), h * 0.6, w * 0.033, h * 0.3);
      c.restore();
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 3 ? "#fff0a8" : "#ffd84a"; c.beginPath();
        c.arc(w * (0.385 + (i % 8) * 0.033 + (i > 7 ? 0.016 : 0)), h * (0.585 - (i > 7 ? 0.05 : 0) - Math.sin(((i % 8) / 7) * PI) * 0.03), w * 0.026, 0, 7); c.fill();
      }
      c.fillStyle = "rgba(30,10,0,0.5)"; for (let y = 4; y < h; y += 9) for (let x = 4 + ((y / 9) % 2) * 4.5; x < w; x += 9) { c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill(); }
    });
    RB(g, 0.8, 0.52, 0.012, 0.03, st, -0.2, cy, fz - 0.003, 3);
    add(g, new THREE.PlaneGeometry(0.74, 0.46), M("kitchenMwGlow", { map: win, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.8, roughness: 0.2 }), -0.2, cy, fz + 0.004);
    RB(g, 0.045, 0.5, 0.045, 0.02, st, 0.245, cy, fz + 0.055, 3);    // door handle on two posts
    for (const y of [cy - 0.19, cy + 0.19]) C(g, 0.016, 0.016, 0.06, st, 0.245, y, fz + 0.02, 10).rotation.x = PI / 2;
    RB(g, 0.3, 0.64, 0.012, 0.02, mat("kitchenMwPanel", 0x2b2e36, 0.5), 0.445, cy, fz, 2);
    const clock = canvasTex("kitchenMwClock", 256, 100, (c, w, h) => {
      c.fillStyle = "#04140a"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#3cff7a"; c.font = "bold 78px monospace"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("0:30", w / 2, h / 2 + 4);
    });
    add(g, new THREE.PlaneGeometry(0.23, 0.09), M("kitchenMwDisplay", { map: clock, emissive: 0xffffff, emissiveMap: clock, emissiveIntensity: 0.9 }), 0.445, cy + 0.235, fz + 0.007);
    const key = mat("kitchenMwKey", 0xcfd6de, 0.45), keys = [key, key, key, key, key, key, gloss("kitchenMwStop", 0xe5352b, 0.3), key, gloss("kitchenMwGo", 0x26b84a, 0.3)];
    keys.forEach((m, i) => RB(g, 0.062, 0.046, 0.022, 0.01, m, 0.445 + ((i % 3) - 1) * 0.082, cy + 0.12 - Math.floor(i / 3) * 0.066, fz + 0.012, 2));
    C(g, 0.07, 0.075, 0.035, st, 0.445, cy - 0.2, fz + 0.022, 28).rotation.x = PI / 2;
    RB(g, 0.014, 0.05, 0.008, 0.003, bk, 0.445, cy - 0.175, fz + 0.041, 1);
    const vent = canvasTex("kitchenMwVent", 64, 64, (c, w, h) => { c.fillStyle = "#b9bfc7"; c.fillRect(0, 0, w, h); c.fillStyle = "#30343b"; for (let i = 0; i < 8; i++) c.fillRect(4, 3 + i * 8, w - 8, 4); });
    const v = add(g, new THREE.PlaneGeometry(0.3, 0.26), M("kitchenMwVentM", { map: vent, roughness: 0.5, metalness: 0.4 }), 0.38, y0 + H + 0.001, -0.18); v.rotation.x = -PI / 2;
    eyesAt(g, 0.1, [[-0.31, cy + 0.1, fz + 0.006], [-0.09, cy + 0.1, fz + 0.006]]);
  },
};
