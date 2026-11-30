// Zone 4: Treasure Vault. Heavy metal that groans and folds, and gems that hold out, then burst.
import {
  THREE, M, Phys, add, S, C, B, RB, lathe, sub, mat, gloss, gold, silver, taper, starShape, gem,
  RoundedBoxGeometry, coinTex, canvasTex, eyesAt, type Builder, type G,
} from "./kit";

// Loose gem standing straight on the press plate (no display cushion).
const onPlate = (g: G, key: string, color: number, cut: "brilliant" | "emerald", scale: number) => {
  const s = sub(g); s.scale.setScalar(scale); gem(s, key, color, cut);
  if (cut === "brilliant") { // kit.gem's round cut ends in a point: give it a small flat culet so it stands on the plate
    const pav = s.children[0] as THREE.Mesh; pav.geometry.dispose(); pav.geometry = new THREE.CylinderGeometry(0.55, 0.1, 0.5, 8);
  }
  // Eyes on the crown facets that face the viewer (found by a ray), above the girdle, so its overhang never covers them.
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(s), top = box.max.y, h = top - box.min.y, ray = new THREE.Raycaster(), pts: number[][] = [];
  for (const x of [-0.13, 0.13].map((f) => f * scale)) {
    ray.set(new THREE.Vector3(x, top - h * 0.2, 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(s, true)[0];
    if (!hit || !hit.face) return; // fall back to the automatic placement
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    pts.push([hit.point.x, hit.point.y, hit.point.z, n.x, n.y, n.z]);
  }
  eyesAt(g, 0.085 * Math.min(1.2, scale), pts);
};

export const treasure: Record<string, Builder> = {
  coins(g) {
    const geo = new THREE.CylinderGeometry(0.13, 0.13, 0.035, 28); // shared by the coins of this pile only
    const faceM = M("coinFace", { map: coinTex(), metalness: 0.7, roughness: 0.28, emissive: 0x5a3a00, emissiveIntensity: 0.5 });
    const edge = gold("goldCoinEdge");
    for (let i = 0; i < 40; i++) {
      const r = Math.sqrt(Math.random()) * 0.48, a = Math.random() * 6.28;
      const c = add(g, geo, [edge, faceM, faceM], Math.cos(a) * r, 0.02 + (0.48 - r) * 0.8 * Math.random() + Math.floor(i / 14) * 0.035, Math.sin(a) * r);
      c.rotation.set(Math.random() * 0.7, Math.random() * 6, Math.random() * 0.7);
    }
  },
  cup(g) {
    lathe(g, [[0, 0], [0.3, 0], [0.3, 0.05], [0.07, 0.12], [0.06, 0.4], [0.3, 0.55], [0.38, 0.95], [0.35, 0.95], [0.27, 0.58], [0, 0.5]], silver("silverCup", { side: THREE.DoubleSide }), 48);
    add(g, new THREE.TorusGeometry(0.33, 0.02, 8, 48), gold("goldTrim"), 0, 0.72, 0).rotation.x = Math.PI / 2;
    const gems = [0xe0115f, 0x1fbf6a, 0x2251ff];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; S(g, 0.035, gloss("cupGem" + (i % 3), gems[i % 3], 0.05, { flatShading: true, emissive: gems[i % 3], emissiveIntensity: 0.3 }), Math.cos(a) * 0.335, 0.72, Math.sin(a) * 0.335, 1, 1, 1, 8, 6); }
  },
  goldbar(g) {
    const stamp = canvasTex("barStamp", 256, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#ffe27a"); gr.addColorStop(1, "#e3ae34");
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = "#b8861f"; c.lineWidth = 4; c.strokeRect(20, 20, w - 40, h - 40);
      c.fillStyle = "#a87818"; c.font = "bold 26px sans-serif"; c.textAlign = "center"; c.fillText("999.9", w / 2, h / 2 - 2); c.font = "bold 16px sans-serif"; c.fillText("FINE GOLD", w / 2, h / 2 + 22);
    });
    const goldM = M("goldBarStamp", { map: stamp, metalness: 0.72, roughness: 0.25, emissive: 0x5a3a00, emissiveIntensity: 0.55 });
    const bar = (x: number, y: number, z: number, ry: number) => { add(g, taper(new RoundedBoxGeometry(0.6, 0.2, 0.3, 2, 0.03), 0.8), goldM, x, y, z).rotation.y = ry; };
    bar(-0.32, 0.1, 0, 0); bar(0.32, 0.1, 0, 0); bar(0, 0.1, 0.34, 0.05); bar(0, 0.3, 0.12, 0.1); bar(-0.05, 0.5, 0.1, -0.15);
  },
  crown(g) {
    const gd = gold("crownGold", { side: THREE.DoubleSide });
    S(g, 0.37, M("velvet", { color: 0x8e1b3a, roughness: 0.95, sheen: 1, sheenColor: 0xff8fb0 }, Phys), 0, 0.2, 0, 1, 0.75, 1);
    C(g, 0.4, 0.38, 0.32, gd, 0, 0.16, 0, 48, 1, true);
    const pearl = M("pearl", { color: 0xfffaf0, roughness: 0.15, clearcoat: 1, sheen: 1, sheenColor: 0xffd9f0 }, Phys);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; S(g, 0.025, pearl, Math.cos(a) * 0.395, 0.04, Math.sin(a) * 0.395, 1, 1, 1, 8, 6); }
    const cols = [0xff2d55, 0x3fd0ff, 0x3ddc84];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      add(g, new THREE.ConeGeometry(0.08, 0.32, 4), gd, x * 0.38, 0.47, z * 0.38);
      S(g, 0.035, pearl, x * 0.38, 0.65, z * 0.38, 1, 1, 1, 10, 8);
      S(g, 0.05, gloss("crownGem" + (i % 3), cols[i % 3], 0.05, { flatShading: true, emissive: cols[i % 3], emissiveIntensity: 0.3 }), x * 0.405, 0.18, z * 0.405, 1, 1, 1, 8, 6);
    }
  },
  ruby(g) { onPlate(g, "ruby", 0xe0115f, "brilliant", 1.1); },
  emerald(g) { onPlate(g, "emerald", 0x1fbf6a, "emerald", 1.3); },
  sapphire(g) { onPlate(g, "sapphire", 0x2251ff, "brilliant", 1.1); },
  trophy(g) {
    const gd = gold("trophyGold", { side: THREE.DoubleSide });
    RB(g, 0.48, 0.18, 0.48, 0.03, gloss("trophyBase", 0x2b2b2b, 0.3), 0, 0.09, 0, 3);
    RB(g, 0.3, 0.07, 0.01, 0.01, gold("plaque"), 0, 0.09, 0.245, 2);
    lathe(g, [[0, 0.18], [0.08, 0.18], [0.06, 0.45], [0.36, 0.7], [0.4, 1.02], [0.36, 1.02], [0.3, 0.75], [0, 0.66]], gd, 48);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.14, 0.03, 8, 20, Math.PI), gd, s * 0.42, 0.85, 0).rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    add(g, new THREE.ExtrudeGeometry(starShape(0.14, 0.06), { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 }), gd, 0, 1.18, -0.02);
  },
  safe(g) {
    const gd = gold("safeGold");
    RB(g, 1.05, 1.0, 0.95, 0.06, M("safeBody", { color: 0x4a515a, roughness: 0.35, metalness: 0.6, clearcoat: 0.4 }, Phys), 0, 0.55, 0, 3);
    RB(g, 0.85, 0.8, 0.04, 0.03, mat("safeDoor", 0x59616b, 0.35, 0.6), 0, 0.55, 0.49, 2);
    add(g, new THREE.TorusGeometry(0.14, 0.02, 8, 32), gd, 0.18, 0.55, 0.53);
    for (let i = 0; i < 4; i++) B(g, 0.28, 0.018, 0.018, gd, 0.18, 0.55, 0.53).rotation.z = (i / 4) * Math.PI;
    C(g, 0.1, 0.1, 0.05, gd, -0.2, 0.62, 0.53, 32).rotation.x = Math.PI / 2;
    const bolt = silver("bolt");
    for (const [x, y] of [[-0.38, 0.9], [0.38, 0.9], [-0.38, 0.2], [0.38, 0.2]]) S(g, 0.025, bolt, x, y, 0.51, 1, 1, 0.5, 8, 6);
    for (const [x, z] of [[0.42, 0.38], [-0.42, 0.38], [0.42, -0.38], [-0.42, -0.38]]) C(g, 0.06, 0.07, 0.05, mat("safeFoot", 0x222222, 0.5), x, 0.025, z, 12);
  },
  diamond(g) { onPlate(g, "diamondGem", 0xa6ecff, "brilliant", 1.35); },
};
