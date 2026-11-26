// DOM HUD: money, collection, item gauge, upgrades, control lever, settings.
// Updated only when values change (never re-rendered every frame).
import { ITEMS, cost, maxLevel, type ItemDef, type Progress, type UpgradeKey } from "./economy";
import { forceLabel, getLang, setLang, t, type Lang } from "./i18n";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export type HudHandlers = {
  onBuy: (key: UpgradeKey) => void;
  onPull: (slamMul: number) => boolean;   // returns true if the press started
  onFirstGesture: () => void;              // unlock audio
  onLangChange: () => void;
};

export function createHud(h: HudHandlers) {
  const el = {
    money: $("money"), dex: $("dex"), name: $("objName"), meta: $("objMeta"), meter: $("meter"),
    hint: $("hint"), lever: $("lever"), knob: $("knob"), sheet: $("sheet"),
  };
  $("dexMax").textContent = String(ITEMS.length);

  // ---- upgrades ----
  const rows: [string, UpgradeKey][] = [["Pow", "pow"], ["Spd", "spd"], ["Inc", "inc"]];
  for (const [k, key] of rows) {
    const b = $("up" + k);
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); h.onFirstGesture(); });
    b.addEventListener("click", (e) => { e.stopPropagation(); h.onBuy(key); });
  }

  // ---- lever: tap it, or pull the knob down ----
  const travel = () => el.lever.clientHeight - 64;
  let drag: { y: number; t: number; id: number; moved: number } | null = null;
  let locked = false;
  const setKnob = (y: number, spring: boolean) => {
    el.knob.classList.toggle("spring", spring);
    el.knob.style.transform = `translateY(${y}px)`;
  };
  const pull = (mul: number) => {
    if (locked) return;
    if (h.onPull(mul)) { locked = true; setKnob(travel(), true); el.lever.classList.add("locked"); }
    else setKnob(0, true);
  };
  el.lever.addEventListener("pointerdown", (e) => {
    h.onFirstGesture();
    if (locked) return;
    drag = { y: e.clientY, t: performance.now(), id: e.pointerId, moved: 0 };
    try { el.lever.setPointerCapture(e.pointerId); } catch { /* optional */ }
  });
  el.lever.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = clamp(e.clientY - drag.y, 0, travel());
    drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y));
    setKnob(dy, false);
    if (dy >= travel() * 0.7) {
      const v = dy / Math.max(16, performance.now() - drag.t); // px per ms
      drag = null;
      pull(clamp(0.6 + v * 0.9, 1, 2.2));
    }
  });
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved < 8;
    drag = null;
    if (tap) pull(1.3); else setKnob(0, true);
  };
  el.lever.addEventListener("pointerup", up);
  el.lever.addEventListener("pointercancel", up);
  el.lever.addEventListener("keydown", (e) => { if (e.code === "Enter") { h.onFirstGesture(); pull(1.3); } });
  addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "ArrowDown") { h.onFirstGesture(); pull(1.4); e.preventDefault(); }
    if (e.code === "Escape") el.sheet.hidden = true;
  });

  // ---- settings ----
  $("gear").addEventListener("click", () => { el.sheet.hidden = false; $(getLang() === "en" ? "langEn" : "langKo").focus(); });
  $("sheetClose").addEventListener("click", () => { el.sheet.hidden = true; });
  el.sheet.addEventListener("click", (e) => { if (e.target === el.sheet) el.sheet.hidden = true; });
  for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) {
    b.addEventListener("click", () => { setLang(b.dataset.lang as Lang); h.onLangChange(); });
  }

  let shown: { item: ItemDef; isNew: boolean } | null = null;

  return {
    applyLang(p: Progress) {
      document.documentElement.lang = getLang();
      $("coinLbl").textContent = t("coins"); $("dexLbl").textContent = t("dex");
      $("tPow").textContent = t("power"); $("tSpd").textContent = t("speed"); $("tInc").textContent = t("income");
      $("leverTag").textContent = t("go"); el.lever.setAttribute("aria-label", t("leverAria"));
      el.hint.textContent = t("hint");
      $("sheetTitle").textContent = t("settings"); $("langLbl").textContent = t("language");
      $("sheetClose").setAttribute("aria-label", t("close")); $("gear").setAttribute("aria-label", t("settings"));
      for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
      if (shown) this.showItem(shown.item, shown.isNew);
      this.refresh(p);
    },
    refresh(p: Progress) {
      el.money.textContent = fmt(p.money);
      el.dex.textContent = String(p.found.size);
      for (const [k, key] of rows) {
        $("lv" + k).textContent = "Lv." + p[key];
        const maxed = p[key] >= maxLevel[key];
        const c = cost[key](p);
        $("c" + k).textContent = maxed ? t("max") : fmt(c);
        ($("up" + k) as HTMLButtonElement).disabled = maxed || p.money < c;
      }
    },
    showItem(item: ItemDef, isNew: boolean) {
      shown = { item, isNew };
      el.name.textContent = item.names[getLang()];
      el.meta.textContent = t("holds") + " " + forceLabel(item.kg) + (isNew ? " · " + t("firstSeen") : "");
    },
    meter(ratio: number) { el.meter.style.width = (ratio * 100).toFixed(1) + "%"; },
    hideHint() { el.hint.hidden = true; },
    resetLever() {
      if (drag) return;
      locked = false; el.lever.classList.remove("locked"); setKnob(0, true);
    },
    /** Bolt the lever beside the press's right pillar (screen position from the 3D camera). */
    placeLever(sx: number, sy: number, w: number, hgt: number) {
      const lw = el.lever.offsetWidth, lh = el.lever.offsetHeight, gut = 16;
      const left = clamp(sx + 12, gut, w - lw - gut);
      const top = clamp(sy - lh + 24, 96, hgt - lh - 96);
      el.lever.style.left = left + "px"; el.lever.style.top = top + "px";
      el.hint.style.right = w - left + 10 + "px"; el.hint.style.top = top + 26 + "px";
      setKnob(locked ? travel() : 0, false);
    },
    popup(text: string, x: number, y: number, big: boolean) {
      const d = document.createElement("div"); d.className = "pop" + (big ? " big" : "");
      d.textContent = text; d.style.left = x + "px"; d.style.top = y + "px";
      document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
    },
    toast(text: string) {
      const d = document.createElement("div"); d.className = "toast"; d.textContent = text;
      document.body.appendChild(d); setTimeout(() => d.remove(), 1800);
    },
    fmt,
  };
}
export type Hud = ReturnType<typeof createHud>;
