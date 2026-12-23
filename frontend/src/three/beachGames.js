// Plyaj o'yinlari: 2 × 2 voleybol, banka urish tiri, gidrotsikl slalomi va suzish poygasi.
//  • Voleybol va tir — boshqaruvni to'liq oladi (street.game): o'z kamerasi yoki mo'ljal;
//  • slalom va suzish — oddiy qayiq/suzish ustiga qo'yilgan poyga (vaqt, darvozalar, raqiblar).
// "O'YINLAR" kioskida yoki har bir o'yin joyida E bosilsa — tanlash oynasi ochiladi (ui/beachUI.js).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant, nightGlow } from './materials.js';
import { BEACH, FAR_SHORE, LAKE_Y, PIER, shoreY } from './layout.js';
import { BEACH_BOXES } from './beach.js';
import { KIOSK as BOAT_KIOSK } from './boat.js';
import { makeFootballer, setKit } from './football/kit.js';
import { advance, pose } from './football/pose.js';
import { makePlayerAvatar } from './carDoor.js';
import { rigAvatar } from './avatarPose.js';

const OX = BEACH.x2,
  OZ = FAR_SHORE,
  SAND = 0.035;
const { clamp, lerp } = THREE.MathUtils;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const hyp = Math.hypot;

/** Joylar (dunyo koordinatalarida) */
const HUT = { x: OX - 212, z: OZ + 34 };
const TIR = { x: OX - 91, z: OZ + 33.2 };
const COURT = { x: OX - 238, z: OZ + 18 }; // voleybol maydoni markazi (beach.js: VB)
const LANES = [-192, -188.6, -185.2, -181.8].map((u) => OX + u);
const SWIM_A = OZ - 3.5,
  SWIM_B = OZ - 47; // suzish: qirg'oqdan qalqovuchgacha va orqaga
const SPOTS = [
  { x: HUT.x, z: HUT.z + 2.6, r: 3, game: null, text: "E — PLYAJ O'YINLARI: voleybol, tir, slalom, suzish 🏐" },
  { x: TIR.x, z: TIR.z + 1.6, r: 2.6, game: 'cans', text: 'E — banka urish tiri 🥫' },
  { x: COURT.x - 10, z: COURT.z, r: 3, game: 'volley', text: "E — voleybol o'ynash (2 × 2) 🏐" },
  { x: LANES[1] + 1.7, z: OZ + 1.5, r: 4, game: 'swim', text: 'E — suzish poygasi 🏊' },
  { x: BOAT_KIOSK.x + 7.5, z: BOAT_KIOSK.z - 1, r: 2.8, game: 'jet', text: 'E — gidrotsikl slalomi 🌊' },
];

/** Slalom darvozalari: markazi, o'tish yo'nalishi keyingi darvozaga qarab hisoblanadi */
const PX = PIER.x + 116; // ko'prik o'qi (VX)
const GATES = [
  [-108, -58], [-141, -88], [-172, -122], [-205, -154], [-238, -122], [-270, -156], [-302, -128], [-322, -176],
  [-262, -198], [-205, -182], [-150, -200], [-104, -160], [-79, -112], [-79, -70],
].map(([x, z]) => ({ x: PX + x, z: OZ + z }));
GATES.forEach((g, i) => {
  const a = GATES[Math.max(0, i - 1)],
    b = GATES[Math.min(GATES.length - 1, i + 1)];
  g.ry = Math.atan2(b.x - a.x, b.z - a.z);
});
const GATE_W = 5.2; // yarim kenglik
export const MEDALS = { jet: [62, 78, 98] };

const REC = 'uys-beach';
export const beachRecords = () => {
  try {
    return JSON.parse(localStorage.getItem(REC) || '{}');
  } catch {
    return {};
  }
};

const FONT = '"Exo 2", Manrope, Arial, sans-serif';
function sign(w, h, draw, day = 0.35, night = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: day, roughness: 0.6 });
  m.userData.ownUV = m.userData.noCast = true;
  return nightGlow(m, night - day, day);
}
const label = (text, a, b, fg = '#fff', size = 0.56) =>
  sign(1024, 192, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, w, 0);
    k.addColorStop(0, a);
    k.addColorStop(1, b);
    g.fillStyle = k;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = `800 italic ${Math.round(h * size)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h * 0.53, w - 40);
  });

export class BeachGames {
  constructor(world) {
    this.world = world;
    this.mode = null; // null | 'volley' | 'cans' | 'jet' | 'swim'
    this.hint = '';
    this.res = null;
    this.t = 0;
    this._static();
    this.dyn = new THREE.Group();
    this.dyn.name = 'beach-games';
    world.scene.add(this.group, this.dyn);
  }
  get st() {
    return this.world.street;
  }

  // ─────────── qo'zg'almas narsalar: kiosk, tir, belgilar ───────────
  _static() {
    const b = new Builder();
    const wood = matVariant('deckWood', 0xa98059),
      dark = matVariant('deckWood', 0x6d4d33),
      white = matVariant('trimWhite', 0xf5f3ee),
      pink = matVariant('trimWhite', 0xff3d97),
      teal = matVariant('trimWhite', 0x18a999),
      yellow = matVariant('trimWhite', 0xffc62e);
    const block = (x1, x2, z1, z2) => BEACH_BOXES.push({ x1, x2, z1, z2, beach: true });
    const awning = (x, y, z, w, d, n, rx) => {
      for (let i = 0; i < n; i++) b.box(i & 1 ? white : pink, w / n, 0.05, d, x - w / 2 + (w / n) * (i + 0.5), y, z, 0, { rx });
    };
    // kiosk
    b.push(HUT.x, 0, HUT.z);
    b.box(wood, 4.4, 0.16, 3, 0, 0.1, 0);
    b.boxB(dark, 4, 2.6, 0.12, 0, 0.18, -1.2);
    for (const s of [-1, 1]) b.boxB(wood, 0.12, 2.6, 2.4, s * 2, 0.18, 0);
    b.boxB(wood, 4, 1, 0.16, 0, 0.18, 1.15);
    b.box(white, 4.3, 0.07, 0.5, 0, 1.22, 1.2);
    awning(0, 2.95, 0.35, 4.8, 3.6, 8, 0.16);
    b.plane(label("PLYAJ O'YINLARI", '#ff2f8f', '#5b3df0'), 4.4, 0.82, 0, 3.5, 1.6);
    b.box(dark, 4.5, 0.9, 0.08, 0, 3.5, 1.54);
    // peshtaxtada to'p va kubok
    b.sphere(yellow, 0.14, -1.3, 1.4, 1.2, { seg: 16, segY: 12 });
    b.cyl('brass', 0.05, 0.13, 0.26, 0.9, 1.4, 1.2, 12);
    b.cyl('brass', 0.12, 0.06, 0.2, 0.9, 1.6, 1.2, 14);
    b.pop();
    block(HUT.x - 2.2, HUT.x + 2.2, HUT.z - 1.4, HUT.z + 1.4);

    // tir
    b.push(TIR.x, 0, TIR.z);
    b.box(wood, 7, 0.14, 7.8, 0, 0.08, -3.4);
    b.boxB(wood, 6.6, 0.9, 0.16, 0, 0.12, 0);
    b.box(white, 6.9, 0.07, 0.5, 0, 1.05, 0);
    for (const s of [-1, 1]) {
      b.boxB(teal, 0.14, 3, 0.14, s * 3.3, 0.12, 0);
      b.boxB(teal, 0.14, 3, 7, s * 3.35, 0.12, -3.5);
    }
    b.boxB(matVariant('fabricBlue', 0x26306e), 6.8, 3.1, 0.1, 0, 0.12, -7);
    b.box(wood, 6.4, 0.08, 0.7, 0, 1.0, -5.6); // bankalar stoli
    for (const s of [-3, -1, 1, 3]) b.boxB(dark, 0.09, 0.9, 0.5, s, 0.12, -5.6);
    b.box(wood, 6.4, 0.07, 0.4, 0, 2.12, -6.2); // o'rdaklar javoni
    awning(0, 3.35, -3.2, 7.4, 8.4, 12, 0.05);
    b.plane(label('BANKA URISH', '#18a999', '#2f7dd8'), 6.2, 0.95, 0, 3.75, 0.98);
    b.box(dark, 6.4, 1.05, 0.08, 0, 3.75, 0.92);
    b.pop();
    block(TIR.x - 3.5, TIR.x + 3.5, TIR.z - 7.2, TIR.z + 0.25);

    // belgi taxtachalari: voleybol, suzish, slalom
    const board = (x, z, m, ry) => {
      b.push(x, 0, z, ry);
      for (const s of [-1, 1]) b.boxB(dark, 0.09, 2.3, 0.09, s * 1.15, 0, 0);
      b.box(white, 2.5, 0.62, 0.05, 0, 2.0, 0);
      b.plane(m, 2.4, 0.5, 0, 2.0, 0.03);
      b.plane(m, 2.4, 0.5, 0, 2.0, -0.03, { ry: Math.PI });
      b.pop();
      block(x - 0.2, x + 0.2, z - 0.2, z + 0.2);
    };
    board(COURT.x - 10, COURT.z + 6.5, label('VOLEYBOL 2 × 2', '#f0a81c', '#e0461f'), 0);
    board(LANES[1] + 1.7, OZ + 5.4, label('SUZISH POYGASI', '#1f8fd8', '#1a3fa8'), 0);
    board(BOAT_KIOSK.x + 7.5, BOAT_KIOSK.z + 2.4, label('SLALOM', '#ff5a1f', '#b8159a'), 0);
    // suzish yo'laklari: arqonli qalqovuchlar va burilish belgilari
    for (let i = 0; i <= 4; i++) {
      const x = LANES[0] - 1.7 + i * 3.4;
      for (let z = SWIM_A - 10; z > SWIM_B - 1; z -= 2.6) b.sphere(i & 1 ? 'flowerYellow' : pink, 0.13, x, LAKE_Y + 0.05, z, { seg: 8, segY: 6 });
    }
    LANES.forEach((x) => b.cyl(yellow, 0.34, 0.42, 0.9, x, LAKE_Y + 0.35, SWIM_B - 1.2, 12));
    this.group = b.build({ name: 'beach-games-static' });
  }

  // ─────────── kirish ───────────
  _spot(pos) {
    if (!pos || this.mode || this.st.swimming) return null;
    return SPOTS.find((s) => hyp(pos.x - s.x, pos.z - s.z) < s.r) || null;
  }
  prompt(pos) {
    if (this.mode === 'swim') return 'E — poygadan chiqish';
    return this._spot(pos)?.text || null;
  }
  interact(pos) {
    if (this.mode === 'swim') return this.leave(), true;
    const s = this._spot(pos);
    if (!s) return false;
    this.world.releaseInput?.();
    this.world.hooks.onBeachGames?.(s.game);
    return true;
  }

  start(game, diff = 'mid') {
    const st = this.st;
    if (!st.active || this.mode) return;
    if ((game === 'volley' || game === 'swim') && !this.world.people?.ready) return this.world.hooks.onToast?.("Sheriklaringiz hali yo'lda (internet sekin). Birozdan keyin qayta bosing");
    if (st.driving) st.exitCar();
    if (st.resting) st._standUp();
    this.mode = game;
    this.diff = diff;
    this.res = null;
    this.time = 0;
    this.count = 3.2; // 3-2-1
    st.prompt = null;
    this['_start_' + game]();
    st.emit();
  }

  /** O'yin tugadi: natija oynasi (UI) va mukofot */
  _finish(res) {
    if (!this.mode) return;
    const game = this.mode,
      R = beachRecords();
    let record = false;
    const best = (k, v, less) => {
      if (R[k] === undefined || (less ? v < R[k] : v > R[k])) {
        record = R[k] !== undefined;
        R[k] = v;
      }
    };
    if (game === 'cans') best('cans', res.score, false);
    if (game === 'jet') best('jet', +res.time.toFixed(2), true);
    if (game === 'swim') best('swim', +res.time.toFixed(2), true);
    if (game === 'volley' && res.win) R.volley = (R.volley || 0) + 1;
    localStorage.setItem(REC, JSON.stringify(R));
    this.res = { game, record, best: R[game], ...res };
    this.world.hooks.onBeachEnd?.(this.res);
    this.leave();
  }

  leave() {
    const g = this.mode;
    if (!g) return;
    this['_stop_' + g]?.();
    this.mode = null;
    this.hint = '';
    const st = this.st;
    if (st.game) {
      st.game = null;
      this.world.camera.fov = 70;
      this.world.camera.updateProjectionMatrix();
    }
    st.prompt = null;
    this.world.hooks.onBeach?.(null);
    st.emit();
  }
  reset() {
    this.leave();
  }

  /** HUD uchun (ui/beachUI.js) */
  _hud(o) {
    this.world.hooks.onBeach?.({ game: this.mode, count: this.count > 0 ? Math.ceil(this.count - 0.2) : 0, ...o });
  }
  _tick(dt) {
    if (this.count > 0) {
      const a = Math.ceil(this.count);
      this.count -= dt;
      if (Math.ceil(this.count) !== a) this._beep(this.count > 0 ? 520 : 880);
      return true;
    }
    this.time += dt;
    return false;
  }
  _beep(f = 660, len = 0.12, vol = 0.12) {
    const st = this.st;
    if (st.audio && !st.audio.enabled) return;
    try {
      const ac = this.world.audioCtx(),
        o = ac.createOscillator(),
        g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + len);
      o.connect(g).connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + len + 0.02);
    } catch {
      /* ovozsiz */
    }
  }

  /** Har kadr (world._updateSurface): slalom va suzish; voleybol va tir street.update dan */
  tick(dt) {
    this.t += dt;
    if (this.mode === 'jet') this._up_jet(dt);
    else if (this.mode === 'swim') this._up_swim(dt);
  }
  // street.game sifatida
  update(dt, inp) {
    if (this.mode === 'volley') this._up_volley(Math.min(dt, 0.05), inp);
    else if (this.mode === 'cans') this._up_cans(Math.min(dt, 0.05));
  }
  look(dy, dp) {
    const st = this.st;
    if (this.mode !== 'cans') return;
    st.yaw = clamp(st.yaw + dy, -0.7, 0.7);
    st.pitch = clamp(st.pitch + dp, -0.5, 0.45);
  }
  action() {
    if (this.mode === 'volley') this.press = this.V.clock;
    else if (this.mode === 'cans') this._throw(0, 0);
  }
  tap(x, y) {
    if (this.mode === 'cans') this._throw(x, y);
    else this.action();
  }

  // ═════════════════════════════ VOLEYBOL ═════════════════════════════
  _start_volley() {
    const w = this.world,
      st = this.st;
    if (!this.V) {
      const K = [
        { c1: 0xffc62e, c2: 0xff2f8f, shorts: 0xff2f8f, socks: 0xffc62e, num: 0xffc62e, pattern: 'plain', boots: 0xc9977b },
        { c1: 0x18a999, c2: 0xffffff, shorts: 0x1a2f6b, socks: 0x18a999, num: 0x18a999, pattern: 'plain', boots: 0xc9977b },
      ];
      const pl = [];
      for (let i = 0; i < 4; i++) {
        const t = i >> 1;
        const av = makeFootballer(w.people, K[t], [1, 2, 7, 9][i], { head: [1, 0, 2, 0][i], tone: [0, 1, 0, 2][i], hair: i });
        if (!av) return this.leave();
        setKit(av, K[t], 25);
        this.dyn.add(av.obj);
        pl.push({ av, t, i, me: i === 0, x: 0, y: 0, z: 0, ry: 0, sp: 0, ph: rnd(6), act: null, at: 0, side: 1, up: 0.5, jump: 0 });
      }
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const g = c.getContext('2d');
      ['#ffd23e', '#ffffff', '#1f7fe0', '#ffd23e', '#ffffff', '#1f7fe0'].forEach((q, i) => {
        g.fillStyle = q;
        g.fillRect((i * 128) / 6, 0, 22, 64);
      });
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5 }));
      ball.castShadow = true;
      const mk = (r1, r2, col) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
        m.renderOrder = 3;
        return m;
      };
      const mark = mk(0.55, 0.72, 0xffe23d),
        ring = mk(0.42, 0.52, 0xff2f8f);
      this.dyn.add(ball, mark, ring);
      this.V = { pl, ball, mark, ring };
    }
    const V = this.V;
    Object.assign(V, { score: [0, 0], clock: 0, serve: 0, flight: null, msg: '', msgT: 0, wait: 0.6, state: 'serve' });
    for (const p of V.pl) p.av.obj.visible = true;
    V.ball.visible = V.ring.visible = true;
    w.beach.volleyOff = true;
    this.press = -9;
    this.hint = "WASD — yugurish · Space — urish (to'p tushayotganda)";
    st.game = this;
    w.camera.fov = 48;
    w.camera.updateProjectionMatrix();
    this._line();
  }
  _stop_volley() {
    for (const p of this.V?.pl || []) p.av.obj.visible = false;
    if (this.V) this.V.ball.visible = this.V.mark.visible = this.V.ring.visible = false;
    this.world.beach.volleyOff = false;
    this.st.pos.set(COURT.x - 10.5, SAND, COURT.z + 1);
    this.st.yaw = -Math.PI / 2;
    this.st.pitch = 0;
  }
  /** Boshlang'ich joylar; chap yarim — bizniki (x < 0) */
  _line() {
    const V = this.V;
    const H = [
      [-5.2, 1.9],
      [-3.2, -1.9],
      [5.2, -1.9],
      [3.2, 1.9],
    ];
    V.pl.forEach((p, i) => {
      p.hx = H[i][0];
      p.hz = H[i][1];
      p.x = p.hx;
      p.z = p.hz;
      p.ry = p.t ? -Math.PI / 2 : Math.PI / 2;
      p.act = null;
    });
    const s = V.pl[V.serve * 2];
    s.x = V.serve ? 7.8 : -7.8;
    s.z = V.serve ? -1.4 : 1.4;
    V.server = s;
    V.state = 'serve';
    V.wait = 1.4;
    V.flight = null;
  }
  /** To'p uchishi: (x, z) nuqtaga T soniyada, y1 balandlikda yetadi; H — yoy balandligi */
  _fly(from, x, z, T, H, y1, kind, touch) {
    const V = this.V,
      b = V.ball.position;
    const side = x < 0 ? 0 : 1;
    const f = (V.flight = { ax: b.x - COURT.x, ay: b.y, az: b.z - COURT.z, x, z, y1, T, H, t: 0, side, kind, touch, by: from });
    // qabul qiluvchi: shu tomondagi eng yaqin (oxirgi tekkan emas)
    const c = V.pl.filter((p) => p.t === side && p !== from);
    c.sort((p, q) => hyp(p.x - x, p.z - z) - hyp(q.x - x, q.z - z));
    f.to = kind === 'pass' || kind === 'set' ? c.find((p) => p.t === from.t) || c[0] : c[0];
    f.out = Math.abs(x) > 8.05 || Math.abs(z) > 4.05;
    this._thump(kind === 'spike' ? 1 : 0.55);
  }
  _thump(k) {
    this._beep(kind2f(k), 0.09, 0.16 * k);
  }
  _touch(p, q) {
    const V = this.V,
      f = V.flight,
      s = p.t ? 1 : -1,
      D = { easy: 0.72, mid: 0.9, hard: 1.05 }[this.diff] || 0.9;
    const n = f.side === p.t && f.kind !== 'over' && f.kind !== 'spike' && f.kind !== 'serve' ? f.touch + 1 : 1;
    p.at = 0;
    if (n === 1) {
      // qabul: to'r oldiga, sherigiga
      p.act = 'catch';
      p.up = 0.05;
      const e = (1 - q) * 2.2;
      this._fly(p, s * rnd(1.4, 2.4) + gz(e) * 0.4, clamp(rnd(-1.4, 1.4) + gz(e), -3.6, 3.6), 1.25, 2.9, 2.35, 'pass', 1);
    } else if (n === 2) {
      p.act = 'catch';
      p.up = 0.95;
      this._fly(p, s * 1.35, clamp(p.z + (p.z > 0 ? -1 : 1) * rnd(1.2, 2.6), -3, 3), 1.05, 2.0, 2.7, 'set', 2);
    } else {
      // hujum
      p.act = 'throw';
      p.at = 0.28;
      p.jump = 1;
      let tx = -s * rnd(3.2, 7.2),
        tz = rnd(-3.5, 3.5);
      if (p.me) {
        const I = this.inp || { f: 0, s: 0 };
        tx = -s * (I.f > 0.3 ? 7.1 : I.f < -0.3 ? 2.4 : 5.6) + gz(0.5);
        tz = (Math.abs(I.s) > 0.3 ? Math.sign(I.s) * 3.2 : rnd(-1.6, 1.6)) + gz(0.6 + (1 - q));
      } else {
        // raqibdan uzoqroq burchakka
        const R = V.pl.filter((r) => r.t !== p.t);
        for (let k = 0; k < 3; k++) {
          const cx = -s * rnd(3, 7.4),
            cz = rnd(-3.7, 3.7);
          const d = (x, z) => Math.min(...R.map((r) => hyp(r.x - x, r.z - z)));
          if (Math.random() < D * 0.8 && d(cx, cz) > d(tx, tz)) [tx, tz] = [cx, cz];
        }
        q = Math.random() < 0.62 + 0.25 * D ? rnd(0.62, 1) : rnd(0.1, 0.5);
        if (Math.random() < 0.09 / D) tx *= 1.25; // autga
      }
      if (q > 0.45) this._fly(p, tx, tz, lerp(0.92, 0.6, (q - 0.45) / 0.55), 0.35, 0.85, 'spike', 0);
      else this._fly(p, -s * rnd(3, 6.5), rnd(-3, 3), 1.5, 2.6, 0.9, 'over', 0);
    }
  }
  _point(t, text) {
    const V = this.V;
    V.score[t]++;
    V.msg = text;
    V.msgT = 1.8;
    V.serve = t;
    V.state = 'point';
    V.wait = 1.9;
    V.flight = null;
    for (const p of V.pl) if (p.t === t) ((p.act = 'joy'), (p.at = 0));
    this._beep(t ? 330 : 880, 0.3, 0.12);
  }
  _up_volley(dt, inp) {
    const V = this.V,
      w = this.world;
    this.inp = inp;
    const wait = this._tick(dt);
    V.clock += dt;
    V.msgT -= dt;
    const f = V.flight,
      me = V.pl[0],
      D = { easy: 0.72, mid: 0.9, hard: 1.05 }[this.diff] || 0.9;
    // ── harakat ──
    for (const p of V.pl) {
      let tx = p.hx,
        tz = p.hz,
        want = 2.6;
      if (V.state === 'serve' && p === V.server) {
        tx = p.x;
        tz = p.z;
      } else if (f && f.to === p) {
        tx = f.x;
        tz = f.z;
        want = 5.3 * (p.t ? 0.72 + 0.28 * D : 0.95);
        // hujumchi biroz orqadan yuguradi
        if (f.kind === 'set' && f.T - f.t > 0.4) tx += (p.t ? 1 : -1) * 0.7;
      } else if (f && f.side === p.t && f.kind === 'pass') tx = (p.t ? 1 : -1) * 2.6;
      if (p.me) {
        const mag = hyp(inp.f, inp.s);
        if (mag > 0.15) {
          const v = (inp.run ? 6.1 : 5.2) * Math.min(1, mag);
          p.x += (inp.f / mag) * v * dt;
          p.z += (inp.s / mag) * v * dt;
          p.sp = v;
          p.ry = Math.atan2(inp.f, inp.s);
        } else {
          p.sp = 0;
          // tugma bosilmasa — yaqin tushayotgan to'pga o'zi bir qadam tashlaydi
          if (f && f.to === p) {
            const d = hyp(tx - p.x, tz - p.z),
              m = Math.min(d, 2.4 * dt);
            if (d > 0.05) {
              p.x += ((tx - p.x) / d) * m;
              p.z += ((tz - p.z) / d) * m;
              p.sp = 2.4;
            }
          }
        }
        p.x = clamp(p.x, -9.5, -0.45);
        p.z = clamp(p.z, -5.6, 5.6);
      } else {
        const dx = tx - p.x,
          dz = tz - p.z,
          d = hyp(dx, dz),
          v = Math.min(want, d * 5);
        p.sp += (v - p.sp) * Math.min(1, dt * 9);
        if (d > 0.04) {
          p.x += (dx / d) * Math.min(d, p.sp * dt);
          p.z += (dz / d) * Math.min(d, p.sp * dt);
        }
        p.x = p.t ? Math.max(0.45, p.x) : Math.min(-0.45, p.x);
      }
      if (p.sp < 0.6 || !p.me) {
        const bx = V.ball.position.x - COURT.x - p.x,
          bz = V.ball.position.z - COURT.z - p.z;
        const a = Math.atan2(bx, bz);
        p.ry += Math.atan2(Math.sin(a - p.ry), Math.cos(a - p.ry)) * Math.min(1, dt * 8);
      }
      p.ph = advance(p.ph, p.sp, dt);
      if (p.act) {
        p.at += dt;
        if (p.at > (p.act === 'joy' ? 1.6 : p.act === 'throw' ? 0.8 : 0.55)) p.act = null;
      }
      if (p.jump > 0) p.jump = Math.max(0, p.jump - dt / 0.62);
    }
    // ── to'p ──
    const b = V.ball.position;
    if (V.state === 'serve' && !wait) {
      const s = V.server;
      b.set(COURT.x + s.x + Math.sin(s.ry) * 0.35, 1.25, COURT.z + s.z + Math.cos(s.ry) * 0.35);
      V.wait -= dt;
      const go = s.me ? V.clock - this.press < 0.1 || V.wait < -6 : V.wait < 0;
      if (go) {
        this.press = -9;
        s.act = 'throw';
        s.at = 0.25;
        b.y = 2.2;
        V.state = 'rally';
        const k = s.t ? -1 : 1;
        const z = s.me && Math.abs(inp.s) > 0.3 ? Math.sign(inp.s) * 2.9 : rnd(-3, 3);
        this._fly(s, k * (s.me && inp.f > 0.3 ? 7 : rnd(3.6, 6.8)), z, s.t ? lerp(1.75, 1.3, D - 0.4) : 1.45, 2.3, 0.9, 'serve', 0);
      }
    } else if (V.state === 'serve') b.set(COURT.x + V.server.x + 0.3, 1.25, COURT.z + V.server.z);
    else if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.T);
      b.set(COURT.x + lerp(f.ax, f.x, k), lerp(f.ay, f.y1, k) + 4 * f.H * k * (1 - k), COURT.z + lerp(f.az, f.z, k));
      V.ball.rotation.x += dt * 5;
      V.ball.rotation.z += dt * 3;
      if (k >= 1) {
        const p = f.to,
          d = hyp(p.x - f.x, p.z - f.z);
        const across = ['serve', 'spike', 'over'].includes(f.kind);
        let ok = false,
          q = 0.6;
        if (p.me) {
          const pr = f.T - (this.press - (V.clock - f.t)); // tugma to'p yetishidan necha soniya oldin bosilgan
          const hit = pr > -0.05 && pr < 0.62;
          q = hit ? 1 - Math.abs(pr - 0.14) / 0.6 : 0.3;
          ok = d < (hit ? 1.55 : 1.0);
          if (across && f.out && !hit) ok = false; // autga ketayotgan to'pni qo'yib yuborish mumkin
        } else {
          const pr = f.kind === 'spike' ? 0.5 + 0.26 * D : f.kind === 'serve' ? 0.9 : 0.97;
          ok = d < 1.25 && Math.random() < (p.t ? pr : Math.min(0.97, pr + 0.12));
          if (across && f.out) ok = ok && Math.random() < 0.3;
          q = rnd(0.5, 1);
        }
        if (ok) {
          this.press = -9;
          this._touch(p, q);
        } else {
          V.fall = { vx: (f.x - f.ax) / f.T, vz: (f.z - f.az) / f.T, vy: -4 - f.H * 2 };
          V.state = 'fall';
          V.dead = f;
          V.flight = null;
        }
      }
    } else if (V.state === 'fall') {
      const q = V.fall;
      q.vy -= 9.8 * dt;
      b.x += q.vx * dt;
      b.z += q.vz * dt;
      b.y += q.vy * dt;
      if (b.y < SAND + 0.14) {
        b.y = SAND + 0.14;
        const F = V.dead;
        const lose = F.out && ['serve', 'spike', 'over'].includes(F.kind) ? F.by.t : F.side;
        this._point(1 - lose, F.out ? 'AUT!' : lose ? 'OCHKO SIZNIKI!' : 'Raqib ochkosi');
      }
    } else if (V.state === 'point') {
      V.wait -= dt;
      if (V.wait < 0) {
        if (Math.max(...V.score) >= 7) return this._finish({ win: V.score[0] > V.score[1], score: [...V.score], diff: this.diff });
        this._line();
      }
    }
    // ── chizish ──
    for (const p of V.pl) {
      const s = (p.s ||= {});
      Object.assign(s, { x: COURT.x + p.x, y: SAND + 0.75 * Math.sin(Math.PI * Math.min(1, p.jump)), z: COURT.z + p.z, ry: p.ry, sp: p.sp, ph: p.ph, act: p.act, at: p.at, side: 1, up: p.up });
      pose(p.av, s, dt);
    }
    const mine = f && f.side === 0;
    V.mark.visible = !!mine;
    if (mine) {
      V.mark.position.set(COURT.x + f.x, SAND + 0.02, COURT.z + f.z);
      V.mark.scale.setScalar(1 + 0.7 * (1 - f.t / f.T));
      V.mark.material.color.setHex(f.to.me ? 0xffe23d : 0xffffff);
    }
    V.ring.position.set(COURT.x + me.x, SAND + 0.018, COURT.z + me.z);
    const c = w.camera,
      far = innerWidth < innerHeight ? 1.5 : 1;
    c.position.set(COURT.x - 16.6 * far, 6.4 * far, COURT.z + me.z * 0.12);
    c.lookAt(COURT.x + 0.2, 1.0, COURT.z + (b.z - COURT.z) * 0.14);
    this.st.pos.set(COURT.x - 9, SAND, COURT.z);
    w.engine.focusShadows(_f.set(COURT.x, 0, COURT.z), 13);
    const hot = f && f.to.me;
    this._hud({ a: V.score[0], b: V.score[1], msg: V.msgT > 0 ? V.msg : '', hint: V.state === 'serve' && V.server.me ? "Space — to'pni uzating" : hot ? (f.kind === 'set' ? "URING! Space + yo'nalish" : "To'pga yetib boring va Space") : this.hint, hot: !!hot });
  }

  // ═════════════════════════════ BANKA URISH ═════════════════════════════
  _start_cans() {
    const st = this.st;
    if (!this.C) {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 128;
      const g = cv.getContext('2d');
      g.fillStyle = '#e2231a';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#fff';
      g.fillRect(0, 44, 256, 42);
      g.fillStyle = '#e2231a';
      g.font = `800 italic 34px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('SENSEY', 64, 77);
      g.fillText('KOLA', 192, 77);
      g.fillStyle = '#c9ced6';
      g.fillRect(0, 0, 256, 8);
      g.fillRect(0, 120, 256, 8);
      const tx = new THREE.CanvasTexture(cv);
      tx.colorSpace = THREE.SRGBColorSpace;
      const cans = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.105, 0.105, 0.27, 16), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.35, metalness: 0.45 }), 24);
      const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf6f2e4, roughness: 0.7 }), 14);
      const body = new THREE.Group();
      const ym = new THREE.MeshStandardMaterial({ color: 0xffc62e, roughness: 0.4 }),
        om = new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.5 });
      const mk = () => {
        const d = new THREE.Group();
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), ym);
        a.scale.set(1.25, 0.85, 0.9);
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), ym);
        h.position.set(0.16, 0.18, 0);
        const be = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), om);
        be.position.set(0.29, 0.17, 0);
        be.rotation.z = -Math.PI / 2;
        const tl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), ym);
        tl.position.set(-0.22, 0.07, 0);
        tl.rotation.z = 1.1;
        d.add(a, h, be, tl);
        body.add(d);
        return d;
      };
      const ducks = Array.from({ length: 5 }, (_, i) => ({ m: mk(), i }));
      for (const m of [cans, balls]) {
        m.castShadow = true;
        m.frustumCulled = false;
        this.dyn.add(m);
      }
      this.dyn.add(body);
      this.C = { cans, balls, ducks, body };
    }
    const C = this.C;
    C.list = [];
    // uchta piramida: 3-2-1
    for (const px of [-2, 0, 2])
      for (let r = 0; r < 3; r++)
        for (let k = 0; k < 3 - r; k++)
          C.list.push({ x: px + (k - (2 - r) / 2) * 0.235, y: 1.04 + 0.135 + r * 0.272, z: -5.6, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, st: 0, r, k, px });
    for (const d of C.ducks) Object.assign(d, { st: 0, vy: 0, vz: 0, y: 2.32, z: -6.2, x: 0 });
    C.shots = [];
    C.left = 12;
    C.score = 0;
    C.msg = '';
    C.msgT = 0;
    C.cans.visible = C.balls.visible = C.body.visible = true;
    this.hint = "Nishonga olib, bosing (Space / sichqoncha)";
    st.game = this;
    st.pos.set(TIR.x, 0.15, TIR.z + 0.75);
    st.yaw = 0;
    st.pitch = 0;
    this.world.camera.fov = 58;
    this.world.camera.updateProjectionMatrix();
    this.cool = 0;
  }
  _stop_cans() {
    const C = this.C;
    if (C) C.cans.visible = C.balls.visible = C.body.visible = false;
    this.st.pos.set(TIR.x, this.st.floor(TIR.x, TIR.z + 1.6), TIR.z + 1.6);
  }
  _throw(nx, ny) {
    const C = this.C;
    if (this.count > 0 || C.left <= 0 || this.cool > 0) return;
    C.left--;
    this.cool = 0.32;
    const cam = this.world.camera;
    const d = _f.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const v = 17;
    C.shots.push({ x: cam.position.x - TIR.x + 0.12, y: cam.position.y - 0.12, z: cam.position.z - TIR.z - 0.2, vx: d.x * v - 0.3, vy: d.y * v + (9.8 * 6.2) / v / 2 + 0.3, vz: d.z * v, t: 0 });
    if (C.shots.length > 14) C.shots.shift();
    this._beep(300, 0.07, 0.08);
  }
  _down(c, vx, vy, vz) {
    if (c.st) return;
    c.st = 1;
    Object.assign(c, { vx, vy, vz, wx: rnd(-9, 9), wz: rnd(-9, 9) });
    this.C.score += 10;
    this._beep(rnd(900, 1300), 0.06, 0.07);
  }
  _up_cans(dt) {
    const C = this.C,
      w = this.world,
      st = this.st;
    const wait = this._tick(dt);
    this.cool -= dt;
    C.msgT -= dt;
    // o'rdaklar javon bo'ylab suzadi
    for (const d of C.ducks) {
      if (!d.st) {
        const a = this.t * 0.55 + d.i * ((Math.PI * 2) / 5);
        d.x = Math.sin(a) * 2.7;
        d.m.rotation.set(0, Math.cos(a) > 0 ? 0 : Math.PI, 0);
        d.y = 2.32 + Math.abs(Math.sin(this.t * 4 + d.i)) * 0.03;
      } else {
        d.vy -= 9.8 * dt;
        d.y = Math.max(-1, d.y + d.vy * dt);
        d.z += d.vz * dt;
        d.m.rotation.x += dt * 9;
      }
      d.m.position.set(TIR.x + d.x, d.y, TIR.z + d.z);
    }
    for (let s = 0; s < 3; s++) {
      const h = dt / 3;
      for (const b of C.shots) {
        b.t += h;
        b.vy -= 9.8 * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;
        if (b.y < 0.2) {
          b.y = 0.2;
          b.vy = Math.abs(b.vy) * 0.4;
          b.vx *= 0.7;
          b.vz *= 0.7;
        }
        if (b.z < -6.85) {
          b.z = -6.85;
          b.vz = Math.abs(b.vz) * 0.2;
          b.vx *= 0.4;
        }
        if (b.y > 0.9 && b.y < 1.12 && b.z < -5.2 && b.z > -6 && b.vy < 0) b.vy = Math.abs(b.vy) * 0.4; // stol
        for (const c of C.list) {
          if (c.st) continue;
          const dx = c.x - b.x,
            dy = c.y - b.y,
            dz = c.z - b.z;
          if (dx * dx + dz * dz < 0.034 && Math.abs(dy) < 0.2) {
            this._down(c, b.vx * 0.35 + dx * 8, 1.4 + rnd(1.2), b.vz * 0.4);
            b.vx = b.vx * 0.6 - dx * 6;
            b.vz *= 0.62;
          }
        }
        for (const d of C.ducks)
          if (!d.st && hyp(d.x - b.x, d.y - b.y, d.z - b.z) < 0.3) {
            d.st = 1;
            d.vy = 2.6;
            d.vz = -1.5;
            b.vz *= 0.5;
            C.score += 30;
            C.msg = "O'RDAK! +30";
            C.msgT = 1.1;
            this._beep(1500, 0.16, 0.1);
          }
      }
      for (const c of C.list) {
        if (!c.st) {
          // tayanchi qulagan banka ham qulaydi
          if (c.r && C.list.some((q) => q.st && q.px === c.px && q.r === c.r - 1 && (q.k === c.k || q.k === c.k + 1) && q.y < 1.02 + q.r * 0.272)) this._down(c, rnd(-0.8, 0.8), 0.2, rnd(-0.6, 0.6));
          continue;
        }
        if (c.st === 2) continue;
        c.vy -= 9.8 * h;
        c.x += c.vx * h;
        c.y += c.vy * h;
        c.z += c.vz * h;
        c.rx += c.wx * h;
        c.rz += c.wz * h;
        if (c.z < -6.8) ((c.z = -6.8), (c.vz *= -0.3));
        if (c.y < 0.25) {
          c.y = 0.25;
          if (Math.abs(c.vy) < 1) c.st = 2;
          c.vy = -c.vy * 0.35;
          c.vx *= 0.6;
          c.vz *= 0.6;
          c.wx *= 0.5;
          c.wz *= 0.5;
        }
      }
    }
    const o = (this._o ||= new THREE.Object3D());
    C.list.forEach((c, i) => {
      o.position.set(TIR.x + c.x, c.y, TIR.z + c.z);
      o.rotation.set(c.rx, 0.4 * i, c.rz);
      o.updateMatrix();
      C.cans.setMatrixAt(i, o.matrix);
    });
    C.cans.count = C.list.length;
    C.cans.instanceMatrix.needsUpdate = true;
    o.rotation.set(0, 0, 0);
    // peshtaxtadagi qolgan to'plar + uchayotganlar
    let n = 0;
    for (const b of C.shots) {
      o.position.set(TIR.x + b.x, b.y, TIR.z + b.z);
      o.updateMatrix();
      C.balls.setMatrixAt(n++, o.matrix);
    }
    for (let i = 0; i < Math.min(C.left, 14 - n); i++) {
      o.position.set(TIR.x + 0.9 + (i % 6) * 0.17, 1.16, TIR.z + (i > 5 ? 0.09 : -0.08));
      o.updateMatrix();
      C.balls.setMatrixAt(n++, o.matrix);
    }
    C.balls.count = n;
    C.balls.instanceMatrix.needsUpdate = true;
    const c = w.camera;
    c.position.set(TIR.x, 1.72, TIR.z + 0.75);
    c.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    st.pos.set(TIR.x, 0.12, TIR.z + 0.75);
    w.engine.focusShadows(_f.set(TIR.x, 0, TIR.z - 3), 9);
    const all = C.list.every((q) => q.st);
    if (all && !C.bonus) {
      C.bonus = true;
      C.score += 50;
      C.msg = 'HAMMASI QULADI! +50';
      C.msgT = 1.6;
    }
    if (!all) C.bonus = false;
    this._hud({ score: C.score, left: C.left, msg: C.msgT > 0 ? C.msg : '', hint: this.hint, aim: true });
    if (!wait && ((C.left <= 0 && C.shots.every((b) => b.t > 1.6)) || (all && C.ducks.every((d) => d.st)))) this._finish({ score: C.score + (all ? C.left * 5 : 0), all });
  }

  // ═════════════════════════════ SLALOM ═════════════════════════════
  _start_jet() {
    if (!this.J) {
      const red = new THREE.MeshStandardMaterial({ color: 0xff3b30, roughness: 0.45 }),
        green = new THREE.MeshStandardMaterial({ color: 0x18c07a, roughness: 0.45 }),
        white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
      const g = new THREE.Group();
      const buoy = new THREE.CylinderGeometry(0.42, 0.62, 1.9, 14),
        band = new THREE.CylinderGeometry(0.5, 0.54, 0.36, 14);
      GATES.forEach((G) => {
        G.m = [];
        for (const s of [-1, 1]) {
          const q = new THREE.Group();
          const a = new THREE.Mesh(buoy, s < 0 ? red : green),
            b = new THREE.Mesh(band, white);
          a.position.y = 0.7;
          b.position.y = 0.72;
          a.castShadow = true;
          q.add(a, b);
          q.position.set(G.x + Math.cos(G.ry) * GATE_W * s, LAKE_Y, G.z - Math.sin(G.ry) * GATE_W * s);
          g.add(q);
          G.m.push(q);
        }
      });
      // navbatdagi darvoza: porlab turgan ark va strelka
      const arch = new THREE.Mesh(new THREE.TorusGeometry(GATE_W, 0.13, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe23d).multiplyScalar(1.8), transparent: true, opacity: 0.92 }));
      const next = new THREE.Mesh(arch.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      g.add(arch, next);
      this.dyn.add(g);
      this.J = { g, arch, next };
    }
    const J = this.J;
    J.g.visible = true;
    J.i = 0;
    J.pen = 0;
    J.last = null;
    this.world.boats.launch('jet', false);
    const B = this.world.boats.active;
    if (!B) return this.leave();
    this.st.prompt = null;
    B.ry = Math.atan2(GATES[0].x - B.x, GATES[0].z - B.z);
    this.hint = 'Sariq darvozalardan ketma-ket o\'ting · Shift — tezroq';
  }
  _stop_jet() {
    if (this.J) this.J.g.visible = false;
  }
  _up_jet(dt) {
    const J = this.J,
      B = this.world.boats.active;
    if (!B) return this.leave(); // tushib ketdi
    if (this._tick(dt)) B.speed = 0;
    const t = this.t;
    GATES.forEach((G, i) => G.m.forEach((q, k) => ((q.position.y = LAKE_Y + Math.sin(t * 1.4 + i + k) * 0.08), (q.rotation.z = Math.sin(t * 1.1 + i * 2 + k) * 0.07))));
    const G = GATES[J.i],
      N = GATES[J.i + 1];
    J.arch.position.set(G.x, LAKE_Y + 0.2, G.z);
    J.arch.rotation.y = G.ry;
    J.arch.material.opacity = 0.7 + 0.3 * Math.sin(t * 7);
    J.next.visible = !!N;
    if (N) {
      J.next.position.set(N.x, LAKE_Y + 0.2, N.z);
      J.next.rotation.y = N.ry;
    }
    // darvoza chizig'idan o'tdimi
    const loc = (x, z) => {
      const dx = x - G.x,
        dz = z - G.z;
      return { a: dx * Math.sin(G.ry) + dz * Math.cos(G.ry), l: dx * Math.cos(G.ry) - dz * Math.sin(G.ry) };
    };
    const p = loc(B.x, B.z);
    if (J.last && J.last.i === J.i && J.last.a * p.a <= 0 && Math.abs(p.l) < GATE_W + 0.5 && Math.abs(p.a) < 8) {
      J.i++;
      this._beep(700 + J.i * 45, 0.13, 0.12);
      J.last = null;
      if (J.i >= GATES.length) {
        const time = this.time;
        return this._finish({ time, medal: MEDALS.jet.findIndex((m) => time < m) });
      }
    } else J.last = { ...p, i: J.i };
    const g = GATES[J.i],
      ang = Math.atan2(g.x - B.x, g.z - B.z) - B.ry;
    this._hud({ time: this.time, left: `${J.i}/${GATES.length}`, dist: Math.round(hyp(g.x - B.x, g.z - B.z)), arrow: -Math.atan2(Math.sin(ang), Math.cos(ang)), hint: this.time < 6 ? this.hint : '' });
  }

  // ═════════════════════════════ SUZISH ═════════════════════════════
  _start_swim() {
    const st = this.st,
      w = this.world;
    if (!this.W) {
      const L = [];
      for (const [i, lane] of [
        [0, 0],
        [1, 2],
        [2, 3],
      ]) {
        const av = makePlayerAvatar(w.people, [7, 5, 1][i], 0, 640 + i * 11);
        if (!av) return this.leave();
        av.walk.setEffectiveWeight(0);
        av.idle?.setEffectiveWeight(1);
        this.dyn.add(av.obj);
        L.push({ av, x: LANES[lane], name: ['Jasur', 'Bekzod', 'Aziz'][i], k: [1, 0.94, 0.88][i] });
      }
      this.W = { L };
    }
    const k = { easy: 0.82, mid: 0.95, hard: 1.06 }[this.diff] || 0.95;
    for (const s of this.W.L) Object.assign(s, { z: SWIM_A, dir: -1, done: 0, v: s.k * k * rnd(0.97, 1.03), ph: rnd(6) }), (s.av.obj.visible = true);
    this.W.back = false;
    st.pos.set(LANES[1], st.floor(LANES[1], SWIM_A), SWIM_A);
    st.yaw = 0;
    st.pitch = -0.05;
    this.hint = "W + Shift — suzing! Sariq qalqovuchga yetib, orqaga qayting";
  }
  _stop_swim() {
    for (const s of this.W?.L || []) s.av.obj.visible = false;
  }
  _up_swim(dt) {
    const st = this.st,
      W = this.W;
    const wait = this._tick(dt);
    if (wait) st.pos.z = SWIM_A;
    if (!st.active || st.driving || st.boat || Math.abs(st.pos.x - LANES[1]) > 40) return this.leave();
    let place = 1;
    for (const s of W.L) {
      const depth = LAKE_Y - shoreY(s.z),
        swim = depth > 0.85;
      if (!wait && !s.done) {
        const v = swim ? 2.95 * s.v : lerp(4.6, 2.3, clamp(depth / 0.85, 0, 1)) * s.v;
        s.z += s.dir * v * dt;
        if (s.z < SWIM_B) s.dir = 1;
        if (s.dir > 0 && s.z > SWIM_A) s.done = this.time;
      }
      if (s.done) place++;
      const o = s.av.obj,
        R = rigAvatar(s.av);
      s.av.idle?.setEffectiveWeight(1);
      s.av.mixer.update(dt);
      if (swim && !s.done) {
        // krol: qo'llar navbat bilan aylanadi, oyoqlar mayda tez urinadi
        s.ph += dt * 5.4;
        for (let i = 0; i < 2; i++) {
          R.arm[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, -(s.ph + i * Math.PI) % (Math.PI * 2)));
          R.thigh[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, Math.sin(s.ph * 2.2 + i * Math.PI) * 0.22));
        }
        o.rotation.set(1.36, s.dir < 0 ? Math.PI : 0, Math.sin(s.ph) * 0.22, 'YXZ');
        o.position.set(s.x, LAKE_Y - 0.14 + Math.sin(s.ph) * 0.03, s.z - s.dir * 0.9);
      } else {
        s.ph = advance(s.ph, wait || s.done ? 0 : 3, dt);
        const run = wait || s.done ? 0 : 1;
        for (let i = 0; i < 2; i++) {
          R.thigh[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, run * 0.6 * Math.cos(s.ph + i * Math.PI)));
          R.calf[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, -run * Math.max(0, -Math.sin(s.ph + i * Math.PI)) * 0.9));
        }
        o.rotation.set(0, s.dir < 0 ? Math.PI : 0, 0, 'YXZ');
        o.position.set(s.x, shoreY(Math.min(s.z, OZ)), s.z);
      }
    }
    if (!wait) {
      if (!W.back && st.pos.z < SWIM_B + 1) {
        W.back = true;
        this._beep(900, 0.2, 0.12);
        this.world.hooks.onToast?.("🏊 Burildingiz! Endi qirg'oqqa qayting");
      }
      if (W.back && st.pos.z > SWIM_A - 0.5) return this._finish({ time: this.time, place });
    }
    this._hud({ time: this.time, place, left: W.back ? "Qirg'oqqa ↩" : 'Qalqovuchga ↑', dist: Math.max(0, Math.round(W.back ? SWIM_A - st.pos.z : st.pos.z - SWIM_B)), hint: this.time < 7 ? this.hint : '' });
  }
}
const _f = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  AX = new THREE.Vector3(0, 0, 1);
const gz = (k) => (Math.random() + Math.random() - 1) * k;
const kind2f = (k) => 170 + k * 60;
