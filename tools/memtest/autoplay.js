// Plays the game by itself, the way a player would: pulls the lever whenever it is free, buys upgrades, claims
// the zone-clear card, opens the next zone. Injected by run.mjs. Measurement only.
(() => {
  if (window.__auto) return;
  const g = (id) => document.getElementById(id);
  const tap = (el) => { if (!el) return; const r = el.getBoundingClientRect();
    for (const t of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(t, { clientX: r.x + r.width / 2, clientY: r.y + 20, pointerId: 7, bubbles: true })); };
  window.__auto = { pulls: 0, on: true };
  setInterval(() => {
    if (!window.__auto.on) return;
    const claim = g("resultClaim"), result = g("result");
    if (result && !result.hidden && claim && !claim.disabled) { claim.click(); return; }
    for (const id of ["goldenOffer", "crateAd"]) { const b = g(id); if (b && !b.hidden && !b.disabled) { b.click(); return; } } // only with ?ads=mock
    for (const id of ["upInc", "upSpd", "nextBtn"]) { const b = g(id); if (b && !b.disabled) { b.click(); break; } }
    const lever = g("lever");
    if (lever && !lever.classList.contains("locked")) { tap(lever); window.__auto.pulls++; }
  }, 300);
})();
