// Collection icons: each item is rendered once into a small render target on the main renderer
// (no second WebGL context) and cached as a data URL. Geometry made for the icon is disposed right away.
import * as THREE from "three";
import type { ItemDef } from "./economy";
import { createEyes } from "./eyes";
import { BUILDERS } from "./items";
import { buildForIcon, buildForIconLater, claimTextures } from "./scene";

export function createIconBaker(renderer: THREE.WebGLRenderer, env: THREE.Texture | null, SIZE = 96) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 3); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const cache = new Map<string, string>();
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  let rt: THREE.WebGLRenderTarget | null = null;

  /** Items look the same in every world, so the world (cycle) does not change the icon. */
  function bake(def: ItemDef, _cycle = 0): string {
    const hit = cache.get(def.id);
    if (hit) return hit;
    if (!rt) { rt = new THREE.WebGLRenderTarget(SIZE, SIZE); rt.texture.colorSpace = THREE.SRGBColorSpace; }
    // Textures and materials that only this icon needed are given back as soon as it is drawn (scene.ts), so opening
    // the collection book does not load the whole catalogue into memory.
    const url = buildForIcon(() => draw(def));
    cache.set(def.id, url);
    return url;
  }
  /** Builds the item with its eyes in the icon scene and aims the camera at it. */
  function place(def: ItemDef): THREE.Group {
    const holder = new THREE.Group(), g = new THREE.Group();
    BUILDERS[def.id](g);
    claimTextures(g);
    holder.add(g); scene.add(holder);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    createEyes(holder, g, box).tick(0, "idle", 0, 1, 1); // the same googly eyes as in the game
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) * 0.62;
    holder.userData.cam = [c.x + r * 0.6, c.y + r * 0.9, c.z + r * 3.2, c.x, c.y, c.z]; // close to the game's viewing angle
    return holder;
  }
  const aim = (holder: THREE.Group) => { const a = holder.userData.cam as number[]; cam.position.set(a[0], a[1], a[2]); cam.lookAt(a[3], a[4], a[5]); };
  const unplace = (holder: THREE.Group) => {
    scene.remove(holder);
    holder.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
  };
  const toUrl = () => {
    const img = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) img.data.set(pixels.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), y * SIZE * 4); // flip Y
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  };
  function draw(def: ItemDef): string {
    const holder = place(def);
    aim(holder);
    const prevTarget = renderer.getRenderTarget();
    const prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, pixels);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearAlpha(prevAlpha);
    unplace(holder);
    return toUrl();
  }

  // ---- the same icon without stalling the game (the Next button, the icon that flies to the book) ----
  // On a phone the plain bake froze the game for 0.1-0.4 s at every new item: its shaders compiled on first use and
  // reading the pixels back waited for the GPU. Here the shaders compile in parallel (compileAsync) and the pixels come
  // back through a pixel buffer and a fence, a frame or two later. One icon at a time; WebGL1 falls back to bake().
  const gl = renderer.getContext();
  const gl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? gl : null;
  const waiting = new Map<string, Promise<string>>();
  let queue: Promise<unknown> = Promise.resolve();
  const nextFrame = () => new Promise<void>((r) => setTimeout(r, 16));
  async function drawLater(def: ItemDef): Promise<string> {
    const hit = cache.get(def.id);
    if (hit) return hit;
    if (!gl2) return bake(def);
    if (!rt) { rt = new THREE.WebGLRenderTarget(SIZE, SIZE); rt.texture.colorSpace = THREE.SRGBColorSpace; }
    const job = buildForIconLater(() => place(def));
    const holder = job.result;
    let sync: WebGLSync | null = null, pbo: WebGLBuffer | null = null;
    try {
      aim(holder);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); // the programs are chosen for the render target (no tone mapping)
      const ready = renderer.compileAsync(scene, cam);
      renderer.setRenderTarget(prev);
      holder.visible = false; // a plain bake() in the meantime must not draw this one too
      await Promise.race([ready, new Promise((r) => setTimeout(r, 4000))]);
      holder.visible = true;
      aim(holder);
      const prevAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(rt);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(scene, cam);
      pbo = gl2.createBuffer();
      gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, pbo);
      gl2.bufferData(gl2.PIXEL_PACK_BUFFER, pixels.byteLength, gl2.STREAM_READ);
      gl2.readPixels(0, 0, SIZE, SIZE, gl2.RGBA, gl2.UNSIGNED_BYTE, 0);
      gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null);
      sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      renderer.setRenderTarget(prev);
      renderer.setClearAlpha(prevAlpha);
    } finally {
      unplace(holder);
      job.release(); // GL keeps what the queued draw still needs
    }
    for (let i = 0; i < 120 && sync && gl2.clientWaitSync(sync, 0, 0) === gl2.TIMEOUT_EXPIRED; i++) await nextFrame();
    if (sync) gl2.deleteSync(sync);
    gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, pbo);
    gl2.getBufferSubData(gl2.PIXEL_PACK_BUFFER, 0, pixels);
    gl2.bindBuffer(gl2.PIXEL_PACK_BUFFER, null);
    gl2.deleteBuffer(pbo);
    const url = toUrl();
    cache.set(def.id, url);
    return url;
  }
  function bakeLater(def: ItemDef): Promise<string> {
    const hit = cache.get(def.id);
    if (hit) return Promise.resolve(hit);
    let p = waiting.get(def.id);
    if (!p) {
      p = queue.then(() => drawLater(def)).catch(() => bake(def)).finally(() => waiting.delete(def.id));
      queue = p.catch(() => undefined);
      waiting.set(def.id, p);
    }
    return p;
  }

  return {
    bake,
    bakeLater,
    dispose() { rt?.dispose(); rt = null; },
  };
}
export type IconBaker = ReturnType<typeof createIconBaker>;
