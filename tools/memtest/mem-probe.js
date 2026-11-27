// Loaded before the game. Counts timers, rAF requests, audio, WebGL contexts and listeners.
// From the owner's MEMORY_AUDIT_GUIDE.md. Measurement only: never part of the game build.
(() => {
  if (window.__memProbe) return;
  const W = window;
  const P = (W.__memProbe = {
    intervals: new Set(), timeouts: new Set(), rafPerSec: 0,
    audioCreated: 0, audioContexts: 0, activeBufferSources: 0, webglContexts: 0,
    listeners: new Map(),
  });
  const _si = W.setInterval, _ci = W.clearInterval, _st = W.setTimeout, _ct = W.clearTimeout;
  const clear = (id) => { P.intervals.delete(id); P.timeouts.delete(id); };
  W.setInterval = function (...a) { const id = _si.apply(this, a); P.intervals.add(id); return id; };
  W.setTimeout = function (fn, ...rest) {
    let id;
    const wrapped = typeof fn === "function" ? function (...x) { P.timeouts.delete(id); return fn.apply(this, x); } : fn;
    id = _st.call(this, wrapped, ...rest); P.timeouts.add(id); return id;
  };
  W.clearInterval = function (id) { clear(id); return _ci.call(this, id); };
  W.clearTimeout = function (id) { clear(id); return _ct.call(this, id); };
  // rAF requests per second: twice the refresh rate means two loops are running
  const _raf = W.requestAnimationFrame; let frames = 0;
  W.requestAnimationFrame = function (cb) { frames++; return _raf.call(this, cb); };
  _si.call(W, () => { P.rafPerSec = frames; frames = 0; }, 1000);
  const _add = EventTarget.prototype.addEventListener, _rem = EventTarget.prototype.removeEventListener;
  const name = (t) => t === W ? "window" : t === document ? "document" : (t && (t.nodeName || (t.constructor && t.constructor.name))) || "?";
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (fn) { const k = name(this) + ":" + type; P.listeners.set(k, (P.listeners.get(k) || 0) + 1); }
    return _add.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    if (fn) { const k = name(this) + ":" + type; P.listeners.set(k, (P.listeners.get(k) || 0) - 1); }
    return _rem.call(this, type, fn, o);
  };
  const media = [];
  const _Audio = W.Audio;
  W.Audio = function (...a) { P.audioCreated++; return new _Audio(...a); };
  W.Audio.prototype = _Audio.prototype;
  const _play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (!this.__probeSeen) { this.__probeSeen = 1; media.push(new WeakRef(this)); }
    return _play.call(this);
  };
  for (const k of ["AudioContext", "webkitAudioContext"]) {
    const C = W[k]; if (!C) continue;
    W[k] = class extends C { constructor(...a) { super(...a); P.audioContexts++; } };
  }
  if (W.AudioBufferSourceNode) {
    const _start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      P.activeBufferSources++;
      _add.call(this, "ended", () => { P.activeBufferSources--; }, { once: true });
      return _start.apply(this, a);
    };
  }
  const _gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...r) {
    const ctx = _gc.call(this, type, ...r);
    if (ctx && /webgl/i.test(type) && !this.__probeGL) { this.__probeGL = 1; P.webglContexts++; }
    return ctx;
  };
  P.snapshot = () => {
    const playing = media.filter((r) => { const e = r.deref(); return e && !e.paused; }).length;
    const listeners = {};
    for (const [k, v] of P.listeners) if (v > 0) listeners[k] = v;
    return {
      intervals: P.intervals.size, timeouts: P.timeouts.size, rafPerSec: P.rafPerSec,
      audioCreated: P.audioCreated, playingMedia: playing, activeBufferSources: P.activeBufferSources,
      audioContexts: P.audioContexts, webglContexts: P.webglContexts,
      domNodes: document.getElementsByTagName("*").length,
      listenerTotal: Object.values(listeners).reduce((a, b) => a + b, 0),
    };
  };
})();
