// JAHON CHEMPIONATI: 32 terma jamoa, 8 guruh, keyin 1/8 finaldan finalgacha. O'yinchi o'z jamoasining o'yinlarini o'zi
// o'ynaydi, qolgan natijalar jamoalar kuchiga qarab hisoblanadi. Holat brauzerda saqlanadi — istalgan payt davom etadi.
import { NATIONS, TEAMS } from './teams.js';

const KEY = 'uys-cup';
const RR = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [3, 1],
  ],
  [
    [0, 3],
    [1, 2],
  ],
];
export const LETTERS = 'ABCDEFGH';
export const STAGES = ['1/8 final', 'Chorak final', 'Yarim final', 'FINAL'];
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const poisson = (l) => {
  let k = 0,
    p = Math.exp(-l),
    s = p;
  const u = Math.random();
  while (u > s && k < 8) {
    k++;
    p *= l / k;
    s += p;
  }
  return k;
};
/** Ikki jamoa o'yini natijasi (o'ynalmagan o'yinlar uchun): [a, b] yoki durangda penaltilar bilan [a, b, pa, pb] */
export function simulate(a, b, ko = false) {
  const A = TEAMS.get(a),
    B = TEAMS.get(b),
    d = (A.ovr - B.ovr) * 0.055;
  const r = [poisson(1.35 * Math.exp(d)), poisson(1.35 * Math.exp(-d))];
  if (ko && r[0] === r[1]) {
    const w = Math.random() < 0.5 + d * 0.12;
    const l = 2 + Math.floor(Math.random() * 3);
    r.push(w ? l + 1 : l, w ? l : l + 1);
  }
  return r;
}
const winner = (m) => (m.r[0] !== m.r[1] ? (m.r[0] > m.r[1] ? m.a : m.b) : m.r[2] > m.r[3] ? m.a : m.b);

export class Cup {
  constructor(data) {
    Object.assign(this, data);
  }

  static create({ team, diff = 'mid', half = 90 }) {
    // to'rtta savat: kuchlilar turli guruhlarda bo'ladi
    const list = [...NATIONS].sort((a, b) => b.ovr - a.ovr).map((t) => t.id);
    const groups = Array.from({ length: 8 }, () => []);
    for (let p = 0; p < 4; p++) shuffle(list.slice(p * 8, p * 8 + 8)).forEach((id, i) => groups[i].push(id));
    groups.forEach(shuffle);
    const games = [];
    for (let r = 0; r < 3; r++) groups.forEach((g, gi) => RR[r].forEach(([x, y]) => games.push({ s: 'g', g: gi, k: r, a: g[x], b: g[y], r: null })));
    const c = new Cup({ v: 1, team, diff, half, groups, games, round: 0, out: false, champ: null, goals: 0 });
    c.save();
    return c;
  }
  static load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      return d?.v === 1 && TEAMS.has(d.team) ? new Cup(d) : null;
    } catch {
      return null;
    }
  }
  save() {
    localStorage.setItem(KEY, JSON.stringify({ ...this }));
  }
  static clear() {
    localStorage.removeItem(KEY);
  }

  get group() {
    return this.groups.findIndex((g) => g.includes(this.team));
  }
  get done() {
    return !!this.champ;
  }
  /** Joriy bosqich nomi */
  get stage() {
    return this.round < 3 ? `${LETTERS[this.group]} guruhi · ${this.round + 1}-tur` : STAGES[Math.min(3, this.round - 3)];
  }
  /** Joriy turdagi o'yinlar */
  current() {
    return this.games.filter((m) => (this.round < 3 ? m.s === 'g' && m.k === this.round : m.s === 'k' && m.k === this.round - 3));
  }
  /** O'yinchining navbatdagi o'yini */
  next() {
    if (this.champ || this.out) return null;
    return this.current().find((m) => !m.r && (m.a === this.team || m.b === this.team)) || null;
  }

  /** Guruh jadvali: [{ id, p, w, d, l, gf, ga, pts }] */
  table(gi) {
    const T = new Map(this.groups[gi].map((id) => [id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
    for (const m of this.games) {
      if (m.s !== 'g' || m.g !== gi || !m.r) continue;
      for (const [me, x, y] of [
        [m.a, m.r[0], m.r[1]],
        [m.b, m.r[1], m.r[0]],
      ]) {
        const t = T.get(me);
        t.p++;
        t.gf += x;
        t.ga += y;
        if (x > y) (t.w++, (t.pts += 3));
        else if (x === y) (t.d++, t.pts++);
        else t.l++;
      }
    }
    return [...T.values()].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || TEAMS.get(b.id).ovr - TEAMS.get(a.id).ovr);
  }

  /** O'yinchi o'yini tugadi. score — [uy, mehmon], pens — penaltilar yoki null */
  report(score, pens = null) {
    const m = this.next();
    if (!m) return;
    m.r = [score[0], score[1], ...(pens || [])];
    this.goals += m.a === this.team ? score[0] : score[1];
    this._finishRound();
    this.save();
  }

  _finishRound() {
    for (const m of this.current()) if (!m.r) m.r = simulate(m.a, m.b, m.s === 'k');
    if (this.round === 2) {
      // guruhdan ikkitadan jamoa chiqadi: A1–B2, C1–D2 …
      const T = this.groups.map((_, i) => this.table(i));
      const pair = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [1, 0],
        [3, 2],
        [5, 4],
        [7, 6],
      ];
      for (const [x, y] of pair) this.games.push({ s: 'k', k: 0, a: T[x][0].id, b: T[y][1].id, r: null });
      if (!T[this.group].slice(0, 2).some((t) => t.id === this.team)) this.out = true;
    } else if (this.round > 2) {
      const cur = this.current(),
        k = this.round - 3;
      if (k === 3) {
        this.champ = winner(cur[0]);
        if (this.champ !== this.team) this.out = true;
      } else {
        for (let i = 0; i < cur.length; i += 2) this.games.push({ s: 'k', k: k + 1, a: winner(cur[i]), b: winner(cur[i + 1]), r: null });
        if (cur.some((m) => (m.a === this.team || m.b === this.team) && winner(m) !== this.team)) this.out = true;
      }
    }
    if (!this.champ) this.round++;
    // chiqib ketgan bo'lsa — qolgan o'yinlar hisoblanib, chempion aniqlanadi
    if (this.out && !this.champ) this._finishRound();
  }

  /** Setka: har bosqichdagi o'yinlar ro'yxati */
  bracket() {
    return [0, 1, 2, 3].map((k) => this.games.filter((m) => m.s === 'k' && m.k === k));
  }
  static winner(m) {
    return m.r ? winner(m) : null;
  }
}
