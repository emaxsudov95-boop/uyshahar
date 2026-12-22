// Stadion ovozi (WebAudio, fayl yuklanmaydi): tribuna shovqini va gol hayqirig'i, nog'ora va chapak, hushtak, zarba, to'r, ustun.
export class FootballSound {
  constructor(world) {
    this.w = world;
    this.next = 6;
    this.roar = 0;
  }
  get on() {
    return this.w.street.audio ? this.w.street.audio.enabled !== false : true;
  }

  start() {
    try {
      const ac = (this.ac = this.w.audioCtx());
      if (!this.buf) {
        const n = ac.sampleRate * 4;
        this.buf = ac.createBuffer(1, n, ac.sampleRate);
        const d = this.buf.getChannelData(0);
        let a = 0,
          b = 0;
        for (let i = 0; i < n; i++) {
          // pushti shovqin: ko'p odam ovoziga oq shovqindan yaqinroq
          const w = Math.random() * 2 - 1;
          a = 0.985 * a + w * 0.15;
          b = 0.9 * b + w * 0.3;
          d[i] = (a + b * 0.6 + w * 0.12) * 0.5;
        }
        for (let i = 0; i < 4000; i++) d[n - 1 - i] = d[n - 1 - i] * (i / 4000) + d[4000 - i] * (1 - i / 4000);
      }
      const out = (this.out = ac.createGain());
      out.gain.value = this.on ? 0.9 : 0;
      out.connect(ac.destination);
      this.src = [];
      const lay = (type, f, q, g, rate) => {
        const s = ac.createBufferSource(),
          fl = ac.createBiquadFilter(),
          gn = ac.createGain();
        s.buffer = this.buf;
        s.loop = true;
        s.playbackRate.value = rate;
        fl.type = type;
        fl.frequency.value = f;
        fl.Q.value = q;
        gn.gain.value = g;
        s.connect(fl).connect(gn).connect(out);
        s.start(0, Math.random() * 3);
        this.src.push(s);
        return { fl, gn };
      };
      this.hum = lay('lowpass', 480, 0.4, 0.05, 0.8);
      this.a1 = lay('bandpass', 720, 1.1, 0, 1); // "aaa" — ikki formant
      this.a2 = lay('bandpass', 1250, 1.4, 0, 1.13);
      this.a3 = lay('bandpass', 2700, 0.9, 0, 1.3);
    } catch {
      this.out = null;
    }
  }

  stop() {
    if (!this.out) return;
    const o = this.out,
      s = this.src;
    this.out = null;
    o.gain.setTargetAtTime(0, this.ac.currentTime, 0.2);
    setTimeout(() => s.forEach((q) => q.stop()), 1000);
  }

  /** e — hayajon 0…1.2 */
  update(dt, e) {
    if (!this.out) return;
    const t = this.ac.currentTime;
    this.roar = Math.max(e, this.roar - dt * 0.28);
    const r = Math.min(1.2, this.roar),
      w = 0.86 + 0.14 * Math.sin(t * 2.1) * Math.sin(t * 0.7);
    this.out.gain.setTargetAtTime(this.on ? 0.9 : 0, t, 0.1);
    this.hum.gn.gain.setTargetAtTime(0.07 + r * 0.08, t, 0.3);
    this.a1.gn.gain.setTargetAtTime((0.02 + r * r * 0.34) * w, t, 0.16);
    this.a2.gn.gain.setTargetAtTime((0.012 + r * r * 0.22) * w, t, 0.16);
    this.a3.gn.gain.setTargetAtTime(r * r * r * 0.07, t, 0.2);
    this.a1.fl.frequency.setTargetAtTime(640 + r * 260, t, 0.3);
    if ((this.next -= dt) <= 0) {
      this.next = 9 + Math.random() * 12;
      this._chant();
    }
  }

  _hit(t, f0, f1, len, vol, type = 'sine') {
    const ac = this.ac,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.7);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  _noise(t, type, f, q, len, vol) {
    const ac = this.ac,
      s = ac.createBufferSource(),
      fl = ac.createBiquadFilter(),
      g = ac.createGain();
    s.buffer = this.buf;
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(fl).connect(g).connect(this.out);
    s.start(t, Math.random() * 3, len + 0.05);
  }

  /** Muxlislar nog'orasi: dum-dum, dum-dum-dum, chapak */
  _chant() {
    const t0 = this.ac.currentTime + 0.1;
    const beat = 0.27;
    for (let r = 0; r < 4; r++) {
      const t = t0 + r * beat * 8;
      for (const k of [0, 1, 2.5, 3, 3.5]) this._hit(t + k * beat, 95, 52, 0.3, 0.13);
      for (const k of [5, 6]) for (let j = 0; j < 4; j++) this._noise(t + k * beat + Math.random() * 0.03, 'bandpass', 1500 + Math.random() * 900, 0.8, 0.09, 0.05);
    }
  }

  play(e, v = 1) {
    if (!this.out || !this.on) return;
    const t = this.ac.currentTime;
    if (e === 'kick') {
      this._hit(t, 170, 62, 0.13, 0.3 * v);
      this._noise(t, 'bandpass', 1100, 0.8, 0.05, 0.22 * v);
    } else if (e === 'shot') {
      this._hit(t, 210, 48, 0.2, 0.55 * v);
      this._noise(t, 'bandpass', 900, 0.7, 0.09, 0.5 * v);
    } else if (e === 'touch') this._hit(t, 150, 75, 0.07, 0.14 * v);
    else if (e === 'bounce') this._hit(t, 130, 60, 0.09, Math.min(0.2, 0.025 * v));
    else if (e === 'post') {
      this._hit(t, 1180, 1130, 0.7, 0.16, 'triangle');
      this._hit(t, 560, 540, 0.5, 0.16, 'sine');
      this.roar = Math.max(this.roar, 0.85);
    } else if (e === 'net') this._noise(t, 'highpass', 2600, 0.5, 0.35, 0.16);
    else if (e === 'save') {
      this._hit(t, 190, 70, 0.12, 0.32);
      this.roar = Math.max(this.roar, 0.8);
    } else if (e === 'miss') this.roar = Math.max(this.roar, 0.75);
    else if (e === 'whistle') this._whistle(t, v === 'long' ? [0.35, 0.35, 0.9] : v === 'foul' ? [0.5] : [0.28]);
    else if (e === 'click') this._hit(t, 900, 700, 0.05, 0.06, 'triangle');
  }

  _whistle(t, list) {
    const ac = this.ac;
    for (const len of list) {
      for (const [f, v] of [
        [2950, 0.05],
        [3110, 0.04],
      ]) {
        const o = ac.createOscillator(),
          g = ac.createGain(),
          m = ac.createOscillator(),
          mg = ac.createGain();
        o.frequency.value = f;
        m.frequency.value = 42; // no'xat aylanishi — titroq
        mg.gain.value = 130;
        m.connect(mg).connect(o.frequency);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + 0.02);
        g.gain.setValueAtTime(v, t + len - 0.05);
        g.gain.linearRampToValueAtTime(0, t + len);
        o.connect(g).connect(this.out);
        o.start(t);
        m.start(t);
        o.stop(t + len + 0.02);
        m.stop(t + len + 0.02);
      }
      t += len + 0.12;
    }
  }
}
