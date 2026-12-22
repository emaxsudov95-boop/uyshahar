// Futbol o'yini dvigateli (11 × 11): to'p fizikasi, to'p olib yurish, pas, oraga uzatma, uzun to'p, zarba, bosh bilan urish,
// to'pni olib qo'yish va podkat, darvozabon, qoidalar (aut, burchak, darvozadan, jarima, penalti, kartochka), penaltilar seriyasi,
// gol takrori. Bitta jamoani o'yinchi boshqaradi (yoki hech kim — tomosha), qolganlarini kompyuter.
// Koordinatalar lokal: x — maydon bo'ylab, z — eni (kamera +z tomonda, ekranda o'ng — +x, tepa — −z).
import * as THREE from 'three';
import { FORMATION } from './teams.js';
import { PITCH } from './pitch.js';
import { ACT, advance } from './pose.js';

const P = PITCH;
const BR = 0.11;
const { clamp, lerp } = THREE.MathUtils;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.82;
const hyp = Math.hypot;
const angD = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export const DIFFS = {
  easy: { name: 'Oson', sp: 0.88, think: 0.62, err: 1.5, gk: 0.3, press: 0.5, steal: 0.5 },
  mid: { name: "O'rta", sp: 0.94, think: 0.42, err: 1.1, gk: 0.52, press: 0.72, steal: 0.72 },
  hard: { name: 'Qiyin', sp: 0.99, think: 0.28, err: 0.85, gk: 0.74, press: 0.92, steal: 0.95 },
  legend: { name: 'Afsona', sp: 1.03, think: 0.18, err: 0.62, gk: 0.92, press: 1.05, steal: 1.15 },
};

/** Yerda dumalagan to'p: v' = −(1.5 + 0.24 v). d metrga `arr` tezlikda yetib borishi uchun boshlang'ich tezlik */
function rollSpeed(d, arr = 5.5) {
  // orqaga hisoblaymiz: yetib borish tezligidan boshlab masofa bo'yicha tezlashadi
  let v = arr,
    s = 0;
  while (s < d && v < 34) {
    const a = 1.5 + 0.24 * v;
    v += a * 0.03;
    s += v * 0.03;
  }
  return Math.min(33, v);
}

export class Match {
  /**
   * opts: { teams: [A, B], human: 0 | 1 | −1, diff, half — bir taym (s), cup — durangda penaltilar, rank }
   * on(event, data) — hisob, hushtak, xabarlar (UI va ovoz uchun)
   */
  constructor(opts, on = () => {}) {
    Object.assign(this, { teams: opts.teams, human: opts.human ?? 0, half: opts.half || 150, cup: !!opts.cup, D: DIFFS[opts.diff] || DIFFS.mid });
    this.on = on;
    this.dir = [1, -1];
    this.score = [0, 0];
    this.pens = null;
    this.stats = [0, 1].map(() => ({ shots: 0, target: 0, pass: 0, passOk: 0, poss: 0, corner: 0, foul: 0, yellow: 0, red: 0, save: 0 }));
    this.scorers = [];
    this.period = 1;
    this.clock = 0;
    this.added = 0;
    this.phase = 'intro';
    this.pt = 0;
    this.t = 0;
    this.excite = [0.12, 0.12];
    this.inp = { x: 0, z: 0, sprint: false, pass: 0, thru: 0, lob: 0, shoot: false, tackle: 0, slide: 0, swap: 0, press: false };
    this.power = 0;
    this.buf = 0;
    this.players = [];
    this.b = { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, last: null, prev: null, target: null, freeT: 0 };
    for (let t = 0; t < 2; t++)
      FORMATION.forEach((f, i) => {
        const T = this.teams[t];
        const line = f.pos === 'GK' ? T.g : /B/.test(f.pos) ? T.d : /M/.test(f.pos) ? T.m : T.a;
        const q = clamp((line + rnd(-3, 3) - 74) / 18, 0, 1); // mahorat 0…1
        this.players.push({
          t, i, n: f.n, f, gk: f.pos === 'GK', q,
          x: 0, z: 0, y: 0, vx: 0, vz: 0, sp: 0, ry: 0, ph: rnd(6), max: 7.1 + q * 1.1 + (/W|ST/.test(f.pos) ? 0.35 : 0),
          act: null, at: 0, side: 1, up: 0.5, cool: 0, stun: 0, think: rnd(0.4), run: 0, st: 1, yellow: 0, off: false, tx: 0, tz: 0, want: 0, pend: null, buf: 0,
        });
      });
    this.me = this.human >= 0 ? this.team(this.human).find((p) => p.f.pos === 'ST') : null;
    this.rec = []; // takror uchun oxirgi soniyalar
    this.recT = 0;
    this._place(0, true);
  }

  team(t) {
    return this.players.filter((p) => p.t === t && !p.off);
  }
  gkOf(t) {
    return this.players.find((p) => p.t === t && p.gk);
  }
  get minute() {
    const m = (this.period - 1) * 45 + (this.clock / this.half) * 45;
    return Math.floor(m);
  }
  /** Vaqt yozuvi: 45+2 kabi */
  get timeText() {
    const lim = this.period * 45,
      m = this.minute;
    return m >= lim ? `${lim}+${Math.max(1, m - lim + 1)}` : `${m}'`;
  }

  // ─────────── joylashuv ───────────
  /** Jamoaning o'yin paytidagi joyi: to'pga qarab butun chiziq suriladi */
  _home(p, out) {
    const d = this.dir[p.t],
      b = this.b,
      att = this.poss === p.t;
    const bx = b.x * d; // hujum yo'nalishida
    if (p.gk) {
      const gx = -P.L;
      const dx = bx - gx,
        dz = b.z;
      const L = hyp(dx, dz) || 1;
      const off = clamp(1.2 + (L - 16) * 0.13, 0.8, att ? 15 : 9);
      out.x = (gx + (dx / L) * off) * d;
      out.z = clamp((dz / L) * off, -4.6, 4.6);
      return out;
    }
    const f = p.f;
    let x = f.x * 36 + bx * 0.58 + (att ? 10 : -7);
    if (/B/.test(f.pos)) x = Math.min(x, att ? 14 : bx - 3); // himoya to'pdan orqada
    else if (!att && !/W|ST/.test(f.pos)) x = Math.min(x, bx + 4);
    x = clamp(x, -47, 45);
    const w = att ? 1.06 : 0.76;
    out.x = x * d;
    out.z = clamp(f.z * 30 * w * d + b.z * (att ? 0.18 : 0.38), -P.W + 2, P.W - 2);
    return out;
  }

  /** Boshlang'ich zarba oldidan joylashuv */
  _place(team, intro = false) {
    const b = this.b;
    Object.assign(b, { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, last: null, prev: null, target: null, freeT: 0 });
    this.poss = team;
    for (const p of this.players) {
      const d = this.dir[p.t];
      p.x = Math.min(-1.5, p.f.x * 44 - (p.t === team ? 1 : 5)) * d;
      p.z = p.f.z * 29 * d;
      if (p.t === team && p.f.pos === 'ST') {
        p.x = -0.55 * d;
        p.z = 0.25;
      }
      if (p.t === team && p.f.pos === 'CM' && p.f.z > 0) {
        p.x = -3 * d;
        p.z = 5 * d;
      }
      if (p.t !== team && hyp(p.x, p.z) < 9.6) p.x = -9.8 * d;
      Object.assign(p, { vx: 0, vz: 0, sp: 0, ry: d > 0 ? Math.PI / 2 : -Math.PI / 2, act: null, at: 0, cool: 0, stun: 0, pend: null, run: 0, buf: 0, y: 0 });
    }
    this.set = { type: 'kickoff', team, taker: this.team(team).find((p) => p.f.pos === 'ST'), t: 0, ang: this.dir[team] > 0 ? Math.PI : 0 };
    this.set.taker.ry = this.dir[team] > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (!intro) this.phase = 'set';
    this._pick(team);
  }

  /** Boshqariladigan futbolchi: to'p bizda bo'lsa — egasi, bo'lmasa — to'pga eng yaqini */
  _pick(force) {
    if (this.human < 0) return;
    const b = this.b;
    if (this.set?.team === this.human) return void (this.me = this.set.taker);
    if (b.owner?.t === this.human) return void (this.me = b.owner);
    this.me = this._near(this.human, b.x, b.z);
  }
  _near(t, x, z, not = null) {
    let best = null,
      bd = 1e9;
    for (const p of this.players) {
      if (p.t !== t || p.off || p.gk || p === not) continue;
      // darvoza tomonda turgani afzal
      const d = hyp(p.x - x, p.z - z) + ((p.x - x) * this.dir[t] > 0 ? 2.5 : 0);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** To'pning yaqin 3 soniyadagi yo'li */
  _predict() {
    const b = this.b,
      path = (this.path ||= Array.from({ length: 32 }, () => ({ x: 0, y: 0, z: 0 })));
    let { x, y, z, vx, vy, vz } = b;
    for (let i = 0; i < path.length; i++) {
      Object.assign(path[i], { x, y, z });
      for (let k = 0; k < 4; k++) {
        const dt = 0.025;
        if (y > BR + 0.01 || vy > 0.5) {
          vy -= 9.8 * dt;
          y += vy * dt;
          if (y < BR) {
            y = BR;
            vy = vy < -1.5 ? -vy * 0.52 : 0;
            vx *= 0.82;
            vz *= 0.82;
          }
        } else {
          const v = hyp(vx, vz);
          if (v > 0.05) {
            const f = Math.max(0, 1 - ((1.5 + 0.24 * v) * dt) / v);
            vx *= f;
            vz *= f;
          }
        }
        x += vx * dt;
        z += vz * dt;
      }
    }
    return path;
  }
  /** Futbolchi to'pga eng erta qayerda va qachon yetadi */
  _reach(p) {
    const path = this.path,
      m = p.max * 0.95;
    for (let i = 0; i < path.length; i++) {
      const q = path[i];
      if (q.y > 2) continue;
      if (hyp(q.x - p.x, q.z - p.z) <= m * i * 0.1 + 0.6) return { t: i * 0.1, x: q.x, z: q.z, y: q.y };
    }
    const q = path[path.length - 1];
    return { t: 3.2 + hyp(q.x - p.x, q.z - p.z) / m, x: q.x, z: q.z, y: q.y };
  }

  // ─────────── zarbalar ───────────
  _launch(p, vx, vy, vz, spin = 0) {
    const b = this.b;
    b.owner = null;
    b.prev = b.last;
    b.last = p;
    b.freeT = 0;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.spin = spin;
    p.cool = 0.45;
    this.shot = null;
  }
  /** Harakat boshlanadi, to'p esa oyoq tekkan paytda uchadi */
  _strike(p, act, delay, fn) {
    if (p.pend || p.stun > 0) return false;
    p.act = act;
    p.at = 0;
    p.side = Math.random() < 0.78 ? 1 : -1;
    p.pend = { t: delay, fn };
    return true;
  }

  /** Pas uchun eng yaxshi sherik: yo'nalish (ang) bo'yicha yoki kompyuter bahosi bilan */
  _mateByAngle(p, ax, az, far = 48) {
    let best = null,
      bs = -1e9;
    for (const q of this.players) {
      if (q.t !== p.t || q === p || q.off) continue;
      const dx = q.x + q.vx * 0.4 - p.x,
        dz = q.z + q.vz * 0.4 - p.z,
        d = hyp(dx, dz);
      if (d < 2.5 || d > far) continue;
      const c = (dx * ax + dz * az) / d;
      if (c < 0.35) continue;
      const s = c * 3 - Math.abs(d - 14) * 0.018 - (q.gk ? 1.2 : 0) + Math.min(5, this._open(q)) * 0.05;
      if (s > bs) {
        bs = s;
        best = q;
      }
    }
    return best;
  }
  _open(q) {
    let m = 99;
    for (const o of this.players) if (o.t !== q.t && !o.off) m = Math.min(m, hyp(o.x - q.x, o.z - q.z));
    return m;
  }
  /** Pas yo'lagi: raqib unga qanchalik yaqin */
  _lane(x1, z1, x2, z2, t) {
    const dx = x2 - x1,
      dz = z2 - z1,
      L = hyp(dx, dz) || 1;
    let m = 9;
    for (const o of this.players) {
      if (o.t === t || o.off) continue;
      const k = ((o.x - x1) * dx + (o.z - z1) * dz) / (L * L);
      if (k < 0.04 || k > 1.02) continue;
      const d = hyp(o.x - x1 - dx * k, o.z - z1 - dz * k) - k * L * 0.05;
      m = Math.min(m, d);
    }
    return m;
  }

  /** Past pas: q — sherik; lead — oldinga berish */
  pass(p, q, { thru = false, err = 1 } = {}) {
    const d = this.dir[p.t];
    const lead = thru ? 0 : 0.5;
    this._strike(p, 'pass', 0.12, () => {
      let tx = q.x + q.vx * lead,
        tz = q.z + q.vz * lead;
      if (thru) {
        const L = 7 + hyp(q.x - p.x, q.z - p.z) * 0.22;
        tx = clamp(q.x + d * L + q.vx * 0.3, -P.L + 4, P.L - 4);
        tz = q.z * 0.94 + q.vz * 0.3;
        q.run = 2.6;
      }
      let dx = tx - this.b.x,
        dz = tz - this.b.z;
      const L = hyp(dx, dz) || 1;
      const a = Math.atan2(dz, dx) + gauss() * (0.045 + (1 - p.q) * 0.07 + (this._open(p) < 1.7 ? 0.05 : 0)) * err;
      const v = rollSpeed(L, thru ? 3.5 : 6.5) * (1 + gauss() * 0.05 * err);
      this._launch(p, Math.cos(a) * v, 0.4, Math.sin(a) * v);
      this.b.target = q;
      this.stats[p.t].pass++;
      this._passer = p;
      this.on('kick', 0.5);
      if (p.t === this.human) this.me = q.gk ? this.me : q;
    });
    p.ry = Math.atan2(q.x - p.x, q.z - p.z);
  }

  /** Baland to'p / uzatma: (tx, tz) nuqtaga */
  lob(p, tx, tz, { err = 1, target = null, cross = false } = {}) {
    this._strike(p, 'lob', 0.2, () => {
      const b = this.b;
      tx += gauss() * 3.4 * err;
      tz += gauss() * 3.4 * err;
      const dx = tx - b.x,
        dz = tz - b.z,
        L = hyp(dx, dz) || 1;
      const T = clamp(cross ? 0.75 + L / 34 : 0.9 + L / 30, 0.8, 2.6);
      const y1 = cross ? 1.75 : 0.4;
      this._launch(p, dx / T, (y1 - b.y + 4.9 * T * T) / T, dz / T, 0);
      b.target = target;
      this.stats[p.t].pass++;
      this._passer = p;
      this.on('kick', 0.85);
      if (p.t === this.human && target && !target.gk) this.me = target;
    });
    p.ry = Math.atan2(tx - p.x, tz - p.z);
  }

  /** Zarba: power 0…1, aim −1…1 (darvoza ichida yon), head — bosh bilan */
  shoot(p, power, aim, { head = false, err = 1, set = false } = {}) {
    const d = this.dir[p.t],
      gx = d * P.L;
    const go = () => {
      const b = this.b;
      const dist = hyp(gx - b.x, b.z);
      const press = this._open(p) < 1.6 ? 1.3 : 1;
      const over = power > 0.88 ? 1 + (power - 0.88) * 9 : 1;
      const s = (0.75 + dist * 0.085) * err * press * over * (1.25 - p.q * 0.5);
      const tz = clamp(aim, -1.15, 1.15) * 3.05 + gauss() * s;
      let ty = head ? rnd(0.2, 1.9) : 0.22 + Math.pow(power, 1.35) * 2.05 + gauss() * s * 0.42 + (power > 0.88 ? (power - 0.88) * 9 : 0);
      ty = Math.max(BR, ty);
      const v = head ? 11 + power * 5 : 17 + power * 15.5;
      const dx = gx - b.x,
        dz = tz - b.z,
        L = hyp(dx, dz) || 1;
      const T = L / v;
      // aylanma zarba: yonidan egilib kiradi
      const spin = head ? 0 : clamp(-Math.sign(aim || gauss()) * (0.35 + 0.35 * p.q) * (1 - power * 0.45), -1, 1) * d;
      const bend = 0.5 * spin * 5.5 * T * T; // z bo'yicha og'ish — oldindan hisobga olamiz
      this._launch(p, (dx / L) * v, (ty - b.y + 4.9 * T * T) / T, (dz - bend) / T, spin);
      b.target = null;
      this.shot = { by: p, t: 0, tz, ty, T, seen: false };
      this.stats[p.t].shots++;
      if (Math.abs(tz) < P.goal && ty < P.bar) this.stats[p.t].target++;
      this.excite[p.t] = 1;
      this.on('shot', head ? 0.6 : 0.7 + power * 0.5);
      const gk = this.gkOf(1 - p.t);
      gk.react = lerp(0.36, 0.13, clamp(((this.human === gk.t ? 0.7 : this.human < 0 ? 0.78 : this.D.gk) + gk.q * 0.25) / 1.2, 0, 1)) + rnd(0.05);
    };
    if (head) {
      p.act = 'header';
      p.at = 0.2;
      go();
      return;
    }
    p.ry = Math.atan2(gx - p.x, aim * 3 - p.z);
    this._strike(p, 'kick', set ? 0.24 : 0.17, go);
  }

  // ─────────── to'pni olib qo'yish ───────────
  _tackle(p, slide) {
    if (p.cool > 0 || p.act === 'slide' || p.stun > 0 || p.pend) return;
    if (slide) {
      p.act = 'slide';
      p.at = 0;
      p.side = 1;
      p.hit = false;
      const v = Math.max(p.sp, 5.5) + 1.6;
      p.vx = Math.sin(p.ry) * v;
      p.vz = Math.cos(p.ry) * v;
      p.cool = 1.25;
      return;
    }
    p.act = 'tackle';
    p.at = 0;
    p.side = Math.random() < 0.5 ? 1 : -1;
    p.cool = 0.55;
    const o = this.b.owner;
    if (!o || o.t === p.t || o.gk) return;
    const d = hyp(p.x - this.b.x, p.z - this.b.z);
    if (d > 1.5) return;
    const behind = Math.cos(angD(Math.atan2(p.x - o.x, p.z - o.z), o.ry)) < -0.4;
    let k = 0.62 + (p.q - o.q) * 0.4 - (behind ? 0.32 : 0) - (o.sp > 6 ? 0.08 : 0);
    if (p.t !== this.human) k *= this.D.steal;
    if (Math.random() < k) this._steal(p, o);
    else {
      p.cool = 0.95;
      p.stun = 0.35;
      if (Math.random() < (behind ? 0.3 : 0.07)) this._foul(p, o, false);
    }
  }
  _steal(p, o) {
    const b = this.b;
    o.stun = 0.45;
    o.cool = 0.7;
    o.pend = null;
    this.on('touch', 0.5);
    const side = Math.abs(b.z) > P.W - 7;
    if (Math.random() < (side ? 0.3 : 0.6)) this._own(p);
    else {
      // yon chiziq yonida to'p ko'pincha autga chiqib ketadi
      const a = side ? (b.z > 0 ? 0 : Math.PI) + gauss() * 0.9 : p.ry + gauss() * 1.2;
      this._launch(p, Math.sin(a) * rnd(4, 8), rnd(0, 1.5), Math.cos(a) * rnd(4, 8));
      p.cool = 0.12;
    }
  }
  _slideStep(p) {
    if (p.hit || p.at < 0.1 || p.at > 0.62) return;
    const b = this.b,
      o = b.owner;
    const fx = p.x + Math.sin(p.ry) * 0.75,
      fz = p.z + Math.cos(p.ry) * 0.75;
    const dB = hyp(fx - b.x, fz - b.z);
    if (dB < 0.85 && b.y < 0.7 && !(o && o.gk)) {
      p.hit = true;
      const behind = o && Math.cos(angD(Math.atan2(p.x - o.x, p.z - o.z), o.ry)) < -0.55;
      if (o && o.t !== p.t) {
        if (Math.random() < (behind ? 0.55 : 0.16)) return this._foul(p, o, true);
        o.stun = 0.9;
        o.act = Math.random() < 0.45 ? 'fall' : null;
        o.at = 0;
        o.pend = null;
      }
      const a = p.ry + gauss() * 0.7;
      this._launch(p, Math.sin(a) * rnd(7, 11), rnd(0.5, 2.5), Math.cos(a) * rnd(7, 11));
      this.on('touch', 0.8);
      return;
    }
    if (o && o.t !== p.t && !o.gk && hyp(p.x - o.x, p.z - o.z) < 0.6) {
      p.hit = true;
      if (Math.random() < 0.8) this._foul(p, o, true);
    }
  }
  _foul(p, o, hard) {
    if (this.phase !== 'play') return;
    this.stats[p.t].foul++;
    o.act = 'fall';
    o.at = 0;
    o.stun = 1.6;
    o.pend = null;
    const d = this.dir[p.t];
    const pen = o.x * -d > P.L - P.box && Math.abs(o.z) < P.boxW; // o'z jarima maydonida
    let card = '';
    if (hard && Math.random() < 0.42) {
      p.yellow++;
      this.stats[p.t].yellow++;
      card = 'yellow';
      if (p.yellow > 1) {
        card = 'red';
        this.stats[p.t].red++;
        this.sent = p;
      }
    }
    this.on('foul', { p, o, card, pen });
    this._stop(pen ? 'penalty' : 'free', o.t, pen ? -d * (P.L - P.spot) : clamp(o.x, -P.L + 1, P.L - 1), pen ? 0 : clamp(o.z, -P.W + 1, P.W - 1), 1.5);
  }

  // ─────────── standart holatlar ───────────
  /** Hushtak: bir oz kutib, to'p nuqtaga qo'yiladi */
  _stop(type, team, x, z, wait = 1.1) {
    if (this.phase !== 'play') return;
    this.phase = 'dead';
    this.pt = 0;
    this.next = { type, team, x, z, wait };
    this.on('whistle', type);
  }

  _setPiece({ type, team, x, z }) {
    const b = this.b,
      d = this.dir[team];
    if (this.sent) {
      this.sent.off = true;
      this.sent.x = 999;
      if (this.me === this.sent) this.me = null;
      this.sent = null;
    }
    Object.assign(b, { x, y: BR, z, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, target: null, freeT: 0 });
    this.shot = null;
    this.poss = team;
    const T = this.team(team);
    let taker;
    if (type === 'goalkick') taker = this.gkOf(team);
    else if (type === 'penalty') taker = T.find((p) => p.f.pos === 'ST') || T[T.length - 1];
    else if (type === 'corner') taker = T.find((p) => p.f.pos === (z > 0 === d > 0 ? 'RW' : 'LW')) || T[T.length - 1];
    else if (type === 'free' && x * d > 18) taker = T.find((p) => p.n === 10) || T[T.length - 1];
    else taker = T.filter((p) => !p.gk).sort((p, q) => hyp(p.x - x, p.z - z) - hyp(q.x - x, q.z - z))[0];
    const o = {};
    for (const p of this.players) {
      if (p.off) continue;
      Object.assign(p, { vx: 0, vz: 0, sp: 0, act: null, at: 0, stun: 0, pend: null, cool: 0, run: 0, y: 0, buf: 0 });
      this._home(p, o);
      let hx = o.x,
        hz = o.z;
      const pd = this.dir[p.t];
      if (type === 'corner') {
        // hujumchilar darvoza oldida, himoyachilar ularning yonida
        const gx = d * P.L;
        if (!p.gk) {
          const att = p.t === team;
          const k = p.i;
          if (att && /CB|ST|W|CM/.test(p.f.pos) && p !== taker) {
            hx = gx - d * (5 + ((k * 7) % 11));
            hz = ((k * 5) % 13) - 6;
          } else if (!att && !/ST/.test(p.f.pos)) {
            hx = gx - d * (3 + ((k * 7) % 10));
            hz = ((k * 5) % 12) - 5.5;
          } else if (!att) hx = gx - d * 45;
        }
      } else if (type === 'penalty') {
        if (p.gk && p.t !== team) {
          hx = d * (P.L - 0.25);
          hz = 0;
        } else if (!p.gk) {
          hx = d * (P.L - P.box - 1.5 - (p.i % 4) * 1.3);
          hz = (p.i - 5.5) * 3.2 + (p.t ? 1.2 : 0);
        }
      } else if (type === 'free' && p.t !== team && !p.gk && x * d > 14 && p.i > 1 && p.i < 7) {
        // devor
        const gx = d * P.L,
          a = Math.atan2(-z, gx - x);
        hx = x + Math.cos(a) * 9.3 - Math.sin(a) * (p.i - 4) * 0.62;
        hz = z + Math.sin(a) * 9.3 + Math.cos(a) * (p.i - 4) * 0.62;
      } else if (type === 'goalkick' && !p.gk) hx = clamp(hx + (p.t === team ? 6 : -4) * pd, -46, 46);
      // to'pdan 9 metr uzoqda
      if (p.t !== team) {
        const L = hyp(hx - x, hz - z),
          m = type === 'throw' ? 3 : 9.2;
        if (L < m && !(p.gk && type === 'penalty')) {
          hx = x + ((hx - x) / (L || 1)) * m || x - d * m;
          hz = z + ((hz - z) / (L || 1)) * m;
        }
      } else if (type === 'throw' && p !== taker && !p.gk) {
        const L = hyp(hx - x, hz - z);
        if (p.i > 4 && L > 14) {
          hx = lerp(hx, x, 0.4);
          hz = lerp(hz, z, 0.35);
        }
      }
      p.x = hx;
      p.z = clamp(hz, -P.W + 0.5, P.W - 0.5);
      p.ry = Math.atan2(x - p.x, z - p.z);
    }
    const back = type === 'penalty' ? 2.6 : type === 'throw' ? 0.05 : type === 'corner' ? 1.3 : 1.2;
    const gA = type === 'corner' ? Math.atan2(-z, -d * 8) : type === 'throw' ? Math.atan2(-z, d * 6) : Math.atan2(-z * 0.4, d * 30);
    taker.x = x - Math.cos(gA) * back;
    taker.z = z - Math.sin(gA) * back;
    taker.ry = Math.atan2(Math.cos(gA), Math.sin(gA));
    if (type === 'throw') {
      taker.z = Math.sign(z) * (P.W + 0.25);
      b.y = 2.05;
    }
    this.set = { type, team, taker, t: 0, ang: gA };
    this.phase = 'set';
    this.pt = 0;
    this.power = 0;
    if (type === 'corner') this.stats[team].corner++;
    this._pick(team);
    this.on('set', this.set);
  }

  /** Standart holatni ijro etish: o'yinchi tugmalari yoki kompyuter */
  _setStep(dt) {
    const s = this.set,
      p = s.taker,
      I = this.inp,
      d = this.dir[s.team];
    s.t += dt;
    const human = s.team === this.human && !this.auto;
    p.ry = Math.atan2(Math.cos(s.ang), Math.sin(s.ang));
    if (p.pend) return;
    const pen = this.phase === 'penset';
    const start = () => {
      this.phase = pen ? 'pen' : 'play';
      this.pt = 0;
      this.b.owner = null;
      this.b.y = s.type === 'throw' ? 2.05 : BR;
      this.set = null;
      this.done = s;
    };
    const kick = (fn) => {
      const wasPhase = this.set;
      fn();
      if (p.pend) {
        const f = p.pend.fn;
        p.pend.fn = () => {
          start();
          f();
          if (pen) this._penKeeper(s.team);
        };
        if (wasPhase.type === 'throw') {
          p.act = 'throw';
          p.pend.t = 0.42;
        }
        if (wasPhase.type !== 'throw') {
          // to'pga yugurib keladi
          p.runup = { x: this.b.x - Math.cos(s.ang) * 0.4, z: this.b.z - Math.sin(s.ang) * 0.4, T: p.pend.t + (wasPhase.type === 'penalty' ? 0.35 : 0.12), t: 0, x0: p.x, z0: p.z };
          p.pend.t = p.runup.T;
          p.at = -Math.max(0, p.runup.T - 0.2);
        }
      }
    };
    if (human) {
      if (hyp(I.x, I.z) > 0.3) {
        const a = Math.atan2(I.z, I.x);
        if (s.type === 'penalty') s.aim = clamp((s.aim || 0) + I.z * dt * 2.4, -1.1, 1.1);
        else s.ang += clamp(angD(a, s.ang), -1, 1) * Math.min(1, dt * 6);
      }
      if (s.type === 'penalty') {
        if (I.shoot) {
          this.power = Math.min(1, this.power + dt * 1.15);
          s.hold = true;
        } else if (s.hold) {
          const pw = Math.max(0.15, this.power);
          this.power = 0;
          kick(() => this.shoot(p, pw, s.aim || 0, { err: 0.42, set: true }));
        }
        return;
      }
      const ax = Math.cos(s.ang),
        az = Math.sin(s.ang);
      if (I.pass || (s.type === 'kickoff' && (I.lob || I.thru))) {
        const q = s.type === 'kickoff' ? this._near(s.team, -6 * d, 5 * d, p) : this._mateByAngle(p, ax, az, 34) || this._near(s.team, this.b.x + ax * 12, this.b.z + az * 12, p);
        if (q) kick(() => this.pass(p, q));
      } else if (I.lob || I.thru) {
        const L = s.type === 'corner' ? hyp(d * P.L - d * 8 - this.b.x, this.b.z) : s.type === 'goalkick' ? 46 : s.type === 'throw' ? 16 : 30;
        kick(() => this.lob(p, this.b.x + ax * L, this.b.z + az * L, { cross: s.type === 'corner' || (s.type === 'free' && this.b.x * d > 15), err: 0.8 }));
      } else if (s.type !== 'throw' && s.type !== 'kickoff') {
        if (I.shoot) {
          this.power = Math.min(1, this.power + dt * 1.15);
          s.hold = true;
        } else if (s.hold) {
          const pw = Math.max(0.15, this.power);
          this.power = 0;
          const aimZ = clamp((this.b.z + (Math.tan(s.ang) * (d * P.L - this.b.x) || 0)) / 3.2, -1.1, 1.1);
          kick(() => this.shoot(p, pw, Number.isFinite(aimZ) ? aimZ : 0, { err: 0.8, set: true }));
        }
      }
      return;
    }
    // kompyuter
    if (s.t < (s.type === 'penalty' ? 2 : 1.35)) return;
    const e = this.D.err;
    if (s.type === 'kickoff') kick(() => this.pass(p, this._near(s.team, -8 * d, 6 * d, p)));
    else if (s.type === 'penalty') kick(() => this.shoot(p, rnd(0.4, 0.8), (Math.random() < 0.5 ? -1 : 1) * rnd(0.35, 0.92), { err: 0.5 * e, set: true }));
    else if (s.type === 'corner') kick(() => this.lob(p, d * (P.L - rnd(5, 11)), rnd(-4, 4), { cross: true, err: e * 0.8 }));
    else if (s.type === 'free' && hyp(d * P.L - this.b.x, this.b.z) < 30) kick(() => this.shoot(p, rnd(0.5, 0.78), rnd(-1, 1), { err: 0.95 * e, set: true }));
    else if (s.type === 'goalkick' && Math.random() < 0.6) kick(() => this.lob(p, d * rnd(-2, 10), rnd(-22, 22)));
    else {
      const o = this._best(p);
      kick(() => (o.q ? this.pass(p, o.q, { err: e }) : this.lob(p, this.b.x + d * 26, this.b.z * 0.4)));
    }
  }

  // ─────────── kompyuter qarorlari ───────────
  /** Eng foydali pas: { q, s, lob } */
  _best(p) {
    const d = this.dir[p.t],
      b = this.b;
    let out = { q: null, s: -9, lob: false };
    for (const q of this.players) {
      if (q.t !== p.t || q === p || q.off) continue;
      const dx = q.x + q.vx * 0.5 - b.x,
        dz = q.z + q.vz * 0.5 - b.z,
        L = hyp(dx, dz);
      if (L < 4 || L > 42) continue;
      const lane = this._lane(b.x, b.z, q.x, q.z, p.t),
        open = this._open(q),
        prog = dx * d;
      let s = prog * 0.044 + Math.min(open, 7) * 0.09 - Math.abs(L - 15) * 0.012 - (q.gk ? 0.9 : 0) + rnd(-0.15, 0.15);
      let lob = false;
      if (lane < 1.3) {
        if (L > 19 && open > 3) {
          lob = true;
          s -= 0.35;
        } else s -= 1.6 - lane;
      } else s += Math.min(lane, 4) * 0.06;
      if (q.x * d > P.L - 24 && Math.abs(q.z) < 18) s += 0.5;
      if (s > out.s) out = { q, s, lob };
    }
    return out;
  }

  /** To'p egasi (kompyuter) nima qiladi */
  _decide(p) {
    const d = this.dir[p.t],
      gx = d * P.L;
    const gd = hyp(gx - p.x, p.z),
      ahead = (p.x * d + P.L) / (2 * P.L);
    const e = p.t === this.human ? 0.95 : this.D.err;
    if (p.gk) {
      if (p.hold > 0) return;
      const o = this._best(p);
      if (o.q && !o.lob && this._open(o.q) > 5 && this._lane(this.b.x, this.b.z, o.q.x, o.q.z, p.t) > 2.6) this.pass(p, o.q, { err: e * 0.6 });
      else this.lob(p, d * rnd(-8, 12), rnd(-24, 24));
      return;
    }
    const near = this._open(p);
    // zarba
    const ang = Math.atan2(P.goal * 2 * Math.abs(gx - p.x), gd * gd); // darvoza ko'rinish burchagi
    if (gd < 31) {
      let k = clamp((33 - gd) / 22, 0, 1) * clamp(ang / 0.24, 0.12, 1);
      if (gd < 17 && Math.abs(p.z) < 13) k += 0.4;
      const lane = this._lane(p.x, p.z, gx, 0, p.t);
      if (lane < 0.55 && gd > 10) k *= 0.55;
      if (Math.random() < k) return this.shoot(p, clamp(0.35 + gd / 45 + rnd(-0.1, 0.15), 0.25, 0.85), (Math.random() < 0.5 ? -1 : 1) * rnd(0.45, 1), { err: e });
    }
    // qanotdan uzatma
    if (Math.abs(p.z) > 17 && p.x * d > P.L - 24 && Math.random() < 0.55) {
      const mate = this.players.filter((q) => q.t === p.t && q !== p && !q.gk && !q.off && Math.abs(q.z) < 11 && q.x * d > P.L - 22).sort((a, b) => this._open(b) - this._open(a))[0];
      return this.lob(p, d * (P.L - rnd(5.5, 10)), mate ? mate.z : rnd(-4, 4), { cross: true, err: e * 0.75, target: mate });
    }
    const o = this._best(p);
    // oldinda bo'sh joy bormi
    let clear = 9;
    for (const q of this.players) {
      if (q.t === p.t || q.off) continue;
      const dx = (q.x - p.x) * d,
        dz = Math.abs(q.z - p.z);
      if (dx > 0 && dz < 3 + dx * 0.25) clear = Math.min(clear, dx);
    }
    const carry = 0.5 + clear * 0.085 - (near < 2 ? 0.55 : 0) + p.q * 0.15 - (ahead < 0.3 ? 0.25 : 0);
    if (o.q && o.s > carry) {
      if (o.lob) return this.lob(p, o.q.x + o.q.vx * 0.8 + d * 2, o.q.z + o.q.vz * 0.8, { target: o.q, err: e });
      const thru = (o.q.x - p.x) * d > 3 && /W|ST|CM/.test(o.q.f.pos) && Math.random() < 0.55;
      return this.pass(p, o.q, { thru, err: e });
    }
    if (near < 1.6 && ahead < 0.24 && Math.random() < 0.4) this.lob(p, p.x + d * 40, p.z * 0.5 + rnd(-8, 8)); // xavfli joydan olib chiqish
  }

  /** To'p bilan yugurish yo'nalishi: darvozaga, lekin raqiblarni aylanib */
  _dribble(p) {
    const d = this.dir[p.t];
    const gx = d * P.L,
      wide = /W|RB|LB/.test(p.f.pos) && p.x * d < P.L - 18;
    const base = Math.atan2((wide ? p.z * 1.02 : p.z * 0.35) - p.z, gx - p.x);
    let best = base,
      bs = -1e9;
    for (let k = -4; k <= 4; k++) {
      const a = base + k * 0.32,
        ax = Math.cos(a),
        az = Math.sin(a);
      let c = 8;
      for (const q of this.players) {
        if (q === p || q.off || (q.t === p.t && hyp(q.x - p.x, q.z - p.z) > 3)) continue;
        const dx = q.x + q.vx * 0.3 - p.x,
          dz = q.z + q.vz * 0.3 - p.z,
          f = dx * ax + dz * az;
        if (f < 0 || f > 8) continue;
        const lat = Math.abs(dx * az - dz * ax);
        if (lat < 1.6) c = Math.min(c, f);
      }
      const ex = p.x + ax * 5,
        ez = p.z + az * 5;
      if (Math.abs(ez) > P.W - 0.8 || Math.abs(ex) > P.L - 1.2) c -= 5;
      const s = c * 0.32 - Math.abs(k) * 0.34;
      if (s > bs) {
        bs = s;
        best = a;
      }
    }
    p.tx = p.x + Math.cos(best) * 6;
    p.tz = p.z + Math.sin(best) * 6;
    p.want = this._open(p) < 5 || p.x * d > 10 ? p.max * 0.9 : p.max * 0.68;
  }

  /** To'psiz harakat: joy egallash, yopish, qo'llab-quvvatlash, oldinga ochilish */
  _offball() {
    const b = this.b,
      own = b.owner;
    const o = {};
    const chase = [null, null];
    if (!own) {
      for (const p of this.players) {
        if (p.off || p.stun > 0.3) continue;
        const r = this._reach(p);
        if (p === b.target) r.t -= 0.35;
        if (p.gk && !this._gkComes(p, r)) continue;
        if (!chase[p.t] || r.t < chase[p.t].r.t) chase[p.t] = { p, r };
      }
      this.chase = chase;
    }
    // himoya chizig'i (ochilib chiqadiganlar shundan nariga o'tmaydi)
    const lineOf = (t) => {
      let l = -99,
        l2 = -99;
      for (const p of this.players) {
        if (p.t !== t || p.off) continue;
        const x = -p.x * this.dir[t]; // raqib hujumi yo'nalishida
        if (x > l) {
          l2 = l;
          l = x;
        } else if (x > l2) l2 = x;
      }
      return l2;
    };
    for (let t = 0; t < 2; t++) {
      const d = this.dir[t],
        att = own ? own.t === t : this.poss === t;
      const T = this.team(t);
      const line = att ? lineOf(1 - t) : 0;
      let press = null,
        cover = null;
      if (own && own.t !== t && !own.gk) {
        const L = T.filter((p) => !p.gk && p.stun <= 0 && !(p === this.me && !this.auto)).sort((p, q) => this._dDef(p, own) - this._dDef(q, own));
        press = L[0];
        cover = L[1];
        if (this.human === t && !this.auto) {
          // o'yinchi o'zi bosim qiladi; sherik faqat buyruq bo'lsa (C) yoki o'yinchi uzoqda bo'lsa boradi
          const far = this.me ? hyp(this.me.x - own.x, this.me.z - own.z) > 9 : true;
          if (!this.inp.press && !far) {
            cover = press;
            press = null;
          }
        }
      }
      for (const p of T) {
        if (p.gk) {
          if (p !== own) this._keeper(p);
          continue;
        }
        if (p === own) continue;
        if (chase[t]?.p === p) {
          p.tx = chase[t].r.x;
          p.tz = chase[t].r.z;
          p.want = p.max;
          continue;
        }
        this._home(p, o);
        let tx = o.x,
          tz = o.z,
          want = p.max * 0.62;
        if (press === p) {
          const L = hyp(own.x - p.x, own.z - p.z);
          tx = own.x + own.vx * 0.35 - d * 0.7;
          tz = own.z + own.vz * 0.35;
          const k = t === this.human ? 0.85 : this.D.press;
          want = L > 3.2 ? p.max * Math.min(1, 0.72 + 0.25 * k) : p.max * 0.8;
          if (L < 1.4 && p.cool <= 0 && !own.gk && Math.random() < 0.032 * k) this._tackle(p, false);
          else if (t !== this.human && L < 2.6 && L > 1.4 && own.sp > 5.5 && p.cool <= 0 && Math.random() < 0.0035 * k) this._tackle(p, true);
        } else if (cover === p) {
          tx = own.x - d * 5.5;
          tz = own.z * 0.86;
          want = p.max * 0.88;
        } else if (!att) {
          // zonadagi eng yaqin raqibni yopish
          let m = null,
            md = 10;
          for (const q of this.players) {
            if (q.t === t || q.gk || q.off || q === own) continue;
            const L = hyp(q.x - tx, q.z - tz);
            if (L < md) {
              md = L;
              m = q;
            }
          }
          if (m && /B|DM/.test(p.f.pos)) {
            tx = lerp(tx, m.x - d * 2, 0.45);
            tz = lerp(tz, m.z * 0.95, 0.5);
          }
          const back = (p.x - tx) * d;
          if (back > 6) want = p.max * 0.95; // orqaga qaytish — tez
          if (own?.gk) {
            // to'p raqib darvozabonida: hamma o'z yarmiga qaytadi
            tx = Math.min(tx * d, P.L - 26) * d;
            want = p.max * 0.8;
          }
        } else {
          // hujum: oldinga ochilish
          if (/W|ST/.test(p.f.pos) || (p.f.pos === 'CM' && b.x * d > 5)) {
            if (p.run > 0) {
              p.run -= this.dt;
              tx = clamp(p.x * d + 12, -20, P.L - 5) * d;
              tz = lerp(p.z, p.f.pos === 'ST' ? b.z * 0.2 : p.z * 0.75, 0.6);
              want = p.max;
            } else {
              const lim = Math.min(line - 0.4, P.L - 6);
              if (tx * d > lim) tx = lim * d;
              if (Math.random() < 0.007 && own && p.x * d < P.L - 14) p.run = rnd(1.3, 2.8);
            }
          }
          if (own && hyp(own.x - p.x, own.z - p.z) < 16) {
            // to'p egasiga pas yo'lagini ochish
            const L = this._lane(own.x, own.z, p.x, p.z, t);
            if (L < 1.6) tz += Math.sign(p.z - own.z || 1) * 3.2;
          }
          if ((tx - p.x) * d > 9) want = p.max * 0.9;
        }
        p.tx = tx;
        p.tz = tz;
        p.want = want;
      }
    }
  }
  _dDef(p, o) {
    return hyp(p.x - o.x, p.z - o.z) + ((p.x - o.x) * this.dir[p.t] > 0.5 ? 3 : 0);
  }
  _gkComes(p, r) {
    const d = this.dir[p.t];
    if (this.b.last === p && this.b.freeT < 1) return false;
    const inBox = r.x * d < -P.L + P.box - 1 && Math.abs(r.z) < P.boxW - 3;
    if (!inBox || this.shot) return false;
    // raqibdan oldin yetsa — chiqadi
    let m = 9;
    for (const q of this.players) if (q.t !== p.t && !q.off) m = Math.min(m, this._reach(q).t);
    return r.t < m + 0.1;
  }

  // ─────────── darvozabon ───────────
  _keeper(p) {
    const b = this.b,
      d = this.dir[p.t],
      s = this.shot;
    const o = this._home(p, {});
    if (p.act === 'dive' || p.act === 'catch') return;
    if (s && s.by.t !== p.t) {
      p.react = (p.react ?? 0.2) - this.dt;
      if (p.react <= 0 && !s.seen && b.vx * d < 0) {
        s.seen = true;
        // to'p darvozabon chizig'iga qachon, qayerga keladi
        const px = p.x,
          tA = (px - b.x) / (b.vx || 1e-3);
        if (tA > 0 && tA < 2.4) {
          const bend = b.spin * 5.5 * 0.5 * tA * tA;
          // o'yinchining darvozaboni har doim o'rtacha kuchda, raqibniki - qiyinlikka qarab
          const sk = clamp((this.human === p.t ? 0.7 : this.human < 0 ? 0.78 : this.D.gk) * 0.78 + p.q * 0.3, 0.12, 1.1);
          const zA = b.z + b.vz * tA + bend + gauss() * (0.95 - 0.7 * sk),
            yA = Math.max(0.1, b.y + b.vy * tA - 4.9 * tA * tA);
          if (Math.abs(zA) < P.goal + 1.1 && yA < P.bar + 0.7) {
            const dz = zA - p.z,
              face = -Math.sin(p.ry); // modelning o'ng tomoni z bo'yicha
            p.up = clamp((yA - 0.5) / 1.8, 0, 1);
            p.at = 0;
            if (Math.abs(dz) < 0.75) {
              p.act = 'catch';
              p.vz = dz / Math.max(0.15, tA);
            } else {
              p.act = 'dive';
              p.side = Math.sign(dz * face) || 1;
              const go = clamp(Math.abs(dz) - 0.95, 0, 1.2 + 1.1 * sk);
              p.vz = (Math.sign(dz) * go) / clamp(tA, 0.22, 0.6);
            }
            p.vx = 0;
            p.reach = 0.46 + 0.3 * sk;
            p.dz = Math.sign(dz);
            return;
          }
        }
      }
      // zarbagacha yon siljish
      p.tx = o.x;
      p.tz = clamp(b.z + b.vz * 0.25, -3.2, 3.2);
      p.want = 3.4;
      return;
    }
    if (this.chase?.[p.t]?.p === p && !b.owner) {
      p.tx = this.chase[p.t].r.x;
      p.tz = this.chase[p.t].r.z;
      p.want = p.max;
      return;
    }
    // yakkama-yakka chiqish
    const own = b.owner;
    if (own && own.t !== p.t && own.x * d < -P.L + 15 && Math.abs(own.z) < 14) {
      let alone = true;
      for (const q of this.team(p.t)) if (!q.gk && hyp(q.x - own.x, q.z - own.z) < 3.5 && (q.x - own.x) * d < 0.5) alone = false;
      if (alone) {
        p.tx = lerp(-P.L * d, own.x, 0.62);
        p.tz = own.z * 0.6;
        p.want = p.max * 0.9;
        if (hyp(p.x - b.x, p.z - b.z) < 1.3 && Math.random() < 0.12) this._own(p);
        return;
      }
    }
    p.tx = o.x;
    p.tz = o.z;
    p.want = 4.2;
  }

  _saveCheck(p) {
    const b = this.b;
    if (b.owner || b.last === p || p.cool > 0 || b.last?.t === p.t) return;
    const dx = Math.abs(b.x - p.x);
    if (dx > 0.75) return;
    const w = p.act === 'dive' ? clamp(p.at / 0.3, 0, 1) : 1;
    const hz = p.z + (p.act === 'dive' ? p.dz * 1.05 * w : 0),
      hy = p.act === 'dive' ? lerp(1.2, 0.35 + p.up * 1.75, w) : p.act === 'catch' ? 0.6 + p.up * 1.6 : 1;
    const R = p.act ? p.reach || 0.6 : 0.5;
    // qo'l va tana bo'ylab (kapsula) masofa
    const z0 = p.z,
      k = clamp((b.z - z0) / (hz - z0 || 1e-3), 0, 1);
    const cz = lerp(z0, hz, k),
      cy = lerp(1, hy, k);
    if (Math.abs(b.z - cz) > R || Math.abs(b.y - cy) > (p.act ? 0.85 : 1.05)) return;
    const v = hyp(b.vx, b.vy, b.vz);
    this.stats[p.t].save++;
    this.excite[p.t] = 0.8;
    if (v < 20 && Math.random() < 0.62 - (v - 12) * 0.03) {
      this._own(p);
      p.hold = 2.6;
      this.on('save', { p, held: true });
    } else {
      const d = this.dir[p.t];
      const sd = Math.sign(b.z - p.z) || (Math.random() < 0.5 ? 1 : -1);
      // qaytgan to'p: maydonga yoki darvoza chizig'idan tashqariga (burchak)
      b.vx = Math.random() < 0.42 ? -d * rnd(3, 7) : d * rnd(2, 6.5);
      if (b.vx * d < 0) b.z = Math.sign(b.z || sd) * Math.max(Math.abs(b.z), P.goal + 0.35);
      b.vz = sd * rnd(4, 9);
      b.vy = rnd(1.5, 4.5);
      b.last = p;
      b.spin = 0;
      p.cool = 0.5;
      this.on('save', { p, held: false });
    }
    this.shot = null;
  }

  // ─────────── to'pga egalik ───────────
  _own(p) {
    const b = this.b;
    if (b.last && b.last !== p && b.last.t === p.t && this._passer === b.last) {
      this.stats[p.t].passOk++;
      this.assist = b.last;
    } else if (b.last?.t !== p.t) this.assist = null;
    this._passer = null;
    b.owner = p;
    b.last = p;
    b.target = null;
    b.vx = b.vy = b.vz = b.spin = 0;
    b.freeT = 0;
    this.poss = p.t;
    this.shot = null;
    p.run = 0;
    p.think = p.t === this.human ? 0.25 : this.D.think * rnd(0.7, 1.3);
    if (p.gk) p.hold = Math.max(p.hold || 0, 2.4);
    if (p.t === this.human && !p.gk) this.me = p;
    this.on('touch', 0.25);
  }

  _freeBall(dt) {
    const b = this.b;
    b.freeT += dt;
    const v = hyp(b.vx, b.vz);
    let best = null,
      bd = 9;
    for (const p of this.players) {
      if (p.off || p.cool > 0 || p.stun > 0.15 || p.act === 'fall' || p.act === 'slide') continue;
      const d = hyp(p.x - b.x, p.z - b.z);
      if (p.gk) {
        // darvozabon qo'li bilan (faqat jarima maydonida)
        const inBox = p.x * this.dir[p.t] < -P.L + P.box && Math.abs(p.z) < P.boxW;
        if (inBox && !this.shot && d < 1.05 && b.y < 2.5 && (b.last?.t !== p.t || b.freeT > 0.6)) return this._own(p), (p.hold = 1.3);
        if (!inBox && d < 0.8 && b.y < 1) return this._own(p), (p.hold = 0.2);
        continue;
      }
      const R = p === b.target ? 1.05 : p === this.me ? 0.92 : 0.72;
      if (d < R && d - (p === b.target ? 0.3 : 0) < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return;
    const p = best;
    if (b.y > 1.15) {
      if (b.y > 2.25) return;
      // havodagi to'p: bosh bilan
      const d = this.dir[p.t],
        gd = hyp(d * P.L - p.x, p.z);
      const human = p === this.me && !this.auto;
      if (human) {
        if (p.buf > 0 && this.bufKind) {
          const k = this.bufKind;
          p.buf = 0;
          this.b.y = Math.max(1.6, b.y);
          if (k === 'shoot') return this.shoot(p, 0.6, clamp(-this.inp.z * 0 + this.inp.z, -1, 1) || (p.z > 0 ? -0.6 : 0.6), { head: true, err: 0.8 });
          const q = this._mateByAngle(p, this.inp.x || d, this.inp.z);
          return this._headTo(p, q);
        }
        if (b.y > 1.7) return; // kutib, pastlaganda to'xtatadi
      } else if (gd < 15 && Math.abs(p.z) < 11) {
        return this.shoot(p, rnd(0.4, 0.9), (Math.random() < 0.5 ? -1 : 1) * rnd(0.3, 0.95), { head: true, err: this.D.err });
      } else if (p.x * d < -P.L + 26 && b.last?.t !== p.t) {
        p.act = 'header';
        p.at = 0.2;
        // xavfsizroq tomonga: yonga yoki burchakka
        this._launch(p, d * rnd(-3, 12), rnd(3, 6), (p.z >= 0 ? 1 : -1) * rnd(-2, 9));
        this.on('touch', 0.6);
        return;
      } else if (b.y > 1.7) return;
    }
    if (v > 21 && p !== b.target) {
      // kuchli zarbani tana bilan to'sish
      const blk = b.last?.t !== p.t;
      b.vx *= -0.18;
      b.vz = b.vz * 0.25 + rnd(-7, 7);
      b.vy = rnd(0.5, 4.5);
      if (Math.random() < 0.35) b.vx *= -2.2; // yon tomonga tegib o'tdi
      if (blk) b.last = p;
      p.cool = 0.35;
      this.shot = null;
      this.on('touch', 0.8);
      return;
    }
    this._own(p);
  }
  _headTo(p, q) {
    const b = this.b,
      d = this.dir[p.t];
    const tx = q ? q.x + q.vx * 0.5 : p.x + d * 12,
      tz = q ? q.z + q.vz * 0.5 : p.z;
    const L = hyp(tx - b.x, tz - b.z) || 1,
      T = clamp(L / 13, 0.45, 1.5);
    p.act = 'header';
    p.at = 0.2;
    this._launch(p, (tx - b.x) / T, (0.2 - b.y + 4.9 * T * T) / T, (tz - b.z) / T);
    b.target = q;
    if (q && p.t === this.human) this.me = q;
    this.on('touch', 0.6);
  }

  // ─────────── o'yinchi buyruqlari ───────────
  _control(p, dt) {
    const I = this.inp,
      b = this.b,
      own = b.owner === p;
    const mag = Math.min(1, hyp(I.x, I.z));
    const d = this.dir[p.t];
    if (p.buf > 0) p.buf -= dt;
    // harakat
    if (mag > 0.12) {
      p.tx = p.x + (I.x / mag) * 5;
      p.tz = p.z + (I.z / mag) * 5;
      const top = I.sprint ? p.max * (0.9 + 0.1 * p.st) : p.max * 0.66;
      p.want = top * Math.max(0.35, mag) * (own ? (I.sprint ? 0.94 : 0.95) : 1);
      p.auto = false;
    } else if (!own && !b.owner && (b.target === p || this.chase?.[p.t]?.p === p)) {
      // tayoqcha qo'yib yuborilsa — uzatilgan to'pga o'zi boradi
      const r = this._reach(p);
      p.tx = r.x;
      p.tz = r.z;
      p.want = p.max * 0.95;
    } else p.want = 0;
    p.st = clamp(p.st + (I.sprint && p.sp > 5 ? -dt * 0.055 : dt * 0.05), 0, 1);

    const ax = mag > 0.2 ? I.x / mag : Math.sin(p.ry),
      az = mag > 0.2 ? I.z / mag : Math.cos(p.ry);
    if (own) {
      if (I.pass) {
        const q = this._mateByAngle(p, ax, az, 40) || this._mateByAngle(p, d, 0, 40);
        if (q) this.pass(p, q, { err: 0.6 });
        else this.lob(p, p.x + ax * 14, p.z + az * 14, { err: 0.5 });
      } else if (I.thru) {
        const q = this._mateByAngle(p, ax * 0.7 + d * 0.5, az, 40);
        if (q) this.pass(p, q, { thru: true, err: 0.65 });
      } else if (I.lob) {
        const wing = Math.abs(p.z) > 14 && p.x * d > P.L - 28;
        if (wing) {
          const mate = this.team(p.t).filter((q) => q !== p && !q.gk && Math.abs(q.z) < 13 && q.x * d > P.L - 24).sort((a, b) => hyp(a.x - d * (P.L - 8), a.z) - hyp(b.x - d * (P.L - 8), b.z))[0];
          this.lob(p, d * (P.L - 8), mate ? mate.z * 0.8 : -Math.sign(p.z) * 1.5, { cross: true, target: mate, err: 0.6 });
        } else {
          const q = this._mateByAngle(p, ax, az, 60);
          if (q && hyp(q.x - p.x, q.z - p.z) > 12) this.lob(p, q.x + q.vx * 1 + d * 2, q.z + q.vz, { target: q, err: 0.6 });
          else this.lob(p, p.x + ax * 28, p.z + az * 28, { err: 0.6 });
        }
      }
      // zarba: bosib turilsa — kuch yig'iladi
      if (I.shoot) {
        this.power = Math.min(1, this.power + dt * 1.25);
        this.charging = true;
      } else if (this.charging) {
        this.charging = false;
        const pw = Math.max(0.12, this.power);
        this.power = 0;
        const gd = hyp(d * P.L - p.x, p.z);
        // tayoqcha tepaga/pastga — darvozaning o'sha burchagi
        const aim = Math.abs(I.z) > 0.25 ? clamp(I.z * 0.88, -0.88, 0.88) : clamp(-p.z * 0.06, -0.7, 0.7) || gauss();
        if (gd < 48) this.shoot(p, pw, aim, { err: 0.58 });
        else this.lob(p, p.x + ax * (20 + pw * 26), p.z + az * (20 + pw * 26));
      }
    } else {
      if (this.charging) {
        this.charging = false;
        this.power = 0;
      }
      if (I.pass || I.shootHit || I.lob) {
        if (!b.owner || b.owner.t === p.t) {
          p.buf = 0.55; // to'p kelganda bosh bilan
          this.bufKind = I.shootHit ? 'shoot' : 'pass';
        }
      }
      if (b.owner && b.owner.t !== p.t) {
        if (I.tackle) {
          p.ry = Math.atan2(b.x - p.x, b.z - p.z);
          this._tackle(p, false);
        }
        if (I.slide) this._tackle(p, true);
      }
    }
  }

  // ─────────── fizika ───────────
  _move(p, dt) {
    if (p.off) return;
    p.cool -= dt;
    p.stun -= dt;
    if (p.hold > 0) p.hold -= dt;
    if (p.act) {
      p.at += dt;
      if (p.at > (ACT[p.act] || 0.6) && !(p.act === 'joy' && this.phase === 'goal')) p.act = null;
    }
    if (p.runup) {
      const r = p.runup;
      r.t += dt;
      const k = clamp(r.t / r.T, 0, 1);
      const nx = lerp(r.x0, r.x, k),
        nz = lerp(r.z0, r.z, k);
      p.sp = hyp(nx - p.x, nz - p.z) / Math.max(dt, 1e-3);
      p.x = nx;
      p.z = nz;
      p.ph = advance(p.ph, p.sp, dt);
      if (k >= 1) p.runup = null;
      if (p.pend && (p.pend.t -= dt) <= 0) this._fire(p);
      return;
    }
    if (p.pend && (p.pend.t -= dt) <= 0) this._fire(p);
    if (p.act === 'slide') {
      const f = Math.exp(-dt * (p.at > 0.45 ? 5 : 1.1));
      p.vx *= f;
      p.vz *= f;
      this._slideStep(p);
    } else if (p.act === 'dive' || p.act === 'catch') {
      if (p.at > 0.55) p.vz *= Math.exp(-dt * 7);
      p.vx = 0;
    } else if (p.act === 'fall') {
      p.vx *= Math.exp(-dt * 4);
      p.vz *= Math.exp(-dt * 4);
    } else {
      const dx = p.tx - p.x,
        dz = p.tz - p.z,
        L = hyp(dx, dz);
      let w = p.stun > 0 ? 0.6 : p.want * (p.t !== this.human && this.human >= 0 ? this.D.sp : 1);
      if (p !== this.me) w = Math.min(w, L * 2.4);
      if (L < 0.12) w = 0;
      if (p.act === 'kick' || p.act === 'lob') w *= 0.45;
      const own = this.b.owner === p;
      const gx = L > 0.01 ? (dx / L) * w : 0,
        gz = L > 0.01 ? (dz / L) * w : 0;
      const acc = (own ? 13 : 17) * dt;
      const ex = gx - p.vx,
        ez = gz - p.vz,
        E = hyp(ex, ez);
      const k = E > acc ? acc / E : 1;
      p.vx += ex * k;
      p.vz += ez * k;
    }
    p.x = clamp(p.x + p.vx * dt, -P.L - 5, P.L + 5);
    p.z = clamp(p.z + p.vz * dt, -P.W - 3.4, P.W + 3.4);
    p.sp = hyp(p.vx, p.vz);
    if (p.act !== 'dive' && p.act !== 'catch' && p.act !== 'slide' && p.act !== 'fall' && !p.pend) {
      let a = p.ry;
      const b = this.b;
      if (p.gk && this.b.owner !== p) a = Math.atan2(b.x - p.x, b.z - p.z);
      else if (p.sp > 0.7) a = Math.atan2(p.vx, p.vz);
      else a = Math.atan2(b.x - p.x, b.z - p.z);
      p.ry += angD(a, p.ry) * Math.min(1, dt * (p.sp > 0.7 ? 11 : 6));
    }
    p.ph = advance(p.ph, p.sp, dt);
  }
  _fire(p) {
    const f = p.pend.fn;
    p.pend = null;
    const b = this.b;
    // tepguncha to'p olib qo'yilgan bo'lsa — zarba bo'sh ketadi
    if (this.set || b.owner === p || hyp(b.x - p.x, b.z - p.z) < 1.5) f();
  }

  _collide() {
    const A = this.players;
    for (let i = 0; i < A.length; i++) {
      const p = A[i];
      if (p.off) continue;
      for (let j = i + 1; j < A.length; j++) {
        const q = A[j];
        if (q.off) continue;
        const dx = q.x - p.x,
          dz = q.z - p.z,
          d2 = dx * dx + dz * dz;
        if (d2 > 0.42 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2),
          k = (0.65 - d) / 2 / d;
        p.x -= dx * k;
        p.z -= dz * k;
        q.x += dx * k;
        q.z += dz * k;
      }
    }
  }

  _ball(dt) {
    const b = this.b,
      o = b.owner;
    b.rx = b.x;
    b.rz = b.z;
    if (o) {
      if (o.gk && o.hold > 0) {
        // qo'lda
        b.x += (o.x + Math.sin(o.ry) * 0.42 - b.x) * Math.min(1, dt * 16);
        b.z += (o.z + Math.cos(o.ry) * 0.42 - b.z) * Math.min(1, dt * 16);
        b.y += (1.05 + (o.act === 'dive' ? -0.55 : 0) - b.y) * Math.min(1, dt * 14);
        return;
      }
      // oyoqda: qadam bilan birga oldinga turtib boriladi
      const st = 0.5 + o.sp * 0.045 + Math.max(0, Math.sin(o.ph * 2)) * 0.05 * o.sp * 0.5;
      const tx = o.x + Math.sin(o.ry) * st,
        tz = o.z + Math.cos(o.ry) * st;
      const k = Math.min(1, dt * 15);
      b.x += (tx - b.x) * k;
      b.z += (tz - b.z) * k;
      b.y += (BR - b.y) * Math.min(1, dt * 12);
      b.vx = o.vx;
      b.vz = o.vz;
      b.vy = 0;
      return;
    }
    if (b.y > BR + 0.005 || b.vy > 0.2) {
      b.vy -= 9.8 * dt;
      const v = hyp(b.vx, b.vy, b.vz),
        f = 1 - 0.0045 * v * dt;
      b.vx *= f;
      b.vz *= f;
      b.vz += b.spin * 5.5 * dt;
      b.y += b.vy * dt;
      if (b.y < BR) {
        b.y = BR;
        if (b.vy < -1.3) {
          this.on('bounce', -b.vy);
          b.vy *= -0.5;
        } else b.vy = 0;
        b.vx *= 0.8;
        b.vz *= 0.8;
        b.spin *= 0.4;
      }
    } else {
      const v = hyp(b.vx, b.vz);
      if (v > 0.02) {
        const wet = this.wet ? 0.78 : 1; // ho'l maysada to'p uzoqroq sirpanadi
        const f = Math.max(0, 1 - ((1.5 + 0.24 * v) * wet * dt) / v);
        b.vx *= f;
        b.vz *= f;
      }
    }
    const x0 = b.x;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    // ustunlar va to'sin
    for (const s of [-1, 1]) {
      const gx = s * P.L;
      if ((x0 - gx) * (b.x - gx) > 0 && Math.abs(b.x - gx) > 0.2) continue;
      for (const e of [-1, 1]) {
        const pz = e * (P.goal + 0.06),
          dx = b.x - gx,
          dz = b.z - pz,
          d = hyp(dx, dz);
        if (d < 0.17 && b.y < P.bar + 0.1) {
          const nx = dx / (d || 1),
            nz = dz / (d || 1),
            vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.7 * vn * nx;
            b.vz -= 1.7 * vn * nz;
            this.on('post');
            this.shot = null;
          }
        }
      }
      if (Math.abs(b.z) < P.goal && Math.abs(b.y - P.bar - 0.06) < 0.17 && Math.abs(b.x - gx) < 0.2) {
        b.vy = Math.abs(b.vy) * (b.y > P.bar + 0.06 ? 0.6 : -0.6);
        b.vx *= b.y > P.bar + 0.06 ? 0.7 : -0.45;
        this.on('post');
        this.shot = null;
      }
    }
    if (this.phase !== 'play' && this.phase !== 'pen') return this._net();
    const past = Math.abs(b.x) > P.L + BR;
    if (past) {
      const s = Math.sign(b.x);
      if (Math.abs(b.z) < P.goal && b.y < P.bar) return this._goal(this.dir[0] === s ? 0 : 1, s);
      if (this.phase === 'pen') return this._penDone(false);
      const def = this.dir[0] === s ? 1 : 0; // shu darvoza himoyachisi
      const last = b.last?.t ?? def;
      if (last === def) this._stop('corner', 1 - def, s * (P.L - 0.3), Math.sign(b.z || 1) * (P.W - 0.3));
      else {
        if (this.shotWas) this.on('miss', this.shotWas);
        this._stop('goalkick', def, s * (P.L - 5.2), Math.sign(b.z || 1) * 4);
      }
    } else if (Math.abs(b.z) > P.W + BR && this.phase === 'play') {
      this._stop('throw', b.last ? 1 - b.last.t : 0, clamp(b.x, -P.L + 1, P.L - 1), Math.sign(b.z) * P.W, 0.8);
    }
  }
  /** Darvoza ichida to'p to'rga ilinadi */
  _net() {
    const b = this.b,
      ax = Math.abs(b.x) - P.L;
    if (ax < 0.05 || ax > 3 || !this.inNet) return;
    const s = Math.sign(b.x),
      deep = 1.9 - (b.y / P.bar) * 0.9;
    if (ax > deep) {
      if (!this.netHit) {
        this.netHit = true;
        this.on('net', { s, x: b.x, y: b.y, z: b.z, k: clamp(Math.abs(b.vx) / 20, 0.3, 1.2) });
      }
      b.x = s * (P.L + deep);
      b.vx *= -0.12;
      b.vz *= 0.3;
    }
    if (Math.abs(b.z) > P.goal - 0.1) {
      b.z = Math.sign(b.z) * (P.goal - 0.1);
      b.vz *= -0.2;
    }
    if (b.y > P.bar - 0.1) {
      b.y = P.bar - 0.1;
      b.vy *= -0.2;
    }
  }

  // ─────────── gol ───────────
  _goal(t, s) {
    const b = this.b;
    this.inNet = true;
    this.netHit = false;
    if (this.phase === 'pen') return this._penDone(true);
    this.score[t]++;
    const own = b.last && b.last.t !== t && !this.shotWas;
    const by = own ? b.last : this.shotWas?.t === t ? this.shotWas : b.last?.t === t ? b.last : b.prev || b.last;
    const as = !own && this.assist && this.assist !== by && this.assist.t === t ? this.assist : null;
    const g = { t, n: by?.n ?? 9, own, min: this.minute + 1, as: as?.n };
    this.scorers.push(g);
    this.scorer = by && by.t === t ? by : this.team(t).find((p) => p.f.pos === 'ST');
    this.phase = 'goal';
    this.pt = 0;
    this.excite = t === 0 ? [1.2, 0.05] : [0.05, 1.2];
    this.kickNext = 1 - t;
    for (const p of this.team(t)) {
      if (p.gk) continue;
      p.act = null;
      p.pend = null;
    }
    this.clip = null; // takror — gol lahzasidan sal keyin olinadi
    this.on('goal', g);
  }

  // ─────────── penaltilar seriyasi ───────────
  startPens() {
    this.pens = { s: [[], []], turn: 0, round: 0 };
    this.period = 5;
    this.dir = [1, -1];
    this._penNext();
  }
  _penNext() {
    const S = this.pens,
      t = S.turn;
    // ikkala jamoa ham o'ngdagi darvozaga tepadi
    this.dir = t === 0 ? [1, -1] : [-1, 1];
    const b = this.b;
    const kick = this.team(t).filter((p) => !p.gk);
    const taker = kick[(9 - (S.s[t].length % 10) + kick.length) % kick.length];
    Object.assign(b, { x: P.L - P.spot, y: BR, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, last: null, target: null });
    for (const p of this.players) {
      if (p.off) continue;
      Object.assign(p, { vx: 0, vz: 0, sp: 0, act: null, pend: null, stun: 0, cool: 0, runup: null, react: undefined });
      p.x = 4 + (p.i % 2) * 1.4;
      p.z = (p.t ? -1 : 1) * (3 + p.i * 0.95);
      p.ry = Math.PI / 2;
      p.tx = p.x;
      p.tz = p.z;
      p.want = 0;
    }
    const gk = this.gkOf(1 - t),
      gk2 = this.gkOf(t);
    Object.assign(gk, { x: P.L - 0.25, z: 0, ry: -Math.PI / 2 });
    Object.assign(gk2, { x: P.L - 10, z: 24, ry: Math.PI });
    taker.x = b.x - 3;
    taker.z = 0.7;
    taker.ry = Math.PI / 2;
    this.dir = [1, 1];
    this.set = { type: 'penalty', team: t, taker, t: 0, ang: 0, aim: 0 };
    this.phase = 'penset';
    this.pt = 0;
    this.shot = this.shotWas = null;
    this.inNet = false;
    this.power = 0;
    this.me = t === this.human ? taker : this.human >= 0 ? gk : null;
    this.keepDive = null;
    this.on('penset', { t, taker });
  }
  _penStep(dt) {
    const S = this.set,
      I = this.inp;
    if (this.phase === 'penset') {
      S.t += dt;
      // o'yinchi darvozabon: tomonni tanlaydi
      if (S.team !== this.human && this.human >= 0) {
        if (Math.abs(I.z) > 0.4) this.keepDive = Math.sign(I.z);
        else if (I.pass || I.shootHit) this.keepDive = 0;
      }
      this._setStep(dt);
      return;
    }
    // zarba uchmoqda
    const gk = this.gkOf(1 - S0(this));
    this._saveCheck(gk);
    if (this.b.owner === gk || (this.pt > 0.3 && this.b.last === gk) || this.pt > 3) this._penDone(false);
  }
  /** Penaltida darvozabon tomon tanlaydi (o'yinchi bo'lsa - uning buyrug'i) */
  _penKeeper(team) {
        const gk = this.gkOf(1 - team);
        // darvozabon tomonni oldindan taxmin qiladi
        const human = gk.t === this.human;
        const s = this.shot;
        const guess = human ? (this.keepDive === null ? (Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? 1 : -1) : this.keepDive) : Math.random() < 0.02 + this.D.gk * 0.1 ? (Math.abs(s?.tz ?? 0) < 0.9 ? 0 : Math.sign(s?.tz ?? 0)) : [-1, 0, 1][(Math.random() * 3) | 0];
        gk.react = 9;
        gk.at = 0;
        gk.cool = 0;
        gk.up = clamp((s?.ty ?? 0.6) / 2.2, 0, 1) * (Math.random() < 0.5 ? 1 : 0.6);
        gk.reach = 0.5;
        if (guess === 0) gk.act = 'catch';
        else {
          gk.act = 'dive';
          gk.dz = guess;
          gk.side = Math.sign(guess * -Math.sin(gk.ry)) || 1;
          gk.vz = guess * 3.6;
        }
  }
  _penDone(ok) {
    if (this.phase === 'penwait') return;
    const S = this.pens,
      t = this.done?.team ?? S.turn;
    S.s[t].push(ok);
    this.phase = 'penwait';
    this.pt = 0;
    this.inNet = ok;
    this.excite = t === 0 ? (ok ? [1, 0.1] : [0.05, 1]) : ok ? [0.1, 1] : [1, 0.05];
    this.on('pen', { t, ok, s: S.s });
    // hal bo'ldimi
    const n = S.s.map((l) => l.filter(Boolean).length),
      k = S.s.map((l) => l.length);
    const left = k.map((v) => Math.max(0, 5 - v));
    let win = -1;
    if (k[0] >= 5 && k[1] >= 5) {
      if (k[0] === k[1] && n[0] !== n[1]) win = n[0] > n[1] ? 0 : 1;
    } else if (n[0] > n[1] + left[1]) win = 0;
    else if (n[1] > n[0] + left[0]) win = 1;
    S.win = win;
    S.turn = 1 - t;
  }

  // ─────────── kadr ───────────
  update(dt) {
    dt = Math.min(dt, 0.05);
    const n = dt > 0.022 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      this._step(dt / n);
      // bir martalik tugmalar faqat birinchi qadamda
      Object.assign(this.inp, { pass: 0, thru: 0, lob: 0, tackle: 0, slide: 0, swap: 0, shootHit: 0 });
    }
  }

  _step(dt) {
    this.dt = dt;
    this.t += dt;
    this.pt += dt;
    const b = this.b,
      ph = this.phase;
    for (let i = 0; i < 2; i++) {
      const near = clamp((b.x * this.dir[i] - 18) / 34, 0, 1) * (this.poss === i ? 0.42 : 0.12) + 0.1;
      this.excite[i] += (near - this.excite[i]) * Math.min(1, dt * (this.excite[i] > near ? 0.35 : 1.2));
    }
    if (ph === 'intro') {
      if (this.pt > 5.2) this._place(0);
      return;
    }
    if (ph === 'half' || ph === 'end' || ph === 'replay') return;
    if (ph === 'penset' || ph === 'pen' || ph === 'penwait') {
      if (ph !== 'penwait') this._penStep(dt);
      for (const p of this.players) this._move(p, dt);
      this._ball(dt);
      this._record(dt);
      if (this.phase === 'penwait' && this.pt > 2.6) {
        if (this.pens.win >= 0) return this._end();
        this._penNext();
      }
      return;
    }
    if (this.shot) {
      this.shot.t += dt;
      this.shotWas = this.shot.by;
      this.shotT = 0;
      if (this.shot.t > 2.2) this.shot = null;
    } else if (this.shotWas && (this.shotT = (this.shotT || 0) + dt) > 1.4) this.shotWas = null;

    this._predict();
    if (ph === 'play') {
      this.clock += dt;
      if (b.owner) this.stats[b.owner.t].poss += dt;
      if (this.me && (this.me.off || (this.me.gk && b.owner !== this.me))) this._pick();
      // avtomatik almashish: raqibda bo'lganda to'pga eng yaqin himoyachi
      if (this.human >= 0 && this.me) {
        this.swapT = (this.swapT || 0) - dt;
        const own = b.owner;
        if (this.inp.swap) {
          const q = this._near(this.human, b.x, b.z, this.me);
          if (q) this.me = q;
          this.swapT = 1.6;
        } else if (this.swapT <= 0 && (!own || own.t !== this.human) && b.target?.t !== this.human) {
          const q = this._near(this.human, b.x + b.vx * 0.4, b.z + b.vz * 0.4);
          if (q && q !== this.me && hyp(q.x - b.x, q.z - b.z) + 3.5 < hyp(this.me.x - b.x, this.me.z - b.z)) {
            this.me = q;
            this.swapT = 0.8;
          }
        }
      }
      this._offball();
      const own = b.owner;
      if (own && !own.pend && (own !== this.me || this.auto || own.gk)) {
        if (own.t === this.human && own.gk && !this.auto && own.hold > -2.5 && (this.inp.pass || this.inp.lob || this.inp.shootHit)) {
          // darvozabon to'pi: o'yinchi buyrug'i
          own.hold = 0;
          const d = this.dir[own.t];
          if (this.inp.pass) {
            const q = this._mateByAngle(own, this.inp.x || d, this.inp.z, 34) || this._near(own.t, own.x + d * 14, own.z);
            this.pass(own, q);
          } else this.lob(own, own.x + d * 46, this.inp.z * 24);
        } else {
          own.think -= dt;
          if (own.think <= 0) {
            own.think = (own.t === this.human ? 0.3 : this.D.think) * rnd(0.8, 1.3);
            if (!(own.gk && own.hold > 0)) this._decide(own);
          }
          if (!own.gk) this._dribble(own);
          else {
            own.want = 0;
          }
        }
      }
      if (this.me && !this.auto && !this.me.gk) this._control(this.me, dt);
    } else if (ph === 'set') {
      const o = {};
      for (const p of this.players) {
        if (p.off || p === this.set.taker) {
          p.want = 0;
          continue;
        }
        p.want = 0;
        p.tx = p.x;
        p.tz = p.z;
      }
      this._setStep(dt);
    } else if (ph === 'dead') {
      for (const p of this.players) {
        p.want = Math.min(p.want, p.max * 0.45);
        p.pend = null;
      }
      if (this.pt > this.next.wait) {
        this.inNet = false;
        if (this._timeUp()) return;
        this._setPiece(this.next);
      }
    } else if (ph === 'goal') {
      // gol urgan burchakka yuguradi, sheriklari orqasidan
      const s = this.scorer,
        t = this.scorers[this.scorers.length - 1].t,
        d = this.dir[t];
      for (const p of this.players) {
        if (p.off) continue;
        if (p.t === t && !p.gk) {
          if (p === s) {
            p.tx = d * (P.L - 6);
            p.tz = (s.z >= 0 ? 1 : -1) * (P.W - 5);
            p.want = this.pt < 2.2 ? 6 : 0;
            if (!p.act) {
              p.act = 'joy';
              p.at = 0;
            }
          } else {
            p.tx = s.x - d * 1.5 + ((p.i % 3) - 1) * 1.2;
            p.tz = s.z + ((p.i % 4) - 1.5) * 1.1;
            p.want = p.i > 3 ? 6.4 : 3;
            if (this.pt > 1.8 && !p.act && p.i > 5) {
              p.act = 'joy';
              p.at = 0;
            }
          }
        } else p.want = 0;
      }
      if (!this.clip && this.pt > 0.9) this.clip = this.rec.slice(-125);
      if (this.pt > 3.6) {
        this.phase = 'replay';
        this.pt = 0;
        this.on('replay', this.clip);
        return;
      }
    }
    for (const p of this.players) this._move(p, dt);
    this._collide();
    if (this.phase === 'play') for (const t of [0, 1]) this._saveCheck(this.gkOf(t));
    this._ball(dt);
    if (this.phase === 'play' && !b.owner) this._freeBall(dt);
    this._record(dt);
    if (this.phase === 'play') this._timeUp(true);
  }

  /** Taym tugadimi (o'yin to'xtaganda yoki to'p xavfsiz joyda) */
  _timeUp(play = false) {
    if (this.clock < this.half) return false;
    if (!this.added) {
      this.added = rnd(3, 8);
      this.on('added', Math.max(1, Math.round((this.added / this.half) * 45)));
    }
    if (this.clock < this.half + this.added) return false;
    if (play && (Math.abs(this.b.x) > 28 || this.shot)) return false;
    this.on('whistle', 'long');
    if (this.period === 1) {
      this.phase = 'half';
      this.on('half');
    } else if (this.cup && this.score[0] === this.score[1]) {
      this.on('pens');
      this.startPens();
    } else this._end();
    return true;
  }
  /** Ikkinchi taym */
  second() {
    this.period = 2;
    this.clock = 0;
    this.added = 0;
    this.dir = [-1, 1];
    for (const p of this.players) p.st = 1;
    this._place(1);
  }
  /** Takror tugadi */
  resume() {
    this.inNet = false;
    this.rec.length = 0;
    if (this._timeUp()) return;
    this._place(this.kickNext);
  }
  _end() {
    this.phase = 'end';
    this.on('end', { score: this.score, pens: this.pens?.s.map((l) => l.filter(Boolean).length) });
  }

  // ─────────── takror uchun yozib borish (30 marta/s) ───────────
  _record(dt) {
    this.recT += dt;
    if (this.recT < 1 / 30) return;
    this.recT = 0;
    const b = this.b;
    this.rec.push({ b: [b.x, b.y, b.z], p: this.players.map((p) => [p.x, p.z, p.ry, p.sp, p.ph, p.act, p.at, p.side, p.up, p.off]) });
    if (this.rec.length > 170) this.rec.shift();
  }
}
const S0 = (m) => m.done?.team ?? m.pens.turn;
