import { describe, expect, it } from "vitest";
import {
  CRATE, CRATE_GATE_SHARE, CRATE_HOURS_MAX, DAILY, DAILY_EVERY, ITEMS, MAX_STARS, PER_ZONE, SPD_MAX, STAR_AT, START_OPEN, ZONES,
  arrivalGap, buy, canBuy, canOpenNext, collectAway, cost, countOf, crateGold, cycleSeconds, dailyFor, dateKey, deserialize, foundKey,
  itemStars, itemValue, newProgress, nextArrival, nextPrice, nextSpawn, openNext, recordBreak, resists, reward, serialize, zoneCleared,
  zoneItems, zoneStars, type Progress, type Spawn,
} from "./economy";
import { clearBonus } from "./adrules";
import { BUILDERS } from "./items";

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const world = (def: (typeof ITEMS)[number], cycle = 0): Spawn => ({ def, cycle, value: itemValue(def, cycle), kind: "world" });
/** Everything in the zone has arrived and been crushed `times` times (the finale too unless boss = false). */
const findAll = (p: Progress, z: number, boss = true, times = 1) => {
  for (const o of zoneItems(z)) if (boss || !o.boss) { p.found.add(foundKey(p.cycle, o.id)); p.counts[foundKey(p.cycle, o.id)] = times; }
  p.open = PER_ZONE;
};
const day = new Date(2026, 0, 1);
const noDaily = (p: Progress) => { p.daily = dateKey(day); return p; };

describe("items", () => {
  it("has zones of 10 with one finale at the end of each", () => {
    expect(ITEMS.length).toBe(ZONES * PER_ZONE);
    for (let z = 0; z < ZONES; z++) {
      const zone = zoneItems(z);
      expect(zone.length).toBe(PER_ZONE);
      expect(zone.filter((o) => o.boss).length).toBe(1);
      expect(zone[PER_ZONE - 1].boss).toBe(true);
    }
  });
  it("has unique ids and a 3D model for every item", () => {
    const all = [...ITEMS, ...DAILY, CRATE];
    expect(new Set(all.map((o) => o.id)).size).toBe(all.length);
    for (const o of all) expect(typeof BUILDERS[o.id], o.id).toBe("function");
  });
  it("soft food never resists the press (ASMR first)", () => {
    for (const id of ["pudding", "marshmallow", "mochi", "jelly", "butter"]) {
      const o = ITEMS.find((x) => x.id === id)!;
      expect(resists(o), id).toBe(false);
      expect(o.time, id).toBeLessThanOrEqual(1.5);
    }
  });
  it("things that resist have a tension sound; brittle piles crunch down instead of holding", () => {
    for (const o of [...ITEMS, ...DAILY]) if (resists(o)) expect(o.strain, o.id).toBeTruthy();
    for (const id of ["chips", "cookie", "macaron"]) expect(resists(ITEMS.find((o) => o.id === id)!), id).toBe(false);
    expect(ITEMS.find((o) => o.id === "rupert")!.hits).toBeGreaterThanOrEqual(3); // survives full presses before it breaks
  });
  it("later items pay more, and the next world continues the same curve", () => {
    const plain = ITEMS.filter((o) => !o.boss);
    for (let i = 1; i < plain.length; i++) expect(itemValue(plain[i], 0)).toBeGreaterThanOrEqual(itemValue(plain[i - 1], 0));
    expect(itemValue(ITEMS[0], 1)).toBeGreaterThan(itemValue(ITEMS[ITEMS.length - 2], 0));
  });
});

describe("arrivals", () => {
  it("a zone starts with three items; the rest arrive one by one and go straight onto the plate", () => {
    const p = noDaily(newProgress()), zone = zoneItems(0);
    expect(p.open).toBe(START_OPEN);
    expect(nextSpawn(p, undefined, day).def.id).toBe("pudding");
    const seen: string[] = [];
    let prev: string | undefined, arrivals = 0;
    for (let i = 0; i < 400 && !zoneCleared(p); i++) {
      const s = nextSpawn(p, prev, day, () => 0.5); prev = s.def.id;
      if (!seen.includes(s.def.id)) seen.push(s.def.id);
      expect(zone.indexOf(s.def), s.def.id).toBeLessThan(p.open); // nothing shows up before it has arrived
      if (recordBreak(p, s, day).arrived) arrivals++;
    }
    expect(arrivals).toBe(PER_ZONE - START_OPEN);
    expect(seen).toEqual(zone.map((o) => o.id));      // in order, the finale last
    expect(nextArrival(p)).toBe(null);
  });
  it("later zones space their arrivals further apart, up to a cap", () => {
    expect(arrivalGap(0)).toBe(2);
    expect(arrivalGap(10)).toBeGreaterThan(arrivalGap(1));
    expect(arrivalGap(ZONES - 1)).toBeLessThanOrEqual(30);
    expect(arrivalGap(0, 1)).toBe(30); // later worlds do not start short again
  });
});

describe("progression", () => {
  it("crushing the finale clears the zone; gold opens the next one, which starts with three items again", () => {
    const p = newProgress(); findAll(p, 0, false);
    const boss = zoneItems(0)[PER_ZONE - 1];
    expect(zoneCleared(p)).toBe(false);
    expect(recordBreak(p, world(boss)).cleared).toBe(true);
    expect(recordBreak(p, world(boss)).cleared).toBe(false); // once only
    expect(canOpenNext(p)).toBe(false);
    p.money = nextPrice(p);
    expect(openNext(p)).toEqual({ zone: 1, newCycle: false });
    expect(p.money).toBe(0);
    expect(p.open).toBe(START_OPEN);
    expect(zoneCleared(p)).toBe(false);
  });
  it("after the last zone the world repeats and never ends", () => {
    const p = newProgress(); p.zone = ZONES - 1; findAll(p, ZONES - 1); p.money = nextPrice(p);
    expect(openNext(p)).toEqual({ zone: 0, newCycle: true });
    expect(p.cycle).toBe(1);
    expect(nextSpawn(p).cycle).toBe(1);
    expect(nextPrice(p)).toBeGreaterThan(nextPrice({ ...p, cycle: 0, zone: ZONES - 1 }));
  });
  it("buys an upgrade only with enough gold", () => {
    const p = newProgress();
    expect(buy(p, "inc")).toBe(false);
    p.money = cost.inc(p);
    expect(buy(p, "inc")).toBe(true);
    expect(p.inc).toBe(2);
  });
  it("every Speed level takes the same slice of time off, to the last one", () => {
    const at = (spd: number) => { const p = newProgress(); p.spd = spd; return cycleSeconds(p, 1); };
    const first = at(1) - at(2), last = at(SPD_MAX - 1) - at(SPD_MAX);
    expect(last / first).toBeGreaterThan(0.9);
    expect(at(SPD_MAX) / at(1)).toBeLessThan(0.65); // a maxed machine gets through at least 1.5x the items
    expect(at(SPD_MAX)).toBeGreaterThan(1.5);        // but never faster than the crush itself
  });
});

describe("stars", () => {
  it("an item earns its stars at 1, 5 and 15 crushes, pays more with each, and the save keeps the count", () => {
    const p = newProgress(), def = ITEMS[0], s = world(def);
    const earned: number[] = [], pay: number[] = [];
    for (let i = 1; i <= 16; i++) { if (recordBreak(p, s).star) { earned.push(i); pay.push(reward(p, s)); } }
    expect(earned).toEqual(STAR_AT);
    expect(pay).toEqual([s.value, s.value * 2, s.value * 3]); // two stars pay double, three pay triple
    expect(itemStars(p, def)).toBe(MAX_STARS);
    expect(zoneStars(p, 0)).toBe(MAX_STARS);
    expect(countOf(deserialize(serialize(p)), def)).toBe(16);
    expect(countOf(deserialize('{"found":["0:pudding"]}'), def)).toBe(1); // old saves: found means crushed once
  });
  it("guests from earlier zones drop by and are paid at the current zone's rate", () => {
    const p = noDaily(newProgress()); p.zone = 3; findAll(p, 3);
    const s = nextSpawn(p, undefined, day, seq(0.1, 0.2, 0.3)); // 0.1 < guest share
    expect(s.def.zone).toBeLessThan(3);
    const slot = zoneItems(s.def.zone).indexOf(s.def);
    expect(s.value).toBe(itemValue(zoneItems(3)[slot], 0));
    expect(s.value).toBeGreaterThan(itemValue(s.def, 0));
  });
});

describe("surprises", () => {
  it("a well-known item sometimes comes as a row of three and pays three times; new items and finales never do", () => {
    const p = noDaily(newProgress()); findAll(p, 0, true, 5);
    const triple = nextSpawn(p, undefined, day, seq(0.3, 0.4, 0.01)); // two picks (no guests in the first zone), then under the triple share
    expect(triple.count).toBe(3);
    expect(triple.value).toBe(itemValue(triple.def, 0) * 3);
    expect(triple.def.boss).toBeFalsy();
    const q = noDaily(newProgress());
    for (let i = 0; i < 30; i++) { const s = nextSpawn(q, undefined, day, () => 0.01); if (countOf(q, s.def) < 2) expect(s.count ?? 1).toBe(1); recordBreak(q, s, day); }
  });
});

describe("reasons to come back", () => {
  it("delivery boxes: 1 per hour away, capped", () => {
    const p = newProgress();
    expect(collectAway(p, 1_000)).toBe(0); // first visit just starts the clock
    expect(collectAway(p, 1_000 + 3 * 3_600_000)).toBe(3);
    expect(collectAway(p, 1_000 + 30 * 3_600_000)).toBe(CRATE_HOURS_MAX - 3);
    expect(p.crates).toBe(CRATE_HOURS_MAX);
  });
  it("boxes come first and are worth a slice of the next gate in every zone", () => {
    const p = newProgress(); p.crates = 2;
    expect(nextSpawn(p).kind).toBe("crate");
    expect(p.crates).toBe(1);
    expect(crateGold(p, seq(0.01, 0.5)).jackpot).toBe(true);
    for (const z of [0, 10, ZONES - 1]) {
      p.zone = z;
      const share = crateGold(p, seq(0.5, 0.5)).gold / nextPrice(p);
      if (z > 0) expect(share).toBeCloseTo(CRATE_GATE_SHARE, 2);
      expect(share).toBeGreaterThan(0);
    }
  });
  it("the daily item appears every few spawns until crushed today", () => {
    const p = newProgress(), today = new Date(2026, 10, 27);
    let daily = 0;
    for (let i = 0; i < DAILY_EVERY * 2; i++) if (nextSpawn(p, undefined, today, () => 0.9).kind === "daily") daily++;
    expect(daily).toBe(2);
    p.daily = dateKey(today);
    for (let i = 0; i < DAILY_EVERY * 2; i++) expect(nextSpawn(p, undefined, today, () => 0.9).kind).not.toBe("daily");
    expect(dailyFor("2026-11-27").id).toBe(dailyFor("2026-11-27").id);
  });
});

describe("save", () => {
  it("round-trips, and old saves keep what still exists", () => {
    const p = newProgress();
    p.money = 42; p.found.add(foundKey(1, "duck")); p.zone = 2; p.crates = 3; p.open = 7; p.arrive = 1;
    const back = deserialize(serialize(p));
    expect(back.money).toBe(42);
    expect(back.found.has("1:duck")).toBe(true);
    expect(back.zone).toBe(2);
    expect(back.crates).toBe(3);
    expect(back.open).toBe(7);
    expect(back.arrive).toBe(1);
    const old = deserialize('{"money":5,"pow":30,"found":["duck","0:gpeach","nope"]}');
    expect([...old.found]).toEqual(["0:duck"]);
    expect(old.open).toBe(9); // the duck is the ninth item of its zone: a save from before arrivals keeps it
    expect(deserialize("not json").money).toBe(0);
  });
});

// A player who never watches an ad, buys the cheaper upgrade when it is a fifth of the gold in hand, and opens
// the next zone as soon as it can be opened. If these numbers drift, the pacing has been broken.
describe("pacing", () => {
  it("the first world lasts hours, starts quickly, and no zone drags", () => {
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const p = noDaily(newProgress());
    let t = 0, n = 0, prev: string | undefined, zoneStart = 0;
    const minutes: number[] = [], spdAtZone: number[] = [];
    while (p.cycle === 0 && n < 200000) {
      const s = nextSpawn(p, prev, day, rnd); prev = s.def.id;
      t += cycleSeconds(p, s.def.time * (s.def.hits ?? 1)); n++;
      p.money += reward(p, s);
      if (recordBreak(p, s, day).cleared) p.money += clearBonus(nextPrice(p));
      for (let k = 0; k < 40; k++) {
        const key = cost.inc(p) <= cost.spd(p) || !canBuy(p, "spd") ? "inc" : "spd";
        if (canBuy(p, key) && cost[key](p) < p.money * 0.2) buy(p, key); else break;
      }
      if (canOpenNext(p)) { minutes.push((t - zoneStart) / 60); spdAtZone.push(p.spd); zoneStart = t; openNext(p); }
    }
    const hours = t / 3600;
    console.log(`pacing: ${hours.toFixed(2)} h, ${n} crushes, ${(n / ITEMS.length).toFixed(1)} per item; minutes per zone: ${minutes.map((m) => m.toFixed(1)).join(" ")}; speed by zone: ${spdAtZone.join(" ")}`);
    expect(minutes.length).toBe(ZONES);
    expect(minutes[0]).toBeLessThan(2.5);                 // the first zone hooks
    expect(Math.max(...minutes)).toBeLessThan(25);        // no zone drags
    expect(hours).toBeGreaterThan(3.5);
    expect(hours).toBeLessThan(6);
    expect(spdAtZone[Math.floor(ZONES / 2)]).toBeLessThan(SPD_MAX); // Speed is still something to buy halfway through
  });
});
