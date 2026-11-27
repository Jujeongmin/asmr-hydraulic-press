// DOM HUD: gold, collection, item name, zone, two small upgrades, "next zone" button, control lever,
// settings, first-run tutorial. Updated only when values change (never re-rendered every frame).
// Little text: icons and numbers first (players are as young as 10).
import {
  ITEMS, MAX_STARS, PER_ZONE, ZONES, arrivalProgress, nextArrival, canOpenNext, cost, foundKey, itemStars, maxLevel, nextPrice, zoneCleared, zoneFoundCount, zoneItems, zoneStars,
  type ItemDef, type Progress, type UpgradeKey,
} from "./economy";
import { getLang, setLang, short, t, worldName, zoneName, type Lang } from "./i18n";
import { storage } from "./platform";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const PULL_MS = 170; // a tap animates the lever down this fast, then the press starts
const TUT_KEY = "hydraulic-press-tutorial"; // "0" new player, "1" lever learned, "2" upgrade learned

export type Badge = "new" | "today" | null;
export type HudHandlers = {
  canPull: () => boolean;
  onPull: (slamMul: number) => void;
  onBuy: (key: UpgradeKey) => boolean;   // true if bought
  onNext: () => boolean;                 // open the next zone; true if opened
  onFirstGesture: () => void;            // unlock audio
  onLangChange: () => void;
  freeOk: (key: UpgradeKey) => boolean;  // a watched ad may give this upgrade for free right now
  onFree: (key: UpgradeKey) => void;
  icon: (def: ItemDef, cycle: number) => string; // data URL
};

export function createHud(h: HudHandlers) {
  const el = {
    money: $("money"), dex: $("dex"), dexMax: $("dexMax"), name: $("objName"), badge: $("objBadge"),
    zone: $("zoneLbl"), meter: $("meter"), lever: $("lever"), knob: $("knob"), sheet: $("sheet"),
    tut: $("tut"), tutSpot: $("tutSpot"), tutHand: $("tutHand"), tutText: $("tutText"),
    book: $("book"), bookGrid: $("bookGrid"), bookTitle: $("bookTitle"),
    next: $<HTMLButtonElement>("nextBtn"), nextSub: $("nextSub"),
  };
  el.dexMax.textContent = String(ITEMS.length);
  let lastP: Progress | null = null;
  let comingShown = ""; // which silhouette the Next button shows (icons are baked once per item)

  // ---- first-run tutorial ----
  let tutDone = Number(storage.get(TUT_KEY) ?? "0") || 0;
  let tutStep: "lever" | "upgrade" | null = null;
  const tutTarget = () => (tutStep === "lever" ? el.lever : tutStep === "upgrade" ? $("upInc") : null);
  function placeTutorial() {
    const target = tutTarget();
    if (!target) return;
    const r = target.getBoundingClientRect(), pad = 8;
    Object.assign(el.tutSpot.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    el.tutHand.className = "tut-hand tap"; // the lever also answers a plain tap: point at a tap, the easiest thing to copy (owner, 2026-11-27)
    Object.assign(el.tutHand.style, { left: r.left + r.width / 2 - 10 + "px", top: (tutStep === "lever" ? r.top + 10 : r.top + r.height * 0.45) + "px" });
    el.tutText.textContent = tutStep === "lever" ? t("tutLever") : t("tutUpgrade");
    el.tutText.style.removeProperty("left"); el.tutText.style.removeProperty("right");
    if (tutStep === "lever" && r.left > innerWidth * 0.5) {
      el.tutText.style.right = innerWidth - r.left + 18 + "px";
      el.tutText.style.top = r.top + r.height * 0.35 + "px";
    } else {
      el.tutText.style.left = clamp(r.left, 16, innerWidth - 200) + "px";
      el.tutText.style.top = Math.max(16, r.top - 52) + "px";
    }
  }
  function showTutorial(step: "lever" | "upgrade") { tutStep = step; el.tut.hidden = false; placeTutorial(); }
  function finishTutorial(level: number) {
    tutDone = Math.max(tutDone, level); storage.set(TUT_KEY, String(tutDone));
    tutStep = null; el.tut.hidden = true;
  }

  // ---- upgrades and the next-zone button ----
  const rows: [string, UpgradeKey][] = [["Spd", "spd"], ["Inc", "inc"]];
  for (const [k, key] of rows) {
    const b = $("up" + k);
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); h.onFirstGesture(); });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (b.classList.contains("free")) { h.onFree(key); return; }
      if (h.onBuy(key) && tutStep === "upgrade") finishTutorial(2);
    });
  }
  el.next.addEventListener("pointerdown", (e) => { e.stopPropagation(); h.onFirstGesture(); });
  el.next.addEventListener("click", (e) => { e.stopPropagation(); h.onNext(); });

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
    setKnob(travel(), "pull");
    if (fromTap) setTimeout(() => h.onPull(mul), PULL_MS); // the lever reaches its stop, then the press moves
    else h.onPull(mul);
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
      const v = dy / Math.max(16, performance.now() - drag.t);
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
    if (!el.sheet.hidden || !el.book.hidden) { if (e.code === "Escape") { el.sheet.hidden = true; el.book.hidden = true; } return; }
    if (!$("result").hidden) return; // the zone-clear card has the keyboard (Space presses its focused button)
    if (e.code === "Space" || e.code === "ArrowDown") { h.onFirstGesture(); pull(1.4, true); e.preventDefault(); }
  });

  // ---- settings ----
  $("gear").addEventListener("click", () => { el.sheet.hidden = false; $(getLang() === "en" ? "langEn" : "langKo").focus(); });
  $("sheetClose").addEventListener("click", () => { el.sheet.hidden = true; });
  el.sheet.addEventListener("click", (e) => { if (e.target === el.sheet) el.sheet.hidden = true; });
  for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) {
    b.addEventListener("click", () => { setLang(b.dataset.lang as Lang); h.onLangChange(); });
  }

  // ---- collection book: found items in colour, the rest as dark silhouettes ----
  let bookJob = 0;
  function renderBook() {
    const p = lastP;
    if (!p) return;
    const job = ++bookJob;
    const wn = worldName(p.cycle);
    el.bookTitle.textContent = (wn ? wn + " " : "") + t("dex") + " " + ITEMS.filter((o) => p.found.has(foundKey(p.cycle, o.id))).length + "/" + ITEMS.length;
    el.bookGrid.innerHTML = "";
    const cells: { img: HTMLImageElement; def: ItemDef }[] = [];
    for (let z = 0; z < ZONES; z++) {
      const head = document.createElement("div"); head.className = "book-zone";
      head.textContent = `${zoneName(z)}  ${zoneFoundCount(p, z)}/${PER_ZONE}  ★ ${zoneStars(p, z)}/${PER_ZONE * MAX_STARS}`;
      el.bookGrid.appendChild(head);
      for (const def of zoneItems(z)) {
        const found = p.found.has(foundKey(p.cycle, def.id));
        const cell = document.createElement("div");
        cell.className = "book-cell" + (found ? " found" : "") + (def.boss ? " boss" : "");
        cell.title = found ? def.names[getLang()] : "?";
        const img = document.createElement("img"); img.alt = found ? def.names[getLang()] : "?";
        cell.appendChild(img);
        if (found) { // its stars so far
          const row = document.createElement("div"); row.className = "stars";
          for (let k = 0; k < MAX_STARS; k++) { const st = document.createElement("i"); st.style.setProperty("--p", k < itemStars(p, def) ? "100%" : "0%"); row.appendChild(st); }
          cell.appendChild(row);
        }
        if (!found) { const q = document.createElement("span"); q.className = "q"; q.textContent = "?"; cell.appendChild(q); }
        el.bookGrid.appendChild(cell);
        cells.push({ img, def });
      }
    }
    let i = 0;
    const step = () => { // bake icons a few at a time so the book opens instantly
      if (job !== bookJob || el.book.hidden) return;
      for (let n = 0; n < 4 && i < cells.length; n++, i++) cells[i].img.src = h.icon(cells[i].def, p.cycle);
      if (i < cells.length) setTimeout(step, 16);
    };
    step();
  }
  $("dexBtn").addEventListener("click", () => { el.book.hidden = false; renderBook(); });
  $("bookClose").addEventListener("click", () => { el.book.hidden = true; });
  el.book.addEventListener("click", (e) => { if (e.target === el.book) el.book.hidden = true; });

  let shown: { title: () => string; badge: Badge } | null = null;
  const badgeText = (b: Badge) => (b === "new" ? t("isNew") : b === "today" ? t("today") : "");
  /** Keep the item name on one line: shrink the type until it fits beside the badge. */
  function fitName() {
    el.name.style.removeProperty("font-size");
    const row = el.name.parentElement!;
    const avail = row.parentElement!.clientWidth - (el.badge.hidden ? 0 : el.badge.offsetWidth + 8);
    const need = el.name.scrollWidth;
    if (avail > 0 && need > avail) el.name.style.fontSize = Math.max(11, parseFloat(getComputedStyle(el.name).fontSize) * (avail / need)) + "px";
  }
  // Gold that is still flying to the counter as coins is held back from the number until each coin lands.
  let pendingGold = 0;
  const moneyBox = el.money.parentElement as HTMLElement;
  const showMoney = () => { if (lastP) el.money.textContent = short(Math.max(0, lastP.money - pendingGold)); };
  const bump = (node: HTMLElement) => { node.classList.remove("bump"); void node.offsetWidth; node.classList.add("bump"); };

  const api = {
    applyLang(p: Progress) {
      document.documentElement.lang = getLang();
      $("dexLbl").textContent = t("dex");
      $("tSpd").textContent = t("speed"); $("tInc").textContent = t("income"); $("tNext").textContent = t("next");
      $("leverTag").textContent = t("go"); el.lever.setAttribute("aria-label", t("leverAria"));
      $("sheetTitle").textContent = t("settings"); $("langLbl").textContent = t("language");
      $("sheetClose").setAttribute("aria-label", t("close")); $("gear").setAttribute("aria-label", t("settings"));
      $("bookClose").setAttribute("aria-label", t("close"));
      for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
      if (shown) api.showItem(shown.title, shown.badge);
      api.refresh(p);
      placeTutorial();
      if (!el.book.hidden) renderBook();
    },
    refresh(p: Progress) {
      lastP = p;
      showMoney();
      el.dex.textContent = String(ITEMS.filter((o) => p.found.has(foundKey(p.cycle, o.id))).length);
      const wn = worldName(p.cycle);
      el.zone.textContent = (wn ? wn + " " : "") + zoneName(p.zone) + "  " + zoneFoundCount(p, p.zone) + "/" + PER_ZONE;
      for (const [k, key] of rows) {
        $("lv" + k).textContent = "Lv." + p[key];
        const maxed = p[key] >= maxLevel[key];
        const c = cost[key](p);
        // short of gold: now and then the button offers the level for a watched ad instead
        const free = tutDone >= 2 && !maxed && p.money < c && h.freeOk(key); // never while the tutorial points here
        const btn = $("up" + k) as HTMLButtonElement;
        btn.classList.toggle("free", free);
        $("c" + k).textContent = maxed ? t("max") : free ? t("ad") + " · " + t("free") : short(c);
        btn.disabled = maxed || (p.money < c && !free);
      }
      // next zone: locked until the zone's finale is crushed, then it shows its price
      const cleared = zoneCleared(p);
      el.next.classList.toggle("locked", !cleared);
      // until the finale is crushed the button shows what arrives next (a silhouette) and how close it is
      el.nextSub.textContent = cleared ? short(nextPrice(p)) : "";
      $("nextComing").hidden = cleared;
      if (!cleared) {
        const coming = nextArrival(p) ?? zoneItems(p.zone)[PER_ZONE - 1]; // all ten are here: the finale is still to crush
        const key = p.cycle + ":" + coming.id;
        if (key !== comingShown) { comingShown = key; ($("nextIcon") as HTMLImageElement).src = h.icon(coming, p.cycle); }
        $("nextBar").style.width = Math.round(arrivalProgress(p) * 100) + "%";
      }
      el.next.disabled = !canOpenNext(p);
      el.next.classList.toggle("ready", canOpenNext(p));
      if (tutDone === 1 && !tutStep && p.money >= cost.inc(p)) showTutorial("upgrade");
    },
    startTutorial(p: Progress) {
      if (tutDone === 0 && p.found.size === 0) showTutorial("lever");
      else if (tutDone === 0) finishTutorial(1);
    },
    /** title is a function so a language switch re-renders it. */
    /** Stars of the item on the plate: n earned, and how far the next one is (0..1). null hides the row. */
    stars(st: { n: number; next: number } | null, pop = 0) {
      const row = $("objStars");
      row.hidden = !st;
      if (!st) return;
      [...row.children].forEach((c, k) => {
        const star = c as HTMLElement;
        star.style.setProperty("--p", k < st.n ? "100%" : k === st.n ? Math.round(st.next * 100) + "%" : "0%");
        if (pop && k === pop - 1) { star.classList.remove("pop"); void star.offsetWidth; star.classList.add("pop"); }
      });
    },
    showItem(title: () => string, badge: Badge) {
      shown = { title, badge };
      el.name.textContent = title();
      el.badge.textContent = badgeText(badge);
      el.badge.hidden = !badge;
      el.badge.dataset.kind = badge ?? "";
      fitName();
    },
    meter(ratio: number) { el.meter.style.width = (ratio * 100).toFixed(1) + "%"; },
    resetLever() {
      if (drag) return;
      locked = false; el.lever.classList.remove("locked"); setKnob(0, "spring");
    },
    /** Keep the lever bolted beside the press's right pillar (screen position comes from the 3D camera). */
    placeLever(sx: number, sy: number, w: number, hgt: number) {
      const lw = el.lever.offsetWidth, lh = el.lever.offsetHeight, gut = 12;
      const left = clamp(sx + 10, gut, w - lw - gut);
      // stay above the bottom buttons only where the lever would actually sit over them (not in landscape)
      const bu = $("bottomUi").firstElementChild!.getBoundingClientRect();
      const over = left < bu.right && left + lw > bu.left;
      const maxTop = hgt - lh - (over ? hgt - bu.top + 8 : gut);
      el.lever.style.left = left + "px";
      el.lever.style.top = clamp(sy - lh + 24, Math.min(104, Math.max(8, maxTop)), Math.max(8, maxTop)) + "px";
      setKnob(locked ? travel() : 0, "none");
      placeTutorial();
      fitName();
    },
    /** Hold gold back from the counter until its coins land (see juice.coins). */
    holdGold(n: number) { pendingGold += n; showMoney(); },
    landGold(n: number) { pendingGold = Math.max(0, pendingGold - n); showMoney(); bump(moneyBox); },
    bumpDex() { bump($("dexBtn")); },
    bumpNext() { bump(el.next); },
    moneyTarget: () => moneyBox,
    dexTarget: () => $("dexBtn"),
    popup(text: string, x: number, y: number, big: boolean) {
      const d = document.createElement("div"); d.className = "pop" + (big ? " big" : "");
      d.textContent = text; d.style.left = x + "px"; d.style.top = y + "px";
      document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
    },
    toast(text: string, big = false) {
      const d = document.createElement("div"); d.className = "toast" + (big ? " big" : ""); d.textContent = text;
      document.body.appendChild(d); setTimeout(() => d.remove(), big ? 2600 : 1800);
    },
  };
  return api;
}
export type Hud = ReturnType<typeof createHud>;
