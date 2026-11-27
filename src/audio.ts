// Sound: recorded clips (public/sfx) with a synthesized fallback for each.
// Memory: clips are short mono files (< 3 s each, ~5 MB decoded in total). No long music buffers here;
// background music, if added, should stream through an <audio> element (see web-game memory checklist).
import type { Material, SoundKind } from "./economy";
import { CRATE, DAILY, ITEMS } from "./economy";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const SFX_BASE = `${import.meta.env.BASE_URL}sfx/`;
const CLIPS = [...new Set([...ITEMS, ...DAILY, CRATE].map((o) => o.sfx)), "coins-small", "coins-big", "lever-pull", "press-contact"];
const MOTOR = "press-motor-loop";

type Voice = { g: GainNode; f: BiquadFilterNode };
type NzOpts = { type?: BiquadFilterType; f?: number; fEnd?: number; q?: number; gain?: number; atk?: number; send?: number };
type ToneOpts = { type?: OscillatorType; gain?: number; fEnd?: number; atk?: number; send?: number };

class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private rev!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private hiss!: Voice;
  private squish!: Voice;
  private hum!: { g: GainNode; f: BiquadFilterNode; o1: OscillatorNode; o2: OscillatorNode };
  private groan!: { g: GainNode; f: BiquadFilterNode; o: OscillatorNode };
  private raw: Record<string, ArrayBuffer> = {};
  private buf: Record<string, AudioBuffer> = {};
  private motor: { s: AudioBufferSourceNode; g: GainNode } | null = null;

  /** Fetch clip bytes early; decoding waits for the first tap (browsers need a gesture for audio). */
  preload() {
    const get = (name: string, ext: string) =>
      fetch(`${SFX_BASE}${name}.${ext}`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null)
        .then((ab) => {
          if (!ab) return;
          this.raw[name] = ab;
          if (this.ctx) this.decode(name);
        });
    CLIPS.forEach((n) => get(n, "mp3"));
    get(MOTOR, "wav");
  }

  private decode(name: string) {
    const ab = this.raw[name];
    if (!ab || !this.ctx) return;
    delete this.raw[name];
    this.ctx.decodeAudioData(ab).then((b) => {
      this.buf[name] = b;
      if (name === MOTOR) this.startMotor();
    }).catch(() => { /* keep the synth fallback */ });
  }

  private startMotor() {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.buf[MOTOR];
    s.loop = true;
    s.loopStart = 0.3;
    s.loopEnd = Math.max(0.6, s.buffer.duration - 0.3);
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(g); g.connect(this.master); s.start(0, 0.3);
    this.motor = { s, g };
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(c.destination);

    // small workshop room reverb
    const len = Math.floor(c.sampleRate * 1.4);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.rev = c.createConvolver(); this.rev.buffer = ir;
    const revOut = c.createGain(); revOut.gain.value = 0.55;
    this.rev.connect(revOut); revOut.connect(this.master);

    const nlen = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, nlen, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

    this.hiss = this.loopNoise("bandpass", 2400, 0.7);
    this.squish = this.loopNoise("lowpass", 500, 4);
    const humG = c.createGain(); humG.gain.value = 0;
    const humF = c.createBiquadFilter(); humF.type = "lowpass"; humF.frequency.value = 240;
    const o1 = c.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 48;
    const o2 = c.createOscillator(); o2.type = "square"; o2.frequency.value = 96.5;
    const o2g = c.createGain(); o2g.gain.value = 0.25;
    o1.connect(humF); o2.connect(o2g); o2g.connect(humF); humF.connect(humG); humG.connect(this.master);
    o1.start(); o2.start();
    this.hum = { g: humG, f: humF, o1, o2 };
    const grG = c.createGain(); grG.gain.value = 0;
    const grF = c.createBiquadFilter(); grF.type = "bandpass"; grF.frequency.value = 320; grF.Q.value = 7;
    const gro = c.createOscillator(); gro.type = "sawtooth"; gro.frequency.value = 70;
    gro.connect(grF); grF.connect(grG); grG.connect(this.master); grG.connect(this.rev);
    gro.start();
    this.groan = { g: grG, f: grF, o: gro };
    for (const name of Object.keys(this.raw)) this.decode(name);
  }

  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }

  private loopNoise(type: BiquadFilterType, f: number, q: number): Voice {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
    return { g, f: fl };
  }
  private set(param: AudioParam, v: number, k = 0.04) { param.setTargetAtTime(v, this.ctx!.currentTime, k); }
  private out(node: AudioNode, send = 0) {
    node.connect(this.master);
    if (send) { const sg = this.ctx!.createGain(); sg.gain.value = send; node.connect(sg); sg.connect(this.rev); }
  }
  private play(name: string, { gain = 1, rate = 1, send = 0, delay = 0 } = {}): boolean {
    const b = this.buf[name];
    if (!b || !this.ctx) return false;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(g); this.out(g, send); s.start(this.ctx.currentTime + delay);
    return true;
  }
  private nz(t: number, dur: number, { type = "bandpass", f = 1000, fEnd, q = 1, gain = 0.5, atk = 0.002, send = 0 }: NzOpts = {}) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); this.out(g, send);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private tone(t: number, freq: number, dur: number, { type = "sine", gain = 0.2, fEnd, atk = 0.002, send = 0 }: ToneOpts = {}) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); this.out(g, send); o.start(t); o.stop(t + dur + 0.05);
  }
  private thump(t: number, f0: number, f1: number, dur: number, gain: number, send = 0) { this.tone(t, f0, dur, { gain, fEnd: f1, atk: 0.003, send }); }
  private grains(t: number, n: number, spread: number, fLo: number, fHi: number, gain: number,
    { type = "bandpass" as BiquadFilterType, q = 1.5, dLo = 0.008, dHi = 0.03, send = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const tt = t + Math.pow(Math.random(), 1.6) * spread;
      this.nz(tt, rand(dLo, dHi), { type, f: rand(fLo, fHi), q, gain: gain * rand(0.5, 1), send });
    }
  }
  private partials(t: number, base: number, ratios: number[], dur: number, gain: number, send = 0) {
    ratios.forEach((r, i) => this.tone(t, base * r * rand(0.99, 1.01), dur / (1 + i * 0.5), { gain: gain / (1 + i * 0.7), send }));
  }

  /** Per-frame machine sound: motor, squeeze, metal groan. */
  machine(moving: boolean, holding: boolean, contact: boolean, ratio: number, mat: Material) {
    if (!this.ctx) return;
    const load = contact ? ratio : 0;
    if (this.motor) {
      this.set(this.motor.g.gain, holding ? 0.55 : moving ? 0.35 : 0.06, 0.08);
      this.set(this.motor.s.playbackRate, 1 - load * 0.12, 0.1);
      this.set(this.hiss.g.gain, 0);
      this.set(this.hum.g.gain, holding ? 0.07 : 0.02, 0.08);
    } else {
      this.set(this.hiss.g.gain, moving ? 0.07 : contact ? 0.035 : 0);
      this.set(this.hum.g.gain, holding ? 0.16 : 0.05, 0.08);
    }
    this.set(this.hum.o1.frequency, 48 + load * 26, 0.1);
    this.set(this.hum.o2.frequency, 96.5 + load * 52, 0.1);
    this.set(this.hum.f.frequency, 240 + load * 600, 0.1);
    const pressing = contact && holding;
    const sq = pressing && (mat === "soft" || mat === "liquid") ? 0.08 + ratio * 0.28 : 0;
    this.set(this.squish.g.gain, sq, 0.03);
    if (sq) this.set(this.squish.f.frequency, rand(260, 520 + ratio * 500), 0.02);
    const gr = pressing && mat === "metal" ? 0.05 + ratio * 0.22 : 0;
    this.set(this.groan.g.gain, gr, 0.05);
    if (gr) {
      this.set(this.groan.o.frequency, 58 + ratio * 70 + rand(-6, 6), 0.03);
      this.set(this.groan.f.frequency, 260 + ratio * 380 + rand(-40, 40), 0.03);
    }
  }

  crackTick(mat: Material, ratio: number, snd: SoundKind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (mat === "hard") {
      const hi = snd === "stone" ? 2600 : snd === "ceramic" ? 4200 : 6500;
      this.nz(t, rand(0.006, 0.016), { f: rand(hi * 0.45, hi), q: 2.2, gain: 0.08 + ratio * 0.3 });
      if ((snd === "glass" || snd === "gem") && Math.random() < 0.3) this.tone(t, rand(3000, 6000), 0.05, { gain: 0.03 + ratio * 0.05 });
    } else if (mat === "metal") {
      this.nz(t, rand(0.02, 0.05), { type: "lowpass", f: rand(700, 1600), q: 3, gain: 0.12 + ratio * 0.3 });
      if (Math.random() < 0.5) this.nz(t, 0.012, { f: rand(2500, 5000), q: 3, gain: 0.06 + ratio * 0.1 });
    } else {
      this.nz(t, rand(0.01, 0.025), { f: rand(900, 2200), q: 1.5, gain: 0.04 + ratio * 0.12 });
    }
  }

  lever(down: boolean) {
    if (!this.ctx) return;
    if (this.play("lever-pull", down ? { gain: 0.9 } : { gain: 0.4, rate: 1.15 })) return;
    const t = this.ctx.currentTime, g = down ? 1 : 0.55;
    this.nz(t, 0.018, { f: 2600, q: 2, gain: 0.35 * g });
    this.thump(t, 320, 150, 0.05, 0.28 * g);
    this.nz(t + 0.055, 0.014, { f: 1800, q: 2.5, gain: 0.28 * g });
  }

  contact() {
    if (!this.ctx) return;
    if (this.play("press-contact", { gain: 0.7 })) return;
    const t = this.ctx.currentTime;
    this.thump(t, 120, 70, 0.09, 0.32);
    this.nz(t, 0.05, { type: "lowpass", f: 900, gain: 0.18 });
  }

  upgrade() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.nz(t, 0.05, { type: "lowpass", f: 1400, gain: 0.3 });
    this.thump(t, 220, 140, 0.06, 0.25);
  }

  /** Realistic by default; reward items get the same sound, heavier and longer (never cartoon effects). */
  crush(snd: SoundKind, big: boolean, file: string) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const S = big ? 0.5 : 0.14;
    if (!this.play(file, { gain: 1, rate: rand(0.96, 1.04), send: S })) this.synthCrush(snd, t, S);
    if (big) {
      this.thump(t, 58, 24, 1.1, 1.1, 0.4);
      this.nz(t, 1.2, { type: "lowpass", f: 420, fEnd: 60, gain: 0.5, send: 0.3 });
    }
  }

  private synthCrush(snd: SoundKind, t: number, S: number) {
    switch (snd) {
      case "fruit":
        this.thump(t, 95, 45, 0.16, 0.55); this.grains(t, 30, 0.18, 1200, 3600, 0.32);
        this.nz(t, 0.26, { type: "lowpass", f: 1100, fEnd: 280, gain: 0.32 }); break;
      case "rubber":
        this.nz(t, 0.11, { f: 750, q: 0.7, gain: 0.75, send: S }); this.thump(t, 130, 60, 0.14, 0.5);
        this.tone(t + 0.01, 1420, 0.22, { type: "triangle", gain: 0.1, fEnd: 1050 }); break;
      case "juicy":
        this.thump(t, 75, 34, 0.26, 0.85); this.nz(t, 0.38, { type: "lowpass", f: 2600, fEnd: 240, q: 1.2, gain: 0.8 });
        this.grains(t, 14, 0.12, 600, 1800, 0.25); break;
      case "glass":
        this.thump(t, 160, 60, 0.1, 0.4); this.nz(t, 0.5, { type: "highpass", f: 2600, q: 0.7, gain: 0.7, send: S });
        for (let i = 0; i < 24; i++) this.tone(t + Math.pow(Math.random(), 2) * 0.8, rand(2400, 7200), rand(0.05, 0.18), { gain: rand(0.04, 0.1), send: S });
        break;
      case "ceramic":
        this.thump(t, 140, 55, 0.14, 0.55); this.nz(t, 0.06, { f: 1800, q: 0.8, gain: 0.9 });
        this.grains(t + 0.04, 22, 0.6, 900, 3200, 0.2); break;
      case "stone":
        this.thump(t, 85, 32, 0.42, 1.0, S); this.nz(t, 0.07, { f: 1700, q: 0.8, gain: 1.0 });
        this.grains(t + 0.03, 28, 0.7, 500, 2200, 0.28, { type: "lowpass", q: 2 }); break;
      case "gem":
        this.thump(t, 150, 50, 0.14, 0.6); this.nz(t, 0.8, { type: "highpass", f: 3400, q: 0.7, gain: 0.75, send: 0.6 });
        for (let i = 0; i < 40; i++) this.tone(t + Math.pow(Math.random(), 1.6) * 1.3, rand(3000, 9000), rand(0.08, 0.3), { gain: rand(0.03, 0.08), send: 0.6 });
        break;
      case "can":
        this.thump(t, 110, 60, 0.1, 0.45); this.grains(t, 26, 0.14, 2000, 6500, 0.3, { q: 3 });
        this.partials(t, 610, [1, 2.37, 3.9], 0.22, 0.12); break;
      case "tin":
        this.thump(t, 95, 45, 0.18, 0.7); this.grains(t, 22, 0.2, 1400, 4500, 0.28, { q: 2.5 });
        this.partials(t, 300, [1, 2.31, 3.86, 5.1], 0.6, 0.2, S); break;
      case "safe":
        this.thump(t, 70, 26, 0.9, 1.2, S); this.partials(t, 132, [1, 2.76, 5.4, 8.93], 1.3, 0.3, S);
        this.grains(t, 34, 0.3, 900, 3800, 0.32, { q: 2 }); break;
    }
  }

  coins(big: boolean) {
    if (!this.ctx) return;
    if (this.play(big ? "coins-big" : "coins-small", { gain: big ? 0.55 : 0.35, delay: big ? 0.4 : 0.15, send: 0.1 })) return;
    const t = this.ctx.currentTime + (big ? 0.35 : 0.12);
    const n = big ? 14 : 2;
    for (let i = 0; i < n; i++) {
      const tt = t + (big ? Math.pow(Math.random(), 1.4) * 0.9 : i * 0.06);
      this.tone(tt, big ? rand(2600, 4800) : i ? 2637 : 1976, big ? rand(0.12, 0.3) : 0.16, { type: "triangle", gain: big ? rand(0.03, 0.07) : 0.07, send: 0.2 });
    }
  }
}

export const sound = new Sound();
