// Sensey Go — telefondan taksi chaqirish (o'yinchi yo'lovchi bo'ladi).
// Sariq taksi yo'l bo'ylab o'ng qatorda yurib keladi va yoningizda to'xtaydi; E bilan o'tirasiz,
// u shahar ko'chalari bo'ylab (burilishlarda sekinlab, oldidagi mashinada to'xtab) manzilga olib boradi.
// GTA'dagidek: Space — safarni o'tkazib yuborish (ekran qorayib, darhol manzilda bo'lasiz).
import * as THREE from 'three';
import {
  BAZAAR, BEACH, BRIDGE, BUSINESS_AREA, CARWASH, HOSPITAL, EDGE_S, MALL, OSHXONA, RACE, RESTAURANT, ROADS_X, ROADS_Z, STADIUM, TOWER,
  VILLAGE_ROADS_X, VILLAGE_ROADS_Z, groundY,
} from './layout.js';
import { KIOSK } from './boat.js';
import { TEAHOUSE } from './teahouse.js';
import { taxiFare } from '../../../backend/game/rules.js';

const LANE = 4.6; // yo'l o'rtasidan o'ng qatorgacha
const VMAX = 15; // ~54 km/soat
const ACC = 2.6,
  DEC = 5.5,
  LAT = 3.2; // burilishda yon tezlanish chegarasi
const clamp = THREE.MathUtils.clamp;
const nearest = (arr, v) => arr.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const X0 = ROADS_X[0],
  X1 = ROADS_X[ROADS_X.length - 1],
  Z0 = ROADS_Z[0],
  Z1 = ROADS_Z[ROADS_Z.length - 1];

/** Eng yaqin shahar yo'li nuqtasi (yo'l o'rtasi): axis 'x' — x=const yo'l, 'z' — z=const yo'l */
function snap(x, z) {
  const cx = clamp(x, X0, X1),
    cz = clamp(z, Z0, Z1);
  const bx = nearest(ROADS_X, cx),
    bz = nearest(ROADS_Z, cz);
  return Math.hypot(bx - x, cz - z) <= Math.hypot(cx - x, bz - z) ? { x: bx, z: cz, axis: 'x' } : { x: cx, z: bz, axis: 'z' };
}

/** Shahar ichidami (yo'llar to'ri yaqinida) */
const inGrid = (x, z) => x > X0 - 40 && x < X1 + 40 && z > Z0 - 40 && z < Z1 + 40;

/** Manzillar ro'yxati (telefon ilovasi uchun) */
export function cabPlaces(world) {
  const list = [
    { id: 'tower', icon: '🏙', name: 'Sensey Tower', x: TOWER.x, z: TOWER.z - 15 },
    { id: 'mall', icon: '🛍', name: 'City Mall', x: MALL.x, z: EDGE_S + 3 },
    { id: 'rest', icon: '🍽', name: 'Sensey Restaurant', x: RESTAURANT.x, z: EDGE_S + 3 },
    { id: 'osh', icon: '🥘', name: 'Sensey Oshxona', x: OSHXONA.x, z: EDGE_S + 3 },
    { id: 'wash', icon: '🧽', name: 'Avtomoyka', x: CARWASH.x, z: EDGE_S + 3 },
    { id: 'biz', icon: '🏢', name: 'Biznes markaz', x: (BUSINESS_AREA.x1 + BUSINESS_AREA.x2) / 2, z: (BUSINESS_AREA.z1 + BUSINESS_AREA.z2) / 2 },
    { id: 'arena', icon: '🏟', name: 'Sensey Arena', x: (STADIUM.plaza.x1 + STADIUM.plaza.x2) / 2, z: STADIUM.plaza.z2 + 4 },
    { id: 'bazaar', icon: '🍉', name: 'Sensey Bozori', x: BAZAAR.x + 29, z: BAZAAR.z },
    { id: 'hospital', icon: '🏥', name: 'Sensey Shifoxonasi', x: HOSPITAL.x + 29, z: HOSPITAL.z },
    { id: 'race', icon: '🏁', name: 'Poyga trassasi', x: RACE.cx, z: RACE.cz + RACE.r + 16 },
    { id: 'beach', icon: '🏖', name: 'Sohil plyaji', x: (BEACH.x1 + BEACH.x2) / 2, z: BEACH.z1 + 14 },
    { id: 'boats', icon: '🚤', name: 'SENSEY BOATS (pirs)', x: KIOSK.x, z: KIOSK.z - 4 },
    { id: 'village', icon: '🌾', name: 'Qishloq', x: VILLAGE_ROADS_X[5], z: VILLAGE_ROADS_Z[1] },
    { id: 'vbazaar', icon: '🧺', name: 'Qishloq bozori', x: VILLAGE_ROADS_X[1], z: VILLAGE_ROADS_Z[0] + 35 },
    { id: 'horse', icon: '🐎', name: 'Otda sayr (otxona)', x: BRIDGE.x, z: VILLAGE_ROADS_Z[2] + 5 },
    { id: 'choyxona', icon: '🫖', name: 'Qishloq choyxonasi', x: TEAHOUSE.x, z: TEAHOUSE.z + TEAHOUSE.d / 2 + 4 },
  ];
  // tanlangan uy (xaritada belgilangan)
  const sel = world.entries?.get(world.selected);
  const box = sel && world.street.boxes?.find((b) => b.entry === sel && b.door);
  if (box) list.unshift({ id: 'home', icon: '🏠', name: sel.property?.title || 'Tanlangan uy', x: box.door.x, z: box.door.z });
  return list;
}

export class Cab {
  constructor(world) {
    this.world = world;
    this.state = null; // 'coming' | 'waiting' | 'riding' | 'leaving'
    this.car = null;
    this.t = 0;
  }

  get street() {
    return this.world.street;
  }

  /** Narx (taxminiy masofa bo'yicha) */
  quote(place) {
    const p = this.street.pos;
    const m = Math.abs(place.x - p.x) + Math.abs(place.z - p.z); // ko'chalar to'g'ri burchakli
    return { meters: Math.round(m), cost: taxiFare(m), min: Math.max(1, Math.round(m / VMAX / 60 + 0.5)) };
  }

  /** Telefon ilovasidan chaqirish. Natija: true yoki xato matni */
  call(place) {
    const st = this.street;
    if (!st.active) return "Avval shaharga kiring";
    if (this.state) return 'Taksi allaqachon chaqirilgan';
    if (st.driving || st.boat) return 'Avval mashina yoki qayiqdan tushing';
    if (st.ride) return 'Avval avtobus yoki metrodan tushing';
    if (st.swimming) return 'Avval suvdan chiqing';
    if (this.world.metro?.under) return "Metroda taksi chaqirib bo'lmaydi — ko'chaga chiqing";
    if (!this.world.traffic.ready) return 'Mashinalar hali yuklanmoqda…';
    if (Math.hypot(place.x - st.pos.x, place.z - st.pos.z) < 40) return 'Siz allaqachon shu yerdasiz 🙂';
    this.dest = place;
    this.fare = this.quote(place);
    const P = st.pos;
    const car = (this.car = { x: 0, z: 0, y: 0, ry: 0, pitch: 0, roll: 0, speed: 0, spin: 0, kind: 'taxi', color: 0xf2c230 });
    if (inGrid(P.x, P.z) && Math.hypot(snap(P.x, P.z).x - P.x, snap(P.x, P.z).z - P.z) < 30) {
      // yo'lning yuqori qismidan kelib, o'yinchi turgan joyda to'xtaydi
      const S = snap(P.x, P.z);
      const n = S.axis === 'x' ? { x: Math.sign(P.x - S.x) || 1, z: 0 } : { x: 0, z: Math.sign(P.z - S.z) || 1 };
      let d = { x: n.z, z: -n.x }; // shu yo'nalishda o'ng tomoni — o'yinchi tomonga
      const room = (k) => (S.axis === 'x' ? (k.z > 0 ? S.z - Z0 : Z1 - S.z) : k.x > 0 ? S.x - X0 : X1 - S.x);
      if (room(d) < 25) d = { x: -d.x, z: -d.z };
      const L = Math.min(85, room(d));
      this._setRoute([{ x: S.x - d.x * L, z: S.z - d.z * L }, { x: S.x, z: S.z }]);
      this.state = 'coming';
    } else {
      // shahar tashqarisida: taksi o'yinchi orqasida, yo'l chetida paydo bo'ladi
      const back = st._freeSpot(P.x + Math.sin(st.yaw) * 9, P.z + Math.cos(st.yaw) * 9, 1.4);
      Object.assign(car, { x: back.x, z: back.z, ry: st.yaw + Math.PI });
      this.route = null;
      this.state = 'waiting';
    }
    this._place(0);
    this.t = 0;
    this.world.traffic.setPlayer(car);
    this.world.hooks.onToast?.(`🚕 Sensey Go: taksi yo'lda! Manzil — ${place.name}, narxi ~$${this.fare.cost}`);
    st.emit();
    return true;
  }

  /** Yo'l: markaziy chiziq nuqtalari → o'ng qatorga surilgan, burchaklari yumaloqlangan egri chiziq */
  _setRoute(center) {
    const pts = [];
    for (const p of center) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(p.x - q.x, p.z - q.z) > 1) pts.push(p);
    }
    // bir chiziqdagi oraliq nuqtalar olib tashlanadi
    for (let i = pts.length - 2; i > 0; i--) {
      const a = pts[i - 1],
        b = pts[i],
        c = pts[i + 1];
      if (Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) < 1e-3 && (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) > 0) pts.splice(i, 1);
    }
    const dir = (a, b) => {
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
    };
    const right = (d) => ({ x: -d.z, z: d.x });
    const off = pts.map((p, i) => {
      const r1 = i > 0 ? right(dir(pts[i - 1], p)) : null;
      const r2 = i < pts.length - 1 ? right(dir(p, pts[i + 1])) : null;
      const r = r1 && r2 ? { x: r1.x + r2.x, z: r1.z + r2.z } : r1 || r2;
      return { x: p.x + r.x * LANE, z: p.z + r.z * LANE };
    });
    // burchaklarni yumaloqlash
    const out = [off[0]];
    for (let i = 1; i < off.length - 1; i++) {
      const a = off[i - 1],
        c = off[i],
        b = off[i + 1];
      const R = Math.min(9, Math.hypot(c.x - a.x, c.z - a.z) / 2, Math.hypot(b.x - c.x, b.z - c.z) / 2);
      const d1 = dir(a, c),
        d2 = dir(c, b);
      out.push({ x: c.x - d1.x * R, z: c.z - d1.z * R }, { x: c.x - d1.x * R * 0.35 + d2.x * R * 0.35, z: c.z - d1.z * R * 0.35 + d2.z * R * 0.35 }, { x: c.x + d2.x * R, z: c.z + d2.z * R });
    }
    out.push(off[off.length - 1]);
    const curve = new THREE.CatmullRomCurve3(out.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal', 0.5);
    curve.arcLengthDivisions = Math.max(200, Math.ceil(curve.getLength() / 1.5));
    const L = curve.getLength();
    // har 2 m da ruxsat etilgan tezlik (egrilikka qarab)
    const n = Math.max(2, Math.ceil(L / 2));
    const vmax = new Float32Array(n + 1);
    const t1 = new THREE.Vector3(),
      t2 = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      curve.getTangentAt(Math.max(0, u - 1.5 / L), t1);
      curve.getTangentAt(Math.min(1, u + 1.5 / L), t2);
      const k = t1.angleTo(t2) / 3;
      vmax[i] = k > 1e-4 ? Math.min(VMAX, Math.sqrt(LAT / k)) : VMAX;
    }
    this.route = { curve, L, vmax, n, s: 0 };
  }

  /** Manzilgacha shahar ko'chalari bo'ylab yo'l (oldinga — keyingi chorrahagacha, keyin to'g'ri burchakli) */
  _rideRoute() {
    const c = this.car,
      D = this.dest;
    const fx = Math.sin(c.ry),
      fz = Math.cos(c.ry);
    const T = snap(D.x, D.z);
    this.far = Math.hypot(T.x - D.x, T.z - D.z) > 30 || !inGrid(D.x, D.z); // manzil yo'ldan uzoq — oxirida "yetkazib qo'yamiz"
    const A = snap(c.x, c.z);
    // yo'lning ikki uchidagi chorrahalar (oldinda va orqada)
    const ends = (P, axis) => {
      const lines = axis === 'x' ? ROADS_Z : ROADS_X;
      const v = axis === 'x' ? P.z : P.x;
      const lo = lines.filter((q) => q <= v + 0.5).pop(),
        hi = lines.find((q) => q >= v - 0.5);
      return [lo, hi].filter((q) => q !== undefined).map((q) => (axis === 'x' ? { x: P.x, z: q } : { x: q, z: P.z }));
    };
    // eng qisqa variant: qaysi chorrahadan chiqish, qaysisidan kirish va qaysi tartibda burilish (qayrilish — jarima)
    const len = (pts) => {
      let L = 0,
        pd = { x: fx, z: fz };
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i].x - pts[i - 1].x,
          dz = pts[i].z - pts[i - 1].z;
        const l = Math.hypot(dx, dz);
        if (l < 1) continue;
        L += l;
        if ((dx * pd.x + dz * pd.z) / l < -0.5) L += 90; // U-burilish
        pd = { x: dx / l, z: dz / l };
      }
      return L;
    };
    const P0 = { x: A.x, z: A.z },
      PT = { x: T.x, z: T.z };
    let best = null;
    // manzil shu yo'lning o'zida va oldinda bo'lsa — to'g'ri boradi
    if (A.axis === T.axis && (A.axis === 'x' ? A.x === T.x : A.z === T.z)) best = { L: len([P0, PT]), pts: [P0, PT] };
    for (const Ia of ends(A, A.axis))
      for (const Ib of ends(T, T.axis))
        for (const via of [{ x: Ib.x, z: Ia.z }, { x: Ia.x, z: Ib.z }]) {
          const pts = [P0, Ia, via, Ib, PT];
          const L = len(pts);
          if (!best || L < best.L) best = { L, pts };
        }
    this._setRoute(best.pts);
  }

  // ─────────── o'yinchi bilan ───────────
  _near(pos, r = 10) {
    const c = this.car;
    return c && this.state === 'waiting' && Math.hypot(pos.x - c.x, pos.z - c.z) < r;
  }

  prompt(pos) {
    return this._near(pos) ? `E — taksiga o'tirish 🚕 (${this.dest.name})` : null;
  }

  interact(pos) {
    if (!this._near(pos)) return false;
    this.board();
    return true;
  }

  async board() {
    const st = this.street;
    if (this._paying) return;
    this._paying = true;
    const ok = await (this.world.hooks.onTaxiPay?.(this.fare.meters) ?? true);
    this._paying = false;
    if (this.state !== 'waiting') return;
    if (ok !== true) {
      this.world.hooks.onToast?.(typeof ok === 'string' ? `🚕 ${ok}` : "🚕 To'lov o'tmadi");
      return this.cancel(true);
    }
    if (st.resting) st._standUp();
    st.cab = this;
    this.state = 'riding';
    this.camYaw = 0;
    this._cam = null;
    this.rideT = 0;
    st.prompt = "Space — safarni o'tkazib yuborish · E — shu yerda tushish";
    this.world.traffic.pedestrian = null;
    if (this.route === null || !inGrid(this.car.x, this.car.z)) {
      // shahar tashqarisida: qisqa yo'l, keyin manzilga yetkaziladi
      this.route = null;
      this.far = true;
    } else this._rideRoute();
    this.world.hooks.onSubtitle?.({ name: 'Taksichi', text: pick(HELLO).replace('{to}', this.dest.name) });
    clearTimeout(this._cc);
    this._cc = setTimeout(() => this.world.hooks.onSubtitle?.(null), 3800);
    st.emit();
  }

  look(dyaw) {
    this.camYaw = clamp((this.camYaw || 0) + dyaw, -2.8, 2.8);
    this._lookT = 1.6;
  }

  /** Space: safarni o'tkazib yuborish */
  skip() {
    if (this.state !== 'riding' || this._fading) return;
    this._fade(() => {
      const r = this.route;
      if (r) {
        r.s = r.L;
        this._place(0);
      }
      this.car.speed = 0;
      this._arrive();
    });
  }

  /** E: taksini to'xtatib tushish (yo'l haqi qaytarilmaydi) */
  stopHere() {
    if (this.state !== 'riding') return;
    this.early = true;
  }

  _fade(mid) {
    this._fading = true;
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;transition:opacity .45s;z-index:60;pointer-events:none';
    document.body.appendChild(el);
    requestAnimationFrame(() => (el.style.opacity = '1'));
    setTimeout(() => {
      mid();
      el.style.opacity = '0';
      setTimeout(() => {
        el.remove();
        this._fading = false;
      }, 500);
    }, 480);
  }

  _arrive() {
    const st = this.street,
      c = this.car;
    const D = this.dest;
    // o'ng eshikdan trotuarga tushadi; manzil yo'ldan uzoq bo'lsa — to'g'ri manzilga
    let spot;
    if (!this.early && (this.far || Math.hypot(D.x - c.x, D.z - c.z) < 60)) spot = st._freeSpot(D.x, D.z, 0.4);
    else spot = st._freeSpot(c.x - Math.cos(c.ry) * 3.2, c.z + Math.sin(c.ry) * 3.2, 0.4);
    st.cab = null;
    st.pos.set(spot.x, st.floor(spot.x, spot.z), spot.z);
    st.vy = 0;
    st.yaw = c.ry + Math.PI;
    st.pitch = 0;
    st.prompt = null;
    st._place();
    this.world.hooks.onToast?.(this.early ? '🚕 Shu yerda tushdingiz. Sensey Go bilan yana kuting!' : `🚕 Yetib keldik — ${D.name}! Sensey Go bilan safar uchun rahmat ⭐⭐⭐⭐⭐`);
    this.early = false;
    if (this.far) return this.cancel(true);
    this.state = 'leaving';
    this.t = 0;
    st.emit();
  }

  /** Bekor qilish (telefondan yoki o'yinchi mashinaga o'tirsa) */
  cancel(silent = false) {
    const st = this.street;
    if (st.cab === this) st.cab = null;
    if (this.world.traffic.player === this.car) this.world.traffic.setPlayer(st.driving || null);
    this.car = null;
    this.state = null;
    this.route = null;
    if (!silent) this.world.hooks.onToast?.('🚕 Taksi bekor qilindi');
    st.emit();
  }

  reset() {
    if (this.state) this.cancel(true);
  }

  // ─────────── harakat ───────────
  _place(dt) {
    const c = this.car,
      r = this.route;
    if (!r) return;
    const u = clamp(r.s / r.L, 0, 1);
    const p = r.curve.getPointAt(u);
    const t = r.curve.getTangentAt(u);
    c.x = p.x;
    c.z = p.z;
    c.y = groundY(c.x, c.z) + 0.03;
    c.ry = Math.atan2(t.x, t.z);
    c.spin -= (c.speed * dt) / 0.34;
  }

  _drive(dt) {
    const c = this.car,
      r = this.route;
    if (!r) return true;
    const left = r.L - r.s;
    const i = Math.min(r.n, Math.floor((r.s / r.L) * r.n));
    let target = Math.min(r.vmax[i], r.vmax[Math.min(r.n, i + 3)], r.vmax[Math.min(r.n, i + 6)], Math.sqrt(2 * DEC * 0.6 * Math.max(0, left - 0.5)));
    if (this.early) target = 0;
    // oldindagi mashina (o'z qatorida) — sekinlab to'xtaydi
    const fx = Math.sin(c.ry),
      fz = Math.cos(c.ry);
    for (const o of this.world.traffic.moving) {
      const dx = o.pos.x - c.x,
        dz = o.pos.z - c.z;
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > 16) continue;
      if (Math.abs(dx * fz - dz * fx) < 2.3) target = Math.min(target, Math.max(0, (ahead - (o.half || 2.4) - 4) * 0.9));
    }
    c.speed += clamp(target - c.speed, -DEC * dt, ACC * dt);
    if (c.speed < 0.02 && target < 0.05) c.speed = 0;
    r.s = Math.min(r.L, r.s + c.speed * dt);
    this._place(dt);
    return (left < 0.6 && c.speed < 0.3) || (this.early && c.speed === 0);
  }

  update(dt) {
    if (!this.state) return;
    const st = this.street;
    this.t += dt;
    // o'yinchi boshqa mashinaga o'tirdi yoki ko'chadan chiqdi — chaqiruv bekor
    if (!st.active) return this.cancel(true);
    if ((this.state === 'coming' || this.state === 'waiting') && (st.driving || st.boat)) return this.cancel();
    if (this.state === 'coming') {
      if (this._drive(dt)) {
        this.state = 'waiting';
        this.t = 0;
        this.world.hooks.onToast?.('🚕 Taksi keldi! Yoniga borib E bosing');
        st.emit();
      }
    } else if (this.state === 'waiting') {
      if (this.t > 120) {
        this.world.hooks.onToast?.("🚕 Taksi sizni kutib, ketib qoldi");
        this.cancel(true);
      }
    } else if (this.state === 'leaving') {
      // to'g'riga ketib, ko'zdan yo'qoladi
      const c = this.car;
      c.speed = Math.min(12, c.speed + ACC * dt);
      c.x += Math.sin(c.ry) * c.speed * dt;
      c.z += Math.cos(c.ry) * c.speed * dt;
      c.y = groundY(c.x, c.z) + 0.03;
      c.spin -= (c.speed * dt) / 0.34;
      if (this.t > 9) this.cancel(true);
    }
  }

  /** Yo'lovchi sifatida: street.update ichidan har kadr (kamera orqa o'rindiq ustida, mashina ortida) */
  ride(dt) {
    const c = this.car;
    if (!c) return;
    this.rideT += dt;
    const done = this._drive(dt);
    // shahar tashqarisida yoki manzil uzoq bo'lsa — biroz yurib, manzilga yetkaziladi
    if (!this._fading && (done || (!this.route && this.rideT > 1.2))) return this._fade(() => this._arrive());
    if ((this._lookT = (this._lookT || 0) - dt) <= 0) this.camYaw *= Math.exp(-1.8 * dt);
    const yaw = c.ry + (this.camYaw || 0);
    const v = new THREE.Vector3(c.x - Math.sin(yaw) * 7.5, c.y + 3.1, c.z - Math.cos(yaw) * 7.5);
    if (!this._cam) this._cam = v.clone();
    this._cam.lerp(v, Math.min(1, dt * 5));
    const cam = this.world.camera;
    cam.position.copy(this._cam);
    cam.lookAt(c.x + Math.sin(c.ry) * 6, c.y + 1.2, c.z + Math.cos(c.ry) * 6);
    st_pos(this.street, c);
    this.world.engine.focusShadows(new THREE.Vector3(c.x, 0, c.z), 40);
  }

  /** UI uchun holat */
  info() {
    if (!this.state) return null;
    const c = this.car;
    const P = this.street.pos;
    const dist = c ? Math.round(Math.hypot(c.x - P.x, c.z - P.z)) : 0;
    const left = this.route ? Math.round(this.route.L - this.route.s) : 0;
    return { state: this.state, dest: this.dest?.name, cost: this.fare?.cost, dist, left, speed: c ? Math.round(c.speed * 3.6) : 0 };
  }
}

const HELLO = ['Assalomu alaykum! {to}ga olib boraman, kamarni taqing.', 'Salom! {to}mi? Bir zumda yetkazamiz.', "Xush kelibsiz! {to}ga — tirbandliksiz yo'l bilan ketamiz."];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
/** Yo'lovchi joyi = taksi joyi (do'stlar, xarita va ovozlar uchun) */
function st_pos(st, c) {
  st.pos.set(c.x, c.y + 0.4, c.z);
  st.yaw = c.ry + Math.PI;
}
