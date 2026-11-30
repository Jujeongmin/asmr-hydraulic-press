// Development only (loaded by the __zfight hook in game.ts, never in the build): finds surfaces that z-fight.
// Two triangles of different meshes fight when they face the same way, lie on (almost) the same plane and overlap.
// Triangles are bucketed by their plane (normal and distance), so each item is checked in a few milliseconds.
import * as THREE from "three";
import { BUILDERS, RAW_BUILDERS, applyZFix, type ZFixTable } from "./items";
import { buildForIcon } from "./scene";

export type Fight = { a: string; b: string; ia: number; ib: number; n: number[]; tris: number; gap: number };
type Tri = { mesh: number; n: THREE.Vector3; d: number; p: THREE.Vector3[] };

const label = (m: THREE.Mesh, i: number) => {
  const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
  const col = mat.color ? "#" + mat.color.getHexString() : "";
  return `${i}:${m.geometry.type.replace("Geometry", "")}:${mat.type.replace("Material", "").replace("Mesh", "")}${col}${mat.map ? "+map" : ""}`;
};

/** 2D separating-axis test of two triangles (each shrunk a little, so triangles that only share an edge do not count). */
function overlap2(a: number[][], b: number[][]) {
  const shrink = (t: number[][]) => { const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3; return t.map(([x, y]) => [cx + (x - cx) * 0.96, cy + (y - cy) * 0.96]); };
  const A = shrink(a), B = shrink(b);
  for (const T of [A, B]) for (let i = 0; i < 3; i++) {
    const [x1, y1] = T[i], [x2, y2] = T[(i + 1) % 3], nx = y1 - y2, ny = x2 - x1;
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const [x, y] of A) { const v = x * nx + y * ny; minA = Math.min(minA, v); maxA = Math.max(maxA, v); }
    for (const [x, y] of B) { const v = x * nx + y * ny; minB = Math.min(minB, v); maxB = Math.max(maxB, v); }
    if (maxA <= minB || maxB <= minA) return false;
  }
  return true;
}

/** Pairs of meshes under `root` with overlapping coplanar faces, closer than `eps` (item units, an item is about 1). */
export function scanObject(root: THREE.Object3D, eps = 0.0015): Fight[] {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const meshes: THREE.Mesh[] = [], order: number[] = []; // order: index among all meshes in build order (ZFIX uses it)
  let k = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const i = k++;
    if (!m.visible) return;
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
    if (mat.depthWrite === false || mat.opacity === 0) return; // no depth: it cannot fight
    meshes.push(m); order.push(i);
  });
  const buckets = new Map<string, Tri[]>();
  const keyOf = (n: THREE.Vector3, dq: number) => `${Math.round(n.x * 10)},${Math.round(n.y * 10)},${Math.round(n.z * 10)},${dq}`;
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  meshes.forEach((m, mi) => {
    const mtx = toRoot.clone().multiply(m.matrixWorld);
    const pos = m.geometry.attributes.position as THREE.BufferAttribute, idx = m.geometry.index;
    const count = idx ? idx.count : pos.count;
    const double = ((Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material).side === THREE.DoubleSide;
    for (let t = 0; t + 2 < count; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      va.fromBufferAttribute(pos, i0).applyMatrix4(mtx); vb.fromBufferAttribute(pos, i1).applyMatrix4(mtx); vc.fromBufferAttribute(pos, i2).applyMatrix4(mtx);
      const n = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va));
      const area = n.length();
      if (area < 1e-7) continue;
      n.divideScalar(area);
      for (const sign of double ? [1, -1] : [1]) {
        const nn = sign === 1 ? n : n.clone().negate();
        const d = nn.dot(va), dq = Math.floor(d / eps);
        const tri: Tri = { mesh: mi, n: nn, d, p: [va.clone(), vb.clone(), vc.clone()] };
        const k = keyOf(nn, dq);
        let list = buckets.get(k);
        if (!list) buckets.set(k, (list = []));
        if (list.length < 600) list.push(tri);
      }
    }
  });
  const pairs = new Map<string, Fight>();
  const basis = (n: THREE.Vector3) => { const u = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); u.sub(n.clone().multiplyScalar(u.dot(n))).normalize(); return [u, new THREE.Vector3().crossVectors(n, u)]; };
  for (const [k, list] of buckets) {
    const parts = k.split(","), dq = Number(parts[3]);
    const others = [list, buckets.get(`${parts[0]},${parts[1]},${parts[2]},${dq + 1}`) ?? []];
    for (let i = 0; i < list.length; i++) {
      const A = list[i];
      for (const pool of others) for (let j = pool === list ? i + 1 : 0; j < pool.length; j++) {
        const B = pool[j];
        if (A.mesh === B.mesh) continue;
        if (A.n.dot(B.n) < 0.995 || Math.abs(A.d - B.d) > eps) continue;
        const [u, v] = basis(A.n);
        const pa = A.p.map((p) => [p.dot(u), p.dot(v)]), pb = B.p.map((p) => [p.dot(u), p.dot(v)]);
        if (!overlap2(pa, pb)) continue;
        const lo = Math.min(A.mesh, B.mesh), hi = Math.max(A.mesh, B.mesh), key = lo + "|" + hi;
        const f = pairs.get(key) ?? { a: label(meshes[lo], order[lo]), b: label(meshes[hi], order[hi]), ia: order[lo], ib: order[hi], n: [A.n.x, A.n.y, A.n.z], tris: 0, gap: Infinity };
        f.tris++; f.gap = Math.min(f.gap, Math.abs(A.d - B.d));
        pairs.set(key, f);
      }
    }
  }
  return [...pairs.values()].filter((f) => f.tris >= 2).sort((x, y) => y.tris - x.tris);
}

/** Every item (or the ones given), built as for an icon (nothing kept), scanned; `raw`: without the ZFIX lifts. */
export function scanItems(ids: string[] = Object.keys(BUILDERS), raw = false, eps = 0.0015): Record<string, Fight[]> {
  const out: Record<string, Fight[]> = {};
  for (const id of ids) {
    buildForIcon(() => {
      const g = new THREE.Group();
      (raw ? RAW_BUILDERS : BUILDERS)[id](g);
      const f = scanObject(g, eps);
      if (f.length) out[id] = f;
      g.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
    });
  }
  return out;
}

/** The ZFIX table (src/items/zfix.ts): build every item raw, lift what fights, scan again with the lifts applied and
 *  lift what still fights one step further, a few rounds (a part never more than MAX_LEVEL steps). In a fighting pair
 *  the part built later is lifted, at least one step above the part it lies on. */
export function fixTable(rounds = 5, eps = 0.0006, MAX_LEVEL = 4): { table: ZFixTable; left: Record<string, Fight[]> } {
  const table: ZFixTable = {};
  let left: Record<string, Fight[]> = {};
  for (let r = 0; r < rounds; r++) {
    left = {};
    for (const id of Object.keys(RAW_BUILDERS)) {
      buildForIcon(() => {
        const g = new THREE.Group();
        RAW_BUILDERS[id](g); applyZFix(id, g, table);
        const f = scanObject(g, eps);
        if (f.length) left[id] = f;
        g.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose(); });
      });
    }
    let changed = false;
    for (const [id, fights] of Object.entries(left)) {
      const rows = new Map((table[id] ?? []).map((row) => [row[0], row]));
      for (const f of [...fights].sort((x, y) => x.ib - y.ib || x.ia - y.ia)) {
        const under = rows.get(f.ia)?.[1] ?? 0, cur = rows.get(f.ib)?.[1] ?? 0;
        const want = Math.min(MAX_LEVEL, Math.max(cur + 1, under + 1));
        if (want > cur) { rows.set(f.ib, [f.ib, want, +f.n[0].toFixed(3), +f.n[1].toFixed(3), +f.n[2].toFixed(3)]); changed = true; }
      }
      table[id] = [...rows.values()].sort((a, b) => a[0] - b[0]);
    }
    if (!changed) break;
  }
  return { table, left };
}
