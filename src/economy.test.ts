import { describe, expect, it } from "vitest";
import {
  CRATE, CRATE_HOURS_MAX, DAILY, DAILY_EVERY, ITEMS, PER_ZONE, ZONES, buy, canOpenNext, collectAway, cost, crateGold, dailyFor, dateKey,
  cycleSeconds, deserialize, foundKey, itemValue, SPD_MAX, newProgress, nextPrice, nextSpawn, openNext, recordBreak, resists, serialize, zoneCleared, zoneItems,
  type Progress,
} from "./economy";
import { BUILDERS } from "./items";

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const findAll = (p: Progress, z: number, boss = true) => { for (const o of zoneItems(z)) if (boss || !o.boss) p.found.add(foundKey(p.cycle, o.id)); };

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
  it("things that resist have a tension sound, and only the toughest take long", () => {
    for (const o of [...ITEMS, ...DAILY]) if (resists(o)) expect(o.strain, o.id).toBeTruthy();
    for (const id of ["chips", "cookie", "macaron"]) expect(resists(ITEMS.find((o) => o.id === id)!), id).toBe(false); // they crunch down, they do not hold
    expect(ITEMS.find((o) => o.id === "rupert")!.hits).toBeGreaterThanOrEqual(3); // survives full presses before it breaks
  });
  it("later items pay more, and the next world continues the same curve", () => {
    const plain = ITEMS.filter((o) => !o.boss);
    for (let i = 1; i < plain.length; i++) expect(itemValue(plain[i], 0)).toBeGreaterThanOrEqual(itemValue(plain[i - 1], 0));
    expect(itemValue(ITEMS[0], 1)).toBeGreaterThan(itemValue(ITEMS[ITEMS.length - 2], 0));
  });
});

describe("progression", () => {
  it("a new player starts with the first item", () => {
    expect(nextSpawn(newProgress()).def.id).toBe("pudding");
  });
  it("the finale waits until the other nine are found", () => {
    const day = new Date(2026, 0, 1);
    const p = newProgress(); p.found.add(foundKey(0, "pudding")); p.daily = dateKey(day);
    for (let i = 0; i < 40; i++) expect(nextSpawn(p, undefined, day, () => 0.1).def.boss).toBeFalsy();
    findAll(p, 0, false);
    expect(nextSpawn(p, undefined, day, () => 0.1).def.id).toBe("gsquishy");
  });
  it("crushing the finale clears the zone; gold opens the next one", () => {
    const p = newProgress(); findAll(p, 0, false);
    const boss = zoneItems(0)[PER_ZONE - 1];
    expect(zoneCleared(p)).toBe(false);
    expect(recordBreak(p, { def: boss, cycle: 0, value: 1, kind: "world" }).cleared).toBe(true);
    expect(zoneCleared(p)).toBe(true);
    expect(canOpenNext(p)).toBe(false);
    p.money = nextPrice(p);
    expect(openNext(p)).toEqual({ zone: 1, newCycle: false });
    expect(p.money).toBe(0);
    expect(zoneCleared(p)).toBe(false);
  });
  it("after the last zone the world repeats and never ends", () => {
    const p = newProgress(); p.zone = ZONES - 1; findAll(p, ZONES - 1); p.money = nextPrice(p);
    expect(openNext(p)).toEqual({ zone: 0, newCycle: true });
    expect(p.cycle).toBe(1);
    expect(nextSpawn(p).cycle).toBe(1);
  });
  it("the Speed upgrade is worth buying: a maxed machine gets through items much faster", () => {
    const slow = newProgress(), fast = newProgress(); fast.spd = SPD_MAX;
    expect(cycleSeconds(fast, 1) / cycleSeconds(slow, 1)).toBeLessThan(0.65);       // a 1 second crush: at least 1.5x the items
    expect(cycleSeconds(fast, 1)).toBeGreaterThan(1 + 0.5);                          // but never faster than the crush itself
    const step = newProgress(); step.spd = 2;
    expect(cycleSeconds(step, 1)).toBeLessThan(cycleSeconds(slow, 1));               // every level is felt
  });
  it("buys an upgrade only with enough gold", () => {
    const p = newProgress();
    expect(buy(p, "inc")).toBe(false);
    p.money = cost.inc(p);
    expect(buy(p, "inc")).toBe(true);
    expect(p.inc).toBe(2);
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
  it("boxes come first and hold gold", () => {
    const p = newProgress(); p.crates = 2;
    expect(nextSpawn(p).kind).toBe("crate");
    expect(p.crates).toBe(1);
    expect(crateGold(p, seq(0.5, 0.5)).gold).toBeGreaterThan(0);
    expect(crateGold(p, seq(0.01, 0.5)).jackpot).toBe(true);
  });
  it("the daily item appears every few spawns until crushed today", () => {
    const p = newProgress(), day = new Date(2026, 10, 27);
    let daily = 0;
    for (let i = 0; i < DAILY_EVERY * 2; i++) if (nextSpawn(p, undefined, day, () => 0.9).kind === "daily") daily++;
    expect(daily).toBe(2);
    p.daily = dateKey(day);
    for (let i = 0; i < DAILY_EVERY * 2; i++) expect(nextSpawn(p, undefined, day, () => 0.9).kind).not.toBe("daily");
    expect(dailyFor("2026-11-27").id).toBe(dailyFor("2026-11-27").id);
  });
});

describe("save", () => {
  it("round-trips, and old saves keep what still exists", () => {
    const p = newProgress();
    p.money = 42; p.found.add(foundKey(1, "duck")); p.zone = 2; p.crates = 3;
    const back = deserialize(serialize(p));
    expect(back.money).toBe(42);
    expect(back.found.has("1:duck")).toBe(true);
    expect(back.zone).toBe(2);
    expect(back.crates).toBe(3);
    const old = deserialize('{"money":5,"pow":30,"found":["duck","0:gpeach","nope"]}');
    expect([...old.found]).toEqual(["0:duck"]);
    expect(deserialize("not json").money).toBe(0);
  });
});
