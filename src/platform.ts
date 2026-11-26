// Platform layer: everything that differs between Verse8 and a later YouTube Playables build lives here.
// Game code calls only these functions, never a platform SDK directly.
//
// Verse8 (now): progress is kept in localStorage on this device.
// TODO(server save): move progress to Verse8 Global User State so it follows the account.
// YouTube Playables (later): swap this file for the ytgame SDK (saveData/loadData, pause/resume, audio toggle).

function safeLocal(): Storage | null {
  try {
    const s = window.localStorage;
    const k = "__probe__";
    s.setItem(k, "1");
    s.removeItem(k);
    return s;
  } catch {
    return null; // blocked in some iframes / private windows
  }
}

const memory = new Map<string, string>();
const local = safeLocal();

export const storage = {
  get(key: string): string | null {
    if (local) {
      try { return local.getItem(key); } catch { /* fall through */ }
    }
    return memory.get(key) ?? null;
  },
  set(key: string, value: string) {
    memory.set(key, value);
    if (local) {
      try { local.setItem(key, value); } catch { /* quota or blocked: memory copy still works this session */ }
    }
  },
};

export function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

// Called when the page is hidden/shown so audio and the loop can pause.
export function onVisibilityChange(cb: (visible: boolean) => void) {
  document.addEventListener("visibilitychange", () => cb(document.visibilityState === "visible"));
}
