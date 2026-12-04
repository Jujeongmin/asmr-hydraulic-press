import "./style.css";
import { sound } from "./audio";
import { deserialize, progressRank } from "./economy";
import { SAVE_KEY, gameReady, startGame } from "./game";
import { cloud, storage } from "./platform";

const stage = document.getElementById("stage")!;
// Any touch on the scene also unlocks audio (browsers block sound until the first gesture).
stage.addEventListener("pointerdown", () => sound.init());

// Account save: before the game starts, take the account's save if it has got further than this device's copy
// (a new phone, cleared browser data). Waits at most BOOT_WAIT_MS behind the loading screen; a later answer that is
// further still is parked under LATE_KEY and the page reloads into it (the game writes its own save while it unloads,
// so the main key cannot carry it across the reload).
const BOOT_WAIT_MS = 2500;
const LATE_KEY = SAVE_KEY + "-account";
const rankOf = (raw: string | null) => (raw ? progressRank(deserialize(raw)) : -1);
function adopt(save: string | null | undefined): boolean {
  if (!save || rankOf(save) <= rankOf(storage.get(SAVE_KEY))) return false;
  storage.set(SAVE_KEY, save);
  return true;
}

async function boot() {
  const parked = storage.get(LATE_KEY);
  if (parked) { adopt(parked); storage.set(LATE_KEY, ""); }
  if (cloud.enabled) {
    const answer = cloud.load();
    const first = await Promise.race([answer, new Promise<undefined>((r) => setTimeout(() => r(undefined), BOOT_WAIT_MS))]);
    if (first !== undefined) adopt(first?.save);
    else answer.then((c) => { if (c && rankOf(c.save) > rankOf(storage.get(SAVE_KEY))) { storage.set(LATE_KEY, c.save); location.reload(); } });
  }
  startGame(stage);
  await gameReady; // shaders compiled and the first frame drawn: no freeze right after the loading screen
  const bootEl = document.getElementById("boot");
  if (bootEl) { bootEl.classList.add("out"); setTimeout(() => bootEl.remove(), 400); } // fade the loading screen out
}
void boot();
