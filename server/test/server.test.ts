describe("progress save", () => {
  test("ping returns pong", async (server) => {
    expect(await server.ping()).toBe("pong");
  });

  test("a new account has no save; a save comes back for the same account only", async (server) => {
    server.connect({ account: "user-ann" });
    expect(await server.loadProgress()).toBe(null);
    const r = await server.saveProgress("SAVE-A", 10);
    expect(r.saved).toBe(true);
    expect(await server.loadProgress()).toEqual({ save: "SAVE-A", rank: 10 });
    server.connect({ account: "user-ben" });
    expect(await server.loadProgress()).toBe(null);
  });

  test("an older save (lower rank) never overwrites a newer one", async (server) => {
    server.connect({ account: "user-cat" });
    await server.saveProgress("NEW", 50);
    const r = await server.saveProgress("OLD", 20);
    expect(r.saved).toBe(false);
    expect(r.rank).toBe(50);
    expect((await server.loadProgress()).save).toBe("NEW");
    expect((await server.saveProgress("NEWER", 50)).saved).toBe(true); // the same rank (more gold, say) is stored
    expect((await server.loadProgress()).save).toBe("NEWER");
  });

  test("bad input is refused", async (server) => {
    server.connect({ account: "user-dan" });
    const refused = async (save: unknown, rank: unknown) => { try { await server.saveProgress(save, rank); return false; } catch { return true; } };
    expect(await refused(123, 1)).toBe(true);
    expect(await refused("", 1)).toBe(true);
    expect(await refused("x".repeat(400_001), 1)).toBe(true);
    expect(await refused("ok", -1)).toBe(true);
    expect(await refused("ok", Number.NaN)).toBe(true);
    expect(await server.loadProgress()).toBe(null);
  });
});
