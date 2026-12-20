// Shahar avtobuslari: bekatma-bekat yuradi, trotuarga yaqinlashib to'xtaydi, eshiklarini ochadi, odamlar chiqib-tushadi.
// O'yinchi bekatda kutadi, yo'l haqini to'laydi, ichida yuradi, o'tiradi yoki tik turadi va istagan bekatida tushadi.
// Yaqindagi avtobuslar — ichi ko'rinadigan batafsil model (InstancedMesh), uzoqdagilari — traffic.js dagi yengil model.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { canvasMat } from './city.js';
import { BUS_ROUTE, BUS_STOPS, surfaceY } from './layout.js';
import { matVariant, nightGlow, twin } from './materials.js';
import { loopPath, samplePath } from './traffic.js';
import { Agent, Crowd, Ride, toWorld } from './cabin.js';
import { FARES } from '../../../backend/game/rules.js';

const PER_ROUTE = 6; // har yo'nalishda nechta avtobus
const NEAR = 130; // m: shundan yaqin avtobus batafsil chiziladi
const MAXB = 4;
const STOP_Z = 2; // bekat belgisi avtobus markazidan shuncha oldinda (old va o'rta eshik orasida)
const PULL = 1.7; // bekatda trotuarga qancha yaqinlashadi
const HW = 1.18; // salon yarim kengligi
const DOORS = [
  { side: -1, z: 4.55, w: 1.2 },
  { side: -1, z: 0, w: 1.3 },
];
const ss = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// ─── salon rejasi ───
const SEAT_H = 0.46;
const seats = [];
const solids = [
  { x1: 0.12, x2: HW, z1: 3.65, z2: 5.6 }, // haydovchi kabinasi
  { x1: 0.72, x2: HW, z1: 2.35, z2: 3.55 }, // old g'ildiraklar ustidagi qutilar
  { x1: -HW, x2: -0.72, z1: 2.35, z2: 3.55 },
];
const row = (xs, z) => {
  for (const x of xs) seats.push({ x, z, ry: 0, h: SEAT_H });
  solids.push({ x1: Math.min(...xs) - 0.22, x2: Math.max(...xs) + 0.22, z1: z - 0.3, z2: z + 0.2 });
};
for (const z of [1.75, 0.95, -1.35, -2.15, -2.95, -3.75]) row([0.5, 0.95], z);
for (const z of [1.65, -1.55, -2.35, -3.15, -3.95]) row([-0.95], z);
row([-0.92, -0.46, 0, 0.46, 0.92], -4.95);
const SPEC = { floor: 0.36, hw: HW, z1: -5.3, z2: 5.5, aisle: -0.22, seats, solids, doors: DOORS };
const STANDS = [
  { x: 0.75, z: 0.05, ry: -Math.PI / 2 },
  { x: -0.25, z: 2.6, ry: 0.3 },
  { x: 0.8, z: -0.45, ry: -1.2 },
];

/** Ichki qismi ko'rinadigan avtobus geometriyasi (lokal: +z oldi, eshiklar −x tomonda, y = 0 — yo'l) */
function busModel(paint) {
  const b = new Builder();
  const dark = matVariant('frameBlack', 0x17191c, { roughness: 0.5, metalness: 0.2 });
  const inner = nightGlow(matVariant('cabinetWhite', 0xd3d6d8, { roughness: 0.7, emissive: new THREE.Color(0xfff0dc), emissiveIntensity: 0 }), 0.34);
  const floor = nightGlow(matVariant('rubber', 0x3a3e44, { roughness: 0.85, emissive: new THREE.Color(0x8a8478), emissiveIntensity: 0 }), 0.12);
  const cushion = nightGlow(matVariant('fabricBlue', 0x2c5a94, { emissive: new THREE.Color(0x2c5a94), emissiveIntensity: 0 }), 0.25);
  const shell = matVariant('cabinetDark', 0x3b4046, { roughness: 0.55 });
  const rail = matVariant('steel', 0xf0b21a, { metalness: 0.35, roughness: 0.35 });
  const glass = matVariant('glassInterior', 0x9fb4bc, { opacity: 0.24, side: THREE.DoubleSide });
  const strip = nightGlow(matVariant('trimWhite', 0xffffff, { emissive: new THREE.Color(0xfff2dc), emissiveIntensity: 0.5 }), 2.4, 0.5);
  const W = 1.25,
    Z = 5.75;
  const belt = 1.18,
    top = 2.46;

  // ── yon devorlar: g'ildirak arkalari va eshiklar orasidagi bo'laklar ──
  const side = (s, z1, z2, y1, y2) => {
    b.box(paint, 0.05, y2 - y1, z2 - z1, s * (W - 0.025), (y1 + y2) / 2, (z1 + z2) / 2);
    const yi = Math.max(y1, SPEC.floor);
    if (y2 > yi) b.box(inner, 0.03, y2 - yi, z2 - z1, s * (W - 0.066), (yi + y2) / 2, (z1 + z2) / 2);
  };
  const cutsL = [[-Z, -3.55], [-2.35, 2.35], [3.55, Z]];
  const cutsR = [[-Z, -3.55], [-2.35, -0.68], [0.68, 2.35], [3.55, 3.92], [5.18, Z]];
  for (const [z1, z2] of cutsL) side(1, z1, z2, 0.28, belt);
  for (const [z1, z2] of cutsR) side(-1, z1, z2, 0.28, belt);
  for (const s of [1, -1])
    for (const z of [2.95, -2.95]) {
      side(s, z - 0.6, z + 0.6, 1.02, belt);
      b.add(new THREE.RingGeometry(0.54, 0.64, 20, 1, 0, Math.PI), dark, { x: s * (W + 0.004), y: 0.48, z, ry: (s * Math.PI) / 2 });
      for (const q of [-1, 1]) b.box(paint, 0.05, 0.5, 0.06, s * (W - 0.025), 0.77, z + q * 0.6);
      // ichkaridagi g'ildirak qutisi
      b.box(inner, 0.3, 0.62, 1.16, s * (HW - 0.31), SPEC.floor + 0.31, z);
      b.box(inner, 0.46, 0.03, 1.2, s * (HW - 0.23), SPEC.floor + 0.635, z);
      b.box(dark, 0.02, 0.86, 1.22, s * (HW - 0.14), 0.56, z); // g'ildirak orqasi qorong'i
      for (const q of [-1, 1]) b.box(dark, 0.2, 0.86, 0.02, s * (HW - 0.05), 0.56, z + q * 0.6);
    }
  // oyna usti bo'yog'i va ichki qoplama
  for (const s of [1, -1]) {
    b.box(paint, 0.05, 0.46, 2 * Z, s * (W - 0.025), top + 0.23, 0);
    b.box(inner, 0.03, 0.3, 2 * Z - 0.1, s * (W - 0.066), top + 0.02, 0);
    b.box(dark, 0.02, 0.1, 2 * Z - 0.04, s * (W + 0.002), 0.33, 0); // ostona
  }
  // oynalar va ustunlar
  const posts = (s) => (s > 0 ? [-5.6, -4.3, -2.95, -1.6, -0.25, 1.1, 2.35, 3.55, 5.5] : [-5.6, -4.3, -2.95, -1.75, -0.7, 0.7, 2.35, 3.88, 5.22]);
  for (const s of [1, -1]) {
    const P = posts(s);
    for (const z of P) b.box(dark, 0.07, top - belt + 0.04, 0.09, s * (W - 0.035), (top + belt) / 2, z);
    for (let i = 0; i < P.length - 1; i++) {
      const z1 = P[i],
        z2 = P[i + 1];
      if (s < 0 && (Math.abs((z1 + z2) / 2) < 0.1 || (z1 > 3.8 && z2 < 5.3))) continue; // eshik o'rni
      b.box(glass, 0.012, top - belt, z2 - z1 - 0.09, s * (W - 0.02), (top + belt) / 2, (z1 + z2) / 2);
    }
  }
  // ── pol, ship, tom ──
  b.box(floor, 2 * HW + 0.06, 0.08, 2 * Z - 0.16, 0, SPEC.floor - 0.04, 0);
  b.box(dark, 2.3, 0.2, 2 * Z - 1.2, 0, 0.24, 0); // shassi
  for (const d of DOORS) b.box(rail, 0.07, 0.012, d.w, -W + 0.1, SPEC.floor + 0.006, d.z); // ostona chizig'i
  b.box(inner, 2 * HW, 0.04, 2 * Z - 0.14, 0, 2.6, 0);
  for (const s of [1, -1]) b.box(strip, 0.12, 0.015, 2 * Z - 1.6, s * 0.62, 2.574, -0.1);
  b.rbox(paint, 2.44, 0.2, 2 * Z - 0.04, 0.09, 0, 2.94, 0);
  b.rbox('trimWhite', 1.7, 0.2, 2.6, 0.08, 0, 3.12, -1.6); // konditsioner
  // ── old tomoni ──
  b.rbox(paint, 2.46, 0.86, 0.1, 0.04, 0, 0.75, Z - 0.02);
  b.rbox(dark, 2.4, 0.26, 0.12, 0.05, 0, 0.4, Z + 0.01);
  b.box(glass, 2.34, 1.36, 0.014, 0, 1.84, Z - 0.02);
  b.box(dark, 2.4, 0.06, 0.06, 0, 1.17, Z - 0.02);
  b.box(paint, 2.46, 0.42, 0.08, 0, 2.7, Z - 0.03);
  for (const s of [1, -1]) {
    b.box(dark, 0.08, 1.36, 0.08, s * 1.19, 1.84, Z - 0.03);
    b.box(dark, 0.04, 0.04, 0.4, s * 1.2, 2.35, Z + 0.15); // ko'zgu qo'li
    b.rbox(dark, 0.2, 0.36, 0.1, 0.03, s * 1.28, 2.12, Z + 0.33);
  }
  // tozalagichlar
  for (const x of [-0.6, 0.35]) b.box(dark, 0.7, 0.02, 0.02, x, 1.28, Z + 0.005, 0, { rz: 0.12 });
  // ── orqa tomoni ──
  b.rbox(paint, 2.46, 0.95, 0.1, 0.04, 0, 0.79, -Z + 0.02);
  b.box(dark, 1.7, 0.5, 0.03, 0, 0.72, -Z - 0.035); // dvigatel panjarasi
  b.box(glass, 2.2, 1.0, 0.014, 0, 1.9, -Z + 0.02);
  b.box(paint, 2.46, 0.5, 0.06, 0, 2.66, -Z + 0.03);
  b.box(inner, 2.3, 0.82, 0.04, 0, 0.8, -Z + 0.1);
  for (const s of [1, -1]) b.box(dark, 0.1, 1.2, 0.07, s * 1.17, 1.85, -Z + 0.03);
  // ── o'rindiqlar ──
  for (const s of seats) {
    const y = SPEC.floor;
    b.rbox(shell, 0.42, 0.05, 0.42, 0.02, s.x, y + SEAT_H - 0.075, s.z);
    b.rbox(cushion, 0.39, 0.06, 0.39, 0.025, s.x, y + SEAT_H - 0.03, s.z + 0.01);
    b.rbox(shell, 0.42, 0.62, 0.05, 0.02, s.x, y + SEAT_H + 0.27, s.z - 0.235, 0, { rx: -0.1 });
    b.rbox(cushion, 0.37, 0.46, 0.04, 0.018, s.x, y + SEAT_H + 0.27, s.z - 0.2, 0, { rx: -0.1 });
    b.box(dark, 0.05, SEAT_H - 0.1, 0.3, s.x, y + (SEAT_H - 0.1) / 2, s.z);
    b.box(rail, 0.2, 0.025, 0.03, s.x + (Math.abs(s.x) > 0.9 ? -Math.sign(s.x) * 0.1 : 0), y + SEAT_H + 0.6, s.z - 0.275); // orqasidagi tutqich
  }
  // ── tutqichlar ──
  const pole = (x, z, y1 = SPEC.floor, y2 = 2.58) => b.cyl(rail, 0.018, 0.018, y2 - y1, x, (y1 + y2) / 2, z, 8);
  for (const [x, z] of [[0.27, 2.2], [0.27, -0.95], [-0.7, 3.62], [-0.7, 2.05], [-0.7, 0.8], [-0.7, -0.85], [0.27, 0.6], [-0.7, -4.4], [0.27, -4.35]]) pole(x, z);
  for (const x of [-0.5, 0.3]) {
    b.cyl(rail, 0.016, 0.016, 8.2, x, 2.22, -0.5, 8, { rx: Math.PI / 2 });
    for (let z = -4.4; z <= 3.4; z += 1.3) b.cyl(rail, 0.011, 0.011, 0.36, x, 2.4, z, 6);
    // osma tutqichlar
    for (let z = -3.9; z <= 3.2; z += 0.65) {
      b.box(dark, 0.02, 0.17, 0.012, x, 2.12, z);
      b.add(new THREE.TorusGeometry(0.045, 0.009, 5, 10), rail, { x, y: 1.99, z, ry: Math.PI / 2 });
    }
  }
  b.box(rail, 0.03, 0.03, 1.5, HW - 0.05, 1.3, -0.1); // nogironlar aravachasi joyidagi tutqich
  // ── haydovchi joyi ──
  b.box(shell, 0.03, 1.0, 1.7, 0.14, SPEC.floor + 0.5, 4.6);
  b.box(glass, 0.012, 0.8, 1.7, 0.14, SPEC.floor + 1.42, 4.6);
  b.box(shell, 1.05, 1.5, 0.04, 0.66, SPEC.floor + 0.75, 3.66);
  b.rbox(shell, 0.5, 0.1, 0.48, 0.04, 0.66, SPEC.floor + 0.42, 4.3);
  b.rbox(cushion, 0.48, 0.75, 0.1, 0.04, 0.66, SPEC.floor + 0.82, 4.03, 0, { rx: -0.12 });
  b.rbox(dark, 1.1, 0.5, 0.45, 0.06, 0.62, SPEC.floor + 0.5, 5.42);
  b.add(new THREE.TorusGeometry(0.23, 0.018, 8, 24), dark, { x: 0.66, y: SPEC.floor + 0.88, z: 5.02, rx: 1.05 });
  b.cyl(dark, 0.03, 0.04, 0.3, 0.66, SPEC.floor + 0.75, 5.14, 8, { rx: -0.5 });
  // validator (to'lov qurilmasi)
  b.rbox(rail, 0.14, 0.26, 0.1, 0.02, -0.7, 1.42, 3.62);
  b.box('screen', 0.1, 0.1, 0.012, -0.7, 1.46, 3.675);
  return b.build({ name: 'bus' });
}

/** Eshik tabaqasi: qora ramkali oyna (lokal markazda, eni w/2) */
function leafModel(w) {
  const b = new Builder();
  const dark = matVariant('frameBlack', 0x17191c, { roughness: 0.5, metalness: 0.2 });
  const glass = matVariant('glassInterior', 0x9fb4bc, { opacity: 0.24, side: THREE.DoubleSide });
  const h = 2.1,
    d = w / 2 - 0.01;
  for (const s of [-1, 1]) {
    b.box(dark, 0.035, h, 0.05, 0, h / 2, s * (d / 2 - 0.025));
    b.box(dark, 0.035, 0.07, d, 0, s > 0 ? h - 0.035 : 0.035, 0);
  }
  b.box(glass, 0.012, h - 0.12, d - 0.08, 0, h / 2, 0);
  b.cyl(matVariant('steel', 0xf0b21a, { metalness: 0.35, roughness: 0.35 }), 0.013, 0.013, 0.9, 0.06, 1.05, 0.1, 6);
  return b.build({ name: 'bus-leaf' });
}

const ROUTES = [
  { n: 1, title: 'YANGI SHAHAR — MARKAZ — SOHIL', cw: true, color: 0x1f66b8 },
  { n: 2, title: 'SOHIL — MARKAZ — YANGI SHAHAR', cw: false, color: 0x1f8f5a },
];

/** Marshrut tablosi (bitta rasmda ikki yo'nalish) */
function boardMat() {
  const m = canvasMat(
    1024,
    256,
    (g, w, h) => {
      ROUTES.forEach((R, i) => {
        const y = (i * h) / 2;
        g.fillStyle = '#0b0d10';
        g.fillRect(0, y, w, h / 2);
        g.fillStyle = '#ffb52e';
        g.textBaseline = 'middle';
        g.font = '800 96px Manrope, "Segoe UI", Arial, sans-serif';
        g.textAlign = 'left';
        g.fillText(String(R.n), 34, y + h / 4 + 5);
        g.font = '700 54px Manrope, "Segoe UI", Arial, sans-serif';
        g.fillText(R.title, 140, y + h / 4 + 4, w - 170);
      });
    },
    1
  );
  return m;
}
function boardGeo(i, w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, (1 - i + uv.getY(k)) / 2);
  return g;
}

const eta = (t) => (t < 8 ? 'kelyapti' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);

export class BusLine {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'bus-line';
    this.boxes = [];
    this.buses = [];
    this._t = 0;
    this._shelters();
  }

  // ─────────── bekatlar ───────────
  _shelters() {
    const b = new Builder();
    const frame = matVariant('frameBlack', 0x2a2d31, { roughness: 0.45, metalness: 0.6 });
    const glass = matVariant('glassInterior', 0xb9cdd4, { opacity: 0.22, side: THREE.DoubleSide });
    const strip = nightGlow(matVariant('trimWhite', 0xffffff, { emissive: new THREE.Color(0xfff2dc), emissiveIntensity: 0 }), 3);
    const names = [...new Set(BUS_STOPS.map((s) => s.name))];
    const H = 160;
    // bekat nomlari va reklama — bitta rasm (bitta material)
    const sign = canvasMat(
      1024,
      H * names.length + 512,
      (g, w, h) => {
        names.forEach((n, i) => {
          const y = i * H;
          g.fillStyle = '#12509c';
          g.fillRect(0, y, w, H);
          g.fillStyle = '#ffffff';
          g.textBaseline = 'middle';
          g.textAlign = 'center';
          g.font = '900 104px Manrope, "Segoe UI", Arial, sans-serif';
          g.fillText('A', 92, y + H / 2 + 6);
          g.lineWidth = 7;
          g.strokeStyle = '#ffffff';
          g.strokeRect(30, y + 18, 124, H - 36);
          g.textAlign = 'left';
          g.font = '800 82px Manrope, "Segoe UI", Arial, sans-serif';
          g.fillText(n, 190, y + H / 2 + 4, w - 220);
        });
        // ikkita reklama
        const y = names.length * H;
        const ad = (x, c1, c2, t1, t2) => {
          const gr = g.createLinearGradient(x, y, x + w / 2, y + 512);
          gr.addColorStop(0, c1);
          gr.addColorStop(1, c2);
          g.fillStyle = gr;
          g.fillRect(x, y, w / 2, 512);
          g.fillStyle = '#ffffff';
          g.textAlign = 'center';
          g.font = '900 64px Manrope, "Segoe UI", Arial, sans-serif';
          g.fillText(t1, x + w / 4, y + 200, w / 2 - 40);
          g.font = '600 34px Manrope, "Segoe UI", Arial, sans-serif';
          g.fillText(t2, x + w / 4, y + 290, w / 2 - 50);
        };
        ad(0, '#0e6b52', '#7bc043', 'SENSEY MARKET', 'Har kuni yangi mahsulotlar');
        ad(w / 2, '#1a1f4a', '#c2406c', 'SENSEY OSHXONA', 'Issiq osh · somsa · shashlik');
      },
      0
    );
    nightGlow(sign, 0.9, 0.12);
    const total = H * names.length + 512;
    const uvRect = (geo, u1, u2, y1, y2) => {
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u1 + uv.getX(k) * (u2 - u1), 1 - (y2 + (y1 - y2) * uv.getY(k)) / total);
      return geo;
    };
    this.stops = BUS_STOPS.map((s) => {
      const ry = s.side > 0 ? 0 : Math.PI; // lokal −z — yo'l tomonda
      const y = surfaceY(s.shelter.x, s.shelter.z);
      const f = { x: s.shelter.x, y, z: s.shelter.z, ry };
      b.push(f.x, y, f.z, ry);
      for (const x of [-2.25, 2.25]) {
        b.box(frame, 0.08, 2.5, 0.08, x, 1.25, 0.58);
        b.box(frame, 0.07, 0.07, 1.3, x, 2.46, 0);
      }
      b.box(glass, 4.4, 1.85, 0.014, 0, 1.25, 0.58);
      b.box(frame, 4.5, 0.05, 0.05, 0, 0.3, 0.58);
      b.box(frame, 4.5, 0.05, 0.05, 0, 2.2, 0.58);
      b.box(frame, 0.04, 1.9, 0.04, 0, 1.25, 0.58);
      b.box(frame, 4.9, 0.1, 1.75, 0, 2.55, -0.05);
      b.box(strip, 4.4, 0.02, 0.12, 0, 2.49, -0.25);
      // skameyka
      for (let i = 0; i < 4; i++) b.box('benchWood', 2.5, 0.04, 0.085, -0.75, 0.45, 0.12 + i * 0.105);
      for (const x of [-1.8, 0.3]) b.box(frame, 0.05, 0.43, 0.4, x, 0.215, 0.28);
      // yon reklama (yorug' quti)
      b.box(frame, 0.12, 2.0, 1.15, 2.25, 1.22, -0.05);
      for (const q of [-1, 1]) b.add(uvRect(new THREE.PlaneGeometry(1.02, 1.8), s.i % 2 ? 0 : 0.5, s.i % 2 ? 0.5 : 1, names.length * H, total), sign, { x: 2.25 + q * 0.065, y: 1.25, z: -0.05, ry: (q * Math.PI) / 2 });
      // bekat nomi: tomda va ustunda
      const k = names.indexOf(s.name);
      b.add(uvRect(new THREE.PlaneGeometry(2.3, 0.36), 0, 1, k * H, (k + 1) * H), sign, { x: -0.9, y: 2.82, z: -0.86, ry: Math.PI });
      b.add(uvRect(new THREE.PlaneGeometry(2.3, 0.36), 0, 1, k * H, (k + 1) * H), sign, { x: -0.9, y: 2.82, z: -0.8 });
      b.box(frame, 2.36, 0.42, 0.04, -0.9, 2.82, -0.83);
      b.box(frame, 0.07, 3.0, 0.07, -3.05, 1.5, -1.2);
      b.box(frame, 0.04, 0.5, 1.5, -3.05, 2.75, -0.5);
      for (const q of [-1, 1]) b.add(uvRect(new THREE.PlaneGeometry(1.46, 0.46), 0, 1, k * H, (k + 1) * H), sign, { x: -3.05 + q * 0.023, y: 2.75, z: -0.5, ry: (q * Math.PI) / 2 });
      // chiqindi qutisi
      b.cyl(frame, 0.2, 0.17, 0.75, 2.75, 0.375, -0.5, 12);
      b.pop();
      // to'siqlar
      const box = (x1, x2, z1, z2) => {
        const p = toWorld(f, x1, z1),
          q = toWorld(f, x2, z2);
        this.boxes.push({ x1: Math.min(p.x, q.x), x2: Math.max(p.x, q.x), z1: Math.min(p.z, q.z), z2: Math.max(p.z, q.z) });
      };
      box(-2.3, 2.3, 0.54, 0.64);
      box(2.18, 2.32, -0.62, 0.6);
      box(-2.0, 0.5, 0.1, 0.5);
      box(-3.1, -3.0, -1.25, -1.15);
      box(2.6, 2.9, -0.65, -0.35);
      // skameyka — o'tirib kutish uchun "salon"
      const bench = { f, spec: { floor: 0, hw: 99 }, taken: new Set(), ground: surfaceY, seats: [-1.6, -0.9, -0.1].map((x) => ({ x, z: 0.3, ry: Math.PI, h: 0.46 })) };
      return { ...s, f, bench, buses: null };
    });
    const g = b.build({ name: 'bus-stops', chunk: 120 });
    this.group.add(g);
    // elektron tablo: eng yaqin bekat soyaboniga ko'chib yuradi
    this._board = document.createElement('canvas');
    this._board.width = 512;
    this._board.height = 128;
    this.boardTex = new THREE.CanvasTexture(this._board);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false, color: 0xd8d8d8 });
    this.board = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.4, 0.06), frame);
    this.board.add(plate);
    for (const ry of [0, Math.PI]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.34), bm);
      m.rotation.y = ry;
      m.position.z = ry ? -0.032 : 0.032;
      this.board.add(m);
    }
    this.board.visible = false;
    this.group.add(this.board);
  }

  /** Piyodalar bekat soyaboniga kirib ketmasin: yo'l tomondan aylanib o'tadi (people.js) */
  steer(p) {
    for (const s of this.stops) {
      const dx = Math.abs(p.x - s.f.x);
      if (dx > 5.6) continue;
      const q = (p.z - s.road) * s.side; // yo'l o'qidan masofa
      if (q < 9 || q > 13.6) continue;
      const k = ss((5.6 - dx) / 2.2);
      const lim = 10.75;
      if (q > lim) p.z = s.road + s.side * (q + (lim - q) * k);
      return;
    }
  }

  // ─────────── avtobuslar ───────────
  _spawn() {
    const tr = this.world.traffic;
    this.crowd = this.world.crowd;
    ROUTES.forEach((R, ri) => {
      const path = loopPath({ ...BUS_ROUTE, cw: R.cw, lane: 1, n: 0 });
      // bekatlarning marshrutdagi joyi (avtobus markazi to'xtaydigan nuqta)
      const list = [];
      for (const s of this.stops) {
        const cx = s.at - s.dir * STOP_Z;
        for (const g of path.samples) {
          if (g.len < 20 || Math.abs(g.a.z - g.b.z) > 0.1 || Math.abs(g.a.z - s.road) > 7) continue;
          if (Math.sign(g.b.x - g.a.x) !== s.dir || (cx - g.a.x) * (cx - g.b.x) > 0) continue;
          list.push({ s, at: g.s + Math.abs(cx - g.a.x) });
          s.route = ri;
        }
      }
      list.sort((a, b) => a.at - b.at);
      R.path = path;
      R.stops = list;
      for (const q of list) q.s.q = q;
      for (let i = 0; i < PER_ROUTE; i++) {
        const c = {
          path,
          s: (path.total / PER_ROUTE) * i + 60,
          speed: 0,
          target: 10.5 + (i % 3) * 0.6,
          kind: 'bus',
          half: 5.75,
          color: R.color,
          pos: new THREE.Vector3(),
          ry: 0,
          spin: 0,
          soft: true,
          hold: 1e4,
          shift: 0,
          shiftA: 0,
        };
        c.ry = samplePath(path, c.s, c.pos, c);
        c.x = c.pos.x;
        c.z = c.pos.z;
        const bus = new Bus(this, c, ri);
        this.buses.push(bus);
        tr.moving.push(c);
      }
    });
    this._models();
    this.ready = true;
  }

  _models() {
    const paint = this.world.traffic.low
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.35 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.08 });
    const inst = (src, n, list) => {
      for (const m of src.children) {
        const im = new THREE.InstancedMesh(m.geometry, twin(m.material), n);
        im.frustumCulled = false;
        im.count = 0;
        im.castShadow = m.castShadow;
        im.receiveShadow = m.receiveShadow;
        im.renderOrder = m.material.transparent ? 2 : 0;
        if (m.material === paint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        list.push(im);
        this.group.add(im);
      }
    };
    this.body = [];
    inst(busModel(paint), MAXB, this.body);
    this.leaves = DOORS.map((d) => {
      const l = [];
      inst(leafModel(d.w), MAXB * 2, l);
      return l;
    });
    const bm = boardMat();
    this.routeBoards = ROUTES.map((_, i) => {
      const front = new THREE.InstancedMesh(boardGeo(i, 1.9, 0.34), bm, MAXB * 2);
      front.frustumCulled = false;
      front.count = 0;
      this.group.add(front);
      return front;
    });
  }

  /** Eng yaqin avtobuslarni batafsil chizish */
  _draw(cam) {
    const near = this._near || (this._near = []);
    near.length = 0;
    const ridden = this.world.street?.ride?.V;
    const low = this.world.engine.lowPower;
    for (const b of this.buses) {
      b.d = Math.hypot(b.c.x - cam.x, b.c.z - cam.z);
      if (b === ridden) b.d = 0;
      b.c.detailed = false;
      if (b.d < (low ? 70 : NEAR)) near.push(b);
    }
    near.sort((a, b) => a.d - b.d);
    if (near.length > MAXB) near.length = MAXB;
    const M = this._m || (this._m = new THREE.Matrix4()),
      T = this._tm || (this._tm = new THREE.Matrix4()),
      C = this._col || (this._col = new THREE.Color());
    const bc = [0, 0];
    near.forEach((b, i) => {
      b.c.detailed = true;
      const f = b.f;
      M.makeRotationY(f.ry).setPosition(f.x, f.y, f.z);
      for (const im of this.body) {
        im.setMatrixAt(i, M);
        if (im.instanceColor) im.setColorAt(i, C.setHex(b.c.color));
      }
      DOORS.forEach((d, k) => {
        const o = ss(b.open);
        const out = Math.min(1, o * 4) * 0.09;
        for (const s of [-1, 1]) {
          T.makeTranslation(-1.225 - out, SPEC.floor - 0.02, d.z + s * (d.w / 4 + o * (d.w / 2 - 0.04))).premultiply(M);
          for (const im of this.leaves[k]) im.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), T);
        }
      });
      const rb = this.routeBoards[b.route];
      T.makeTranslation(0, 2.7, 5.765).premultiply(M);
      rb.setMatrixAt(bc[b.route]++, T);
      T.makeRotationY(-Math.PI / 2).setPosition(-1.262, 2.7, 2.6).premultiply(M);
      rb.setMatrixAt(bc[b.route]++, T);
    });
    const flush = (im, n) => {
      im.visible = n > 0;
      if (!n && !im.count) return;
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    };
    for (const im of this.body) flush(im, near.length);
    for (const l of this.leaves) for (const im of l) flush(im, near.length * 2);
    this.routeBoards.forEach((im, i) => flush(im, bc[i]));
    this.near = near;
  }

  /** Metroga tushildi: odamlar metro yo'lovchilariga aylanadi */
  hide() {
    for (const a of this.drivers || []) a.free();
    for (const b of this.buses) b.filled = false;
    this.here = null;
  }

  /** Keyingi avtobusgacha taxminan necha soniya */
  _eta(stop) {
    const q = stop.q,
      R = ROUTES[stop.route];
    if (!q) return null;
    let best = null;
    for (const b of this.buses) {
      if (b.route !== stop.route) continue;
      if (b.at === q && b.phase !== 'run') return { t: 0, b, d: 0 };
      const d = (((q.at - b.c.s) % R.path.total) + R.path.total) % R.path.total;
      let n = 0;
      for (let i = b.ni; R.stops[i % R.stops.length] !== q && n < 20; i++) n++;
      const t = d / 8.2 + n * 13 + (b.phase === 'run' ? 0 : Math.max(0, b.dwell - b.t));
      if (!best || t < best.t) best = { t, b, d };
    }
    return best;
  }

  /** O'yinchi uzoq kutib qolmasin: ko'rinmaydigan joydagi eng yaqin avtobus bekatga yaqinroq keladi */
  _hurry(stop, e, cam) {
    if (!e || e.t < 34 || e.d < 260) return;
    const R = ROUTES[stop.route];
    const s = (((stop.q.at - 205) % R.path.total) + R.path.total) % R.path.total;
    const p = this._hp || (this._hp = new THREE.Vector3());
    samplePath(R.path, s, p);
    if (Math.hypot(p.x - cam.x, p.z - cam.z) < 170 || e.b.d < 220) return;
    for (const m of this.world.traffic.moving) if (m !== e.b.c && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 16) return;
    e.b.c.s = s;
    e.b.c.speed = 8;
    e.b.phase = 'run';
    e.b.open = 0;
    e.b.ni = R.stops.indexOf(stop.q);
    e.b.prev = null;
  }

  // ─────────── o'yinchi ───────────
  /** Piyoda: shu joyda nima qilish mumkin (chiqish yoki kutish haqida yozuv) */
  prompt(pos) {
    this._target = null;
    if (!this.ready) return null;
    for (const b of this.near || []) {
      if (b.open < 0.6) continue;
      for (const d of DOORS) {
        const w = toWorld(b.f, d.side * (HW + 0.7), d.z);
        if (Math.hypot(w.x - pos.x, w.z - pos.z) < 2.1) {
          this._target = { b, d };
          return this.paying ? "To'lov…" : `E — avtobusga chiqish · yo'l haqi $${FARES.bus}`;
        }
      }
    }
    const s = this.here;
    if (s && Math.hypot(s.f.x - pos.x, s.f.z - pos.z) < 4.2) {
      const e = this._eta(s);
      return `🚌 ${s.name} bekati · ${ROUTES[s.route].n}-avtobus: ${e.t < 3 ? 'bekatda' : eta(e.t)}`;
    }
    return null;
  }

  interact() {
    const t = this._target;
    if (!t || this.paying) return false;
    this.paying = true;
    t.b.wait = 6; // to'lov tugaguncha eshik yopilmaydi
    const st = this.world.street;
    Promise.resolve(this.world.hooks.onFare?.('bus') ?? true)
      .then((ok) => {
        if (!ok || !st.active || st.driving || st.ride || t.b.open < 0.5) return;
        st.audio?.scanBeep();
        st.ride = new Ride(st, t.b, t.d);
        st.prompt = null;
        st.emit();
      })
      .catch(() => {})
      .finally(() => (this.paying = false));
    return true;
  }

  hit(x, z, x0, z0, y) {
    return !!this.crowd?.hit(x, z, x0, z0, y);
  }

  /** Avtobus kuzovi piyodani to'sadi (ichiga devordan o'tib ketmasin) */
  blocks(x, z) {
    for (const b of this.near || []) {
      const dx = x - b.f.x,
        dz = z - b.f.z;
      if (dx * dx + dz * dz > 50) continue;
      const c = Math.cos(b.f.ry),
        s = Math.sin(b.f.ry);
      if (Math.abs(dx * c - dz * s) < 1.25 + 0.3 && Math.abs(dx * s + dz * c) < 5.75 + 0.3) return true;
    }
    return false;
  }

  // ─────────── har kadr ───────────
  /** traffic.update dan oldin: bekatlar, eshiklar */
  update(dt, cam) {
    if (!this.ready) {
      if (this.world.traffic.ready) this._spawn();
      return;
    }
    for (const b of this.buses) b.update(dt);
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.4;
    // eng yaqin bekat: tablo, kutayotganlar
    let best = null;
    for (const s of this.stops) {
      const d = Math.hypot(s.f.x - cam.x, s.f.z - cam.z);
      if (d < 95 && (!best || d < best.d)) best = { s, d };
    }
    const s = best?.s || null;
    if (s !== this.here) {
      const old = this.here;
      this.here = s;
      for (const a of this.crowd.list) if (a.stop === old && a.state === 'wait') a.free();
      this.fresh = true;
    }
    this.board.visible = !!s;
    if (s) {
      const e = this._eta(s);
      const w = toWorld(s.f, 1.1, -0.7);
      this.board.position.set(w.x, s.f.y + 2.2, w.z);
      this.board.rotation.y = s.f.ry;
      this._drawBoard(s, e);
      const st = this.world.street;
      if (st.active && !st.driving && !st.ride && best.d < 12) this._hurry(s, e, cam);
      this._people(s, best.d);
    }
    this._passengers(cam);
  }

  _drawBoard(s, e) {
    const key = `${s.i}|${e ? (e.t < 3 ? 'b' : eta(e.t)) : ''}`;
    if (key === this._bk) return;
    this._bk = key;
    const g = this._board.getContext('2d');
    g.fillStyle = '#07090c';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#ffb52e';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = '800 54px Manrope, "Segoe UI", Arial, sans-serif';
    g.fillText(`${ROUTES[s.route].n}-avtobus`, 22, 66);
    g.textAlign = 'right';
    g.fillStyle = e && e.t < 8 ? '#7dff9a' : '#ffb52e';
    g.fillText(e ? (e.t < 3 ? 'bekatda' : eta(e.t)) : '—', 492, 66);
    this.boardTex.needsUpdate = true;
  }

  /** Bekatda kutayotganlar: yangi bekatga yaqinlashganda darhol, keyin — trotuar bo'ylab yurib keladi */
  _people(s, d) {
    const L = this.crowd.list.filter((a) => a.stop === s && (a.state === 'wait' || a.state === 'come'));
    const want = this.world.engine.lowPower ? 1 : 3;
    if (L.length >= want) return (this.fresh = false);
    const a = this.crowd.take();
    if (!a) return;
    a.stop = s;
    const spots = [
      { seat: s.bench.seats[L.length % 2 ? 0 : 1] },
      { x: 0.9, z: -0.15, ry: Math.PI + 0.5 },
      { x: 1.6, z: -0.55, ry: Math.PI + 0.9 },
    ];
    const used = new Set(L.map((q) => q.spot));
    const i = [0, 1, 2].find((k) => !used.has(k)) ?? 1;
    a.spot = i;
    const p = spots[i];
    if (this.fresh || d > 45) {
      if (p.seat) a.waitSeat(s.bench, p.seat, surfaceY);
      else {
        const w = toWorld(s.f, p.x, p.z);
        a.wait(w.x, w.z, p.ry + s.f.ry, surfaceY);
      }
      if (L.length + 1 >= want) this.fresh = false;
    } else {
      // trotuar bo'ylab yurib keladi (25 m naridan)
      const dir = Math.random() < 0.5 ? -1 : 1;
      const from = { x: s.f.x + dir * 26, z: s.road + s.side * 10.6 };
      const k = p.seat ? { x: 0.9, z: -0.15, ry: Math.PI } : p;
      const w = toWorld(s.f, k.x, k.z);
      a.wait(from.x, from.z, dir > 0 ? -Math.PI / 2 : Math.PI / 2, surfaceY);
      a.stop = s;
      a.state = 'come';
      a.walk([{ x: s.f.x + dir * 3.4, z: from.z }, w], () => {
        a.state = 'wait';
        a.face = k.ry + s.f.ry;
      });
    }
  }

  /** Salondagi yo'lovchilar va haydovchilar */
  _passengers(cam) {
    const near = this.near || [];
    const ridden = this.world.street?.ride?.V;
    const main = ridden instanceof Bus ? ridden : near[0];
    for (const a of this.crowd.list) if (a.V instanceof Bus && a.V !== main && a.V.d > 60) a.free();
    if (main && !main.filled && (main.d > 48 || main === ridden || main.phase === 'run')) {
      const n = this.crowd.list.filter((a) => a.V === main).length;
      const want = this.world.engine.lowPower ? 2 : 5;
      if (n >= want) main.filled = true;
      else {
        const a = this.crowd.take();
        if (a) a.put(main, n === 2 ? STANDS[0] : main.freeSeat());
        else if (this.crowd.list.length >= this.crowd.max) main.filled = true;
      }
    }
    for (const b of this.buses) if (b !== main && b.d > 90) b.filled = false;
    // haydovchilar: ikkita eng yaqin avtobusda
    this.drivers ||= [];
    if (this.drivers.length < 2 && this.world.people.ready) {
      const a = new Agent(this.world, 4 + this.drivers.length * 4);
      a.far = 60;
      this.drivers.push(a);
    }
    const want = near.slice(0, 2);
    for (const a of this.drivers) if (a.V && !want.includes(a.V)) a.free();
    for (const b of want) {
      if (this.drivers.some((a) => a.V === b)) continue;
      const a = this.drivers.find((q) => q.state === 'free');
      a?.put(b, { x: 0.66, z: 4.32, ry: 0, h: 0.46 });
    }
  }

  /** traffic.update dan keyin: kuzovlarning yangi joyi */
  sync(dt) {
    if (this.ready) for (const b of this.buses) b.sync(dt);
  }

  /** Salondagi o'yinchi va kamera joylashgach: modellar, haydovchilar */
  late(dt, cam) {
    if (!this.ready) return;
    this._draw(cam);
    for (const a of this.drivers || []) a.update(dt, cam);
  }

  /** Kechasi salon chiroqlari (world.js dagi uchta chiroq) */
  lights(V, nf) {
    const L = this._lit || (this._lit = { spots: [0, 1, 2].map(() => new THREE.Vector3()), power: 0, dist: 7, ambient: 0 });
    [3.2, 0, -3.4].forEach((z, i) => {
      const w = toWorld(V.f, 0, z);
      L.spots[i].set(w.x, 2.35, w.z);
    });
    L.power = 0.25 + 1.5 * nf;
    L.ambient = 0.22 + 0.2 * nf;
    return L;
  }
}

/** Bitta avtobus — "transport" obyekti (cabin.js) */
export class Bus {
  constructor(line, c, route) {
    this.line = line;
    this.type = 'bus';
    this.c = c;
    this.route = route;
    this.spec = SPEC;
    this.side = -1;
    this.f = { x: c.x, y: 0.02, z: c.z, ry: c.ry };
    this.taken = new Set();
    this.crowd = line.crowd;
    this.ground = surfaceY;
    this.open = 0;
    this.phase = 'run';
    this.t = 0;
    this.dwell = 9;
    this.wait = 0;
    this.acc = 0;
    this.speed = 0;
    this.d = 1e9;
    const R = ROUTES[route];
    this.ni = R.stops.findIndex((q) => q.at > c.s % R.path.total);
    if (this.ni < 0) this.ni = 0;
    this.prev = null;
  }

  get R() {
    return ROUTES[this.route];
  }
  get next() {
    return this.R.stops[this.ni % this.R.stops.length];
  }
  stopName() {
    return (this.at || this.next).s.name;
  }
  status() {
    if (this.phase !== 'run') return `🚌 ${this.stopName()} bekati${this.open > 0.6 ? ' · eshiklar ochiq' : ''}`;
    return `🚌 ${this.R.n}-avtobus · keyingi bekat: ${this.next.s.name}`;
  }

  area() {
    return `${this.R.n}-avtobus · ${this.phase === 'run' ? 'keyingi' : 'bekat'}: ${this.stopName()}`;
  }
  lights(nf) {
    return this.line.lights(this, nf);
  }

  freeSeat() {
    const L = seats.filter((s) => !this.taken.has(s));
    return L[Math.floor(Math.random() * L.length)] || STANDS[1];
  }

  _ahead(at) {
    const T = this.R.path.total;
    return (((at - this.c.s) % T) + T) % T;
  }

  /** Eshik ovozi va bekat e'loni */
  _say(kind) {
    const w = this.line.world,
      st = w.street;
    if (this.d > 45 && this.rider !== st.ride) return;
    const gain = this.rider ? 0.5 : 0.5 * Math.max(0, 1 - this.d / 45) ** 1.5;
    if (kind === 'open' || kind === 'close') return st.audio?.pneumo(kind === 'open', gain);
    if (!this.rider) return;
    if (kind === 'next') {
      st.audio?.chime();
      w.announce?.('Avtobus', `Keyingi bekat — ${this.next.s.name}.`);
    } else w.announce?.('Avtobus', `${this.stopName()} bekati. Tushishda ehtiyot bo'ling.`);
  }

  update(dt) {
    const c = this.c;
    const T = this.R.path.total;
    this.t += dt;
    if (this.wait > 0) this.wait -= dt;
    if (this.phase === 'run') {
      let d = this._ahead(this.next.at);
      if (d > T - 4) d = 0; // ozgina o'tib ketdi
      c.hold = d;
      if (d < 0.5 && c.speed < 0.6) {
        this.phase = 'open';
        this.at = this.next;
        this.t = 0;
        c.hold = 0;
        this._say('open');
        this._say('here');
      }
    } else {
      c.hold = 0;
      const w = this.line.world,
        st = w.street;
      if (this.phase === 'open') {
        this.open = Math.min(1, this.open + dt / 0.9);
        if (this.open === 1) {
          this.phase = 'stand';
          this.t = 0;
          const L = st.active && !st.driving && !st.ride ? Math.hypot(st.pos.x - this.at.s.f.x, st.pos.z - this.at.s.f.z) : 99;
          this.dwell = this.rider || L < 30 ? 12 : 8;
          this._exchange();
        }
      } else if (this.phase === 'stand') {
        const busy = this.wait > 0 || this.rider?.busy || w.crowd.list.some((a) => a.V === this && a.path && Math.abs(a.x) > 0.6);
        if (this.t > this.dwell && !(busy && this.t < this.dwell + 14)) {
          this.phase = 'close';
          this._say('close');
        }
      } else {
        this.open = Math.max(0, this.open - dt / 1.0);
        if (this.open === 0) {
          this.phase = 'run';
          this.prev = this.at;
          this.at = null;
          this.ni = (this.ni + 1) % this.R.stops.length;
          this.t = 0;
          if (this.rider) setTimeout(() => this.rider && this._say('next'), 2600);
        }
      }
    }
    // bekat oldida trotuarga yaqinlashish, keyin qatorga qaytish
    const q = this.at || this.next;
    let sh = 0,
      sa = 0;
    const g = (d) => ss((26 - d) / 20);
    const d = this.at ? 0 : this._ahead(q.at);
    if (d < 30) {
      sh = PULL * g(d);
      sa = Math.atan((PULL * (g(d - 0.5) - g(d + 0.5))) / 1);
    } else if (this.prev) {
      const p = T - this._ahead(this.prev.at); // oxirgi bekatdan qancha uzoqlashdi
      if (p < 26) {
        const h = (x) => 1 - ss((x - 1.5) / 20);
        sh = PULL * h(p);
        sa = Math.atan(PULL * (h(p + 0.5) - h(p - 0.5)));
      } else this.prev = null;
    }
    c.shift = sh;
    c.shiftA = sa;
  }

  /** Bekatda odam almashinuvi: ikki kishi tushadi, kutayotganlar chiqadi */
  _exchange() {
    if (this.d > 90) return;
    const s = this.at.s,
      C = this.line.crowd;
    const inside = C.list.filter((a) => a.V === this && a.state === 'in' && !a.path);
    const off = inside.slice(0, inside.length > 3 ? 2 : inside.length > 1 ? 1 : 0);
    off.forEach((a, i) => {
      const dir = i % 2 ? 1 : -1;
      const z = s.road + s.side * (10.4 + i * 0.5);
      setTimeout(() => a.V === this && a.state === 'in' && this.open > 0.8 && a.alight(DOORS[1], [{ x: s.f.x + dir * 4.5, z }, { x: s.f.x + dir * 32, z }]), i * 900);
    });
    const on = C.list.filter((a) => a.stop === s && a.state === 'wait');
    on.forEach((a, i) =>
      setTimeout(() => {
        if (a.state !== 'wait' || this.open < 0.8 || this.phase !== 'stand') return;
        const sit = this.freeSeat();
        // bekat soyabonidan to'g'ri eshikka; birinchi bo'lib o'tirganlar turadi
        a.board(this, DOORS[0], sit);
        a.stop = null;
      }, 700 + i * 1300)
    );
  }

  /** traffic.update dan keyin: kuzovning aniq joyi va tezlanishi */
  sync(dt) {
    const c = this.c;
    this.f.x = c.x;
    this.f.y = c.pos.y;
    this.f.z = c.z;
    this.f.ry = c.ry;
    const a = (c.speed - this.speed) / Math.max(dt, 1e-3);
    this.acc += (THREE.MathUtils.clamp(a, -5, 3) - this.acc) * Math.min(1, dt * 6);
    this.speed = c.speed;
  }

}
