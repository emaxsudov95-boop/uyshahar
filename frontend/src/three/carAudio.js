// Mashina ovozlari — hammasi WebAudio bilan sintez qilinadi (fayl yuklanmaydi):
// • o'yinchi mashinasining dvigateli: har turdagi mashinaning o'z ovozi (Ferrari — V12, kupe va pikap — V8,
//   sedan — 4 silindr, SUV — V6, furgon va avtobus — dizel), uzatmalar (gear) va aylanishlar (RPM),
//   gaz bosilganda ovoz to'yinadi, uzatma almashganda bir lahza pasayadi; o't oldirish ovozi;
// • shina g'ichirlashi (keskin burilish, qattiq tormoz), shamol shovqini, nitro shivirlashi;
// • signal (H), urilish va sakrab tushish zarbasi;
// • yo'ldagi mashinalar: eng yaqin 4 tasining dvigateli masofa va yo'nalishga qarab (chap/o'ng quloq),
//   yo'lni to'sib tursangiz — signal chalishadi.
import { SPECS } from './carModels.js';

const PROF = {
  sport: { cyl: 12, idle: 1100, red: 8600, gears: 7, wave: 'v12', sub: 0.3, noise: 0.08, cut0: 700, cut1: 5200, drive: 2.2, am: 0.04, vol: 1, horn: [523, 659] },
  coupe: { cyl: 8, idle: 900, red: 7600, gears: 6, wave: 'v8', sub: 0.5, noise: 0.1, cut0: 500, cut1: 3800, drive: 2.8, am: 0.35, vol: 1, horn: [440, 554] },
  sedan: { cyl: 4, idle: 800, red: 6500, gears: 6, wave: 'i4', sub: 0.3, noise: 0.07, cut0: 420, cut1: 2600, drive: 1.6, am: 0.12, vol: 0.8, horn: [415, 523] },
  hatch: { cyl: 4, idle: 850, red: 6800, gears: 5, wave: 'i4', sub: 0.2, noise: 0.09, cut0: 460, cut1: 2900, drive: 1.8, am: 0.15, vol: 0.75, horn: [466, 587] },
  suv: { cyl: 6, idle: 750, red: 6000, gears: 6, wave: 'v6', sub: 0.45, noise: 0.07, cut0: 380, cut1: 2400, drive: 1.8, am: 0.15, vol: 0.85, horn: [370, 466] },
  taxi: { cyl: 4, idle: 800, red: 6200, gears: 6, wave: 'i4', sub: 0.3, noise: 0.07, cut0: 420, cut1: 2500, drive: 1.6, am: 0.12, vol: 0.75, horn: [440, 523] },
  pickup: { cyl: 8, idle: 700, red: 5600, gears: 6, wave: 'v8', sub: 0.6, noise: 0.1, cut0: 350, cut1: 2200, drive: 2.4, am: 0.4, vol: 0.95, horn: [330, 415] },
  van: { cyl: 4, idle: 750, red: 4500, gears: 5, wave: 'diesel', sub: 0.4, noise: 0.2, cut0: 350, cut1: 2000, drive: 2, am: 0.25, vol: 0.85, horn: [349, 440] },
  bus: { cyl: 6, idle: 600, red: 2600, gears: 5, wave: 'diesel', sub: 0.7, noise: 0.22, cut0: 260, cut1: 1500, drive: 2.2, am: 0.3, vol: 1, horn: [196, 247] },
};
// ovoz tembri: garmonikalar (1-, 2-, 3- …) kuchi
const WAVES = {
  v12: [0, 1, 0.6, 0.45, 0.32, 0.22, 0.16, 0.11, 0.08, 0.06, 0.05],
  v8: [0, 1, 0.5, 0.7, 0.3, 0.42, 0.2, 0.25, 0.12, 0.12],
  v6: [0, 1, 0.65, 0.5, 0.4, 0.3, 0.22, 0.16, 0.1],
  i4: [0, 1, 0.8, 0.7, 0.5, 0.45, 0.35, 0.3, 0.25, 0.2, 0.18, 0.15],
  diesel: [0, 1, 0.9, 0.85, 0.7, 0.65, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.3, 0.25],
};

const prof = (kind) => PROF[kind] || PROF.sedan;
/** Dvigatelning eng yuqori aylanishi (spidometr yonidagi taxometr uchun) */
export const redline = (kind) => prof(kind).red;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Tezlikdan uzatma va dvigatel aylanishlari (RPM) */
export function engineState(kind, v) {
  const P = prof(kind);
  const top = (SPECS[kind]?.top || 200) / 3.6;
  const s = Math.abs(v);
  if (v < -0.3) return { gear: -1, rpm: P.idle + Math.min(1, s / 8) * P.red * 0.5 };
  for (let i = 0; i < P.gears; i++) {
    const hi = top * Math.pow((i + 1) / P.gears, 0.7);
    if (s <= hi || i === P.gears - 1) {
      const lo = i ? top * Math.pow(i / P.gears, 0.7) : 0;
      const f = clamp((s - lo) / (hi - lo), 0, 1);
      const rpm = i === 0 ? P.idle + (P.red * 0.92 - P.idle) * f : P.red * 0.56 + P.red * 0.36 * f;
      return { gear: i + 1, rpm };
    }
  }
  return { gear: P.gears, rpm: P.red * 0.92 };
}

function noiseBuffer(ac) {
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function shaperCurve(k) {
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}

/** Bitta dvigatel ovozi (o'yinchi mashinasi) */
class EngineVoice {
  constructor(ac, out, kind, noise) {
    this.ac = ac;
    this.P = prof(kind);
    const P = this.P;
    const wave = WAVES[P.wave];
    const real = new Float32Array(wave.length);
    this.pw = ac.createPeriodicWave(real, Float32Array.from(wave));
    this.out = ac.createGain();
    this.out.gain.value = 0;
    this.filter = ac.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.9;
    this.shaper = ac.createWaveShaper();
    this.shaper.curve = shaperCurve(P.drive);
    this.shaper.oversample = '2x';
    this.mix = ac.createGain();
    this.mix.gain.value = 0.55;
    // asosiy ton, past "gumburlash" (sub) va qalinlik uchun biroz farqli ikkinchi ton
    this.o1 = ac.createOscillator();
    this.o1.setPeriodicWave(this.pw);
    this.o2 = ac.createOscillator();
    this.o2.type = 'square';
    this.g2 = ac.createGain();
    this.g2.gain.value = P.sub;
    this.o3 = ac.createOscillator();
    this.o3.type = 'sawtooth';
    this.o3.detune.value = 9;
    this.g3 = ac.createGain();
    this.g3.gain.value = 0.35;
    // V8 "bulduri" — aylanish chastotasida amplituda tebranishi
    this.am = ac.createOscillator();
    this.amG = ac.createGain();
    this.amG.gain.value = P.am * 0.55;
    this.am.connect(this.amG).connect(this.mix.gain);
    // havo so'rish / chiqarish shovqini
    this.n = ac.createBufferSource();
    this.n.buffer = noise;
    this.n.loop = true;
    this.nf = ac.createBiquadFilter();
    this.nf.type = 'bandpass';
    this.nf.Q.value = 1.2;
    this.ng = ac.createGain();
    this.ng.gain.value = 0;
    this.o1.connect(this.mix);
    this.o2.connect(this.g2).connect(this.mix);
    this.o3.connect(this.g3).connect(this.mix);
    this.mix.connect(this.shaper).connect(this.filter);
    this.n.connect(this.nf).connect(this.ng).connect(this.filter);
    this.filter.connect(this.out).connect(out);
    this.srcs = [this.o1, this.o2, this.o3, this.am, this.n];
  }

  start() {
    const t = this.ac.currentTime;
    for (const s of this.srcs) s.start(t);
  }

  /** rpm — aylanish, load — yuklama (0..1, gaz bosilgani), vol — umumiy balandlik */
  set(rpm, load, vol, tc = 0.04) {
    const P = this.P;
    const t = this.ac.currentTime;
    const f = Math.max(8, (rpm / 60) * (P.cyl / 2)); // yonish chastotasi
    this.o1.frequency.setTargetAtTime(f, t, tc);
    this.o2.frequency.setTargetAtTime(f / 2, t, tc);
    this.o3.frequency.setTargetAtTime(f, t, tc);
    this.am.frequency.setTargetAtTime(rpm / 60, t, tc);
    const r = rpm / P.red;
    this.filter.frequency.setTargetAtTime(P.cut0 + P.cut1 * r * (0.45 + 0.55 * load), t, 0.05);
    this.nf.frequency.setTargetAtTime(300 + f * 2.5, t, 0.05);
    this.ng.gain.setTargetAtTime(P.noise * (0.3 + load) * (0.4 + r), t, 0.05);
    this.out.gain.setTargetAtTime(vol * P.vol * 0.24 * (0.45 + 0.55 * load) * (0.7 + 0.3 * r), t, 0.05);
  }

  stop(fade = 0.5) {
    const t = this.ac.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    this.o1.frequency.setTargetAtTime(20, t, fade / 2);
    for (const s of this.srcs) s.stop(t + fade + 0.1);
    setTimeout(() => this.out.disconnect(), (fade + 0.3) * 1000);
  }
}

/** Yo'ldagi mashina ovozi (soddaroq, chap/o'ng tomonga joylashadi) */
class TrafficVoice {
  constructor(ac, out) {
    this.ac = ac;
    this.o1 = ac.createOscillator();
    this.o1.type = 'sawtooth';
    this.o2 = ac.createOscillator();
    this.o2.type = 'square';
    this.g2 = ac.createGain();
    this.g2.gain.value = 0.5;
    this.f = ac.createBiquadFilter();
    this.f.type = 'lowpass';
    this.f.Q.value = 0.7;
    this.g = ac.createGain();
    this.g.gain.value = 0;
    this.p = ac.createStereoPanner();
    this.o1.connect(this.f);
    this.o2.connect(this.g2).connect(this.f);
    this.f.connect(this.g).connect(this.p).connect(out);
    const t = ac.currentTime;
    this.o1.start(t);
    this.o2.start(t);
    this.car = null;
  }

  set(kind, v, gain, pan) {
    const P = prof(kind);
    const { rpm } = engineState(kind, v);
    const t = this.ac.currentTime;
    const f = (rpm / 60) * (P.cyl / 2);
    this.o1.frequency.setTargetAtTime(f, t, 0.08);
    this.o2.frequency.setTargetAtTime(f / 2, t, 0.08);
    this.f.frequency.setTargetAtTime(P.cut0 + P.cut1 * 0.35 * (rpm / P.red), t, 0.08);
    this.g.gain.setTargetAtTime(gain * P.vol, t, 0.12);
    this.p.pan.setTargetAtTime(clamp(pan, -0.9, 0.9), t, 0.08);
  }
}

export class CarAudio {
  constructor(world) {
    this.world = world;
    const ac = (this.ac = world.audioCtx());
    this.enabled = localStorage.getItem('uys-sound') !== 'off';
    this.active = false;
    this.comp = ac.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.ratio.value = 4;
    this.comp.connect(ac.destination);
    this.master = ac.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.comp);
    this.noise = noiseBuffer(ac);
    this.screech = this._noiseChain('bandpass', 2300, 6);
    this.wind = this._noiseChain('lowpass', 650, 0.7);
    this.nitro = this._noiseChain('highpass', 3200, 0.7);
    this.splash = this._noiseChain('lowpass', 750, 0.9); // botqoqda suv/loy shaloplashi
    this.animalT = 2;
    this.engine = null;
    this.kind = null;
    this.voices = [];
    this.rpm = 0;
    this.gear = 1;
    this.shiftT = 0;
    this.startT = 9;
    this.prevRy = null;
    this.hitT = 0;
    this.hornNodes = null;
    this.honkT = 0;
    this._assignT = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ac.suspend().catch(() => {});
      else if (this.active) ac.resume().catch(() => {});
    });
  }

  _noiseChain(type, freq, q) {
    const ac = this.ac;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return { src, f, g };
  }

  setActive(on) {
    this.active = on;
    const t = this.ac.currentTime;
    if (on) this.ac.resume?.().catch(() => {});
    this.master.gain.setTargetAtTime(on && this.enabled ? 0.9 : 0, t, 0.15);
    if (!on) {
      this.stopEngine(0.3);
      this.horn(false);
      for (const v of this.voices) v.g.gain.setTargetAtTime(0, t, 0.1);
    }
  }

  /** Ovozni yoqish/o'chirish (saqlanadi) */
  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('uys-sound', this.enabled ? 'on' : 'off');
    this.master.gain.setTargetAtTime(this.active && this.enabled ? 0.9 : 0, this.ac.currentTime, 0.1);
    return this.enabled;
  }

  /** Mashinaga o'tirganda: o't oldirish va dvigatel */
  startEngine(kind) {
    this.stopEngine(0.15);
    this.kind = kind;
    this.engine = new EngineVoice(this.ac, this.master, kind, this.noise);
    this.engine.start();
    this.rpm = 0;
    this.gear = 1;
    this.startT = 0;
    this.prevRy = null;
    this._starter();
  }

  stopEngine(fade = 0.6) {
    if (!this.engine) return;
    this.engine.stop(fade);
    this.engine = null;
    for (const ch of [this.screech, this.wind, this.nitro]) ch.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.1);
  }

  /** Starter: qisqa "vrr-vrr" ovozi */
  _starter() {
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.linearRampToValueAtTime(150, t + 0.45);
    const lfo = ac.createOscillator();
    lfo.frequency.value = 14;
    const lg = ac.createGain();
    lg.gain.value = 0.05;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.05);
    g.gain.setValueAtTime(0.06, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    lfo.connect(lg).connect(g.gain);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.6);
    lfo.stop(t + 0.6);
  }

  /** Signal (H) */
  horn(on, kind = this.kind) {
    const ac = this.ac;
    const t = ac.currentTime;
    if (!on) {
      if (!this.hornNodes) return;
      const { g, os } = this.hornNodes;
      g.gain.setTargetAtTime(0, t, 0.03);
      for (const o of os) o.stop(t + 0.2);
      this.hornNodes = null;
      return;
    }
    if (this.hornNodes || !this.active) return;
    const P = prof(kind);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = kind === 'bus' ? 1400 : 2600;
    f.connect(g).connect(this.master);
    const os = P.horn.map((fr) => {
      const o = ac.createOscillator();
      o.type = 'square';
      o.frequency.value = fr;
      o.connect(f);
      o.start(t);
      return o;
    });
    this.hornNodes = { g, os };
  }

  /** Yo'ldagi mashina signali (qisqa ikki marta) */
  _honk(kind, gain, pan) {
    const ac = this.ac;
    const P = prof(kind);
    const t = ac.currentTime;
    const p = ac.createStereoPanner();
    p.pan.value = clamp(pan, -0.9, 0.9);
    const g = ac.createGain();
    g.gain.value = 0;
    for (const [a, b] of [
      [0, 0.18],
      [0.28, 0.6],
    ]) {
      g.gain.setValueAtTime(0.0001, t + a);
      g.gain.exponentialRampToValueAtTime(gain, t + a + 0.02);
      g.gain.setValueAtTime(gain, t + b - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + b);
    }
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2200;
    f.connect(g).connect(p).connect(this.master);
    for (const fr of P.horn) {
      const o = ac.createOscillator();
      o.type = 'square';
      o.frequency.value = fr;
      o.connect(f);
      o.start(t);
      o.stop(t + 0.7);
    }
  }

  /** Urilish yoki sakrab tushish zarbasi; s — zarba kuchi (m/s) */
  _thump(s) {
    const ac = this.ac;
    const t = ac.currentTime;
    const k = clamp(s / 22, 0.08, 1);
    const n = ac.createBufferSource();
    n.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500 + 900 * k;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.5 * k, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random());
    n.stop(t + 0.4);
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.45 * k, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
    // kuchli urilishda — temir/oyna jaranglashi
    if (k > 0.45) {
      const m = ac.createBufferSource();
      m.buffer = this.noise;
      const hf = ac.createBiquadFilter();
      hf.type = 'highpass';
      hf.frequency.value = 3500;
      const mg = ac.createGain();
      mg.gain.setValueAtTime(0.22 * k, t + 0.02);
      mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      m.connect(hf).connect(mg).connect(this.master);
      m.start(t + 0.02, Math.random());
      m.stop(t + 0.55);
    }
  }

  /** Navigator kabi "ding-dong": oldinda radar borligi haqida ogohlantirish */
  chime() {
    if (!this.active || !this.enabled) return;
    const ac = this.ac;
    const t = ac.currentTime;
    for (const [at, f] of [
      [0, 1318.5],
      [0.2, 987.8],
    ]) {
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(0.16, t + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.55);
      o.connect(g).connect(this.master);
      o.start(t + at);
      o.stop(t + at + 0.6);
    }
  }

  /** Radar-detektor "pip": tezlik cheklovdan oshganda radar yaqinida takrorlanadi */
  radarBeep() {
    if (!this.active || !this.enabled) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.value = 2100;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 3200;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
    g.gain.setValueAtTime(0.05, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.12);
  }

  /** Supermarket kassasi: shtrix-kod skaneri "pip" ovozi */
  scanBeep() {
    if (!this.active || !this.enabled) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = 2730;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.005);
    g.gain.setValueAtTime(0.06, t + 0.085);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.13);
  }

  /** Mahsulot aravachaga tushdi: yumshoq "tuk" (karton/plastik) */
  thud() {
    if (!this.active || !this.enabled) return;
    const ac = this.ac;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.14);
  }

  /** Radar kamerasi: chaqnash chirog'ining "chik-chik" ovozi va kondensator chiyillashi */
  shutter() {
    if (!this.active || !this.enabled) return;
    const ac = this.ac;
    const t = ac.currentTime;
    for (const at of [0, 0.16]) {
      const n = ac.createBufferSource();
      n.buffer = this.noise;
      const f = ac.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 3800;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(0.22, t + at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.05);
      n.connect(f).connect(g).connect(this.master);
      n.start(t + at, Math.random());
      n.stop(t + at + 0.08);
    }
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(2400, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(5200, t + 0.7);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.0001, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.025, t + 0.12);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(og).connect(this.master);
    o.start(t + 0.05);
    o.stop(t + 0.8);
  }

  /** Mashinalar to'qnashuvi / devorga urilish: zarba, metall ezilishi va jaranglashi, kuchli zarbada — oyna sinishi */
  crash(s) {
    if (!this.active || !this.enabled) return;
    if (s < 3.2) {
      if (s > 1.4) this._thump(s * 0.9);
      return;
    }
    const ac = this.ac;
    const t = ac.currentTime;
    const k = clamp(s / 24, 0.15, 1);
    this._thump(s);
    const grain = (at, type, freq, q, gain, dur) => {
      const n = ac.createBufferSource();
      n.buffer = this.noise;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      n.connect(f).connect(g).connect(this.master);
      n.start(at, Math.random());
      n.stop(at + dur + 0.05);
    };
    // metall ezilishi: qisqa "qarsillagan" bo'laklar ketma-ket
    const grains = 7 + Math.round(k * 12);
    for (let i = 0; i < grains; i++) grain(t + Math.random() * (0.1 + k * 0.28), 'bandpass', 450 + Math.random() * 2600, 2 + Math.random() * 6, (0.14 + Math.random() * 0.26) * k, 0.04 + Math.random() * 0.12);
    // kuzov temirining jaranglashi (garmonik bo'lmagan tovushlar)
    const base = 150 + Math.random() * 140;
    for (const r of [1, 2.76, 5.4, 8.93]) {
      const o = ac.createOscillator();
      o.frequency.value = base * r;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((0.07 * k) / Math.sqrt(r), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 + (k * 0.7) / r);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 1.2);
    }
    // kuchli zarba — oyna sinib, siniqlari yerga to'kiladi
    if (k > 0.42) {
      grain(t + 0.01, 'highpass', 2500, 0.7, 0.3 * k, 0.18);
      for (let i = 0; i < 22; i++) grain(t + 0.04 + Math.random() * Math.random() * 0.9, 'bandpass', 3200 + Math.random() * 5200, 8 + Math.random() * 10, 0.05 + Math.random() * 0.12, 0.02 + Math.random() * 0.05);
    }
  }

  /** Mashina eshigi: open — qulf "chiq" etishi, aks holda — eshik yopilishining bo'g'iq "gup" ovozi */
  door(open) {
    const ac = this.ac;
    if (!ac || !this.enabled) return;
    const t = ac.currentTime;
    const burst = (type, freq, q, gain, dur, at = 0) => {
      const n = ac.createBufferSource();
      n.buffer = this.noise;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t + at);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      n.connect(f).connect(g).connect(this.master);
      n.start(t + at, Math.random());
      n.stop(t + at + dur + 0.05);
    };
    if (open) {
      burst('bandpass', 2600, 4, 0.16, 0.05); // qulf tilchasi
      burst('bandpass', 1400, 3, 0.08, 0.12, 0.05);
    } else {
      burst('lowpass', 420, 0.8, 0.55, 0.25); // og'ir eshik zarbasi
      burst('bandpass', 1900, 5, 0.12, 0.06, 0.01); // qulf "chiq"
      const o = ac.createOscillator();
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
      const og = ac.createGain();
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(og).connect(this.master);
      o.start(t);
      o.stop(t + 0.3);
    }
  }

  /** Har kadr: street — StreetMode */
  update(dt, street) {
    if (!this.active || !this.enabled || dt <= 0) return;
    const t = this.ac.currentTime;
    const c = street.driving;
    this.hitT = Math.max(0, this.hitT - dt);
    if (c && this.engine) {
      const st = engineState(this.kind, c.speed);
      this.startT += dt;
      let target = st.rpm;
      let load = c.throttle > 0 ? 1 : c.throttle < 0 ? 0.12 : 0.18;
      if (c.speed > 0.5 && st.gear > this.gear) this.shiftT = 0.14; // uzatma oshdi — gaz bir lahza uziladi
      this.gear = st.gear;
      if (this.shiftT > 0) {
        this.shiftT -= dt;
        load = 0.15;
      }
      // turgan joyda gaz bosilsa — dvigatel "o'kiradi"
      if (Math.abs(c.speed) < 1 && c.throttle > 0) target = Math.max(target, this.engine.P.red * 0.45);
      // o't oldirilganda aylanish avval oshib, keyin salt holatga tushadi
      if (this.startT < 0.45) target = 0;
      else if (this.startT < 0.9) target = Math.max(target, this.engine.P.idle * 1.7);
      if (c.nitro && c.throttle > 0) load = 1;
      this.rpm += (target - this.rpm) * Math.min(1, dt * (target < this.rpm ? 7 : 10));
      // maksimal tezlikda — "cheklagich" titrashi
      const lim = c.throttle > 0 && st.rpm > this.engine.P.red * 0.9 ? Math.sin(t * 60) * this.engine.P.red * 0.015 : 0;
      this.engine.set(this.rpm + lim, load, this.startT < 0.45 ? 0 : 1);
      // shina g'ichirlashi: yon tomonga tezlanish yoki qattiq tormoz
      const yaw = this.prevRy === null ? 0 : Math.atan2(Math.sin(c.ry - this.prevRy), Math.cos(c.ry - this.prevRy)) / dt;
      this.prevRy = c.ry;
      const v = Math.abs(c.speed);
      const lat = Math.abs(v * yaw);
      const onGround = c.vy === 0;
      let slip = clamp((lat - 9) / 14, 0, 1);
      if (c.throttle < 0 && c.speed > 12) slip = Math.max(slip, clamp((c.speed - 12) / 30, 0.25, 0.8));
      if (!onGround) slip = 0;
      this.screech.g.gain.setTargetAtTime(slip * 0.16, t, 0.06);
      this.screech.f.frequency.setTargetAtTime(2000 + slip * 900 + Math.sin(t * 23) * 150, t, 0.05);
      // shamol va nitro
      this.wind.g.gain.setTargetAtTime(Math.pow(v / 80, 2) * 0.16, t, 0.2);
      this.wind.f.frequency.setTargetAtTime(400 + v * 12, t, 0.2);
      this.nitro.g.gain.setTargetAtTime(c.nitro && c.throttle > 0 && v > 3 ? 0.05 : 0, t, 0.08);
      // botqoqda: g'ildiraklar ostidan suv va loy shaloplashi
      const wet = c.wet || 0;
      // avtomoykada: suv purkagichlar va cho'tkalar shovqini
      const wj = c.washing ? this.world.carwash?.job : null;
      const washG = wj?.wash && wj.t > 0.8 && wj.t < 9 ? (wj.t > 7.6 ? 0.12 : 0.24) : 0;
      this.splash.g.gain.setTargetAtTime(Math.max(wet * clamp(v / 8, 0, 1) * 0.3, washG), t, 0.12);
      this.splash.f.frequency.setTargetAtTime(500 + v * 40 + Math.sin(t * 7) * 120, t, 0.1);
      // urilish / sakrab tushish
      if (c.hit > 3 && this.hitT === 0) {
        this._thump(c.hit);
        this.hitT = 0.25;
      }
      c.hit = 0;
    } else this.splash.g.gain.setTargetAtTime(0, t, 0.1);
    this._traffic(dt, street);
    this._animals(dt);
  }

  /** Qishloq hayvonlari: yaqindagi hayvon vaqti-vaqti bilan ovoz chiqaradi (qo'rqib qochsa — tez-tez) */
  _animals(dt) {
    const an = this.world.animals;
    if (!an) return;
    this.animalT -= dt;
    if (this.animalT > 0) return;
    const cam = this.world.camera;
    const p = cam.position;
    const n = an.nearest(p.x, p.z, 60);
    if (!n) {
      this.animalT = 1.5;
      return;
    }
    const a = n.a;
    const scared = a.state === 'flee';
    this.animalT = scared ? 1.2 + Math.random() * 2 : 3 + Math.random() * 7;
    const dir = cam.getWorldDirection(this._dir2 || (this._dir2 = p.clone()));
    const hl = Math.hypot(dir.x, dir.z) || 1;
    const pan = clamp(((a.x - p.x) * (-dir.z / hl) + (a.z - p.z) * (dir.x / hl)) / (n.d + 1), -0.85, 0.85);
    const gain = Math.pow(clamp(1 - n.d / 60, 0, 1), 1.5) * 0.55;
    if (gain > 0.01) this._call(a.kind, gain, pan, a.s || 1);
  }

  /** Hayvon ovozi sintezi: mo'-o (sigir), kishnash (ot), ma'rash (qo'y, echki), qaqillash (tovuq, o'rdak) */
  _call(kind, gain, pan, size = 1) {
    const ac = this.ac;
    const t = ac.currentTime + 0.02;
    const p = ac.createStereoPanner();
    p.pan.value = pan;
    const out = ac.createGain();
    out.gain.value = gain;
    out.connect(p).connect(this.master);
    const voice = (type, f0, f1, dur, at, formant, q, trem = 0, depth = 0, vol = 1) => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0 / size, t + at);
      o.frequency.exponentialRampToValueAtTime(f1 / size, t + at + dur);
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = formant;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(vol, t + at + Math.min(0.08, dur * 0.25));
      g.gain.setValueAtTime(vol, t + at + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      let node = o.connect(f).connect(g);
      if (trem) {
        // titroq ovoz (qo'y "ba-a-a", ot kishnashi)
        const lfo = ac.createOscillator();
        lfo.frequency.value = trem;
        const lg = ac.createGain();
        lg.gain.value = depth;
        const tg = ac.createGain();
        tg.gain.value = 1 - depth;
        lfo.connect(lg).connect(tg.gain);
        node = g.connect(tg);
        lfo.start(t + at);
        lfo.stop(t + at + dur + 0.05);
      }
      node.connect(out);
      o.start(t + at);
      o.stop(t + at + dur + 0.05);
    };
    if (kind === 'cow') {
      voice('sawtooth', 105, 92, 1.4, 0, 480, 1.4, 4, 0.12, 1);
      voice('sawtooth', 105, 94, 1.4, 0, 1050, 3, 0, 0, 0.3);
    } else if (kind === 'horse') {
      voice('sawtooth', 720, 380, 1.1, 0, 1400, 2, 15, 0.5, 0.8);
      voice('square', 950, 560, 0.45, 0, 2100, 3, 19, 0.5, 0.25);
    } else if (kind === 'sheep') {
      voice('sawtooth', 320, 285, 0.8, 0, 1000, 2.2, 22, 0.55, 1);
    } else if (kind === 'goat') {
      voice('sawtooth', 440, 380, 0.65, 0, 1300, 2.2, 27, 0.6, 1);
    } else if (kind === 'chicken') {
      for (let i = 0; i < 3; i++) voice('square', 540 + Math.random() * 90, 400, 0.07, i * 0.15, 1500, 2, 0, 0, 0.5);
      voice('sawtooth', 720, 470, 0.28, 0.47, 1600, 2.5, 0, 0, 0.8);
    } else if (kind === 'duck') {
      voice('sawtooth', 430, 300, 0.16, 0, 950, 4, 0, 0, 1);
      voice('sawtooth', 420, 290, 0.2, 0.24, 950, 4, 0, 0, 1);
    }
  }

  _traffic(dt, street) {
    const w = this.world;
    const cam = w.camera;
    const lx = cam.position.x,
      lz = cam.position.z;
    const dir = cam.getWorldDirection(this._dir || (this._dir = cam.position.clone()));
    const hx = dir.x,
      hz = dir.z;
    const hl = Math.hypot(hx, hz) || 1;
    const rx = -hz / hl,
      rz = hx / hl; // o'ng tomon
    const R = 80;
    // eng yaqin mashinalarni har 0.2 s da qayta tanlaymiz
    this._assignT -= dt;
    if (this._assignT <= 0) {
      this._assignT = 0.2;
      const list = [];
      for (const c of w.traffic.moving || []) {
        if (!c.pos) continue;
        const d = Math.hypot(c.pos.x - lx, c.pos.z - lz);
        if (d < R) list.push({ c, d });
      }
      list.sort((a, b) => a.d - b.d);
      const near = list.slice(0, 4).map((e) => e.c);
      while (this.voices.length < near.length) this.voices.push(new TrafficVoice(this.ac, this.master));
      // avvalgi ovozni shu mashinada qoldiramiz (sakrash bo'lmasin)
      const free = this.voices.filter((v) => !near.includes(v.car));
      for (const v of this.voices) if (!near.includes(v.car)) v.car = null;
      for (const c of near) if (!this.voices.some((v) => v.car === c)) (free.shift() || {}).car = c;
      // to'sib qo'ysangiz — signal
      this.honkT = Math.max(0, this.honkT - 0.2);
      if (this.honkT === 0)
        for (const e of list)
          if ((e.c.wait || 0) > 2.5 && e.d < 45) {
            const dx = (e.c.pos.x - lx) / (e.d || 1),
              dz = (e.c.pos.z - lz) / (e.d || 1);
            this._honk(e.c.kind, 0.07 * (1 - e.d / 60), dx * rx + dz * rz);
            e.c.wait = -4; // keyingisigacha biroz kutadi
            this.honkT = 3;
            break;
          }
    }
    for (const v of this.voices) {
      const c = v.car;
      if (!c) {
        v.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.15);
        continue;
      }
      const dx = c.pos.x - lx,
        dz = c.pos.z - lz;
      const d = Math.hypot(dx, dz) || 1;
      const att = Math.pow(clamp(1 - d / R, 0, 1), 2);
      v.set(c.kind, c.speed || 0, 0.09 * att * (0.55 + clamp((c.speed || 0) / 14, 0, 1) * 0.6), (dx * rx + dz * rz) / d);
    }
  }
}
