// Haqiqiy ovoz yozuvlari (public/sounds): kerak bo'lganda yuklanadi va xotirada saqlanadi.
// Aylanadigan ovozlar (dvigatel, yo'l, shahar shovqini) shu yerda choksiz halqaga aylantiriladi: mp3 fayl boshi va
// oxirida jimlik qoladi, shuning uchun oddiy loop'da har aylanishda "tiq" etib turardi.
import { modelsBusy, modelsIdle } from './assets.js';

const url = (name) => `sounds/${name}.mp3`;

/** Sekin internetda avval odam modellari keladi, keyin ovozlar. 45 soniyadan oshsa — ovozlar ham bittadan yuklana boshlaydi */
let lane = Promise.resolve();
async function turn(job) {
  await modelsIdle(45000);
  if (!modelsBusy()) return job();
  const p = lane.then(job);
  lane = p.catch(() => {});
  return p;
}

/** Oxirgi xf soniyani boshiga silliq aralashtirib, choksiz halqa yasash (to'lqinlar bir-biriga mos tushadigan joydan) */
function makeLoop(ac, buf, xf) {
  const sr = buf.sampleRate;
  const src = buf.getChannelData(0);
  const skip = Math.floor(0.06 * sr); // mp3 jimligi
  const L = Math.floor(Math.min(xf, buf.duration * 0.25) * sr);
  const W = Math.min(2048, L);
  const maxBack = Math.floor(0.03 * sr);
  let end = buf.length - skip,
    best = -2;
  let sa = 1e-9;
  for (let i = 0; i < W; i += 2) sa += src[skip + i] ** 2;
  for (let b = 0; b < maxBack; b += 2) {
    const e = buf.length - skip - b;
    let c = 0,
      sb = 1e-9;
    for (let i = 0; i < W; i += 2) {
      const v = src[e - L + i];
      c += v * src[skip + i];
      sb += v * v;
    }
    const k = c / Math.sqrt(sa * sb);
    if (k > best) {
      best = k;
      end = e;
    }
  }
  const M = end - skip - L;
  const out = ac.createBuffer(1, M, sr);
  const o = out.getChannelData(0);
  for (let i = 0; i < M; i++) o[i] = src[skip + L + i];
  const cor = Math.max(0, best);
  for (let i = 0; i < L; i++) {
    const t = i / L,
      a = 1 - t;
    o[M - L + i] = (src[end - L + i] * a + src[skip + i] * t) / Math.sqrt(a * a + t * t + 2 * a * t * cor);
  }
  return out;
}

export class SoundBank {
  constructor(ac) {
    this.ac = ac;
    this.items = new Map(); // nom → { buf, loop, failed, p }
  }

  /** Yuklash (qayta chaqirilsa — o'sha va'da qaytadi). xf > 0 — choksiz halqa uchun aralashtirish uzunligi (s) */
  load(name, xf = 0) {
    let it = this.items.get(name);
    if (it) return it.p;
    it = { buf: null, failed: false };
    this.items.set(name, it);
    it.p = turn(() =>
      fetch(url(name)).then((r) => {
        if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new Error('ovoz topilmadi: ' + name);
        return r.arrayBuffer();
      })
    )
      .then((ab) => new Promise((res, rej) => this.ac.decodeAudioData(ab, res, rej)))
      .then((b) => (it.buf = xf ? makeLoop(this.ac, b, xf) : b))
      .catch(() => {
        it.failed = true;
        // internet uzilgan bo'lishi mumkin — bir ozdan keyin qayta urinsa bo'ladi
        setTimeout(() => this.items.get(name) === it && this.items.delete(name), 30000);
        return null;
      });
    return it.p;
  }

  get(name) {
    return this.items.get(name)?.buf || null;
  }

  failed(name) {
    return !!this.items.get(name)?.failed;
  }

  /** Navbat bilan yuklash — o'yin kadrini va internetni band qilib qo'ymaslik uchun bittadan */
  async queue(list) {
    for (const [name, xf] of list) await this.load(name, xf);
  }

  /** Bir martalik ovoz. Qaytadi: { src, g } yoki null (hali yuklanmagan bo'lsa) */
  play(name, out, { gain = 1, rate = 1, pan = 0, at = 0, offset = 0, dur = 0, loop = false } = {}) {
    const buf = this.get(name);
    if (!buf) {
      this.load(name);
      return null;
    }
    const ac = this.ac;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    src.playbackRate.value = rate;
    const g = ac.createGain();
    g.gain.value = gain;
    let node = src.connect(g);
    if (pan) {
      const p = ac.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(p);
    }
    node.connect(out);
    const t = ac.currentTime + at;
    if (dur) src.start(t, offset, dur);
    else src.start(t, offset);
    return { src, g };
  }
}

/** Doimiy fon halqasi: yuklangach o'zi ulanadi, keyin faqat kuchi va tezligi o'zgaradi */
export class LoopLayer {
  constructor(bank, name, out, { xf = 0.5, filter = null } = {}) {
    this.bank = bank;
    this.name = name;
    this.xf = xf;
    this.g = bank.ac.createGain();
    this.g.gain.value = 0;
    if (filter) {
      this.f = bank.ac.createBiquadFilter();
      this.f.type = filter.type || 'lowpass';
      this.f.frequency.value = filter.freq || 20000;
      this.f.connect(this.g);
    }
    this.g.connect(out);
    this.src = null;
    this.level = 0;
    this.rate = 1;
  }

  /** gain 0 bo'lib qolsa, manba to'xtatiladi (telefonda protsessor bekorga ishlamasin) */
  set(gain, rate = 1, tc = 0.15) {
    const ac = this.bank.ac,
      t = ac.currentTime;
    if (gain > 0.0005 && !this.src) {
      const buf = this.bank.get(this.name);
      if (!buf) return void this.bank.load(this.name, this.xf);
      this.src = ac.createBufferSource();
      this.src.buffer = buf;
      this.src.loop = true;
      this.src.connect(this.f || this.g);
      this.src.playbackRate.value = rate;
      this.src.start(t, Math.random() * buf.duration);
    }
    if (gain > 0.0005) this.quietT = 0;
    else if (this.src) {
      this.quietT ||= t;
      if (t - this.quietT > 2) {
        this.src.stop();
        this.src.disconnect();
        this.src = null;
      }
    }
    if (Math.abs(gain - this.level) > 0.0005 || (gain === 0 && this.level)) {
      this.level = gain;
      this.g.gain.setTargetAtTime(gain, t, tc);
    }
    if (this.src && Math.abs(rate - this.rate) > 0.002) {
      this.rate = rate;
      this.src.playbackRate.setTargetAtTime(rate, t, tc);
    }
  }

  cutoff(freq) {
    this.f?.frequency.setTargetAtTime(freq, this.bank.ac.currentTime, 0.12);
  }
}
