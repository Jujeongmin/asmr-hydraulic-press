// Test menu for the owner. Dev server only: it was in the shipped build from 2026-11-27 so the owner could test on
// Verse8, and the owner had it taken out on 2026-11-30 (DEBUG_IN_BUILD = false).
// Open it with the D key (or ` ) or the small TEST button in the corner (for phones). Inside: pick any zone of round ★1
// or 2, make all ten items arrive, add gold, max Speed, add Gold levels, fever, a chest, give this zone's items
// all their stars, reset. Quick keys without the menu: N next zone, A all items, M gold.
// Earlier zones are filled in as crushed once, so the book and the prices look like a real save.
// The page reloads after a change so the stage, HUD and items start clean.
import { ITEMS, PER_ZONE, SPD_EVEN, STAR_AT, START_OPEN, ZONES, foundKey, newProgress, nextPrice, serialize, zoneItems, type Progress, FEVER_FILL, startsWorld, worldOf } from "./economy";
import { getLang, zoneName } from "./i18n";
import { storage } from "./platform";

const DEBUG_IN_BUILD = false; // owner, 2026-11-30: no test menu in the deployed build (true puts it back)

export function installDebugKeys(P: Progress, saveKey: string, enabled: boolean) {
  if (!enabled || !(import.meta.env.DEV || DEBUG_IN_BUILD)) return;
  const commit = () => { P.lastSeen = Date.now(); storage.set(saveKey, serialize(P)); location.reload(); };
  const goTo = (abs: number) => {
    abs = Math.max(0, Math.min(2 * ZONES - 1, Math.floor(abs)));
    const cycle = Math.floor(abs / ZONES), zone = abs % ZONES;
    for (let n = 0; n < abs; n++) { // everything before the target counts as crushed once
      const c = Math.floor(n / ZONES);
      for (const o of zoneItems(n % ZONES)) { const k = foundKey(c, o.id); P.found.add(k); P.counts[k] = Math.max(1, P.counts[k] ?? 0); }
    }
    P.cycle = cycle; P.zone = zone; P.open = START_OPEN; P.arrive = 0; P.cleared = abs; P.bonus = 0;
    commit();
  };
  // the menu follows the game's language, read every time it is drawn (a switch in Settings must show at once)
  const L = (en: string, kr: string) => (getLang() === "ko" ? kr : en);
  const actions: [() => string, () => void][] = [
    [() => L("Next bar full", "Next 게이지 가득"), () => { P.open = PER_ZONE; P.arrive = 0; commit(); }],
    [() => L("Gold +3 gates", "골드 추가 (다음 지역 3번)"), () => { P.money += nextPrice(P) * 3; commit(); }],
    [() => L("Speed 20", "속도 20"), () => { P.spd = Math.max(P.spd, SPD_EVEN); commit(); }],
    [() => L("Gold level +5", "골드 강화 +5"), () => { P.inc += 5; commit(); }],
    [() => L("Fever: one crush away", "피버 직전 (1번만 더)"), () => { P.feverLeft = 0; P.fever = FEVER_FILL - 1; commit(); }],
    [() => L("Treasure chest next", "다음에 보물상자"), () => { P.chest = 1; commit(); }],
    [() => L("Whole collection found", "도감 전부 열기"), () => { // every item of the round counts as found, so any can be picked in the book
      for (const o of ITEMS) { const k = foundKey(P.cycle, o.id); P.found.add(k); P.counts[k] = Math.max(1, P.counts[k] ?? 0); }
      commit();
    }],
    [() => L("All stars in this zone", "이 지역 별 전부"), () => {
      for (const o of zoneItems(P.zone)) { const k = foundKey(P.cycle, o.id); P.found.add(k); P.counts[k] = Math.max(STAR_AT[STAR_AT.length - 1], P.counts[k] ?? 0); }
      P.open = PER_ZONE; commit();
    }],
  ];

  // ---- the menu ----
  const css = (el: HTMLElement, s: Partial<CSSStyleDeclaration>) => Object.assign(el.style, s);
  const btn = (label: string, on: () => void, wide = false) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = label;
    css(b, { font: "600 13px system-ui, sans-serif", color: "#fff", background: "#2d3340", border: "1px solid #4b5466", borderRadius: "8px",
      padding: "8px 6px", minHeight: "40px", cursor: "pointer", gridColumn: wide ? "1 / -1" : "", textAlign: "left", lineHeight: "1.15" });
    b.addEventListener("click", (e) => { e.stopPropagation(); on(); });
    return b;
  };
  const root = document.createElement("div");
  css(root, { position: "fixed", inset: "0", zIndex: "60", background: "rgba(0,0,0,0.6)", display: "none", alignItems: "center", justifyContent: "center", padding: "12px" });
  const box = document.createElement("div");
  css(box, { background: "#171b23", color: "#fff", borderRadius: "14px", width: "min(560px, 100%)", maxHeight: "100%", overflowY: "auto", padding: "12px", boxShadow: "0 8px 30px rgba(0,0,0,0.5)", font: "13px system-ui, sans-serif" });
  root.appendChild(box);
  root.addEventListener("pointerdown", (e) => { if (e.target === root) close(); });
  let round = P.cycle; // replay round (★1 = the first run); the worlds of 10 zones are headers in the list
  const render = () => {
    const ko = getLang() === "ko";
    box.innerHTML = "";
    const head = document.createElement("div"); css(head, { display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" });
    const title = document.createElement("b"); title.textContent = ko ? `테스트 메뉴  ·  지금: ★${P.cycle + 1}회차 · 월드 ${worldOf(P.zone) + 1} · ${P.zone + 1}지역` : `TEST MENU  ·  now: round ★${P.cycle + 1}, world ${worldOf(P.zone) + 1}, zone ${P.zone + 1}`; css(title, { flex: "1", fontSize: "14px" });
    head.append(title, btn(L("Close", "닫기"), close));
    box.appendChild(head);
    const acts = document.createElement("div"); css(acts, { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "6px" });
    for (const [label, on] of actions) acts.appendChild(btn(label(), on));
    let armed = false;
    const reset = btn(L("Reset everything", "전체 초기화"), () => {
      if (!armed) { armed = true; reset.textContent = L("Tap again to reset", "한 번 더 누르면 초기화"); css(reset, { background: "#b3261e" }); return; }
      Object.assign(P, newProgress()); storage.set("hydraulic-press-tutorial", "0"); storage.set("hydraulic-press-wiped", "0"); commit(); // through P: the page saves P again as it unloads
    });
    acts.appendChild(reset);
    box.appendChild(acts);
    const sep = document.createElement("div"); css(sep, { height: "1px", background: "#333a48", margin: "10px 0" }); box.appendChild(sep);
    const tabs = document.createElement("div"); css(tabs, { display: "flex", gap: "6px", marginBottom: "8px" });
    for (const r of [0, 1]) { const t = btn(ko ? `★${r + 1}회차` : `Round ★${r + 1}`, () => { round = r; render(); }); if (r === round) css(t, { background: "#e8b21a", color: "#1a1406", borderColor: "#e8b21a" }); tabs.appendChild(t); }
    box.appendChild(tabs);
    const grid = document.createElement("div"); css(grid, { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: "6px" });
    for (let z = 0; z < ZONES; z++) {
      if (startsWorld(z)) { // WORLD 1 ... WORLD 4 headers across the grid
        const wh = document.createElement("div"); wh.textContent = L(`WORLD ${worldOf(z) + 1}`, `월드 ${worldOf(z) + 1}`);
        css(wh, { gridColumn: "1 / -1", font: "700 12px system-ui, sans-serif", color: "#e8b21a", marginTop: z ? "6px" : "0" });
        grid.appendChild(wh);
      }
      const here = round === P.cycle && z === P.zone;
      const b = btn(`${z + 1}. ${zoneName(z)}`, () => goTo(round * ZONES + z));
      if (here) css(b, { background: "#2f9bff", borderColor: "#2f9bff" });
      grid.appendChild(b);
    }
    box.appendChild(grid);
  };
  const open = () => { round = P.cycle; render(); css(root, { display: "flex" }); };
  const close = () => css(root, { display: "none" });
  document.body.appendChild(root);

  const corner = document.createElement("button"); corner.type = "button"; corner.textContent = L("TEST", "테스트");
  css(corner, { position: "fixed", left: "4px", bottom: "4px", zIndex: "55", font: "700 10px system-ui, sans-serif", color: "#fff", background: "rgba(20,24,32,0.55)",
    border: "1px solid rgba(255,255,255,0.35)", borderRadius: "6px", padding: "4px 7px", cursor: "pointer" });
  corner.addEventListener("click", (e) => { e.stopPropagation(); open(); });
  document.body.appendChild(corner);

  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.tagName === "INPUT") return;
    // by physical key (e.code), not by letter: with the Korean keyboard on, D types "ㅇ" and e.key never says "d"
    const k = e.code;
    if (k === "KeyD" || k === "Backquote") { if (root.style.display === "none") open(); else close(); }
    else if (k === "Escape") close();
    else if (k === "KeyN") goTo(P.cycle * ZONES + P.zone + 1);
    else if (k === "KeyA") actions[0][1]();
    else if (k === "KeyM") actions[1][1]();
  });
}
