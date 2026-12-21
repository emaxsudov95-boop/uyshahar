// Metro: o'yinchi zinadan tushadi, yo'lakdan o'tadi, turniketda haq to'laydi, poyezd kutadi, vagonda o'tiradi yoki tik turadi.
// Poyezdlar jadvali soatga bog'langan (hamma o'yinchida bir xil): 10 ta poyezd halqa bo'ylab 5 bekatni aylanadi.
// Bekatlar orasida poyezd to'g'ri tunnelda yuradi: yarim yo'lda keyingi bekat o'qiga o'tadi — tunnel bir xil bo'lgani uchun sezilmaydi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addLamp, canvasMat } from './city.js';
import { STATIONS } from './layout.js';
import { matVariant, twin } from './materials.js';
import { Agent, Ride, toLocal, toWorld } from './cabin.js';
import { BED, GATE, H, HALF, INFO, P, SEG, Station, TRACK, U2, U3, common, picPlane, tunnelModel } from './metroStation.js';
import { FARES } from '../../../backend/game/rules.js';

const TRAINS = 10;
const DWELL = 17; // bekatda turish (s)
const OPEN1 = 0.5; // to'xtagandan keyin eshik ochila boshlaydi
const CLOSE1 = DWELL - 3.2; // eshik yopila boshlaydi
const VMAX = 16; // m/s (58 km/soat)
const ACC = 1.15;
const BRK = 1.2;
const FLOOR = 1.1; // vagon poli relsdan
const FY = P - FLOOR; // poyezd ramkasi sathi (rels usti)
const LC = 16.5; // vagon uzunligi
const CARS = [-LC, 0, LC];
const DOOR_Z = [-5.2, 0, 5.2];
const DW = 1.3;
const HW = 1.3; // salon yarim kengligi
const ss = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const mod = (a, n) => ((a % n) + n) % n;
const clock = (t) => (t < 4 ? 'kelyapti' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);

// ─────────── harakat jadvali ───────────
function leg(D) {
  const vm = Math.min(VMAX, Math.sqrt(D / (0.5 / ACC + 0.5 / BRK)));
  const t1 = vm / ACC,
    t3 = vm / BRK,
    s1 = (vm * t1) / 2,
    s3 = (vm * t3) / 2;
  const t2 = (D - s1 - s3) / vm;
  return { D, T: t1 + t2 + t3, vm, t1, t2, s1 };
}
function legAt(L, t, o) {
  if (t < L.t1) {
    o.v = ACC * t;
    o.s = (o.v * t) / 2;
    o.a = ACC;
  } else if (t < L.t1 + L.t2) {
    o.v = L.vm;
    o.s = L.s1 + L.vm * (t - L.t1);
    o.a = 0;
  } else {
    const r = Math.max(0, L.T - t);
    o.v = BRK * r;
    o.s = L.D - (o.v * r) / 2;
    o.a = -BRK;
  }
  return o;
}
// to'xtashlar: sharqqa 0…4, keyin g'arbga 4…0 (oxirida tunnelda orqaga qaytadi)
const STOPS = [...STATIONS.map((_, i) => ({ st: i, dir: 1 })), ...STATIONS.map((_, i) => ({ st: STATIONS.length - 1 - i, dir: -1 }))];
let LOOP = 0;
STOPS.forEach((q, k) => {
  const n = STOPS[(k + 1) % STOPS.length];
  q.next = n;
  q.turn = n.st === q.st;
  q.t0 = LOOP;
  q.leg = leg(q.turn ? 240 : Math.round(Math.abs(STATIONS[n.st].x - STATIONS[q.st].x) / SEG) * SEG);
  LOOP += DWELL + q.leg.T;
});
/** Poyezd qayerga ketyapti (tablo va e'lon) */
const towards = (st, dir) => (dir > 0 ? (st === STATIONS.length - 1 ? STATIONS[0].name : STATIONS[STATIONS.length - 1].name) : st === 0 ? STATIONS[STATIONS.length - 1].name : STATIONS[0].name);

// ─────────── salon rejasi (poyezd o'qi bo'ylab, uch vagon — ochiq o'tish) ───────────
const SEAT_H = 0.45;
const seats = [];
const solids = [];
const doors = [];
const stands = [];
for (const c of CARS) {
  for (const z of DOOR_Z) doors.push({ side: 1, z: c + z, w: DW });
  for (const [z1, z2] of [[-7.75, -6.15], [-4.25, -0.95], [0.95, 4.25], [6.15, 7.75]]) {
    const n = Math.round((z2 - z1) / 0.53);
    for (const s of [1, -1]) {
      for (let i = 0; i < n; i++) seats.push({ x: s * 1.06, z: c + z1 + ((i + 0.5) * (z2 - z1)) / n, ry: (-s * Math.PI) / 2, h: SEAT_H });
      solids.push({ x1: s > 0 ? 0.84 : -HW, x2: s > 0 ? HW : -0.84, z1: c + z1, z2: c + z2 });
    }
  }
  stands.push({ x: -0.5, z: c + 0.35, ry: 1.2 }, { x: -0.45, z: c - 5.5, ry: 1.9 });
}
for (const z of [-LC / 2, LC / 2]) for (const s of [1, -1]) solids.push({ x1: s > 0 ? 0.6 : -HW, x2: s > 0 ? HW : -0.6, z1: z - 0.32, z2: z + 0.32 });
const ZE = LC * 1.5 - 0.2; // haydovchi kabinasi devori
const SPEC = { floor: FLOOR, hw: HW, z1: -ZE, z2: ZE, aisle: 0, seats, solids, doors, roomy: true };

/** Bitta vagon (lokal: +z — oldinga, y = 0 — rels usti) */
function carModel() {
  const b = new Builder();
  const C = common();
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8ecef, metalness: 0.45, roughness: 0.3 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1f6fd0, metalness: 0.4, roughness: 0.3 });
  const inner = new THREE.MeshStandardMaterial({ color: 0xdfe3e4, roughness: 0.6, emissive: 0xfff2e0, emissiveIntensity: 0.16 });
  const floor = matVariant('rubber', 0x50565c, { roughness: 0.8, emissive: new THREE.Color(0x777777), emissiveIntensity: 0.1 });
  const cushion = matVariant('fabricBlue', 0x2463b0, { emissive: new THREE.Color(0x2463b0), emissiveIntensity: 0.18 });
  const shell = matVariant('cabinetWhite', 0xb9c0c6, { roughness: 0.45 });
  const rail = matVariant('steel', 0xe3c04a, { metalness: 0.4, roughness: 0.3 });
  const light = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e4, emissiveIntensity: 2.2 });
  light.userData.noCast = true;
  const W = 1.4,
    Z = LC / 2 - 0.12;
  const belt = 2.0,
    top = 2.92,
    roof = 3.3;
  const cuts = [[-Z, -5.2 - DW / 2], [-5.2 + DW / 2, -DW / 2], [DW / 2, 5.2 - DW / 2], [5.2 + DW / 2, Z]];
  const bx = (m, x1, x2, y1, y2, z1, z2) => b.box(m, x2 - x1, y2 - y1, z2 - z1, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  for (const s of [1, -1]) {
    const x = (a, c) => [Math.min(s * a, s * c), Math.max(s * a, s * c)];
    const [o1, o2] = x(W - 0.05, W),
      [i1, i2] = x(HW, HW + 0.03),
      [g1, g2] = x(W - 0.035, W - 0.02);
    bx(paint, o1, o2, 0.35, FLOOR, -Z, Z); // etak
    bx(blue, ...x(W - 0.045, W + 0.004), 0.78, 0.92, -Z, Z);
    for (const [z1, z2] of cuts) {
      bx(paint, o1, o2, FLOOR, belt, z1, z2);
      bx(blue, ...x(W - 0.045, W + 0.004), 1.72, 1.84, z1, z2);
      bx(inner, i1, i2, FLOOR, belt, z1, z2);
      bx(C.glass, g1, g2, belt, top, z1 + 0.08, z2 - 0.08);
      for (const z of [z1 + 0.05, z2 - 0.05]) bx(C.black, ...x(HW + 0.01, W - 0.005), belt, top, z - 0.05, z + 0.05);
      if (z2 - z1 > 3) bx(C.black, ...x(HW + 0.01, W - 0.005), belt, top, (z1 + z2) / 2 - 0.05, (z1 + z2) / 2 + 0.05);
    }
    bx(paint, o1, o2, top, roof, -Z, Z);
    bx(inner, i1, i2, top, 3.06, -Z, Z);
    bx(C.black, ...x(W - 0.03, W + 0.006), top, top + 0.05, -Z, Z);
    for (const z of DOOR_Z) {
      bx(C.black, ...x(HW - 0.005, W + 0.004), top, top + 0.2, z - DW / 2 - 0.06, z + DW / 2 + 0.06); // eshik ustidagi quti
      bx(rail, ...x(HW - 0.06, HW), FLOOR, FLOOR + 0.012, z - DW / 2, z + DW / 2);
      b.add(picPlane(1.16, 0.29, [0, 0, 1024, 256], INFO.w, INFO.h), C.info, { x: s * (HW - 0.012), y: top + 0.17, z, ry: (-s * Math.PI) / 2 });
      for (const e of [-1, 1]) {
        b.cyl(rail, 0.019, 0.019, 1.96, s * 0.86, FLOOR + 0.98, z + e * (DW / 2 + 0.24), 8); // eshik yonidagi tutqich
        bx(C.glass, ...x(0.86, HW), FLOOR + 0.5, FLOOR + 1.55, z + e * (DW / 2 + 0.24) - 0.008, z + e * (DW / 2 + 0.24) + 0.008);
      }
    }
    // yon shift: chiroq chizig'i
    bx(inner, ...x(0.94, HW + 0.02), 3.1, 3.26, -Z, Z);
    bx(light, ...x(0.62, 0.8), 3.2, 3.23, -Z + 0.3, Z - 0.3);
    // bo'ylama tutqich va osma halqalar
    b.cyl(rail, 0.017, 0.017, 2 * Z - 1, s * 0.6, 3.02, 0, 8, { rx: Math.PI / 2 });
    for (let z = -7.4; z <= 7.4; z += 0.74) {
      b.box(C.black, 0.02, 0.17, 0.012, s * 0.6, 2.92, z);
      b.add(new THREE.TorusGeometry(0.046, 0.009, 5, 10), rail, { x: s * 0.6, y: 2.79, z, ry: Math.PI / 2 });
    }
    // gorizontal aravacha va osti
    for (const z of [-5.6, 5.6]) {
      bx(C.black, ...x(0.62, 0.98), 0.12, 0.5, z - 1.3, z + 1.3);
      for (const e of [-0.95, 0.95]) b.cyl(C.black, 0.42, 0.42, 0.12, s * 0.76, 0.42, z + e, 18, { rz: Math.PI / 2 });
    }
  }
  for (const s of seats) {
    if (Math.abs(s.z) > LC / 2) continue; // faqat o'rta vagonning o'rindiqlari — model hamma vagonda bir xil
    const q = Math.sign(s.x);
    b.rbox(cushion, 0.4, 0.07, 0.47, 0.025, s.x, FLOOR + SEAT_H - 0.035, s.z);
    b.rbox(cushion, 0.06, 0.44, 0.47, 0.025, q * 1.255, FLOOR + SEAT_H + 0.27, s.z);
  }
  for (const [z1, z2] of [[-7.75, -6.15], [-4.25, -0.95], [0.95, 4.25], [6.15, 7.75]])
    for (const s of [1, -1]) bx(shell, s > 0 ? 0.9 : -HW, s > 0 ? HW : -0.9, FLOOR, FLOOR + SEAT_H - 0.07, z1, z2);
  bx(floor, -HW - 0.02, HW + 0.02, FLOOR - 0.07, FLOOR, -LC / 2, LC / 2);
  bx(C.black, -1.3, 1.3, 0.5, FLOOR - 0.07, -Z, Z);
  bx(inner, -0.96, 0.96, 3.22, 3.26, -Z, Z);
  for (const z of DOOR_Z) b.cyl(rail, 0.02, 0.02, 3.22 - FLOOR, 0, (3.22 + FLOOR) / 2, z, 8); // vestibyul ustuni
  // tom (yumaloq)
  const pts = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI - (i * Math.PI) / 8;
    return [Math.cos(a) * W, roof - 0.02 + Math.sin(a) * 0.3];
  });
  const g = new THREE.BufferGeometry();
  const pos = [],
    idx = [];
  pts.forEach(([x, y], i) => {
    pos.push(x, y, -Z, x, y, Z);
    if (i) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, paint);
  // vagonlararo o'tish joyi
  for (const z of [-LC / 2, LC / 2]) {
    for (const s of [1, -1]) {
      bx(inner, s > 0 ? 0.66 : -HW, s > 0 ? HW : -0.66, FLOOR, 3.24, z - 0.16, z + 0.16);
      bx(C.black, s > 0 ? 0.64 : -0.68, s > 0 ? 0.68 : -0.64, FLOOR, 3.1, z - 0.18, z + 0.18);
      bx(C.black, s > 0 ? 1.22 : -1.3, s > 0 ? 1.3 : -1.22, 0.6, roof, z - 0.2, z + 0.2);
    }
    bx(inner, -HW, HW, 3.08, 3.26, z - 0.16, z + 0.16);
    bx(C.black, -1.2, 1.2, roof - 0.05, roof + 0.12, z - 0.2, z + 0.2);
  }
  return b.build({ name: 'metro-car' });
}

/** Poyezd uchi: haydovchi kabinasi (front — oq, orqada — qizil chiroqlar) */
function capModel(front) {
  const b = new Builder();
  const C = common();
  const paint = new THREE.MeshStandardMaterial({ color: 0x1f6fd0, metalness: 0.4, roughness: 0.28 });
  const lamp = new THREE.MeshStandardMaterial(front ? { color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 7 } : { color: 0x700000, emissive: 0xff1c10, emissiveIntensity: 4 });
  const inner = new THREE.MeshStandardMaterial({ color: 0xc9ced2, roughness: 0.6, emissive: 0xfff2e0, emissiveIntensity: 0.14 });
  // salon bilan kabina orasidagi devor
  b.box(inner, 2.6, 2.16, 0.06, 0, FLOOR + 1.08, -0.16);
  b.box(C.black, 0.8, 1.95, 0.02, 0, FLOOR + 0.98, -0.2);
  b.box('blackGlass', 0.5, 0.6, 0.02, 0, FLOOR + 1.5, -0.215);
  b.add(picPlane(1.7, 0.42, [0, 256, 780, 192], INFO.w, INFO.h), C.info, { x: 0, y: FLOOR + 2.02, z: -0.23, ry: Math.PI });
  // burun
  b.rbox(paint, 2.8, 1.55, 1.15, 0.22, 0, 1.15, 0.5);
  b.rbox(paint, 2.8, 0.5, 1.0, 0.2, 0, 3.3, 0.36);
  b.rbox('blackGlass', 2.66, 1.24, 1.02, 0.16, 0, 2.5, 0.44);
  b.rbox(C.black, 2.5, 0.34, 1.2, 0.1, 0, 0.42, 0.46);
  for (const s of [1, -1]) b.rbox(lamp, 0.46, 0.14, 0.08, 0.03, s * 0.96, 1.5, 1.06);
  b.add(picPlane(1.3, 0.32, [0, 256, 780, 192], INFO.w, INFO.h), C.info, { x: 0, y: 2.86, z: 0.965 });
  b.add(picPlane(0.4, 0.38, [10, 258, 200, 188], INFO.w, INFO.h), C.info, { x: 0, y: 1.3, z: 1.085 });
  return b.build({ name: 'metro-cap' });
}

/** Vagon eshigining bir tabaqasi */
function leafModel() {
  const b = new Builder();
  const C = common();
  const paint = new THREE.MeshStandardMaterial({ color: 0x1f6fd0, metalness: 0.4, roughness: 0.3 });
  const w = DW / 2 - 0.008,
    h = 1.86;
  b.box(paint, 0.035, 0.86, w, 0, 0.43, 0);
  b.box(paint, 0.035, 0.16, w, 0, h - 0.08, 0);
  for (const e of [-1, 1]) b.box(paint, 0.035, h, 0.08, 0, h / 2, e * (w / 2 - 0.04));
  b.box(C.glass, 0.012, h - 1.0, w - 0.14, 0, 0.86 + (h - 1.0) / 2, 0);
  b.box(C.black, 0.04, h, 0.016, 0, h / 2, w / 2);
  b.box(C.black, 0.04, h, 0.016, 0, h / 2, -w / 2);
  return b.build({ name: 'metro-leaf' });
}

// ─────────── ovoz ───────────
class MetroSound {
  constructor(a) {
    this.a = a;
    const ac = (this.ac = a.ac);
    const noise = (type, f, q) => {
      const s = ac.createBufferSource();
      s.buffer = a.noise;
      s.loop = true;
      const fl = ac.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = ac.createGain();
      g.gain.value = 0;
      s.connect(fl).connect(g).connect(a.master);
      s.start(0, Math.random());
      return { fl, g };
    };
    this.low = noise('lowpass', 150, 0.4); // g'ildirak gumburlashi
    this.air = noise('bandpass', 800, 0.7); // tunnel shamoli
    this.o = ac.createOscillator();
    this.o.type = 'sawtooth';
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 620;
    this.og = ac.createGain();
    this.og.gain.value = 0;
    this.o.connect(f).connect(this.og).connect(a.master);
    this.o.start();
    this.s = 0;
  }
  /** v — tezlik, g — eshitilish kuchi (0…1), inside — vagon ichida */
  set(v, g, inside, acc, dt) {
    const t = this.ac.currentTime,
      k = v / VMAX;
    const to = (p, x) => p.setTargetAtTime(x, t, 0.12);
    to(this.low.g.gain, g * (0.08 + k * 1.15) * (k > 0.01 ? 1 : 0));
    to(this.low.fl.frequency, 90 + k * (inside ? 170 : 330));
    to(this.air.g.gain, g * k * k * (inside ? 0.16 : 0.3));
    to(this.air.fl.frequency, 420 + k * 900);
    to(this.og.gain, g * (k > 0.01 ? 0.012 + 0.022 * Math.min(1, Math.abs(acc)) : 0));
    to(this.o.frequency, 58 + v * 27);
    // rels ulanishlari: "taq-taq"
    this.s += v * dt;
    if (g > 0.05 && this.s > 12.5) {
      this.s %= 12.5;
      for (const d of [0, Math.min(0.3, 2.2 / Math.max(v, 1))]) this._clack(t + d, g * (inside ? 0.5 : 0.4) * Math.min(1, k * 1.6));
    }
  }
  _clack(t, vol) {
    const ac = this.ac;
    const n = ac.createBufferSource();
    n.buffer = this.a.noise;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    n.connect(f).connect(g).connect(this.a.master);
    n.start(t, Math.random());
    n.stop(t + 0.13);
  }
  mute() {
    for (const g of [this.low.g, this.air.g, this.og]) g.gain.setTargetAtTime(0, this.ac.currentTime, 0.1);
  }
}

// ─────────── poyezd ───────────
class Train {
  constructor(metro, i) {
    this.metro = metro;
    this.type = 'metro';
    this.off = (LOOP * i) / TRAINS;
    this.spec = SPEC;
    this.side = 1; // platforma doim chap tomonda (orol platforma)
    this.f = { x: 0, y: FY, z: 0, ry: 0 };
    this.open = 0;
    this.speed = 0;
    this.acc = 0;
    this.taken = new Set();
    this.phase = 'run';
    this.ground = (x, z) => this.station.floor(x, z);
  }
  get crowd() {
    return this.metro.world.crowd;
  }
  get station() {
    return this.metro.stations[this.fr];
  }
  /** Keyingi (yoki hozirgi) to'xtash bekati */
  stopName() {
    return STATIONS[(this.phase === 'stand' ? this.q : this.q.next).st].name;
  }
  status() {
    return this.phase === 'stand' ? `🚇 ${this.stopName()} bekati${this.open > 0.6 ? ' · eshiklar ochiq' : ''}` : `🚇 Keyingi bekat: ${this.stopName()}`;
  }
  area() {
    return `Metro · ${this.phase === 'run' ? 'keyingi' : 'bekat'}: ${this.stopName()}`;
  }
  lights() {
    const L = this.metro._lit;
    const z = this.rider ? this.rider.local.z : 0;
    [-4.2, 0, 4.2].forEach((d, i) => {
      const w = toWorld(this.f, 0, Math.max(-22, Math.min(22, z + d)));
      L.spots[i].set(w.x, P + 1.9, w.z);
    });
    L.power = 1.15;
    L.dist = 7.5;
    L.ambient = 0.42;
    return L;
  }
  onLeft() {}

  update(t) {
    const o = this._o || (this._o = { s: 0, v: 0, a: 0 });
    const x = mod(t - this.off, LOOP);
    let k = STOPS.length - 1;
    while (STOPS[k].t0 > x) k--;
    const q = STOPS[k];
    const e = x - q.t0;
    const was = this.phase,
      wq = this.q;
    this.q = q;
    this.k = k;
    if (e < DWELL) {
      this.phase = 'stand';
      this.t = e;
      this.open = e < CLOSE1 ? ss((e - OPEN1) / 1.1) : 1 - ss((e - CLOSE1) / 1.1);
      this.fr = q.st;
      o.s = o.v = o.a = 0;
      this._pos(q.st, 0, q.dir);
    } else {
      this.phase = 'run';
      this.t = e - DWELL;
      this.open = 0;
      legAt(q.leg, this.t, o);
      // birinchi yarmi — jo'nagan bekat o'qida, ikkinchisi — keyingi bekat o'qida
      if (o.s < q.leg.D / 2) this._pos(q.st, o.s * q.dir, q.dir);
      else this._pos(q.next.st, -(q.leg.D - o.s) * q.next.dir, q.next.dir);
    }
    this.speed = o.v;
    this.acc = o.a;
    this.s = o.s;
    this.changed = was !== this.phase || wq !== q;
  }
  _pos(st, dx, dir) {
    const S = STATIONS[st];
    this.fr = st;
    this.dir = dir;
    this.f.x = S.x + dx;
    this.f.z = S.z + dir * TRACK;
    this.f.ry = (dir * Math.PI) / 2;
  }
  /** Bekat o'rtasidan qancha uzoqda (shu bekat ramkasida) */
  get away() {
    return Math.abs(this.f.x - STATIONS[this.fr].x);
  }
}

// ─────────── metro ───────────
export class Metro {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'metro';
    this.boxes = [];
    this.stations = STATIONS.map((s, i) => new Station(s, i));
    const b = new Builder();
    for (const s of this.stations) s.surface(b, this.boxes, addLamp);
    this.group.add(b.build({ name: 'metro-surface', chunk: 60 }));
    this.trains = Array.from({ length: TRAINS }, (_, i) => new Train(this, i));
    this._lit = { spots: [0, 1, 2].map(() => new THREE.Vector3()), power: 0, dist: 10, ambient: 0 };
    this.under = false;
    this.deep = false;
    this.k = 0;
    this.cur = this.stations[3];
    this.time = null;
    this.live = true; // jadval haqiqiy soatga bog'langan (sinovda o'chiriladi)
    this._q = [];
    this._pt = 0;
    this._bt = 0;
    // zinadan ko'rinadigan "osmon" — chuqurda shahar chizilmaydi, o'rniga yorug' quti
    this.sky = new THREE.Mesh(new THREE.BoxGeometry(20, 7, 12), new THREE.MeshBasicMaterial({ color: 0xcfe3f5, side: THREE.BackSide, fog: false }));
    this.sky.visible = false;
    this.group.add(this.sky);
  }

  now() {
    return (performance.timeOrigin + performance.now()) / 1000;
  }

  // ─────────── ko'chadagi va yer ostidagi sath, to'siqlar ───────────
  floorAt(x, z) {
    if (this.under) return this.cur.floor(x, z);
    for (const s of this.stations) {
      const h = s.s.hole;
      if (x > h.x1 && x < h.x2 && z > h.z1 && z < h.z2) return s.level(s.rects[s.rects.length - 1], s.u(x));
    }
    return null;
  }
  solid(x, z, r) {
    return this.cur.solid(x, z, r);
  }
  /** Piyodalar (NPC) zina panjarasini aylanib o'tadi */
  steer(p) {
    for (const s of this.stations) {
      const h = s.s.hole;
      const cx = (h.x1 + h.x2) / 2,
        cz = (h.z1 + h.z2) / 2;
      const dx = p.x - cx,
        dz = p.z - cz;
      if (Math.abs(dx) > 6.6 || Math.abs(dz) > 2.6) continue;
      p.z = cz + Math.sign(dz || 1) * 2.6;
      return;
    }
  }

  region(pos) {
    return this.cur.rectAt(this.cur.u(pos.x), this.cur.v(pos.z), 0.05)?.k || null;
  }
  areaName(pos) {
    if (!this.under) return null;
    const k = this.region(pos);
    return `${this.cur.name} metro bekati${k === 'platform' ? ' · platforma' : k === 'hall' ? ' · chipta zali' : ''}`;
  }

  // ─────────── o'yinchi ───────────
  _eta(st, dir) {
    const k = STOPS.findIndex((q) => q.st === st && q.dir === dir);
    let best = 1e9;
    for (const T of this.trains) {
      if (T.k === k && T.phase === 'stand' && T.t < CLOSE1 - 1) return 0;
      best = Math.min(best, mod(STOPS[k].t0 - mod(this.time - T.off, LOOP), LOOP));
    }
    return best;
  }

  prompt(pos) {
    this._door = this._gate = null;
    const st = this.world.street;
    if (!this.under) {
      for (const s of this.stations) {
        const d = s.s.door;
        if (Math.hypot(d.x - pos.x, d.z - pos.z) < 3.4) return `🚇 ${s.name} metro bekati · zinadan pastga tushing`;
      }
      return null;
    }
    const S = this.cur,
      u = S.u(pos.x),
      v = S.v(pos.z);
    const r = S.rectAt(u, v, 0.05)?.k;
    if (this.paying) return "To'lov…";
    if (r === 'platform') {
      for (const T of this.trains) {
        if (T.phase !== 'stand' || T.fr !== S.i || T.open < 0.85 || T.t > CLOSE1 - 0.2) continue;
        const L = toLocal(T.f, pos.x, pos.z, (this._tl ||= {}));
        for (const d of doors)
          if (Math.abs(L.z - d.z) < 1.7 && L.x < 3.6 && L.x > 0) {
            this._door = { T, d };
            // ochiq eshikka qarab yursa — o'zi kiradi
            if (st._moving && Math.abs(L.z - d.z) < 0.5 && L.x < 2.02 && (Math.cos(st.yaw) * Math.sign(pos.z - T.f.z) > 0.6)) {
              this.interact();
              return null;
            }
            return `E — vagonga chiqish · ${towards(S.i, T.dir)} tomon`;
          }
      }
      const east = this._eta(S.i, 1),
        west = this._eta(S.i, -1);
      const near = v * S.h > 0 ? [1, east] : [-1, west];
      if (Math.abs(v) > 2.6) return `🚇 ${towards(S.i, near[0])} tomon: ${near[1] < 1 ? 'bekatda — ochiq eshikka boring' : clock(near[1])}`;
      return null;
    }
    if (r === 'hall' && u > GATE && u < GATE + 3.2 && Math.abs(v) < 3.2) {
      const g = S.gates.reduce((a, q) => (Math.abs(q.v - v) < Math.abs(a.v - v) ? q : a));
      if (S.gates.some((q) => q.open > 0.3 && Math.abs(q.v - v) < 1)) return "Turniketdan o'ting — pastda platforma";
      this._gate = g;
      return `E — turniket: yo'l haqi $${FARES.metro}`;
    }
    return null;
  }

  interact() {
    if (!this.under || this.paying) return false;
    const st = this.world.street;
    if (this._door) {
      const { T, d } = this._door;
      if (T.open < 0.85) return false;
      st.ride = new Ride(st, T, d);
      st.prompt = null;
      this._door = null;
      st.emit();
      return true;
    }
    if (this._gate) {
      const g = this._gate;
      this.paying = true;
      Promise.resolve(this.world.hooks.onFare?.('metro') ?? true)
        .then((ok) => {
          if (!ok || !this.under) return;
          st.audio?.scanBeep();
          g.until = this.time + 9;
        })
        .catch(() => {})
        .finally(() => (this.paying = false));
      return true;
    }
    return false;
  }

  // ─────────── har kadr ───────────
  /** Poyezdlar harakati va o'yinchining yer ostidagi holati (street.updateRide dan oldin) */
  update(dt) {
    const st = this.world.street;
    const now = this.now();
    if (this.time === null) this.time = now;
    this.time += dt;
    const d = now - this.time;
    if (this.live) this.time += Math.abs(d) > 1.5 ? d : d * Math.min(1, dt * 0.5);
    for (const T of this.trains) T.update(this.time);

    const ridden = st.ride?.V.type === 'metro' ? st.ride.V : null;
    this.ridden = ridden;
    const y = st.pos.y;
    if (!st.active || st.driving || (st.ride && !ridden)) this.under = false;
    else if (ridden) {
      this.under = true;
      if (this.cur.i !== ridden.fr) {
        this.cur = this.stations[ridden.fr];
        this.fresh = true;
      }
    } else if (y < -1 && !this.under && !(st.swimming || st.waterDepth?.(st.pos.x, st.pos.z) > 0)) {
      // (plyajda suvga tushgan yoki suzayotgan odam ham yer sathidan past — u metroda emas)
      this.under = true;
      this.cur = this.stations.reduce((a, s) => (Math.hypot(s.s.door.x - st.pos.x, s.s.door.z - st.pos.z) < Math.hypot(a.s.door.x - st.pos.x, a.s.door.z - st.pos.z) ? s : a));
      this.fresh = true;
    } else if (y > -0.85) this.under = false;

    // chuqurlik: 0 — ko'cha, 1 — yo'lak; deep — osmon ko'rinmaydigan joy (shahar chizilmaydi)
    this.k = this.under ? (ridden ? 1 : ss((-y - 0.8) / 3.2)) : 0;
    const S = this.cur;
    let deep = false;
    if (this.under) {
      const r = ridden ? 'platform' : this.region(st.pos);
      const u = S.u(st.pos.x),
        v = S.v(st.pos.z);
      deep = r === 'platform' || r === 'shaft' || (r === 'hall' && (S.side !== 0 || u < U3 - 1)) || (r === 'leg1' && Math.abs(v) < Math.abs(S.mv) - 3.2);
    }
    if (deep !== this.deep) {
      this.deep = deep;
      this.world.onDeep?.(deep);
    }
    // yaqin bekatlar oldindan quriladi (zinaga yaqinlashganda), qolganlari — bo'sh vaqtda
    if (st.active) {
      for (const s of this.stations) if (!s.group && Math.hypot(s.s.door.x - st.pos.x, s.s.door.z - st.pos.z) < 70) this._make(s);
      if (ridden) this._make(this.stations[ridden.q.next.st]);
    }
    for (const s of this.stations) if (s.group) s.group.visible = this.under ? s === S : !st.driving && Math.hypot(s.s.door.x - st.pos.x, s.s.door.z - st.pos.z) < 30 && st.active;
    this._gates(dt, st);
    this._announce();
    this._sound(dt, st);
  }

  _make(s) {
    if (s.group) return;
    this.group.add(s.build());
    if (!this.cars) this._models();
  }

  /** Turniket tabaqalari: to'lagan o'yinchiga va ichkaridan chiqayotganlarga ochiladi */
  _gates(dt, st) {
    if (!this.under) return;
    const S = this.cur;
    const u = S.u(st.pos.x),
      v = S.v(st.pos.z);
    for (const g of S.gates) {
      let on = this.time < g.until;
      if (on && u < GATE - 0.75 && Math.abs(v - g.v) < 0.7) g.until = this.time + 0.4; // o'tib bo'ldi
      if (!st.ride && u < GATE + 0.8 && u > GATE - 1.7 && Math.abs(v - g.v) < 0.75 && (u < GATE - 0.3 || g.open > 0.3)) on = true;
      if (!on) for (const a of this.world.crowd.list) if (a.m && a.state !== 'free' && Math.abs(S.u(a.pos.x) - GATE) < 1.3 && Math.abs(S.v(a.pos.z) - g.v) < 0.6) on = true;
      g.open = Math.max(0, Math.min(1, g.open + (on ? dt : -dt) / 0.28));
    }
  }

  /** Vagondagi e'lonlar va eshik ovozi */
  _announce() {
    const w = this.world,
      st = w.street;
    if (!this.under) return;
    for (const T of this.trains) {
      const mine = T === this.ridden;
      if (T.phase !== 'stand' || T.fr !== this.cur.i) {
        if (mine && T.phase === 'run' && T.said !== `n${T.k}` && T.t > 1.6) {
          T.said = `n${T.k}`;
          st.audio?.chime();
          w.announce('Metro', T.q.turn ? `Poyezd orqaga qaytadi. Keyingi bekat — ${T.stopName()}, ${towards(T.q.next.st, T.q.next.dir)} tomon.` : `Keyingi bekat — ${T.stopName()}.`);
        }
        continue;
      }
      const near = mine ? 1 : Math.max(0, 1 - Math.abs(T.f.x - st.pos.x) / 45) * (this.deep ? 1 : 0.3);
      const step = (key, from, fn) => {
        const id = key + T.k;
        if (T.t >= from && T.t < from + 1.5 && T['_' + key] !== id) {
          T['_' + key] = id;
          fn();
        }
      };
      step('open', OPEN1, () => {
        st.audio?.pneumo(true, 0.5 * near);
        if (mine) w.announce('Metro', `${T.stopName()} bekati.${T.q.next.st === T.q.st ? ' Oxirgi bekat.' : ''}`, 3.5);
      });
      step('warn', CLOSE1 - 2.6, () => {
        if (near > 0.1) st.audio?.chime();
        if (mine || near > 0.6) w.announce('Metro', `Ehtiyot bo'ling, eshiklar yopiladi! ${T.q.turn ? '' : `Keyingi bekat — ${STATIONS[T.q.next.st].name}.`}`, 3.5);
      });
      step('shut', CLOSE1, () => st.audio?.pneumo(false, 0.5 * near));
    }
  }

  _sound(dt, st) {
    const a = st.audio;
    if (!a) return;
    if (!this.under || !a.active) return void this.snd?.mute();
    try {
      this.snd ||= new MetroSound(a);
    } catch {
      return;
    }
    let best = null,
      g = 0;
    if (this.ridden) [best, g] = [this.ridden, 0.85];
    else
      for (const T of this.trains) {
        if (T.fr !== this.cur.i) continue;
        const dd = Math.max(0, Math.hypot(T.f.x - st.pos.x, T.f.z - st.pos.z, st.pos.y - P) - 18);
        const q = (this.deep ? 1 : 0.35) / (1 + (dd / 16) ** 1.6);
        if (q > g) [best, g] = [T, q];
      }
    if (best) this.snd.set(best.speed, g, best === this.ridden, best.acc, dt);
    else this.snd.mute();
  }

  // ─────────── chizish ───────────
  _models() {
    const inst = (src, n) =>
      src.children.map((m) => {
        const im = new THREE.InstancedMesh(m.geometry, twin(m.material), n);
        im.frustumCulled = false;
        im.count = 0;
        im.visible = false;
        im.castShadow = m.castShadow;
        im.receiveShadow = m.receiveShadow;
        im.renderOrder = m.material.transparent ? 2 : 0;
        this.group.add(im);
        return im;
      });
    this.cars = inst(carModel(), 9);
    this.leaves = inst(leafModel(), 3 * 36);
    this.heads = inst(capModel(true), 3);
    this.tails = inst(capModel(false), 3);
    this.tubes = inst(tunnelModel(), 72);
    for (const im of this.tubes) im.castShadow = false;
    // turniket tabaqalari
    const b = new Builder();
    const red = new THREE.MeshStandardMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.55, roughness: 0.1, emissive: 0xff2a1a, emissiveIntensity: 0.25 });
    b.rbox(red, 0.02, 0.62, 0.46, 0.009, 0, 0, 0);
    this.flaps = inst(b.build({ name: 'metro-flap' }), 8);
    // elektron tablo: platformaning ikki tomonida
    this._cv = document.createElement('canvas');
    this._cv.width = 1024;
    this._cv.height = 256;
    this.tex = new THREE.CanvasTexture(this._cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, color: 0xdddddd });
    this.boards = new THREE.Group();
    for (const u of [-3, 21])
      for (const q of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 0.08), common().black);
        p.position.set(u, P + 2.9, q * 3.95);
        this.boards.add(p);
        for (const e of [-1, 1]) {
          const geo = picPlane(2.4, 0.3, [0, q > 0 ? 0 : 128, 1024, 128], 1024, 256);
          const m = new THREE.Mesh(geo, bm);
          m.position.set(u, P + 2.9, q * 3.95 + e * 0.042);
          if (e < 0) m.rotation.y = Math.PI;
          this.boards.add(m);
        }
      }
    this.group.add(this.boards);
  }

  _flush(list, n) {
    for (const im of list) {
      im.visible = n > 0; // bo'sh ro'yxat ham chizish chaqiruvi — butunlay o'chadi
      if (!n && !im.count) continue;
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  }

  /** Kamera joylashgach: poyezdlar, tunnel bo'laklari, tablo, yo'lovchilar */
  late(dt, cam) {
    if (!this.cars) return;
    const on = this.under;
    this.boards.visible = on;
    if (!on) {
      if (this._drawn) {
        for (const l of [this.cars, this.leaves, this.heads, this.tails, this.tubes, this.flaps]) this._flush(l, 0);
        this._drawn = false;
        this.cashier?.free();
      }
      this.sky.visible = false;
      return;
    }
    this._drawn = true;
    const S = this.cur;
    const M = (this._m ||= new THREE.Matrix4()),
      T2 = (this._m2 ||= new THREE.Matrix4());
    // poyezdlar: faqat shu bekat o'qidagilari
    let n = 0;
    for (const T of this.trains) {
      T.shown = T === this.ridden || (T.fr === S.i && Math.abs(T.f.x - cam.x) < 150 && this.deep);
      if (!T.shown || n >= 3) continue;
      M.makeRotationY(T.f.ry).setPosition(T.f.x, T.f.y, T.f.z);
      CARS.forEach((z, i) => {
        T2.makeTranslation(0, 0, z).premultiply(M);
        for (const im of this.cars) im.setMatrixAt(n * 3 + i, T2);
      });
      T2.makeTranslation(0, 0, LC * 1.5).premultiply(M);
      for (const im of this.heads) im.setMatrixAt(n, T2);
      T2.makeRotationY(Math.PI).setPosition(0, 0, -LC * 1.5).premultiply(M);
      for (const im of this.tails) im.setMatrixAt(n, T2);
      let j = n * 36;
      for (const s of [1, -1])
        for (const d of doors) {
          const o = s > 0 ? T.open : 0;
          for (const e of [-1, 1]) {
            T2.makeTranslation(s * (HW + 0.045), FLOOR - 0.02, d.z + e * (DW / 4 + o * (DW / 2 - 0.05))).premultiply(M);
            for (const im of this.leaves) im.setMatrixAt(j, T2);
            j++;
          }
        }
      n++;
    }
    this._flush(this.cars, n * 3);
    this._flush(this.heads, n);
    this._flush(this.tails, n);
    this._flush(this.leaves, n * 36);
    // tunnel
    let m = 0;
    if (this.deep) {
      const dx = cam.x - S.s.x;
      const far = this.ridden && Math.abs(dx) > HALF + 34;
      for (const q of [1, -1]) {
        if (far && this.ridden.dir !== q) continue;
        for (const s of [1, -1])
          for (let k = 0; k < 40; k++) {
            const u = s * (HALF + SEG * (k + 0.5));
            if (Math.abs(u - dx) > 84 || m >= 72) continue;
            M.makeTranslation(S.s.x + u, 0, S.s.z + q * TRACK);
            for (const im of this.tubes) im.setMatrixAt(m, M);
            m++;
          }
      }
    }
    this._flush(this.tubes, m);
    // turniket tabaqalari
    if (!this.ridden) {
      S.gates.forEach((g, i) => {
        for (const e of [-1, 1]) {
          const w = S.toW(GATE, g.v + e * (0.28 + g.open * 0.4));
          M.makeTranslation(w.x, H + 0.62, w.z);
          for (const im of this.flaps) im.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), M);
        }
      });
      this._flush(this.flaps, 8);
    } else this._flush(this.flaps, 0);
    // tablo
    this.boards.position.set(S.s.x, 0, S.s.z);
    if ((this._bt -= dt) <= 0) {
      this._bt = 0.5;
      this._board(S);
    }
    // osmon o'rnidagi yorug' quti
    this.sky.visible = this.deep && !this.ridden;
    if (this.sky.visible) {
      const h = S.s.hole,
        nf = this.world.engine.nightFactor || 0;
      this.sky.position.set((h.x1 + h.x2) / 2 + S.s.mouth.dir * 4, 3.52 + S.s.top - 0.05, (h.z1 + h.z2) / 2);
      this.sky.material.color.setRGB(0.95 * (1 - nf) + 0.02, 1.1 * (1 - nf) + 0.03, 1.25 * (1 - nf) + 0.06);
    }
    this._staff(dt, cam);
    if ((this._pt -= dt) <= 0) {
      this._pt = 0.25;
      this._people();
    }
    for (let i = this._q.length - 1; i >= 0; i--) if (this.time >= this._q[i].t) this._q.splice(i, 1)[0].fn();
  }

  _board(S) {
    const e = this._eta(S.i, 1),
      w = this._eta(S.i, -1);
    const txt = (t) => (t < 1 ? 'bekatda' : clock(t));
    const key = `${S.i}|${txt(e)}|${txt(w)}`;
    if (key === this._bk) return;
    this._bk = key;
    const g = this._cv.getContext('2d');
    g.fillStyle = '#06080b';
    g.fillRect(0, 0, 1024, 256);
    g.textBaseline = 'middle';
    [[e, 1], [w, -1]].forEach(([t, dir], i) => {
      g.textAlign = 'left';
      g.fillStyle = '#ffb52e';
      g.font = '800 62px Manrope, "Segoe UI", Arial, sans-serif';
      g.fillText(`${towards(S.i, dir)} tomon`, 30, i * 128 + 68, 660);
      g.textAlign = 'right';
      g.fillStyle = t < 8 ? '#7dff9a' : '#ffb52e';
      g.fillText(txt(t), 996, i * 128 + 68, 300);
    });
    this.tex.needsUpdate = true;
  }

  /** Kassir */
  _staff(dt, cam) {
    if (!this.world.people.ready) return;
    this.cashier ||= new Agent(this.world, 4);
    const a = this.cashier;
    if (this.ridden || !this.deep) return void (a.state !== 'free' && a.free());
    const S = this.cur;
    if (a.V !== S.booth) a.put(S.booth, { x: 51.6, z: S.boothSide * 4.22, ry: S.boothSide > 0 ? Math.PI : 0, h: 0.5 });
    a.update(dt, cam);
  }

  // ─────────── yo'lovchilar ───────────
  _people() {
    const C = this.world.crowd,
      S = this.cur;
    if (!this.deep) return;
    const low = this.world.engine.lowPower;
    const mine = (a) => a.m && a.state !== 'free';
    // eskirganlar: boshqa bekatda qolgan yoki tunnelga ketgan poyezddagilar
    for (const a of C.list) {
      if (!mine(a)) {
        if (a.state !== 'free' && !a.m) a.free(); // avtobus yo'lovchilari
        continue;
      }
      const T = a.V instanceof Train ? a.V : null;
      if (T ? T !== this.ridden && (T.fr !== S.i || T.away > 95) : a.m !== S) {
        a.free();
        a.m = null;
      }
    }
    const list = C.list.filter(mine);
    // platformada kutayotganlar
    const wait = list.filter((a) => a.m === S && (a.state === 'wait' || a.state === 'come'));
    const want = low ? 2 : 5;
    const st = this.world.street;
    const hidden = this.ridden ? this.ridden.away > 62 : !['platform', 'shaft'].includes(this.region(st.pos));
    if (wait.length < want && (hidden || this.fresh || (!this.ridden && Math.random() < 0.25))) {
      const a = C.take();
      if (a) {
        a.m = S;
        this._toPlatform(a, S, wait, hidden || this.fresh);
      }
    } else this.fresh = false;
    // kelayotgan poyezdning yo'lovchilari (tunnelda, ko'rinmaydigan payti) va o'yinchi ketayotgan vagon
    for (const T of this.trains) {
      const go = T === this.ridden || (T.fr === S.i && T.phase === 'run' && T.s > T.q.leg.D / 2 && T.away > 55);
      if (!go) continue;
      const n = list.filter((a) => a.V === T).length;
      if (n >= (T === this.ridden ? (low ? 2 : 5) : low ? 1 : 3)) continue;
      if (T === this.ridden && T.phase === 'stand') continue;
      const a = C.take();
      if (!a) break;
      const c = T === this.ridden ? T.rider.local.z : 0;
      a.put(T, this._place(T, c, 9));
      a.m = S;
    }
    // eshik ochildi — odam almashinuvi
    for (const T of this.trains) {
      if (T.phase !== 'stand' || T.fr !== S.i) continue;
      if (T.open > 0.95 && T.t < 6 && T._ex !== T.k + '|' + S.i) {
        T._ex = T.k + '|' + S.i;
        this._exchange(T, S);
      } else if (T.t > CLOSE1 - 0.5) {
        T._ex = null;
        // ulgurmaganlar: tashqarida — platformada qoladi, ichkarida — tushmaydi
        for (const a of C.list) {
          if (a.V !== T || !a.path) continue;
          if (a.x > HW + 0.1) {
            const p = a.pos;
            a.wait(p.x, p.z, a.ry + T.f.ry, S.ground);
            a.m = S;
          } else if (a.state === 'out') {
            a.state = 'in';
            a.path = null;
            a.end = null;
            a.hold = 1;
          }
        }
      }
    }
  }

  /** Vagondan joy: ko'pincha o'rindiq, ba'zan tutqich yonida */
  _place(T, z, r) {
    if (Math.random() < 0.22) {
      const s = stands.filter((q) => Math.abs(q.z - z) < r && !this.world.crowd.list.some((a) => a.V === T && Math.hypot(a.x - q.x, a.z - q.z) < 0.6));
      if (s.length) return s[Math.floor(Math.random() * s.length)];
    }
    const L = seats.filter((s) => !T.taken.has(s) && Math.abs(s.z - z) < r && !(T.rider && Math.hypot(s.x - T.rider.local.x, s.z - T.rider.local.z) < 0.9));
    return L[Math.floor(Math.random() * L.length)] || stands[0];
  }

  _toPlatform(a, S, others, now) {
    const used = new Set(others.map((q) => q.spot));
    const i = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => !used.has(k))[0] ?? 0;
    a.spot = i;
    if (now && i % 4 === 1) {
      const s = S.bench.seats.filter((q) => !S.bench.taken.has(q));
      a.waitSeat(S.bench, s[(i * 5 + S.i) % s.length], S.ground);
      a.sd = a.x * 0 + (i % 2 ? 1 : -1);
      return;
    }
    const sd = i % 2 ? 1 : -1;
    const d = [-5.2, 0, 11.3, -11.3, 5.2, -16.5, 16.5, 0][i];
    const u = d + (i % 3 ? 1.05 : -1.05),
      v = sd * 4.45;
    a.sd = sd;
    const face = (sd * S.h > 0 ? 0 : Math.PI) + (i % 2 ? 0.25 : -0.2);
    if (now) {
      const w = S.toW(u, v);
      a.wait(w.x, w.z, face, S.ground);
    } else {
      const w = S.toW(U2 + 4, sd * 1.1);
      a.wait(w.x, w.z, (-S.h * Math.PI) / 2, S.ground);
      a.state = 'come';
      a.walk(S.pathDown(u, sd, v), () => {
        a.state = 'wait';
        a.face = face;
      });
    }
  }

  _exchange(T, S) {
    const C = this.world.crowd;
    const sd = T.dir * S.h; // platformaning qaysi tomoni (lokal)
    const inside = C.list.filter((a) => a.V === T && a.state === 'in' && !a.path);
    const off = inside.slice(0, inside.length > 3 ? 2 : inside.length > 0 ? 1 : 0);
    off.forEach((a, i) => {
      const d = doors.reduce((p, q) => (Math.abs(q.z - a.z) < Math.abs(p.z - a.z) ? q : p));
      this._q.push({
        t: this.time + i * 0.7,
        fn: () => {
          if (a.V !== T || a.state !== 'in' || T.open < 0.8) return;
          const w = toWorld(T.f, 0, d.z);
          a.alight(d, S.pathUp(S.u(w.x), sd));
          a.m = S;
        },
      });
    });
    const on = C.list.filter((a) => a.m === S && a.state === 'wait' && a.sd === sd);
    on.forEach((a, i) => {
      this._q.push({
        t: this.time + 1.6 + i * 0.6,
        fn: () => {
          if (a.state !== 'wait' || T.open < 0.8 || T.t > CLOSE1 - 4.5) return;
          const L = toLocal(T.f, a.pos.x, a.pos.z);
          const d = doors.reduce((p, q) => (Math.abs(q.z - L.z) < Math.abs(p.z - L.z) ? q : p));
          if (Math.abs(d.z - L.z) > 5) return;
          a.board(T, d, this._place(T, d.z, 4.6));
          a.spot = null;
        },
      });
    });
  }

  /** O'yinchiga eng yaqin uchta chiroq (world.js) */
  lights(pos) {
    if (!this.under || this.k < 0.35) return null;
    const L = this._lit,
      S = this.cur;
    const near = (this._nl ||= []);
    near.length = 0;
    for (const p of S.lamps) near.push({ p, d: Math.hypot(p.x - pos.x, (p.y - pos.y - 2) * 1.5, p.z - pos.z) });
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < 3; i++) L.spots[i].copy(near[i].p);
    const plat = this.region(pos) === 'platform';
    L.power = (plat ? 3.2 : 1.7) * this.k;
    L.dist = plat ? 13 : 8;
    L.ambient = 0.3 * this.k;
    return L;
  }
}
