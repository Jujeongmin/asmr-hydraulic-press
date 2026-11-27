// Break effects: shards (hard items), juice (soft/liquid), metal crumple.
// Modelled on real press footage: juicy things spray up and out like a fountain and leave splats everywhere.
// Shards share one geometry and the item's cached materials; juice is a single InstancedMesh (one draw call).
import * as THREE from "three";
import { SHARED } from "./scene";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const onPlate = (p: THREE.Vector3) => Math.abs(p.x) < 1.45 && Math.abs(p.z) < 0.95;

type ShardData = { v: THREE.Vector3; w: THREE.Vector3; life: number; s: number };
/** crumbs: small flat fragments that tumble a short way and settle (chips, cookies), instead of flying shards. */
export type ShatterOpts = { big?: boolean; powder?: boolean; crumbs?: boolean; count?: number };
export type SprayOpts = { up?: number; radius?: number; size?: number };

export function createEffects(scene: THREE.Scene) {
  const shards: THREE.Mesh[] = [];

  function shatter(group: THREE.Object3D, w: number, h: number, o: ShatterOpts = {}) {
    const mats: THREE.Material[] = [];
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      if (Array.isArray(mesh.material)) mats.push(...mesh.material); else mats.push(mesh.material);
    });
    if (!mats.length) return;
    const n = o.count ?? (o.powder ? 110 : o.crumbs ? 50 : o.big ? 46 : 28);
    for (let i = 0; i < n && shards.length < 260; i++) { // every shard is a draw call: keep a ceiling
      const m = new THREE.Mesh(SHARED.shard, mats[i % mats.length]);
      const s = rand(0.05, 0.16) * Math.max(0.6, w) * (o.powder ? 0.3 : o.crumbs ? 0.55 : 1);
      m.scale.set(s, s * (o.crumbs ? rand(0.1, 0.28) : rand(0.4, 1.2)), s * rand(0.5, 1)); m.castShadow = !o.powder;
      const a = rand(0, Math.PI * 2), r = rand(0, w * (o.crumbs ? 0.55 : 0.4));
      m.position.set(Math.cos(a) * r, rand(0.05, Math.max(0.2, h)), Math.sin(a) * r);
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      const sp = rand(1.5, 5) * (o.big ? 1.3 : 1) * (o.powder ? 1.9 : 1) * (o.crumbs ? 0.32 : 1);
      const d: ShardData = {
        v: new THREE.Vector3(Math.cos(a) * sp, rand(1, 4.5) * (o.powder ? 1.4 : o.crumbs ? 0.4 : 1), Math.sin(a) * sp * 0.7 + (o.crumbs ? 0.15 : 0.6)),
        w: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), life: o.crumbs ? rand(2.4, 3.2) : rand(1.8, 2.6), s,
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

  // ---- juice: flying drops that turn into flat splats where they land ----
  const DROPS = 420;
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 });
  const drops = new THREE.InstancedMesh(SHARED.drop, dropMat, DROPS);
  drops.castShadow = true; drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < DROPS; i++) drops.setColorAt(i, tmpColor.setHex(0xffffff));
  scene.add(drops);
  const dp = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0, stuck: false }));
  const dummy = new THREE.Object3D();
  let head = 0;

  /** up > 1 throws the juice higher (fountain); radius is where around the item it starts. */
  function spray(colors: number | number[], n: number, force: number, y: number, o: SprayOpts = {}) {
    const list = Array.isArray(colors) ? colors : [colors];
    const up = o.up ?? 1, radius = o.radius ?? 0.3, size = o.size ?? 1;
    for (let i = 0; i < n; i++) {
      const d = dp[head];
      drops.setColorAt(head, tmpColor.setHex(list[i % list.length]));
      head = (head + 1) % DROPS;
      const a = rand(0, Math.PI * 2), sp = rand(1.0, 4.4) * force, rr = radius * rand(0.5, 1);
      d.p.set(Math.cos(a) * rr, y + rand(0, 0.12), Math.sin(a) * rr);
      d.v.set(Math.cos(a) * sp, rand(0.5, 3.6) * force * up, Math.sin(a) * sp * 0.65 + 0.5);
      d.life = rand(1.3, 2.0); d.s = rand(0.022, 0.07) * size; d.stuck = false;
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
          if (d.p.y < fy + 0.012) { d.p.y = fy + 0.012; d.stuck = true; d.life = Math.max(d.life, rand(1.6, 2.6)); } // splats linger
        }
        const k = d.life < 0.35 ? d.life / 0.35 : 1;
        dummy.position.copy(d.p);
        if (d.stuck) { // a flat splat on the plate or floor
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(d.s * 2.6 * k, d.s * 0.16 * k, d.s * 2.6 * k);
        } else {       // a streak of juice stretched along its flight path, not a round ball
          dummy.lookAt(d.p.x + d.v.x, d.p.y + d.v.y, d.p.z + d.v.z);
          const stretch = 1 + Math.min(3, d.v.length() * 0.45);
          dummy.scale.set(d.s * 0.75 * k, d.s * 0.75 * k, d.s * stretch * k);
        }
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }

  // ---- thrown objects (googly eyes): fly, bounce, roll, then shrink away ----
  type Loose = { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; life: number; r: number };
  const loose: Loose[] = [];
  /** The object must already be in the scene with shared geometry (nothing is disposed when it goes). */
  function toss(o: THREE.Object3D, v: THREE.Vector3, r: number) {
    loose.push({ o, v, w: new THREE.Vector3(rand(-10, 10), rand(-10, 10), rand(-10, 10)), life: rand(2.2, 3), r });
  }
  function updateLoose(dt: number) {
    for (let i = loose.length - 1; i >= 0; i--) {
      const l = loose[i];
      l.v.y -= 14 * dt; l.o.position.addScaledVector(l.v, dt);
      l.o.rotateX(l.w.x * dt); l.o.rotateY(l.w.y * dt);
      const fy = (onPlate(l.o.position) ? 0 : -0.8) + l.r;
      if (l.o.position.y < fy) {
        l.o.position.y = fy;
        l.v.y = l.v.y < -0.8 ? l.v.y * -0.5 : 0;
        l.v.x *= 0.8; l.v.z *= 0.8; l.w.multiplyScalar(0.8);
      }
      l.life -= dt;
      if (l.life < 0.3) l.o.scale.multiplyScalar(Math.max(0, 1 - dt * 8));
      if (l.life <= 0) { scene.remove(l.o); loose.splice(i, 1); }
    }
  }

  // ---- shock ring on the plate ----
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), ringMat);
  ringMesh.rotation.x = -Math.PI / 2; ringMesh.position.y = 0.014; ringMesh.visible = false; scene.add(ringMesh);
  let ringT = 1, ringR = 1;
  function ring(radius: number) { ringT = 0; ringR = radius; ringMesh.visible = true; }
  function updateRing(dt: number) {
    if (ringT >= 1) return;
    ringT = Math.min(1, ringT + dt / 0.38);
    ringMesh.scale.setScalar(ringR * (0.6 + 2.4 * (1 - Math.pow(1 - ringT, 3))));
    ringMat.opacity = 0.7 * (1 - ringT);
    if (ringT >= 1) ringMesh.visible = false;
  }

  return { shatter, spray, toss, ring, update(dt: number) { updateShards(dt); updateDrops(dt); updateLoose(dt); updateRing(dt); } };
}

// Displace an item's own (non-shared) geometry so metal looks buckled. Call a few times for deeper dents.
function hash3(x: number, y: number, z: number) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
export function crumple(group: THREE.Object3D, amp: number, seed = 0) {
  const done = new Set<THREE.BufferGeometry>(); // geometries can be shared by several meshes of one item
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || done.has(m.geometry) || m.geometry.userData.shared) return;
    done.add(m.geometry);
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const qx = Math.round(x * 400) / 400 + seed, qy = Math.round(y * 400) / 400, qz = Math.round(z * 400) / 400;
      pos.setXYZ(i, x + (hash3(qx, qy, qz) - 0.5) * amp, y + (hash3(qy, qz, qx) - 0.5) * amp * 0.6, z + (hash3(qz, qx, qy) - 0.5) * amp);
    }
    pos.needsUpdate = true; m.geometry.computeVertexNormals();
  });
}
