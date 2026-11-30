// The studio wall behind the press: every zone has its own wall (a pattern in its colours) with two shelves showing
// the zone's ten items, dark silhouettes until they are crushed, then in colour (owner, 2026-11-30: "decorate the
// background, different for every zone"). One canvas texture (1024 x 512, repeated twice across the wall), painted
// again when the zone changes and one slot at a time as items are found: light on a phone.
import * as THREE from "three";
import type { ItemDef } from "./economy";

type Pattern = "dots" | "checker" | "stripes" | "grid" | "brick" | "wood" | "tiles" | "stars" | "waves" | "leaves" | "pegboard";
type Theme = { p: Pattern; bg: string; fg: string; shelf: string };
/** One wall per zone, in zone order (see i18n zone names). bg: the wall, fg: its pattern, shelf: the planks. */
const THEMES: Theme[] = [
  { p: "dots", bg: "#ffd6e7", fg: "#ffb8d4", shelf: "#e98ab0" },       // Squishy Shop
  { p: "checker", bg: "#ffe39a", fg: "#ffd06a", shelf: "#c98a3a" },    // Crunchy Snacks
  { p: "stripes", bg: "#c9f3e6", fg: "#ade9d6", shelf: "#5fb39b" },    // Glass Fruit
  { p: "pegboard", bg: "#e3d6ff", fg: "#c9b6f5", shelf: "#8f74d1" },   // Keycaps & Toys
  { p: "brick", bg: "#6b4a2a", fg: "#5a3c20", shelf: "#d7a640" },      // Treasure Vault
  { p: "wood", bg: "#f2c48a", fg: "#e3ad6c", shelf: "#9a5f2c" },       // Fruit Stand
  { p: "brick", bg: "#e8a07a", fg: "#d88760", shelf: "#8a4f2a" },      // Bakery
  { p: "stripes", bg: "#ffd1e6", fg: "#ffffff", shelf: "#e2508c" },    // Candy Shop
  { p: "tiles", bg: "#bfe6ff", fg: "#9fd3f5", shelf: "#ffffff" },      // Bath Time
  { p: "grid", bg: "#e8f7f5", fg: "#bfe5df", shelf: "#7fbfb5" },       // ASMR Lab
  { p: "wood", bg: "#e9cf9e", fg: "#dabb84", shelf: "#7a5530" },       // Desk
  { p: "checker", bg: "#ffffff", fg: "#cfe4ff", shelf: "#7f9bc4" },    // Kitchen
  { p: "stripes", bg: "#9fe3dc", fg: "#86d5cd", shelf: "#2f8f86" },    // Drink Bar
  { p: "tiles", bg: "#dff4ff", fg: "#bde3fa", shelf: "#86b9d8" },      // Freezer
  { p: "grid", bg: "#3a4a78", fg: "#4a5c90", shelf: "#9fb3e8" },       // Gadgets
  { p: "pegboard", bg: "#d9b98a", fg: "#bf9d6c", shelf: "#6d5133" },   // Workshop
  { p: "stripes", bg: "#7fcf6a", fg: "#71c25d", shelf: "#ffffff" },    // Sports
  { p: "wood", bg: "#b9e08a", fg: "#a6d074", shelf: "#7a5530" },       // Veggie Garden
  { p: "dots", bg: "#c49af2", fg: "#ffe066", shelf: "#7f4fc0" },       // Prank Shop
  { p: "stars", bg: "#4a2f7a", fg: "#ffd86a", shelf: "#b58cff" },      // Mystery Box
  { p: "checker", bg: "#fff1c2", fg: "#ffe08a", shelf: "#d99a3a" },    // Breakfast
  { p: "tiles", bg: "#ffd2c4", fg: "#ffffff", shelf: "#d84a3a" },      // Burger Joint
  { p: "brick", bg: "#f0a060", fg: "#de8a48", shelf: "#7a4422" },      // Street Food
  { p: "wood", bg: "#8a5a3a", fg: "#7a4c30", shelf: "#e8c08a" },       // Chocolate Factory
  { p: "dots", bg: "#ffe0f0", fg: "#9fe0ff", shelf: "#ff7ab8" },       // Party Time
  { p: "waves", bg: "#ffe7b8", fg: "#8fd6f0", shelf: "#d9a86a" },      // Beach
  { p: "checker", bg: "#ffd36a", fg: "#7fc6ff", shelf: "#e84a4a" },    // Block Room
  { p: "stripes", bg: "#f5efe2", fg: "#2b2b33", shelf: "#9a6a3a" },    // Music Room
  { p: "leaves", bg: "#c8f0c0", fg: "#9ad88a", shelf: "#6d9a4a" },     // Greenhouse
  { p: "brick", bg: "#4a3a6a", fg: "#3c2e58", shelf: "#ff9a3a" },      // Spooky Night
  { p: "dots", bg: "#d84a4a", fg: "#ffffff", shelf: "#2f8a4a" },       // Winter Holiday
  { p: "grid", bg: "#f2f6fa", fg: "#cfdce8", shelf: "#7fa0bf" },       // Science Lab
  { p: "dots", bg: "#fff6e6", fg: "#ffb04a", shelf: "#c07a4a" },       // Art Studio
  { p: "stripes", bg: "#ffe3ef", fg: "#e7d6ff", shelf: "#c98ad8" },    // Dress Up
  { p: "wood", bg: "#7a5a3a", fg: "#6a4c30", shelf: "#3a6a3a" },       // Campsite
  { p: "dots", bg: "#d6f0ff", fg: "#a8d8f5", shelf: "#e8a04a" },       // Pet Shop
  { p: "wood", bg: "#c84a3a", fg: "#b03c2e", shelf: "#f5e6c8" },       // Farm Shop
  { p: "stars", bg: "#1c2448", fg: "#ffffff", shelf: "#7f9fe8" },      // Space Station
  { p: "pegboard", bg: "#9aa3ac", fg: "#808a94", shelf: "#e8c43a" },   // Garage
  { p: "leaves", bg: "#7fbf5a", fg: "#5fa63e", shelf: "#7a5530" },     // Dino Park
];

const W = 1024, H = 512;                 // one tile of the wall: 13 x 6.5 units
const WALL_W = 26, WALL_H = 6.5, WALL_Z = -3.6, FLOOR_Y = -0.8;
const SHELF_Y = [2.75, 0.95];            // world heights of the two shelves (planks under the items)
// unit x of the five items on a shelf, from the tile's left edge. The tile repeats at world x -13..0 and 0..13, so
// these keep every item at least 2.4 units from the middle: nothing seems to float inside the press frame
const SLOT_X = [2.5, 4.5, 6.5, 8.5, 10.5];
const PX = W / 13;                       // pixels per unit
const ICON = 0.95 * PX;

/** Deterministic little random numbers for patterns that should not look ruled (leaves, stars). */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function paintPattern(c: CanvasRenderingContext2D, t: Theme, zone: number) {
  c.fillStyle = t.bg; c.fillRect(0, 0, W, H);
  c.fillStyle = t.fg; c.strokeStyle = t.fg;
  const r = rng(zone * 97 + 13);
  switch (t.p) {
    case "dots": for (let y = 24; y < H; y += 56) for (let x = (y / 56) % 2 ? 28 : 0; x < W + 28; x += 56) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); } break;
    case "checker": for (let y = 0; y < H; y += 64) for (let x = ((y / 64) % 2) * 64; x < W; x += 128) c.fillRect(x, y, 64, 64); break;
    case "stripes": for (let x = 0; x < W; x += 64) c.fillRect(x, 0, 32, H); break;
    case "grid": c.lineWidth = 3; for (let x = 0; x <= W; x += 48) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y <= H; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } break;
    case "tiles": c.lineWidth = 5; for (let x = 0; x <= W; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y <= H; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } break;
    case "brick": c.lineWidth = 5; for (let y = 0, row = 0; y < H; y += 40, row++) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); for (let x = row % 2 ? 48 : 0; x < W; x += 96) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 40); c.stroke(); } } break;
    case "wood": for (let x = 0; x < W; x += 80) { c.fillRect(x, 0, 4, H); for (let k = 0; k < 6; k++) { const y = r() * H; c.globalAlpha = 0.5; c.fillRect(x + 12 + r() * 50, y, 2, 30 + r() * 60); c.globalAlpha = 1; } } break;
    case "stars": for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H, s = 2 + r() * 5; c.globalAlpha = 0.5 + r() * 0.5; star(c, x, y, s); } c.globalAlpha = 1; break;
    case "waves": c.lineWidth = 8; for (let y = 40; y < H; y += 70) { c.beginPath(); for (let x = 0; x <= W; x += 8) c.lineTo(x, y + Math.sin((x / W) * Math.PI * 8) * 10); c.stroke(); } break;
    case "leaves": for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H, a = r() * 6.28; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 22, 9, 0, 0, 7); c.fill(); c.restore(); } break;
    case "pegboard": for (let y = 20; y < H; y += 40) for (let x = 20; x < W; x += 40) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } break;
  }
  // a skirting board along the floor and a moulding along the top, so the wall reads as a wall
  c.fillStyle = t.shelf; c.globalAlpha = 0.85; c.fillRect(0, H - 18, W, 18); c.fillRect(0, 0, W, 12); c.globalAlpha = 1;
}
function star(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? s * 0.45 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
}
const shelfTop = (k: number) => ((FLOOR_Y + WALL_H - SHELF_Y[k]) / WALL_H) * H; // pixel y of a shelf plank's top
function paintShelves(c: CanvasRenderingContext2D, t: Theme) {
  for (let k = 0; k < 2; k++) {
    const y = shelfTop(k);
    c.fillStyle = "rgba(0,0,0,0.12)"; c.fillRect(0, y + 14, W, 10);              // its shadow on the wall
    c.fillStyle = t.shelf; c.fillRect(0, y, W, 14);
    c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(0, y, W, 3);              // a light edge
  }
}

export function createBackdrop(scene: THREE.Scene) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(WALL_W / 13, 1); tex.anisotropy = 4;
  // unlit, a little darker than its paint, under the studio fog: it stays behind the press and the items
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), mat);
  wall.position.set(0, FLOOR_Y + WALL_H / 2, WALL_Z);
  scene.add(wall);

  let zoneNow = -1, job = 0;
  const slotXY = (i: number) => ({ x: SLOT_X[i % 5] * PX, y: shelfTop(i < 5 ? 0 : 1) - ICON + 6 });
  const silhouette = document.createElement("canvas"); silhouette.width = silhouette.height = Math.ceil(ICON);
  const sctx = silhouette.getContext("2d")!;
  function drawSlot(i: number, img: HTMLImageElement, found: boolean) {
    const { x, y } = slotXY(i), s = ICON;
    for (const dx of [0]) {
      if (found) c.drawImage(img, x - s / 2 + dx, y, s, s);
      else { // a dark silhouette: the icon's own shape filled flat
        sctx.clearRect(0, 0, s, s); sctx.globalCompositeOperation = "source-over"; sctx.drawImage(img, 0, 0, s, s);
        sctx.globalCompositeOperation = "source-in"; sctx.fillStyle = "rgba(20,20,30,0.45)"; sctx.fillRect(0, 0, s, s);
        c.drawImage(silhouette, x - s / 2 + dx, y);
      }
    }
    tex.needsUpdate = true;
  }
  const loaded = new Map<string, Promise<HTMLImageElement>>();
  const image = (url: string) => {
    let p = loaded.get(url);
    if (!p) { p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(im); im.src = url; }); loaded.set(url, p); if (loaded.size > 40) loaded.delete(loaded.keys().next().value!); }
    return p;
  };
  return {
    /** Paint the wall of a zone: its pattern at once, then its items one by one as their icons are ready. */
    show(zone: number, items: ItemDef[], found: (d: ItemDef) => boolean, icon: (d: ItemDef) => Promise<string>) {
      const my = ++job;
      zoneNow = zone;
      const t = THEMES[zone % THEMES.length];
      paintPattern(c, t, zone); paintShelves(c, t);
      tex.needsUpdate = true;
      items.slice(0, 10).forEach((d, i) => {
        void icon(d).then(image).then((img) => { if (my === job && img.width) drawSlot(i, img, found(d)); });
      });
    },
    /** An item of the zone on the wall was just crushed for the first time: its slot turns from silhouette to colour. */
    found(zone: number, items: ItemDef[], d: ItemDef, icon: (d: ItemDef) => Promise<string>) {
      if (zone !== zoneNow) return;
      const i = items.indexOf(d);
      if (i < 0 || i >= 10) return;
      const my = job;
      void icon(d).then(image).then((img) => { if (my === job && img.width) drawSlot(i, img, true); });
    },
  };
}
