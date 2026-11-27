// Pure game rules (no three.js, no DOM) so they can be unit-tested.
//
// This is an ASMR toy first. Every item crushes the way the real thing would, in its own natural time:
// pudding and marshmallow give way the moment the press touches them; glass holds, then bursts.
// Nothing gets "harder" because of numbers, and there is no power stat to grind.
// Progress is only about seeing new things:
// - zones of 10 items (the 10th is the zone's finale), opened with gold
// - after the last zone the world repeats (★2, ★3, ...) with bigger gold numbers, so it never ends
// - reasons to come back (no attendance rewards): collection silhouettes, a daily special,
//   delivery boxes that pile up while the game is closed (1 per hour, up to 8)

/** How it breaks: soft squashes flat, liquid splats, hard holds then shatters, metal folds. */
export type Material = "soft" | "liquid" | "hard" | "metal";
/** Recorded tension loop played while something resists the press. */
export type Strain = "wet" | "crunch" | "glass" | "plastic";

export type ItemDef = {
  id: string;
  zone: number;        // 0.. for world items, -1 for daily specials and the delivery box
  mat: Material;
  time: number;        // seconds. soft/liquid/metal: how long the squash takes. hard (and burst): how long it holds before breaking
  names: { en: string; ko: string };
  sfx: string;         // recorded clip in public/sfx (never synthesized)
  juice?: number;      // colour of what sprays out
  boss?: boolean;      // zone finale: bigger payout, slow motion
  burst?: boolean;     // liquid with a shell (egg, melon): bulges for `time`, then bursts
  strain?: Strain;
  powder?: boolean;    // explodes into fine dust (Prince Rupert's drop)
  hits?: number;       // full presses it survives before breaking (default 1); `time` is per press
  crumble?: boolean;   // brittle pile (chips, cookies): crunches down steadily into crumbs instead of holding
};
type Opt = Partial<Pick<ItemDef, "juice" | "boss" | "burst" | "strain" | "powder" | "hits" | "crumble">>;
const I = (id: string, zone: number, mat: Material, time: number, en: string, ko: string, sfx: string, o: Opt = {}): ItemDef =>
  ({ id, zone, mat, time, names: { en, ko }, sfx, ...o });

/** True when the item holds against the press for `time`, then breaks all at once. */
export const resists = (d: ItemDef) => (d.mat === "hard" && !d.crumble) || !!d.burst;

const G = { strain: "glass" as Strain }, P = { strain: "plastic" as Strain }, K = { strain: "crunch" as Strain };

export const ITEMS: ItemDef[] = [
  // 0 Squishy Shop: flattens the moment it is touched
  I("pudding", 0, "liquid", 1.0, "Pudding", "푸딩", "crush-pudding", { juice: 0xf5c542 }),
  I("marshmallow", 0, "soft", 1.3, "Marshmallows", "마시멜로", "crush-marshmallow"),
  I("mochi", 0, "soft", 1.4, "Mochi", "찹쌀떡", "crush-mochi", { juice: 0xe0233f }),
  I("jelly", 0, "liquid", 1.1, "Jelly Cubes", "젤리", "crush-jelly", { juice: 0x45c8ff }),
  I("butter", 0, "soft", 1.3, "Butter", "버터", "crush-butter", { juice: 0xffe07a }),
  I("squishybun", 0, "soft", 1.2, "Bear Bun", "곰돌이 빵", "crush-bread-bun"),
  I("stressball", 0, "soft", 1.2, "Cat Squishy", "고양이 말랑이", "crush-stress-ball"),
  I("slime", 0, "liquid", 1.3, "Slime", "슬라임", "crush-slime", { juice: 0x58e04a }),
  I("duck", 0, "soft", 1.2, "Rubber Duck", "고무 오리", "crush-rubber-duck"),
  I("gsquishy", 0, "soft", 1.9, "Giant Peach Squishy", "거대 복숭아 말랑이", "crush-giant-squishy", { boss: true }),
  // 1 Crunchy Snacks: cracks and crumbles almost at once
  I("egg", 1, "liquid", 0.2, "Egg", "계란", "crush-egg", { juice: 0xffc21a, burst: true, ...K }),
  I("chips", 1, "hard", 0.9, "Potato Chips", "감자칩", "crush-chips", { crumble: true }),
  I("cookie", 1, "hard", 0.8, "Cookies", "쿠키", "crush-cookie", { crumble: true }),
  I("macaron", 1, "hard", 0.7, "Macarons", "마카롱", "crush-macaron", { crumble: true }),
  I("dalgona", 1, "hard", 0.25, "Dalgona", "달고나", "crush-toffee", K),
  I("chocolate", 1, "hard", 0.35, "Chocolate", "초콜릿", "crush-chocolate", K),
  I("candy", 1, "hard", 0.5, "Peppermints", "박하사탕", "crush-hard-candy", G),
  I("lollipop", 1, "hard", 0.6, "Lollipop", "막대사탕", "crush-lollipop", G),
  I("brulee", 1, "hard", 0.15, "Creme Brulee", "크렘 브륄레", "crush-creme-brulee", { juice: 0xf6d98a, ...K }),
  I("chocegg", 1, "hard", 0.7, "Giant Choco Egg", "거대 초콜릿 알", "crush-chocolate-egg", { boss: true, ...K }),
  // 2 Glass Fruit: holds, creaks, then bursts into shards and juice
  I("gstrawberry", 2, "hard", 0.5, "Glass Strawberry", "유리 딸기", "crush-glass-fruit", { juice: 0xff2d55, ...G }),
  I("ggrape", 2, "hard", 0.5, "Glass Grapes", "유리 포도", "crush-glass-grapes", { juice: 0x8e44ff, ...G }),
  I("gcherry", 2, "hard", 0.55, "Glass Cherries", "유리 체리", "crush-glass-fruit", { juice: 0xd1102a, ...G }),
  I("gorange", 2, "hard", 0.6, "Glass Orange", "유리 오렌지", "crush-glass-juicy", { juice: 0xff9a1f, ...G }),
  I("gbanana", 2, "hard", 0.6, "Glass Banana", "유리 바나나", "crush-glass-long", { juice: 0xffe14d, ...G }),
  I("gapple", 2, "hard", 0.7, "Glass Apple", "유리 사과", "crush-glass-juicy", { juice: 0xff3b3b, ...G }),
  I("gmango", 2, "hard", 0.7, "Glass Mango", "유리 망고", "crush-glass-juicy", { juice: 0xffb02e, ...G }),
  I("gpineapple", 2, "hard", 0.8, "Glass Pineapple", "유리 파인애플", "crush-glass-long", { juice: 0xffd23f, ...G }),
  I("gmelon", 2, "hard", 1.0, "Glass Watermelon", "유리 수박", "crush-glass-watermelon", { juice: 0xff3b5c, ...G }),
  // the toughest thing in the game: it shrugs off two full presses and only gives up on the third
  I("rupert", 2, "hard", 2.2, "Prince Rupert's Drop", "루퍼트 왕자의 눈물", "crush-rupert-drop", { boss: true, powder: true, hits: 3, ...G }),
  // 3 Keycaps & Toys: plastic creaks, then snaps
  I("keycap", 3, "hard", 0.5, "Keycap", "키캡", "crush-keycap", P),
  I("crayons", 3, "hard", 0.3, "Crayons", "크레파스", "crush-crayons", P),
  I("popper", 3, "soft", 1.2, "Bubble Popper", "뽁뽁이 장난감", "crush-pop-it"),
  I("cube", 3, "hard", 0.7, "Puzzle Cube", "퍼즐 큐브", "crush-plastic", P),
  I("toycar", 3, "metal", 1.4, "Toy Car", "장난감 자동차", "crush-toy-car"),
  I("gamepad", 3, "hard", 0.8, "Game Pad", "게임패드", "crush-gamepad", P),
  I("keytower", 3, "hard", 0.5, "Keycap Tower", "키캡 탑", "crush-keycap-stack", P),
  I("clock", 3, "metal", 1.5, "Alarm Clock", "자명종", "crush-alarm-clock"),
  I("globe", 3, "hard", 0.6, "Snow Globe", "스노우볼", "crush-snow-globe", { juice: 0xdff4ff, ...G }),
  I("keyboard", 3, "hard", 1.0, "Keyboard", "기계식 키보드", "crush-keyboard", { boss: true, ...P }),
  // 4 Treasure Vault: metal groans and folds, gems hold out
  I("coins", 4, "metal", 1.3, "Gold Coins", "금화 더미", "crush-coin-pile"),
  I("cup", 4, "metal", 1.4, "Silver Cup", "은 컵", "crush-silver-cup"),
  I("goldbar", 4, "metal", 1.8, "Gold Bars", "금괴", "crush-gold"),
  I("crown", 4, "metal", 1.5, "Crown", "왕관", "crush-crown"),
  I("ruby", 4, "hard", 1.2, "Ruby", "루비", "crush-gemstone", G),
  I("emerald", 4, "hard", 1.3, "Emerald", "에메랄드", "crush-gemstone", G),
  I("sapphire", 4, "hard", 1.4, "Sapphire", "사파이어", "crush-gemstone", G),
  I("trophy", 4, "metal", 1.6, "Gold Trophy", "황금 트로피", "crush-trophy"),
  I("safe", 4, "metal", 2.4, "Safe", "금고", "crush-safe"),
  I("diamond", 4, "hard", 2.6, "Diamond", "다이아몬드", "crush-diamond", { boss: true, ...G }),
];
export const ZONES = 5;
export const PER_ZONE = 10;

// One special item per day (rotates by date), big payout, only once that day.
export const DAILY: ItemDef[] = [
  I("gummy", -1, "soft", 1.5, "Giant Gummy Bear", "거대 젤리곰", "crush-gummy", { juice: 0xff4d6d }),
  I("cake", -1, "liquid", 1.3, "Birthday Cake", "생일 케이크", "crush-cake", { juice: 0xfff3e0 }),
  I("disco", -1, "hard", 0.6, "Disco Ball", "디스코 볼", "crush-disco-ball", G),
  I("pumpkin", -1, "liquid", 0.6, "Pumpkin", "호박", "crush-pumpkin", { juice: 0xff8a1f, burst: true, strain: "wet" }),
  I("goldduck", -1, "metal", 1.4, "Golden Duck", "황금 오리", "crush-gold"),
  I("rainbow", -1, "soft", 1.3, "Rainbow Squishy", "무지개 말랑이", "crush-rainbow-squishy"),
  I("snowman", -1, "soft", 1.2, "Snowman", "눈사람", "crush-snow", { juice: 0xffffff }),
  I("melon", -1, "liquid", 0.7, "Watermelon", "수박", "crush-watermelon", { juice: 0xe8344a, burst: true, strain: "wet" }),
];
export const CRATE: ItemDef = I("crate", -1, "soft", 1.1, "Delivery Box", "택배 상자", "crush-cardboard");

// ---- gold ----
const STEP = 1.09; // each next item pays 9% more
const indexOf = (id: string) => ITEMS.findIndex((o) => o.id === id);
const ladder = (i: number, cycle: number) => 3 * Math.pow(STEP, i + ITEMS.length * cycle);
export const itemValue = (def: ItemDef, cycle: number) => Math.round(ladder(Math.max(0, indexOf(def.id)), cycle) * (def.boss ? 4 : 1));

export type Progress = {
  money: number; spd: number; inc: number;
  zone: number; cycle: number;
  found: Set<string>;        // "cycle:id"
  daily: string;             // date key of the last daily item crushed
  crates: number;            // delivery boxes waiting
  lastSeen: number;          // ms timestamp, for delivery boxes
  spawns: number;            // items spawned, to space out the daily item
};
export type UpgradeKey = "spd" | "inc";

export const SPD_MAX = 8;
export const CRATE_HOURS_MAX = 8;
export const DAILY_EVERY = 6; // the daily item shows up every 6th spawn until crushed

/** Press travel speed only. The crush itself always keeps the item's natural pace. */
export const speed = (p: Progress) => 1.5 * Math.pow(1.12, p.spd - 1);
export const incomeMul = (p: Progress) => 1 + 0.15 * (p.inc - 1);
export const cost: Record<UpgradeKey, (p: Progress) => number> = {
  spd: (p) => Math.round(15 * Math.pow(1.7, p.spd - 1)),
  inc: (p) => Math.round(25 * Math.pow(1.45, p.inc - 1)),
};
export const maxLevel: Record<UpgradeKey, number> = { spd: SPD_MAX, inc: Infinity };
export const canBuy = (p: Progress, key: UpgradeKey) => p[key] < maxLevel[key] && p.money >= cost[key](p);
export function buy(p: Progress, key: UpgradeKey): boolean {
  if (!canBuy(p, key)) return false;
  p.money -= cost[key](p);
  p[key]++;
  return true;
}

// ---- zones ----
export const foundKey = (cycle: number, id: string) => `${cycle}:${id}`;
export const isFound = (p: Progress, def: ItemDef) => p.found.has(foundKey(p.cycle, def.id));
export const zoneItems = (z: number) => ITEMS.filter((o) => o.zone === z);
export const zoneFoundCount = (p: Progress, z: number) => zoneItems(z).filter((o) => isFound(p, o)).length;
/** The zone is finished once its finale (boss) has been crushed. */
export const zoneCleared = (p: Progress) => zoneItems(p.zone).some((o) => o.boss && isFound(p, o));
/** Gold needed to open what comes next (the next zone, or the next world after the last zone). */
export function nextPrice(p: Progress) {
  const typical = ladder(PER_ZONE * p.zone + 4.5, p.cycle); // a middle item of the zone just finished
  return Math.round(typical * (20 + 6 * (p.zone + 1)));     // roughly 26, 32, 38... crushes
}
export const canOpenNext = (p: Progress) => zoneCleared(p) && p.money >= nextPrice(p);
export function openNext(p: Progress): { zone: number; newCycle: boolean } | null {
  if (!canOpenNext(p)) return null;
  p.money -= nextPrice(p);
  if (p.zone < ZONES - 1) { p.zone++; return { zone: p.zone, newCycle: false }; }
  p.cycle++; p.zone = 0;
  return { zone: 0, newCycle: true };
}

/** A spawn = which item, in which world, and what it pays. */
export type Spawn = { def: ItemDef; cycle: number; value: number; kind: "world" | "daily" | "crate" };

/** Value of a good ordinary item right now (used for daily and delivery-box payouts). */
export const topValue = (p: Progress) => itemValue(zoneItems(p.zone)[PER_ZONE - 2], p.cycle);

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function dailyFor(key: string): ItemDef {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DAILY[h % DAILY.length];
}

export function nextSpawn(p: Progress, prevId?: string, now = new Date(), rnd: () => number = Math.random): Spawn {
  p.spawns++;
  if (p.crates > 0) {
    p.crates--;
    return { def: CRATE, cycle: p.cycle, value: 0, kind: "crate" }; // gold is decided when it opens
  }
  const today = dateKey(now);
  if (p.daily !== today && p.spawns % DAILY_EVERY === 0) {
    return { def: dailyFor(today), cycle: p.cycle, value: topValue(p) * 12, kind: "daily" };
  }
  const zone = zoneItems(p.zone);
  const othersFound = zone.every((o) => o.boss || isFound(p, o));
  const fresh = zone.filter((o) => !isFound(p, o) && (!o.boss || othersFound)); // the finale waits for the other nine
  let def: ItemDef;
  if (fresh.length && (p.found.size === 0 || rnd() < 0.65)) def = fresh[0];
  else {
    const seenHere = zone.filter((o) => isFound(p, o) && o.id !== prevId);
    const older = ITEMS.filter((o) => o.zone < p.zone && o.id !== prevId);
    const pool = older.length && rnd() < 0.3 ? older : seenHere.length ? seenHere : fresh.length ? [fresh[0]] : zone;
    def = pool[Math.floor(rnd() * pool.length)];
  }
  return { def, cycle: p.cycle, value: itemValue(def, p.cycle), kind: "world" };
}

export const reward = (p: Progress, s: Spawn) => Math.round(s.value * incomeMul(p));

/** Gold inside a delivery box: a few good items' worth, sometimes a jackpot. */
export function crateGold(p: Progress, rnd: () => number = Math.random) {
  const jackpot = rnd() < 0.15;
  const gold = Math.round(topValue(p) * incomeMul(p) * (3 + rnd() * 3) * (jackpot ? 5 : 1));
  return { gold, jackpot };
}

export type BreakResult = { firstTime: boolean; cleared: boolean };

/** Record a crushed item. `cleared` is true the moment the current zone's finale is crushed for the first time. */
export function recordBreak(p: Progress, s: Spawn, now = new Date()): BreakResult {
  const res: BreakResult = { firstTime: false, cleared: false };
  if (s.kind === "daily") { p.daily = dateKey(now); return res; }
  if (s.kind !== "world") return res;
  const key = foundKey(s.cycle, s.def.id);
  res.firstTime = !p.found.has(key);
  p.found.add(key);
  res.cleared = res.firstTime && !!s.def.boss && s.def.zone === p.zone && s.cycle === p.cycle;
  return res;
}

/** Delivery boxes earned while away: 1 per full hour, up to 8 waiting. */
export function collectAway(p: Progress, nowMs: number): number {
  if (!p.lastSeen) { p.lastSeen = nowMs; return 0; }
  const hours = Math.floor((nowMs - p.lastSeen) / 3_600_000);
  if (hours <= 0) return 0;
  const add = Math.max(0, Math.min(hours, CRATE_HOURS_MAX - p.crates));
  p.crates += add;
  p.lastSeen = nowMs;
  return add;
}

export const newProgress = (): Progress => ({
  money: 0, spd: 1, inc: 1, zone: 0, cycle: 0, found: new Set(), daily: "", crates: 0, lastSeen: 0, spawns: 0,
});

export function serialize(p: Progress): string {
  return JSON.stringify({ ...p, found: [...p.found] });
}
export function deserialize(raw: string | null): Progress {
  const p = newProgress();
  if (!raw) return p;
  try {
    const d = JSON.parse(raw);
    const num = (v: unknown, min: number) => (typeof v === "number" && isFinite(v) && v >= min ? v : min);
    p.money = num(d.money, 0);
    p.spd = Math.min(SPD_MAX, Math.floor(num(d.spd, 1)));
    p.inc = Math.floor(num(d.inc, 1));
    p.zone = Math.min(ZONES - 1, Math.floor(num(d.zone, 0)));
    p.cycle = Math.floor(num(d.cycle, 0));
    p.crates = Math.min(CRATE_HOURS_MAX, Math.floor(num(d.crates, 0)));
    p.lastSeen = num(d.lastSeen, 0);
    p.spawns = Math.floor(num(d.spawns, 0));
    p.daily = typeof d.daily === "string" ? d.daily : "";
    if (Array.isArray(d.found)) {
      for (const k of d.found) {
        if (typeof k !== "string") continue;
        const [c, id] = k.includes(":") ? k.split(":") : ["0", k]; // very old saves had bare ids
        if (ITEMS.some((o) => o.id === id)) p.found.add(foundKey(Number(c) || 0, id));
      }
    }
  } catch {
    /* corrupted save: start fresh */
  }
  return p;
}
