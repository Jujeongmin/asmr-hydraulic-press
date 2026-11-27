// Break effects: shards (hard items), juice drops (soft/liquid), metal crumple.
// Shards share one geometry and the item's cached materials; drops are a single InstancedMesh.
import * as THREE from "three";
import { SHARED } from "./scene";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const onPlate = (p: THREE.Vector3) => Math.abs(p.x) < 1.45 && Math.abs(p.z) < 0.95;

type ShardData = { v: THREE.Vector3; w: THREE.Vector3; life: number; s: number };

export function createEffects(scene: THREE.Scene) {
  const shards: THREE.Mesh[] = [];

  function shatter(group: THREE.Group, w: number, h: number, big: boolean) {
    const mats: THREE.Material[] = [];
    group.traverse((m) => { if ((m as THREE.Mesh).isMesh) mats.push((m as THREE.Mesh).material as THREE.Material); });
    const n = big ? 46 : 28;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(SHARED.shard, mats[i % mats.length]);
      const s = rand(0.05, 0.16) * w;
      m.scale.set(s, s * rand(0.4, 1.2), s * rand(0.5, 1)); m.castShadow = true;
      const a = rand(0, Math.PI * 2), r = rand(0, w * 0.4);
      m.position.set(Math.cos(a) * r, rand(0.05, Math.max(0.2, h)), Math.sin(a) * r);
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      const sp = rand(1.5, 5) * (big ? 1.3 : 1);
      const d: ShardData = {
        v: new THREE.Vector3(Math.cos(a) * sp, rand(1, 4.5), Math.sin(a) * sp * 0.7 + 0.6),
        w: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), life: rand(1.8, 2.6), s,
      };
      m.userData = d;
      scene.add(m); shards.push(m);
    }
  }

  function updateShards(dt: number) {
    for (let i = shards.length - 1; i >= 0; i--) {
      const m = shards[i], u = m.userData as ShardData;
      u.v.y -= 14 * dt; m.position.addScaledVector(u.v, dt);
      m.rotation.x += u.w.x * dt; m.rotation.y += u.w.y * dt; m.rotation.z += u.w.z * dt;
      const floorY = onPlate(m.position) ? 0 : -0.8;
      if (m.position.y < floorY + u.s * 0.5) {
        m.position.y = floorY + u.s * 0.5; u.v.y *= -0.28; u.v.x *= 0.6; u.v.z *= 0.6; u.w.multiplyScalar(0.5);
      }
      u.life -= dt;
      if (u.life < 0.4) m.scale.multiplyScalar(Math.max(0, 1 - dt * 6));
      if (u.life <= 0) { scene.remove(m); shards.splice(i, 1); } // shared geometry/material: nothing to dispose
    }
  }

  // ---- juice drops ----
  const DROPS = 160;
  // one draw call; each drop gets its own colour (e.g. apple = red skin bits + yellow flesh)
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
  const drops = new THREE.InstancedMesh(SHARED.drop, dropMat, DROPS);
  drops.castShadow = true;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < DROPS; i++) drops.setColorAt(i, tmpColor.setHex(0xffffff));
  scene.add(drops);
  const dp = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0, stuck: false }));
  const dummy = new THREE.Object3D();
  let head = 0;

  function spray(colors: number | number[], n: number, force: number, y: number) {
    const list = Array.isArray(colors) ? colors : [colors];
    for (let i = 0; i < n; i++) {
      const d = dp[head];
      drops.setColorAt(head, tmpColor.setHex(list[i % list.length]));
      head = (head + 1) % DROPS;
      const a = rand(0, Math.PI * 2), sp = rand(1.2, 4.2) * force;
      d.p.set(Math.cos(a) * 0.3, y, Math.sin(a) * 0.3);
      d.v.set(Math.cos(a) * sp, rand(0.6, 3.2) * force, Math.sin(a) * sp * 0.6 + 0.5);
      d.life = rand(1.2, 1.9); d.s = rand(0.035, 0.08); d.stuck = false;
    }
    if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
  }

  function updateDrops(dt: number) {
    for (let i = 0; i < DROPS; i++) {
      const d = dp[i];
      if (d.life > 0) {
        d.life -= dt;
        if (!d.stuck) {
          d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt);
          const fy = onPlate(d.p) ? 0 : -0.8;
          if (d.p.y < fy + 0.01) { d.p.y = fy + 0.01; d.stuck = true; }
        }
        const k = d.life < 0.3 ? d.life / 0.3 : 1;
        dummy.position.copy(d.p);
        dummy.scale.set(d.s * (d.stuck ? 1.8 : 1) * k, d.s * (d.stuck ? 0.25 : 1) * k, d.s * (d.stuck ? 1.8 : 1) * k);
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }

  return { shatter, spray, update(dt: number) { updateShards(dt); updateDrops(dt); } };
}

// Displace an item's own (non-shared) geometry once so metal looks crumpled.
function hash3(x: number, y: number, z: number) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
export function crumple(group: THREE.Group, amp: number) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const qx = Math.round(x * 400) / 400, qy = Math.round(y * 400) / 400, qz = Math.round(z * 400) / 400;
      pos.setXYZ(i, x + (hash3(qx, qy, qz) - 0.5) * amp, y + (hash3(qy, qz, qx) - 0.5) * amp * 0.6, z + (hash3(qz, qx, qy) - 0.5) * amp);
    }
    pos.needsUpdate = true; m.geometry.computeVertexNormals();
  });
}
