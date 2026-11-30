// Daily specials (one per day) and the treasure chest a surprise drops.
import {
  THREE, M, Phys, add, S, C, B, RB, mat, gloss, gold, silver, jelly, stripesTex, labelTex, eyesAt, canvasTex, woodTex, coinTex, type Builder,
} from "./kit";
import { duckModel } from "./squishy";

export const daily: Record<string, Builder> = {
  gummy(g) {
    const m = jelly("gummyRed", 0xff3b5c, 0.8);
    S(g, 0.38, m, 0, 0.42, 0, 1, 1.15, 0.85); S(g, 0.28, m, 0, 0.92, 0, 1, 0.95, 0.85);
    for (const s of [-1, 1]) { S(g, 0.1, m, s * 0.2, 1.16, 0); S(g, 0.12, m, s * 0.33, 0.55, 0.05); S(g, 0.14, m, s * 0.22, 0.1, 0.05); }
    S(g, 0.07, m, 0, 0.9, 0.23, 1.2, 0.8, 0.6, 12, 8);
    eyesAt(g, 0.07, [[-0.1, 1.0, 0.21, -0.31, 0.27, 0.91], [0.1, 1.0, 0.21, 0.31, 0.27, 0.91]]); // on the face, not the tummy
  },
  cake(g) {
    const cream = mat("cream", 0xfff3e0, 0.7), pink = gloss("pinkIcing", 0xff9ec7, 0.4);
    C(g, 0.55, 0.55, 0.35, cream, 0, 0.175, 0, 48); C(g, 0.56, 0.56, 0.06, pink, 0, 0.36, 0, 48);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; S(g, 0.06, pink, Math.cos(a) * 0.55, 0.31 - (i % 3) * 0.04, Math.sin(a) * 0.55, 0.7, 1.6, 0.7, 10, 8); }
    C(g, 0.36, 0.36, 0.28, cream, 0, 0.53, 0, 40); C(g, 0.37, 0.37, 0.05, pink, 0, 0.69, 0, 40);
    const berry = gloss("cakeBerry", 0xe0233f, 0.3);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; S(g, 0.05, berry, Math.cos(a) * 0.26, 0.76, Math.sin(a) * 0.26, 1, 1.1, 1, 10, 8); }
    C(g, 0.03, 0.03, 0.2, gloss("candle", 0x4fc3ff, 0.4), 0, 0.82, 0, 10);
    add(g, new THREE.ConeGeometry(0.04, 0.1, 10), mat("@flame", 0xffb300, 0.5, 0, { emissive: 0xff8a00, emissiveIntensity: 2 }), 0, 0.97, 0);
  },
  // Mirror-tile disco ball: a silver grid of tiles, one in five tinted, each tile its own facet.
  disco(g) {
    const tiles = canvasTex("dailyDiscoTex", 512, 256, (c, w, h) => {
      c.fillStyle = "#3a3d48"; c.fillRect(0, 0, w, h);
      const tw = w / 36, th = h / 18, tints = ["#ff7ac8", "#6fd3ff", "#ffe24d", "#7dffc4"];
      for (let j = 0; j < 18; j++) for (let i = 0; i < 36; i++) {
        const n = (i * 7 + j * 13 + ((i * j) % 5)) % 10; // fixed pattern, no Math.random
        c.fillStyle = n < 2 ? tints[(i + j) % 4] : n < 5 ? "#ffffff" : n < 8 ? "#dfe5ee" : "#b9c2cf";
        c.fillRect(i * tw + 1, j * th + 1, tw - 2, th - 2);
      }
    });
    const m = silver("dailyDisco", { map: tiles, emissiveMap: tiles, emissive: 0xffffff, emissiveIntensity: 0.5, flatShading: true, roughness: 0.12 });
    S(g, 0.5, m, 0, 0.5, 0, 1, 1, 1, 36, 18); // resting on the plate
    const cap = silver("chain");
    C(g, 0.09, 0.09, 0.06, cap, 0, 1.02, 0, 16);
    add(g, new THREE.TorusGeometry(0.05, 0.015, 8, 16), cap, 0, 1.09, 0);
  },
  pumpkin(g) {
    const o = gloss("pumpkin", 0xff8a1f, 0.5, { clearcoat: 0.3 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; S(g, 0.3, o, Math.cos(a) * 0.22, 0.36, Math.sin(a) * 0.22, 0.8, 1.15, 0.8); }
    C(g, 0.05, 0.07, 0.2, mat("pStem", 0x5d7a2a, 0.8), 0, 0.78, 0, 10);
  },
  goldduck(g) { duckModel(g, gold("goldDuck")); },
  rainbow(g) {
    [0xff4f6d, 0xffa53b, 0xffe14d, 0x5ad66f, 0x4fa8ff].forEach((c, i) => add(g, new THREE.TorusGeometry(0.55 - i * 0.08, 0.045, 10, 32, Math.PI), mat("rb" + c, c, 0.5), 0, 0.12, 0));
    const cloud = mat("cloud", 0xffffff, 0.9);
    for (const s of [-1, 1]) { S(g, 0.16, cloud, s * 0.48, 0.14, 0); S(g, 0.12, cloud, s * 0.62, 0.1, 0.05); S(g, 0.12, cloud, s * 0.36, 0.1, 0.05); }
  },
  snowman(g) {
    // built in a holder at 85% size: the game owns the scale of g itself (it squashes it)
    const s = new THREE.Group(); s.scale.setScalar(0.85); g.add(s);
    const snow = mat("snowman", 0xffffff, 0.9);
    S(s, 0.4, snow, 0, 0.38, 0); S(s, 0.3, snow, 0, 0.92, 0); S(s, 0.21, snow, 0, 1.33, 0, 1, 1, 1, 24, 16);
    add(s, new THREE.ConeGeometry(0.04, 0.2, 10), mat("carrot", 0xff7a1a, 0.6), 0, 1.33, 0.27).rotation.x = Math.PI / 2;
    const coal = mat("coal", 0x111111, 0.6);
    for (let i = 0; i < 3; i++) S(s, 0.028, coal, 0, 1.0 - i * 0.12, 0.29 - i * 0.01, 1, 1, 1, 8, 6);
    add(s, new THREE.TorusGeometry(0.2, 0.045, 8, 24), gloss("scarf", 0xe53935, 0.5), 0, 1.17, 0).rotation.x = Math.PI / 2;
    eyesAt(g, 0.058, [[-0.072, 1.19, 0.154, -0.4, 0.33, 0.86], [0.072, 1.19, 0.154, 0.4, 0.33, 0.86]]); // on the head, above the carrot
  },
  // The classic: a whole watermelon. It holds for a moment, then explodes in a red fountain.
  melon(g) {
    S(g, 0.62, M("melonRind", { map: stripesTex("melonTex", "#2f7d2a", "#123d14", 9), roughness: 0.35, clearcoat: 0.3 }, Phys), 0, 0.53, 0, 1.12, 0.86, 1);
    C(g, 0.02, 0.03, 0.08, mat("pStem", 0x5d7a2a, 0.8), 0, 1.07, 0, 8);
  },
  // A surprise: a wooden pirate chest with gold bands and a lock, coins already peeking out under the lid.
  chest(g) {
    const wood = M("chestWood", { map: woodTex(), color: 0xc07a40, roughness: 0.68 });
    const dark = mat("chestDark", 0x3b220e, 0.8), band = gold("chestGold"), coin = gold("chestCoin", { map: coinTex() });
    RB(g, 0.9, 0.46, 0.6, 0.035, wood, 0, 0.23, 0, 3);                                        // body
    const lid = add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.9, 32, 1, false, 0, Math.PI), wood, 0, 0.46, 0);
    lid.rotation.z = Math.PI / 2;                                                              // a half drum along x: the domed lid
    B(g, 0.92, 0.045, 0.62, band, 0, 0.46, 0);                                                 // gold rim where the lid meets the body
    B(g, 0.92, 0.04, 0.62, band, 0, 0.02, 0);                                                  // and round the foot
    for (const x of [-0.3, 0.3]) {
      B(g, 0.07, 0.46, 0.625, band, x, 0.23, 0);                                               // bands down the body
      const arc = add(g, new THREE.CylinderGeometry(0.312, 0.312, 0.07, 32, 1, false, 0, Math.PI), band, x, 0.46, 0);
      arc.rotation.z = Math.PI / 2;                                                            // and over the lid
      for (const y of [0.1, 0.36]) S(g, 0.018, band, x, y, 0.315, 1, 1, 0.6, 8, 6);           // rivets
    }
    RB(g, 0.15, 0.17, 0.03, 0.02, band, 0, 0.41, 0.31);                                        // lock plate
    add(g, new THREE.CircleGeometry(0.022, 14), dark, 0, 0.43, 0.327);                          // keyhole
    B(g, 0.014, 0.045, 0.004, dark, 0, 0.395, 0.327);
    for (const [x, a] of [[-0.16, 0.2], [-0.07, -0.25], [0.12, 0.1], [0.2, -0.3]] as const) {   // coins squeezed out under the lid
      const c = C(g, 0.05, 0.05, 0.012, coin, x, 0.49, 0.285, 20);
      c.rotation.set(1.25, 0, a);
    }
    const ruby = gloss("chestRuby", 0xe0233f, 0.1, { flatShading: true, emissive: 0x600010, emissiveIntensity: 0.4 });
    S(g, 0.045, ruby, 0, 0.72, 0.16, 1, 1, 0.7, 6, 4);                                         // a ruby set in the lid
    eyesAt(g, 0.07, [[-0.17, 0.27, 0.305, 0, 0, 1], [0.17, 0.27, 0.305, 0, 0, 1]]);
  },
};
