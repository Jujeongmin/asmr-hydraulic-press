// Pure game rules (no three.js, no DOM) so they can be unit-tested.

export type Material = "soft" | "liquid" | "hard" | "metal";
export type SoundKind = "fruit" | "rubber" | "juicy" | "glass" | "ceramic" | "stone" | "gem" | "can" | "tin" | "safe";

export type ItemDef = {
  id: string;
  mat: Material;
  snd: SoundKind;     // synth fallback when the recorded clip is missing
  hp: number;         // gameplay units of damage needed to break it
  val: number;        // coins paid when broken
  kg: number;         // rough real-world crush force shown to the player
  names: { en: string; ko: string };
  sfx: string;        // recorded clip file name in public/sfx
  juice?: number;     // spray colour for soft/liquid items
  big?: boolean;      // reward item: heavier sound, slow motion
};

// Real-world crush order: a rubber duck gives way long before a glass bottle, a bowling ball or a safe.
export const ITEMS: ItemDef[] = [
  { id: "tomato", mat: "liquid", snd: "juicy", hp: 4, val: 3, kg: 5, names: { en: "Tomato", ko: "토마토" }, sfx: "crush-tomato", juice: 0xd8301c },
  { id: "duck", mat: "soft", snd: "rubber", hp: 6, val: 5, kg: 10, names: { en: "Rubber Duck", ko: "고무 오리" }, sfx: "crush-rubber-duck" },
  { id: "apple", mat: "soft", snd: "fruit", hp: 9, val: 7, kg: 30, names: { en: "Apple", ko: "사과" }, sfx: "crush-apple", juice: 0xefe3a6 },
  { id: "tennis", mat: "soft", snd: "rubber", hp: 16, val: 11, kg: 80, names: { en: "Tennis Ball", ko: "테니스공" }, sfx: "crush-tennis-ball" },
  { id: "can", mat: "metal", snd: "can", hp: 24, val: 16, kg: 120, names: { en: "Soda Can", ko: "음료 캔" }, sfx: "crush-can" },
  { id: "melon", mat: "liquid", snd: "juicy", hp: 40, val: 28, kg: 300, names: { en: "Watermelon", ko: "수박" }, sfx: "crush-watermelon", juice: 0xe8344a },
  { id: "pot", mat: "hard", snd: "ceramic", hp: 70, val: 50, kg: 800, names: { en: "Clay Pot", ko: "도자기 화분" }, sfx: "crush-ceramic-pot" },
  { id: "bottle", mat: "hard", snd: "glass", hp: 120, val: 85, kg: 1500, names: { en: "Glass Bottle", ko: "유리병" }, sfx: "crush-glass-bottle" },
  { id: "paint", mat: "metal", snd: "tin", hp: 200, val: 140, kg: 3000, names: { en: "Paint Can", ko: "페인트 통" }, sfx: "crush-paint-can" },
  { id: "bowling", mat: "hard", snd: "stone", hp: 380, val: 270, kg: 10000, names: { en: "Bowling Ball", ko: "볼링공" }, sfx: "crush-bowling-ball" },
  { id: "safe", mat: "metal", snd: "safe", hp: 800, val: 600, kg: 30000, names: { en: "Safe", ko: "금고" }, sfx: "crush-safe", big: true },
  { id: "diamond", mat: "hard", snd: "gem", hp: 1800, val: 1500, kg: 80000, names: { en: "Diamond", ko: "다이아몬드" }, sfx: "crush-diamond", big: true },
];

export type Progress = { money: number; pow: number; spd: number; inc: number; found: Set<string> };
export type UpgradeKey = "pow" | "spd" | "inc";

export const SPD_MAX = 12;
export const MAX_SECONDS_PER_ITEM = 5; // one lever pull should finish within ~5 s

export const power = (p: Progress) => 10 * Math.pow(1.32, p.pow - 1);
export const speed = (p: Progress) => 1.3 * Math.pow(1.17, p.spd - 1);
export const incomeMul = (p: Progress) => 1 + 0.3 * (p.inc - 1);

export const cost: Record<UpgradeKey, (p: Progress) => number> = {
  pow: (p) => Math.round(12 * Math.pow(1.55, p.pow - 1)),
  spd: (p) => Math.round(10 * Math.pow(1.5, p.spd - 1)),
  inc: (p) => Math.round(25 * Math.pow(1.65, p.inc - 1)),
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

export const reward = (p: Progress, item: ItemDef) => Math.round(item.val * incomeMul(p));

// Items the press can finish quickly enough; new ones come first most of the time.
export function eligible(p: Progress) {
  const pw = power(p);
  return ITEMS.filter((o) => o.hp / pw <= MAX_SECONDS_PER_ITEM);
}
export function pickNext(p: Progress, prevId?: string, rnd: () => number = Math.random): ItemDef {
  const ok = eligible(p);
  const fresh = ok.filter((o) => !p.found.has(o.id));
  if (fresh.length && rnd() < 0.6) return fresh[0];
  const top = ok.slice(-4).filter((o) => o.id !== prevId);
  const pool = top.length ? top : ok;
  return pool[Math.floor(rnd() * pool.length)];
}

export const newProgress = (): Progress => ({ money: 0, pow: 1, spd: 1, inc: 1, found: new Set() });

export function serialize(p: Progress): string {
  return JSON.stringify({ money: p.money, pow: p.pow, spd: p.spd, inc: p.inc, found: [...p.found] });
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
    if (Array.isArray(d.found)) for (const id of d.found) if (ITEMS.some((o) => o.id === id)) p.found.add(id);
  } catch {
    /* corrupted save: start fresh */
  }
  return p;
}
