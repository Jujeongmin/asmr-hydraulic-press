import { describe, expect, it } from "vitest";
import { ITEMS, buy, cost, deserialize, eligible, newProgress, pickNext, serialize } from "./economy";

describe("items", () => {
  it("are ordered by real crush force and gameplay toughness", () => {
    for (let i = 1; i < ITEMS.length; i++) {
      expect(ITEMS[i].kg).toBeGreaterThan(ITEMS[i - 1].kg);
      expect(ITEMS[i].hp).toBeGreaterThan(ITEMS[i - 1].hp);
    }
  });
  it("rubber duck is weaker than a glass bottle", () => {
    const duck = ITEMS.find((o) => o.id === "duck")!;
    const bottle = ITEMS.find((o) => o.id === "bottle")!;
    expect(duck.hp).toBeLessThan(bottle.hp);
  });
});

describe("progress", () => {
  it("starts with only quick items available", () => {
    const ids = eligible(newProgress()).map((o) => o.id);
    expect(ids).toContain("tomato");
    expect(ids).not.toContain("bottle");
  });
  it("offers the first unseen item when the roll favours new items", () => {
    expect(pickNext(newProgress(), undefined, () => 0).id).toBe("tomato");
  });
  it("buys an upgrade only with enough coins", () => {
    const p = newProgress();
    expect(buy(p, "pow")).toBe(false);
    p.money = cost.pow(p);
    expect(buy(p, "pow")).toBe(true);
    expect(p.pow).toBe(2);
    expect(p.money).toBe(0);
  });
  it("round-trips a save and ignores junk", () => {
    const p = newProgress();
    p.money = 42; p.found.add("apple");
    const back = deserialize(serialize(p));
    expect(back.money).toBe(42);
    expect(back.found.has("apple")).toBe(true);
    const junk = deserialize('{"money":-5,"pow":"x","found":["nope"]}');
    expect(junk.money).toBe(0);
    expect(junk.pow).toBe(1);
    expect(junk.found.size).toBe(0);
    expect(deserialize("not json").money).toBe(0);
  });
});
