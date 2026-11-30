// All item models by id. One file per zone keeps each list short as the catalogue grows.
import * as THREE from "three";
import type { Builder } from "./kit";
import { ZFIX } from "./zfix";
import { daily } from "./daily";
import { glass } from "./glass";
import { snacks } from "./snacks";
import { squishy } from "./squishy";
import { toys } from "./toys";
import { treasure } from "./treasure";
import { fruit } from "./fruit";
import { bakery } from "./bakery";
import { candyshop } from "./candyshop";
import { bath } from "./bath";
import { asmr } from "./asmr";
import { desk } from "./desk";
import { kitchen } from "./kitchen";
import { drinks } from "./drinks";
import { frozen } from "./frozen";
import { gadgets } from "./gadgets";
import { workshop } from "./workshop";
import { sports } from "./sports";
import { veggies } from "./veggies";
import { prank } from "./prank";
import { mystery } from "./mystery";
import { breakfast } from "./breakfast";
import { fastfood } from "./fastfood";
import { street } from "./street";
import { choco } from "./choco";
import { party } from "./party";
import { beach } from "./beach";
import { blocks } from "./blocks";
import { music } from "./music";
import { plants } from "./plants";
import { spooky } from "./spooky";
import { winter } from "./winter";
import { lab } from "./lab";
import { art } from "./art";
import { fashion } from "./fashion";
import { camping } from "./camping";
import { pets } from "./pets";
import { dairy } from "./dairy";
import { space } from "./space";
import { garage } from "./garage";
import { dino } from "./dino";

/** The builders as written. The game uses BUILDERS below, which also separates faces that z-fight (ZFIX). */
export const RAW_BUILDERS: Record<string, Builder> = { ...squishy, ...snacks, ...glass, ...toys, ...treasure,
  ...fruit, ...bakery, ...candyshop, ...bath, ...asmr, ...desk, ...kitchen, ...drinks, ...frozen, ...gadgets, ...workshop, ...sports, ...veggies, ...prank, ...mystery,
  ...breakfast, ...fastfood, ...street, ...choco, ...party, ...beach, ...blocks, ...music, ...plants, ...spooky, ...winter, ...lab, ...art, ...fashion, ...camping, ...pets, ...dairy, ...space, ...garage, ...dino,
  ...daily,
};

// ---- z-fighting: faces of two parts that lie on the same plane flicker. src/zfight.ts (__zfightTable on the dev
// server) finds them and writes ZFIX (src/items/zfix.ts): for each item, the parts to lift off, in build order. A lifted
// part has every vertex pushed out along its own normal by `step` (so any shape, a merged one or a flat disc, comes off
// the face under it); a part lying on another lifted part goes one step further, and one at the top step (4) also wins the depth test
// (polygonOffset). About 1.5 mm on a 1-unit item: unseen.
const STEP = 0.0015;
const offsetCopies = new Map<THREE.Material, THREE.Material>();
function offsetCopy(mat: THREE.Material): THREE.Material {
  let c = offsetCopies.get(mat);
  if (!c) { c = mat.clone(); c.polygonOffset = true; c.polygonOffsetFactor = -1; c.polygonOffsetUnits = -4; offsetCopies.set(mat, c); }
  return c;
}
const tmpW = new THREE.Vector3();
export type ZFixTable = Record<string, [number, number, number, number, number][]>;
export function applyZFix(id: string, g: THREE.Object3D, table: ZFixTable = ZFIX) {
  const fixes = table[id];
  if (!fixes) return;
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  g.updateMatrixWorld(true);
  const uses = new Map<THREE.BufferGeometry, number>();
  for (const m of meshes) uses.set(m.geometry, (uses.get(m.geometry) ?? 0) + 1);
  for (const [i, level] of fixes) {
    const m = meshes[i];
    if (!m) continue;
    if (m.geometry.userData.shared || (uses.get(m.geometry) ?? 0) > 1) { m.geometry = m.geometry.clone(); m.geometry.userData = {}; }
    const geo = m.geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
    const sc = m.getWorldScale(tmpW), off = (STEP * level) / Math.max(1e-4, (Math.abs(sc.x) + Math.abs(sc.y) + Math.abs(sc.z)) / 3);
    for (let v = 0; v < pos.count; v++) pos.setXYZ(v, pos.getX(v) + nor.getX(v) * off, pos.getY(v) + nor.getY(v) * off, pos.getZ(v) + nor.getZ(v) * off);
    // the stubborn ones (top step): rounded parts lying right on each other, where moving them only finds another
    // surface. They keep their place and win the depth test instead (polygonOffset on a copy of their material, one
    // copy per material for the whole session)
    if (level >= 4) m.material = offsetCopy(m.material as THREE.Material);
    pos.needsUpdate = true;
    geo.computeBoundingBox(); geo.computeBoundingSphere();
  }
}
export const BUILDERS: Record<string, Builder> = Object.fromEntries(
  Object.entries(RAW_BUILDERS).map(([id, build]) => [id, (g: THREE.Group) => { build(g); applyZFix(id, g); }]),
);
