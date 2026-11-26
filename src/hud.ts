// DOM HUD: money, collection, item gauge, upgrades, control lever, settings, first-run tutorial.
// Updated only when values change (never re-rendered every frame).
import { ITEMS, cost, maxLevel, type ItemDef, type Progress, type UpgradeKey } from "./economy";
import { forceLabel, getLang, setLang, t, type Lang } from "./i18n";
import { storage } from "./platform";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const PULL_MS = 170; // a tap animates the lever down this fast, then the press starts
const TUT_KEY = "hydraulic-press-tutorial"; // "0" new player, "1" lever learned, "2" upgrade learned

export type HudHandlers = {
  canPull: () => boolean;
  onPull: (slamMul: number) => void;
  onBuy: (key: UpgradeKey) => boolean;   // true if bought
  onFirstGesture: () => void;            // unlock audio
  onLangChange: () => void;
};

export function createHud(h: HudHandlers) {
  const el = {
    money: $("money"), dex: $("dex"), name: $("objName"), meta: $("objMeta"), meter: $("meter"),
    lever: $("lever"), knob: $("knob"), sheet: $("sheet"),
    tut: $("tut"), tutSpot: $("tutSpot"), tutHand: $("tutHand"), tutText: $("tutText"),
  };
  $("dexMax").textContent = String(ITEMS.length);

  // ---- first-run tutorial ----
  let tutDone = Number(storage.get(TUT_KEY) ?? "0") || 0;
  let tutStep: "lever" | "upgrade" | null = null;
  const tutTarget = () => (tutStep === "lever" ? el.lever : tutStep === "upgrade" ? $("upPow") : null);
  function placeTutorial() {
    const target = tutTarget();
    if (!target) return;
    const r = target.getBoundingClientRect(), pad = 8;
    Object.assign(el.tutSpot.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    el.tutHand.className = "tut-hand " + (tutStep === "lever" ? "pull" : "tap");
    const handX = r.left + r.width / 2 - 10;
    const handY = tutStep === "lever" ? r.top + 10 : r.top + r.height * 0.45;
    Object.assign(el.tutHand.style, { left: handX + "px", top: handY + "px" });
    // text goes on the side with more room
    el.tutText.textContent = tutStep === "lever" ? t("tutLever") : t("tutUpgrade");
    const vw = innerWidth;
    el.tutText.style.removeProperty("left"); el.tutText.style.removeProperty("right");
    if (tutStep === "lever" && r.left > vw * 0.5) {
      el.tutText.style.right = vw - r.left + 18 + "px";
      el.tutText.style.top = r.top + r.height * 0.3 + "px";
      el.tutText.style.textAlign = "right";
    } else {
      el.tutText.style.left = clamp(r.left, 16, vw - 260) + "px";
      el.tutText.style.top = Math.max(16, r.top - 70) + "px";
      el.tutText.style.textAlign = "left";
    }
  }
  function showTutorial(step: "lever" | "upgrade") {
    tutStep = step; el.tut.hidden = false;
    el.tut.dataset.step = step;
    placeTutorial();
  }
  function finishTutorial(level: number) {
    tutDone = Math.max(tutDone, level);
    storage.set(TUT_KEY, String(tutDone));
    tutStep = null; el.tut.hidden = true;
  }

  // ---- upgrades ----
  const rows: [string, UpgradeKey][] = [["Pow", "pow"], ["Spd", "spd"], ["Inc", "inc"]];
  for (const [k, key] of rows) {
    const b = $("up" + k);
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); h.onFirstGesture(); });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (h.onBuy(key) && tutStep === "upgrade") finishTutorial(2);
    });
  }

  // ---- lever: tap it, or pull the knob down ----
  const travel = () => el.lever.clientHeight - 64;
  let drag: { y: number; t: number; id: number; moved: number } | null = null;
  let locked = false;
  const setKnob = (y: number, mode: "none" | "pull" | "spring") => {
    el.knob.classList.toggle("pull", mode === "pull");
    el.knob.classList.toggle("spring", mode === "spring");
    el.knob.style.transform = `translateY(${y}px)`;
  };
  const pull = (mul: number, fromTap: boolean) => {
    if (locked) return;
    if (!h.canPull()) { setKnob(0, "spring"); return; }
    locked = true; el.lever.classList.add("locked");
    if (tutStep === "lever") finishTutorial(1);
    if (fromTap) {
      // show the lever travelling down first, then start the press when it locks at the bottom
      setKnob(travel(), "pull");
      setTimeout(() => h.onPull(mul), PULL_MS);
    } else {
      setKnob(travel(), "pull");
      h.onPull(mul);
    }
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
    setKnob(dy, "none");
    if (dy >= travel() * 0.7) {
      const v = dy / Math.max(16, performance.now() - drag.t); // px per ms
      drag = null;
      pull(clamp(0.6 + v * 0.9, 1, 2.2), false);
    }
  });
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved < 8;
    drag = null;
    if (tap) pull(1.3, true); else setKnob(0, "spring");
  };
  el.lever.addEventListener("pointerup", up);
  el.lever.addEventListener("pointercancel", up);
  el.lever.addEventListener("keydown", (e) => { if (e.code === "Enter") { h.onFirstGesture(); pull(1.3, true); } });
  addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "ArrowDown") { h.onFirstGesture(); pull(1.4, true); e.preventDefault(); }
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

  const api = {
    applyLang(p: Progress) {
      document.documentElement.lang = getLang();
      $("coinLbl").textContent = t("coins"); $("dexLbl").textContent = t("dex");
      $("tPow").textContent = t("power"); $("tSpd").textContent = t("speed"); $("tInc").textContent = t("income");
      $("leverTag").textContent = t("go"); el.lever.setAttribute("aria-label", t("leverAria"));
      $("sheetTitle").textContent = t("settings"); $("langLbl").textContent = t("language");
      $("sheetClose").setAttribute("aria-label", t("close")); $("gear").setAttribute("aria-label", t("settings"));
      for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
      if (shown) api.showItem(shown.item, shown.isNew);
      api.refresh(p);
      placeTutorial();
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
      // second tutorial step: first time the player can afford Power
      if (tutDone === 1 && !tutStep && p.money >= cost.pow(p)) showTutorial("upgrade");
    },
    /** Called once the game is ready; a new player sees the lever tutorial. */
    startTutorial(p: Progress) {
      if (tutDone === 0 && p.found.size === 0) showTutorial("lever");
      else if (tutDone === 0) finishTutorial(1); // returning player from an older build
    },
    showItem(item: ItemDef, isNew: boolean) {
      shown = { item, isNew };
      el.name.textContent = item.names[getLang()];
      el.meta.textContent = t("holds") + " " + forceLabel(item.kg) + (isNew ? " · " + t("firstSeen") : "");
    },
    meter(ratio: number) { el.meter.style.width = (ratio * 100).toFixed(1) + "%"; },
    resetLever() {
      if (drag) return;
      locked = false; el.lever.classList.remove("locked"); setKnob(0, "spring");
    },
    /** Bolt the lever beside the press's right pillar (screen position from the 3D camera). */
    placeLever(sx: number, sy: number, w: number, hgt: number) {
      const lw = el.lever.offsetWidth, lh = el.lever.offsetHeight, gut = 16;
      el.lever.style.left = clamp(sx + 12, gut, w - lw - gut) + "px";
      el.lever.style.top = clamp(sy - lh + 24, 96, hgt - lh - 96) + "px";
      setKnob(locked ? travel() : 0, "none");
      placeTutorial();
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
  return api;
}
export type Hud = ReturnType<typeof createHud>;
