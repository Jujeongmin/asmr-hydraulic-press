// Zone 0: Squishy Shop. Soft things that flatten the moment the press touches them.
import {
  THREE, M, Phys, V3, add, S, C, B, RB, lathe, mat, gloss, soft, jelly, pillowCyl, domeGeo, blobGeo, flute, strawberryGeo, eyesAt,
  face, dustTex, fadeTex, labelTex, type Builder, type G,
} from "./kit";

/** Rubber duck in any skin (the daily Golden Duck reuses it). */
export function duckModel(g: G, skin: THREE.Material) {
  S(g, 0.42, skin, 0, 0.34, 0, 1.15, 0.8, 0.95);
  S(g, 0.25, skin, 0.24, 0.78, 0, 1, 1, 1, 28, 20);
  const tail = S(g, 0.14, skin, -0.42, 0.5, 0, 1, 0.7, 0.8, 16, 12); tail.rotation.z = 0.6;
  for (const s of [-1, 1]) { const w = S(g, 0.2, skin, -0.02, 0.36, s * 0.33, 1.2, 0.6, 0.35, 16, 12); w.rotation.y = s * 0.15; }
  const beak = add(g, new THREE.ConeGeometry(0.09, 0.22, 16), gloss("beak", 0xff7a1a, 0.35), 0.52, 0.74, 0);
  beak.rotation.z = -Math.PI / 2; beak.scale.set(1, 1, 0.55);
  eyesAt(g, 0.07, [[0.39, 0.87, 0.15, 0.64, 0.36, 0.68], [0.39, 0.87, -0.15, 0.64, 0.36, -0.68]]);
  g.rotation.y = -0.7;
}

export const squishy: Record<string, Builder> = {
  // Glossy flan: caramel cap with drips, whipped cream, cherry.
  pudding(g) {
    const y0 = 0;   // straight on the press plate (the owner wants no serving plates)
    lathe(g, [[0, y0], [0.42, y0], [0.43, y0 + 0.03], [0.38, y0 + 0.3], [0.33, y0 + 0.44], [0.3, y0 + 0.47], [0, y0 + 0.47]], gloss("flan", 0xf6c445, 0.22), 48);
    const caramel = M("caramelGloss", { color: 0x8a4410, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92 }, Phys);
    lathe(g, [[0, y0 + 0.47], [0.31, y0 + 0.47], [0.315, y0 + 0.5], [0.2, y0 + 0.535], [0, y0 + 0.54]], caramel, 40);
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; S(g, 0.035, caramel, Math.cos(a) * 0.335, y0 + 0.42 - (i % 3) * 0.05, Math.sin(a) * 0.335, 0.8, 1.9, 0.8, 12, 10); }
    add(g, flute(new THREE.ConeGeometry(0.13, 0.16, 32, 4), 8, 0.12), mat("whipCream", 0xfffdf6, 0.7), 0, y0 + 0.6, 0);
    S(g, 0.065, gloss("cherryGloss", 0xc4102a, 0.12), 0, y0 + 0.72, 0, 1, 1, 1, 20, 16);
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0, y0 + 0.78, 0), V3(0.02, y0 + 0.86, 0), V3(0.08, y0 + 0.9, 0)), 8, 0.008, 6), mat("cherryStem", 0x4a6b1f, 0.6));
  },
  // Three fat pastel marshmallows, sugar-dusted, stacked a little crooked.
  marshmallow(g) {
    const kinds: [string, string, string[]][] = [
      ["mallowWhite", "#f7f1ea", ["#ffffff", "#e4dbd0"]],
      ["mallowPink", "#ff9fc0", ["#ffd3e2", "#f282a8"]],
      ["mallowMint", "#8fe0c0", ["#d2f5e7", "#6fcfaa"]],
    ];
    let y = 0;
    kinds.forEach(([key, base, dots], i) => {
      const h = 0.4 - i * 0.02, r = 0.32 - i * 0.02;
      const m = add(g, pillowCyl(r, h, 0.1, 0.06), soft(key, dustTex(key + "Tex", base, dots), 0xfff6f0), (i - 1) * 0.05, y, (i % 2 ? -1 : 1) * 0.03);
      m.rotation.set((i - 1) * 0.06, i * 0.7, (1 - i) * 0.05);
      y += h - 0.02;
    });
  },
  // Strawberry daifuku sagging on the plate, plus a pink sakura mochi wrapped in a leaf.
  mochi(g) {
    const flour = dustTex("mochiFlourTex", "#f6f1ea", ["#ffffff", "#e6ddd1", "#fffdf8"], 2600);
    add(g, domeGeo(0.42, 0.52), soft("mochiSkin", flour), -0.08, 0, -0.05);
    const bg = strawberryGeo(1); bg.rotateX(Math.PI); bg.translate(0, 0.26, 0);
    add(g, bg, gloss("mochiBerry", 0xe0233f, 0.3), -0.06, 0.36, -0.04).rotation.z = 0.12;
    const seed = mat("berrySeed", 0xffe28a, 0.5);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; S(g, 0.011, seed, -0.06 + Math.cos(a) * 0.105, 0.45 + (i % 3) * 0.045, -0.04 + Math.sin(a) * 0.105, 1, 1.5, 1, 6, 4); }
    add(g, domeGeo(0.25, 0.3), soft("sakuraSkin", dustTex("sakuraTex", "#ff9fbe", ["#ffd0df", "#f27ea4"], 1800)), 0.36, 0, 0.32);
    S(g, 0.2, mat("sakuraLeaf", 0x5f8f3a, 0.55), 0.36, 0.1, 0.32, 1.33, 0.6, 1.02, 20, 12);
    B(g, 0.02, 0.01, 0.36, mat("leafVein", 0x86b35a, 0.6), 0.36, 0.2, 0.32).rotation.x = -0.4;
  },
  // Two wobbly jelly cubes with fruit pieces inside.
  jelly(g) {
    const y0 = 0;
    const fruit = gloss("mandarin", 0xff9a1f, 0.35);
    for (let i = 0; i < 3; i++) { const w = C(g, 0.08, 0.08, 0.03, fruit, -0.15 + i * 0.13, y0 + 0.15 + (i % 2) * 0.18, 0.05 * (i - 1), 16); w.rotation.set(1.2, i, 0.4); }
    S(g, 0.06, gloss("jellyBerry", 0xd81b3f, 0.3), 0.1, y0 + 0.62, 0.03, 1, 1.2, 1, 14, 10);
    RB(g, 0.62, 0.48, 0.62, 0.12, jelly("jellyBlue", 0x45c8ff, 0.5), -0.04, y0 + 0.24, 0, 5);
    RB(g, 0.38, 0.3, 0.38, 0.09, jelly("jellyPink", 0xff6fa0, 0.5), 0.06, y0 + 0.62, 0.02, 5).rotation.y = 0.5;
  },
  // Butter block with a slice cut off and a paper wrap on one end, sitting straight on the plate.
  butter(g) {
    const butter = M("butterSoft", { color: 0xffe07a, roughness: 0.45, clearcoat: 0.3, sheen: 0.4, sheenColor: 0xfff6c8 }, Phys);
    RB(g, 0.62, 0.36, 0.4, 0.05, butter, -0.1, 0.18, 0, 4);
    RB(g, 0.08, 0.32, 0.38, 0.03, butter, 0.36, 0.16, 0.02, 3).rotation.z = -0.35;
    RB(g, 0.3, 0.38, 0.42, 0.03, M("butterPaper", { map: labelTex("butterLbl", "BUTTER", "#f4f0e6", "#c8402c", "#c8402c"), roughness: 0.6 }), -0.27, 0.19, 0, 2);
  },
  // Bear-shaped bread bun with a baked gradient and a sleepy face.
  squishybun(g) {
    const bun = M("bunSkin", { map: fadeTex("bunBake", [[0, "#f6d39a"], [0.55, "#e9a957"], [1, "#c97d2c"]]), roughness: 0.75, sheen: 0.5, sheenColor: 0xffe2b8 }, Phys);
    add(g, domeGeo(0.46, 0.6), bun);
    for (const s of [-1, 1]) S(g, 0.12, bun, s * 0.28, 0.55, -0.02, 1, 0.9, 0.7, 20, 14);
    // eyes and blush sit on the dome itself (face() puts them on a flat plane at z = 0.43, in front of this slope)
    eyesAt(g, 0.0825, [[-0.111, 0.322, 0.381, -0.251, 0.434, 0.864], [0.111, 0.322, 0.381, 0.251, 0.434, 0.864]]);
    const blush = mat("blush", 0xff8fa8, 0.8);
    for (const sx of [-1, 1]) S(g, 0.0495, blush, sx * 0.24, 0.248, 0.347, 1, 0.5, 0.3, 10, 8).rotation.set(-0.34, sx * 0.605, 0, "YXZ");
    S(g, 0.06, mat("bunNose", 0x5a3418, 0.5), 0, 0.25, 0.44, 1, 0.7, 0.6, 12, 8);
  },
  // Cat stress ball: soft speckled skin, ears, whiskers, little paws.
  stressball(g) {
    const skin = soft("catBall", dustTex("catBallTex", "#ff8fbf", ["#ffc2dc", "#f46aa6"], 1400), 0xffe0ee);
    S(g, 0.44, skin, 0, 0.43, 0, 1.05, 0.98, 1.0);
    for (const s of [-1, 1]) add(g, new THREE.ConeGeometry(0.12, 0.2, 16), skin, s * 0.25, 0.83, 0).rotation.z = -s * 0.35;
    face(g, 0.43, 0.48);
    const whisk = mat("whisker", 0x5a2a3a, 0.6);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) B(g, 0.16, 0.008, 0.008, whisk, s * 0.3, 0.42 - k * 0.04, 0.38).rotation.z = s * (k ? -0.15 : 0.15);
    for (const s of [-1, 1]) S(g, 0.09, skin, s * 0.16, 0.06, 0.32, 1, 0.6, 1, 14, 10);
  },
  // Slime: a glossy mound of goo that has just been poured out, with lumps, air bubbles and stray drops.
  slime(g) {
    const goo = M("slimeGoo", { color: 0x35c41c, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x0f7a06, emissiveIntensity: 0.5, envMapIntensity: 0.7 }, Phys);
    add(g, blobGeo(0.54, 0.2, [[3, 0.14, 0.6], [5, 0.08, 2.1], [2, 0.08, 4]]), goo);    // the puddle it sits in
    add(g, blobGeo(0.36, 0.27, [[3, 0.1, 2], [4, 0.06, 1]]), goo, -0.07, 0.1, -0.03);   // the main lump
    add(g, blobGeo(0.19, 0.16, [[3, 0.12, 1]]), goo, 0.24, 0.13, 0.1);                  // a smaller lump slumping off it
    add(g, blobGeo(0.13, 0.07, [[3, 0.16, 0]]), goo, 0.66, 0, 0.26);                    // stray drops
    add(g, blobGeo(0.085, 0.05, [[2, 0.2, 1]]), goo, -0.64, 0, 0.3);
    add(g, blobGeo(0.06, 0.04, [[3, 0.15, 2]]), goo, 0.42, 0, 0.52);
    const bubble = M("slimeBubble", { color: 0xe6ffc4, roughness: 0.04, transparent: true, opacity: 0.6, clearcoat: 1 }, Phys);
    for (const [x, y, z, r] of [[0.2, 0.2, 0.34, 0.045], [-0.3, 0.2, 0.26, 0.035], [-0.02, 0.3, 0.3, 0.028], [0.36, 0.14, 0.24, 0.024], [-0.2, 0.33, 0.14, 0.03], [0.1, 0.12, 0.47, 0.02]]) {
      S(g, r, bubble, x, y, z, 1, 1, 1, 12, 10);
    }
  },
  duck(g) { duckModel(g, gloss("duck", 0xffcf1f, 0.3)); },
  // Giant peach squishy: soft pink-to-yellow skin, crease, leaf, face.
  gsquishy(g) {
    const peach = M("peachSkin", { map: fadeTex("peachFade", [[0, "#ffd36b"], [0.55, "#ffa8b8"], [1, "#ff8aa6"]]), roughness: 0.8, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.6 }, Phys);
    S(g, 0.6, peach, -0.03, 0.57, 0, 1.0, 0.95, 1.0); S(g, 0.6, peach, 0.03, 0.57, 0, 1.0, 0.95, 1.0);
    S(g, 0.18, mat("leaf", 0x3f8f2e, 0.55), 0.14, 1.12, 0, 1, 0.22, 0.55, 14, 10).rotation.z = -0.55;
    C(g, 0.025, 0.03, 0.12, mat("stem", 0x5a3a1c, 0.9), 0, 1.13, 0, 8);
    face(g, 0.6, 0.62, 1.6);
  },
};
