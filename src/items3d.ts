// Procedural 3D models for each item. Every builder puts the item's bottom at y = 0.
// Geometries are created per spawn (disposed with the item); materials/textures are shared caches.
import * as THREE from "three";
import { M, box, canvasTex } from "./scene";

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

const stripesTex = (key: string, a: string, b: string, n: number) => canvasTex(key, 256, 128, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * w; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 8) g.lineTo(x + Math.sin(y * 0.15 + i) * 4, y);
    g.lineTo(x + (w / n) * 0.45, h);
    for (let y = h; y >= 0; y -= 8) g.lineTo(x + (w / n) * 0.45 + Math.sin(y * 0.15 + i * 2) * 4, y);
    g.fill();
  }
});
const canTex = () => canvasTex("can", 256, 128, (g, w, h) => {
  g.fillStyle = "#c4161c"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#ffffff"; g.lineWidth = 10; g.beginPath();
  for (let x = 0; x <= w; x += 4) g.lineTo(x, h * 0.55 + Math.sin((x / w) * Math.PI * 4) * 12);
  g.stroke();
  g.fillStyle = "#ffffff"; g.font = "bold 34px sans-serif"; g.fillText("FIZZ", 40, 50); g.fillText("FIZZ", 168, 50);
});
const paintTex = () => canvasTex("paint", 256, 128, (g, w) => {
  g.fillStyle = "#9aa1a8"; g.fillRect(0, 0, w, 128); g.fillStyle = "#1f6fd1"; g.fillRect(0, 30, w, 70);
  g.fillStyle = "#fff"; g.font = "bold 30px sans-serif"; g.fillText("PAINT", 20, 76); g.fillText("PAINT", 150, 76);
});

export const BUILDERS: Record<string, (g: THREE.Group) => void> = {
  apple(g) {
    const body = mesh(new THREE.SphereGeometry(0.42, 32, 24), M("apple", { color: 0xc3221d, roughness: 0.42 }), 0, 0.39, 0);
    body.scale.set(1, 0.92, 1); g.add(body);
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.2, 8), M("stem", { color: 0x5a3a1c, roughness: 0.9 }), 0, 0.84, 0));
    const leaf = mesh(new THREE.SphereGeometry(0.1, 12, 8), M("leaf", { color: 0x3f8f2e, roughness: 0.6 }), 0.09, 0.86, 0);
    leaf.scale.set(1, 0.25, 0.5); leaf.rotation.z = -0.5; g.add(leaf);
  },
  tomato(g) {
    const b = mesh(new THREE.SphereGeometry(0.4, 32, 24), M("tomato", { color: 0xe0381c, roughness: 0.25 }), 0, 0.31, 0);
    b.scale.set(1, 0.78, 1); g.add(b);
    for (let i = 0; i < 5; i++) {
      const s = mesh(new THREE.ConeGeometry(0.05, 0.22, 4), M("leaf", { color: 0x3f8f2e, roughness: 0.6 }), 0, 0.62, 0);
      s.rotation.set(Math.PI / 2.3, i * 1.256, 0, "YXZ"); s.translateY(0.08); g.add(s);
    }
  },
  can(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.8, 40, 10, true), M("canBody", { map: canTex(), metalness: 0.6, roughness: 0.3 }), 0, 0.46, 0));
    const lid = M("alu", { color: 0xcfd4d8, metalness: 1, roughness: 0.25 });
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.06, 40, 2), lid, 0, 0.89, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.06, 40, 2), lid, 0, 0.03, 0));
  },
  tennis(g) {
    g.add(mesh(new THREE.SphereGeometry(0.34, 32, 24), M("tennis", { color: 0xcfe236, roughness: 0.95 }), 0, 0.34, 0));
    const seam = mesh(new THREE.TorusGeometry(0.338, 0.014, 6, 48), M("seam", { color: 0xf4f4ea, roughness: 0.8 }), 0, 0.34, 0);
    seam.rotation.set(0.9, 0.4, 0); g.add(seam);
  },
  bottle(g) {
    const pts = [[0, 0], [0.27, 0], [0.3, 0.04], [0.3, 0.6], [0.22, 0.78], [0.11, 0.9], [0.1, 1.12], [0.125, 1.16], [0.1, 1.18], [0, 1.18]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(mesh(new THREE.LatheGeometry(pts, 32), M("glass", { color: 0x2f9152, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.58, side: THREE.DoubleSide }, THREE.MeshPhysicalMaterial)));
  },
  melon(g) {
    const b = mesh(new THREE.SphereGeometry(0.62, 40, 28), M("melon", { map: stripesTex("melonTex", "#2f7d2a", "#123d14", 9), roughness: 0.35 }), 0, 0.53, 0);
    b.scale.set(1.12, 0.86, 1); g.add(b);
  },
  duck(g) {
    const y = M("duck", { color: 0xffcf1f, roughness: 0.35 });
    const body = mesh(new THREE.SphereGeometry(0.42, 32, 24), y, 0, 0.34, 0); body.scale.set(1.15, 0.8, 0.95); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(0.25, 28, 20), y, 0.24, 0.78, 0));
    const beak = mesh(new THREE.ConeGeometry(0.09, 0.22, 16), M("beak", { color: 0xff7a1a, roughness: 0.4 }), 0.52, 0.74, 0);
    beak.rotation.z = -Math.PI / 2; beak.scale.set(1, 1, 0.55); g.add(beak);
    const eye = M("eye", { color: 0x111111, roughness: 0.2 });
    g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), eye, 0.38, 0.86, 0.15));
    g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), eye, 0.38, 0.86, -0.15));
    g.rotation.y = -0.7;
  },
  pot(g) {
    const pts = [[0, 0], [0.3, 0], [0.32, 0.04], [0.42, 0.68], [0.48, 0.7], [0.48, 0.82], [0.44, 0.82], [0.4, 0.72], [0.0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(mesh(new THREE.LatheGeometry(pts, 36), M("terracotta", { color: 0xbe6136, roughness: 0.85 })));
    g.add(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 32), M("soil", { color: 0x3b2716, roughness: 1 }), 0, 0.73, 0));
  },
  paint(g) {
    const alu = M("alu", { color: 0xcfd4d8, metalness: 1, roughness: 0.25 });
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.82, 40, 10, true), M("paintBody", { map: paintTex(), metalness: 0.65, roughness: 0.35 }), 0, 0.41, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.05, 40, 2), alu, 0, 0.84, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 40, 2), alu, 0, 0.015, 0));
    const handle = mesh(new THREE.TorusGeometry(0.4, 0.018, 6, 32, Math.PI), alu, 0, 0.84, 0); handle.rotation.y = Math.PI / 2; g.add(handle);
  },
  bowling(g) {
    g.add(mesh(new THREE.SphereGeometry(0.5, 40, 28), M("bowl", { color: 0x3a1f6e, roughness: 0.12, metalness: 0.15 }), 0, 0.5, 0));
    const hole = M("hole", { color: 0x050505, roughness: 1 });
    for (const [x, y] of [[-0.12, 0.78], [0.12, 0.78], [0, 0.6]]) {
      const h = mesh(new THREE.CircleGeometry(0.055, 16), hole);
      const n = new THREE.Vector3(x, y - 0.5, 0.5).normalize();
      h.position.copy(n.clone().multiplyScalar(0.502)).add(new THREE.Vector3(0, 0.5, 0));
      h.lookAt(h.position.clone().add(n)); h.castShadow = false; g.add(h);
    }
  },
  safe(g) {
    const gold = M("gold", { color: 0xd9a632, metalness: 1, roughness: 0.25 });
    g.add(box(1.05, 1.0, 0.95, M("safeBody", { color: 0x40464d, metalness: 0.75, roughness: 0.42 }), 0, 0.5, 0, 6));
    g.add(box(0.85, 0.8, 0.04, M("safeDoor", { color: 0x4b525a, metalness: 0.75, roughness: 0.35 }), 0, 0.5, 0.49, 4));
    const dial = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 32), gold, -0.12, 0.55, 0.53); dial.rotation.x = Math.PI / 2; g.add(dial);
    g.add(box(0.06, 0.26, 0.06, gold, 0.24, 0.5, 0.54));
  },
  diamond(g) {
    const gem = M("gem", { color: 0xa6ecff, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.86, emissive: 0x0c3c4c, flatShading: true, clearcoat: 1 }, THREE.MeshPhysicalMaterial);
    g.add(mesh(new THREE.CylinderGeometry(0.62, 0.0, 0.55, 8, 1), gem, 0, 0.275, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.62, 0.24, 8, 1), gem, 0, 0.67, 0));
  },
};
