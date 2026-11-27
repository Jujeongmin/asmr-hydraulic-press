// Zone 2: Glass Fruit. Each one looks like the real fruit from the outside, but made of glossy coloured glass
// (no visible insides). They creak, then burst into shards and juice.
// The zone ends with Prince Rupert's Drop, the glass that shrugs off the press.
import {
  THREE, M, Phys, V3, add, S, C, mat, strawberryGeo, appleGeo, taperTube, stripesTex, diamondTex, type Builder, type G,
} from "./kit";

/** Solid-looking coloured glass: deep colour, mirror-like coat, a soft inner glow. */
const glassFruit = (key: string, color: number, extra: Record<string, unknown> = {}) =>
  M(key, { color, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.86, clearcoat: 1, clearcoatRoughness: 0.03,
    emissive: color, emissiveIntensity: 0.22, envMapIntensity: 1.6, ...extra }, Phys);
const leafM = () => glassFruit("gLeaf", 0x2fbf6a);
const stemM = () => glassFruit("gStem", 0x7a5a2a);
const leaf = (g: G, x: number, y: number, z: number, s = 1, rz = -0.4) => { const l = S(g, 0.12 * s, leafM(), x, y, z, 1.6, 0.25, 0.8, 14, 8); l.rotation.z = rz; return l; };
const bananaCurve = () => new THREE.CatmullRomCurve3([V3(-0.55, 0.4, 0), V3(-0.3, 0.2, 0.05), V3(0, 0.16, 0.08), V3(0.3, 0.2, 0.05), V3(0.55, 0.4, 0)]);

export const glass: Record<string, Builder> = {
  gstrawberry(g) {
    const body = strawberryGeo(2.7); body.rotateX(Math.PI); body.translate(0, 0.72, 0);
    add(g, body, glassFruit("gStraw", 0xff2d55));
    const seed = glassFruit("gSeed", 0xffe28a);
    for (let i = 0; i < 26; i++) { // seeds sit on the skin
      const t = 0.16 + (i % 7) * 0.1, a = i * 2.39;
      const r = 0.352 * Math.sin(Math.PI * Math.min(0.94, t * 1.02));
      S(g, 0.02, seed, Math.cos(a) * r, 0.7 - t * 0.6, Math.sin(a) * r, 1, 1.5, 0.7, 8, 6);
    }
    for (let i = 0; i < 6; i++) { const l = add(g, new THREE.ConeGeometry(0.07, 0.28, 4), leafM(), 0, 0.72, 0); l.rotation.set(Math.PI / 2.1, i * 1.05, 0, "YXZ"); l.translateY(0.1); l.scale.z = 0.3; }
    C(g, 0.02, 0.025, 0.12, stemM(), 0, 0.78, 0, 8);
  },
  ggrape(g) {
    const m = glassFruit("gGrape", 0x8e44ff);
    for (let row = 0; row < 5; row++) {
      const n = Math.max(1, 5 - row);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + row * 0.7; S(g, 0.14, m, Math.cos(a) * 0.065 * n, 0.15 + row * 0.17, Math.sin(a) * 0.065 * n, 1, 1.12, 1, 22, 16); }
    }
    add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0, 0.95, 0), V3(0.02, 1.08, 0), V3(0.12, 1.15, 0)), 10, 0.022, 8), stemM());
    leaf(g, 0.16, 1.1, 0.02, 1.1, 0.3);
  },
  // Two glass cherries on forked stems.
  gcherry(g) {
    const m = glassFruit("gCherry", 0xd1102a);
    S(g, 0.3, m, -0.26, 0.3, 0.05, 1, 0.95, 1); S(g, 0.3, m, 0.3, 0.3, -0.05, 1, 0.95, 1);
    const stem = (x: number, z: number) => add(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(x, 0.56, z), V3(x * 0.6, 0.95, z * 0.5), V3(0.04, 1.15, 0)), 14, 0.018, 8), stemM());
    stem(-0.26, 0.05); stem(0.3, -0.05);
    leaf(g, 0.14, 1.14, 0, 1.2, 0.35);
  },
  gorange(g) {
    S(g, 0.42, glassFruit("gOrange", 0xff9a1f), 0, 0.42, 0);
    S(g, 0.04, stemM(), 0, 0.84, 0, 1.4, 0.5, 1.4, 10, 8);
    leaf(g, 0.1, 0.87, 0);
  },
  gbanana(g) {
    add(g, taperTube(bananaCurve(), (t) => 0.035 + 0.115 * Math.sin(Math.PI * t)), glassFruit("gBanana", 0xffe14d));
    const tip = glassFruit("gBananaTip", 0x6b4a1f);
    S(g, 0.04, tip, -0.55, 0.4, 0, 1, 1, 1, 8, 6); C(g, 0.025, 0.04, 0.12, tip, 0.59, 0.46, 0, 8).rotation.z = -0.6;
  },
  gapple(g) {
    add(g, appleGeo(0.42), glassFruit("gApple", 0xe8232d));
    C(g, 0.022, 0.03, 0.2, stemM(), 0, 0.82, 0, 8);
    leaf(g, 0.1, 0.85, 0, 0.95, -0.5);
  },
  gmango(g) {
    S(g, 0.4, glassFruit("gMango", 0xffa726), 0, 0.38, 0, 1.35, 0.95, 0.92).rotation.z = 0.15;
    S(g, 0.045, stemM(), -0.5, 0.48, 0, 1, 0.6, 1, 8, 6);
  },
  gpineapple(g) {
    S(g, 0.37, glassFruit("gPine", 0xffffff, { map: diamondTex("pineTex", "#ffd23f", "#d98c0a"), emissive: 0xffc61a }), 0, 0.56, 0, 1, 1.5, 1);
    for (let i = 0; i < 10; i++) { const l = add(g, new THREE.ConeGeometry(0.07, 0.48 - (i % 2) * 0.12, 4), leafM(), 0, 1.08, 0); l.rotation.set(0.25 + (i % 2) * 0.35, i * 0.63, 0, "YXZ"); l.translateY(0.14); l.scale.z = 0.35; }
  },
  gmelon(g) {
    S(g, 0.64, glassFruit("gMelonRind", 0xffffff, { map: stripesTex("gMelonStripe", "#3fc45a", "#146b2a", 9), emissive: 0x1f9a3f }), 0, 0.55, 0, 1.12, 0.86, 1);
    C(g, 0.02, 0.03, 0.08, stemM(), 0, 1.1, 0, 8);
  },
  // Prince Rupert's Drop: a clear tempered-glass teardrop with a long, thin, almost straight tail, lying on the
  // plate with the tail tip touching down. The head survives several full presses before it turns to powder.
  rupert(g) {
    // Modelled on real photos: a crystal-clear, elongated glass head with tiny trapped bubbles, bright edges and
    // sharp highlights, running into a long hair-thin tail that curls and loops. It lies on the plate.
    const R = 0.28, L = 0.86;
    const d = new THREE.Group(); d.position.set(-0.36, R, 0.05); g.add(d); // origin = centre of the head
    // clear body: almost invisible face-on, bright at grazing angles (sheen acts as the rim light of thick glass)
    const clear = M("rupertGlass", { color: 0xeafffb, roughness: 0.0, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false,
      clearcoat: 1, clearcoatRoughness: 0.0, specularIntensity: 1, envMapIntensity: 3.2, emissive: 0x8fe0d2, emissiveIntensity: 0.05,
      sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.25 }, Phys);
    const rim = M("rupertRim", { color: 0xbff5ec, roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.BackSide,
      emissive: 0xbff5ec, emissiveIntensity: 0.35 }, Phys); // faint back wall, so the head reads as a solid drop
    const drop = (scale: number) => {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 56; i++) {
        const y = (i / 56) * L;
        const r = y < R ? Math.sqrt(Math.max(0, R * R - (y - R) * (y - R))) : R / Math.pow(1 + ((y - R) / 0.2) ** 2, 1.15);
        pts.push(new THREE.Vector2(Math.max(0.0001, r * scale), y));
      }
      const geo = new THREE.LatheGeometry(pts, 48);
      geo.rotateZ(-Math.PI / 2); geo.translate(-R, 0, 0); // head centred on the origin, neck pointing +x
      return geo;
    };
    add(d, drop(1.04), rim); add(d, drop(1), clear);
    // the neck runs on into a hair-thin tail that curls back toward the viewer and ends in a small loop
    const tail = new THREE.CatmullRomCurve3([
      V3(0.56, 0, 0), V3(0.74, -0.06, 0.03), V3(0.9, -0.2, 0.16), V3(0.84, -0.25, 0.4), V3(0.62, -0.26, 0.5),
      V3(0.44, -0.26, 0.4), V3(0.48, -0.25, 0.22), V3(0.64, -0.22, 0.24), V3(0.7, -0.14, 0.34),
    ]);
    const hair = M("rupertTail", { color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.7, clearcoat: 1, emissive: 0xdffffa, emissiveIntensity: 0.55 }, Phys);
    add(d, taperTube(tail, (t) => 0.02 * (1 - t * 0.8) + 0.004, 64, 8), hair);
    // tiny air bubbles frozen inside the head, and the bright spot where light focuses through it
    const bubble = mat("rupertBubble", 0xffffff, 0.1, 0, { emissive: 0xffffff, emissiveIntensity: 0.9 });
    for (let i = 0; i < 14; i++) { const a = i * 2.4, rr = 0.05 + (i % 5) * 0.035; S(d, 0.008 + (i % 3) * 0.005, bubble, 0.02 + Math.cos(a) * rr * 1.3, Math.sin(a * 1.3) * rr, Math.sin(a) * rr, 1, 1, 1, 8, 6); }
    S(d, 0.1, M("rupertGlint", { color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 1 }), -0.06, 0.1, 0.12, 1.1, 0.5, 0.4, 14, 10).rotation.z = 0.5;
  },
};
