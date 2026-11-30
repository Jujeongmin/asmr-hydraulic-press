// Hydraulic Press game server: the player's progress, kept with their Verse8 account (Global User State).
// Every method here is a public endpoint: the account always comes from $sender, never from the arguments.
// The save is the game's own serialized string (economy.ts `serialize`), stored as ONE string field so it costs one
// index entry however many items are found. `rank` is the client's measure of how far the save has got
// (economy.ts `progressRank`); it cannot be verified, it only stops an older device from overwriting a newer save.

const MAX_SAVE = 400_000; // characters; a save of 10 full rounds is about 100 KB, the document limit is 1 MB

export class Server {
  async ping(): Promise<string> {
    return "pong";
  }

  /** Stores the caller's progress unless the stored one has got further. Returns whether it was stored. */
  async saveProgress(save: unknown, rank: unknown): Promise<{ saved: boolean; rank: number }> {
    if (typeof save !== "string" || save.length === 0 || save.length > MAX_SAVE) throw new Error("bad save");
    if (typeof rank !== "number" || !Number.isFinite(rank) || rank < 0) throw new Error("bad rank");
    return await $lock(`save:${$sender.account}`, async () => {
      const cur = await $global.getMyState(["rank"]);
      const stored = typeof cur?.rank === "number" ? cur.rank : -1;
      if (rank < stored) return { saved: false, rank: stored };
      await $global.updateMyState({ save, rank, savedAt: Date.now() });
      return { saved: true, rank };
    });
  }

  /** The caller's stored progress, or null for a new account. */
  async loadProgress(): Promise<{ save: string; rank: number } | null> {
    const s = await $global.getMyState(["save", "rank"]);
    return typeof s?.save === "string" ? { save: s.save, rank: typeof s.rank === "number" ? s.rank : 0 } : null;
  }
}
