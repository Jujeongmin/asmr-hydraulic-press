// Renderer, lights, the press machine, and shared GPU resources.
// Shared materials/textures/geometries live for the whole session and are never disposed.
// Per-item geometries are disposed in game.ts (disposeSlot).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Anisotropic filtering for code-drawn textures: the device's maximum, up to 8 (set when the renderer is made). */
let ANISO = 4;
export function createRenderer(host: HTMLElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  ANISO = Math.max(1, Math.min(8, r.capabilities.getMaxAnisotropy()));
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
// Materials are kept for the whole session. Canvas textures are kept too, but only the ones recent items used hold
// pixels: a 2D canvas plus its GPU copy cost about 1 MB per item, and 400 items would be about 390 MB. An entry that
// no item has used for KEEP_SPAWNS spawns is emptied in place (same Texture object, so cached materials still point
// at it) and painted again the next time an item asks for it.
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
type TexEntry = { tex: THREE.CanvasTexture; w: number; h: number; draw: Draw; live: boolean; used: number | null };
const KEEP_SPAWNS = 24;
const matCache = new Map<string, THREE.Material>();
const texCache = new Map<string, TexEntry>();
const texEntry = new WeakMap<THREE.Texture, TexEntry>();
let scope: "spawn" | "bake" | null = null; // null: asked for by the scene itself (press parts), never emptied
let spawnNo = 0;
let borrowed: TexEntry[] = [];   // textures only the icon being baked needed
const pendingTex = new Set<TexEntry>(), pendingMats = new Set<string>(); // held by icons still being drawn (buildForIconLater)
let scratchMats: string[] = [];  // materials only the icon being baked needed

function empty(e: TexEntry) {
  e.tex.dispose(); // frees the GPU copy; three uploads again when the texture is next used
  const cv = e.tex.image as HTMLCanvasElement; cv.width = cv.height = 0; // frees the canvas pixels
  e.live = false;
}
function paint(e: TexEntry) {
  const cv = e.tex.image as HTMLCanvasElement; cv.width = e.w; cv.height = e.h;
  e.draw(cv.getContext("2d")!, e.w, e.h);
  e.tex.needsUpdate = true; e.live = true;
}
function claim(e: TexEntry) {
  if (!e.live) { paint(e); if (scope === "bake") borrowed.push(e); }
  if (scope === "spawn") { e.used = spawnNo; pendingTex.delete(e); } // an item in play took it over from a waiting icon
}

export function M<T extends THREE.Material = THREE.MeshStandardMaterial>(key: string, opts?: Record<string, unknown>, Ctor: new (o?: any) => T = THREE.MeshStandardMaterial as any): T {
  let k = key, o = opts;
  if (activeVariant && !key.startsWith("@")) { // "@" keys (press parts, effects) never change look
    k = key + "|" + activeVariant;
    o = { ...(opts || {}), ...VARIANT_LOOK[activeVariant] };
    if (o.emissive === undefined) o.emissive = 0x000000;
    if (Ctor !== (THREE.MeshPhysicalMaterial as any)) { delete o.clearcoat; delete o.transmission; }
  }
  if (!matCache.has(k)) { matCache.set(k, new Ctor(o)); if (scope === "bake") scratchMats.push(k); }
  else if (scope !== "bake") pendingMats.delete(k); // in play now: a waiting icon must not dispose it
  return matCache.get(k) as T;
}
export function canvasTex(key: string, w: number, h: number, draw: Draw) {
  let e = texCache.get(key);
  if (!e) {
    const cv = document.createElement("canvas");
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; // sharp at grazing angles
    e = { tex: t, w, h, draw, live: false, used: null };
    texCache.set(key, e); texEntry.set(t, e);
  }
  claim(e);
  return e.tex;
}
/** Every canvas texture on the materials under `root` gets its pixels back and counts as in use (a builder may reuse a cached material without asking for its texture again). */
export function claimTextures(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) for (const k in mat) {
      const v = (mat as any)[k];
      if (v && v.isTexture) { const e = texEntry.get(v); if (e) claim(e); }
    }
  });
}
/** Build the item that is about to go under the press. */
export function buildForPlay<R>(fn: () => R): R {
  const prev = scope; scope = "spawn"; spawnNo++;
  try { return fn(); } finally { scope = prev; }
}
/** Build and draw an item just for its icon: whatever only this call needed is given back when it returns. */
export function buildForIcon<R>(fn: () => R): R {
  const prev = scope, prevB = borrowed, prevM = scratchMats;
  scope = "bake"; borrowed = []; scratchMats = [];
  try { return fn(); } finally {
    for (const e of borrowed) empty(e);
    for (const k of scratchMats) { matCache.get(k)?.dispose(); matCache.delete(k); }
    scope = prev; borrowed = prevB; scratchMats = prevM;
  }
}
/** Like buildForIcon, for an icon that is drawn a little later (icons.ts bakeLater): what only this icon needed is
 *  given back by `release()`, except what an item in play has started using in the meantime. */
export function buildForIconLater<R>(fn: () => R): { result: R; release(): void } {
  const prev = scope, prevB = borrowed, prevM = scratchMats;
  scope = "bake"; borrowed = []; scratchMats = [];
  try {
    const result = fn(), b = borrowed, m = scratchMats;
    for (const e of b) pendingTex.add(e);
    for (const k of m) pendingMats.add(k);
    return { result, release() {
      for (const e of b) if (pendingTex.delete(e)) empty(e);
      for (const k of m) if (pendingMats.delete(k)) { matCache.get(k)?.dispose(); matCache.delete(k); }
    } };
  } finally { scope = prev; borrowed = prevB; scratchMats = prevM; }
}
/** Call when an item has left: empties the textures no recent item used. */
export function trimTextures() {
  for (const e of texCache.values()) if (e.live && e.used !== null && e.used < spawnNo - KEEP_SPAWNS) empty(e);
}
/** Cache sizes for the memory audit (tools/memtest): these must level off, not grow with every spawn. */
export function cacheSizes() {
  let live = 0, px = 0;
  for (const e of texCache.values()) if (e.live) { live++; px += e.w * e.h; }
  return { materials: matCache.size, canvasTextures: texCache.size, liveTextures: live, liveTextureMB: +((px * 4 * 2.33) / 1048576).toFixed(1) };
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
// Every world of ten zones has its own studio mood (owner, 2026-11-30): day, sunset, night (with stars), candy.
// Inside a world the sky still shifts a little from zone to zone; the press colour keeps following STAGES.
type Sky = { top: string; bottom: string; floor: number };
const mood = (top: string, bottom: string, floor: number): Sky => ({ top, bottom, floor });
const WORLD_SKIES: Sky[][] = [
  [mood("#2a86f5", "#8ccdff", 0x3f97ee), mood("#0fa896", "#86e6d4", 0x22b8a4), mood("#1094b6", "#86dcee", 0x22aaca), mood("#46a82b", "#b0ea80", 0x5fbd40)], // day
  [mood("#ff7a45", "#ffd2a1", 0xf28a4a), mood("#e8486f", "#ffc1cc", 0xe8667f), mood("#f08a1c", "#ffe3a3", 0xf0a73c), mood("#c94f7c", "#ffb59e", 0xd9707a)], // sunset
  [mood("#0b1440", "#3a4a9a", 0x26306e), mood("#1a1050", "#4b3a8f", 0x34286a), mood("#06263f", "#1f5a7a", 0x1d4a66), mood("#131a3a", "#3d5a8f", 0x2a3a6a)], // night
  [mood("#ff6fd8", "#ffd1f3", 0xff8fd8), mood("#7a5cff", "#cfc2ff", 0x9f8cff), mood("#18c7b6", "#b8fff2", 0x4fe0cf), mood("#ff7aa8", "#ffe0ec", 0xff9fc8)], // candy
];
const NIGHT = 2;
const ZONE_COUNT = 40, PER_WORLD = 10; // economy.ZONES / ZONES_PER_WORLD (scene stays free of game rules)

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
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02; // curved surfaces no longer shadow themselves in speckles (shadow acne) as items squash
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
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.8; floor.receiveShadow = true; floor.name = "studioFloor"; scene.add(floor);

  const press = new THREE.Group(); scene.add(press);
  press.add(box(3.9, 0.5, 2.3, paint, 0, -0.55, 0));
  press.add(box(2.9, 0.3, 1.9, darkSteel, 0, -0.15, 0));
  press.add(box(0.36, 4.7, 0.55, paint, -1.6, 1.95, 0));
  press.add(box(0.36, 4.7, 0.55, paint, 1.6, 1.95, 0));
  press.add(box(3.6, 0.55, 0.85, paint, 0, 4.2, 0));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 32), darkSteel);
  sleeve.position.y = 3.5; sleeve.castShadow = true; press.add(sleeve);
  const chrome = M("chrome", { color: 0xdfe4e8, metalness: 1, roughness: 0.12 });
  const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1, 32), chrome);
  ram.castShadow = true; press.add(ram);
  const head = new THREE.Group(); press.add(head);
  head.add(box(2.55, 0.55, 1.65, steel, 0, 0.275, 0));
  const hazardTex = canvasTex("hazard", 512, 64, (g, w, h) => {
    g.fillStyle = "#f2b705"; g.fillRect(0, 0, w, h); g.fillStyle = "#161310";
    for (let x = -h; x < w + h; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
  });
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.2), M("hazardMat", { map: hazardTex, roughness: 0.6 }));
  stripe.position.set(0, 0.13, 0.826); head.add(stripe);
  const hoseCurves: THREE.CatmullRomCurve3[] = [];
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.42, 3.7, 0.15), new THREE.Vector3(s * 0.9, 3.9, 0.4),
      new THREE.Vector3(s * 1.35, 3.3, 0.45), new THREE.Vector3(s * 1.42, 2.4, 0.35),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.055, 8), rubberBlack); hose.castShadow = true; press.add(hose);
    hoseCurves.push(curve);
  }
  const rods: THREE.Mesh[] = []; // the twin pistons (a Speed part) follow the head like the main ram
  const place = (headY: number) => {
    head.position.y = headY;
    const top = headY + 0.55, len = Math.max(0.05, BEAM - top);
    ram.scale.y = len; ram.position.y = top + len / 2;
    const rl = Math.max(0.05, BEAM - 0.3 - top);
    for (const r of rods) { r.scale.y = rl; r.position.y = top + rl / 2 - BEAM; } // in the piston group, which hangs from the beam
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
  // night world: a few hundred stars low over the horizon, where the camera looks
  const starGeo = new THREE.BufferGeometry(), starPos: number[] = [];
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2, el = (1 + Math.random() * 22) * (Math.PI / 180), r = 60;
    starPos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r - 0.8, Math.sin(a) * Math.cos(el) * r);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
  stars.visible = false; scene.add(stars);
  const setTier = (tier: number) => {
    tierNow = tier;
    const zone = tier % ZONE_COUNT, w = Math.floor(zone / PER_WORLD) % WORLD_SKIES.length, list = WORLD_SKIES[w];
    const s = list[(zone % PER_WORLD) % list.length];
    stars.visible = w === NIGHT;
    paintPress();
    floorMat.userData.base = s.floor; // a zone whose place gives the floor a surface (backdrop.ts) keeps it white under that
    if (!floorMat.map) floorMat.color.setHex(s.floor);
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
  /** An upgrade was bought: the whole machine flashes in `color` and fades back (these materials are the press's own). */
  let shineT = 0;
  const shineCol = new THREE.Color(), tmpC = new THREE.Color();
  const shine = (color: number) => { shineT = 1; shineCol.setHex(color); };
  const tickShine = (dt: number) => {
    if (shineT <= 0) return;
    shineT = Math.max(0, shineT - dt / 0.8);
    const k = shineT * shineT * 1.1;
    paint.emissive.setHex(golden ? 0x6a4300 : 0x000000).add(tmpC.copy(shineCol).multiplyScalar(k));
    for (const m of [steel, darkSteel, chrome]) m.emissive.copy(shineCol).multiplyScalar(k * 0.8);
  };
  // ---- press evolution: parts join the machine as Speed and Gold go up (looks only: the crush never changes) ----
  // Speed adds machinery (twin pistons, glowing hydraulics, exhaust stacks, a light bar, a turbo fan); Gold adds
  // shine (rivets, trim, a pressure gauge, a star emblem, gems). Built once, hidden until their level (PRESS_TIERS).
  const glowMat = M("@pressGlow", { color: 0x9ff0ff, emissive: 0x30c8ff, emissiveIntensity: 1.4, roughness: 0.35 });
  const goldMat = M("@pressGold", { color: 0xffc93c, metalness: 0.8, roughness: 0.25, emissive: 0x5a3a00, emissiveIntensity: 0.5 });
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m;
  };
  /** The still meshes of a part that share a material become one mesh (one draw call instead of dozens: the rivets
   *  alone were 30). Meshes marked userData.keep (they move on their own) and sub-groups stay as they are. */
  const bake = (g: THREE.Object3D, shadow: boolean) => {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of g.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.userData.keep) continue;
      const mat = m.material as THREE.Material;
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat)!.push(m);
    }
    for (const [mat, list] of byMat) {
      const geos = list.map((m) => { m.updateMatrix(); const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return q.applyMatrix4(m.matrix); });
      const merged = list.length > 1 || !shadow ? mergeGeometries(geos) : null;
      geos.forEach((q) => q.dispose());
      if (!merged) { for (const m of list) m.castShadow = shadow; continue; }
      for (const m of list) g.remove(m); // never drawn, so nothing was uploaded for them
      const one = new THREE.Mesh(merged, mat); one.castShadow = shadow; g.add(one);
    }
  };
  /** One part: a group at `anchor` (it pops in from there); `build` places children in the parent's coordinates.
   *  Small trim (shadow = false) casts no shadow: it would double its draw calls for a shadow nobody can see. */
  const part = (anchor: [number, number, number], parent: THREE.Object3D, build: (add: <T extends THREE.Object3D>(o: T) => T) => void, shadow = true) => {
    const g = new THREE.Group(); g.position.set(...anchor); g.visible = false; parent.add(g);
    build((o) => { o.position.x -= anchor[0]; o.position.y -= anchor[1]; o.position.z -= anchor[2]; g.add(o); return o; });
    bake(g, shadow);
    return g;
  };
  // Speed 1: twin pistons beside the ram, with feet bolted to the head
  const pistons = part([0, BEAM, 0], press, (add) => {
    for (const x of [-0.78, 0.78]) {
      add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 24), darkSteel, x, BEAM - 0.15, 0));
      add(mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 24), chrome, x, BEAM - 0.3, 0)).rotation.x = Math.PI / 2;
      // 0.072, not 0.075: at 0.075 its side lay on the same surface as the head's collar and flickered as the head moved
      const rod = add(mesh(new THREE.CylinderGeometry(0.072, 0.072, 1, 20), chrome, x, BEAM - 0.8, 0)); rod.userData.keep = true; rods.push(rod);
    }
  });
  const feet = part([0, 0.6, 0], head, (add) => {
    for (const x of [-0.78, 0.78]) add(mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 20), darkSteel, x, 0.59, 0));
  });
  // Speed 2: glowing hydraulic lines along the hoses
  const lines = part([0, 3.2, 0.4], press, (add) => {
    for (const c of hoseCurves) {
      const pts = c.points.map((v) => new THREE.Vector3(v.x, v.y + 0.02, v.z + 0.05));
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.026, 6), glowMat));
    }
  });
  // Speed 3: exhaust stacks on the beam (they puff steam as the press lifts)
  const STACK_TOP = 4.475 + 0.72, stackX = [-1.25, 1.25];
  const stacks = part([0, 4.475, -0.1], press, (add) => {
    for (const x of stackX) {
      add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 24), darkSteel, x, 4.525, -0.1));
      add(mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.66, 24, 1, true), chrome, x, 4.86, -0.1));
      add(mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 24), darkSteel, x, STACK_TOP - 0.02, -0.1)).rotation.x = Math.PI / 2;
    }
  });
  // Speed 4: a light bar across the front of the head (the lights chase)
  const lights: THREE.Mesh[] = [];
  const lightBar = part([0, 0.42, 0.84], head, (add) => {
    add(mesh(new THREE.BoxGeometry(2.3, 0.13, 0.04), darkSteel, 0, 0.42, 0.835));
    for (let i = 0; i < 6; i++) { const l = add(mesh(new THREE.BoxGeometry(0.27, 0.075, 0.03), glowMat, -0.95 + i * 0.38, 0.42, 0.86)); l.userData.keep = true; l.castShadow = false; lights.push(l); }
  });
  // Speed 5: a turbo fan on the front of the cylinder, spinning while the press moves
  const fanBlades = new THREE.Group();
  const turbo = part([0, 3.5, 0.45], press, (add) => {
    add(mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 32), chrome, 0, 3.5, 0.45));
    add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 16), darkSteel, 0, 3.5, 0.47)).rotation.x = Math.PI / 2;
    fanBlades.position.set(0, 3.5, 0.45); add(fanBlades);
    for (let i = 0; i < 7; i++) {
      const b = mesh(new THREE.BoxGeometry(0.24, 0.07, 0.015), glowMat, 0, 0, 0);
      const a = (i / 7) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0); b.rotation.set(0.35, 0, a);
      fanBlades.add(b);
    }
    bake(fanBlades, false);
  });
  // Gold 1: gold rivets on the pillars, the beam and the base
  const rivetGeo = new THREE.SphereGeometry(0.05, 12, 8);
  const rivets = part([0, 2, 0.3], press, (add) => {
    for (const x of [-1.6, 1.6]) for (const y of [0.25, 0.95, 1.65, 2.25, 3.15, 3.75]) add(mesh(rivetGeo, goldMat, x, y, 0.28)).scale.z = 0.5;
    for (const x of [-1.66, 1.66]) for (const y of [4.06, 4.34]) add(mesh(rivetGeo, goldMat, x, y, 0.43)).scale.z = 0.5;
    for (let i = 0; i < 6; i++) add(mesh(rivetGeo, goldMat, -1.7 + i * 0.68, -0.55, 1.155)).scale.z = 0.5;
  }, false);
  // Gold 2: gold trim round the base and the beam, gold feet under the pillars
  const trim = part([0, 2, 0], press, (add) => {
    // each band stands 3 mm off the beam's / base's own faces: flush, the two surfaces fought (z-fighting)
    add(mesh(new THREE.BoxGeometry(3.94, 0.06, 2.34), goldMat, 0, -0.32, 0));
    add(mesh(new THREE.BoxGeometry(3.64, 0.06, 0.89), goldMat, 0, 3.952, 0));
    add(mesh(new THREE.BoxGeometry(3.64, 0.06, 0.89), goldMat, 0, 4.448, 0));
    for (const x of [-1.6, 1.6]) add(mesh(new THREE.BoxGeometry(0.44, 0.12, 0.62), goldMat, x, -0.237, 0));
  });
  // Gold 3: a pressure gauge on the right pillar (the needle swings while the press works)
  const gaugeFace = canvasTex("@gaugeFace", 128, 128, (c, w) => {
    c.fillStyle = "#fbf7ec"; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, 7); c.fill();
    c.lineCap = "round";
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5, r1 = w * 0.42, r0 = i % 5 ? w * 0.36 : w * 0.31;
      c.strokeStyle = i >= 8 ? "#e5372b" : "#2c3035"; c.lineWidth = i % 5 ? 3 : 5;
      c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r0, w / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * r1, w / 2 + Math.sin(a) * r1); c.stroke();
    }
  });
  const needle = new THREE.Group();
  const gauge = part([1.6, 2.7, 0.3], press, (add) => {
    add(mesh(new THREE.CircleGeometry(0.19, 32), M("@gaugeFaceMat", { map: gaugeFace, roughness: 0.5 }), 1.6, 2.7, 0.315));
    add(mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 32), goldMat, 1.6, 2.7, 0.32));
    needle.position.set(1.6, 2.7, 0.33); add(needle);
    needle.add(mesh(new THREE.BoxGeometry(0.022, 0.16, 0.012), M("@needle", { color: 0xe5372b, roughness: 0.4 }), 0, 0.065, 0));
    add(mesh(rivetGeo, goldMat, 1.6, 2.7, 0.335)).scale.set(0.6, 0.6, 0.4);
  }, false);
  // Gold 4: a gold star emblem on the front of the base (the beam's middle sits under the item name on phones)
  const starShape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const r = i % 2 ? 0.085 : 0.2, a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    if (i) starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const emblem = part([0, -0.55, 1.16], press, (add) => {
    add(mesh(new THREE.CircleGeometry(0.22, 40), darkSteel, 0, -0.55, 1.153));
    add(mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 40), goldMat, 0, -0.55, 1.155));
    add(mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 }), goldMat, 0, -0.55, 1.155)).scale.setScalar(0.85);
  }, false);
  // Gold 5: gems set along the beam
  const gems = part([0, 4.2, 0.44], press, (add) => {
    const cols = [0xe0233f, 0x2f7bff, 0x19c27a, 0xa64dff];
    [-1.18, -0.68, 0.68, 1.18].forEach((x, i) => {
      const g = add(mesh(new THREE.OctahedronGeometry(0.09), M("@gem" + i, { color: cols[i], roughness: 0.08, metalness: 0.1, emissive: cols[i], emissiveIntensity: 0.25, flatShading: true }), x, 4.2, 0.45));
      g.scale.z = 0.55; g.rotation.z = Math.PI / 4;
    });
  }, false);
  const TIERS = { spd: [[pistons, feet], [lines], [stacks], [lightBar], [turbo]], inc: [[rivets], [trim], [gauge], [emblem], [gems]] };
  const popping: { g: THREE.Group; t: number }[] = [];
  /** Show the parts for these counts (economy.pressParts). With `animate`, newly shown parts pop in. Returns how many appeared. */
  const setParts = (counts: { spd: number; inc: number }, animate: boolean) => {
    let added = 0;
    for (const key of ["spd", "inc"] as const) TIERS[key].forEach((groups, i) => {
      for (const g of groups) {
        const on = i < counts[key];
        if (on && !g.visible) { added++; if (animate) { g.scale.setScalar(0.001); popping.push({ g, t: 0 }); } }
        g.visible = on;
      }
    });
    return added;
  };
  // steam puffs from the stacks while the press lifts
  const steamTex = canvasTex("@steam", 64, 64, (c, w) => {
    const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.6, "rgba(240,244,250,0.5)"); gr.addColorStop(1, "rgba(240,244,250,0)");
    c.fillStyle = gr; c.fillRect(0, 0, w, w);
  });
  const puffs = Array.from({ length: 12 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; scene.add(sp);
    return { sp, life: 0, vx: 0 };
  });
  // The head used to leave white afterimages as it came down (Speed look). Laid over the ram they read as the press
  // shimmering, a glitch (owner, 2026-11-30), so they are gone; Speed still shows in the motor's pitch and the parts.
  const setSpeedLook = (_spd: number) => {};
  let partT = 0, lastHead = REST, puffT = 0, puffNext = 0, needleA = 0.9;
  /** Every frame: parts pop in, lights pulse, the fan spins, the gauge needle and the steam follow the press. */
  const tickParts = (dt: number, headY: number, pressing: boolean) => {
    partT += dt;
    const dy = headY - lastHead; lastHead = headY;
    for (let i = popping.length - 1; i >= 0; i--) {
      const q = popping[i]; q.t = Math.min(1, q.t + dt / 0.5);
      const c = 1.7, k = 1 + (c + 1) * Math.pow(q.t - 1, 3) + c * Math.pow(q.t - 1, 2); // ease out with a little overshoot
      q.g.scale.setScalar(Math.max(0.001, k));
      if (q.t >= 1) { q.g.scale.setScalar(1); popping.splice(i, 1); }
    }
    glowMat.emissiveIntensity = 1.1 + 0.5 * Math.sin(partT * 3.5);
    if (lightBar.visible) lights.forEach((l, i) => { const k = 1 + 0.4 * Math.max(0, Math.sin(partT * 7 - i * 0.9)); l.scale.set(k, k, 1); });
    if (turbo.visible) fanBlades.rotation.z -= dt * (Math.abs(dy) > 1e-4 || pressing ? 28 : 2.5);
    if (gauge.visible) {
      const goal = pressing ? -1.7 + Math.sin(partT * 40) * 0.08 : Math.abs(dy) > 1e-4 ? -0.4 : 0.9;
      needleA += (goal - needleA) * (1 - Math.exp(-dt * 8));
      needle.rotation.z = needleA;
    }
    puffT += dt;
    if (stacks.visible && dy > 1e-3 && puffT > 0.07) { // lifting: a puff from one stack, then the other
      puffT = 0;
      const p = puffs.find((q) => q.life <= 0);
      if (p) { const x = stackX[puffNext++ % 2]; p.sp.position.set(x, STACK_TOP, -0.1); p.life = 1; p.vx = (x > 0 ? 1 : -1) * (0.15 + Math.random() * 0.2); p.sp.visible = true; }
    }
    for (const p of puffs) {
      if (p.life <= 0) continue;
      p.life -= dt / 0.9;
      p.sp.position.y += dt * 1.3; p.sp.position.x += dt * p.vx;
      const s = 0.25 + (1 - p.life) * 0.65; p.sp.scale.set(s, s, 1);
      p.sp.material.opacity = Math.max(0, p.life) * 0.75;
      if (p.life <= 0) p.sp.visible = false;
    }
  };

  const machine: Press = { head, place };
  return { scene, press: machine, setTier, setGolden, follow, shine, tickShine, setParts, tickParts, setSpeedLook };
}

/** Fit the whole press in view for any aspect (portrait or landscape). */
export function fitCamera(camera: THREE.PerspectiveCamera, base: THREE.Vector3, w: number, h: number) {
  camera.aspect = w / h;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(1.95 / (tanH * camera.aspect), 3.6 / tanH);
  base.set(0, 2.6, dist);
  camera.updateProjectionMatrix();
}
