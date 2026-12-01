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
    // Each shard takes the material of a part picked in proportion to that part's size, so a red tee next to a
    // white golf ball, or the neck stripe of a bowling pin, gives a few red shards instead of half of them.
    const parts = surfaceShares(group);
    if (!parts.length) return;
    const total = parts.reduce((a, q) => a + q.w, 0);
    const pick = () => { let x = Math.random() * total; for (const q of parts) { x -= q.w; if (x <= 0) return q.m; } return parts[parts.length - 1].m; };
    const n = o.count ?? (o.powder ? 110 : o.crumbs ? 50 : o.big ? 46 : 28);
    for (let i = 0; i < n && shards.length < 260; i++) { // every shard is a draw call: keep a ceiling
      const m = new THREE.Mesh(SHARED.shard, pick());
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

  /** A squirt from one spot (a pump's spout) along `dir`, a little spread: the drops fly, land and splat like the rest. */
  function jet(colors: number | number[], n: number, at: THREE.Vector3, dir: THREE.Vector3, force: number) {
    const list = Array.isArray(colors) ? colors : [colors];
    for (let i = 0; i < n; i++) {
      const d = dp[head];
      drops.setColorAt(head, tmpColor.setHex(list[i % list.length]));
      head = (head + 1) % DROPS;
      const sp = force * rand(0.8, 1.25);
      d.p.copy(at);
      d.v.set(dir.x * sp + rand(-0.25, 0.25), dir.y * sp + rand(-0.2, 0.3), dir.z * sp + rand(-0.25, 0.25));
      d.life = rand(1.2, 1.8); d.s = rand(0.03, 0.06); d.stuck = false;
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

  // ---- surprise glow: light leaking out round an item that carries a surprise, sparkles rising off it ----
  // Made once for the session (one sprite, one Points cloud, two small canvas textures); nothing per item.
  const dotTex = (draw: (c: CanvasRenderingContext2D, s: number) => void, s = 64) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = s; draw(cv.getContext("2d")!, s);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const haloTex = dotTex((c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,250,225,1)"); g.addColorStop(0.3, "rgba(255,214,90,0.95)"); g.addColorStop(0.62, "rgba(255,180,40,0.45)"); g.addColorStop(1, "rgba(255,170,30,0)");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  }, 128);
  const sparkTex = dotTex((c, s) => { // a four-pointed twinkle
    const m = s / 2, g = c.createRadialGradient(m, m, 0, m, m, m * 0.5);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.fillStyle = "#fff"; c.beginPath();
    c.moveTo(m, 0); c.quadraticCurveTo(m, m, s, m); c.quadraticCurveTo(m, m, m, s); c.quadraticCurveTo(m, m, 0, m); c.quadraticCurveTo(m, m, m, 0); c.fill();
  });
  const haloMat = new THREE.SpriteMaterial({ map: haloTex, color: 0xffd45a, // normal blending: on a bright studio sky additive light just turns white
    transparent: true, depthWrite: false, opacity: 0, fog: false });
  const halo = new THREE.Sprite(haloMat); halo.visible = false; scene.add(halo);
  const SPARKS = 60;
  const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkMat = new THREE.PointsMaterial({ map: sparkTex, size: 0.2, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.frustumCulled = false; sparks.visible = false; scene.add(sparks);
  const sp = Array.from({ length: SPARKS }, () => ({ a: 0, r: 0, y: 0, v: 0, life: 0, max: 1 }));
  const aura = { on: false, k: 0, w: 1, h: 1, x: 0, y: 0, t: 0, tint: new THREE.Color(0xffd45a) };
  /** Light up (or put out) the glow round the item: w, h its size; tint the colour of the light. */
  function glow(on: boolean, w = aura.w, h = aura.h, tint = 0xffd45a) {
    aura.on = on; aura.w = w; aura.h = h; aura.tint.setHex(tint); haloMat.color.setHex(tint);
  }
  /** Where the item stands right now (it hops in from the side). */
  function glowAt(x: number, y: number) { aura.x = x; aura.y = y; }
  function updateGlow(dt: number) {
    aura.k += ((aura.on ? 1 : 0) - aura.k) * (1 - Math.exp(-dt * (aura.on ? 5 : 9)));
    aura.t += dt;
    const live = aura.k > 0.01;
    halo.visible = sparks.visible = live;
    if (!live) return;
    const size = Math.max(aura.w, aura.h) * 2.9 * (1 + 0.09 * Math.sin(aura.t * 5.5));
    halo.scale.set(size, size, 1);
    halo.position.set(aura.x, aura.y + aura.h * 0.5, -0.35);
    haloMat.opacity = aura.k * (0.95 + 0.05 * Math.sin(aura.t * 7.3));
    for (let i = 0; i < SPARKS; i++) {
      const s = sp[i];
      s.life -= dt;
      if (s.life <= 0 && aura.on) { // a new twinkle somewhere round the item, rising
        s.a = rand(0, Math.PI * 2); s.r = aura.w * rand(0.35, 0.7); s.y = rand(0, aura.h * 0.9);
        s.v = rand(0.35, 0.9); s.max = s.life = rand(0.6, 1.3);
      }
      const k = s.life > 0 ? Math.sin((s.life / s.max) * Math.PI) * aura.k : 0;
      s.y += s.v * dt;
      sparkPos.set([aura.x + Math.cos(s.a) * s.r, aura.y + s.y, Math.sin(s.a) * s.r * 0.6 + 0.15], i * 3);
      sparkCol.set([aura.tint.r * k, aura.tint.g * k, aura.tint.b * k], i * 3);
    }
    sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;
  }

  // ---- coin fountain: real 3D coins shoot up out of a surprise and rain down on the plate (one draw call) ----
  const COINS = 90;
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc93c, metalness: 0.75, roughness: 0.25, emissive: 0x5a3a00, emissiveIntensity: 0.7 });
  const coinGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.016, 18);
  const coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, COINS);
  coinMesh.castShadow = true; coinMesh.frustumCulled = false; coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(coinMesh);
  const cp = Array.from({ length: COINS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0 }));
  let coinHead = 0, coinsLive = true;
  /** n coins burst up from height y like a fountain (power > 1 throws them higher). */
  function coinFountain(n: number, y: number, power = 1) {
    for (let i = 0; i < n; i++) {
      const c = cp[coinHead]; coinHead = (coinHead + 1) % COINS;
      const a = rand(0, Math.PI * 2), out = rand(0.5, 2.1) * power;
      c.p.set(Math.cos(a) * 0.12, y, Math.sin(a) * 0.12);
      c.v.set(Math.cos(a) * out, rand(4.2, 7) * Math.sqrt(power), Math.sin(a) * out * 0.7 + 0.5);
      c.r.set(rand(0, 6), rand(0, 6), rand(0, 6)); c.w.set(rand(-16, 16), rand(-6, 6), rand(-16, 16));
      c.life = rand(1.8, 2.6);
    }
    coinsLive = true;
  }
  function updateCoins(dt: number) {
    if (!coinsLive) return;
    let any = false;
    for (let i = 0; i < COINS; i++) {
      const c = cp[i];
      if (c.life > 0) {
        any = true; c.life -= dt;
        c.v.y -= 14 * dt; c.p.addScaledVector(c.v, dt);
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        const fy = (onPlate(c.p) ? 0 : -0.8) + 0.01;
        if (c.p.y < fy) { c.p.y = fy; c.v.y *= -0.35; c.v.x *= 0.55; c.v.z *= 0.55; c.w.multiplyScalar(0.4); if (Math.abs(c.v.y) < 0.5) c.r.x = c.r.z = 0; }
        dummy.position.copy(c.p); dummy.rotation.copy(c.r);
        dummy.scale.setScalar(c.life < 0.35 ? c.life / 0.35 : 1);
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix(); coinMesh.setMatrixAt(i, dummy.matrix);
    }
    coinMesh.instanceMatrix.needsUpdate = true;
    coinsLive = any;
  }

  // ---- sweat: an item that sees the press coming throws off a few cartoon drops (owner, 2026-12-01: sillier) ----
  // A small pool of teardrops (one shared geometry and material, made once), flung up and out, then falling and gone.
  const sweatGeo = new THREE.SphereGeometry(0.055, 10, 8); sweatGeo.scale(1, 1.45, 1); sweatGeo.translate(0, 0.03, 0);
  const sweatMat = new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.1, metalness: 0, emissive: 0x2a6a9a, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });
  const sweats: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(sweatGeo, sweatMat); m.visible = false; scene.add(m); sweats.push({ m, v: new THREE.Vector3(), life: 0 }); }
  let sweatNext = 0;
  function sweat(x: number, y: number, z: number, side: number) {
    const d = sweats[sweatNext++ % sweats.length];
    d.m.position.set(x, y, z); d.m.visible = true; d.life = 0.7; d.m.scale.setScalar(1);
    d.v.set(side * rand(0.9, 1.5), rand(1.1, 1.7), rand(0.1, 0.4));
  }
  function updateSweat(dt: number) {
    for (const d of sweats) {
      if (d.life <= 0) continue;
      d.life -= dt; d.v.y -= 7 * dt;
      d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.z = Math.atan2(-d.v.x, d.v.y); // the drop points the way it flies
      if (d.life < 0.2) d.m.scale.setScalar(Math.max(0.01, d.life / 0.2));
      if (d.life <= 0) d.m.visible = false;
    }
  }

  return {
    shatter, spray, jet, toss, ring, glow, glowAt, coinFountain, sweat,
    update(dt: number) { updateShards(dt); updateDrops(dt); updateLoose(dt); updateRing(dt); updateGlow(dt); updateCoins(dt); updateSweat(dt); },
  };
}

const box = new THREE.Box3(), size = new THREE.Vector3();
/** The item's materials with how much surface each covers (the area of its parts' boxes, in world units). */
export function surfaceShares(group: THREE.Object3D): { m: THREE.Material; w: number }[] {
  const out = new Map<THREE.Material, number>();
  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material || !mesh.visible) return;
    box.setFromObject(mesh).getSize(size);
    const a = size.x * size.y + size.y * size.z + size.z * size.x;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) out.set(m, (out.get(m) ?? 0) + a / list.length);
  });
  return [...out].map(([m, w]) => ({ m, w })).filter((q) => q.w > 0);
}

/** The colour a material shows: its base colour times the average colour of its painted texture, if any. */
const avgCache = new WeakMap<THREE.Texture, THREE.Color>();
let avgCanvas: CanvasRenderingContext2D | null = null;
export function colourOf(m: THREE.Material): number {
  const mt = m as THREE.MeshStandardMaterial, c = new THREE.Color(mt.color ? mt.color.getHex() : 0xffffff);
  const map = mt.map, img = map?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (map && img && img.width && img.height) {
    let avg = avgCache.get(map);
    if (!avg) {
      avgCanvas ??= (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 8; return cv.getContext("2d", { willReadFrequently: true }); })();
      if (avgCanvas) {
        avgCanvas.clearRect(0, 0, 8, 8); avgCanvas.drawImage(img, 0, 0, 8, 8);
        const d = avgCanvas.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        avg = n ? new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace) : new THREE.Color(1, 1, 1);
        avgCache.set(map, avg);
      }
    }
    if (avg) c.multiply(avg);
  }
  return c.getHex();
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
