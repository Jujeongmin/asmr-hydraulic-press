// Level-design telemetry: plays the first worlds with the same bot as the pacing test and prints, per zone, what
// the player goes through: how long, how often something new happens, what holds the zone back, what there is
// to buy. Use: npx vite-node tools/qa/leveldesign.ts      (AS_JSON=1 for JSON)
import {
  ITEMS, PER_ZONE, SPD_MAX, ZONES, arrivalGap, buy, canBuy, canOpenNext, cost, cycleSeconds, dateKey, incomeMul, isFound, itemStars,
  newProgress, nextPrice, nextSpawn, openNext, recordBreak, reward, zoneCleared, zoneItems, zoneStars, type Progress,
} from "../../src/economy";
import { clearBonus } from "../../src/adrules";
import { readFileSync } from "node:fs";

// zone names read as text: i18n.ts itself needs a browser
const NAMES: string[] = JSON.parse("[" + readFileSync("src/i18n.ts", "utf8").split("zones: [")[1].split("]")[0] + "]");

const day = new Date(2026, 0, 1);
type Row = Record<string, number | string>;

export function play(worlds = 1, opts: { buySpd?: boolean; buyInc?: boolean } = {}) {
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const p: Progress = newProgress(); p.daily = dateKey(day);
  const rows: Row[] = [];
  let t = 0, n = 0, prev: string | undefined;
  let z = { start: 0, n: 0, crush: 0, events: [0] as number[], allFound: -1, finale: -1, bought: 0, guests: 0, gold: 0 };
  while (p.cycle < worlds && n < 2_000_000) {
    const s = nextSpawn(p, prev, day, rnd); prev = s.def.id;
    const crush = s.def.time * (s.def.hits ?? 1);
    t += cycleSeconds(p, crush); n++; z.n++; z.crush += crush;
    if (s.def.zone !== p.zone) z.guests++;
    const g = reward(p, s); p.money += g; z.gold += g;
    const r = recordBreak(p, s, day);
    if (r.firstTime || r.star || r.arrived) z.events.push(t);           // something new on screen
    if (r.cleared) { p.money += clearBonus(nextPrice(p)); z.finale = t; }
    if (z.allFound < 0 && zoneItems(p.zone).every((o) => isFound(p, o))) z.allFound = t;
    for (let k = 0; k < 40; k++) {
      const key = (opts.buySpd === false || cost.inc(p) <= cost.spd(p) || !canBuy(p, "spd")) && opts.buyInc !== false ? "inc" : "spd";
      if (canBuy(p, key) && cost[key](p) < p.money * 0.2) { buy(p, key); z.bought++; z.events.push(t); } else break;
    }
    if (canOpenNext(p)) {
      const gaps = z.events.concat(t).map((e, i, a) => (i ? e - a[i - 1] : 0)).slice(1).sort((a, b) => a - b);
      const items = zoneItems(p.zone), mats = (m: string) => items.filter((o) => o.mat === m).length, boss = items.find((o) => o.boss)!;
      rows.push({
        world: p.cycle + 1, zone: p.zone + 1, name: NAMES[p.zone], min: +((t - z.start) / 60).toFixed(1), crushes: z.n,
        secPerCrush: +((t - z.start) / z.n).toFixed(2), itemSec: +(z.crush / z.n).toFixed(2), arrivalGap: arrivalGap(p.zone, p.cycle),
        medianGapS: Math.round(gaps[gaps.length >> 1] ?? 0), longestGapS: Math.round(gaps[gaps.length - 1] ?? 0),
        waitForGoldS: Math.round(Math.max(0, t - Math.max(z.finale, z.start))), stars: zoneStars(p, p.zone), threeStar: items.filter((o) => itemStars(p, o) === 3).length,
        guestsPct: Math.round((100 * z.guests) / z.n), upgrades: z.bought, spd: p.spd, inc: p.inc, incomeX: +incomeMul(p).toFixed(2),
        gate: nextPrice(p), goldPerMin: Math.round(z.gold / ((t - z.start) / 60)),
        soft: mats("soft"), liquid: mats("liquid"), hard: mats("hard"), metal: mats("metal"), finale: boss.id, finaleSec: boss.time * (boss.hits ?? 1),
      });
      openNext(p);
      z = { start: t, n: 0, crush: 0, events: [t], allFound: -1, finale: -1, bought: 0, guests: 0, gold: 0 };
    }
  }
  return { hours: t / 3600, crushes: n, rows };
}

{
  const a = play(2);
  if (process.env.AS_JSON) console.log(JSON.stringify(a));
  else {
    const cols = ["world", "zone", "name", "min", "crushes", "secPerCrush", "itemSec", "arrivalGap", "medianGapS", "longestGapS", "waitForGoldS", "stars", "threeStar", "guestsPct", "upgrades", "spd", "inc", "gate", "goldPerMin", "soft", "liquid", "hard", "metal", "finale", "finaleSec"];
    console.log(cols.join("\t"));
    for (const r of a.rows) console.log(cols.map((c) => r[c]).join("\t"));
    const w1 = a.rows.filter((r) => r.world === 1), w2 = a.rows.filter((r) => r.world === 2);
    const sum = (rs: Row[]) => (rs.reduce((x, r) => x + (r.min as number), 0) / 60).toFixed(2);
    console.log(`world 1: ${sum(w1)} h; world 2: ${sum(w2)} h; never buying Speed: ${play(1, { buySpd: false }).hours.toFixed(2)} h; never buying Gold: ${play(1, { buyInc: false }).hours.toFixed(2)} h`);
  }
}
