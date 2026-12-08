// Mebel va jihozlar. Har bir funksiya lokal koordinatada chizadi:
//  y = 0 — pol, "devorga tiraladigan" buyumlar uchun orqa tomoni z = 0 da, oldi +z tomonga qaragan.
//  Erkin turadigan buyumlar (stol, gilam, orol) markazi (0,0) da.
import * as THREE from 'three';
import { paintingTexture, rng } from './textures.js';
import { mat, matVariant } from './materials.js';

// muzlatkich ichi: eshik ochilganda yorug' ko'rinadi
const FRIDGE_IN = new THREE.MeshStandardMaterial({ color: 0xeef4f8, emissive: 0xdde9f5, emissiveIntensity: 0.65, roughness: 0.5, name: 'fridgeInner' });
FRIDGE_IN.userData.noCast = true;
const FRIDGE_FOOD = [0xf2f2ee, 0xd23a22, 0x7fae3a, 0xf08a24, 0x2f6fb5, 0xe9d36a, 0x8a5a3a];

const paintMats = new Map();
function paintingMat(seed) {
  if (!paintMats.has(seed)) paintMats.set(seed, new THREE.MeshStandardMaterial({ map: paintingTexture(seed), roughness: 0.85, name: 'painting' + seed }));
  return paintMats.get(seed);
}

function legs(b, key, w, d, h, inset = 0.05, r = 0.02) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(key, r, r * 0.8, h, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), 8);
}

// ───────────── Mehmonxona ─────────────
export function sofa(b, w = 2.8, fabric = 'fabricSand', chaise = true) {
  const d = 0.98,
    seatH = 0.42;
  b.rbox(fabric, w, 0.22, d, 0.05, 0, 0.2, d / 2);
  // o'tirgichlar
  const n = w > 2.4 ? 3 : 2;
  const cw = (w - 0.3) / n;
  for (let i = 0; i < n; i++) b.rbox(fabric, cw - 0.02, 0.16, d - 0.25, 0.06, -w / 2 + 0.15 + cw * (i + 0.5), seatH - 0.02, d / 2 + 0.1);
  // suyanchiq yostiqlar
  for (let i = 0; i < n; i++) b.rbox(fabric, cw - 0.03, 0.46, 0.2, 0.08, -w / 2 + 0.15 + cw * (i + 0.5), seatH + 0.26, 0.2, 0, { rx: -0.12 });
  b.rbox(fabric, w, 0.42, 0.16, 0.05, 0, 0.5, 0.08);
  // tirsaklar
  for (const s of [-1, 1]) b.rbox(fabric, 0.16, 0.58, d, 0.05, s * (w / 2 - 0.08), 0.29, d / 2);
  // dekorativ yostiqchalar
  b.rbox('fabricRust', 0.45, 0.42, 0.13, 0.07, -w / 2 + 0.45, seatH + 0.22, 0.38, 0.25, { rx: -0.25 });
  b.rbox('fabricOlive', 0.42, 0.4, 0.12, 0.07, w / 2 - 0.45, seatH + 0.21, 0.38, -0.2, { rx: -0.25 });
  if (chaise) {
    b.rbox(fabric, 0.95, 0.22, 0.85, 0.05, w / 2 - 0.475, 0.2, d + 0.42);
    b.rbox(fabric, 0.9, 0.16, 0.85, 0.06, w / 2 - 0.475, seatH - 0.02, d + 0.42);
  }
  for (const sx of [-1, 1]) for (const sz of [0.06, d - 0.06]) b.cyl('metalBlack', 0.02, 0.015, 0.09, sx * (w / 2 - 0.08), 0.045, sz, 6);
}

export function armchair(b, fabric = 'fabricOlive') {
  b.rbox(fabric, 0.82, 0.2, 0.82, 0.06, 0, 0.3, 0.41);
  b.rbox(fabric, 0.72, 0.14, 0.62, 0.06, 0, 0.45, 0.47);
  b.rbox(fabric, 0.82, 0.48, 0.16, 0.06, 0, 0.62, 0.1, 0, { rx: -0.1 });
  for (const s of [-1, 1]) b.rbox(fabric, 0.12, 0.3, 0.75, 0.05, s * 0.36, 0.5, 0.44);
  for (const s of [-1, 1]) for (const z of [0.07, 0.75]) b.cyl('walnut', 0.022, 0.018, 0.2, s * 0.33, 0.1, z, 6);
}

export function coffeeTable(b, round = true) {
  if (round) {
    b.cyl('marble', 0.55, 0.55, 0.04, 0, 0.4, 0, 40);
    b.cyl('walnut', 0.22, 0.28, 0.38, 0, 0.19, 0, 24);
    b.cyl('ceramic', 0.06, 0.08, 0.22, 0.18, 0.53, 0.05, 16);
    b.box('book3', 0.24, 0.04, 0.18, -0.18, 0.44, -0.06, 0.3);
    b.box('book1', 0.22, 0.03, 0.16, -0.18, 0.475, -0.06, 0.4);
  } else {
    b.rbox('walnut', 1.2, 0.06, 0.65, 0.01, 0, 0.38, 0);
    b.box('walnut', 1.1, 0.03, 0.55, 0, 0.12, 0);
    legs(b, 'walnut', 1.15, 0.6, 0.38, 0.03, 0.025);
  }
}

export function rug(b, w, d, key = 'rug') {
  b.flat(key, w, d, 0, 0.012, 0, { ownUV: key === 'rug' });
}

export function tvWall(b, w) {
  const uw = Math.min(w, 2.6);
  b.rbox('walnut', uw, 0.45, 0.42, 0.01, 0, 0.3, 0.21);
  b.box('metalBlack', uw - 0.02, 0.06, 0.4, 0, 0.05, 0.2);
  for (let i = 0; i < 3; i++) b.box('walnut', 0.005, 0.38, 0.01, -uw / 2 + (uw / 3) * (i + 0.5), 0.3, 0.425);
  const tw = Math.min(1.65, uw - 0.3),
    th = tw * 0.5625;
  b.box('metalBlack', tw, th, 0.035, 0, 1.25 + th / 2 - 0.25, 0.04);
  b.box('screen', tw - 0.02, th - 0.02, 0.005, 0, 1.25 + th / 2 - 0.25, 0.06);
  b.box('metalBlack', tw * 0.6, 0.07, 0.09, 0, 0.58, 0.18);
  // dekor
  b.cyl('ceramic', 0.07, 0.05, 0.28, uw / 2 - 0.25, 0.66, 0.2, 16);
  b.box('book2', 0.06, 0.24, 0.18, -uw / 2 + 0.25, 0.64, 0.2);
  b.box('book3', 0.05, 0.22, 0.18, -uw / 2 + 0.32, 0.63, 0.2);
}

export function floorLamp(b) {
  b.cyl('marble', 0.18, 0.2, 0.05, 0, 0.025, 0, 24);
  b.cyl('brass', 0.012, 0.012, 1.55, 0, 0.8, 0, 8);
  b.add(new THREE.CylinderGeometry(0.17, 0.22, 0.3, 24, 1, true), 'lampShade', { y: 1.62 });
  b.sphere('bulb', 0.04, 0, 1.58, 0, { seg: 8, segY: 6 });
}

export function plant(b, s = 1, r = rng(5)) {
  b.cyl('potConcrete', 0.2 * s, 0.15 * s, 0.42 * s, 0, 0.21 * s, 0, 18);
  b.cyl('soil', 0.18 * s, 0.18 * s, 0.02, 0, 0.41 * s, 0, 14);
  b.cyl('trunk', 0.012, 0.016, 0.9 * s, 0, 0.42 * s + 0.45 * s, 0, 5);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2,
      h = 0.6 * s + r() * 0.8 * s,
      rad = 0.1 + r() * 0.28 * s;
    b.plane('plantLeaves', 0.55 * s, 0.55 * s, Math.cos(a) * rad, h, Math.sin(a) * rad, { rx: r() * 3, ry: r() * 3, ownUV: true });
  }
}

export function bookshelf(b, w = 1.4, h = 2.0, r = rng(3)) {
  const d = 0.34;
  b.box('oak', w, 0.03, d, 0, h - 0.015, d / 2);
  b.box('oak', 0.03, h, d, -w / 2 + 0.015, h / 2, d / 2);
  b.box('oak', 0.03, h, d, w / 2 - 0.015, h / 2, d / 2);
  b.box('oak', w, 0.06, d, 0, 0.03, d / 2);
  const shelves = 5;
  for (let s = 1; s < shelves; s++) {
    const y = (h / shelves) * s;
    b.box('oak', w - 0.04, 0.025, d - 0.02, 0, y, d / 2);
    let x = -w / 2 + 0.06;
    while (x < w / 2 - 0.25) {
      if (r() < 0.18) {
        x += 0.18;
        continue;
      }
      const bw = 0.03 + r() * 0.03,
        bh = 0.2 + r() * 0.1;
      b.box(['book1', 'book2', 'book3', 'walnut'][Math.floor(r() * 4)], bw, bh, 0.22, x + bw / 2, y + 0.0125 + bh / 2, d / 2);
      x += bw + 0.004;
    }
    if (r() < 0.5) b.cyl('ceramic', 0.05, 0.06, 0.18, w / 2 - 0.14, y + 0.1, d / 2, 12);
  }
}

export function painting(b, w, h, seed, y = 1.55) {
  b.box('metalBlack', w + 0.06, h + 0.06, 0.03, 0, y, 0.015);
  b.box('fabricWhite', w, h, 0.01, 0, y, 0.033);
  b.add(new THREE.PlaneGeometry(w * 0.82, h * 0.82), paintingMat(seed), { y, z: 0.04, ownUV: true });
}

// ───────────── Oshxona ─────────────
export function kitchenRun(b, len, opts = {}) {
  const cab = opts.cabinet || 'cabinetWhite';
  const d = 0.62,
    h = 0.9;
  const fridgeW = len > 3.2 ? 0.8 : 0;
  const x0 = -len / 2,
    x1 = len / 2 - fridgeW;
  const runLen = x1 - x0;
  // pastki shkaflar
  b.box(cab, runLen, h - 0.1, d - 0.04, (x0 + x1) / 2, 0.1 + (h - 0.1) / 2, d / 2 - 0.02);
  b.box('metalBlack', runLen, 0.1, d - 0.1, (x0 + x1) / 2, 0.05, d / 2 - 0.08);
  const doors = Math.max(2, Math.round(runLen / 0.6));
  for (let i = 1; i < doors; i++) b.box('carbon', 0.006, h - 0.14, 0.005, x0 + (runLen / doors) * i, 0.12 + (h - 0.14) / 2, d - 0.035);
  for (let i = 0; i < doors; i++) b.box('steel', 0.18, 0.012, 0.02, x0 + (runLen / doors) * (i + 0.5), h - 0.09, d - 0.025);
  // stoleshnitsa
  b.box('marble', runLen + 0.02, 0.04, d, (x0 + x1) / 2, h + 0.02, d / 2);
  // fartuk (backsplash)
  b.box('marble', runLen, 0.6, 0.02, (x0 + x1) / 2, h + 0.34, 0.01);
  // rakovina va jo'mrak
  const sx = opts.sinkX ?? x0 + runLen * 0.3;
  b.box('steel', 0.7, 0.012, 0.44, sx, h + 0.045, d / 2 + 0.02);
  b.box('blackGlass', 0.62, 0.01, 0.36, sx, h + 0.05, d / 2 + 0.02);
  b.cyl('steel', 0.015, 0.02, 0.32, sx, h + 0.2, 0.12, 10);
  b.box('steel', 0.025, 0.025, 0.22, sx, h + 0.36, 0.22);
  // plita va duxovka
  const cx = x0 + runLen * 0.72;
  b.box('blackGlass', 0.62, 0.01, 0.52, cx, h + 0.045, d / 2);
  for (const [ox, oz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) b.add(new THREE.RingGeometry(0.06, 0.08, 20), 'steel', { x: cx + ox, y: h + 0.052, z: d / 2 + oz, rx: -Math.PI / 2 });
  b.box('blackGlass', 0.58, 0.5, 0.01, cx, 0.45, d - 0.015);
  b.box('steel', 0.5, 0.02, 0.03, cx, 0.68, d - 0.005);
  // so'rg'ich: shiftgacha quvur. Deraza tomonda — deraza oldida turmasin, plita ichidagi (downdraft) so'rg'ich
  if (!opts.window) {
    b.box('steel', 0.7, 0.08, 0.48, cx, 1.62, 0.26);
    b.box('steel', 0.26, 2.95 - 1.66, 0.24, cx, (1.66 + 2.95) / 2, 0.13);
  } else b.box('steel', 0.6, 0.012, 0.06, cx, h + 0.046, 0.12);
  // yuqori shkaflar
  if (!opts.window) {
    for (const [a, z] of [[x0, cx - 0.4], [cx + 0.4, x1]]) {
      if (z - a < 0.3) continue;
      b.box(cab, z - a, 0.75, 0.36, (a + z) / 2, 1.95, 0.18);
      b.box('led', z - a - 0.04, 0.01, 0.02, (a + z) / 2, 1.57, 0.3);
    }
  }
  // muzlatkich
  if (fridgeW && opts.out) {
    // ochiladigan muzlatkich: korpus ichi yorug', tokchalarda mahsulotlar; eshigi alohida (interior.js aylantiradi)
    const fx = x1 + fridgeW / 2,
      t = 0.04,
      fd = d - 0.06;
    b.box(cab, fridgeW, 2.3, t, fx, 1.15, t / 2);
    for (const s of [-1, 1]) b.box(cab, t, 2.3, fd, fx + s * (fridgeW / 2 - t / 2), 1.15, fd / 2);
    b.box(cab, fridgeW, t, fd, fx, 2.3 - t / 2, fd / 2);
    b.box(cab, fridgeW, 0.1, fd, fx, 0.05, fd / 2);
    b.box(FRIDGE_IN, fridgeW - 2 * t, 2.14, 0.01, fx, 1.17, t + 0.006);
    b.box(cab, fridgeW - 2 * t, 0.05, fd - 0.02, fx, 1.62, fd / 2); // muzlatgich bo'limi ajratgichi
    for (const y of [0.55, 0.95, 1.3, 1.95]) b.box('glassRail', fridgeW - 2 * t, 0.012, fd - 0.06, fx, y, fd / 2);
    // mahsulotlar: idishlar, shishalar, mevalar
    const fr = rng(Math.round(len * 100));
    for (const y of [0.106, 0.55, 0.95, 1.3]) {
      for (let x = x1 + t + 0.08; x < x1 + fridgeW - t - 0.06; x += 0.13 + fr() * 0.05) {
        const col = FRIDGE_FOOD[Math.floor(fr() * FRIDGE_FOOD.length)];
        const m = matVariant('ceramic', col, { roughness: 0.5 });
        const z = 0.12 + fr() * (fd - 0.26);
        const k = fr();
        const hh = y > 1.2 ? 0.12 + fr() * 0.06 : 0.18 + fr() * 0.08; // eng yuqori tokcha past (ajratgich bor)
        if (k < 0.45) b.cyl(m, 0.035, 0.035, hh, x, y + hh / 2 + 0.006, z, 10);
        else if (k < 0.7) b.box(m, 0.1, 0.07 + fr() * 0.04, 0.12, x, y + 0.06, z);
        else b.sphere(m, 0.045, x, y + 0.051, z, { seg: 8, segY: 6 });
      }
    }
    opts.out.fridge = { x: x1 + fridgeW, w: fridgeW, d: fd, h: 2.3, cab };
  } else if (fridgeW) {
    b.box(cab, fridgeW, 2.3, d, x1 + fridgeW / 2, 1.15, d / 2);
    b.box('steel', 0.02, 0.9, 0.03, x1 + 0.08, 1.2, d + 0.01);
    b.box('carbon', 0.005, 2.2, 0.005, x1 + 0.002, 1.15, d);
  }
  if (opts.out) Object.assign(opts.out, { stove: { x: cx, y: h + 0.05, z: d / 2 }, x0, x1: len / 2, d });
  // dekor
  b.cyl('walnut', 0.18, 0.18, 0.02, x0 + 0.35, h + 0.05, 0.3, 24);
  b.cyl('ceramic', 0.05, 0.05, 0.16, x0 + 0.6, h + 0.12, 0.18, 12);
  plantSmall(b, x1 - 0.25, h + 0.04, 0.22);
}

export function plantSmall(b, x, y, z) {
  b.cyl('potWhite', 0.07, 0.055, 0.14, x, y + 0.07, z, 14);
  for (let i = 0; i < 6; i++) b.plane('plantLeaves', 0.22, 0.22, x + Math.cos(i) * 0.04, y + 0.2 + (i % 3) * 0.04, z + Math.sin(i) * 0.04, { rx: i, ry: i * 1.7, ownUV: true });
}

export function island(b, len) {
  const d = 1.0,
    h = 0.92;
  b.box('cabinetDark', len - 0.1, h - 0.1, d - 0.25, 0, 0.1 + (h - 0.1) / 2, -0.08);
  b.box('metalBlack', len - 0.2, 0.1, d - 0.35, 0, 0.05, -0.08);
  b.box('marble', len, 0.05, d, 0, h + 0.025, 0);
  b.box('marble', 0.05, h, d, -len / 2 + 0.025, h / 2, 0);
  b.box('marble', 0.05, h, d, len / 2 - 0.025, h / 2, 0);
  // fruktlar kosasi
  b.cyl('walnut', 0.16, 0.1, 0.07, 0.3, h + 0.085, -0.1, 20);
  for (let i = 0; i < 4; i++) b.sphere(i % 2 ? 'flowerYellow' : 'flowerRed', 0.045, 0.27 + (i % 2) * 0.07, h + 0.15, -0.12 + (i > 1 ? 0.06 : 0), { seg: 8, segY: 6 });
}

export function stool(b) {
  b.cyl('leather', 0.19, 0.17, 0.07, 0, 0.72, 0, 20);
  b.cyl('metalBlack', 0.02, 0.025, 0.7, 0, 0.36, 0, 8);
  b.add(new THREE.TorusGeometry(0.15, 0.012, 6, 20), 'metalBlack', { y: 0.3, rx: Math.PI / 2 });
  b.cyl('metalBlack', 0.2, 0.22, 0.02, 0, 0.01, 0, 20);
}

export function chair(b, seat = 'fabricSand') {
  b.rbox(seat, 0.46, 0.07, 0.46, 0.02, 0, 0.46, 0);
  b.rbox(seat, 0.44, 0.42, 0.06, 0.02, 0, 0.72, -0.2, 0, { rx: -0.1 });
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) b.cyl('oak', 0.017, 0.014, 0.44, sx, 0.22, sz, 6);
}

export function diningTable(b, len = 2.0, r = rng(8)) {
  const d = 0.95;
  b.rbox('oak', len, 0.05, d, 0.01, 0, 0.75, 0);
  for (const sx of [-1, 1]) {
    b.box('oak', 0.07, 0.72, d - 0.2, sx * (len / 2 - 0.2), 0.36, 0);
  }
  b.box('oak', len - 0.4, 0.05, 0.08, 0, 0.4, 0);
  const n = len > 1.8 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (len / n) * (i + 0.5);
    b.push(x, 0, -d / 2 - 0.15, 0);
    chair(b);
    b.pop();
    b.push(x, 0, d / 2 + 0.15, Math.PI);
    chair(b);
    b.pop();
  }
  // dasturxon yo'li va vazalar
  b.box('fabricWhite', len * 0.7, 0.005, 0.35, 0, 0.778, 0);
  b.cyl('ceramic', 0.06, 0.08, 0.25, 0.15, 0.9, 0, 16);
  b.cyl('book3', 0.05, 0.06, 0.18, -0.2, 0.86, 0.05, 16);
  void r;
}

const shadeMats = new Map();
/** Abajur materiali ikki tomonlama: pastdan qaralganda ichki yuzasi ham ko'rinadi (aks holda "teshik" bo'lib qolardi) */
function shadeMat(key) {
  if (!shadeMats.has(key)) {
    const m = mat(key).clone();
    m.side = THREE.DoubleSide;
    shadeMats.set(key, m);
  }
  return shadeMats.get(key);
}

export function pendant(b, y, ceil, key = 'metalBlack') {
  b.cyl('carbon', 0.004, 0.004, ceil - y - 0.1, 0, (ceil + y + 0.1) / 2, 0, 4);
  b.add(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat(key), { y: y - 0.02 });
  b.cyl(key, 0.025, 0.03, 0.06, 0, y + 0.17, 0, 10); // patron qopqog'i
  b.cyl('cabinetWhite', 0.06, 0.06, 0.012, 0, ceil - 0.006, 0, 16); // shiftdagi rozetka
  // lampochka abajur ichida (ilgari abajur ostida osilib qolardi)
  b.sphere('bulb', 0.045, 0, y + 0.04, 0, { seg: 10, segY: 6 });
}

export function ceilingLamp(b, ceil) {
  b.cyl('cabinetWhite', 0.28, 0.3, 0.05, 0, ceil - 0.025, 0, 32);
  b.cyl('bulb', 0.24, 0.24, 0.01, 0, ceil - 0.055, 0, 32);
}

// ───────────── Yotoqxona ─────────────
export function bed(b, w = 1.8, master = true) {
  const L = 2.15;
  const head = master ? 'fabricGrey' : 'fabricSand';
  b.rbox(head, w + 0.3, 1.15, 0.12, 0.04, 0, 0.58, 0.06);
  b.rbox(head, w + 0.06, 0.32, L, 0.04, 0, 0.18, L / 2 + 0.1);
  b.rbox('fabricWhite', w, 0.26, L - 0.06, 0.06, 0, 0.45, L / 2 + 0.11);
  // odeyal
  b.rbox('fabricWhite', w + 0.06, 0.09, L * 0.72, 0.045, 0, 0.6, L * 0.63 + 0.1);
  b.rbox(master ? 'fabricRust' : 'fabricBlue', w + 0.1, 0.05, 0.55, 0.025, 0, 0.66, L - 0.2);
  // yostiqlar
  for (const s of [-1, 1]) {
    b.rbox('fabricWhite', w / 2 - 0.12, 0.17, 0.42, 0.08, s * (w / 4), 0.67, 0.42, 0, { rx: -0.35 });
    b.rbox('fabricSand', w / 2 - 0.22, 0.13, 0.35, 0.06, s * (w / 4), 0.68, 0.62, 0, { rx: -0.25 });
  }
}

export function nightstand(b, lamp = true) {
  b.rbox('walnut', 0.5, 0.48, 0.42, 0.01, 0, 0.3, 0.21);
  b.box('brass', 0.12, 0.012, 0.02, 0, 0.36, 0.425);
  legs(b, 'metalBlack', 0.48, 0.38, 0.06, 0.03, 0.012);
  if (lamp) {
    b.cyl('ceramic', 0.06, 0.08, 0.26, 0.05, 0.67, 0.18, 16);
    b.add(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 20, 1, true), 'lampShade', { x: 0.05, y: 0.88, z: 0.18 });
    b.sphere('bulb', 0.03, 0.05, 0.86, 0.18, { seg: 8, segY: 6 });
    b.box('book2', 0.17, 0.03, 0.23, -0.12, 0.555, 0.22, 0.2);
  }
}

export function wardrobe(b, w = 1.8, h = 2.4) {
  const d = 0.6;
  b.box('cabinetWhite', w, h, d, 0, h / 2, d / 2);
  const n = Math.max(2, Math.round(w / 0.5));
  for (let i = 1; i < n; i++) b.box('carbon', 0.006, h - 0.04, 0.005, -w / 2 + (w / n) * i, h / 2, d + 0.001);
  for (let i = 0; i < n; i++) b.box('brass', 0.015, 0.4, 0.02, -w / 2 + (w / n) * (i + 0.5) + ((i % 2 ? -1 : 1) * w) / n / 2.8, 1.1, d + 0.012);
}

export function dresser(b, w = 1.2) {
  b.rbox('oak', w, 0.8, 0.45, 0.01, 0, 0.45, 0.225);
  for (let i = 0; i < 3; i++) b.box('carbon', w - 0.04, 0.005, 0.005, 0, 0.3 + i * 0.25, 0.452);
  legs(b, 'metalBlack', w - 0.04, 0.4, 0.05, 0.03, 0.012);
  b.box('metalBlack', 0.7, 0.9, 0.02, 0, 1.45, 0.01);
  b.box('mirror', 0.64, 0.84, 0.01, 0, 1.45, 0.025);
  b.cyl('ceramic', 0.06, 0.07, 0.2, w / 2 - 0.2, 0.95, 0.22, 14);
}

export function bench(b, w = 1.4) {
  b.rbox('fabricSand', w, 0.12, 0.42, 0.04, 0, 0.44, 0);
  legs(b, 'walnut', w - 0.04, 0.38, 0.4, 0.04, 0.02);
}

export function curtains(b, width, height, r = rng(9)) {
  // to'lqinsimon parda
  const geo = new THREE.PlaneGeometry(width, height, 24, 1);
  const p = geo.attributes.position;
  const ph = r() * 3;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 14 + ph) * 0.045);
  geo.computeVertexNormals();
  b.add(geo, 'fabricWhite', { y: height / 2, z: 0.1 });
}

// ───────────── Ish xonasi ─────────────
export function desk(b, w = 1.5) {
  b.rbox('oak', w, 0.04, 0.7, 0.01, 0, 0.75, 0.35);
  b.box('metalBlack', 0.04, 0.73, 0.6, -w / 2 + 0.06, 0.365, 0.35);
  b.box('metalBlack', 0.04, 0.73, 0.6, w / 2 - 0.06, 0.365, 0.35);
  // monitor, klaviatura
  b.box('metalBlack', 0.68, 0.4, 0.02, 0, 1.15, 0.18);
  b.box('screen', 0.66, 0.38, 0.005, 0, 1.15, 0.192);
  b.box('metalBlack', 0.04, 0.2, 0.04, 0, 0.87, 0.16);
  b.box('metalBlack', 0.22, 0.01, 0.16, 0, 0.775, 0.16);
  b.box('cabinetWhite', 0.42, 0.012, 0.14, 0, 0.776, 0.45);
  b.box('cabinetWhite', 0.07, 0.01, 0.11, 0.3, 0.776, 0.45);
  // stol chirog'i
  b.cyl('metalBlack', 0.07, 0.08, 0.02, w / 2 - 0.2, 0.78, 0.2, 14);
  b.cyl('metalBlack', 0.008, 0.008, 0.4, w / 2 - 0.2, 0.98, 0.2, 6);
  b.add(new THREE.ConeGeometry(0.08, 0.12, 16, 1, true), 'metalBlack', { x: w / 2 - 0.26, y: 1.17, z: 0.24, rz: 0.6 });
  plantSmall(b, -w / 2 + 0.18, 0.77, 0.15);
}

export function officeChair(b) {
  b.rbox('fabricGrey', 0.5, 0.08, 0.5, 0.03, 0, 0.48, 0);
  b.rbox('fabricGrey', 0.46, 0.55, 0.07, 0.03, 0, 0.85, -0.24, 0, { rx: -0.12 });
  b.cyl('metalBlack', 0.025, 0.03, 0.4, 0, 0.25, 0, 8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box('metalBlack', 0.04, 0.03, 0.3, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, a);
  }
}

// ───────────── Hammom ─────────────
export function vanity(b, w = 1.4) {
  const d = 0.5;
  const double = w >= 1.3;
  b.box('oak', w, 0.45, d, 0, 0.62, d / 2);
  b.box('carbon', w - 0.02, 0.005, 0.005, 0, 0.62, d + 0.001);
  b.box('marble', w + 0.02, 0.04, d + 0.02, 0, 0.865, d / 2);
  const sinks = double ? [-w / 4, w / 4] : [0];
  for (const x of sinks) {
    b.add(new THREE.CylinderGeometry(0.2, 0.15, 0.13, 32, 1, true), 'ceramic', { x, y: 0.95, z: d / 2 + 0.04 });
    b.add(new THREE.CircleGeometry(0.15, 24), 'ceramic', { x, y: 0.892, z: d / 2 + 0.04, rx: -Math.PI / 2 });
    b.cyl('brass', 0.012, 0.012, 0.25, x, 1.0, 0.07, 8);
    b.box('brass', 0.02, 0.02, 0.15, x, 1.12, 0.13);
    // dumaloq oyna (videodagidek)
    b.cyl('brass', 0.37, 0.37, 0.02, x, 1.62, 0.012, 40, { rx: Math.PI / 2 });
    b.cyl('mirror', 0.35, 0.35, 0.01, x, 1.62, 0.025, 40, { rx: Math.PI / 2 });
  }
  // devor chiroqlari
  for (const x of double ? [-w / 2 - 0.05, 0, w / 2 + 0.05] : [-0.5, 0.5]) {
    b.cyl('brass', 0.04, 0.04, 0.03, x, 1.75, 0.02, 12, { rx: Math.PI / 2 });
    b.sphere('lampShade', 0.07, x, 1.75, 0.1, { seg: 12, segY: 10 });
  }
  b.cyl('ceramic', 0.04, 0.04, 0.12, w / 2 - 0.12, 0.945, 0.15, 12);
  plantSmall(b, -w / 2 + 0.14, 0.885, 0.13);
}

export function bathtub(b) {
  // erkin turuvchi oval vanna
  const geo = new THREE.CapsuleGeometry(0.36, 1.0, 8, 24);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, 0.82, 1);
  b.add(geo, 'ceramic', { y: 0.3, z: 0.42, sz: 1.0 });
  b.add(new THREE.CapsuleGeometry(0.3, 0.9, 6, 20).rotateZ(Math.PI / 2).scale(1, 0.1, 0.9), 'poolWater', { y: 0.55, z: 0.42 });
  b.box('wallTile', 1.76, 0.02, 0.8, 0, 0.0, 0.42);
  // pol jo'mragi
  b.cyl('brass', 0.016, 0.016, 0.95, 0.95, 0.475, 0.42, 8);
  b.box('brass', 0.03, 0.03, 0.2, 0.95, 0.93, 0.34);
  // sochiq
  b.rbox('fabricWhite', 0.04, 0.6, 0.4, 0.015, -0.95, 0.65, 0.42);
}

export function shower(b, w = 1.0, d = 1.1) {
  b.box('floorStone', w, 0.03, d, 0, 0.015, d / 2);
  b.box('showerGlass', 0.01, 2.0, d, w / 2, 1.03, d / 2);
  b.box('showerGlass', w * 0.55, 2.0, 0.01, w / 2 - w * 0.275, 1.03, d);
  b.box('brass', 0.015, 2.0, 0.015, w / 2, 1.03, d);
  b.cyl('brass', 0.012, 0.012, 0.35, 0, 2.15, 0.17, 8, { rx: Math.PI / 2 });
  b.cyl('brass', 0.12, 0.12, 0.012, 0, 2.12, 0.34, 24);
  b.box('brass', 0.08, 0.14, 0.03, 0, 1.1, 0.015);
  b.cyl('steel', 0.04, 0.04, 0.005, 0, 0.033, d / 2, 12);
}

export function toilet(b) {
  b.box('wallTile', 0.5, 1.1, 0.18, 0, 0.55, 0.09);
  b.box('brass', 0.2, 0.12, 0.01, 0, 1.0, 0.185);
  const bowl = new THREE.CapsuleGeometry(0.18, 0.2, 6, 16);
  bowl.rotateX(Math.PI / 2);
  bowl.scale(1, 0.9, 1);
  b.add(bowl, 'ceramic', { y: 0.38, z: 0.42 });
  b.rbox('ceramic', 0.38, 0.03, 0.5, 0.012, 0, 0.47, 0.43);
}

export function towelRail(b) {
  for (let i = 0; i < 4; i++) b.cyl('brass', 0.01, 0.01, 0.55, 0, 0.6 + i * 0.25, 0.06, 8, { rz: Math.PI / 2 });
  b.cyl('brass', 0.012, 0.012, 0.9, -0.28, 1.0, 0.03, 8);
  b.cyl('brass', 0.012, 0.012, 0.9, 0.28, 1.0, 0.03, 8);
  b.rbox('fabricWhite', 0.45, 0.5, 0.04, 0.015, 0, 1.15, 0.08);
}

// ───────────── Kirish zali ─────────────
export function consoleTable(b, w = 1.2) {
  b.rbox('walnut', w, 0.04, 0.36, 0.008, 0, 0.82, 0.18);
  b.box('metalBlack', 0.03, 0.8, 0.3, -w / 2 + 0.06, 0.4, 0.18);
  b.box('metalBlack', 0.03, 0.8, 0.3, w / 2 - 0.06, 0.4, 0.18);
  b.cyl('brass', 0.42, 0.42, 0.02, 0, 1.55, 0.012, 40, { rx: Math.PI / 2 });
  b.cyl('mirror', 0.4, 0.4, 0.01, 0, 1.55, 0.025, 40, { rx: Math.PI / 2 });
  b.cyl('ceramic', 0.08, 0.1, 0.3, w / 2 - 0.2, 0.99, 0.16, 16);
  b.box('walnut', 0.24, 0.03, 0.14, -w / 2 + 0.25, 0.855, 0.18);
}

export function coatBench(b) {
  b.rbox('oak', 1.0, 0.05, 0.38, 0.01, 0, 0.46, 0.2);
  b.box('oak', 1.0, 0.03, 0.34, 0, 0.12, 0.2);
  for (const sx of [-0.46, 0.46]) b.box('oak', 0.04, 0.46, 0.36, sx, 0.23, 0.2);
  b.box('oak', 1.0, 0.06, 0.04, 0, 1.75, 0.02);
  for (let i = 0; i < 4; i++) b.cyl('brass', 0.012, 0.012, 0.08, -0.36 + i * 0.24, 1.72, 0.07, 6, { rx: Math.PI / 2 });
  b.rbox('fabricBlue', 0.36, 0.7, 0.12, 0.04, -0.24, 1.36, 0.1);
  b.rbox('fabricSand', 0.34, 0.6, 0.1, 0.04, 0.24, 1.4, 0.09);
}

// ───────────── Garaj ─────────────
export function garageShelves(b, w = 2.4, r = rng(11)) {
  const d = 0.5,
    h = 2.0;
  for (const sx of [-w / 2 + 0.02, w / 2 - 0.02]) for (const sz of [0.03, d - 0.03]) b.box('metalBlack', 0.03, h, 0.03, sx, h / 2, sz);
  for (let s = 0; s < 4; s++) {
    const y = 0.25 + s * 0.55;
    b.box('steel', w, 0.025, d, 0, y, d / 2);
    let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.4) {
      const bw = 0.3 + r() * 0.25,
        bh = 0.2 + r() * 0.2;
      b.box(r() < 0.5 ? 'book3' : 'potConcrete', bw, bh, 0.38, x + bw / 2, y + 0.0125 + bh / 2, d / 2);
      x += bw + 0.06 + r() * 0.15;
    }
  }
}

export function workbench(b, w = 1.8) {
  b.box('oak', w, 0.06, 0.65, 0, 0.9, 0.33);
  legs(b, 'metalBlack', w, 0.6, 0.87, 0.04, 0.025);
  b.box('oak', w, 0.03, 0.55, 0, 0.25, 0.33);
  b.box('cabinetWhite', w, 0.9, 0.02, 0, 1.5, 0.01);
  for (let i = 0; i < 7; i++) b.box('tool', 0.05, 0.22 + (i % 3) * 0.06, 0.03, -w / 2 + 0.2 + i * 0.22, 1.5, 0.04);
  b.box('tool', 0.45, 0.22, 0.25, w / 2 - 0.35, 1.04, 0.3);
}

export function ledTube(b, len) {
  b.box('cabinetWhite', len + 0.04, 0.05, 0.1, 0, 0, 0);
  b.box('bulb', len, 0.02, 0.06, 0, -0.03, 0);
}
