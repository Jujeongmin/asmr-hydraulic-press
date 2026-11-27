// The press cam. At rest it shows the whole machine. When the lever is pulled it pushes in on the item and drifts
// around it while it is crushed, kicks on impact, then rises to show the mess. Every value is spring-smoothed in
// real time, so the camera keeps gliding during slow motion.
import * as THREE from "three";
import { fitCamera } from "./scene";

type Spring = { x: number; v: number; goal: number };
const spring = (x = 0): Spring => ({ x, v: 0, goal: x });
/** Critically damped: eases in and out and never overshoots. */
function glide(s: Spring, omega: number, dt: number) {
  const d = s.x - s.goal, e = Math.exp(-omega * dt), k = (s.v + omega * d) * dt;
  s.v = (s.v - omega * k) * e;
  s.x = s.goal + (d + k) * e;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const FOV = 40;
const HOME_Y = 1.45;   // the wide shot looks at the middle of the press
const NEAR = 4;        // never closer than this to the item

/** `calm` (reduced motion): the camera stays on the wide shot and only shakes a little. */
export function createPressCam(camera: THREE.PerspectiveCamera, calm: boolean) {
  const base = new THREE.Vector3();
  const focus = new THREE.Vector3(0, HOME_Y, 0);
  const home = { dist: 10, el: 0.1 };
  const fy = spring(HOME_Y), dist = spring(10), az = spring(0), el = spring(0.1), fov = spring(FOV), roll = spring(0);
  let mode: "home" | "item" | "reveal" = "home";
  let omega = 4, side = 1, shake = 0, time = 0, aspect = 1, shownFov = FOV;
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  /** Distance at which a box `wide` x `tall` just fills the view. */
  const fit = (wide: number, tall: number) => clamp(Math.max(wide / (2 * tanH * aspect), tall / (2 * tanH)), NEAR, home.dist * 0.85);

  function pose() {
    const ce = Math.cos(el.x);
    focus.set(0, fy.x, 0);
    camera.position.set(dist.x * Math.sin(az.x) * ce, fy.x + dist.x * Math.sin(el.x), dist.x * Math.cos(az.x) * ce);
    camera.lookAt(focus);
  }

  const api = {
    focus,
    /** Refit to the window. Leaves the camera on the wide shot with fresh matrices, so screen positions can be read. */
    resize(w: number, h: number) {
      camera.fov = FOV; shownFov = FOV;
      fitCamera(camera, base, w, h);
      aspect = w / h;
      home.dist = Math.hypot(base.y - HOME_Y, base.z); home.el = Math.atan2(base.y - HOME_Y, base.z);
      if (mode === "home") { dist.goal = home.dist; el.goal = home.el; }
      if (time === 0) { dist.x = home.dist; el.x = home.el; } // first frame: start on the wide shot
      camera.position.copy(base); camera.lookAt(0, HOME_Y, 0); camera.updateMatrixWorld();
    },
    /** Back to the wide shot. */
    home(rate = 3.4) {
      mode = "home"; omega = rate;
      fy.goal = HOME_Y; dist.goal = home.dist; az.goal = 0; el.goal = home.el; fov.goal = FOV;
    },
    /** The lever was pulled: push in on the item (w wide, h tall). */
    toItem(w: number, h: number) {
      if (calm) return;
      mode = "item"; omega = 6; side = -side;
      api.track(0, h, w);
    },
    /** Follow the item while it is crushed: p = progress 0..1, top = its height now, wide = its width now. */
    track(p: number, top: number, wide: number) {
      if (mode !== "item") return;
      fy.goal = Math.max(0.2, top * 0.5 + 0.08);
      dist.goal = fit(wide * 1.6 + 1.0, top + 3.0); // a medium shot: the item, the head above it and the plate around it
      az.goal = side * (0.32 + 0.45 * p);
      el.goal = 0.15 + 0.05 * p;
      fov.goal = FOV - 4 * p;
    },
    /** It gave way: rise and pull back a little to show what is left. */
    reveal(wide: number) {
      if (mode !== "item") return;
      mode = "reveal"; omega = 4.2;
      fy.goal = 0.35; dist.goal = fit(wide * 2 + 1.6, 2.4); el.goal = 0.4; az.goal = side * 0.5; fov.goal = FOV;
    },
    /** Impact: a quick recoil that springs back (s = 0..1). */
    kick(s: number) {
      if (calm) { shake = Math.max(shake, 0.02); return; }
      dist.v += 4.2 * s; fov.v += 30 * s; roll.v += (Math.random() < 0.5 ? -1.3 : 1.3) * s;
      shake = Math.max(shake, 0.22 * s);
    },
    shake(a: number) { shake = Math.max(shake, calm ? Math.min(a, 0.02) : a); },
    /** 0 on the wide shot, 1 when right up against the item. */
    closeness: () => clamp((home.dist - dist.x) / Math.max(0.1, home.dist - NEAR - 1.5), 0, 1),
    update(rdt: number) {
      time += rdt;
      if (mode === "home" && !calm) { az.goal = 0.045 * Math.sin(time * 0.55); el.goal = home.el + 0.01 * Math.sin(time * 0.41); } // idle sway
      glide(fy, omega, rdt); glide(dist, omega, rdt); glide(az, omega, rdt); glide(el, omega, rdt); glide(fov, omega, rdt); glide(roll, 13, rdt);
      pose();
      if (Math.abs(roll.x) > 1e-4) camera.rotateZ(roll.x);
      if (shake > 5e-4) { const k = shake * (dist.x / home.dist); camera.translateX(rand(-k, k)); camera.translateY(rand(-k, k)); }
      shake *= Math.exp(-rdt * 9);
      if (Math.abs(fov.x - shownFov) > 0.01) { camera.fov = shownFov = fov.x; camera.updateProjectionMatrix(); }
    },
  };
  return api;
}
export type PressCam = ReturnType<typeof createPressCam>;
