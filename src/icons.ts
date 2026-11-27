// Collection icons: each item is rendered once into a small render target on the main renderer
// (no second WebGL context) and cached as a data URL. Geometry made for the icon is disposed right away.
import * as THREE from "three";
import type { ItemDef } from "./economy";
import { BUILDERS } from "./items3d";
import { variantFor, withVariant } from "./scene";

const SIZE = 96;

export function createIconBaker(renderer: THREE.WebGLRenderer, env: THREE.Texture | null) {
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

  function bake(def: ItemDef, cycle: number): string {
    const key = def.id + "@" + variantFor(cycle);
    const hit = cache.get(key);
    if (hit) return hit;
    if (!rt) { rt = new THREE.WebGLRenderTarget(SIZE, SIZE); rt.texture.colorSpace = THREE.SRGBColorSpace; }
    const g = new THREE.Group();
    withVariant(variantFor(cycle), () => BUILDERS[def.id](g));
    scene.add(g);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) * 0.62;
    cam.position.set(c.x + r * 0.6, c.y + r * 0.7, c.z + r * 3.2);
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
    scene.remove(g);
    g.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh) mesh.geometry.dispose(); });
    const img = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) img.data.set(pixels.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), y * SIZE * 4); // flip Y
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL();
    cache.set(key, url);
    return url;
  }

  return {
    bake,
    dispose() { rt?.dispose(); rt = null; },
  };
}
export type IconBaker = ReturnType<typeof createIconBaker>;
