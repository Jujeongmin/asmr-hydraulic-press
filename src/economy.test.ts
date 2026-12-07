import { describe, expect, it, vi } from "vitest";
import {
  progressRank, zoneCrushes,
  CHEST, CHEST_GATE_SHARE, GAP_MAX, WORLDS, endsWorld, roundScale, startsWorld, worldOf, PRESS_TIERS, pressParts, crushTime, FEVER_SECONDS, tickFever, FEVER_FILL, SURPRISE_COINS, drainFever, feverLevel, inFever, rollSurprise,
  DAILY, DAILY_EVERY, ITEMS, MAX_STARS, PER_ZONE, SPD_EVEN, STAR_AT, START_OPEN, ZONES,
  arrivalGap, buy, canBuy, canOpenNext, cost, countOf, cycleSeconds, dailyFor, dateKey, deserialize, foundKey,
  itemStars, itemValue, newProgress, nextArrival, nextPrice, nextSpawn, openNext, recordBreak, resists, reward, serialize, zoneCleared,
  zoneItems, zoneStars, type Progress, type Spawn,
} from "./economy";
import { clearBonus } from "./adrules";
import { BUILDERS } from "./items";
import { short } from "./i18n";
vi.mock("./platform", () => ({ storage: { get: () => null, set: () => {} } })); // i18n reads the saved language; no browser here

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
    const all = [...ITEMS, ...DAILY, CHEST];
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
    expect(ITEMS.find((o) => o.id === "rupert")!.hits).toBe(2); // survives one full press, breaks on the second (owner, 2026-11-30)
  });
  it("later items pay more, and the next world continues the same curve", () => {
    const plain = ITEMS.filter((o) => !o.boss);
    for (let i = 1; i < plain.length; i++) expect(itemValue(plain[i], 0)).toBeGreaterThanOrEqual(itemValue(plain[i - 1], 0));
    expect(itemValue(ITEMS[0], 1)).toBeGreaterThan(itemValue(ITEMS[ITEMS.length - 2], 0));
  });
});

describe("arrivals", () => {
  it("all ten items are there at once: each comes once in random order, the finale last; then the Next bar decides", () => {
    const p = noDaily(newProgress()), zone = zoneItems(0);
    let seed = 3; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const first: string[] = [];
    let prev: string | undefined;
    for (let i = 0; i < PER_ZONE; i++) { const s = nextSpawn(p, prev, day, rnd); prev = s.def.id; first.push(s.def.id); recordBreak(p, s, day); }
    expect([...first].sort()).toEqual(zone.map((o) => o.id).sort()); // every item once before any repeat
    expect(first[PER_ZONE - 1]).toBe(zone.find((o) => o.boss)!.id);  // the finale last
    expect(first.slice(0, 3)).not.toEqual(zone.slice(0, 3).map((o) => o.id)); // not in catalogue order
    // the finale is crushed but the bar is not full yet: the zone is not done; crushing on fills it
    let n = PER_ZONE;
    while (!zoneCleared(p) && n < 2000) { const s = nextSpawn(p, prev, day, rnd); prev = s.def.id; recordBreak(p, s, day); n++; }
    expect(zoneCleared(p)).toBe(true);
    expect(p.open).toBe(PER_ZONE);
    expect(n).toBeGreaterThanOrEqual(zoneCrushes(0) - PER_ZONE);
  });
  it("later zones space their arrivals further apart, up to a cap", () => {
    expect(arrivalGap(0)).toBe(2);
    expect(arrivalGap(10)).toBeGreaterThan(arrivalGap(1));
    expect(arrivalGap(ZONES - 1)).toBeLessThanOrEqual(GAP_MAX);
    expect(arrivalGap(0, 1)).toBe(GAP_MAX); // replay rounds do not start short again
  });
  it("inside a zone the fourth item comes quickly, the finale takes longest, and no arrival waits more than GAP_MAX crushes", () => {
    const opens = [3, 4, 5, 6, 7, 8, 9];
    expect(opens.map((open) => arrivalGap(0, 0, open))).toEqual([2, 2, 2, 2, 2, 2, 2]); // the very first zone is as it always was
    for (const [z, c] of [[1, 0], [9, 0], [20, 0], [29, 0], [ZONES - 1, 0], [0, 1], [ZONES - 1, 1]]) {
      const gaps = opens.map((open) => arrivalGap(z, c, open));
      for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThanOrEqual(gaps[i - 1]);
      expect(gaps[0]).toBeGreaterThanOrEqual(2);
      expect(gaps[0]).toBeLessThanOrEqual(Math.ceil(arrivalGap(z, c) / 2));  // a new zone does not sit on its first three items
      expect(Math.max(...gaps)).toBeLessThanOrEqual(GAP_MAX);                 // nothing waits longer than the cap
      expect(gaps.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(7 * arrivalGap(z, c) + 3); // and the zone is no longer than its average says
    }
    const p = noDaily(newProgress()); p.zone = 29; // the bar and the count follow the gap of the arrival that is next
    for (let i = 0; i < arrivalGap(29, 0, START_OPEN) - 1; i++) expect(recordBreak(p, world(zoneItems(29)[0]), day).arrived).toBe(null);
    expect(recordBreak(p, world(zoneItems(29)[0]), day).arrived).toBe(zoneItems(29)[START_OPEN]);
    expect(p.arrive).toBe(0);
    const saved = deserialize(JSON.stringify({ zone: 30, open: 3, arrive: 29 })); // a save made under the old, longer first wait
    expect(saved.arrive).toBe(arrivalGap(30, 0, 3) - 1);
    expect(recordBreak(saved, world(zoneItems(30)[0]), day).arrived).toBe(zoneItems(30)[3]);
  });
  it("a treasure chest or the daily special moves the next arrival along like any other crush", () => {
    const p = noDaily(newProgress()); p.chest = 2;
    const box: Spawn = { def: CHEST, cycle: 0, value: 10, kind: "chest" };
    expect(recordBreak(p, box, day).arrived).toBe(null);
    expect(recordBreak(p, box, day).arrived).toBe(zoneItems(0)[START_OPEN]); // zone 1: every second crush
    expect(p.open).toBe(START_OPEN + 1);
    expect(p.chest).toBe(0);
    expect(countOf(p, CHEST)).toBe(0); // a chest is not collected and earns no stars
    const special: Spawn = { def: DAILY[0], cycle: 0, value: 10, kind: "daily" };
    recordBreak(p, special, day);
    expect(p.arrive).toBe(1);
    expect(p.daily).toBe(dateKey(day));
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
  it("the first gate costs less than the first zone pays, so the first new zone never waits for gold", () => {
    const first = zoneItems(0).reduce((n, o) => n + itemValue(o, 0), 0); // every item of the zone crushed once
    expect(nextPrice(newProgress())).toBeLessThan(first);
    const p = newProgress(); p.zone = 1;
    expect(nextPrice(p)).toBeGreaterThan(nextPrice(newProgress()) * 2); // only the first one is cut
  });
  it("every Speed level costs more than the one before", () => {
    const p = newProgress();
    for (let l = 2; l < SPD_EVEN; l++) { const before = cost.spd(p); p.spd = l; expect(cost.spd(p), `level ${l + 1}`).toBeGreaterThan(before); }
  });
  it("buys an upgrade only with enough gold", () => {
    const p = newProgress();
    expect(buy(p, "inc")).toBe(false);
    p.money = cost.inc(p);
    expect(buy(p, "inc")).toBe(true);
    expect(p.inc).toBe(2);
  });
  it("Speed rises gently and evenly: no level jumps ahead, and the last one still takes time off", () => {
    const at = (spd: number) => { const p = newProgress(); p.spd = spd; return cycleSeconds(p, 1); };
    const first = at(1) - at(2), last = at(SPD_EVEN - 1) - at(SPD_EVEN);
    for (let l = 1; l < SPD_EVEN; l++) expect(at(l + 1), `level ${l + 1}`).toBeLessThan(at(l)); // every level is faster
    expect(first).toBeGreaterThan(0.05);                     // a purchase is still a step you can feel
    expect(at(5) / at(1)).toBeGreaterThan(0.9);              // but the start stays calm (owner, 2026-11-30: too fast early)
    expect(last / first).toBeGreaterThan(0.8);               // every level counts about the same
    expect(last / first).toBeLessThan(1.25);
    expect(at(SPD_EVEN) / at(1)).toBeLessThan(0.65); // a maxed machine gets through at least 1.5x the items
    expect(at(SPD_EVEN)).toBeGreaterThan(1.5);        // but never faster than the crush itself
    // no top level: past 20 every level is still faster, by less each time, and never below crush + half a second
    for (let l = SPD_EVEN; l < SPD_EVEN + 40; l++) expect(at(l + 1), `level ${l + 1}`).toBeLessThan(at(l));
    expect(at(SPD_EVEN) - at(SPD_EVEN + 1)).toBeLessThan(first);
    expect(at(SPD_EVEN + 1) - at(SPD_EVEN + 2)).toBeLessThan(at(SPD_EVEN) - at(SPD_EVEN + 1));
    expect(at(10000)).toBeGreaterThan(1.45);
    { const p = newProgress(); p.spd = SPD_EVEN; const c20 = cost.spd(p); p.spd = SPD_EVEN + 5; expect(cost.spd(p)).toBeGreaterThan(c20); } // and costs more
  });
});

describe("stars", () => {
  it("an item earns its stars at 1, 3 and 8 crushes, pays more with each, and the save keeps the count", () => {
    expect(STAR_AT).toEqual([1, 3, 8]);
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
  it("a pinned item from the book keeps coming, earns its stars and still fills the Next bar", () => {
    const p = noDaily(newProgress()); p.zone = 3; findAll(p, 0); findAll(p, 3); p.open = START_OPEN; p.arrive = 0;
    const pin = zoneItems(0)[1], before = itemStars(p, pin), bar = p.arrive + p.open * 1000;
    for (let i = 0; i < 8; i++) { const s = nextSpawn(p, undefined, day, Math.random, pin); expect(s.def).toBe(pin); recordBreak(p, s, day); }
    expect(itemStars(p, pin)).toBeGreaterThan(before);
    expect(p.arrive + p.open * 1000).toBeGreaterThan(bar);
  });
  it("only the current zone's items come onto the plate: no guests from earlier zones", () => {
    const p = noDaily(newProgress()); p.zone = 3; findAll(p, 3);
    let prev: string | undefined;
    for (let i = 0; i < 300; i++) {
      const s = nextSpawn(p, prev, day); prev = s.def.id;
      if (s.kind === "world") expect(s.def.zone).toBe(3);
    }
  });
});

describe("surprises", () => {
  it("a well-known item sometimes comes as a row of three and pays three times; new items and finales never do", () => {
    const p = noDaily(newProgress()); findAll(p, 0, true, 5);
    const triple = nextSpawn(p, undefined, day, seq(0.3, 0.4, 0.01)); // two picks, then under the triple share
    expect(triple.count).toBe(3);
    expect(triple.value).toBe(itemValue(triple.def, 0) * 3);
    expect(triple.def.boss).toBeFalsy();
    const q = noDaily(newProgress());
    for (let i = 0; i < 30; i++) { const s = nextSpawn(q, undefined, day, () => 0.01); if (countOf(q, s.def) < 2) expect(s.count ?? 1).toBe(1); recordBreak(q, s, day); }
  });
});

describe("reasons to come back", () => {
  it("the daily special pays what clearing a zone pays", () => {
    const p = newProgress(); p.zone = 20; p.spawns = DAILY_EVERY - 1;
    const special = nextSpawn(p, undefined, new Date(2026, 10, 27), () => 0.9);
    expect(special.kind).toBe("daily");
    expect(special.value).toBe(clearBonus(nextPrice(p)));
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
    p.money = 42; p.found.add(foundKey(1, "duck")); p.zone = 2; p.chest = 1; p.open = 7; p.arrive = 1;
    const back = deserialize(serialize(p));
    expect(back.money).toBe(42);
    expect(back.found.has("1:duck")).toBe(true);
    expect(back.zone).toBe(2);
    expect(back.chest).toBe(1);
    expect(back.open).toBe(7);
    expect(back.arrive).toBe(1);
    const old = deserialize('{"money":5,"pow":30,"found":["duck","0:gpeach","nope"]}');
    expect([...old.found]).toEqual(["0:duck"]);
    expect(old.open).toBe(START_OPEN); // a save from before the Next bar starts its bar empty
    expect(deserialize("not json").money).toBe(0);
  });
  it("a save from a game with fewer zones that had moved on to world 2 goes back to the new zones of world 1", () => {
    // the 5-zone build: zones 0..4 cleared, then world 2 opened and one of its items crushed
    const found = ITEMS.filter((o) => o.zone < 5).map((o) => foundKey(0, o.id)).concat(foundKey(1, ITEMS[0].id));
    const old = deserialize(JSON.stringify({ money: 99, zone: 0, cycle: 1, cleared: 6, found, counts: { [foundKey(1, ITEMS[0].id)]: 2 } }));
    expect(old.cycle).toBe(0);
    expect(old.zone).toBe(5); // the first zone it has not cleared
    expect(old.cleared).toBe(5); // so zone 6's finale still pays its clear bonus
    expect(old.open).toBe(START_OPEN);
    expect(old.arrive).toBe(0);
    expect([...old.found].every((k) => k.startsWith("0:"))).toBe(true);
    expect(countOf(old, ITEMS[0])).toBe(3); // world-2 crushes add to world 1
    expect(old.money).toBe(99);
    const boss = zoneItems(5).find((o) => o.boss)!;
    for (let i = 0; old.open < PER_ZONE && i < 2000; i++) recordBreak(old, { def: zoneItems(5).find((o) => o !== boss)!, cycle: 0, value: 1, kind: "world" }); // fill the Next bar
    expect(recordBreak(old, { def: boss, cycle: 0, value: 1, kind: "world" }).cleared).toBe(true);
    // a save of this build in world 2 stays where it is
    const now = newProgress(); now.cycle = 1; now.zone = 3;
    const back = deserialize(serialize(now));
    expect([back.cycle, back.zone]).toEqual([1, 3]);
  });
});

describe("numbers on screen", () => {
  it("never run out of unit letters and stay short, however far a player gets", () => {
    expect([short(9999), short(12345), short(999_960), short(59e33), short(92.1e33 * 1000)]).toEqual(["9,999", "12.3K", "1.0M", "59.0Dc", "92.1aa"]);
    const seen = new Set<string>();
    for (let e = 4; e <= 300; e += 0.25) {
      const s = short(Math.pow(10, e));
      expect(s.length, s).toBeLessThanOrEqual(6);
      expect(s, s).toMatch(/^[\d.,]+[A-Za-z]{0,2}$/);
      seen.add(s.replace(/[\d.,]/g, ""));
    }
    expect(seen.size).toBeGreaterThan(90); // every thousand has its own unit
  });
});

describe("worlds", () => {
  it("40 zones make 4 worlds of 10; replay rounds bring the items bigger, up to a cap", () => {
    expect(WORLDS).toBe(4);
    expect([0, 9, 10, 39].map(worldOf)).toEqual([0, 0, 1, 3]);
    expect([0, 10, 20, 30].every(startsWorld)).toBe(true);
    expect(startsWorld(11)).toBe(false);
    expect([9, 19, 29, 39].every(endsWorld)).toBe(true);
    expect(roundScale(0)).toBe(1);
    expect(roundScale(1)).toBeCloseTo(1.3);
    expect(roundScale(2)).toBeGreaterThan(roundScale(1));
    expect(roundScale(50)).toBe(1.75);
  });
});

describe("surprises and fever", () => {
  const known = (p: Progress) => { findAll(p, 0, true, 2); return p; };
  it("about one item in eight carries a surprise; brand-new arrivals never do", () => {
    const p = known(noDaily(newProgress()));
    let n = 0; for (let i = 0; i < 4000; i++) if (rollSurprise(p)) n++;
    expect(n / 4000).toBeGreaterThan(0.09); expect(n / 4000).toBeLessThan(0.16);
    const q = noDaily(newProgress());
    expect(nextSpawn(q, undefined, day, () => 0.01).surprise).toBeUndefined(); // the pudding, never crushed yet
  });
  it("a coin fountain pays three times", () => {
    const p = known(noDaily(newProgress())), def = zoneItems(0)[0];
    const plain = reward(p, world(def)), rich = reward(p, { ...world(def), surprise: "coins" });
    expect(rich).toBe(plain * SURPRISE_COINS);
  });
  it("a jump moves the Next bar on; a chest comes next and pays a slice of the gate", () => {
    const p = noDaily(newProgress()); p.zone = 10; findAll(p, 10, false); p.open = START_OPEN;
    recordBreak(p, { ...world(zoneItems(10)[0]), surprise: "jump" }, day);
    expect(p.arrive).toBeGreaterThan(1);
    recordBreak(p, { ...world(zoneItems(10)[0]), surprise: "chest" }, day);
    const chest = nextSpawn(p, undefined, day);
    expect(chest.def).toBe(CHEST);
    expect(chest.value).toBe(Math.round(nextPrice(p) * CHEST_GATE_SHARE));
    recordBreak(p, chest, day);
    expect(nextSpawn(p, undefined, day).kind).not.toBe("chest");
  });
  it("every crush fills the gauge; full, every item carries a surprise for a time, however many are crushed", () => {
    const p = known(noDaily(newProgress()));
    let started = 0;
    for (let i = 0; i < FEVER_FILL; i++) if (recordBreak(p, world(zoneItems(0)[0]), day).feverStart) started = i + 1;
    expect(started).toBe(FEVER_FILL);
    expect(inFever(p)).toBe(true);
    for (let i = 0; i < 40; i++) { // mashing: crushes never use the fever up (owner, 2026-11-30)
      const s = nextSpawn(p, undefined, day, () => 0.5);
      expect(s.surprise).toBeDefined();
      recordBreak(p, s, day);
      expect(inFever(p)).toBe(true);
    }
    expect(tickFever(p, FEVER_SECONDS - 0.01)).toBe(false);
    expect(inFever(p)).toBe(true);
    expect(tickFever(p, 0.02)).toBe(true); // the clock ends it
    expect(inFever(p)).toBe(false);
    expect(p.fever).toBe(0);
  });
  it("in a fever every crush is near instant and the whole cycle is far shorter; outside it nothing changes", () => {
    const p = known(noDaily(newProgress()));
    const calm = cycleSeconds(p, 2), calmCrush = crushTime(p, 2);
    p.feverLeft = FEVER_SECONDS;
    expect(calmCrush).toBe(2);
    expect(crushTime(p, 2)).toBeLessThanOrEqual(0.15);
    expect(cycleSeconds(p, 2)).toBeLessThan(calm / 4);
  });
  it("the press gets its first parts early and every part within the first world", () => {
    expect(pressParts(1, 1)).toEqual({ spd: 0, inc: 0 });
    expect(pressParts(PRESS_TIERS.spd[0], PRESS_TIERS.inc[0])).toEqual({ spd: 1, inc: 1 });
    expect(pressParts(SPD_EVEN, 999)).toEqual({ spd: PRESS_TIERS.spd.length, inc: PRESS_TIERS.inc.length });
    expect(PRESS_TIERS.spd[PRESS_TIERS.spd.length - 1]).toBeLessThanOrEqual(SPD_EVEN);
  });
  it("leaving the lever alone drains the gauge, never a running fever; the save keeps it", () => {
    const p = known(noDaily(newProgress()));
    for (let i = 0; i < 5; i++) recordBreak(p, world(zoneItems(0)[0]), day);
    drainFever(p); expect(p.fever).toBe(4);
    expect(deserialize(serialize(p)).fever).toBe(4);
    p.fever = 0; p.feverLeft = 3; drainFever(p); expect(p.feverLeft).toBe(3);
    expect(feverLevel(p)).toBeCloseTo(3 / FEVER_SECONDS);
  });
});

// A player who never watches an ad, buys the cheaper upgrade when it is a fifth of the gold in hand, and opens
// the next zone as soon as it can be opened. If these numbers drift, the pacing has been broken.
describe("pacing", () => {
  it("the first world lasts hours, starts quickly, and no zone drags", () => {
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const p = noDaily(newProgress());
    let t = 0, n = 0, prev: string | undefined, zoneStart = 0;
    const minutes: number[] = [], spdAtZone: number[] = [], starsAtZone: number[] = [], firstStar = [0, -1, -1, -1];
    let arrivalWait = 0, longestArrival = 0;
    while (p.cycle === 0 && n < 200000) {
      const s = nextSpawn(p, prev, day, rnd); prev = s.def.id;
      const cyc = cycleSeconds(p, s.def.time * (s.def.hits ?? 1));
      t += cyc; n++; tickFever(p, cyc);
      p.money += reward(p, s);
      const r = recordBreak(p, s, day);
      if (r.cleared) p.money += clearBonus(nextPrice(p));
      if (r.star && firstStar[r.star] < 0) firstStar[r.star] = t / 60;
      if (r.arrived || p.open >= PER_ZONE) arrivalWait = 0; else longestArrival = Math.max(longestArrival, ++arrivalWait);
      for (let k = 0; k < 40; k++) {
        const key = cost.inc(p) <= cost.spd(p) || !canBuy(p, "spd") ? "inc" : "spd";
        if (canBuy(p, key) && cost[key](p) < p.money * 0.2) buy(p, key); else break;
      }
      if (canOpenNext(p)) { minutes.push((t - zoneStart) / 60); spdAtZone.push(p.spd); starsAtZone.push(zoneStars(p, p.zone)); zoneStart = t; arrivalWait = 0; openNext(p); }
    }
    const hours = t / 3600;
    console.log(`pacing: ${hours.toFixed(3)} h, ${n} crushes, ${(n / ITEMS.length).toFixed(1)} per item; minutes per zone: ${minutes.map((m) => m.toFixed(1)).join(" ")}; speed by zone: ${spdAtZone.join(" ")}`);
    expect(minutes.length).toBe(ZONES);
    expect(minutes[0]).toBeLessThan(2.5);                 // the first zone hooks
    expect(Math.max(...minutes)).toBeLessThan(25);        // no zone drags
    expect(hours).toBeGreaterThan(5); // owner, 2026-11-30: the four worlds should last 5 to 6 hours
    expect(hours).toBeLessThan(6);
    expect(spdAtZone[Math.floor(ZONES / 2)]).toBeLessThan(SPD_EVEN); // Speed is still something to buy halfway through
    expect(spdAtZone[Math.floor(ZONES * 0.8)]).toBeLessThan(SPD_EVEN); // and still in the last fifth of the world
    expect(spdAtZone[ZONES - 1]).toBeGreaterThanOrEqual(SPD_EVEN);   // the even track is done before the world is (more levels follow)
    console.log(`pacing: first second star ${firstStar[2].toFixed(1)} min, first third star ${firstStar[3].toFixed(1)} min; stars by zone: ${starsAtZone.join(" ")}; longest wait for an arrival: ${longestArrival} crushes`);
    expect(firstStar[2]).toBeGreaterThan(0);
    expect(firstStar[2]).toBeLessThan(3);    // the star row moves in the first zones
    expect(firstStar[3]).toBeGreaterThan(0);
    expect(firstStar[3]).toBeLessThan(30);   // and triple pay is seen in a first session
    expect(Math.max(...starsAtZone.slice(1, 5))).toBeGreaterThan(PER_ZONE + 2); // zones 2 to 5 are left with second stars, not one star each
    expect(longestArrival).toBeLessThanOrEqual(GAP_MAX); // the next arrival is never further away than the cap
  });
  it("a player who buys every upgrade the moment it lights up still leaves the first zone quickly", () => {
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const p = noDaily(newProgress());
    let t = 0, prev: string | undefined;
    for (let n = 0; n < 500 && !canOpenNext(p); n++) {
      const s = nextSpawn(p, prev, day, rnd); prev = s.def.id;
      t += cycleSeconds(p, s.def.time * (s.def.hits ?? 1));
      p.money += reward(p, s);
      if (recordBreak(p, s, day).cleared) p.money += clearBonus(nextPrice(p));
      for (let k = 0; k < 40; k++) {
        const key = cost.inc(p) <= cost.spd(p) || !canBuy(p, "spd") ? "inc" : "spd";
        if (!buy(p, key)) break;
      }
    }
    expect(canOpenNext(p)).toBe(true);
    expect(t / 60).toBeLessThan(2.5);
  });
});

describe("account save", () => {
  it("progressRank prefers the save that got further: zone first, then crushes", () => {
    const a = newProgress(), b = newProgress();
    a.counts["0:pudding"] = 50;
    b.zone = 1; b.counts["0:pudding"] = 3;
    expect(progressRank(b)).toBeGreaterThan(progressRank(a)); // a later zone beats more crushes
    const c = newProgress(); c.counts["0:pudding"] = 51;
    expect(progressRank(c)).toBeGreaterThan(progressRank(a));
    const d = newProgress(); d.cycle = 1; // round 2, zone 1 beats the last zone of round 1
    const e = newProgress(); e.zone = ZONES - 1; e.counts["0:pudding"] = 9e6;
    expect(progressRank(d)).toBeGreaterThan(progressRank(e));
    expect(progressRank(deserialize(serialize(b)))).toBe(progressRank(b)); // survives the save string
  });
});

describe("poke sounds", () => {
  it("every item pokes with a recorded clip that exists", async () => {
    const files = Object.keys(import.meta.glob("../public/sfx/poke-*.mp3")).map((f) => f.split("/").pop());
    const { pokeClip, ITEMS, DAILY, CHEST } = await import("./economy");
    const clips = new Set([...ITEMS, ...DAILY, CHEST].map(pokeClip));
    expect(clips.size).toBe(10);
    for (const c of clips) expect(files, c).toContain(`${c}.mp3`);
  });
});
