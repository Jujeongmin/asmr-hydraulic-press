// DOM HUD: gold, collection, item name, zone, two small upgrades, "next zone" button, control lever,
// settings, first-run tutorial. Updated only when values change (never re-rendered every frame).
// Little text: icons and numbers first (players are as young as 10).
import {
  ITEMS, MAX_STARS, PER_ZONE, ZONES, zoneProgress, canOpenNext, cost, foundKey, itemStars, maxLevel, nextPrice, zoneCleared, zoneFoundCount, zoneItems, zoneStars, ZONES_PER_WORLD, startsWorld, worldOf,
  type ItemDef, type Progress, type UpgradeKey,
} from "./economy";
import { getLang, setLang, short, t, worldLabel, worldName, zoneName, type Lang } from "./i18n";
import { sound } from "./audio";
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
  onPick: (def: ItemDef) => void;        // the book: an item of an earlier zone picked to keep crushing
  onUnpin: () => void;
  freeOk: (key: UpgradeKey) => boolean;  // a watched ad may give this upgrade for free right now
  onFree: (key: UpgradeKey) => void;
  icon: (def: ItemDef, cycle: number) => string; // data URL
  iconLater: (def: ItemDef) => Promise<string>; // the same, drawn without stalling the game
  quick: () => boolean; // fever: the lever answers at once, and a tap while the press is busy is kept for the next item
  canQueue: () => boolean; // the crush is over and the next item is on its way: a tap now presses it as soon as it lands
};

export function createHud(h: HudHandlers) {
  const el = {
    money: $("money"), dex: $("dex"), dexMax: $("dexMax"), name: $("objName"), badge: $("objBadge"),
    meter: $("meter"), lever: $("lever"), knob: $("knob"), sheet: $("sheet"),
    tut: $("tut"), tutSpot: $("tutSpot"), tutHand: $("tutHand"), tutText: $("tutText"),
    book: $("book"), bookGrid: $("bookGrid"), bookTitle: $("bookTitle"),
    next: $<HTMLButtonElement>("nextBtn"), nextSub: $("nextSub"),
  };
  el.dexMax.textContent = String(ITEMS.length);
  let lastP: Progress | null = null;
  let comingShown = ""; // which silhouette the Next button shows (icons are baked once per item)
  // refresh() runs on the very frame an item gives way, so the silhouette is drawn later, once the press rests and
  // waits for the lever (iconLater: no stall); the old picture stays until then.
  let comingTimer = 0;
  function bakeComingLater(def: ItemDef, cycle: number, key: string) {
    clearTimeout(comingTimer);
    const tryNow = () => {
      if (key !== comingShown) return;
      if (!h.canPull()) { comingTimer = window.setTimeout(tryNow, 300); return; }
      void h.iconLater(def).then((url) => { if (key === comingShown) ($("nextIcon") as HTMLImageElement).src = url; });
    };
    comingTimer = window.setTimeout(tryNow, 600);
  }

  // ---- wipe hint: the first juice on the lens shows a hand wiping it, until the player has wiped once ----
  const WIPE_KEY = "hydraulic-press-wiped";
  let wipeLearned = storage.get(WIPE_KEY) === "1", wipeOn: HTMLElement | null = null;
  const wipeBox = document.createElement("div"); wipeBox.className = "wipe-hint"; wipeBox.hidden = true;
  wipeBox.innerHTML = `<div class="tut-text"></div><div class="tut-hand swipe">${el.tutHand.innerHTML}</div>`;
  document.body.appendChild(wipeBox);
  const followWipe = () => {
    const sp = wipeOn;
    if (!sp || !sp.isConnected || wipeLearned) { wipeOn = null; wipeBox.hidden = true; return; }
    // kept clear of the name bar on top and the buttons at the bottom
    const r = sp.getBoundingClientRect(), cx = clamp(r.left + r.width / 2, 70, innerWidth - 70), cy = clamp(r.top + r.height / 2, 150, innerHeight - 170);
    (wipeBox.lastElementChild as HTMLElement).style.cssText = `left:${cx - 23}px;top:${cy - 5}px`;
    const txt = wipeBox.firstElementChild as HTMLElement;
    txt.textContent = t("tutWipe"); txt.style.left = clamp(cx - 50, 12, innerWidth - 130) + "px"; txt.style.top = cy - 74 + "px";
    requestAnimationFrame(followWipe);
  };

  // ---- first-run tutorial ----
  let tutDone = Number(storage.get(TUT_KEY) ?? "0") || 0;
  let tutStep: "lever" | "upgrade" | null = null;
  let tutUp = "Spd"; // the upgrade the hint points at: whichever the player can buy first (Speed costs least at the start)
  const tutTarget = () => (tutStep === "lever" ? el.lever : tutStep === "upgrade" ? $("up" + tutUp) : null);
  function placeTutorial() {
    const target = tutTarget();
    if (!target) return;
    const r = target.getBoundingClientRect(), pad = 8;
    Object.assign(el.tutSpot.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    el.tutHand.className = "tut-hand tap"; // the lever also answers a plain tap: point at a tap, the easiest thing to copy (owner, 2026-11-27)
    // the fingertip (23, 5 in the 56 px hand) rests on the middle of the knob, or of the button
    const k = tutStep === "lever" ? $("knob").getBoundingClientRect() : r;
    // landscape: the upgrade buttons are a column, so the space above this one is the Speed button
    const column = tutStep === "upgrade" && matchMedia("(orientation: landscape) and (max-height: 600px)").matches;
    // in the column the fingertip taps the button's lower edge, so the hand hangs below it and its words stay readable
    const tipY = column ? r.bottom - 9 : k.top + k.height / 2;
    Object.assign(el.tutHand.style, { left: k.left + k.width / 2 - 23 + "px", top: tipY - 5 + "px" });
    el.tutText.textContent = tutStep === "lever" ? t("tutLever") : t("tutUpgrade");
    el.tutText.style.removeProperty("left"); el.tutText.style.removeProperty("right");
    el.tut.classList.toggle("soft", tutStep === "upgrade"); // the second hint does not dim the screen (crushes go on under it)
    if (tutStep === "lever" && r.left > innerWidth * 0.5) {
      el.tutText.style.right = innerWidth - r.left + 18 + "px";
      el.tutText.style.top = k.top + k.height / 2 - 18 + "px"; // level with the knob the hand is on
    } else if (column) {
      el.tutText.style.left = r.right + 40 + "px"; // beside the button, past the hand
      el.tutText.style.top = r.top + r.height / 2 - 16 + "px";
    } else {
      el.tutText.style.left = clamp(r.left, 16, innerWidth - 200) + "px";
      el.tutText.style.top = Math.max(16, r.top - 52) + "px";
    }
  }
  // The lever and buttons can still move after the hint appears (fonts arriving, the lever sliding into place, a
  // resize), so the hand follows its target every frame while the hint is up instead of being placed once.
  let tutRaf = 0;
  const followTutorial = () => { tutRaf = 0; if (!tutStep || el.tut.hidden) return; placeTutorial(); tutRaf = requestAnimationFrame(followTutorial); };
  function showTutorial(step: "lever" | "upgrade") { tutStep = step; el.tut.hidden = false; placeTutorial(); if (!tutRaf) tutRaf = requestAnimationFrame(followTutorial); }
  function finishTutorial(level: number) {
    tutDone = Math.max(tutDone, level); storage.set(TUT_KEY, String(tutDone));
    tutStep = null; el.tut.hidden = true;
  }

  // ---- upgrades and the next-zone button ----
  const rows: [string, UpgradeKey][] = [["Spd", "spd"], ["Inc", "inc"]];
  for (const [k, key] of rows) {
    const b = $("up" + k);
    // a tap buys one level; holding keeps buying (owner, 2026-11-30), faster the longer it is held, until gold runs out
    let holdTimer = 0, held = false, repeats = 0;
    const stopHold = () => { clearTimeout(holdTimer); holdTimer = 0; };
    const repeat = () => {
      if (b.classList.contains("free") || !h.onBuy(key)) { stopHold(); return; }
      held = true; repeats++;
      if (tutStep === "upgrade") finishTutorial(2);
      holdTimer = window.setTimeout(repeat, Math.max(60, 200 - repeats * 15));
    };
    b.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); h.onFirstGesture();
      held = false; repeats = 0; stopHold();
      if (!b.classList.contains("free")) holdTimer = window.setTimeout(repeat, 420);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, stopHold);
    addEventListener("pointerup", stopHold); // the button may turn disabled under the finger when gold runs out
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (held) { held = false; return; } // the hold already bought
      if (b.classList.contains("free")) { h.onFree(key); return; }
      if (h.onBuy(key) && tutStep === "upgrade") finishTutorial(2);
    });
    b.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press on a phone must not open a menu
  }
  el.next.addEventListener("pointerdown", (e) => { e.stopPropagation(); h.onFirstGesture(); });
  // Not ready yet: the button stays tappable (aria-disabled, not disabled, which swallows the tap) and wiggles, so a tap
  // is answered with "not yet" instead of nothing.
  el.next.addEventListener("click", (e) => {
    e.stopPropagation();
    if (el.next.getAttribute("aria-disabled") === "true") { el.next.classList.remove("wiggle"); void el.next.offsetWidth; el.next.classList.add("wiggle"); return; }
    h.onNext();
  });

  // ---- lever: tap it, or pull the knob down ----
  const travel = () => el.lever.clientHeight - 64;
  let drag: { y: number; t: number; id: number; moved: number } | null = null;
  let locked = false, queued = false;
  const setKnob = (y: number, mode: "none" | "pull" | "spring") => {
    el.knob.classList.toggle("pull", mode === "pull");
    el.knob.classList.toggle("spring", mode === "spring");
    el.knob.style.transform = `translateY(${y}px)`;
  };
  // Fever: every tap flicks the knob down and back up on its own (owner, 2026-11-30: mashing in fever should show the
  // lever going up and down), instead of the knob sitting at the bottom while queued taps replay.
  let flicker: Animation | null = null;
  const flick = () => {
    flicker?.cancel();
    setKnob(0, "none");
    const d = Math.round(travel() * 0.5); // a short pump, half the stroke, so fast mashing never cuts a stroke off (owner's pick)
    flicker = el.knob.animate(
      [{ transform: "translateY(0px)" }, { transform: `translateY(${d}px)`, offset: 0.35, easing: "cubic-bezier(0.25, 1.3, 0.5, 1)" }, { transform: "translateY(0px)" }],
      { duration: 100, easing: "cubic-bezier(0.55, 0, 0.9, 0.5)" });
  };
  // Outside fever the knob springs back up as soon as the press has started (owner, 2026-11-30: it stayed down for the
  // whole crush, so a tap made then fired the next press with the knob never seen coming up). The lever stays dimmed
  // while the press is busy; a tap that is kept for the next item pumps the knob, so every press that happens was seen.
  let springBack = 0;
  const pull = (mul: number, fromTap: boolean, replay = false) => {
    if (locked) { const keep = h.quick() || h.canQueue(); if (keep) queued = true; if (fromTap && keep) flick(); return; }
    if (!h.canPull()) { setKnob(0, "spring"); return; }
    locked = true; el.lever.classList.add("locked");
    if (tutStep === "lever") finishTutorial(1);
    if (h.quick()) { if (fromTap && !replay) flick(); else setKnob(0, "spring"); } // a replayed tap already flicked when it was made // a pull-down in fever springs straight back
    else if (replay) flick(); // the kept tap already pumped the knob when it was made; a short pump again as it fires
    else { setKnob(travel(), "pull"); clearTimeout(springBack); springBack = window.setTimeout(() => { if (!drag && !h.quick()) setKnob(0, "spring"); }, PULL_MS + 90); }
    if (fromTap) setTimeout(() => h.onPull(mul), h.quick() ? 40 : PULL_MS); // the lever reaches its stop, then the press moves
    else h.onPull(mul);
  };
  el.lever.addEventListener("pointerdown", (e) => {
    h.onFirstGesture();
    if (locked) { const keep = h.quick() || h.canQueue(); if (keep) { queued = true; flick(); } return; } // tapping ahead is kept (fever, or the next item on its way), and the knob shows it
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
  // volume sliders: music and sounds, kept on this device (0..100)
  for (const [id, kind] of [["volMusic", "music"], ["volSfx", "sfx"]] as const) {
    const input = $(id) as HTMLInputElement, key = "hydraulic-press-vol-" + kind;
    const saved = Number(storage.get(key) ?? "100");
    input.value = String(Number.isFinite(saved) ? Math.max(0, Math.min(100, saved)) : 100);
    sound.setVolume(kind, Number(input.value) / 100);
    input.addEventListener("input", () => { sound.setVolume(kind, Number(input.value) / 100); storage.set(key, input.value); });
    input.addEventListener("change", () => { if (kind === "sfx") sound.fx("coins-fountain", 0.5); }); // let go: a sample at the new level
  }
  $("gear").addEventListener("click", () => { el.sheet.hidden = false; $(getLang() === "en" ? "langEn" : "langKo").focus(); });
  $("sheetClose").addEventListener("click", () => { el.sheet.hidden = true; });
  el.sheet.addEventListener("click", (e) => { if (e.target === el.sheet) el.sheet.hidden = true; });
  for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) {
    b.addEventListener("click", () => { setLang(b.dataset.lang as Lang); h.onLangChange(); });
  }

  // ---- collection book: found items in colour, the rest as dark silhouettes ----
  let bookJob = 0;
  let bookSeen: IntersectionObserver | null = null;
  // the book opens where it was left (owner, 2026-11-30): its scroll is kept across closing and redrawing
  let bookScroll = 0, bookDrawing = false;
  el.bookGrid.addEventListener("scroll", () => { if (!bookDrawing && !el.book.hidden) bookScroll = el.bookGrid.scrollTop; }, { passive: true });
  function renderBook() {
    const p = lastP;
    if (!p) return;
    const job = ++bookJob;
    bookSeen?.disconnect();
    const wn = worldName(p.cycle);
    el.bookTitle.textContent = (wn ? wn + " " : "") + t("dex") + " " + ITEMS.filter((o) => p.found.has(foundKey(p.cycle, o.id))).length + "/" + ITEMS.length;
    bookDrawing = true;
    el.bookGrid.innerHTML = "";
    const cells = new Map<Element, { img: HTMLImageElement; def: ItemDef }>();
    for (let z = 0; z < ZONES; z++) {
      if (startsWorld(z)) { // the zones are grouped by world: WORLD 2  37/100
        const wh = document.createElement("div"); wh.className = "book-world";
        let n = 0; for (let k = z; k < z + ZONES_PER_WORLD; k++) n += zoneFoundCount(p, k);
        wh.textContent = `${worldLabel(worldOf(z))}  ${n}/${ZONES_PER_WORLD * PER_ZONE}`;
        el.bookGrid.appendChild(wh);
      }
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
        // an item of another zone can be picked: it keeps coming onto the plate until "this zone" is tapped (in play only
        // earlier zones are found; the test menu can open the whole book)
        if (found) {
          cell.classList.add("pick"); cell.tabIndex = 0; cell.setAttribute("role", "button");
          const pick = () => { el.book.hidden = true; bookSeen?.disconnect(); h.onPick(def); };
          cell.addEventListener("click", pick);
          cell.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
        }
        el.bookGrid.appendChild(cell);
        cells.set(cell, { img, def });
      }
    }
    // Icons are drawn only for the cells on screen (and a row or two around them), in page order, by a time budget
    // per frame, so the book opens at once and scrolling stays smooth; the game behind it keeps its frame rate.
    const seen = new Set<Element>(); // on screen and not drawn yet (a Set keeps the page order)
    let pumping = false;
    const pump = () => {
      pumping = false;
      if (job !== bookJob || el.book.hidden) return;
      const t0 = performance.now();
      for (const cell of seen) {
        if (performance.now() - t0 > 6) break;
        const c = cells.get(cell)!;
        c.img.src = h.icon(c.def, p.cycle);
        seen.delete(cell); io.unobserve(cell);
      }
      if (seen.size) { pumping = true; requestAnimationFrame(pump); }
    };
    const io = bookSeen = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }
      if (seen.size && !pumping) { pumping = true; requestAnimationFrame(pump); }
    }, { root: el.bookGrid, rootMargin: "120px 0px" });
    for (const cell of cells.keys()) io.observe(cell);
    el.bookGrid.scrollTop = bookScroll;
    bookDrawing = false;
  }
  $("dexBtn").addEventListener("click", () => { el.book.hidden = false; renderBook(); });
  $("pinOff").addEventListener("pointerdown", (e) => e.stopPropagation());
  $("pinOff").addEventListener("click", (e) => { e.stopPropagation(); h.onUnpin(); });
  $("bookClose").addEventListener("click", () => { el.book.hidden = true; bookSeen?.disconnect(); });
  el.book.addEventListener("click", (e) => { if (e.target === el.book) { el.book.hidden = true; bookSeen?.disconnect(); } });

  let shown: { title: () => string; badge: Badge } | null = null;
  const badgeText = (b: Badge) => (b === "new" ? t("isNew") : b === "today" ? t("today") : "");
  /** Keep the item name on one line: shrink the type until it fits beside the badge. */
  function fitName() {
    el.name.style.removeProperty("font-size");
    const row = el.name.parentElement!; // the row's own width: as wide as the gauge in portrait, wider in landscape
    const avail = row.clientWidth - (el.badge.hidden ? 0 : el.badge.offsetWidth + 8);
    const need = el.name.scrollWidth;
    if (avail > 0 && need > avail) el.name.style.fontSize = Math.max(11, parseFloat(getComputedStyle(el.name).fontSize) * (avail / need)) + "px";
  }
  // Gold that is still flying to the counter as coins is held back from the number until each coin lands.
  let pendingGold = 0;
  const moneyBox = el.money.parentElement as HTMLElement;
  /** A long gold number shrinks to the room left of the book and the gear (they never move or wrap). */
  function fitMoney() {
    moneyBox.style.removeProperty("font-size");
    const gap = 8, have = moneyBox.clientWidth - gap, need = moneyBox.scrollWidth - gap;
    if (have > 0 && need > have) moneyBox.style.fontSize = Math.max(14, parseFloat(getComputedStyle(moneyBox).fontSize) * (have / need) * 0.97) + "px";
  }
  let moneyLen = -1;
  const showMoney = () => {
    if (!lastP) return;
    const s = short(Math.max(0, lastP.money - pendingGold));
    el.money.textContent = s;
    if (s.length !== moneyLen) { moneyLen = s.length; fitMoney(); } // measure only when the number gets longer or shorter
  };
  // the display font arrives after the first item is shown: fit again once it (or any piece of it) has loaded
  const refit = () => { fitName(); fitMoney(); };
  document.fonts?.addEventListener?.("loadingdone", refit);
  document.fonts?.ready.then(refit);
  const bump = (node: HTMLElement) => { node.classList.remove("bump"); void node.offsetWidth; node.classList.add("bump"); };

  const api = {
    applyLang(p: Progress) {
      document.documentElement.lang = getLang();
      $("dexLbl").textContent = t("dex"); $("dexBtn").setAttribute("aria-label", t("dex")); // the word is hidden on narrow phones
      $("tSpd").textContent = t("speed"); $("tInc").textContent = t("income"); $("tNext").textContent = t("next");
      $("leverTag").textContent = t("go"); el.lever.setAttribute("aria-label", t("leverAria"));
      $("feverTag").textContent = $("feverBar").classList.contains("on") ? t("fever") : t("feverTag");
      $("sheetTitle").textContent = t("settings"); $("langLbl").textContent = t("language");
      $("musicLbl").textContent = t("music"); $("sfxLbl").textContent = t("sounds"); $("pinOffTxt").textContent = t("pinBack");
      $("sheetClose").setAttribute("aria-label", t("close")); $("gear").setAttribute("aria-label", t("settings"));
      $("bookClose").setAttribute("aria-label", t("close"));
      for (const b of document.querySelectorAll<HTMLButtonElement>(".lang")) b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
      if (shown) api.showItem(shown.title, shown.badge);
      api.refresh(p);
      placeTutorial();
      if (!el.book.hidden) renderBook();
    },
    /** A picked item from the book is on: show the button that goes back to this zone's items. */
    showPin(on: boolean) { $("pinOff").hidden = !on; },
    refresh(p: Progress) {
      lastP = p;
      showMoney();
      el.dex.textContent = String(ITEMS.filter((o) => p.found.has(foundKey(p.cycle, o.id))).length);
      for (const [k, key] of rows) {
        $("lv" + k).textContent = "Lv." + p[key];
        const maxed = p[key] >= maxLevel[key];
        const c = cost[key](p);
        // short of gold: now and then the button offers the level for a watched ad instead
        const free = tutDone >= 2 && !maxed && p.money < c && h.freeOk(key); // never while the tutorial points here
        const btn = $("up" + k) as HTMLButtonElement;
        btn.classList.toggle("free", free);
        $("c" + k).textContent = maxed ? t("max") : free ? t("ad") + " · " + t("free") : short(c);
        $("c" + k).classList.toggle("cost", !maxed && !free); // a coin before the price: buying spends gold
        btn.disabled = maxed || (p.money < c && !free);
      }
      // next zone: locked until the zone's finale is crushed, then it shows its price
      const cleared = zoneCleared(p);
      el.next.classList.toggle("locked", !cleared);
      // until the zone is done the button shows what waits in the next zone (a silhouette) and the zone's Next bar;
      // with the bar full and the finale still to crush, it shows the finale
      el.nextSub.textContent = cleared ? short(nextPrice(p)) : "";
      el.nextSub.classList.toggle("cost", cleared); // opening the next zone spends gold too
      $("nextComing").hidden = cleared;
      if (!cleared) {
        const coming = p.open >= PER_ZONE ? zoneItems(p.zone)[PER_ZONE - 1] : zoneItems((p.zone + 1) % ZONES)[0];
        const key = p.cycle + ":" + coming.id;
        if (key !== comingShown) { comingShown = key; bakeComingLater(coming, p.cycle, key); }
        $("nextBar").style.width = Math.round(zoneProgress(p) * 100) + "%";
      }
      el.next.setAttribute("aria-disabled", String(!canOpenNext(p)));
      el.next.classList.toggle("ready", canOpenNext(p));
      // the upgrade hint comes the moment any upgrade is affordable, on that button (it was Gold only, 25 gold, while
      // Speed was already buyable at 8: a new player waited ~40 s for a hint that then pointed past the cheaper one)
      if (tutDone === 1 && !tutStep) {
        const first = rows.find(([, key]) => p[key] < maxLevel[key] && p.money >= cost[key](p));
        if (first) { tutUp = first[0]; showTutorial("upgrade"); }
      }
    },
    /** Juice landed on the lens: point a wiping hand at this splat (only until the player has wiped once). */
    wipeHint(splat: HTMLElement) {
      if (wipeLearned || wipeOn || tutStep === "lever") return;
      wipeOn = splat; wipeBox.hidden = false; requestAnimationFrame(followWipe);
    },
    /** The player wiped the lens: the hint is never shown again. */
    wiped() {
      if (wipeLearned) return;
      wipeLearned = true; storage.set(WIPE_KEY, "1"); wipeOn = null; wipeBox.hidden = true;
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
        if (pop && k === pop - 1) { star.classList.remove("earned"); void star.offsetWidth; star.classList.add("earned"); } // not "pop": that is the gold popup's class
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
    meter(ratio: number) {
      el.meter.style.width = (ratio * 100).toFixed(1) + "%";
      el.meter.parentElement!.classList.toggle("idle", ratio <= 0); // empty at rest: faded, so it does not read as an empty bar
    },
    resetLever() {
      if (drag) return;
      locked = false; el.lever.classList.remove("locked"); setKnob(0, "spring");
      if (queued) { queued = false; setTimeout(() => pull(1.3, true, true), 0); } // the tap made while the press was busy
    },
    /** Keep the lever bolted beside the press's right pillar (screen position comes from the 3D camera). */
    placeLever(sx: number, sy: number, w: number, hgt: number) {
      const lw = el.lever.offsetWidth, lh = el.lever.offsetHeight, gut = w < 360 ? 4 : 12; // narrow phones: hug the edge (slimmer lever in style.css)
      // wide screens: away from the pillar, a quarter of the way toward the right edge (owner: it sat too central)
      const extra = w > hgt ? clamp((w - sx) * 0.25, 0, 220) : 0;
      const left = clamp(sx + 10 + extra, gut, w - lw - gut);
      // stay above the bottom buttons only where the lever would actually sit over them (not in landscape)
      const bu = $("bottomUi").firstElementChild!.getBoundingClientRect();
      const over = left < bu.right && left + lw > bu.left;
      const maxTop = hgt - lh - (over ? hgt - bu.top + 8 : gut);
      const top = clamp(sy - lh + 24, Math.min(104, Math.max(8, maxTop)), Math.max(8, maxTop));
      el.lever.style.left = left + "px";
      el.lever.style.top = top + "px";
      // the fever gauge stands upright right above the lever, centred on it (FEVER written between the two)
      const fb = $("feverBar"), fw = fb.offsetWidth, fh = fb.offsetHeight;
      fb.style.left = clamp(left + lw / 2 - fw / 2, gut, w - fw - gut) + "px";
      fb.style.top = Math.max(gut, top - fh - 6) + "px";
      setKnob(locked ? travel() : 0, "none");
      placeTutorial();
      fitName(); fitMoney();
    },
    /** Hold gold back from the counter until its coins land (see juice.coins). */
    holdGold(n: number) { pendingGold += n; showMoney(); },
    landGold(n: number) { pendingGold = Math.max(0, pendingGold - n); showMoney(); bump(moneyBox); },
    bumpDex() { bump($("dexBtn")); },
    bumpNext() { bump(el.next); },
    /** The lever is the fever gauge: it fills with every crush (level 0..1); in fever it burns rainbow and runs down. */
    fever(level: number, on: boolean) {
      $("feverFill").style.height = Math.round(Math.max(0, Math.min(1, level)) * 100) + "%";
      const bar = $("feverBar");
      bar.classList.toggle("on", on);
      bar.classList.toggle("hot", !on && level >= 0.75); // nearly full: it starts to glow
      $("feverTag").textContent = on ? t("fever") : t("feverTag");
      el.lever.classList.toggle("fever", on);
      document.body.classList.toggle("fever", on);
    },
    /** Something just went into the gauge: it gives a little jolt. */
    bumpLever() { bump($("feverBar")); },
    nextTarget: () => el.next,
    moneyTarget: () => moneyBox,
    dexTarget: () => $("dexBtn"),
    popup(text: string, x: number, y: number, big: boolean, kind = "") {
      const d = document.createElement("div"); d.className = "pop" + (big ? " big" : "") + (kind ? " " + kind : "");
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
