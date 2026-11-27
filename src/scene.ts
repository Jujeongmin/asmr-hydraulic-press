// Renderer, lights, the press machine, and shared GPU resources.
// Shared materials/textures/geometries live for the whole session and are never disposed.
// Per-item geometries are disposed in game.ts (disposeSlot).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export function createRenderer(host: HTMLElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  host.appendChild(r.domElement);
  return r;
}

// ---- material variants ----
// Items keep their real look in every world (a marshmallow must still look like a marshmallow).
// withVariant is only used for special items like the Golden Duck.
export const VARIANTS = ["gold", "ice", "lava", "neon", "chrome", "candy", "shadow"] as const;
export type Variant = (typeof VARIANTS)[number] | "";
export const variantFor = (_cycle: number): Variant => ""; // worlds no longer re-skin items
const VARIANT_LOOK: Record<Exclude<Variant, "">, Record<string, unknown>> = {
  gold: { color: 0xf2c14e, metalness: 1, roughness: 0.22, map: null },
  ice: { color: 0xbfe9ff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.78, map: null },
  lava: { color: 0x2b0f08, metalness: 0.1, roughness: 0.75, emissive: 0xff4a00, emissiveIntensity: 0.75, map: null },
  neon: { color: 0x1d0a2e, metalness: 0.2, roughness: 0.3, emissive: 0xff2fd0, emissiveIntensity: 1.1, map: null },
  chrome: { color: 0xeef3f6, metalness: 1, roughness: 0.04, map: null },
  candy: { color: 0xff8fc8, metalness: 0, roughness: 0.28, map: null },
  shadow: { color: 0x0e0e12, metalness: 0.3, roughness: 0.5, emissive: 0x4b1a8a, emissiveIntensity: 0.45, map: null },
};
export const VARIANT_JUICE: Record<Exclude<Variant, "">, number> = {
  gold: 0xf2c14e, ice: 0xbfe9ff, lava: 0xff5a10, neon: 0xff2fd0, chrome: 0xdde6ec, candy: 0xff8fc8, shadow: 0x6a2bbf,
};
let activeVariant: Variant = "";
/** Build items inside this to get the re-skinned materials of a material world. */
export function withVariant<R>(v: Variant, fn: () => R): R {
  const prev = activeVariant; activeVariant = v;
  try { return fn(); } finally { activeVariant = prev; }
}

// ---- shared caches ----
const matCache = new Map<string, THREE.Material>();
export function M<T extends THREE.Material = THREE.MeshStandardMaterial>(key: string, opts?: Record<string, unknown>, Ctor: new (o?: any) => T = THREE.MeshStandardMaterial as any): T {
  let k = key, o = opts;
  if (activeVariant && !key.startsWith("@")) { // "@" keys (press parts, effects) never change look
    k = key + "|" + activeVariant;
    o = { ...(opts || {}), ...VARIANT_LOOK[activeVariant] };
    if (o.emissive === undefined) o.emissive = 0x000000;
    if (Ctor !== (THREE.MeshPhysicalMaterial as any)) { delete o.clearcoat; delete o.transmission; }
  }
  if (!matCache.has(k)) matCache.set(k, new Ctor(o));
  return matCache.get(k) as T;
}
const texCache = new Map<string, THREE.CanvasTexture>();
export function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
export const SHARED = {
  shard: new THREE.TetrahedronGeometry(1, 0),
  drop: new THREE.SphereGeometry(1, 8, 6),
  disc: new THREE.CircleGeometry(1, 36),
};
for (const g of Object.values(SHARED)) g.userData.shared = true;

export function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, seg = 1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, seg, seg, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export const REST = 2.55;   // head bottom height when idle
const BEAM = 3.95;          // bottom of the top beam

export type Press = { head: THREE.Group; place: (headY: number) => void };

export function buildWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2a2620, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2.5, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -2, near: 1, far: 20 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const steel = M("steel", { color: 0x8c949c, metalness: 0.85, roughness: 0.32 });
  const darkSteel = M("darkSteel", { color: 0x3a3f45, metalness: 0.7, roughness: 0.5 });
  const paintRed = M("paintRed", { color: 0xb8321f, metalness: 0.3, roughness: 0.55 });
  const rubberBlack = M("rubberBlack", { color: 0x141414, roughness: 0.85 });

  const press = new THREE.Group(); scene.add(press);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), M("floor", { color: 0x24231f, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.8; floor.receiveShadow = true; scene.add(floor);
  press.add(box(3.9, 0.5, 2.3, paintRed, 0, -0.55, 0));
  press.add(box(2.9, 0.3, 1.9, darkSteel, 0, -0.15, 0));
  press.add(box(0.36, 4.7, 0.55, paintRed, -1.6, 1.95, 0));
  press.add(box(0.36, 4.7, 0.55, paintRed, 1.6, 1.95, 0));
  press.add(box(3.6, 0.55, 0.85, paintRed, 0, 4.2, 0));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 32), darkSteel);
  sleeve.position.y = 3.5; sleeve.castShadow = true; press.add(sleeve);
  const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1, 32), M("chrome", { color: 0xdfe4e8, metalness: 1, roughness: 0.12 }));
  ram.castShadow = true; press.add(ram);
  const head = new THREE.Group(); press.add(head);
  head.add(box(2.55, 0.55, 1.65, steel, 0, 0.275, 0));
  const hazardTex = canvasTex("hazard", 512, 64, (g, w, h) => {
    g.fillStyle = "#f2b705"; g.fillRect(0, 0, w, h); g.fillStyle = "#161310";
    for (let x = -h; x < w + h; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
  });
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.2), M("hazardMat", { map: hazardTex, roughness: 0.6 }));
  stripe.position.set(0, 0.13, 0.826); head.add(stripe);
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.42, 3.7, 0.15), new THREE.Vector3(s * 0.9, 3.9, 0.4),
      new THREE.Vector3(s * 1.35, 3.3, 0.45), new THREE.Vector3(s * 1.42, 2.4, 0.35),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.055, 8), rubberBlack); hose.castShadow = true; press.add(hose);
  }
  const place = (headY: number) => {
    head.position.y = headY;
    const top = headY + 0.55, len = Math.max(0.05, BEAM - top);
    ram.scale.y = len; ram.position.y = top + len / 2;
  };
  // The press frame gets a new colour with every zone, so progress is visible at a glance.
  const TIER_COLORS = [0xb8321f, 0xe07a1f, 0x3f9b3a, 0x2d6fd6, 0x7b3fd1, 0xd9a632, 0x1fb5a8, 0xe0457b];
  const setTier = (tier: number) => {
    const c = TIER_COLORS[tier % TIER_COLORS.length];
    paintRed.color.setHex(c);
    const metal = c === 0xd9a632; // the gold one looks like metal
    paintRed.metalness = metal ? 0.8 : 0.3; paintRed.roughness = metal ? 0.3 : 0.55;
  };
  // Each new world (★2, ★3, ...) changes the room, not the items: floor and background glow shift colour.
  const WORLD = [
    { floor: 0x24231f, glow: "#2a2620" }, { floor: 0x1f2a24, glow: "#1f3328" }, { floor: 0x1f2430, glow: "#1f2a40" },
    { floor: 0x2c1f2a, glow: "#3a1f36" }, { floor: 0x2c281a, glow: "#3d3418" }, { floor: 0x1a2a2c, glow: "#183a3d" },
  ];
  const floorMat = floor.material as THREE.MeshStandardMaterial;
  const setWorld = (cycle: number) => {
    const w = WORLD[cycle % WORLD.length];
    floorMat.color.setHex(w.floor);
    document.body.style.setProperty("--bg-glow", w.glow);
  };
  const machine: Press = { head, place };
  return { scene, press: machine, setTier, setWorld };
}

/** Fit the whole press in view for any aspect (portrait or landscape). */
export function fitCamera(camera: THREE.PerspectiveCamera, base: THREE.Vector3, w: number, h: number) {
  camera.aspect = w / h;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(1.95 / (tanH * camera.aspect), 3.6 / tanH);
  base.set(0, 2.6, dist);
  camera.updateProjectionMatrix();
}
