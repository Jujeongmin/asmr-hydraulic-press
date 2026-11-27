// Collection icons: each item is rendered once into a small render target on the main renderer
// (no second WebGL context) and cached as a data URL. Geometry made for the icon is disposed right away.
import * as THREE from "three";
import type { ItemDef } from "./economy";
import { createEyes } from "./eyes";
import { BUILDERS } from "./items";
import { buildForIcon, claimTextures } from "./scene";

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
  function draw(def: ItemDef): string {
    const holder = new THREE.Group(), g = new THREE.Group();
    BUILDERS[def.id](g);
    claimTextures(g);
    holder.add(g); scene.add(holder);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    createEyes(holder, g, box).tick(0, "idle", 0, 1, 1); // the same googly eyes as in the game
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) * 0.62;
    cam.position.set(c.x + r * 0.6, c.y + r * 0.9, c.z + r * 3.2); // close to the game's viewing angle
    cam.lookAt(c);
    const prevTarget = renderer.getRenderTarget();
    const prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, pixels);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearAlpha(prevAlpha);
    scene.remove(holder);
    holder.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
    const img = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) img.data.set(pixels.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), y * SIZE * 4); // flip Y
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }

  return {
    bake,
    dispose() { rt?.dispose(); rt = null; },
  };
}
export type IconBaker = ReturnType<typeof createIconBaker>;
