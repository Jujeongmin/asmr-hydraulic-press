// Daily specials (one per day) and the delivery box.
import {
  THREE, M, Phys, add, S, C, B, RB, mat, gloss, gold, silver, jelly, stripesTex, labelTex, eyesAt, type Builder,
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
  disco(g) {
    S(g, 0.5, silver("disco", { flatShading: true, roughness: 0.1 }), 0, 0.55, 0, 1, 1, 1, 18, 12);
    C(g, 0.02, 0.02, 0.1, silver("chain"), 0, 1.1, 0, 8);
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
  crate(g) {
    RB(g, 0.9, 0.7, 0.7, 0.02, mat("cardboard", 0xc49a6c, 1), 0, 0.35, 0, 2);
    B(g, 0.92, 0.02, 0.16, mat("tape", 0xe8d9b5, 0.4), 0, 0.705, 0);
    B(g, 0.16, 0.72, 0.02, mat("tape", 0xe8d9b5, 0.4), 0, 0.35, 0.355);
    const lbl = add(g, new THREE.PlaneGeometry(0.34, 0.2), M("crateLabel", { map: labelTex("crateLbl", "FRAGILE", "#ffffff", "#d0301a", "#d0301a"), roughness: 0.6 }), 0.24, 0.42, 0.352); lbl.castShadow = false;
  },
};
