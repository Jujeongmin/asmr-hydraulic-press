// Screen-space juice drawn with DOM nodes over the 3D view: coins that fly to the gold counter, juice hitting the
// lens, impact flash and rays, comic word stamps, confetti, the picture of a newly found item flying into the book.
// Every node removes itself when its animation ends. With reduced motion only the essentials remain.
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createJuice(calm: boolean) {
  const node = (cls: string, parent: HTMLElement, tag = "div") => {
    const d = document.createElement(tag); d.className = cls; parent.appendChild(d); return d;
  };
  // under = above the 3D view but below the HUD; over = above the HUD (things that fly to a counter)
  const under = document.createElement("div"); under.className = "fx-under";
  document.getElementById("stage")!.after(under);
  const over = node("fx-over", document.body);
  const vig = node("vig", under);
  node("fever-edge", under); // glows round the screen while a fever runs (style.css: body.fever)
  let vigShown = 0;
  const splats = new Set<HTMLElement>(); // juice and crumbs on the lens that a finger can still wipe
  const MAX_SPLATS = 36; // past this the oldest go (fever crushes several a second)
  /** Something stuck on the lens: a holder (which a finger stroke smears away, see wipe) round the thing itself. */
  const stick = (cls: string, css: string) => {
    if (splats.size >= MAX_SPLATS) {
      const oldest = splats.values().next().value as HTMLElement; splats.delete(oldest);
      play(oldest, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    }
    const hold = node("lens-hold", under), el = node(cls, hold);
    el.style.cssText = css; splats.add(hold);
    return el;
  };
  /** It lands, clings for about ten seconds creeping down by `slide` px, then slides off and fades. */
  const cling = (el: HTMLElement, slide: number, delay: number) => {
    const hold = el.parentElement!;
    play(el, [
      { transform: "translate(-50%,-50%) scale(0.2)", opacity: 0 },
      { transform: "translate(-50%,-50%) scale(1.08)", opacity: 0.95, offset: 0.012 },
      { transform: "translate(-50%,-50%) scale(1)", opacity: 0.93, offset: 0.025 },
      { transform: `translate(-50%, calc(-50% + ${slide * 0.35}px)) scale(1,1.05)`, opacity: 0.9, offset: 0.8 },
      { transform: `translate(-50%, calc(-50% + ${slide * 2.2}px)) scale(1,1.15)`, opacity: 0 },
    ], { duration: rand(9000, 12000), delay }, () => { splats.delete(hold); hold.remove(); });
  };
  const play = (el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions, done?: () => void) => {
    const a = el.animate(frames, { fill: "both", ...opts });
    const end = () => { el.remove(); done?.(); };
    a.onfinish = end; a.oncancel = end;
  };

  return {
    /** Darken the edges while the camera is close (k = 0..1). */
    vignette(k: number) {
      if (Math.abs(k - vigShown) < 0.02) return;
      vigShown = k; vig.style.opacity = (k * 0.8).toFixed(2);
    },
    flash(x: number, y: number, strength: number) {
      if (calm) return;
      const f = node("flash", under); f.style.setProperty("--x", x + "px"); f.style.setProperty("--y", y + "px");
      play(f, [{ opacity: strength }, { opacity: 0 }], { duration: 240, easing: "ease-out" });
    },
    rays(x: number, y: number) {
      if (calm) return;
      const r = node("rays", under); r.style.left = x + "px"; r.style.top = y + "px";
      play(r, [{ transform: "scale(0.45) rotate(0deg)", opacity: 0.95 }, { transform: "scale(1.5) rotate(14deg)", opacity: 0 }],
        { duration: 420, easing: "cubic-bezier(.2,.7,.3,1)" });
    },
    /** Juice hits the lens: n splats that stick there (the lens stays dirty for a good while, so a finger can wipe it),
     *  creep down a little, and only then slide off and fade. */
    lens(color: number, n: number): HTMLElement | null {
      if (calm) return null;
      let first: HTMLElement | null = null, bestD = 1e9; // the big splat nearest the middle (the wipe hint points at it)
      const unit = Math.min(innerWidth, innerHeight) / 400;
      for (let i = 0; i < n; i++) {
        const big = i < Math.ceil(n / 3); // a few big ones, the rest smaller spots and specks
        const size = (big ? rand(70, 130) : rand(26, 70)) * unit;
        const lx = rand(4, 96), ly = rand(12, 82);
        const s = stick("lens", `left:${lx}%;top:${ly}%;width:${size}px;height:${size}px;--c:${hex(color)}`);
        const dm = Math.abs(lx - 50) + Math.abs(ly - 50);
        if (big && dm < bestD) { bestD = dm; first = s; }
        const blob = (cls: string, x: number, y: number, w: number, h = w) => {
          node(cls, s, "i").style.cssText = `left:${x - w / 2}%;top:${y - h / 2}%;width:${w}%;height:${h}%`;
        };
        blob("", 50, 50, 100);
        for (let k = 0, m = 4 + Math.floor(rand(0, 5)); k < m; k++) {
          const a = rand(0, 6.28), d = rand(42, 66);
          blob("", 50 + Math.cos(a) * d, 50 + Math.sin(a) * d, rand(18, 46));
        }
        for (let k = 0, m = big ? 1 + Math.floor(rand(0, 2)) : 0; k < m; k++) { // droplets flung off the edge
          const a = rand(0, 6.28), d = rand(85, 120);
          blob("", 50 + Math.cos(a) * d, 50 + Math.sin(a) * d, rand(8, 14));
        }
        const dh = rand(45, 110);
        if (big || Math.random() < 0.5) blob("drip", rand(35, 65), 82 + dh / 2, rand(12, 20), dh);
        blob("hl", 34, 30, 26, 16);
        cling(s, rand(30, 90) * unit, i * 35);
      }
      return first;
    },
    /** Crumbs and powder stick to the lens (brittle and powdery things): small bits in the item's own colours. */
    crumbs(colors: number[], n: number, powder = false) {
      if (calm || !colors.length) return;
      const unit = Math.min(innerWidth, innerHeight) / 400;
      const p = () => rand(0, 100).toFixed(0) + "% " + rand(0, 100).toFixed(0) + "%";
      for (let i = 0; i < n; i++) {
        const size = (powder ? rand(40, 90) : rand(11, 28)) * unit, c = hex(colors[i % colors.length]);
        const look = powder ? `border-radius:50%;background:radial-gradient(circle, ${c}cc 0%, ${c}66 45%, transparent 70%)`
          : `background:${c};clip-path:polygon(${p()},${p()},${p()},${p()},${p()})`;
        const s = stick("lens-bit", `left:${rand(6, 94)}%;top:${rand(14, 80)}%;width:${size}px;height:${size}px;${look}`);
        cling(s, rand(6, 24) * unit, i * 20);
      }
    },
    /** A finger stroke from (x0, y0) to (x1, y1) over the lens: every splat it crosses smears along the stroke and is
     *  gone. Returns how many it wiped. */
    wipe(x0: number, y0: number, x1: number, y1: number): number {
      let wiped = 0, smear: string | null = null;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      for (const hold of splats) {
        const r = (hold.firstElementChild as HTMLElement | null)?.getBoundingClientRect();
        if (!r || r.width < 2 || +getComputedStyle(hold.firstElementChild!).opacity < 0.15) continue; // already sliding off
        // nearest point of the stroke to the splat's centre, within its radius
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / (len * len)));
        if (Math.hypot(x0 + dx * t - cx, y0 + dy * t - cy) > Math.max(r.width * 0.55, 22)) continue; // a fingertip is never smaller than that
        splats.delete(hold); wiped++;
        const ux = dx / len, uy = dy / len, push = Math.min(140, 40 + len * 2), ang = Math.atan2(uy, ux);
        hold.style.transformOrigin = `${cx}px ${cy}px`;
        play(hold, [
          { transform: "translate(0,0)", opacity: 1, filter: "blur(0px)" },
          { transform: `translate(${ux * push * 0.4}px,${uy * push * 0.4}px) rotate(${ang}rad) scale(1.5,0.5) rotate(${-ang}rad)`, opacity: 0.55, filter: "blur(2px)", offset: 0.35 },
          { transform: `translate(${ux * push}px,${uy * push}px) rotate(${ang}rad) scale(2.1,0.15) rotate(${-ang}rad)`, opacity: 0, filter: "blur(4px)" },
        ], { duration: 260, easing: "ease-out" });
        smear ??= getComputedStyle(hold.firstElementChild!).getPropertyValue("--c").trim() || "#ffffff";
      }
      if (smear && !calm) { // a wet streak where the finger went: it thins, glints once, and is gone
        const unit = Math.min(innerWidth, innerHeight) / 400, w = len + 34 * unit, h = rand(16, 24) * unit;
        const st = node("wipe-streak", under);
        st.style.cssText = `left:${(x0 + x1) / 2}px;top:${(y0 + y1) / 2}px;width:${w}px;height:${h}px;--c:${smear};transform:translate(-50%,-50%) rotate(${Math.atan2(dy, dx)}rad)`;
        node("", st, "i");
        play(st, [{ opacity: 0.85 }, { opacity: 0.6, offset: 0.4 }, { opacity: 0 }], { duration: rand(900, 1200), easing: "ease-in" });
      }
      return wiped;
    },
    /** A comic anger mark (the cross-shaped vein) pops up at (x, y): an item poked once too often. */
    anger(x: number, y: number) {
      if (calm) return;
      const m = node("anger", over); m.style.left = x + "px"; m.style.top = y + "px";
      m.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${[0, 90, 180, 270].map((r) =>
        `<path transform="rotate(${r} 20 20)" d="M14 6 Q16 14 7 15" />`).join("")}</svg>`;
      const tilt = rand(-15, 15), at = (sc: number) => `translate(-50%,-50%) rotate(${tilt}deg) scale(${sc})`;
      play(m, [
        { transform: at(0.2), opacity: 0 }, { transform: at(1.3), opacity: 1, offset: 0.15 }, { transform: at(0.95), offset: 0.3 },
        { transform: at(1.15), offset: 0.45 }, { transform: at(1), opacity: 1, offset: 0.75 }, { transform: at(1.05), opacity: 0 },
      ], { duration: 1000 });
    },
    /** Any juice on the lens right now (a finger can wipe it). */
    hasSplats: () => splats.size > 0,
    /** Bits of the broken thing fly out from (x, y), growing as they come at the lens, and off the screen. */
    debris(x: number, y: number, colors: number[], n: number) {
      if (calm || !colors.length) return;
      const unit = Math.min(innerWidth, innerHeight) / 400;
      for (let i = 0; i < n; i++) {
        const b = node("bit", under), size = rand(9, 24) * unit;
        const p = () => rand(0, 100).toFixed(0) + "% " + rand(0, 100).toFixed(0) + "%";
        b.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${hex(colors[i % colors.length])};clip-path:polygon(${p()},${p()},${p()})`;
        const a = rand(0, 6.28), d = rand(180, 520) * unit, grow = rand(1.4, 3.2), spin = rand(-540, 540);
        play(b, [
          { transform: "translate(-50%,-50%) scale(0.4) rotate(0deg)", opacity: 1, easing: "cubic-bezier(.1,.6,.4,1)" },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d * 0.7}px), calc(-50% + ${Math.sin(a) * d * 0.7 - 40 * unit}px)) scale(${grow}) rotate(${spin * 0.7}deg)`, opacity: 1, offset: 0.7 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 60 * unit}px)) scale(${grow * 1.1}) rotate(${spin}deg)`, opacity: 0 },
        ], { duration: rand(520, 900), delay: rand(0, 60) });
      }
    },
    /** n coins burst out at (x, y) and fly to `to`; `land` is called as each one arrives. */
    coins(x: number, y: number, to: HTMLElement, n: number, land: (i: number) => void) {
      if (calm) { for (let i = 0; i < n; i++) land(i); return; }
      const r = to.getBoundingClientRect(), tx = r.left + Math.min(18, r.width / 2) - x, ty = r.top + r.height / 2 - y;
      for (let i = 0; i < n; i++) {
        const c = node("coin", over); c.style.left = x + "px"; c.style.top = y + "px";
        const a = rand(0, 6.28), d = rand(46, 120), mx = Math.cos(a) * d, my = Math.sin(a) * d * 0.7 - 46;
        play(c, [
          { transform: "translate(0,0) scale(0.3)", easing: "cubic-bezier(.15,.8,.3,1)" },
          { transform: `translate(${mx}px,${my}px) scale(1.1)`, offset: 0.42, easing: "cubic-bezier(.6,0,.9,.5)" },
          { transform: `translate(${tx}px,${ty}px) scale(0.6)` },
        ], { duration: 700 + i * 10, delay: i * 40 }, () => land(i));
      }
    },
    /** A comic word slapped next to the item. */
    stamp(text: string, x: number, y: number, color: number) {
      if (calm) return;
      const s = node("stamp", over); s.textContent = text; // comic words sit above the HUD: never hidden behind a button (owner)
      s.style.left = x + "px"; s.style.top = y + "px"; s.style.setProperty("--c", hex(color));
      const tilt = rand(-12, 12), at = (dy: number, sc: number) => `translate(-50%,${dy}%) rotate(${tilt}deg) scale(${sc})`;
      play(s, [
        { transform: at(-50, 0.2), opacity: 0 },
        { transform: at(-50, 1.25), opacity: 1, offset: 0.18 },
        { transform: at(-50, 1), opacity: 1, offset: 0.3 },
        { transform: at(-70, 1), opacity: 1, offset: 0.75 },
        { transform: at(-90, 0.9), opacity: 0 },
      ], { duration: 900 });
    },
    /** Confetti thrown up from (x, y). */
    confetti(x: number, y: number, n: number) {
      if (calm) return;
      const cols = ["#ff4fa3", "#ffc928", "#46b0ff", "#7cd05a", "#ffffff", "#ff7a3c"];
      for (let i = 0; i < n; i++) {
        const c = node("conf", over); c.style.left = x + "px"; c.style.top = y + "px"; c.style.background = cols[i % cols.length];
        const a = rand(-2.6, -0.5), d = rand(120, 380), dx = Math.cos(a) * d, dy = Math.sin(a) * d, fall = rand(260, 520), spin = rand(-720, 720);
        play(c, [
          { transform: "translate(0,0) rotate(0deg)", opacity: 1, easing: "cubic-bezier(.1,.7,.3,1)" },
          { transform: `translate(${dx}px,${dy}px) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.35, easing: "cubic-bezier(.5,0,.9,.6)" },
          { transform: `translate(${dx * 1.25}px,${dy + fall}px) rotate(${spin}deg)`, opacity: 0 },
        ], { duration: rand(1300, 2100), delay: rand(0, 120) });
      }
    },
    /** An upgrade: a burst of sparks (or coins) pops out of the button at (x, y) and falls away. */
    burst(x: number, y: number, coins: boolean, n = 14) {
      if (calm) return;
      for (let i = 0; i < n; i++) {
        const c = node(coins ? "rain-coin" : "fly-star", over); c.style.left = x + "px"; c.style.top = y + "px";
        const a = rand(-2.9, -0.25), d = rand(60, 170), dx = Math.cos(a) * d, dy = Math.sin(a) * d, s = rand(0.5, 1);
        play(c, [
          { transform: `translate(-50%,-50%) scale(${s * 0.3})`, opacity: 1, easing: "cubic-bezier(.1,.7,.3,1)" },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${s})`, opacity: 1, offset: 0.45, easing: "cubic-bezier(.5,0,.9,.6)" },
          { transform: `translate(calc(-50% + ${dx * 1.2}px), calc(-50% + ${dy + 140}px)) scale(${s * 0.8})`, opacity: 0 },
        ], { duration: rand(650, 1000), delay: rand(0, 60) });
      }
    },
    /** Fever: one coin falls down the screen somewhere (decoration only, it pays nothing). */
    rain() {
      if (calm) return;
      const c = node("rain-coin", under); c.style.left = rand(2, 96) + "%";
      const s = rand(0.7, 1.3), drift = rand(-60, 60), spin = rand(-2, 2);
      play(c, [
        { transform: `translate(0,0) scale(${s}) rotateY(0turn)`, opacity: 0.95 },
        { transform: `translate(${drift}px,${innerHeight + 80}px) scale(${s}) rotateY(${spin}turn)`, opacity: 0.95 },
      ], { duration: rand(1300, 2100), easing: "cubic-bezier(.4,0,.9,.7)" });
    },
    /** A bright spark flies from (x, y) into `to` (the Next button: a surprise pushed the bar on). */
    star(x: number, y: number, to: HTMLElement, done: () => void) {
      if (calm) { done(); return; }
      const s = node("fly-star", over); s.style.left = x + "px"; s.style.top = y + "px";
      const r = to.getBoundingClientRect(), tx = r.left + r.width / 2 - x, ty = r.top + r.height / 2 - y;
      play(s, [
        { transform: "translate(0,0) scale(0.3)", easing: "cubic-bezier(.2,1.4,.4,1)" },
        { transform: "translate(0,-60px) scale(1.8)", offset: 0.3, easing: "cubic-bezier(.6,0,.8,.4)" },
        { transform: `translate(${tx}px,${ty}px) scale(0.8)` },
      ], { duration: 800 }, done);
    },
    /** A newly found item: its picture pops up, then flies into the collection button. */
    flyIcon(src: string, x: number, y: number, to: HTMLElement, done: () => void) {
      if (calm) { done(); return; }
      // decoded before it is shown: decoding the picture on its first frame stalled phones for a quarter of a second
      const pic = new Image(); pic.src = src;
      void pic.decode().catch(() => undefined).then(() => {
      const img = node("fly-icon", over, "img") as HTMLImageElement;
      img.src = src; img.style.left = x + "px"; img.style.top = y + "px";
      const r = to.getBoundingClientRect(), tx = r.left + r.width / 2 - x, ty = r.top + r.height / 2 - y;
      play(img, [
        { transform: "translate(0,0) scale(0.2)", opacity: 0, easing: "cubic-bezier(.2,1.4,.4,1)" },
        { transform: "translate(0,-40px) scale(1.25)", opacity: 1, offset: 0.25 },
        { transform: "translate(0,-46px) scale(1.15)", opacity: 1, offset: 0.55, easing: "cubic-bezier(.6,0,.8,.4)" },
        { transform: `translate(${tx}px,${ty}px) scale(0.25)`, opacity: 0.9 },
      ], { duration: 1050 }, done);
      });
    },
  };
}
export type Juice = ReturnType<typeof createJuice>;
