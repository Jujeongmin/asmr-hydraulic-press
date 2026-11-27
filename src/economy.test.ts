import { describe, expect, it } from "vitest";
import {
  CRATE_HOURS_MAX, DAILY_EVERY, ITEMS, PER_ZONE, ZONES, buy, collectAway, cost, crateGold, dailyFor, dateKey,
  deserialize, eligible, foundKey, itemHp, newProgress, nextSpawn, recordBreak, serialize, type Progress,
} from "./economy";

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe("items", () => {
  it("has 5 zones of 10 with one boss at the end of each", () => {
    expect(ITEMS.length).toBe(ZONES * PER_ZONE);
    for (let z = 0; z < ZONES; z++) {
      const zone = ITEMS.filter((o) => o.zone === z);
      expect(zone.length).toBe(PER_ZONE);
      expect(zone.filter((o) => o.boss).length).toBe(1);
      expect(zone[PER_ZONE - 1].boss).toBe(true);
    }
  });
  it("only gets tougher down the list (real-world crush order)", () => {
    for (let i = 1; i < ITEMS.length; i++) expect(ITEMS[i].kg).toBeGreaterThan(ITEMS[i - 1].kg);
  });
  it("rubber duck is weaker than a glass strawberry", () => {
    const d = ITEMS.find((o) => o.id === "duck")!, b = ITEMS.find((o) => o.id === "gstrawberry")!;
    expect(itemHp(d, 0)).toBeLessThan(itemHp(b, 0));
  });
  it("the next material world continues the same curve (never ends)", () => {
    const last = ITEMS[ITEMS.length - 1], first = ITEMS[0];
    expect(itemHp(first, 1)).toBeGreaterThan(itemHp(last, 0));
  });
});

describe("progression", () => {
  it("a new player starts in zone 0 with only quick items", () => {
    const ids = eligible(newProgress()).map((o) => o.id);
    expect(ids).toContain("pudding");
    expect(ids.every((id) => ITEMS.find((o) => o.id === id)!.zone === 0)).toBe(true);
  });
  it("the boss waits until the other 9 items in its zone are found", () => {
    const p = newProgress(); p.pow = 60;
    expect(eligible(p).some((o) => o.id === "gsquishy")).toBe(false);
    for (const o of ITEMS.filter((x) => x.zone === 0 && !x.boss)) p.found.add(foundKey(0, o.id));
    expect(eligible(p).some((o) => o.id === "gsquishy")).toBe(true);
  });
  it("beating a boss opens the next zone, the last boss opens a new material world", () => {
    const p = newProgress();
    const melon = ITEMS.find((o) => o.id === "gsquishy")!;
    expect(recordBreak(p, { def: melon, cycle: 0, hp: 1, value: 1, kind: "world" }).zoneOpened).toBe(1);
    p.zone = 4;
    const bh = ITEMS.find((o) => o.id === "diamond")!;
    const r = recordBreak(p, { def: bh, cycle: 0, hp: 1, value: 1, kind: "world" });
    expect(r.newCycle).toBe(true);
    expect(p.cycle).toBe(1);
    expect(p.zone).toBe(0);
  });
  it("buys an upgrade only with enough gold", () => {
    const p = newProgress();
    expect(buy(p, "pow")).toBe(false);
    p.money = cost.pow(p);
    expect(buy(p, "pow")).toBe(true);
    expect(p.pow).toBe(2);
  });
});

describe("return hooks", () => {
  it("delivery boxes: 1 per hour away, capped", () => {
    const p = newProgress();
    expect(collectAway(p, 1_000)).toBe(0); // first visit just starts the clock
    expect(collectAway(p, 1_000 + 3 * 3_600_000)).toBe(3);
    expect(collectAway(p, 1_000 + 30 * 3_600_000)).toBe(CRATE_HOURS_MAX - 3);
    expect(p.crates).toBe(CRATE_HOURS_MAX);
  });
  it("boxes come before other items and hold gold", () => {
    const p = newProgress(); p.crates = 2;
    expect(nextSpawn(p).kind).toBe("crate");
    expect(p.crates).toBe(1);
    expect(crateGold(p, seq(0.5, 0.5)).gold).toBeGreaterThan(0);
    expect(crateGold(p, seq(0.01, 0.5)).jackpot).toBe(true);
  });
  it("the daily item appears every few spawns until crushed today", () => {
    const p: Progress = newProgress();
    const day = new Date(2026, 10, 27);
    let daily = 0;
    for (let i = 0; i < DAILY_EVERY * 2; i++) if (nextSpawn(p, undefined, day, () => 0.9).kind === "daily") daily++;
    expect(daily).toBe(2);
    p.daily = dateKey(day);
    for (let i = 0; i < DAILY_EVERY * 2; i++) expect(nextSpawn(p, undefined, day, () => 0.9).kind).not.toBe("daily");
    expect(dailyFor("2026-11-27").id).toBe(dailyFor("2026-11-27").id);
  });
});

describe("save", () => {
  it("round-trips and migrates old saves", () => {
    const p = newProgress();
    p.money = 42; p.found.add(foundKey(1, "duck")); p.zone = 2; p.crates = 3;
    const back = deserialize(serialize(p));
    expect(back.money).toBe(42);
    expect(back.found.has("1:duck")).toBe(true);
    expect(back.zone).toBe(2);
    expect(back.crates).toBe(3);
    const old = deserialize('{"money":5,"found":["duck","nope"]}');
    expect(old.found.has("0:duck")).toBe(true);
    expect(old.found.size).toBe(1);
    expect(deserialize("not json").money).toBe(0);
  });
});
