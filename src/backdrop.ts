// What stands behind the press, different in every zone (owner, 2026-11-30: "every zone a different place"):
//  - a 3D shop set (src/sets.ts): two stalls with the zone's roof, decorations and counter, the zone's ten items on
//    their shelves (dark silhouettes until crushed, then in colour);
//  - the wall behind it: a pattern in the zone's colours (one 1024 x 512 canvas, repeated twice across);
//  - the table the press stands on: the studio floor takes a surface (boards, a checked cloth, sand ...).
// Only the zone on screen is built; leaving it disposes the set's geometry and the table texture. The next zone is
// prepared ahead (`prepare`, once the Next button can open it): its set a few milliseconds per frame, its wall and
// table painted, its shelf icons baked one by one, so opening it swaps them in without a hitch.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ItemDef } from "./economy";
import { buildShop, shopSteps, type BuiltSet, type ShopLook } from "./sets";

type Pattern = "dots" | "checker" | "stripes" | "grid" | "brick" | "wood" | "tiles" | "stars" | "waves" | "leaves" | "pegboard";
type Wall = { p: Pattern; bg: string; fg: string; bunting?: boolean };
type Table =
  | { k: "boards"; c: string[] } | { k: "checker"; a: string; b: string } | { k: "tiles"; a: string; g: string }
  | { k: "tread"; a: string } | { k: "cloth"; a: string } | { k: "sand" } | { k: "grass" } | { k: "concrete" }
  | { k: "marble" } | { k: "play" } | { k: "choco" } | { k: "confetti" } | { k: "stone" } | { k: "splatter" };
type Place = { wall: Wall; shop: ShopLook; table: Table };

const WOOD = ["#d99a5b", "#cf8f50", "#e0a466", "#d39352"], DARK = ["#7a4a2a", "#6e4226", "#86522f", "#744628"];
const PALE = ["#ecc896", "#e4bd88", "#f0cf9e", "#e8c290"];
const b = (c: string[]): Table => ({ k: "boards", c });

/** One place per zone, in zone order (zone names in i18n). */
const PLACES: Place[] = [
  { // Squishy Shop
    wall: { p: "dots", bg: "#ffd6e7", fg: "#ffb8d4", bunting: true },
    shop: { post: 0xf28ab3, round: true, roof: { kind: "awning", a: 0xff8fc0, b: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xe98ab0, counter: 0xffc4dc, front: "stripes", fb: 0xffffff },
    table: { k: "checker", a: "#ffc4dc", b: "#fff4f8" } },
  { // Crunchy Snacks
    wall: { p: "checker", bg: "#ffe39a", fg: "#ffd06a" },
    shop: { post: 0xc98a3a, roof: { kind: "awning", a: 0xff9a2b, b: 0xfff1c2 }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xb5762e, counter: 0xffd06a, front: "planks", fb: 0xc98a3a },
    table: b(WOOD) },
  { // Glass Fruit
    wall: { p: "stripes", bg: "#c9f3e6", fg: "#ade9d6" },
    shop: { post: 0xd8f0ea, round: true, metal: true, roof: { kind: "board", a: 0x5fb39b, trim: 0xffffff }, hang: { kind: "stars", c: 0x9ff0ff }, shelf: 0xe8fffa, counter: 0xd0f2e8, front: "panel", fb: 0xffffff, trim: 0x5fb39b },
    table: { k: "marble" } },
  { // Keycaps & Toys
    wall: { p: "pegboard", bg: "#e3d6ff", fg: "#c9b6f5", bunting: true },
    shop: { post: 0x8f74d1, roof: { kind: "awning", a: 0xa58bff, b: 0xffe066 }, hang: { kind: "balloons", c: [0xff5a4e, 0x4fb3ff, 0xffd23a] }, shelf: 0x8f74d1, counter: 0xe3d6ff, front: "drawers", fb: 0xc9b6f5, trim: 0xffd23a },
    table: { k: "play" } },
  { // Treasure Vault
    wall: { p: "brick", bg: "#6b4a2a", fg: "#5a3c20" },
    shop: { post: 0x8a7f74, roof: { kind: "board", a: 0x5a4632, trim: 0xd7a640 }, hang: { kind: "lanterns", c: [0xffb020] }, shelf: 0xd7a640, metal: true, counter: 0x6b5a48, front: "panel", fb: 0x8a7457, trim: 0xd7a640 },
    table: { k: "stone" } },
  { // Fruit Stand
    wall: { p: "wood", bg: "#fff0d2", fg: "#f7e2bb", bunting: true },
    shop: { post: 0x9a5f2c, roof: { kind: "awning", a: 0xff4f45, b: 0xfff4e6 }, hang: { kind: "bulbs", c: 0xffc84a }, shelf: 0x9a5f2c, counter: 0xe0a466, front: "planks", fb: 0x9a5f2c },
    table: b(WOOD) },
  { // Bakery
    wall: { p: "brick", bg: "#e8a07a", fg: "#d88760" },
    shop: { post: 0x8a4f2a, roof: { kind: "awning", a: 0x8a4f2a, b: 0xfff1d6 }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0x8a4f2a, counter: 0xf2d2a8, front: "panel", fb: 0xfff6e8, trim: 0x8a4f2a },
    table: { k: "checker", a: "#e8453c", b: "#fff6ea" } },
  { // Candy Shop
    wall: { p: "stripes", bg: "#ffd1e6", fg: "#ffffff", bunting: true },
    shop: { post: 0xff7ab8, round: true, roof: { kind: "awning", a: 0xff5aa0, b: 0xffffff }, hang: { kind: "stars", c: 0xffe066 }, shelf: 0xe2508c, counter: 0xffd1e6, front: "stripes", fb: 0xff7ab8 },
    table: { k: "checker", a: "#9ff0d8", b: "#ffe3f0" } },
  { // Bath Time
    wall: { p: "tiles", bg: "#bfe6ff", fg: "#9fd3f5" },
    shop: { post: 0xffffff, round: true, roof: { kind: "board", a: 0x9fd3f5, trim: 0xffffff }, hang: { kind: "balloons", c: [0xe6f7ff, 0xcdeeff] }, shelf: 0xffffff, counter: 0xbfe6ff, front: "tiles", fb: 0xffffff },
    table: { k: "tiles", a: "#ffffff", g: "#9fd3f5" } },
  { // ASMR Lab
    wall: { p: "grid", bg: "#e8f7f5", fg: "#bfe5df" },
    shop: { post: 0xd0d8dc, round: true, metal: true, roof: { kind: "pipes", a: 0x7fbfb5, trim: 0xffffff }, hang: { kind: "bulbs", c: 0x9ff7e4 }, shelf: 0xf4f8f8, counter: 0xe8f7f5, front: "drawers", fb: 0x7fbfb5, trim: 0xffffff },
    table: { k: "tiles", a: "#f4fbfa", g: "#bfe5df" } },
  { // Desk
    wall: { p: "wood", bg: "#e9cf9e", fg: "#dabb84" },
    shop: { post: 0x7a5530, roof: { kind: "board", a: 0x7a5530, trim: 0xe9cf9e }, hang: { kind: "lanterns", c: [0xffe8a0] }, shelf: 0x7a5530, counter: 0xb98a58, front: "drawers", fb: 0x9a6a3a, trim: 0xffd23a },
    table: b(DARK) },
  { // Kitchen
    wall: { p: "checker", bg: "#ffffff", fg: "#cfe4ff" },
    shop: { post: 0xffffff, roof: { kind: "board", a: 0x7f9bc4, trim: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xffffff, counter: 0xcfe4ff, front: "drawers", fb: 0xffffff, trim: 0x7f9bc4 },
    table: { k: "checker", a: "#8fb8ee", b: "#ffffff" } },
  { // Drink Bar
    wall: { p: "stripes", bg: "#9fe3dc", fg: "#86d5cd" },
    shop: { post: 0x2f8f86, round: true, metal: true, roof: { kind: "awning", a: 0x2f8f86, b: 0xffffff }, hang: { kind: "lanterns", c: [0xff6fa8, 0xffd23a, 0x7fe0ff] }, shelf: 0x2f8f86, counter: 0x6a4a3a, front: "planks", fb: 0x4a3226 },
    table: b(DARK) },
  { // Freezer
    wall: { p: "tiles", bg: "#dff4ff", fg: "#bde3fa" },
    shop: { post: 0xbfe3fa, round: true, metal: true, roof: { kind: "icicles", a: 0xffffff }, hang: { kind: "none" }, shelf: 0xdff4ff, counter: 0xbde3fa, front: "panel", fb: 0xffffff, trim: 0x86b9d8 },
    table: { k: "tread", a: "#cfe3ef" } },
  { // Gadgets
    wall: { p: "grid", bg: "#3a4a78", fg: "#4a5c90" },
    shop: { post: 0x2a3550, metal: true, roof: { kind: "board", a: 0x2a3550, trim: 0x5fe0ff }, hang: { kind: "bulbs", c: 0x5fe0ff }, shelf: 0x9fb3e8, counter: 0x3a4a78, front: "panel", fb: 0x2a3550, trim: 0x5fe0ff },
    table: { k: "tread", a: "#4a5570" } },
  { // Workshop
    wall: { p: "pegboard", bg: "#d9b98a", fg: "#bf9d6c" },
    shop: { post: 0x6d5133, roof: { kind: "board", a: 0xbf9d6c, trim: 0x6d5133 }, hang: { kind: "lanterns", c: [0xffe08a] }, shelf: 0x6d5133, counter: 0xd9b98a, front: "drawers", fb: 0xe8453c, trim: 0xdddddd },
    table: b(PALE) },
  { // Sports
    wall: { p: "stripes", bg: "#7fcf6a", fg: "#71c25d", bunting: true },
    shop: { post: 0xffffff, round: true, roof: { kind: "awning", a: 0x2f8a4a, b: 0xffffff }, hang: { kind: "bulbs", c: 0xffffff }, shelf: 0xffffff, counter: 0x7fcf6a, front: "stripes", fb: 0xffffff },
    table: b(PALE) },
  { // Veggie Garden
    wall: { p: "wood", bg: "#b9e08a", fg: "#a6d074" },
    shop: { post: 0x7a5530, roof: { kind: "leaves", a: 0x5fa63e, b: 0x7fcf5a }, hang: { kind: "none" }, shelf: 0x7a5530, counter: 0xa0703f, front: "logs", fb: 0x8a5a32 },
    table: { k: "grass" } },
  { // Prank Shop
    wall: { p: "dots", bg: "#c49af2", fg: "#ffe066" },
    shop: { post: 0x7f4fc0, round: true, roof: { kind: "valance", a: 0xc93a32, trim: 0xffd23a }, hang: { kind: "stars", c: 0xffe066 }, shelf: 0x7f4fc0, counter: 0xc49af2, front: "stripes", fb: 0xffe066 },
    table: { k: "cloth", a: "#8a5ad0" } },
  { // Mystery Box
    wall: { p: "stars", bg: "#4a2f7a", fg: "#ffd86a" },
    shop: { post: 0x3a2560, roof: { kind: "valance", a: 0x6a30d2, trim: 0xffd23a }, hang: { kind: "stars", c: 0xffd86a }, shelf: 0xb58cff, counter: 0x4a2f7a, front: "panel", fb: 0x6a30d2, trim: 0xffd23a },
    table: { k: "cloth", a: "#5a2fa0" } },
  { // Breakfast
    wall: { p: "checker", bg: "#fff1c2", fg: "#ffe08a" },
    shop: { post: 0xd99a3a, roof: { kind: "awning", a: 0xffc531, b: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xd99a3a, counter: 0xfff1c2, front: "drawers", fb: 0xffe08a, trim: 0xd99a3a },
    table: { k: "checker", a: "#ffd23a", b: "#fffaf0" } },
  { // Burger Joint
    wall: { p: "tiles", bg: "#ffd2c4", fg: "#ffffff" },
    shop: { post: 0xd0d8dc, round: true, metal: true, roof: { kind: "board", a: 0xd84a3a, trim: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xd0d8dc, counter: 0xd84a3a, front: "stripes", fb: 0xffffff },
    table: { k: "checker", a: "#2b2b33", b: "#ffffff" } },
  { // Street Food
    wall: { p: "brick", bg: "#f0a060", fg: "#de8a48" },
    shop: { post: 0x7a4422, roof: { kind: "awning", a: 0x2f6fd0, b: 0xffffff }, hang: { kind: "lanterns", c: [0xff3a2a] }, shelf: 0x7a4422, counter: 0xd08a50, front: "planks", fb: 0x7a4422 },
    table: b(WOOD) },
  { // Chocolate Factory
    wall: { p: "wood", bg: "#8a5a3a", fg: "#7a4c30" },
    shop: { post: 0xc88a4a, round: true, metal: true, roof: { kind: "pipes", a: 0xc88a4a, trim: 0x6a4a2a }, hang: { kind: "none" }, shelf: 0xe8c08a, counter: 0x5a3a26, front: "panel", fb: 0x7a4c30, trim: 0xc88a4a },
    table: { k: "choco" } },
  { // Party Time
    wall: { p: "dots", bg: "#ffe0f0", fg: "#9fe0ff", bunting: true },
    shop: { post: 0xff7ab8, round: true, roof: { kind: "awning", a: 0x9fe0ff, b: 0xffffff }, hang: { kind: "balloons", c: [0xff5a4e, 0xffd23a, 0x4fb3ff, 0x6cc94a] }, shelf: 0xff7ab8, counter: 0xffe0f0, front: "stripes", fb: 0x9fe0ff },
    table: { k: "confetti" } },
  { // Beach
    wall: { p: "waves", bg: "#ffe7b8", fg: "#8fd6f0" },
    shop: { post: 0xd9a86a, round: true, roof: { kind: "thatch", a: 0xe8c27a, b: 0xd9a86a }, hang: { kind: "lanterns", c: [0xff7a5a, 0x4fd0e0] }, shelf: 0xd9a86a, counter: 0xffe7b8, front: "logs", fb: 0xd9a86a },
    table: { k: "sand" } },
  { // Block Room
    wall: { p: "checker", bg: "#ffd36a", fg: "#7fc6ff", bunting: true },
    shop: { post: 0xe84a4a, roof: { kind: "awning", a: 0x4f9bff, b: 0xffd23a }, hang: { kind: "balloons", c: [0xe84a4a, 0x4f9bff, 0x6cc94a] }, shelf: 0xe84a4a, counter: 0xffd36a, front: "tiles", fb: 0x4f9bff },
    table: { k: "play" } },
  { // Music Room
    wall: { p: "stripes", bg: "#f5efe2", fg: "#e8dfcc" },
    shop: { post: 0x2b2b33, roof: { kind: "board", a: 0x2b2b33, trim: 0xffffff }, hang: { kind: "stars", c: 0xffffff }, shelf: 0x9a6a3a, counter: 0x2b2b33, front: "tiles", fb: 0xf5efe2 },
    table: b(DARK) },
  { // Greenhouse
    wall: { p: "leaves", bg: "#c8f0c0", fg: "#9ad88a" },
    shop: { post: 0xffffff, round: true, metal: true, roof: { kind: "leaves", a: 0x6d9a4a, b: 0x9ad88a }, hang: { kind: "none" }, shelf: 0x8a6a4a, counter: 0xb08a5a, front: "planks", fb: 0x6d9a4a },
    table: b(PALE) },
  { // Spooky Night
    wall: { p: "brick", bg: "#4a3a6a", fg: "#3c2e58" },
    shop: { post: 0x3c2e58, roof: { kind: "valance", a: 0x3a2a4a, trim: 0xff9a3a }, hang: { kind: "lanterns", c: [0xff8a1a] }, shelf: 0x5a4a6a, counter: 0x4a3a6a, front: "planks", fb: 0x2a2040 },
    table: b(["#4a3a5a", "#433452", "#514062", "#46384f"]) },
  { // Winter Holiday
    wall: { p: "dots", bg: "#d84a4a", fg: "#ffffff" },
    shop: { post: 0xffffff, round: true, roof: { kind: "icicles", a: 0xffffff }, hang: { kind: "lanterns", c: [0xff4a4a, 0x2fb34a, 0xffd23a] }, shelf: 0x2f8a4a, counter: 0xd84a4a, front: "panel", fb: 0xffffff, trim: 0x2f8a4a },
    table: { k: "cloth", a: "#c83a3a" } },
  { // Science Lab
    wall: { p: "grid", bg: "#f2f6fa", fg: "#cfdce8" },
    shop: { post: 0xd0d8dc, round: true, metal: true, roof: { kind: "pipes", a: 0x7fa0bf, trim: 0xffffff }, hang: { kind: "bulbs", c: 0xbfe8ff }, shelf: 0xffffff, counter: 0xf2f6fa, front: "drawers", fb: 0xcfdce8, trim: 0x7fa0bf },
    table: { k: "tiles", a: "#ffffff", g: "#cfdce8" } },
  { // Art Studio
    wall: { p: "dots", bg: "#fff6e6", fg: "#ffb04a" },
    shop: { post: 0xc07a4a, roof: { kind: "awning", a: 0xffb04a, b: 0xffffff }, hang: { kind: "lanterns", c: [0xff5a4e, 0x4fb3ff, 0xffd23a, 0x6cc94a] }, shelf: 0xc07a4a, counter: 0xfff6e6, front: "planks", fb: 0xffb04a },
    table: { k: "splatter" } },
  { // Dress Up
    wall: { p: "stripes", bg: "#ffe3ef", fg: "#e7d6ff" },
    shop: { post: 0xc98ad8, round: true, roof: { kind: "valance", a: 0xffb8d8, trim: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xc98ad8, counter: 0xffe3ef, front: "drawers", fb: 0xffc4dc, trim: 0xffd23a },
    table: { k: "cloth", a: "#ffc4dc" } },
  { // Campsite
    wall: { p: "wood", bg: "#7a5a3a", fg: "#6a4c30" },
    shop: { post: 0x7a5a3a, round: true, roof: { kind: "leaves", a: 0x3a6a3a, b: 0x4f8a3a }, hang: { kind: "lanterns", c: [0xffc84a] }, shelf: 0x6a4c30, counter: 0x8a6440, front: "logs", fb: 0x7a5a3a },
    table: { k: "grass" } },
  { // Pet Shop
    wall: { p: "dots", bg: "#d6f0ff", fg: "#a8d8f5" },
    shop: { post: 0xe8a04a, roof: { kind: "awning", a: 0x4fb3ff, b: 0xffffff }, hang: { kind: "bulbs", c: 0xffd27a }, shelf: 0xe8a04a, counter: 0xd6f0ff, front: "panel", fb: 0x9fd8ff, trim: 0xe8a04a },
    table: b(PALE) },
  { // Farm Shop
    wall: { p: "wood", bg: "#c84a3a", fg: "#b03c2e" },
    shop: { post: 0xf5e6c8, roof: { kind: "board", a: 0xc84a3a, trim: 0xf5e6c8 }, hang: { kind: "lanterns", c: [0xffd23a] }, shelf: 0xf5e6c8, counter: 0xc84a3a, front: "stripes", fb: 0xf5e6c8 },
    table: b(["#e0c07a", "#d6b46c", "#e8ca86", "#dbb872"]) },
  { // Space Station
    wall: { p: "stars", bg: "#1c2448", fg: "#ffffff" },
    shop: { post: 0xb8c2cc, round: true, metal: true, roof: { kind: "pipes", a: 0x7f9fe8, trim: 0xffffff }, hang: { kind: "bulbs", c: 0x9fe0ff }, shelf: 0xb8c2cc, counter: 0x2a3a6a, front: "panel", fb: 0x3a4a80, trim: 0x9fe0ff },
    table: { k: "tread", a: "#9aa6b4" } },
  { // Garage
    wall: { p: "pegboard", bg: "#9aa3ac", fg: "#808a94" },
    shop: { post: 0x808a94, metal: true, roof: { kind: "board", a: 0xe8c43a, trim: 0x2b2b33 }, hang: { kind: "lanterns", c: [0xfff1b0] }, shelf: 0x808a94, counter: 0xd84a3a, front: "drawers", fb: 0xc83a2a, trim: 0xdddddd },
    table: { k: "concrete" } },
  { // Dino Park
    wall: { p: "leaves", bg: "#7fbf5a", fg: "#5fa63e" },
    shop: { post: 0x7a5530, round: true, roof: { kind: "leaves", a: 0x3f8a2a, b: 0x7fbf5a }, hang: { kind: "none" }, shelf: 0x8a7a6a, counter: 0x9a8a7a, front: "logs", fb: 0x7a5530 },
    table: { k: "grass" } },
];

const W = 1024, H = 512;                 // one tile of the wall: 13 x 6.5 units
const WALL_W = 26, WALL_H = 6.5, WALL_Z = -3.6, FLOOR_Y = -0.8;

/** Deterministic little random numbers for patterns that should not look ruled (leaves, stars, speckles). */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function paintWall(c: CanvasRenderingContext2D, t: Wall, zone: number) {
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
  if (t.bunting) { // flags across the tile: it crosses the middle of the screen, so a phone sees it above the press
    const flags = ["#ff5a4e", "#ffb02e", "#ffe14a", "#6cc94a", "#4fb3ff", "#ff7ab0"];
    const sag = (x: number) => 14 + Math.sin((x / W) * Math.PI) * 20;
    c.strokeStyle = "#8a5a32"; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= W; x += 16) c.lineTo(x, sag(x)); c.stroke();
    for (let i = 0, x = 8; x < W - 20; x += 40, i++) {
      c.fillStyle = flags[i % flags.length]; c.beginPath(); c.moveTo(x, sag(x)); c.lineTo(x + 30, sag(x + 30)); c.lineTo(x + 15, sag(x + 15) + 30); c.fill();
    }
  }
}
function star(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? s * 0.45 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
}

/** The table surface, one 512 px tile = 4 world units, repeated over the studio floor. */
function paintTable(c: CanvasRenderingContext2D, t: Table) {
  const S = 512, r = rng(5);
  const boards = (cols: string[]) => {
    const n = 6, bh = S / n;
    for (let i = 0; i < n; i++) {
      c.fillStyle = cols[i % cols.length]; c.fillRect(0, i * bh, S, bh);
      c.strokeStyle = "rgba(90,50,20,0.2)"; c.lineWidth = 2; // grain
      for (let k = 0; k < 5; k++) { const y0 = i * bh + 8 + r() * (bh - 16); c.beginPath(); for (let x = 0; x <= S; x += 16) c.lineTo(x, y0 + Math.sin(x / 60 + k) * 3); c.stroke(); }
      c.fillStyle = "rgba(255,255,255,0.18)"; c.fillRect(0, i * bh, S, 3);
      c.fillStyle = "rgba(50,25,10,0.45)"; c.fillRect(0, i * bh + bh - 4, S, 4);
      c.fillStyle = "rgba(50,25,10,0.35)"; c.fillRect(Math.floor(r() * S), i * bh, 3, bh);
    }
  };
  const speckle = (base: string, dots: string[], n: number, size: number) => {
    c.fillStyle = base; c.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) { c.fillStyle = dots[i % dots.length]; c.globalAlpha = 0.35 + r() * 0.5; c.beginPath(); c.arc(r() * S, r() * S, size * (0.4 + r()), 0, 7); c.fill(); }
    c.globalAlpha = 1;
  };
  switch (t.k) {
    case "boards": boards(t.c); break;
    case "checker": { const n = 8, q = S / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? t.a : t.b; c.fillRect(x * q, y * q, q, q); }
      c.strokeStyle = "rgba(0,0,0,0.06)"; c.lineWidth = 1; for (let i = 0; i < S; i += 4) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, S); c.stroke(); } break; } // cloth weave
    case "tiles": { c.fillStyle = t.a; c.fillRect(0, 0, S, S); c.fillStyle = t.g; for (let i = 0; i < S; i += 64) { c.fillRect(i, 0, 5, S); c.fillRect(0, i, S, 5); }
      c.fillStyle = "rgba(255,255,255,0.35)"; for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) c.fillRect(x + 10, y + 10, 18, 5); break; }
    case "tread": { c.fillStyle = t.a; c.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { const o = (y / 32) % 2 ? 16 : 0; c.save(); c.translate(x + o + 8, y + 16); c.rotate((y / 32) % 2 ? 0.7 : -0.7);
        c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(-11, -3, 22, 3); c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(-11, 0, 22, 3); c.restore(); } break; }
    case "cloth": { c.fillStyle = t.a; c.fillRect(0, 0, S, S); c.strokeStyle = "rgba(255,255,255,0.08)"; c.lineWidth = 2;
      for (let i = 0; i < S; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, S); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(S, i); c.stroke(); } break; }
    case "sand": speckle("#f2d79a", ["#e0bf7a", "#fff0c8", "#d6b06a"], 2600, 2.2); break;
    case "grass": { speckle("#6cc04a", ["#5aae3a", "#86d45e", "#4f9e34"], 1800, 3);
      c.strokeStyle = "rgba(40,110,30,0.5)"; c.lineWidth = 2; for (let i = 0; i < 700; i++) { const x = r() * S, y = r() * S; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 6, y - 8); c.stroke(); } break; }
    case "concrete": { speckle("#b4b8bc", ["#9ca1a6", "#c8ccd0", "#a6aaae"], 2200, 2); c.fillStyle = "rgba(60,60,60,0.35)"; c.fillRect(0, S / 2 - 2, S, 4); c.fillRect(S / 2 - 2, 0, 4, S); break; }
    case "marble": { c.fillStyle = "#f6f7f8"; c.fillRect(0, 0, S, S); c.strokeStyle = "rgba(150,160,175,0.45)";
      for (let k = 0; k < 9; k++) { c.lineWidth = 1 + r() * 2.5; let x = r() * S, y = r() * S; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 12; i++) { x += (r() - 0.3) * 60; y += (r() - 0.5) * 50; c.lineTo(x, y); } c.stroke(); } break; }
    case "play": { const cols = ["#ff5a4e", "#4fb3ff", "#ffd23a", "#6cc94a"], q = S / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = cols[(x + y * 2) % 4]; c.fillRect(x * q, y * q, q, q); c.fillStyle = "rgba(255,255,255,0.3)"; c.fillRect(x * q + 8, y * q + 8, q - 16, 6); }
      c.fillStyle = "rgba(0,0,0,0.18)"; for (let i = 0; i <= S; i += q) { c.fillRect(i - 2, 0, 4, S); c.fillRect(0, i - 2, S, 4); } break; }
    case "choco": { const q = S / 4; c.fillStyle = "#4a2a18"; c.fillRect(0, 0, S, S);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = "#6e3e22"; c.fillRect(x * q + 6, y * q + 6, q - 12, q - 12); c.fillStyle = "#83502e"; c.fillRect(x * q + 16, y * q + 16, q - 32, q - 32); c.fillStyle = "rgba(255,255,255,0.14)"; c.fillRect(x * q + 8, y * q + 8, q - 16, 5); } break; }
    case "confetti": { c.fillStyle = "#fff7fb"; c.fillRect(0, 0, S, S); const cols = ["#ff5a4e", "#ffd23a", "#4fb3ff", "#6cc94a", "#ff7ab0", "#a58bff"];
      for (let i = 0; i < 260; i++) { c.save(); c.translate(r() * S, r() * S); c.rotate(r() * 6.28); c.fillStyle = cols[i % cols.length]; c.fillRect(-6, -3, 12, 6); c.restore(); } break; }
    case "stone": { c.fillStyle = "#6a6058"; c.fillRect(0, 0, S, S); const q = S / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) { const o = y % 2 ? -q / 2 : 0, v = 120 + Math.floor(r() * 30); c.fillStyle = `rgb(${v},${v - 8},${v - 16})`; c.fillRect(x * q + o + 4, y * q + 4, q - 8, q - 8); } break; }
    case "splatter": { boards(PALE); const cols = ["#ff5a4e", "#4fb3ff", "#ffd23a", "#6cc94a", "#a58bff"];
      for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, rr = 5 + r() * 14; c.fillStyle = cols[i % cols.length]; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
        for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x + (r() - 0.5) * rr * 4, y + (r() - 0.5) * rr * 4, rr * 0.25, 0, 7); c.fill(); } } break; }
  }
}

export function createBackdrop(scene: THREE.Scene) {
  // the wall: one canvas tile repeated twice across, unlit, a little darker than its paint, under the studio fog
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(WALL_W / 13, 1); tex.anisotropy = 4;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8 }));
  wall.position.set(0, FLOOR_Y + WALL_H / 2, WALL_Z);
  scene.add(wall);

  // the table: the studio floor (scene.ts) takes this zone's surface; one texture while the zone is on screen
  const floorMat = (scene.getObjectByName("studioFloor") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
  let tableTex: THREE.CanvasTexture | null = null;
  function makeTable(t: Table) {
    const tc = document.createElement("canvas"); tc.width = tc.height = 512; paintTable(tc.getContext("2d")!, t);
    const nt = new THREE.CanvasTexture(tc); nt.colorSpace = THREE.SRGBColorSpace; nt.anisotropy = 8;
    nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(120 / 4, 120 / 4); // the floor is 120 units, a tile 4
    return nt;
  }
  function useTable(nt: THREE.CanvasTexture) {
    if (!floorMat) { nt.dispose(); return; }
    tableTex?.dispose(); tableTex = nt;
    const recompile = !floorMat.map;
    floorMat.map = nt; floorMat.color.set(0xffffff);
    if (recompile) floorMat.needsUpdate = true;
  }

  // the set and its items: the items stand on the shelves as cut-outs from one atlas (5 x 2 cells of 128 px),
  // one mesh for all twenty places (both stalls)
  let set: BuiltSet | null = null, icons3d: THREE.Mesh | null = null;
  const CELL = 128;
  const atlas = document.createElement("canvas"); atlas.width = CELL * 5; atlas.height = CELL * 2;
  const ac = atlas.getContext("2d")!;
  const atlasTex = new THREE.CanvasTexture(atlas); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 4;
  const atlasMat = new THREE.MeshBasicMaterial({ map: atlasTex, alphaTest: 0.4, toneMapped: false, color: 0xf2f2f2 });
  // fright: when something is crushed the items on the shelves jump (owner, 2026-12-01: sillier). They are one mesh, so
  // the four corners of each cut-out are moved by hand, only while the jump lasts.
  let baseY: Float32Array | null = null, fright = -1, frightPow = 1;
  const delays = Array.from({ length: 20 }, () => Math.random() * 0.12), lean = Array.from({ length: 20 }, () => Math.random() - 0.5);
  function tickFright(dt: number) {
    if (fright < 0 || !icons3d || !baseY) return;
    fright += dt;
    const pos = icons3d.geometry.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
    let live = false;
    for (let j = 0; j < 20; j++) {
      const t = fright - delays[j], D = 0.34;
      let up = 0, tilt = 0;
      if (t <= 0) live = true;
      else if (t < D) { const u = t / D; up = 4 * u * (1 - u) * 0.32 * frightPow; tilt = Math.sin(u * Math.PI) * lean[j] * 0.3; live = true; }
      else if (t < D + 0.14) { const u = (t - D) / 0.14; up = 4 * u * (1 - u) * 0.05 * frightPow; live = true; } // a little second hop
      for (let n = 0; n < 4; n++) { // PlaneGeometry corners: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right
        const k = (j * 4 + n) * 3, top = n < 2 ? 1 : 0;
        arr[k] = baseY[k] + top * tilt * 0.47;           // the top swings sideways: a startled lean
        arr[k + 1] = baseY[k + 1] + up;
      }
    }
    pos.needsUpdate = true;
    if (!live) { arr.set(baseY); pos.needsUpdate = true; fright = -1; }
  }
  function dropSet() {
    if (!set) return;
    set.dispose(); set = null;
    if (icons3d) { icons3d.geometry.dispose(); icons3d.removeFromParent(); icons3d = null; }
  }
  function useSet(built: BuiltSet) {
    dropSet();
    set = built; scene.add(set.group);
    const quads = set.slots.map((sl, j) => {
      const i = j % 10, q = new THREE.PlaneGeometry(0.95, 0.95), uv = q.attributes.uv as THREE.BufferAttribute;
      const u0 = (i % 5) / 5, v0 = 1 - (Math.floor(i / 5) + 1) / 2;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, u0 + uv.getX(n) * 0.2, v0 + uv.getY(n) * 0.5);
      q.translate(sl.x, sl.y + 0.47, sl.z);
      return q;
    });
    icons3d = new THREE.Mesh(mergeGeometries(quads, false)!, atlasMat);
    for (const q of quads) q.dispose();
    baseY = Float32Array.from((icons3d.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array);
    fright = -1;
    scene.add(icons3d);
  }
  function drawCell(i: number, img: HTMLImageElement, found: boolean) {
    const x = (i % 5) * CELL, y = Math.floor(i / 5) * CELL;
    ac.clearRect(x, y, CELL, CELL);
    ac.drawImage(img, x, y, CELL, CELL);
    if (!found) { ac.globalCompositeOperation = "source-atop"; ac.fillStyle = "#5b4a60"; ac.fillRect(x, y, CELL, CELL); ac.globalCompositeOperation = "source-over"; }
    atlasTex.needsUpdate = true;
  }

  // the next zone, prepared ahead
  type Prep = { zone: number; set: BuiltSet | null; table: THREE.CanvasTexture | null; wall: HTMLCanvasElement | null; dead: boolean };
  let prep: Prep | null = null;
  const dropPrep = () => { if (!prep) return; prep.dead = true; prep.set?.dispose(); prep.table?.dispose(); prep = null; };
  const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
  async function prepareZone(zone: number, items: ItemDef[], icon: (d: ItemDef) => Promise<string>) {
    const me: Prep = (prep = { zone, set: null, table: null, wall: null, dead: false });
    const pl = PLACES[zone % PLACES.length];
    const it = shopSteps(pl.shop);
    for (;;) { // the set, about 3 ms of work per frame
      await nextFrame();
      if (me.dead) return;
      const t0 = performance.now();
      let r = it.next();
      while (!r.done && performance.now() - t0 < 3) r = it.next();
      if (r.done) { me.set = r.value; break; }
    }
    await nextFrame(); if (me.dead) return;
    me.table = makeTable(pl.table);
    await nextFrame(); if (me.dead) return;
    const wc = document.createElement("canvas"); wc.width = W; wc.height = H; paintWall(wc.getContext("2d")!, pl.wall, zone); me.wall = wc;
    for (const d of items.slice(0, 10)) { // the shelf icons (about 50 ms each on a slow phone): one at a time, well apart
      await new Promise((r) => setTimeout(r, 1500));
      if (me.dead) return;
      await icon(d).catch(() => "");
    }
  }

  let zoneNow = -1, job = 0;
  const loaded = new Map<string, Promise<HTMLImageElement>>();
  const image = (url: string) => {
    let p = loaded.get(url);
    if (!p) { p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(im); im.src = url; }); loaded.set(url, p); if (loaded.size > 40) loaded.delete(loaded.keys().next().value!); }
    return p;
  };
  return {
    /** Build a zone's place: wall, table and set at once, then its items one by one as their icons are ready. */
    show(zone: number, items: ItemDef[], found: (d: ItemDef) => boolean, icon: (d: ItemDef) => Promise<string>) {
      const my = ++job;
      const pl = PLACES[zone % PLACES.length];
      if (zone !== zoneNow || !set) {
        zoneNow = zone;
        const ready = prep && prep.zone === zone && prep.set && prep.table && prep.wall ? prep : null;
        if (ready) { // prepared ahead: swap it in
          prep = null; ready.dead = true;
          c.drawImage(ready.wall!, 0, 0); tex.needsUpdate = true;
          useTable(ready.table!); useSet(ready.set!);
        } else {
          if (prep?.zone === zone) dropPrep(); // still on its way: build it now instead
          paintWall(c, pl.wall, zone); tex.needsUpdate = true;
          useTable(makeTable(pl.table));
          useSet(buildShop(pl.shop));
        }
      }
      ac.clearRect(0, 0, atlas.width, atlas.height); atlasTex.needsUpdate = true;
      items.slice(0, 10).forEach((d, i) => {
        void icon(d).then(image).then((img) => { if (my === job && img.width) drawCell(i, img, found(d)); });
      });
    },
    /** Get a zone ready ahead (the next one, once it can be opened): set, wall, table and shelf icons, spread over
     *  frames. Calling it again for the same zone does nothing; for another zone it drops the earlier one. */
    prepare(zone: number, items: ItemDef[], icon: (d: ItemDef) => Promise<string>) {
      if (zone === zoneNow || prep?.zone === zone) return;
      dropPrep();
      void prepareZone(zone, items, icon);
    },
    /** Something was crushed: the items on the shelves jump with fright. */
    startle(power = 1) { if (icons3d && !matchMedia("(prefers-reduced-motion: reduce)").matches) { fright = 0; frightPow = power; } },
    tick(dt: number) { tickFright(dt); },
    /** An item of the zone was just crushed for the first time: it turns from silhouette to colour on the shelf. */
    found(zone: number, items: ItemDef[], d: ItemDef, icon: (d: ItemDef) => Promise<string>) {
      if (zone !== zoneNow) return;
      const i = items.indexOf(d);
      if (i < 0 || i >= 10) return;
      const my = job;
      void icon(d).then(image).then((img) => { if (my === job && img.width) drawCell(i, img, true); });
    },
  };
}
