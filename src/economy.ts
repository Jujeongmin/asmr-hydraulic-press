// Pacing (greedy sim, see git history): zone 1 opens ~5 min, world 2 ~26 min, world 3 ~45 min.
// Pure game rules (no three.js, no DOM) so they can be unit-tested.
//
// World: 5 ASMR zones x 10 items, the 10th item of each zone is its boss. Beating the boss opens the next zone.
// After the 5th boss the whole world repeats in a new material ("Golden", "Icy", ...) and every number
// keeps growing on the same curve, so the game never ends. No rebirth/reset.
// Return hooks (no attendance rewards): collection silhouettes, a daily special item, delivery boxes
// that pile up while the game is closed (1 per hour, up to 8).

export type Material = "soft" | "liquid" | "hard" | "metal";
export type SoundKind = "fruit" | "rubber" | "juicy" | "glass" | "ceramic" | "stone" | "gem" | "can" | "tin" | "safe";

export type ItemDef = {
  id: string;
  zone: number;        // 0..4 for world items, -1 for daily/crate
  mat: Material;
  snd: SoundKind;      // synth fallback when the recorded clip is missing
  kg: number;          // rough real-world crush force at cycle 0 (made-up for fictional items)
  names: { en: string; ko: string };
  sfx: string;         // recorded clip in public/sfx
  juice?: number;      // spray colour for soft/liquid items
  boss?: boolean;
};

const I = (id: string, zone: number, mat: Material, snd: SoundKind, kg: number, en: string, ko: string, sfx: string, juice?: number, boss?: boolean): ItemDef =>
  ({ id, zone, mat, snd, kg, names: { en, ko }, sfx, juice, boss });

// Ordered by toughness inside each zone. The game is an ASMR press: squishies, crunchy snacks,
// glass fruit, keycaps and toys, then treasure. kg only goes up down the list.
export const ITEMS: ItemDef[] = [
  // 0 Squishy Shop
  I("pudding", 0, "liquid", "juicy", 2, "Pudding", "푸딩", "crush-soft-squish", 0xf5c542),
  I("marshmallow", 0, "soft", "fruit", 3, "Marshmallow", "마시멜로", "crush-squishy-foam"),
  I("mochi", 0, "soft", "fruit", 4, "Mochi", "찹쌀떡", "crush-soft-squish"),
  I("jelly", 0, "liquid", "juicy", 5, "Jelly Cube", "젤리 큐브", "crush-slime", 0x3fd0ff),
  I("butter", 0, "soft", "fruit", 6, "Butter", "버터", "crush-butter"),
  I("squishybun", 0, "soft", "rubber", 8, "Squishy Bun", "말랑 빵", "crush-squishy-foam"),
  I("stressball", 0, "soft", "rubber", 10, "Stress Ball", "말랑 공", "crush-squishy-foam"),
  I("slime", 0, "liquid", "juicy", 12, "Slime Ball", "슬라임", "crush-slime", 0x58e04a),
  I("duck", 0, "soft", "rubber", 15, "Rubber Duck", "고무 오리", "crush-rubber-duck"),
  I("gsquishy", 0, "soft", "rubber", 40, "Giant Squishy", "거대 말랑이", "crush-squishy-foam", undefined, true),
  // 1 Crunchy Snacks
  I("egg", 1, "liquid", "juicy", 50, "Egg", "계란", "crush-egg", 0xffc21a),
  I("chips", 1, "hard", "ceramic", 55, "Chip Stack", "감자칩 더미", "crush-crunchy-snack"),
  I("cookie", 1, "hard", "ceramic", 60, "Cookie", "쿠키", "crush-crunchy-snack"),
  I("macaron", 1, "hard", "ceramic", 65, "Macaron", "마카롱", "crush-crunchy-snack"),
  I("dalgona", 1, "hard", "ceramic", 70, "Dalgona", "달고나", "crush-toffee"),
  I("chocolate", 1, "hard", "ceramic", 80, "Chocolate Bar", "초콜릿", "crush-chocolate"),
  I("candy", 1, "hard", "glass", 90, "Hard Candy", "사탕", "crush-hard-candy"),
  I("lollipop", 1, "hard", "glass", 100, "Lollipop", "막대사탕", "crush-hard-candy"),
  I("brulee", 1, "hard", "glass", 120, "Creme Brulee", "크렘 브륄레", "crush-hard-candy"),
  I("chocegg", 1, "hard", "ceramic", 300, "Giant Choco Egg", "거대 초콜릿 알", "crush-chocolate", undefined, true),
  // 2 Glass Fruit (ASMR glass fruit: crunchy see-through fruit)
  I("gstrawberry", 2, "hard", "glass", 400, "Glass Strawberry", "유리 딸기", "crush-glass-fruit", 0xff2d55),
  I("ggrape", 2, "hard", "glass", 450, "Glass Grapes", "유리 포도", "crush-glass-fruit", 0x8e44ff),
  I("gkiwi", 2, "hard", "glass", 500, "Glass Kiwi", "유리 키위", "crush-glass-fruit", 0x7bd13a),
  I("gorange", 2, "hard", "glass", 600, "Glass Orange", "유리 오렌지", "crush-glass-fruit", 0xff9a1f),
  I("gbanana", 2, "hard", "glass", 700, "Glass Banana", "유리 바나나", "crush-glass-fruit", 0xffe14d),
  I("gapple", 2, "hard", "glass", 800, "Glass Apple", "유리 사과", "crush-glass-fruit", 0xff3b3b),
  I("gpeach", 2, "hard", "glass", 900, "Glass Peach", "유리 복숭아", "crush-glass-fruit", 0xffa3a3),
  I("gmango", 2, "hard", "glass", 1000, "Glass Mango", "유리 망고", "crush-glass-fruit", 0xffc233),
  I("gpineapple", 2, "hard", "glass", 1200, "Glass Pineapple", "유리 파인애플", "crush-glass-fruit", 0xffd23f),
  I("gmelon", 2, "hard", "glass", 3000, "Glass Watermelon", "유리 수박", "crush-glass-fruit", 0xff3b5c, true),
  // 3 Keycaps & Toys
  I("keycap", 3, "hard", "ceramic", 3500, "Keycap", "키캡", "crush-keycap"),
  I("crayons", 3, "hard", "ceramic", 4000, "Crayon Box", "크레파스", "crush-plastic"),
  I("pushpop", 3, "soft", "rubber", 4500, "Push Pop Toy", "푸시팝", "crush-tennis-ball"),
  I("cube", 3, "hard", "ceramic", 5000, "Puzzle Cube", "퍼즐 큐브", "crush-plastic"),
  I("toycar", 3, "metal", "can", 6000, "Toy Car", "장난감 자동차", "crush-can"),
  I("gamepad", 3, "hard", "ceramic", 7000, "Game Pad", "게임패드", "crush-plastic"),
  I("keytower", 3, "hard", "ceramic", 8000, "Keycap Tower", "키캡 탑", "crush-keycap"),
  I("clock", 3, "metal", "tin", 9000, "Alarm Clock", "자명종", "crush-paint-can"),
  I("globe", 3, "hard", "glass", 10000, "Snow Globe", "스노우볼", "crush-snow-globe"),
  I("keyboard", 3, "hard", "ceramic", 30000, "Keyboard", "기계식 키보드", "crush-keyboard", undefined, true),
  // 4 Treasure Vault
  I("coins", 4, "metal", "tin", 40000, "Gold Coins", "금화 더미", "crush-gold"),
  I("cup", 4, "metal", "tin", 50000, "Silver Cup", "은 컵", "crush-gold"),
  I("goldbar", 4, "metal", "safe", 60000, "Gold Bar", "금괴", "crush-gold"),
  I("crown", 4, "metal", "tin", 70000, "Crown", "왕관", "crush-gold"),
  I("ruby", 4, "hard", "gem", 80000, "Ruby", "루비", "crush-glass-bottle"),
  I("emerald", 4, "hard", "gem", 90000, "Emerald", "에메랄드", "crush-glass-bottle"),
  I("sapphire", 4, "hard", "gem", 100000, "Sapphire", "사파이어", "crush-glass-bottle"),
  I("trophy", 4, "metal", "safe", 120000, "Gold Trophy", "황금 트로피", "crush-gold"),
  I("safe", 4, "metal", "safe", 150000, "Safe", "금고", "crush-safe"),
  I("diamond", 4, "hard", "gem", 400000, "Diamond", "다이아몬드", "crush-diamond", undefined, true),
];
export const ZONES = 5;
export const PER_ZONE = 10;

// One special item per day (rotates by date), big reward, only once that day.
export const DAILY: ItemDef[] = [
  I("gummy", -1, "soft", "fruit", 50, "Giant Gummy Bear", "거대 젤리곰", "crush-soft-squish", 0xff4d6d),
  I("cake", -1, "liquid", "juicy", 40, "Birthday Cake", "생일 케이크", "crush-soft-squish", 0xfff3e0),
  I("disco", -1, "hard", "glass", 900, "Disco Ball", "디스코 볼", "crush-glass-bottle"),
  I("pumpkin", -1, "liquid", "juicy", 350, "Pumpkin", "호박", "crush-watermelon", 0xff8a1f),
  I("goldduck", -1, "metal", "tin", 2000, "Golden Duck", "황금 오리", "crush-gold"),
  I("rainbow", -1, "soft", "rubber", 30, "Rainbow Squishy", "무지개 말랑이", "crush-squishy-foam"),
  I("snowman", -1, "soft", "fruit", 60, "Snowman", "눈사람", "crush-soft-squish", 0xffffff),
];
export const CRATE: ItemDef = I("crate", -1, "soft", "fruit", 25, "Delivery Box", "택배 상자", "crush-cardboard");

// ---- numbers ----
const STEP = 1.25;                       // each next item is 25% tougher (and pays more)
const indexOf = (id: string) => ITEMS.findIndex((o) => o.id === id);
const ladder = (i: number, cycle: number) => Math.pow(STEP, i + ITEMS.length * cycle);
export const itemHp = (def: ItemDef, cycle: number) => 18 * ladder(indexOf(def.id), cycle);
export const itemValue = (def: ItemDef, cycle: number) => Math.round(3 * ladder(indexOf(def.id), cycle));
export const itemKg = (def: ItemDef, cycle: number) => def.kg * Math.pow(STEP, ITEMS.length * cycle);

export type Progress = {
  money: number; pow: number; spd: number; inc: number;
  zone: number; cycle: number;
  found: Set<string>;        // "cycle:id"
  daily: string;             // date key of the last daily item crushed
  crates: number;            // delivery boxes waiting
  lastSeen: number;          // ms timestamp, for delivery boxes
  spawns: number;            // items spawned, to space out the daily item
};
export type UpgradeKey = "pow" | "spd" | "inc";

export const SPD_MAX = 12;
export const MAX_SECONDS_PER_ITEM = 5; // one lever pull should finish within ~5 s
export const CRATE_HOURS_MAX = 8;
export const DAILY_EVERY = 6;          // the daily item shows up every 6th spawn until crushed

export const power = (p: Progress) => 10 * Math.pow(1.25, p.pow - 1); // +1 level ~ +1 item
export const speed = (p: Progress) => 1.3 * Math.pow(1.17, p.spd - 1);
export const incomeMul = (p: Progress) => Math.pow(1.05, p.inc - 1);

export const cost: Record<UpgradeKey, (p: Progress) => number> = {
  pow: (p) => Math.round(20 * Math.pow(1.28, p.pow - 1)),
  spd: (p) => Math.round(8 * Math.pow(1.45, p.spd - 1)),
  inc: (p) => Math.round(20 * Math.pow(1.5, p.inc - 1)),
};
export const maxLevel: Record<UpgradeKey, number> = { pow: Infinity, spd: SPD_MAX, inc: Infinity };

export function canBuy(p: Progress, key: UpgradeKey) {
  return p[key] < maxLevel[key] && p.money >= cost[key](p);
}
export function buy(p: Progress, key: UpgradeKey): boolean {
  if (!canBuy(p, key)) return false;
  p.money -= cost[key](p);
  p[key]++;
  return true;
}

export const foundKey = (cycle: number, id: string) => `${cycle}:${id}`;
export const isFound = (p: Progress, def: ItemDef) => p.found.has(foundKey(p.cycle, def.id));
export const zoneItems = (z: number) => ITEMS.filter((o) => o.zone === z);
export const zoneFoundCount = (p: Progress, z: number) => zoneItems(z).filter((o) => isFound(p, o)).length;

/** Items the press can finish quickly in the zones opened so far. The boss needs the other 9 first. */
export function eligible(p: Progress) {
  const pw = power(p);
  return ITEMS.filter((o) => {
    if (o.zone > p.zone) return false;
    if (itemHp(o, p.cycle) / pw > MAX_SECONDS_PER_ITEM) return false;
    if (o.boss && o.zone === p.zone && zoneItems(o.zone).some((x) => !x.boss && !isFound(p, x))) return false;
    return true;
  });
}

/** A spawn = which item, at what cycle (variant), and its numbers. */
export type Spawn = { def: ItemDef; cycle: number; hp: number; value: number; kind: "world" | "daily" | "crate" };

export function topValue(p: Progress) {
  const ok = eligible(p);
  const best = ok.length ? ok[ok.length - 1] : ITEMS[0];
  return itemValue(best, p.cycle);
}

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
  const pw = power(p);
  if (p.crates > 0) {
    p.crates--;
    return { def: CRATE, cycle: p.cycle, hp: pw * 0.8, value: 0, kind: "crate" }; // gold decided on open
  }
  const today = dateKey(now);
  if (p.daily !== today && p.spawns % DAILY_EVERY === 0) {
    return { def: dailyFor(today), cycle: p.cycle, hp: pw * 3, value: topValue(p) * 15, kind: "daily" };
  }
  const ok = eligible(p);
  if (!ok.length) {
    // New material world but the press is not strong enough yet: farm the previous world's toughest items.
    const prevCycle = Math.max(0, p.cycle - 1);
    const back = ITEMS.filter((o) => itemHp(o, prevCycle) / pw <= MAX_SECONDS_PER_ITEM);
    const def = back.length ? back[Math.max(0, back.length - 1 - Math.floor(rnd() * Math.min(4, back.length)))] : ITEMS[0];
    return { def, cycle: prevCycle, hp: itemHp(def, prevCycle), value: itemValue(def, prevCycle), kind: "world" };
  }
  const fresh = ok.filter((o) => !isFound(p, o));
  let def: ItemDef;
  if (fresh.length && (p.found.size === 0 || rnd() < 0.65)) def = fresh[0]; // a brand-new player always starts with the first item
  else {
    const top = ok.slice(-4).filter((o) => o.id !== prevId);
    const pool = top.length ? top : ok;
    def = pool[Math.floor(rnd() * pool.length)];
  }
  return { def, cycle: p.cycle, hp: itemHp(def, p.cycle), value: itemValue(def, p.cycle), kind: "world" };
}

export const reward = (p: Progress, s: Spawn) => Math.round(s.value * incomeMul(p));

/** Gold inside a delivery box: a few of today's best item, sometimes a jackpot. */
export function crateGold(p: Progress, rnd: () => number = Math.random) {
  const jackpot = rnd() < 0.15;
  const gold = Math.round(topValue(p) * incomeMul(p) * (3 + rnd() * 3) * (jackpot ? 5 : 1));
  return { gold, jackpot };
}

export type BreakResult = { firstTime: boolean; zoneOpened: number | null; newCycle: boolean };

/** Record a crushed world item; opens the next zone (or the next material world) after a boss. */
export function recordBreak(p: Progress, s: Spawn, now = new Date()): BreakResult {
  const res: BreakResult = { firstTime: false, zoneOpened: null, newCycle: false };
  if (s.kind === "daily") { p.daily = dateKey(now); return res; }
  if (s.kind !== "world") return res;
  const key = foundKey(s.cycle, s.def.id);
  res.firstTime = !p.found.has(key);
  p.found.add(key);
  if (s.def.boss && s.def.zone === p.zone && s.cycle === p.cycle) {
    if (p.zone < ZONES - 1) { p.zone++; res.zoneOpened = p.zone; }
    else { p.cycle++; p.zone = 0; res.newCycle = true; res.zoneOpened = 0; }
  }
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
  money: 0, pow: 1, spd: 1, inc: 1, zone: 0, cycle: 0, found: new Set(), daily: "", crates: 0, lastSeen: 0, spawns: 0,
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
    p.pow = Math.floor(num(d.pow, 1));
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
        const [c, id] = k.includes(":") ? k.split(":") : ["0", k]; // older saves had bare ids
        if (ITEMS.some((o) => o.id === id)) p.found.add(foundKey(Number(c) || 0, id));
      }
    }
  } catch {
    /* corrupted save: start fresh */
  }
  return p;
}
