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

// One look per zone: the colour of the press frame and of the studio around it (sky, floor).
// Later worlds keep walking through the list, so the same zone looks different in every world.
const STAGES = [
  { press: 0xe5372b, top: "#2a86f5", bottom: "#8ccdff", floor: 0x3f97ee }, // red press, blue sky
  { press: 0xff8a1f, top: "#0fa896", bottom: "#86e6d4", floor: 0x22b8a4 }, // orange press, mint
  { press: 0xff4fa3, top: "#3438a8", bottom: "#8286e8", floor: 0x4a4fca }, // pink press, indigo
  { press: 0x2f7bff, top: "#ff9a14", bottom: "#ffd66e", floor: 0xfdb533 }, // blue press, sunny yellow
  { press: 0x19b58f, top: "#6a30d2", bottom: "#b792ff", floor: 0x8048e0 }, // teal press, royal purple
  { press: 0xffc531, top: "#d2366e", bottom: "#ff9cbc", floor: 0xe6527f }, // gold press, raspberry
  { press: 0x8a52e8, top: "#46a82b", bottom: "#b0ea80", floor: 0x5fbd40 }, // purple press, lime
  { press: 0xff5a3c, top: "#1094b6", bottom: "#86dcee", floor: 0x22aaca }, // coral press, aqua
];
const GOLD_PRESS = 0xffc531;

export function buildWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6a6a, 0.62);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2.5, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -2, near: 1, far: 20 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  // Close-up light: follows the camera and comes up as it pushes in, so the item stays bright under the head.
  const spot = new THREE.DirectionalLight(0xfff6e8, 0);
  scene.add(spot, spot.target);

  const steel = M("steel", { color: 0x9aa3ac, metalness: 0.85, roughness: 0.3 });
  const darkSteel = M("darkSteel", { color: 0x3a3f45, metalness: 0.7, roughness: 0.5 });
  const paint = M("paintRed", { color: 0xe5372b, metalness: 0.25, roughness: 0.45 });
  const rubberBlack = M("rubberBlack", { color: 0x141414, roughness: 0.85 });

  // Studio: a sky dome with a soft gradient and a floor that fades into it (fog), so there is no horizon line.
  const skyCv = document.createElement("canvas"); skyCv.width = 4; skyCv.height = 256;
  const skyTex = new THREE.CanvasTexture(skyCv); skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(70, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }),
  );
  scene.add(sky);
  const fog = new THREE.Fog(0xffffff, 12, 30);
  scene.fog = fog;
  const floorMat = M("floor", { color: 0x4ba3f5, roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.8; floor.receiveShadow = true; scene.add(floor);

  const press = new THREE.Group(); scene.add(press);
  press.add(box(3.9, 0.5, 2.3, paint, 0, -0.55, 0));
  press.add(box(2.9, 0.3, 1.9, darkSteel, 0, -0.15, 0));
  press.add(box(0.36, 4.7, 0.55, paint, -1.6, 1.95, 0));
  press.add(box(0.36, 4.7, 0.55, paint, 1.6, 1.95, 0));
  press.add(box(3.6, 0.55, 0.85, paint, 0, 4.2, 0));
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

  /** The press frame and the studio change colour with every zone, so progress is visible at a glance. */
  let tierNow = 0, golden = false;
  const paintPress = () => {
    const c = golden ? GOLD_PRESS : STAGES[tierNow % STAGES.length].press;
    paint.color.setHex(c);
    const metal = c === GOLD_PRESS; // the gold one looks like metal
    paint.metalness = metal ? 0.8 : 0.25; paint.roughness = metal ? 0.3 : 0.45;
    paint.emissive.setHex(golden ? 0x6a4300 : 0x000000);
  };
  /** Golden press (a rewarded-ad boost): the frame turns to glowing gold until it ends. */
  const setGolden = (on: boolean) => { if (golden !== on) { golden = on; paintPress(); } };
  const setTier = (tier: number) => {
    tierNow = tier;
    const s = STAGES[tier % STAGES.length];
    paintPress();
    floorMat.color.setHex(s.floor);
    fog.color.set(s.bottom);
    hemi.groundColor.setHex(s.floor).lerp(new THREE.Color(0xffffff), 0.3);
    const g = skyCv.getContext("2d")!;
    // the camera only ever sees a thin band above the horizon, so the whole gradient lives there
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, s.top); grad.addColorStop(0.36, s.top); grad.addColorStop(0.5, s.bottom); grad.addColorStop(1, s.bottom);
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    skyTex.needsUpdate = true;
    document.body.style.setProperty("--sky-top", s.top);
    document.body.style.setProperty("--sky-bot", s.bottom);
  };
  /** Called every frame: keeps the fog behind the press and aims the close-up light from the camera. */
  const follow = (camera: THREE.Camera, focus: THREE.Vector3, closeness: number) => {
    const d = camera.position.distanceTo(focus);
    fog.near = d + 3; fog.far = d + 22;
    spot.position.copy(camera.position); spot.position.y += 0.8;
    spot.target.position.copy(focus);
    spot.intensity = 1.5 * closeness;
  };
  const machine: Press = { head, place };
  return { scene, press: machine, setTier, setGolden, follow };
}

/** Fit the whole press in view for any aspect (portrait or landscape). */
export function fitCamera(camera: THREE.PerspectiveCamera, base: THREE.Vector3, w: number, h: number) {
  camera.aspect = w / h;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(1.95 / (tanH * camera.aspect), 3.6 / tanH);
  base.set(0, 2.6, dist);
  camera.updateProjectionMatrix();
}
