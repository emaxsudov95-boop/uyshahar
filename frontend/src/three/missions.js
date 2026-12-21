// Ko'chadagi topshiriqlar: poyga (aylana trassada vaqtga) va pul topish uchun ishlar:
// taksi, kuryer, ovqat yetkazish (Sensey Oshxonadan), ko'cha tozalash, baliq ovi (plyajdagi pirsda),
// qovun terish (qishloq dalasida) va Sensey Oshxonada smena (oshxona.js).
import * as THREE from 'three';
import { BRIDGE, FAR_SHORE, FIELDS_X, OSHXONA, PIER, RACE, RACE_LEN, VILLAGE_ROADS_Z, groundY, raceCheckpoints, racePoint, raceProject, sidewalkLoops } from './layout.js';
import { FISH, OSH_MENU } from '../../../backend/game/rules.js';
import { TaxiPassenger } from './passenger.js';

/** Ko'rsatkich strelkasi burchagi (ekranda, soat mili bo'yicha): maqsad qaysi tomonda */
function arrowAngle(street, tx, tz) {
  const c = street.driving;
  const px = c ? c.x : street.pos.x,
    pz = c ? c.z : street.pos.z;
  const h = c ? c.ry : Math.atan2(-Math.sin(street.yaw), -Math.cos(street.yaw));
  const dx = tx - px,
    dz = tz - pz;
  const fwd = dx * Math.sin(h) + dz * Math.cos(h);
  const right = -dx * Math.cos(h) + dz * Math.sin(h);
  return Math.atan2(right, fwd);
}

function playerXZ(street) {
  const c = street.driving;
  return c ? { x: c.x, z: c.z } : { x: street.pos.x, z: street.pos.z };
}

// ─────────────────────────── Poyga ───────────────────────────
// Raqiblar: trassa bo'ylab o'z qatorida yuradi, burilishdan oldin tormozlaydi, oldidagi mashinani
// (o'yinchini ham) chetlab quvib o'tadi. Juda orqada qolsa — biroz tezlashadi, juda oldinda bo'lsa — sekinlashadi.
const RIVALS = [
  { name: 'Jasur', kind: 'sport', color: 0xd8232a, skill: 1.0 },
  { name: 'Dilnoza', kind: 'coupe', color: 0x1f6fd6, skill: 0.965 },
  { name: 'Bekzod', kind: 'suv', color: 0x22a05a, skill: 0.93 },
  { name: 'Malika', kind: 'sedan', color: 0xf0f0ec, skill: 0.9 },
];
// start joylari: [finish chizig'idan orqaga (m), o'rtadan siljish (m)]; o'yinchi — 2-qatorda chapda
const GRID = [
  [4, -5],
  [4, 5],
  [14, 5],
  [24, -5],
];
const ME_GRID = [14, -5];
const LANE = RACE.w / 2 - 2.2;

export class Race {
  constructor(street) {
    this.street = street;
    this.mode = 'idle'; // idle | countdown | run | done
    this.cps = raceCheckpoints();
    this.idx = 0;
    this.time = 0;
    this.t = 0;
    this.last = null;
    this.rivals = [];
  }

  // ── raqiblar ──
  _spawnRivals() {
    const h = RACE.half;
    this.rivals = RIVALS.map((R, i) => {
      const [back, lat] = GRID[i];
      const c = { ...R, s: h - back, lat, latT: lat, home: lat, speed: 0, dist: 0, goal: RACE_LEN + back, done: false, x: 0, z: 0, ry: 0, y: 0.03, spin: 0, p: {}, yawK: 0 };
      this._placeRival(c);
      return c;
    });
    this.street.world.traffic.racers = this.rivals;
    this.finished = [];
  }

  _clearRivals() {
    this.rivals = [];
    this.street.world.traffic.racers = null;
  }

  _placeRival(c) {
    racePoint(c.s, c.lat, c.p);
    c.x = c.p.x;
    c.z = c.p.z;
    c.ry = c.p.ry + c.yawK;
  }

  /** Raqib uchun shu joydagi xavfsiz tezlik: burilishda — markazdan qochma kuch chegarasi, oldinda burilish bo'lsa — tormoz masofasi */
  _vmax(c, boost) {
    const h = RACE.half,
      r = RACE.r;
    const L = RACE_LEN;
    const s = ((c.s % L) + L) % L;
    const vS = 46 * c.skill * boost; // ~165 km/soat to'g'ri yo'lda
    const vC = Math.sqrt(8.6 * (r + c.lat)) * Math.sqrt(c.skill * boost);
    const arcs = [2 * h, 4 * h + Math.PI * r];
    const inArc = (s > arcs[0] && s < arcs[0] + Math.PI * r) || s > arcs[1];
    if (inArc) return vC;
    const d = (s < arcs[0] ? arcs[0] : arcs[1]) - s;
    return Math.min(vS, Math.sqrt(vC * vC + 2 * 7.5 * Math.max(0, d - 4)));
  }

  _updateRivals(dt, run) {
    const car = this.street.driving;
    let me = null;
    if (car) {
      const pr = raceProject(car.x, car.z);
      me = { s: pr.s, lat: pr.lat, speed: car.speed, isMe: true };
    }
    const L = RACE_LEN;
    const wrap = (d) => ((((d + L / 2) % L) + L) % L) - L / 2;
    const myLeft = this.myGoal - this.myDist;
    for (const c of this.rivals) {
      if (!run && !c.done) {
        this._placeRival(c);
        continue;
      }
      // rezina: o'yinchidan juda orqada — tezroq, juda oldinda — sekinroq (poyga oxirigacha qiziq bo'lsin)
      const lead = myLeft - (c.goal - c.dist); // musbat — raqib oldinda
      const boost = c.done ? 0.5 : THREE.MathUtils.clamp(1 - lead / 900, 0.93, 1.07);
      let vmax = c.done ? 0 : this._vmax(c, boost);
      // oldidagi mashinalar: chetlab o'tish yoki sekinlash
      const others = this.rivals.filter((o) => o !== c);
      if (me) others.push(me);
      for (const o of others) {
        const ds = wrap(o.s - c.s);
        const dl = o.lat - c.lat;
        if (ds > 0 && ds < 16 && Math.abs(dl) < 3.2) {
          // qaysi tomonda joy ko'p — o'sha tomondan o'tadi
          const side = o.lat > 0 ? -1 : 1;
          const want = THREE.MathUtils.clamp(o.lat + side * 4.6, -LANE, LANE);
          if (Math.abs(want - o.lat) > 3.4) c.latT = want;
          else if (ds < 9) vmax = Math.min(vmax, (o.speed || 0) * 0.97);
        }
      }
      // asta o'z qatoriga qaytadi
      c.latT += (c.home - c.latT) * Math.min(1, dt * 0.08);
      const acc = c.speed < vmax ? 6.5 * c.skill : -11;
      c.speed = c.speed < vmax ? Math.min(vmax, c.speed + acc * dt) : Math.max(vmax, c.speed + acc * dt);
      if (c.done && c.speed < 0.3) c.speed = 0;
      const dlat = THREE.MathUtils.clamp(c.latT - c.lat, -3 * dt, 3 * dt);
      c.lat += dlat;
      c.yawK = THREE.MathUtils.lerp(c.yawK, c.speed > 1 ? -Math.atan2(dlat / Math.max(dt, 1e-3), c.speed) : 0, Math.min(1, dt * 6));
      c.s += c.speed * dt;
      c.dist += c.speed * dt;
      c.spin -= (c.speed * dt) / 0.34;
      this._placeRival(c);
      if (!c.done && c.dist >= c.goal) {
        c.done = true;
        this.finished.push(c);
        if (this.mode === 'run' && this.finished.length === 1) this.street.world.hooks.onToast?.(`🏁 ${c.name} marraga birinchi keldi!`);
      }
    }
    // to'qnashuv: o'yinchi mashinasi raqibga urilsa — ikkalasi bir-biridan itariladi, tezlik biroz kamayadi
    if (car)
      for (const c of this.rivals) {
        const dx = car.x - c.x,
          dz = car.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.3 && d > 0.01) {
          const push = (3.3 - d) * 0.55;
          car.x += (dx / d) * push;
          car.z += (dz / d) * push;
          const side = Math.sign((dx / d) * Math.cos(c.p.ry) - (dz / d) * Math.sin(c.p.ry)) || 1; // o'yinchi raqibning qaysi yonida
          c.lat = THREE.MathUtils.clamp(c.lat + side * push * 0.6, -LANE - 1, LANE + 1);
          car.speed *= 0.985;
          c.speed *= 0.985;
          this.street.crash?.bump?.(0.3);
        }
      }
    // raqiblar bir-biriga kirib ketmasin
    for (let i = 0; i < this.rivals.length; i++)
      for (let j = i + 1; j < this.rivals.length; j++) {
        const a = this.rivals[i],
          b = this.rivals[j];
        if (Math.abs(wrap(a.s - b.s)) < 4.8 && Math.abs(a.lat - b.lat) < 2.6) {
          const k = a.lat < b.lat ? -1 : 1;
          a.lat += k * 0.06;
          b.lat -= k * 0.06;
        }
      }
  }

  /** O'yinchining poygadagi o'rni (1 — birinchi) */
  _place() {
    const left = this.myGoal - this.myDist;
    let p = 1;
    for (const c of this.rivals) if (c.done ? !this.meDone : c.goal - c.dist < left) p++;
    return p;
  }

  _ensureRings() {
    if (this.group) return;
    const g = new THREE.Group();
    g.name = 'race-rings';
    const geo = new THREE.TorusGeometry(RACE.w / 2 + 1, 0.36, 10, 48);
    this.rings = this.cps.map((p, i) => {
      const prev = this.cps[(i - 1 + this.cps.length) % this.cps.length];
      const next = this.cps[(i + 1) % this.cps.length];
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }));
      m.position.set(p.x, RACE.w / 2 + 0.6, p.z);
      m.rotation.y = Math.atan2(next.x - prev.x, next.z - prev.z);
      g.add(m);
      return m;
    });
    g.visible = false;
    this.group = g;
    this.street.world.scene.add(g);
  }

  _paint() {
    this.rings.forEach((m, i) => {
      m.visible = i >= this.idx;
      const on = i === this.idx;
      m.material.color.setHex(i === this.cps.length - 1 ? 0xffffff : on ? 0xffc857 : 0x7fc8ff);
      m.material.opacity = on ? 0.95 : 0.25;
      m.scale.setScalar(on ? 1.06 : 1);
    });
  }

  nearStart() {
    const p = playerXZ(this.street);
    return Math.hypot(p.x - (RACE.cx - 12), p.z - (RACE.cz + RACE.r)) < 50;
  }

  /** Startga olib borish, raqiblar yonma-yon turadi va 3-2-1 sanash */
  start() {
    const s = this.street;
    if (!s.active) return;
    if (!s.world.traffic.ready) return s.world.hooks.onToast?.('Mashina modeli hali yuklanmoqda…');
    s.jobs.cancel(true);
    s.world.cab?.reset();
    this._ensureRings();
    const [back, lat] = ME_GRID;
    s.placeCar(RACE.cx - back, RACE.cz + RACE.r + lat, Math.PI / 2);
    this._spawnRivals();
    this.myDist = 0;
    this.myGoal = RACE_LEN + back;
    this.myS = raceProject(s.driving.x, s.driving.z).s;
    this.meDone = false;
    this.mode = 'countdown';
    this.t = 3.2;
    this.idx = 0;
    this.time = 0;
    this.group.visible = true;
    this._paint();
    s.world.hooks.onToast?.(`🏎 Raqiblar: ${RIVALS.map((r) => r.name).join(', ')} — 1 aylana, birinchi kelgan g'olib!`);
    s.emit();
  }

  toggle() {
    if (this.mode === 'countdown' || this.mode === 'run') return this.cancel();
    this.start();
  }

  cancel(silent = false) {
    if (this.mode === 'idle') return;
    const was = this.mode;
    this.mode = 'idle';
    if (this.group) this.group.visible = false;
    this._clearRivals();
    if (!silent && (was === 'run' || was === 'countdown')) this.street.world.hooks.onToast?.('Poyga bekor qilindi');
    this.street.emit?.();
  }

  locked() {
    return this.mode === 'countdown';
  }

  prompt() {
    if (this.mode === 'idle' && this.street.driving && this.nearStart()) return 'R — poygani boshlash (4 raqib bilan, 1 aylana)';
    return null;
  }

  update(dt) {
    if (this.mode === 'countdown') {
      this.t -= dt;
      this._updateRivals(dt, false);
      if (this.t <= 0) {
        this.mode = 'run';
        this.time = 0;
      }
    } else if (this.mode === 'run') {
      this.time += dt;
      const c = this.street.driving;
      if (!c) return this.cancel();
      // o'yinchi bosib o'tgan masofa (trassa bo'ylab)
      const ps = raceProject(c.x, c.z).s;
      let d = ps - this.myS;
      if (d > RACE_LEN / 2) d -= RACE_LEN;
      if (d < -RACE_LEN / 2) d += RACE_LEN;
      this.myDist += d;
      this.myS = ps;
      this._updateRivals(dt, true);
      const cp = this.cps[this.idx];
      if (Math.hypot(c.x - cp.x, c.z - cp.z) < RACE.w / 2 + 4) {
        this.idx++;
        if (this.idx >= this.cps.length) return this._finish();
        this._paint();
      }
      const pl = this._place();
      if (pl !== this.pl) {
        this.pl = pl;
        this.street.emit();
      }
      // trassadan juda uzoqlashsa — bekor
      if (Math.hypot(c.x - RACE.cx, c.z - RACE.cz) > 520 || this.time > 600) this.cancel();
    } else if (this.mode === 'done') {
      this.t -= dt;
      this._updateRivals(dt, true);
      if (this.t <= 0) {
        this.mode = 'idle';
        this._clearRivals();
        this.street.emit();
      }
    }
  }

  _finish() {
    const time = Math.round(this.time * 100) / 100;
    this.last = time;
    this.place = 1 + this.finished.length;
    this.meDone = true;
    this.mode = 'done';
    this.t = 9;
    this.group.visible = false;
    this.street.world.hooks.onRaceFinish?.(time, this.place);
    this.street.emit();
  }

  state() {
    if (this.mode === 'idle') return null;
    return {
      mode: this.mode,
      time: this.time,
      cp: this.idx,
      total: this.cps.length,
      countdown: Math.ceil(this.t - 0.2),
      last: this.last,
      place: this.mode === 'done' ? this.place : this.mode === 'run' ? this.pl || this._place() : null,
      racers: this.rivals.length + 1,
    };
  }
}

// ─────────────────────────── Ishlar ───────────────────────────
const OD = OSHXONA.d / 2;
const OSH_DOOR = { x: OSHXONA.x, z: OSHXONA.z - OD - 1.8, name: 'Sensey Oshxona' };
const OSH_WINDOW = { x: OSHXONA.x + 8, z: OSHXONA.z - OD - 1.5, name: 'Sensey Oshxona' };
const PIER_END = { x: PIER.x, z: PIER.z1 + 2.2, name: 'Pirs' };
const FIELD = { x: FIELDS_X + 4, z: FAR_SHORE + 46, name: 'Qovun dalasi' };
export const BAZAAR = { x: BRIDGE.x - 24, z: VILLAGE_ROADS_Z[0] - 8, name: 'Qishloq bozori' };

/** Ish menyusi: nomi, belgisi va taxminiy maosh (interfeys uchun) */
export const JOB_LIST = [
  { kind: 'oshxona', icon: '👨‍🍳', title: 'Sensey Oshxona', sub: 'Buyurtma oling, pishiring, mijozga bering · $40–320 har taom' },
  { kind: 'delivery', icon: '🛵', title: 'Ovqat yetkazish', sub: 'Oshxonadan uyga, vaqtida yetkazing · $300–2,400' },
  { kind: 'taxi', icon: '🚕', title: 'Taksi haydash', sub: "Yo'lovchini manzilga olib boring · $250–2,500" },
  { kind: 'courier', icon: '📦', title: 'Kuryer', sub: 'Posilkani uyga yetkazing · $180–1,800' },
  { kind: 'clean', icon: '🧹', title: "Ko'cha tozalash", sub: "Trotuardagi 8 ta axlatni tering · $760" },
  { kind: 'fish', icon: '🎣', title: 'Baliq ovi', sub: 'Plyajdagi pirsda · $50–1,000 har baliq' },
  { kind: 'melon', icon: '🍉', title: 'Qovun terish', sub: "Qishloq dalasida 10 ta, bozorga · $900" },
];
export const JOB_NAME = Object.fromEntries(JOB_LIST.map((j) => [j.kind, j.title]));

// ── teriladigan narsalar va baliq ovi uchun modellar (bir marta yaratiladi) ──
const ringMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
const RING_Y = ringMat(0xffc857);
const RING_G = ringMat(0x9fd27a);
let LM = null;
function lmats() {
  if (LM) return LM;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2f6b2a';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#163d17';
  for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 7, 64);
  const tt = new THREE.CanvasTexture(c);
  tt.colorSpace = THREE.SRGBColorSpace;
  LM = {
    paper: new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9, flatShading: true }),
    bottle: new THREE.MeshStandardMaterial({ color: 0x8fd0f0, roughness: 0.15, transparent: true, opacity: 0.8 }),
    can: new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.3, metalness: 0.7 }),
    bag: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.45 }),
    melon: new THREE.MeshStandardMaterial({ color: 0xe0b84a, roughness: 0.65 }),
    tarvuz: new THREE.MeshStandardMaterial({ map: tt, roughness: 0.45 }),
    stem: new THREE.MeshStandardMaterial({ color: 0x5a6b2a, roughness: 0.8 }),
  };
  return LM;
}
function groundRing(r1, r2, m) {
  const mm = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 32), m);
  mm.rotation.x = -Math.PI / 2;
  mm.position.y = 0.03;
  mm.userData.ring = true;
  return mm;
}
function litterMesh(i) {
  const M = lmats();
  const g = new THREE.Group();
  let m;
  const k = i % 4;
  if (k === 0) {
    m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), M.paper);
    m.position.y = 0.08;
  } else if (k === 1) {
    m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10), M.bottle);
    m.rotation.set(0, i, Math.PI / 2);
    m.position.y = 0.04;
  } else if (k === 2) {
    m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 12), M.can);
    m.rotation.set(0, i, Math.PI / 2);
    m.position.y = 0.035;
  } else {
    m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 9), M.bag);
    m.scale.set(1, 0.8, 0.9);
    m.position.y = 0.18;
  }
  m.castShadow = true;
  g.add(m, groundRing(0.55, 0.68, RING_Y));
  return g;
}
function melonMesh(tarvuz, ring = true) {
  const M = lmats();
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), tarvuz ? M.tarvuz : M.melon);
  m.scale.set(tarvuz ? 1.1 : 1.35, tarvuz ? 0.95 : 0.85, 1);
  m.position.y = 0.24;
  m.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.08, 5), M.stem);
  stem.position.set(tarvuz ? 0.3 : 0.37, 0.3, 0);
  stem.rotation.z = 1.2;
  g.add(m, stem);
  if (ring) g.add(groundRing(0.62, 0.76, RING_G));
  return g;
}
function pickFish() {
  const ids = Object.keys(FISH);
  let x = Math.random() * ids.reduce((s, k) => s + FISH[k].w, 0);
  for (const k of ids) if ((x -= FISH[k].w) <= 0) return k;
  return 'karas';
}
const fmtSec = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const UP = new THREE.Vector3(0, 1, 0);
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();

export class Jobs {
  constructor(street) {
    this.street = street;
    this.job = null; // { kind, stage, target, from, to, ... }
    this.spots = [];
    for (const loop of sidewalkLoops())
      for (let i = 0; i < 4; i++) {
        const a = loop[i],
          b = loop[(i + 1) % 4];
        // n — trotuardan yo'l tomonga qaragan yo'nalish (yo'lovchi shu tomonga qarab kutadi)
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (b[1] - a[1]) / l,
          nz = -(b[0] - a[0]) / l;
        for (const k of [0.25, 0.5, 0.75]) this.spots.push({ x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, nx, nz, far: k > 0.5 ? -1 : 1 });
      }
    this.time = 0;
    this.leaving = []; // tushib ketayotgan yo'lovchilar (ish tugagan bo'lsa ham ko'rinib turadi)
  }

  _toast(m) {
    this.street.world.hooks.onToast?.(m);
  }
  _done(kind, info) {
    this.street.world.hooks.onJobDone?.(kind, info);
  }

  _ensureMarker() {
    if (this.marker) return;
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 70, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })
    );
    beam.position.y = 35;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.4, 40), new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(beam, ring);
    g.visible = false;
    this.marker = g;
    this.beam = beam;
    this.street.world.scene.add(g);
  }

  _pick(from, min, max) {
    const ok = this.spots.filter((s) => {
      const d = Math.hypot(s.x - from.x, s.z - from.z);
      return d > min && d < max;
    });
    const list = ok.length ? ok : this.spots;
    return list[Math.floor(Math.random() * list.length)];
  }

  _houseDoor(from) {
    const doors = (this.street.boxes || []).filter((b) => b.door && b.entry?.property && b.entry.kind === 'house');
    const ok = doors.filter((b) => {
      const d = Math.hypot(b.door.x - from.x, b.door.z - from.z);
      return d > 120 && d < 650;
    });
    const list = ok.length ? ok : doors;
    const b = list[Math.floor(Math.random() * list.length)];
    return b ? { x: b.door.x, z: b.door.z, name: b.entry.property.title } : null;
  }

  start(kind) {
    const s = this.street;
    if (!s.active) return;
    s.race.cancel(true);
    if (this.job) this.cancel(true);
    this._ensureMarker();
    const me = playerXZ(s);
    let j;
    if (kind === 'taxi') {
      if (!s.driving) s.summonCar(false); // ish uchun — darhol (animatsiyasiz)
      if (!s.driving) return;
      const from = this._pick(me, 50, 260);
      j = { kind, stage: 'pickup', target: from, from, to: this._pick(from, 160, 900), pax: new TaxiPassenger(s, from) };
    } else if (kind === 'courier') {
      const from = this._pick(me, 25, 160);
      j = { kind, stage: 'pickup', target: from, from, to: this._houseDoor(from) || this._pick(from, 150, 600) };
    } else if (kind === 'delivery') {
      const dishes = Object.values(OSH_MENU);
      const food = dishes[Math.floor(Math.random() * dishes.length)];
      j = { kind, stage: 'pickup', target: OSH_WINDOW, from: OSH_WINDOW, to: this._houseDoor(OSH_WINDOW) || this._pick(OSH_WINDOW, 150, 600), food, t: 0, limit: 60 };
      this._toast('🛵 Sensey Oshxonaning «Olib ketish» oynasidan buyurtmani oling');
    } else if (kind === 'clean') {
      const items = this._spawnLitter(me);
      j = { kind, stage: 'collect', items, count: 0, total: items.length, target: items[0], from: null, to: null };
      this._nearest(j, me);
      this._toast("🧹 Atrofdagi trotuarlarda axlat bor — yonidan o'tib tering (sariq halqalar)");
    } else if (kind === 'melon') {
      j = { kind, stage: 'goto', items: [], count: 0, total: 10, target: FIELD, from: null, to: FIELD, pin: '🍉' };
      this._toast("🍉 Qishloq ortidagi dalaga boring: ko'prikdan o'tib, g'arbga");
    } else if (kind === 'fish') {
      j = { kind, stage: 'goto', target: PIER_END, from: null, to: PIER_END, caught: 0, f: null, pin: '🎣' };
      this._toast("🎣 Plyajdagi yog'och pirs uchiga boring: ko'prikdan o'tib, chap tomonda");
    } else if (kind === 'oshxona') {
      j = { kind, stage: 'goto', target: OSH_DOOR, from: null, to: OSH_DOOR, out: 0, pin: '🥘' };
      if (s.driving || !s.world.oshxona?.inside(me.x, me.z)) this._toast("👨‍🍳 Sensey Oshxonaga boring — Sensey Tower'ning sharqidagi ko'k gumbazli bino");
    } else return;
    this.job = j;
    this._moveMarker();
    s.emit();
  }

  toggle(kind) {
    if (this.job?.kind === kind) return this.cancel();
    this.start(kind);
  }

  cancel(silent = false) {
    const j = this.job;
    if (!j) return;
    this.job = null;
    if (this.marker) this.marker.visible = false;
    this._clearItems(j);
    this._fishOff();
    if (j.kind === 'taxi') this._freeTaxi(j, true);
    if (j.kind === 'oshxona') {
      this.street.world.oshxona?.stopShift(); // smena yakuni haqida o'zi xabar beradi
      silent = true;
    }
    if (j.kind === 'clean' && j.count > 0) {
      this._done('clean', { count: j.count, all: false }); // terilgan axlat uchun baribir to'lanadi
      silent = true;
    }
    if (!silent) this._toast('Ish bekor qilindi');
    this.street.emit?.();
  }

  _moveMarker() {
    const j = this.job;
    const t = j?.target;
    if (!t || j.noRoute) {
      if (this.marker) this.marker.visible = false;
      return;
    }
    this.marker.position.set(t.x, groundY(t.x, t.z), t.z);
    this.marker.visible = true;
  }

  /** E bosilganda (piyoda): baliq ovida qarmoq tashlash / tortib olish. true — ish bilan bog'liq amal bajarildi */
  interact() {
    const j = this.job;
    if (!j || j.kind !== 'fish' || j.stage !== 'fish' || this.street.driving) return false;
    const f = j.f;
    if (f.st === 'idle') this._cast(j);
    else if (f.st === 'wait') {
      this._toast("Shoshilmang — po'kak suvga cho'kkanda bosing");
      f.st = 'idle';
    } else if (f.st === 'bite') {
      f.st = 'reel';
      f.t = 0;
    }
    this.street.emit();
    return true;
  }

  prompt() {
    const j = this.job;
    if (!j || this.street.driving) return null;
    if (j.kind === 'fish' && j.stage === 'fish')
      return { idle: 'E — qarmoq tashlash 🎣', cast: "Po'kakni kuzating…", wait: "Po'kakni kuzating… cho'kkanda E ni bosing", bite: '❗ TORTYAPTI — tezda E ni bosing!', reel: 'Tortib olinyapti…' }[j.f.st];
    return null;
  }

  /** Taksi ishi tugadi yoki bekor bo'ldi: mashina qo'yib yuboriladi, yo'lovchi (hali yo'lda turgan bo'lsa) yo'qoladi */
  _freeTaxi(j, drop) {
    const c = this.street.driving;
    if (c) c.boarding = false;
    if (drop) j.pax?.dispose();
  }

  /** Street har kadr chaqiradi — eshik animatsiyasi paytida ham (tushgan yo'lovchi trotuarda ketayotgan bo'lishi mumkin) */
  updatePeople(dt) {
    this.job?.pax?.update(dt);
    for (const p of this.leaving) p.update(dt);
    if (this.leaving.length) this.leaving = this.leaving.filter((p) => p.state !== 'gone');
  }

  /**
   * Taksi: to'xtash → yo'lovchi yurib kelib o'tiradi → yo'l → to'xtash → tushib ketadi.
   * Yo'lovchi o'tirayotgan yoki tushayotgan paytda mashina joyidan qo'zg'almaydi (c.boarding).
   */
  _taxi(j, me, car) {
    if (!car) return;
    const s = this.street;
    const pax = j.pax;
    const d = Math.hypot(me.x - j.target.x, me.z - j.target.z);
    if (j.stage === 'pickup' || j.stage === 'drop') {
      if (d > 9 || Math.abs(car.speed) > 4.5) return;
      car.boarding = true;
      j.stage = j.stage === 'pickup' ? 'stopping' : 'arriving';
      s.emit();
      return;
    }
    car.boarding = true; // mashina almashgan bo'lsa ham
    if (Math.abs(car.speed) > 0.35) return;
    if (j.stage === 'stopping') {
      pax.board(car);
      j.stage = 'boarding';
      this.marker.visible = false;
      s.emit();
    } else if (j.stage === 'boarding') {
      if (pax.busy) return;
      car.boarding = false;
      j.stage = 'drop';
      j.target = j.to;
      this._moveMarker();
      this._toast("Yo'lovchi o'tirdi — manzilga olib boring");
      s.emit();
    } else if (j.stage === 'arriving') {
      pax.leave(car, j.to);
      j.stage = 'alighting';
      this.marker.visible = false;
      s.emit();
    } else if (j.stage === 'alighting') {
      if (pax.busy) return;
      car.boarding = false;
      const distance = Math.round(Math.hypot(j.to.x - j.from.x, j.to.z - j.from.z));
      this.leaving.push(pax);
      this.job = null;
      this._done('taxi', { distance });
      s.emit();
    }
  }

  update(dt) {
    const j = this.job;
    this.time += dt;
    if (this.items) for (const g of this.items.children) for (const c of g.children) if (c.userData.ring) c.scale.setScalar(1 + Math.sin(this.time * 4) * 0.12);
    if (!j) return;
    if (this.beam) this.beam.material.opacity = 0.24 + Math.sin(performance.now() / 300) * 0.08;
    const s = this.street;
    const me = playerXZ(s);
    const car = s.driving;
    if (j.kind === 'taxi') this._taxi(j, me, car);
    else if (j.kind === 'courier' || j.kind === 'delivery') this._trip(j, me, car, dt);
    else if (j.kind === 'clean' || j.kind === 'melon') this._collect(j, me, car);
    else if (j.kind === 'fish') this._fish(j, me, car, dt);
    else if (j.kind === 'oshxona') this._osh(j, me, car, dt);
  }

  // ── kuryer, ovqat yetkazish: A nuqtadan B nuqtaga ──
  _trip(j, me, car, dt) {
    if (j.kind === 'delivery' && j.stage === 'drop') j.t += dt;
    const d = Math.hypot(me.x - j.target.x, me.z - j.target.z);
    const arrived = car ? d < 8 && Math.abs(car.speed) < 4.5 : d < 3;
    if (!arrived) return;
    const s = this.street;
    if (j.stage === 'pickup') {
      j.stage = 'drop';
      j.target = j.to;
      this._moveMarker();
      if (j.kind === 'delivery') {
        const dist = Math.hypot(j.to.x - j.from.x, j.to.z - j.from.z);
        j.limit = Math.round(30 + dist * 0.15);
        j.t = 0;
        this._toast(`🛵 ${j.food.emoji} ${j.food.name} qo'lingizda — ${j.limit} soniyada yetkazing!`);
      } else this._toast('Posilka olindi — uyga yetkazing');
      s.emit();
    } else {
      const distance = Math.round(Math.hypot(j.to.x - j.from.x, j.to.z - j.from.z));
      this.job = null;
      this.marker.visible = false;
      if (j.kind === 'delivery') this._done('delivery', { distance, left: Math.round(Math.max(0, 1 - j.t / j.limit) * 100) / 100, late: j.t > j.limit });
      else this._done(j.kind, { distance });
      s.emit();
    }
  }

  // ── ko'cha tozalash va qovun terish: yonidan o'tib terish ──
  _collect(j, me, car) {
    const s = this.street;
    if (j.stage === 'goto') {
      if (Math.hypot(me.x - FIELD.x, me.z - FIELD.z) < 42) {
        j.items = this._spawnMelons();
        j.total = j.items.length;
        j.stage = 'collect';
        this._nearest(j, me);
        this._toast(`🍉 Dalaga keldingiz! ${j.total} ta qovun-tarvuzni tering — ${car ? 'mashinadan tushib, ' : ''}yonidan o'ting`);
        s.emit();
      }
      return;
    }
    if (j.stage === 'collect') {
      if (!car)
        for (const it of j.items)
          if (!it.taken && Math.hypot(me.x - it.x, me.z - it.z) < 1.6) {
            it.taken = true;
            it.mesh.visible = false;
            j.count++;
            s.emit();
          }
      if (j.count < j.total) return this._nearest(j, me);
      this._clearItems(j);
      j.items = [];
      if (j.kind === 'clean') {
        this.job = null;
        this.marker.visible = false;
        this._done('clean', { count: j.count, all: true });
      } else {
        j.stage = 'drop';
        j.target = j.to = BAZAAR;
        this._ensureBazaar();
        this._moveMarker();
        this._toast("🍉 Hammasi terildi! Ko'prik yonidagi qishloq bozoriga olib boring (mashinada tezroq)");
      }
      s.emit();
      return;
    }
    if (j.stage === 'drop') {
      const d = Math.hypot(me.x - BAZAAR.x, me.z - BAZAAR.z);
      if (car ? d < 9 && Math.abs(car.speed) < 4.5 : d < 3.5) {
        this.job = null;
        this.marker.visible = false;
        this._done('melon', { count: j.count });
        s.emit();
      }
    }
  }

  _nearest(j, me) {
    let best = null,
      bd = Infinity;
    for (const it of j.items) {
      if (it.taken) continue;
      const d = Math.hypot(me.x - it.x, me.z - it.z);
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    if (best && best !== j.target) {
      j.target = best;
      this._moveMarker();
    }
  }

  _itemsGroup() {
    if (!this.items) {
      this.items = new THREE.Group();
      this.items.name = 'job-items';
      this.street.world.scene.add(this.items);
    }
    return this.items;
  }

  _clearItems(j) {
    for (const it of j?.items || []) this.items?.remove(it.mesh);
  }

  _spawnLitter(me) {
    const r = Math.random;
    let cand = this.spots.filter((p) => {
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      return d > 10 && d < 120;
    });
    if (cand.length < 12) cand = this.spots.filter((p) => Math.hypot(p.x - me.x, p.z - me.z) < 300);
    cand = cand.map((p) => ({ p, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.p);
    const out = [];
    for (const p of cand) {
      if (out.length >= 8) break;
      if (out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      out.push(p);
    }
    return out.map((p, i) => {
      const x = p.x + (r() - 0.5) * 1.4,
        z = p.z + (r() - 0.5) * 1.4;
      const mesh = litterMesh(i);
      mesh.position.set(x, groundY(x, z) + (z > FAR_SHORE ? 0.1 : 0.15), z);
      this._itemsGroup().add(mesh);
      return { x, z, mesh, taken: false };
    });
  }

  _spawnMelons() {
    const r = Math.random;
    const out = [];
    for (let tries = 0; out.length < 10 && tries < 400; tries++) {
      const x = FIELD.x + (r() - 0.5) * 60,
        z = FIELD.z + (r() - 0.5) * 40;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) continue;
      const mesh = melonMesh(out.length % 3 === 0);
      mesh.position.set(x, groundY(x, z) + 0.05, z);
      mesh.rotation.y = r() * 6;
      this._itemsGroup().add(mesh);
      out.push({ x, z, mesh, taken: false });
    }
    return out;
  }

  /** Ko'prik yonidagi qishloq bozori (qovunlar shu yerga topshiriladi) */
  _ensureBazaar() {
    if (this.bazaar) return;
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5536, roughness: 0.8 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0xc23b2b, roughness: 0.9, side: THREE.DoubleSide });
    const add = (geo, m, x, y, z, rx = 0) => {
      const me = new THREE.Mesh(geo, m);
      me.position.set(x, y, z);
      me.rotation.x = rx;
      me.castShadow = true;
      me.receiveShadow = true;
      g.add(me);
      return me;
    };
    for (const [x, z] of [
      [-1.7, -1.1],
      [1.7, -1.1],
      [-1.7, 1.1],
      [1.7, 1.1],
    ])
      add(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), wood, x, 1.25, z);
    add(new THREE.BoxGeometry(3.8, 0.05, 2.6), cloth, 0, 2.5, 0, 0.08);
    add(new THREE.BoxGeometry(3.2, 0.08, 1.2), wood, 0, 0.85, 0);
    for (const [x, z] of [
      [-1.4, -0.45],
      [1.4, -0.45],
      [-1.4, 0.45],
      [1.4, 0.45],
    ])
      add(new THREE.BoxGeometry(0.06, 0.82, 0.06), wood, x, 0.41, z);
    for (let k = 0; k < 9; k++) {
      const m = melonMesh(k % 3 === 0, false);
      m.scale.setScalar(0.7);
      m.position.set(-1.2 + (k % 5) * 0.6, 0.89 + Math.floor(k / 5) * 0.2, -0.25 + Math.floor(k / 5) * 0.4);
      g.add(m);
    }
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const cg = c.getContext('2d');
    cg.fillStyle = '#f3e7c9';
    cg.fillRect(0, 0, 512, 128);
    cg.strokeStyle = '#7a5536';
    cg.lineWidth = 10;
    cg.strokeRect(5, 5, 502, 118);
    cg.fillStyle = '#7a2a1c';
    cg.font = '700 56px Manrope, "Segoe UI", Arial, sans-serif';
    cg.textAlign = 'center';
    cg.textBaseline = 'middle';
    cg.fillText('🍉 QISHLOQ BOZORI', 256, 68);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.8, side: THREE.DoubleSide }));
    sign.position.set(0, 2.15, 1.32);
    g.add(sign);
    // bozor yo'lga (sharqqa) qaragan, marker oldida
    g.rotation.y = Math.PI / 2;
    g.position.set(BAZAAR.x - 3.2, groundY(BAZAAR.x, BAZAAR.z), BAZAAR.z);
    this.bazaar = g;
    this.street.world.scene.add(g);
  }

  // ── baliq ovi: plyajdagi pirs uchida ──
  _fish(j, me, car, dt) {
    const onPier = !car && Math.abs(me.x - PIER.x) < PIER.w / 2 + 0.4 && me.z > PIER.z1 - 0.5 && me.z < PIER.z1 + 9;
    const s = this.street;
    if (j.stage === 'goto') {
      if (onPier) {
        j.stage = 'fish';
        j.noRoute = true;
        j.f = { st: 'idle', t: 0, spot: new THREE.Vector3() };
        this._moveMarker();
        this._fishOn();
        this._toast("🎣 Pirs uchidasiz! E — qarmoq tashlash; po'kak suvga cho'kkanda yana E ni bosing");
        s.emit();
      }
      return;
    }
    if (!onPier) {
      j.stage = 'goto';
      j.noRoute = false;
      this._fishOff();
      this._moveMarker();
      s.emit();
      return;
    }
    const f = j.f;
    f.t += dt;
    const was = f.st;
    if (f.st === 'cast' && f.t > 0.7) {
      f.st = 'wait';
      f.t = 0;
      f.bite = 4 + Math.random() * 6;
    } else if (f.st === 'wait' && f.t > f.bite) {
      f.st = 'bite';
      f.t = 0;
    } else if (f.st === 'bite' && f.t > 1.3) {
      this._toast('🐟 Baliq qochib ketdi — keyingi safar tezroq bosing!');
      f.st = 'idle';
    } else if (f.st === 'reel' && f.t > 0.6) this._catch(j);
    if (f.st !== was) s.emit();
    this._fishVisual(j);
  }

  _cast(j) {
    const f = j.f;
    f.st = 'cast';
    f.t = 0;
    f.spot.set(PIER.x + (Math.random() - 0.5) * 5, -0.55, PIER.z1 - 4.5 - Math.random() * 4);
  }

  _catch(j) {
    const id = pickFish();
    const fish = FISH[id];
    j.caught++;
    j.f.st = 'idle';
    if (fish.price > 0) this._done('fish', { fish: id });
    else this._toast(`${fish.emoji} ${fish.name} tutdingiz 😅 — buning uchun pul berilmaydi`);
  }

  _fishOn() {
    if (!this.rod) {
      const scene = this.street.world.scene;
      const g = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.5 }));
      rod.position.y = 0.8;
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 12), new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.8 }));
      reel.position.set(0.035, 0.22, 0);
      reel.rotation.z = Math.PI / 2;
      g.add(rod, reel);
      const bob = new THREE.Group();
      // po'kak: tunda ham ko'rinsin (biroz yaltiraydi)
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff3a2e, emissive: 0xff2a1e, emissiveIntensity: 0.6, roughness: 0.4 }));
      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4 }));
      bob.add(top, bot);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: 0.75 }));
      line.frustumCulled = false;
      const splash = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      splash.rotation.x = -Math.PI / 2;
      this.rod = { g, bob, line, splash, tip: new THREE.Vector3() };
      scene.add(g, bob, line, splash);
    }
    this.rod.g.visible = true;
  }

  _fishOff() {
    const R = this.rod;
    if (R) R.g.visible = R.bob.visible = R.line.visible = R.splash.visible = false;
  }

  _fishVisual(j) {
    const R = this.rod;
    if (!R) return;
    const cam = this.street.world.camera;
    const f = j.f;
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    // qarmoq: kameraning o'ng pastidan oldinga va yuqoriga
    _b.copy(cam.position).addScaledVector(_f, 0.55).addScaledVector(_r, 0.3);
    _b.y -= 0.5;
    // qarmoq uchi ekranda ko'rinib tursin: oldinga va biroz yuqoriga
    const lift = f.st === 'bite' ? 0.42 + Math.sin(f.t * 30) * 0.05 : f.st === 'reel' ? 0.62 : f.st === 'cast' ? 0.75 - Math.min(1, f.t / 0.35) * 0.45 : 0.3;
    _d.set(_f.x, 0, _f.z).normalize().multiplyScalar(Math.cos(lift));
    _d.y = Math.sin(lift);
    _d.normalize();
    R.g.position.copy(_b);
    R.g.quaternion.setFromUnitVectors(UP, _d);
    R.tip.copy(_b).addScaledVector(_d, 1.6);
    const bob = R.bob;
    const on = f.st !== 'idle';
    bob.visible = R.line.visible = on;
    if (on) {
      if (f.st === 'cast') {
        const k = Math.min(1, f.t / 0.7);
        bob.position.lerpVectors(R.tip, f.spot, k);
        bob.position.y += Math.sin(k * Math.PI) * 2;
      } else if (f.st === 'wait') {
        bob.position.copy(f.spot);
        bob.position.y = -0.53 + Math.sin(this.time * 3) * 0.015;
      } else if (f.st === 'bite') {
        bob.position.copy(f.spot);
        bob.position.y = -0.6 + Math.sin(f.t * 25) * 0.04;
      } else {
        const k = Math.min(1, f.t / 0.6);
        bob.position.lerpVectors(f.spot, R.tip, k);
        bob.position.y += Math.sin(k * Math.PI) * 0.8;
      }
      const a = R.line.geometry.attributes.position;
      a.setXYZ(0, R.tip.x, R.tip.y, R.tip.z);
      a.setXYZ(1, bob.position.x, bob.position.y + 0.04, bob.position.z);
      a.needsUpdate = true;
    }
    // baliq tortganda suvda halqa
    R.splash.visible = f.st === 'bite';
    if (R.splash.visible) {
      R.splash.position.set(f.spot.x, -0.54, f.spot.z);
      R.splash.scale.setScalar(1 + ((f.t * 2.5) % 1) * 3);
      R.splash.material.opacity = 0.8 * (1 - ((f.t * 2.5) % 1));
    }
  }

  // ── Sensey Oshxona: ichkariga kirganda smena boshlanadi, chiqib ketsa tugaydi ──
  _osh(j, me, car, dt) {
    const osh = this.street.world.oshxona;
    if (!osh) return;
    const inside = !car && osh.inside(me.x, me.z);
    if (j.stage === 'goto') {
      if (inside) {
        j.stage = 'work';
        j.noRoute = true;
        this._moveMarker();
        osh.startShift();
        this.street.emit();
      }
      return;
    }
    j.out = inside ? 0 : j.out + dt;
    if (j.out > 1.2) {
      this.job = null;
      osh.stopShift();
      this.street.emit();
    }
  }

  state() {
    const j = this.job;
    if (!j) return null;
    const s = this.street;
    const me = playerXZ(s);
    const t = j.target;
    const dist = t ? Math.round(Math.hypot(me.x - t.x, me.z - t.z)) : 0;
    let text = '',
      sub = '';
    if (j.kind === 'taxi')
      text = !s.driving
        ? "🚕 Mashinaga o'tiring"
        : { pickup: "🚕 Yo'lovchini oling", stopping: "🚕 To'xtayapmiz…", boarding: "🚕 Yo'lovchi o'tiryapti…", arriving: "🚕 To'xtayapmiz…", alighting: "🚕 Yo'lovchi tushyapti…" }[j.stage] || "🚕 Yo'lovchini manzilga olib boring";
    else if (j.kind === 'courier') text = j.stage === 'pickup' ? '📦 Posilkani oling' : `📦 Yetkazing${j.to.name ? `: ${j.to.name}` : ''}`;
    else if (j.kind === 'delivery') {
      text = j.stage === 'pickup' ? '🛵 Buyurtmani oling: Sensey Oshxona' : `🛵 ${j.food.emoji} Yetkazing${j.to.name ? `: ${j.to.name}` : ''}`;
      if (j.stage === 'drop') sub = j.t > j.limit ? '⏱ Kechikyapsiz! (choychaqa yo\'q)' : `⏱ ${fmtSec(j.limit - j.t)} qoldi`;
    } else if (j.kind === 'clean') {
      text = "🧹 Ko'chadagi axlatni tering";
      sub = `${j.count}/${j.total} ta terildi${s.driving ? ' · mashinadan tushing' : ''}`;
    } else if (j.kind === 'melon') {
      text = j.stage === 'goto' ? '🍉 Qishloq dalasiga boring' : j.stage === 'collect' ? '🍉 Qovun-tarvuzni tering' : '🍉 Qishloq bozoriga olib boring';
      if (j.stage !== 'goto') sub = `${j.count}/${j.total} ta${j.stage === 'collect' && s.driving ? ' · mashinadan tushing' : ''}`;
    } else if (j.kind === 'fish') {
      text = j.stage === 'goto' ? "🎣 Plyajdagi pirs uchiga boring" : '🎣 Baliq ovi';
      if (j.caught) sub = `Tutildi: ${j.caught} ta`;
    } else if (j.kind === 'oshxona') text = j.stage === 'goto' ? '👨‍🍳 Sensey Oshxonaga boring' : '👨‍🍳 Sensey Oshxonada smena';
    return { kind: j.kind, stage: j.stage, text, sub, dist, angle: t ? arrowAngle(s, t.x, t.z) : 0, hideArrow: !!j.noRoute };
  }
}
