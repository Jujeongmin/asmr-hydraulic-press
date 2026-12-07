// Sound: recorded clips only (public/sfx). Nothing is synthesized in code: no oscillators, no noise buffers,
// no generated reverb. If a clip is missing or still loading, that sound is simply skipped (silence).
// Memory: clips are short mono files. Decoded buffers live in a small LRU; core clips and loops stay pinned.
import type { Strain } from "./economy";

const BASE = `${import.meta.env.BASE_URL}sfx/`;
const CORE = ["lever-pull", "press-contact", "coins-small", "coins-big", "upgrade-ratchet", "press-boom"];
const MOTOR = "press-motor-loop-v2";
const STRAINS: Strain[] = ["wet", "crunch", "glass", "plastic"];
const strainFile = (k: Strain) => `strain-${k}`;
const isLoop = (name: string) => name === MOTOR || name.startsWith("strain-");
const MAX_ITEM_CLIPS = 24;
// Surprise and fever clips. Until they are recorded the files are missing and these moments are silent
// (the coin fountain falls back to the recorded coins-big clip).
const FX = ["surprise-reveal", "coins-fountain", "fever-start", "fever-end"];
// Toy sounds between crushes: poking the waiting item, wiping juice off the lens (short, pinned).
// One poke clip per kind of material (economy.ts pokeClip); each is a few KB.
const TOY = ["lens-wipe", ...["jelly", "squish", "taut", "crisp", "powder", "rubber", "hard", "glass", "plastic", "metal"].map((k) => "poke-" + k)];
export type FxClip = (typeof FX)[number];
// Background music: one long recorded track, streamed through an <audio> element (never decoded into memory:
// a decoded 2-minute stereo track would be ~40 MB). A missing file just means no music.
// The file is the intro plus one pass of the loop; the loop points come from PixelLab ("Cat Trio cafe theme (loop)").
const BGM = `${import.meta.env.BASE_URL}bgm/bgm-calm.mp3`;
const BGM_LOOP_START = 53.847, BGM_LOOP_END = 117.11;
const BGM_GAIN = 0.12; // well under the item clips: the item is the ASMR (0.16 until 2026-11-30: players found the sounds too quiet next to it)
const SFX_GAIN = 1.5;  // every clip goes through one bus, raised against the music (owner, 2026-11-30); the compressor keeps peaks from clipping

type Loop = { s: AudioBufferSourceNode; g: GainNode };
type PlayOpts = { gain?: number; rate?: number; delay?: number; fit?: number };

class Sound {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private decoder: BaseAudioContext | null = null;
  private buf = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<void>>();
  private pinned = new Set<string>([...CORE, MOTOR, ...STRAINS.map(strainFile), ...FX, ...TOY]);
  private bgm: HTMLAudioElement | null = null;
  private bgmGain: GainNode | null = null;
  private vol = { music: 1, sfx: 1 }; // the player's sliders (Settings), 0..1 on top of BGM_GAIN / SFX_GAIN
  private sfx: GainNode | null = null; // bus for every clip (items, press, coins, fx): the music bypasses it
  private order: string[] = []; // item clips, oldest first
  private motor: Loop | null = null;
  private strainLoop: (Loop & { kind: Strain; step: number }) | null = null;
  private motorKey = -1; // last motor state sent to the audio clock (only changes are scheduled)
  private motorRate = 1; // the motor runs faster with the machine (Speed level, golden press, fever)
  private queued = 0;    // one-shots started while the context was not running

  /** Decoding works before the first tap through an offline context; playback waits for the tap. */
  private getDecoder(): BaseAudioContext | null {
    if (this.ctx) return this.ctx;
    if (!this.decoder) {
      const OAC = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
      if (OAC) { try { this.decoder = new OAC(1, 1, 44100); } catch { this.decoder = null; } }
    }
    return this.decoder;
  }

  /** Fetch and decode one clip (once). Safe to call at any time. */
  load(name: string): Promise<void> {
    if (this.buf.has(name)) { this.touch(name); return Promise.resolve(); }
    const pending = this.loading.get(name);
    if (pending) return pending;
    const job = fetch(`${BASE}${name}.${isLoop(name) ? "wav" : "mp3"}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((ab) => {
        const dec = this.getDecoder();
        if (!dec) throw new Error("no decoder yet");
        return new Promise<AudioBuffer>((res, rej) => {
          const p = dec.decodeAudioData(ab, res, rej) as unknown as Promise<AudioBuffer> | undefined;
          if (p && typeof p.then === "function") p.then(res, rej);
        });
      })
      .then((b) => { this.buf.set(name, b); this.touch(name); if (name === MOTOR) this.startMotor(); })
      .catch(() => { /* the clip stays missing; that sound is skipped */ })
      .then(() => { this.loading.delete(name); });
    this.loading.set(name, job);
    return job;
  }
  private touch(name: string) {
    if (this.pinned.has(name)) return;
    const i = this.order.indexOf(name);
    if (i >= 0) this.order.splice(i, 1);
    this.order.push(name);
    while (this.order.length > MAX_ITEM_CLIPS) this.buf.delete(this.order.shift()!); // a playing source keeps its own reference
  }

  /** Decoded clips held right now (memory audit: bounded by the pinned set plus MAX_ITEM_CLIPS). */
  bufferCount() { return this.buf.size; }
  /** The Settings sliders: music and sounds, 0..1 each. */
  setVolume(kind: "music" | "sfx", v: number) {
    this.vol[kind] = Math.max(0, Math.min(1, v));
    if (kind === "music" && this.bgmGain) this.bgmGain.gain.value = BGM_GAIN * this.vol.music;
    if (kind === "sfx" && this.sfx) this.sfx.gain.value = SFX_GAIN * this.vol.sfx;
  }
  preload() { for (const n of this.pinned) this.load(n); }
  /** Make sure an item's clip is ready before the press reaches it. */
  prepare(name: string) { return this.load(name); }
  /** Warm up a zone's clips in the background, a few at a time. */
  prefetch(names: string[]) { [...new Set(names)].forEach((n, i) => setTimeout(() => this.load(n), 500 + i * 150)); }

  /** Call from a user gesture. Safe to call repeatedly. */
  init() {
    // iOS also has "interrupted" (a call, another app, coming back from the background): any tap must bring it back
    if (this.ctx) {
      if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
      if (this.bgm?.paused && !document.hidden) this.bgm.play().catch(() => {});
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    // iOS has counted only the end of a touch as a tap for audio: retry there too (a running context makes this a no-op)
    for (const ev of ["pointerup", "touchend", "click"]) addEventListener(ev, () => this.init(), { passive: true });
    const comp = c.createDynamicsCompressor(); // level control only, not a sound source
    comp.threshold.value = -12; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master = c.createGain(); this.master.gain.value = 0.95;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = SFX_GAIN * this.vol.sfx; this.sfx.connect(this.master);
    this.preload(); // retries anything that could not be decoded earlier
    this.startMotor();
    this.startBgm();
  }
  /** Called from the first tap (iOS only lets an element start inside a gesture). One element, one source node, for the session. */
  private startBgm() {
    const c = this.ctx;
    if (!c || !this.master || this.bgm) return;
    const el = new Audio();
    el.crossOrigin = "anonymous"; // before src, or the stream is silent through Web Audio
    el.loop = false; el.preload = "auto"; // looped by hand between the loop points (see machine)
    el.addEventListener("ended", () => { el.currentTime = BGM_LOOP_START; el.play().catch(() => {}); });
    el.addEventListener("error", () => { this.bgmGain?.disconnect(); this.bgm = null; }, { once: true }); // no file: no music
    el.src = BGM;
    try {
      const src = c.createMediaElementSource(el);
      this.bgmGain = c.createGain(); this.bgmGain.gain.value = BGM_GAIN * this.vol.music;
      src.connect(this.bgmGain); this.bgmGain.connect(this.master);
    } catch { return; }
    this.bgm = el;
    el.play().catch(() => {});
  }
  suspend() { this.ctx?.suspend().catch(() => {}); this.bgm?.pause(); }
  resume() { this.ctx?.resume().catch(() => {}); this.bgm?.play().catch(() => {}); } // iOS may refuse outside a tap; the next tap retries in init()

  private startMotor() {
    const c = this.ctx, b = this.buf.get(MOTOR);
    if (!c || !b || !this.sfx || this.motor) return;
    const s = c.createBufferSource(); s.buffer = b; s.loop = true;
    const g = c.createGain(); g.gain.value = 0;
    s.connect(g); g.connect(this.sfx); s.start();
    this.motor = { s, g };
  }
  private play(name: string, { gain = 1, rate = 1, delay = 0, fit }: PlayOpts = {}) {
    const c = this.ctx, b = this.buf.get(name);
    if (!c || !b || !this.sfx) return false;
    // a context stuck in "suspended" or "interrupted" keeps every started source waiting: never queue without bound
    if (c.state === "running") this.queued = 0; else if (++this.queued > 6) return false;
    this.touch(name);
    const s = c.createBufferSource(); s.buffer = b;
    // fit: stretch or squeeze the recording slightly so it lasts about as long as the squash on screen
    s.playbackRate.value = fit ? Math.max(0.8, Math.min(1.25, b.duration / fit)) * rate : rate;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(g); g.connect(this.sfx); s.start(c.currentTime + delay);
    return true;
  }

  /** Per frame: the recorded motor follows the press. */
  machine(moving: boolean, pressing: boolean) {
    // checked every frame: jump back to the loop start right at the loop end (timeupdate is too coarse for a clean seam)
    if (this.bgm && !this.bgm.paused && this.bgm.currentTime >= BGM_LOOP_END) this.bgm.currentTime = BGM_LOOP_START + (this.bgm.currentTime - BGM_LOOP_END);
    if (!this.ctx || !this.motor || this.ctx.state !== "running") return;
    const key = (pressing ? 2 : moving ? 1 : 0) + Math.round(this.motorRate * 20) * 4;
    if (key === this.motorKey) return; // called every frame: schedule only when the press changes what it is doing
    this.motorKey = key;
    const t = this.ctx.currentTime;
    this.motor.g.gain.setTargetAtTime(pressing ? 0.112 : moving ? 0.077 : 0.0056, t, 0.08);
    this.motor.s.playbackRate.setTargetAtTime((pressing ? 0.92 : 1) * this.motorRate, t, 0.12);
  }
  /** How fast the machine works around the crush (1 at Speed 1): the motor's pitch follows, so a faster press sounds faster. */
  pace(pc: number) { this.motorRate = Math.min(1.6, 1 + 0.3 * (pc - 1)); }
  /** Recorded tension loop while something resists (level 0..1). Pass null to stop it. */
  strain(kind: Strain | null, level = 0) {
    const c = this.ctx;
    if (!c || !this.master) return;
    if (this.strainLoop && this.strainLoop.kind !== kind) {
      const old = this.strainLoop; this.strainLoop = null;
      old.g.gain.setTargetAtTime(0, c.currentTime, 0.03);
      old.s.stop(c.currentTime + 0.25);
    }
    if (!kind) return;
    if (!this.strainLoop) {
      const b = this.buf.get(strainFile(kind));
      if (!b) return;
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(g); g.connect(this.sfx); s.start(0, Math.random() * Math.max(0, b.duration - 0.2));
      this.strainLoop = { s, g, kind, step: -1 };
    }
    const step = Math.round(level * 16); // called every frame while something resists: schedule only real changes
    if (c.state !== "running" || step === this.strainLoop.step) return;
    this.strainLoop.step = step;
    this.strainLoop.g.gain.setTargetAtTime(0.3 + level * 0.6, c.currentTime, 0.05);
    this.strainLoop.s.playbackRate.setTargetAtTime(0.95 + level * 0.2, c.currentTime, 0.1);
  }

  /** The item's own recording. `fit` = seconds the squash lasts on screen (soft things); big adds a heavy boom. */
  crush(file: string, big: boolean, fit?: number) {
    this.play(file, { gain: 1, rate: 0.98 + Math.random() * 0.04, fit });
    if (big) this.play("press-boom", { gain: 0.35 });
  }
  lever(down: boolean) { this.play("lever-pull", down ? { gain: 0.4 } : { gain: 0.16, rate: 1.15 }); }
  contact() { this.play("press-contact", { gain: 0.2 }); }
  upgrade() { this.play("upgrade-ratchet", { gain: 0.8 }); }
  /** A surprise or fever moment (silent while its clip is not recorded yet). */
  fx(name: FxClip, gain = 0.7) { return this.play(name, { gain }); }
  /** A finger pokes the waiting item: the clip of what it is made of (economy.ts pokeClip). */
  poke(clip: string) { this.play(clip, { gain: 0.5, rate: 0.94 + Math.random() * 0.12 }); }
  /** A finger smears juice off the lens. */
  wipe() { this.play("lens-wipe", { gain: 0.4, rate: 0.92 + Math.random() * 0.16 }); }
  /** A coin fountain bursting out of a surprise. */
  fountain() { if (!this.play("coins-fountain", { gain: 0.6 })) this.play("coins-big", { gain: 0.6, rate: 1.06 }); }
  coins(big: boolean) { this.play(big ? "coins-big" : "coins-small", { gain: big ? 0.5 : 0.3, delay: big ? 0.4 : 0.15 }); }
}

export const sound = new Sound();
