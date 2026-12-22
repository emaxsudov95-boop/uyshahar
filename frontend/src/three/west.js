// Yangi shahar: g'arbdagi ko'p qavatli tuman (ko'chalar, uylar, markaziy maydon, park, maktab, savdo markazi),
// shahar bilan bog'laydigan uchta yo'l va stadion. Uylar sotilmaydi (uchastkalar — eski shaharda va qishloqda).
import * as THREE from 'three';
import {
  BRIDGE, EDGE_N, EDGE_S, EDGE_X, HOLES, LINK_Z, PLOT_W, ROAD_W, ROADS_Z, SIDEWALK_W, STADIUM, STREETS_W, WEST_BLOCKS, WEST_EDGE, WEST_X, WEST_YARD,
} from './layout.js';
import { SKYLINE_BOXES, addLamp, bench, buildTrafficLights, canvasMat, lamp, lampGrid, roadGrid, roadMarkings, sideStrip, sidewalkRing } from './city.js';
import { matVariant } from './materials.js';

const SW = 0.15;
const half = ROAD_W / 2;
const box = (x1, x2, z1, z2) => SKYLINE_BOXES.push({ x1, x2, z1, z2 });

export function buildWest(b, trees, r) {
  // ── ko'chalar ──
  roadGrid(b, WEST_X, ROADS_Z);
  buildTrafficLights(b, WEST_X, STREETS_W);
  lampGrid(b, WEST_X, ROADS_Z);
  for (const bl of WEST_BLOCKS) sidewalkRing(b, bl.x, bl.z, PLOT_W / 2, PLOT_W / 2 + SIDEWALK_W);
  const E = WEST_EDGE,
    w = SIDEWALK_W;
  b.ground('sidewalk', E.x1 - w, E.x2 + w, EDGE_N - w, EDGE_N, SW, SW);
  b.ground('sidewalk', E.x1 - w, E.x2 + w, EDGE_S, EDGE_S + w, SW, SW);
  b.ground('sidewalk', E.x1 - w, E.x1, EDGE_N, EDGE_S, SW, SW);
  sideStrip(b, E.x2, E.x2 + w, EDGE_N, EDGE_S);
  links(b, trees);
  // ── kvartallar ──
  for (const bl of WEST_BLOCKS) {
    const y = WEST_YARD[bl.type];
    const h = PLOT_W / 2;
    const key = bl.type === 'square' ? 'stoneSlabs' : bl.type === 'plaza' || bl.type === 'bazaar' ? 'pavers' : 'lawn';
    b.ground(key, bl.x - h, bl.x + h, bl.z - h, bl.z + h, y, y > 0.1 ? y : 0, HOLES);
    BLOCK[bl.type](b, trees, r, bl, y);
  }
  stadium(b, trees);
}

/** Shahar bilan bog'laydigan yo'llar: asfalt, chiziqlar, trotuar, chiroqlar, daraxtlar */
function links(b, trees) {
  const x1 = WEST_EDGE.x2,
    x2 = -EDGE_X;
  LINK_Z.forEach((z, i) => {
    const last = i === LINK_Z.length - 1;
    // Sohil ko'chasining ko'prikkacha qismi shahar bilan birga qurilgan (city.js → buildBridge)
    const to = last ? BRIDGE.x - half : x2;
    b.ground('asphalt', x1, to, z - half, z + half, 0.02);
    roadMarkings(b, 'x', (x1 + to) / 2, z, to - x1);
    for (const s of last ? [-1] : [-1, 1]) {
      const a = z + s * half,
        c = z + s * (half + SIDEWALK_W);
      b.ground('sidewalk', x1 + SIDEWALK_W, x2 - SIDEWALK_W, Math.min(a, c), Math.max(a, c), SW, SW);
      b.box('curb', x2 - x1 - SIDEWALK_W * 2, SW + 0.03, 0.16, (x1 + x2) / 2, (SW + 0.03) / 2, a + s * 0.08);
    }
    const X1 = x1 + 18;
    for (let x = X1, k = 0; x < x2 - 12; x += 13, k++) {
      const s = k % 2 ? 1 : -1;
      if (last && s > 0) continue;
      lamp(b, x, z + s * (half + 0.6), s > 0 ? Math.PI : 0);
      trees.add('round', x + 6.5, z + s * (half + SIDEWALK_W + 2.6), 0.85, 0);
      trees.add('round', x, z + s * (half + SIDEWALK_W + 2.2), 0.9, 0);
    }
  });
}

// ─────────── Ko'p qavatli uy ───────────
const WALLS = [0xf3e7d2, 0xe8ded0, 0xdfe6ea, 0xf0dcc8, 0xe4e8dc];
const ACCENT = [0xc46a42, 0x3f7f93, 0x5d7f4c, 0x9a5540, 0x40608c];

/** Devor: UV metrda (qavat balandligi 3 m — tekstura qavatlari bilan mos) */
function walls(b, key, w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      const L = f < 2 ? d : w;
      if (f === 2 || f === 3) uv.setXY(i, 0.02, 0.02);
      else uv.setXY(i, uv.getX(i) * Math.round(L / 3) * 3, uv.getY(i) * h);
    }
  b.add(g, key, { x, y: y + h / 2, z, ownUV: true });
}

/**
 * Turar joy binosi: w×d m, n qavat; old tomoni — +z (s=1) yoki −z (s=−1). Birinchi qavat — do'konlar yoki yo'laklar.
 */
function house(b, i, x, z, w, d, n, y, { s = 1, shops = false } = {}) {
  const wall = matVariant('panelWall', WALLS[i % WALLS.length]);
  const acc = matVariant('trimWhite', ACCENT[i % ACCENT.length], { roughness: 0.75 });
  const base = 4.2,
    H = n * 3;
  // sokol (birinchi qavat)
  if (shops) b.box('glassCityLit', w - 0.3, base - 0.4, d - 0.3, x, y + (base - 0.4) / 2, z);
  else {
    b.box('concrete', w, 1.0, d, x, y + 0.5, z);
    walls(b, wall, w - 0.02, 3, d - 0.02, x, y + 1.0, z);
  }
  b.box('concreteDark', w + 0.2, 0.5, d + 0.2, x, y + 0.25, z);
  b.box(acc, w + 0.5, 0.45, d + 0.5, x, y + base - 0.2, z);
  walls(b, wall, w, H, d, x, y + base, z);
  // tom: parapet, lift xonasi, antenna
  const top = y + base + H;
  for (const [bw, bd, dx, dz] of [[w + 0.3, 0.3, 0, d / 2], [w + 0.3, 0.3, 0, -d / 2], [0.3, d, w / 2, 0], [0.3, d, -w / 2, 0]]) b.box('trimWhite', bw, 1.0, bd, x + dx, top + 0.5, z + dz);
  b.box('roofFlat', w, 0.12, d, x, top + 0.06, z);
  b.box('concrete', 5, 2.6, 4, x - w * 0.18, top + 1.3, z);
  b.box('metalBlack', 0.08, 4.5, 0.08, x + w * 0.28, top + 2.2, z);
  // baland uylarda bitta burchak bo'ylab neon chiziq va tom hoshiyasi
  if (n > 12) {
    const c = ['neonPink', 'neonCyan', 'neonViolet', 'neonAmber'][i % 4];
    for (const e of [-1, 1]) b.box(c, 0.22, H + 1, 0.22, x + e * (w / 2 + 0.16), y + base + (H + 1) / 2, z + s * (d / 2 + 0.16));
    b.box(c, w + 0.7, 0.18, 0.18, x, top + 1.02, z + s * (d / 2 + 0.2));
  }
  // rangli vertikal ustunlar va balkonlar (old va orqa tomonda)
  const bays = Math.max(2, Math.round(w / 9));
  const step = w / bays;
  for (let k = 0; k < bays; k++) {
    const bx = x - w / 2 + step * (k + 0.5);
    for (const e of [-1, 1]) {
      const fz = z + e * (d / 2);
      for (let f = 0; f < n; f++) {
        const by = y + base + f * 3;
        b.box('concrete', 3.0, 0.14, 1.25, bx, by + 0.07, fz + e * 0.62); // plita
        b.box(f % 2 ? acc : 'glassRail', 3.0, 0.95, 0.06, bx, by + 0.6, fz + e * 1.22);
        for (const sx of [-1, 1]) b.box('trimWhite', 0.07, 1.05, 1.22, bx + sx * 1.47, by + 0.6, fz + e * 0.62);
      }
    }
  }
  // yo'laklar (kirish eshiklari): soyabon, zinapoya, chiroq
  if (!shops)
    for (let k = 0; k < bays - 1 || k < 1; k++) {
      const ex = x - w / 2 + step * (k + 1);
      const ez = z + s * (d / 2);
      b.box(acc, 3.2, 0.2, 2.0, ex, y + 3.1, ez + s * 1.0);
      for (const sx of [-1, 1]) b.box('lampPole', 0.1, 3.0, 0.1, ex + sx * 1.45, y + 1.5, ez + s * 1.85);
      b.box('doorDark', 1.9, 2.5, 0.12, ex, y + 1.4, ez + s * 0.02);
      b.box('glassCityLit', 0.6, 1.5, 0.14, ex + 0.45, y + 1.6, ez + s * 0.03);
      b.box('stoneSlabs', 3.4, 0.2, 2.2, ex, y + 0.1, ez + s * 1.1);
      b.box('lampHead', 0.9, 0.06, 0.25, ex, y + 2.96, ez + s * 0.9);
      addLamp(ex, ez + s * 1.2, y + 2.95, 2.95, 5, 16);
    }
  else {
    b.box(acc, w + 0.2, 0.12, 1.8, x, y + base - 0.75, z + s * (d / 2 + 0.8));
    for (let k = 0; k <= Math.round(w / 4); k++) b.box('frameBlack', 0.14, base - 0.4, 0.16, x - w / 2 + 0.2 + (k * (w - 0.4)) / Math.round(w / 4), y + (base - 0.4) / 2, z + s * (d / 2 - 0.12));
  }
  box(x - w / 2 - 0.2, x + w / 2 + 0.2, z - d / 2 - 0.2, z + d / 2 + 0.2);
}

function playground(b, x, z, y) {
  const red = matVariant('trimWhite', 0xd23f33),
    blue = matVariant('trimWhite', 0x2f74c0),
    yel = matVariant('trimWhite', 0xf2b92f),
    grn = matVariant('trimWhite', 0x4aa35a);
  b.flat(matVariant('concrete', 0xc7775a), 15, 9, x, y + 0.015, z);
  // belanchak
  b.push(x - 5, y, z);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(blue, 0.09, 2.7, 0.09, s * 1.9, 1.28, e * 0.55, 0, { rx: e * 0.4 });
  b.box(red, 4.0, 0.1, 0.1, 0, 2.5, 0);
  for (const s of [-0.9, 0.9]) {
    b.box(yel, 0.5, 0.05, 0.26, s, 0.5, 0);
    for (const q of [-0.22, 0.22]) b.box('metalRail', 0.02, 2.0, 0.02, s + q, 1.5, 0);
  }
  b.pop();
  // sirpanchiq va minoracha
  b.push(x + 2.2, y, z, 0.5);
  for (const sx of [-0.75, 0.75]) for (const sz of [-0.75, 0.75]) b.box(grn, 0.1, 2.9, 0.1, sx, 1.45, sz);
  b.box(yel, 1.7, 0.09, 1.7, 0, 1.45, 0);
  b.add(new THREE.ConeGeometry(1.4, 0.9, 4), red, { x: 0, y: 3.3, z: 0, ry: Math.PI / 4 });
  b.box(red, 0.7, 0.06, 3.0, 0, 0.78, 2.2, 0, { rx: 0.5 });
  for (const sx of [-0.36, 0.36]) b.box(blue, 0.05, 0.2, 3.0, sx, 0.88, 2.2, 0, { rx: 0.5 });
  for (let k = 0; k < 5; k++) b.box(blue, 0.8, 0.05, 0.08, 0, 0.25 + k * 0.28, -0.95);
  b.pop();
  // arg'imchoq-taxta
  b.box(grn, 0.16, 0.5, 0.3, x + 5.6, y + 0.25, z - 2.4);
  b.box(yel, 0.28, 0.06, 2.8, x + 5.6, y + 0.52, z - 2.4, 0, { rx: 0.12 });
  box(x + 1.1, x + 3.3, z - 1.1, z + 1.1);
}

const yardLamp = (b, x, z, y) => {
  b.cyl('lampPole', 0.06, 0.08, 3.6, x, y + 1.8, z, 8);
  b.sphere('lampHead', 0.24, x, y + 3.7, z, { seg: 10, segY: 8 });
  addLamp(x, z, y + 3.7, 3.6, 9, 26);
};

/** Hovlidagi turargoh chiziqlari */
function parkingRow(b, x, z, n, y) {
  b.flat('asphalt', n * 2.7 + 0.6, 5.2, x, y + 0.012, z);
  for (let k = 0; k <= n; k++) b.flat('roadLine', 0.1, 4.8, x - (n * 2.7) / 2 + k * 2.7, y + 0.022, z);
}

const BLOCK = {
  flats(b, trees, r, bl, y) {
    const n = 8 + (bl.i % 3);
    house(b, bl.i, bl.x, bl.z - 18.5, 45, 12, n, y, { s: 1 });
    house(b, bl.i + 2, bl.x, bl.z + 18.5, 45, 12, n - 2, y, { s: -1, shops: false });
    b.ground('pavers', bl.x - 25, bl.x + 25, bl.z - 11.5, bl.z - 8.8, y + 0.03);
    b.ground('pavers', bl.x - 25, bl.x + 25, bl.z + 8.8, bl.z + 11.5, y + 0.03);
    b.ground('pavers', bl.x - 1.2, bl.x + 1.2, bl.z - 8.8, bl.z + 8.8, y + 0.025);
    playground(b, bl.x + 12.5, bl.z, y);
    parkingRow(b, bl.x - 14, bl.z, 7, y);
    for (const s of [-1, 1]) {
      bench(b, bl.x + s * 3.4, y, bl.z - 7.6, 0);
      bench(b, bl.x + s * 3.4, y, bl.z + 7.6, Math.PI);
      yardLamp(b, bl.x + s * 5.4, bl.z + s * 8.0, y);
      for (const q of [-1, 1]) trees.add('round', bl.x + s * 24.5, bl.z + q * 6.5, 0.8, 0);
      trees.add('bush', bl.x + s * 20, bl.z - 11.9, 0.8, 0);
      trees.add('bush', bl.x + s * 8, bl.z + 11.9, 0.8, 0);
    }
  },
  towers(b, trees, r, bl, y) {
    const n = 15 + (bl.i % 4) * 2;
    house(b, bl.i, bl.x - 15, bl.z - 14, 18, 17, n, y, { s: 1, shops: true });
    house(b, bl.i + 1, bl.x + 15, bl.z - 12, 18, 17, n + 4, y, { s: 1, shops: true });
    house(b, bl.i + 3, bl.x - 13, bl.z + 15, 20, 16, n - 4, y, { s: -1, shops: true });
    b.ground('pavers', bl.x - 26, bl.x + 26, bl.z - 1.8, bl.z + 1.8, y + 0.03);
    b.ground('pavers', bl.x - 1.6, bl.x + 1.6, bl.z - 26, bl.z + 26, y + 0.025);
    parkingRow(b, bl.x + 14, bl.z + 21, 8, y);
    for (const [dx, dz] of [[4, 4], [22, 5], [5, 12], [13, 12], [22, 12]]) trees.add(dx > 12 ? 'tall' : 'round', bl.x + dx, bl.z + dz, 0.85, 0);
    for (const dx of [8, 16]) bench(b, bl.x + dx, y, bl.z + 3.6, Math.PI);
    yardLamp(b, bl.x + 2.6, bl.z - 3, y);
    yardLamp(b, bl.x + 24, bl.z + 3, y);
  },
  school(b, trees, r, bl, y) {
    // maktab: 3 qavatli bino, oldida maydon va bayroq; orqada futbol maydonchasi
    const X = bl.x,
      Z = bl.z;
    const wall = matVariant('panelWall', 0xf4dfb4);
    const acc = matVariant('trimWhite', 0x2f6f9c);
    walls(b, wall, 42, 9, 13, X, y + 0.6, Z - 15);
    b.box('concreteDark', 42.3, 0.7, 13.3, X, y + 0.35, Z - 15);
    b.box(acc, 42.6, 0.5, 13.6, X, y + 9.8, Z - 15);
    b.box('roofFlat', 42, 0.2, 13, X, y + 10, Z - 15);
    b.box('concrete', 10, 10.6, 4, X, y + 5.3, Z - 7.2);
    b.box('glassCityLit', 8, 6.5, 0.2, X, y + 5.4, Z - 5.1);
    b.box('doorDark', 3.2, 2.6, 0.2, X, y + 1.5, Z - 5.1);
    b.box('stoneSlabs', 9, 0.3, 2.6, X, y + 0.15, Z - 4);
    const sign = canvasMat(512, 72, (g, w, h) => {
      g.fillStyle = '#1f567c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = '800 40px Manrope, "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('12-MAKTAB', w / 2, h / 2 + 2);
    }, 0.25);
    b.add(new THREE.PlaneGeometry(7.4, 1.04), sign, { x: X, y: y + 9.5, z: Z - 5.17, ownUV: true });
    box(X - 21.4, X + 21.4, Z - 21.8, Z - 8.2);
    box(X - 5, X + 5, Z - 9, Z - 5.1);
    // maydoncha
    b.ground(matVariant('lawn', 0xa8d68a), X - 19, X + 19, Z + 3, Z + 24, y + 0.02);
    const ln = (w, d, x, z) => b.flat('roadLine', w, d, X + x, y + 0.035, Z + 13.5 + z);
    ln(36, 0.1, 0, -9.5);
    ln(36, 0.1, 0, 9.5);
    ln(0.1, 19, -18, 0);
    ln(0.1, 19, 18, 0);
    ln(0.1, 19, 0, 0);
    b.add(new THREE.RingGeometry(2.6, 2.7, 32), 'roadLine', { x: X, y: y + 0.035, z: Z + 13.5, rx: -Math.PI / 2 });
    for (const s of [-1, 1]) {
      const gx = X + s * 18.1;
      for (const q of [-1.5, 1.5]) b.box('trimWhite', 0.1, 2, 0.1, gx, y + 1, Z + 13.5 + q);
      b.box('trimWhite', 0.1, 0.1, 3.1, gx, y + 2, Z + 13.5);
      for (let k = -18; k <= 18; k += 3) b.box('metalRail', 0.06, 1.1, 0.06, X + k, y + 0.55, Z + (s > 0 ? 24.4 : 2.4));
      b.box('metalRail', 36, 0.05, 0.05, X, y + 1.1, Z + (s > 0 ? 24.4 : 2.4));
      bench(b, X + s * 8, y, Z - 2.2, 0);
      trees.add('round', X + s * 13, Z - 2.5, 0.85, 0);
      trees.add('tall', X + s * 23.5, Z + 1, 0.8, 0);
    }
    b.cyl('trimWhite', 0.05, 0.07, 9, X + 8, y + 4.5, Z - 1, 8);
    b.box(matVariant('trimWhite', 0x2f9fd0), 1.7, 0.34, 0.03, X + 8.9, y + 8.6, Z - 1);
    b.box('trimWhite', 1.7, 0.34, 0.03, X + 8.9, y + 8.26, Z - 1);
    b.box(matVariant('trimWhite', 0x3aa856), 1.7, 0.34, 0.03, X + 8.9, y + 7.92, Z - 1);
  },
  square(b, trees, r, bl, y) {
    // markaziy maydon: favvora, yodgorlik ustuni, gulzorlar (metro zinasi shimoliy-sharqda)
    const X = bl.x,
      Z = bl.z;
    b.add(new THREE.CylinderGeometry(7.2, 7.4, 0.6, 40), 'fountainStone', { x: X, y: y + 0.3, z: Z });
    b.add(new THREE.CylinderGeometry(6.7, 6.7, 0.62, 40), 'poolWater', { x: X, y: y + 0.33, z: Z });
    b.add(new THREE.CylinderGeometry(2.2, 2.6, 1.6, 8), 'marble', { x: X, y: y + 0.8, z: Z });
    b.cyl('marble', 0.55, 0.8, 11, X, y + 7.1, Z, 12);
    const gold = matVariant('trimWhite', 0xd2a548, { roughness: 0.28, metalness: 0.8 });
    b.cyl(gold, 1.0, 0.6, 0.5, X, y + 12.8, Z, 16);
    b.sphere(gold, 0.95, X, y + 13.9, Z, { seg: 20, segY: 14 });
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      b.cyl(matVariant('glassRail', 0xffffff), 0.05, 0.02, 2.1, X + Math.cos(a) * 4.4, y + 1.5, Z + Math.sin(a) * 4.4, 6);
    }
    box(X - 7.2, X + 7.2, Z - 7.2, Z + 7.2);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, 1]]) {
      const cx = X + sx * 17,
        cz = Z + sz * 16;
      b.add(new THREE.CylinderGeometry(4, 4.1, 0.4, 28), 'curb', { x: cx, y: y + 0.2, z: cz });
      b.add(new THREE.CircleGeometry(3.8, 28), 'soil', { x: cx, y: y + 0.41, z: cz, rx: -Math.PI / 2 });
      b.add(new THREE.CylinderGeometry(3.6, 3.75, 0.16, 28), 'hedge', { x: cx, y: y + 0.46, z: cz });
      for (let k = 0; k < 90; k++) {
        const a = r() * Math.PI * 2,
          q = Math.sqrt(0.06 + r() * 0.94) * 3.5;
        b.sphere(['flowerRed', 'flowerYellow', 'flowerWhite'][Math.floor(q) % 3], 0.07, cx + Math.cos(a) * q, y + 0.56, cz + Math.sin(a) * q, { seg: 6, segY: 4 });
      }
      box(cx - 4, cx + 4, cz - 4, cz + 4);
      trees.add('round', cx, cz, 1.05, y + 0.3);
      bench(b, cx - sx * 5.4, y, cz, (-sx * Math.PI) / 2);
      yardLamp(b, cx, cz - sz * 5.6, y);
    }
    for (const s of [-1, 1]) {
      bench(b, X + s * 4, y, Z + 9.6, 0);
      bench(b, X + s * 4, y, Z - 9.6, Math.PI);
      trees.add('tall', X + s * 25.5, Z + 8, 0.75, y);
      trees.add('tall', X + s * 25.5, Z - 6, 0.75, y);
    }
    yardLamp(b, X + 9, Z - 23.5, y);
  },
  park(b, trees, r, bl, y) {
    const X = bl.x,
      Z = bl.z;
    b.ground('pavers', X - 27, X + 27, Z - 1.5, Z + 1.5, y + 0.05, 0.05);
    b.ground('pavers', X - 1.5, X + 1.5, Z - 27, Z + 27, y + 0.052, 0.05);
    b.add(new THREE.CircleGeometry(6, 36), 'pavers', { x: X, y: y + 0.054, z: Z, rx: -Math.PI / 2 });
    // ayvon (besedka)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.cyl('deckWood', 0.11, 0.13, 3, X + Math.cos(a) * 2.9, y + 1.5, Z + Math.sin(a) * 2.9, 8);
    }
    b.add(new THREE.ConeGeometry(3.9, 1.7, 8), matVariant('roofTiles', 0x8c4a34), { x: X, y: y + 3.85, z: Z });
    b.add(new THREE.CylinderGeometry(3.2, 3.2, 0.12, 8), 'deckWood', { x: X, y: y + 0.1, z: Z });
    box(X - 2.9, X + 2.9, Z - 2.9, Z + 2.9);
    // hovuzcha
    b.add(new THREE.CylinderGeometry(6.2, 6.4, 0.35, 32), 'fountainStone', { x: X + 14, y: y + 0.17, z: Z + 14 });
    b.add(new THREE.CylinderGeometry(5.8, 5.8, 0.36, 32), 'poolWater', { x: X + 14, y: y + 0.19, z: Z + 14 });
    box(X + 7.8, X + 20.2, Z + 7.8, Z + 20.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1]])
      for (let k = 0; k < 6; k++) trees.add(k % 3 === 2 ? 'tall' : 'round', X + sx * (6 + r() * 18), Z + sz * (6 + r() * 18), 0.85 + r() * 0.35, 0);
    for (const s of [-1, 1]) {
      bench(b, X + s * 9, y, Z - 2.6, 0);
      bench(b, X + s * 9, y, Z + 2.6, Math.PI);
      bench(b, X - 2.6, y, Z + s * 13, Math.PI / 2);
      yardLamp(b, X + s * 12, Z + s * 2.6, y);
      yardLamp(b, X - s * 2.6, Z + s * 17, y);
    }
  },
  plaza(b, trees, r, bl, y) {
    // savdo-ko'ngilochar markaz: shisha bino, oldida maydon
    const X = bl.x,
      Z = bl.z;
    b.box('glassCityLit', 44, 11, 24, X, y + 5.5, Z - 10);
    b.box('trimWhite', 45.5, 1.4, 25.5, X, y + 11.6, Z - 10);
    b.box('roofFlat', 44, 0.3, 24, X, y + 12.4, Z - 10);
    for (let k = -5; k <= 5; k++) b.box('towerFrame', 0.22, 11, 0.4, X + k * 4.2, y + 5.5, Z + 2.1);
    b.box('towerFrame', 44.4, 0.3, 0.4, X, y + 5.4, Z + 2.1);
    b.box('frameBlack', 11, 0.35, 4, X, y + 4.2, Z + 4);
    b.box('lampHead', 10.4, 0.04, 3.5, X, y + 4.0, Z + 4);
    addLamp(X, Z + 4.5, y + 4, 4, 10, 40);
    const sign = canvasMat(1024, 128, (g, w, h) => {
      g.fillStyle = '#10222c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#7fe0ea';
      g.font = '800 74px Manrope, "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.letterSpacing = '8px';
      g.fillText('YANGI SHAHAR PLAZA', w / 2, h / 2 + 4, w - 60);
    }, 0.9);
    b.add(new THREE.PlaneGeometry(20, 2.5), sign, { x: X, y: y + 9.4, z: Z + 2.34, ownUV: true });
    box(X - 22.4, X + 22.4, Z - 22.4, Z + 2.5);
    for (const s of [-1, 1]) {
      b.box('fountainStone', 9, 0.5, 2.6, X + s * 14, y + 0.25, Z + 14);
      b.box('soil', 8.5, 0.06, 2.1, X + s * 14, y + 0.5, Z + 14);
      box(X + s * 14 - 4.5, X + s * 14 + 4.5, Z + 12.7, Z + 15.3);
      for (const q of [-3, 0, 3]) trees.add('bush', X + s * 14 + q, Z + 14, 0.8, y + 0.4);
      bench(b, X + s * 14, y, Z + 17.2, 0);
      trees.add('palm', X + s * 23, Z + 22, 0.8, y);
      trees.add('palm', X + s * 6, Z + 22, 0.8, y);
      yardLamp(b, X + s * 8, Z + 10, y);
    }
  },
  bazaar(b, trees, r, bl, y) {
    // SENSEY BOZORI: o'rtada ko'k gumbazli savdo zali, atrofida soyabonli rastalar (meva, sabzavot, non, ziravor)
    const X = bl.x,
      Z = bl.z;
    const sand = matVariant('panelWall', 0xead6ae);
    const blue = matVariant('trimWhite', 0x1f78b8, { roughness: 0.35, metalness: 0.15 });
    const teal = matVariant('trimWhite', 0x2aa198, { roughness: 0.4 });
    const gold = matVariant('trimWhite', 0xd2a548, { roughness: 0.28, metalness: 0.8 });
    // zal: sakkiz qirrali devor, naqshli kamar, gumbaz, chiroqcha
    b.add(new THREE.CylinderGeometry(9, 9.3, 7, 8), sand, { x: X, y: y + 3.5, z: Z, ry: Math.PI / 8 });
    b.add(new THREE.CylinderGeometry(9.5, 9.5, 0.6, 8), teal, { x: X, y: y + 7.1, z: Z, ry: Math.PI / 8 });
    b.add(new THREE.CylinderGeometry(7.6, 8.2, 1.6, 24), sand, { x: X, y: y + 8.2, z: Z });
    b.add(new THREE.SphereGeometry(7.6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), blue, { x: X, y: y + 9, z: Z });
    b.cyl(teal, 0.9, 1.1, 1.6, X, y + 17.3, Z, 12);
    b.sphere(gold, 0.7, X, y + 18.6, Z, { seg: 14, segY: 10 });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2,
        cx = X + Math.sin(a) * 8.7,
        cz = Z + Math.cos(a) * 8.7;
      // kamarli kirish: qora o'yiq, ustida ko'k ramka
      b.box('doorDark', 3.2, 3.8, 1.2, cx, y + 1.9, cz, a);
      b.box(blue, 4.2, 0.6, 1.3, cx, y + 4.3, cz, a);
    }
    box(X - 8.6, X + 8.6, Z - 8.6, Z + 8.6);
    const sign = canvasMat(1024, 160, (g, w, h) => {
      g.fillStyle = '#123b5c';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d2a548';
      g.lineWidth = 8;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#ffe6a8';
      g.font = '800 92px Manrope, "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SENSEY BOZORI', w / 2, h / 2 + 4, w - 60);
    }, 0.7);
    for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(9, 1.4), sign, { x: X, y: y + 5.6, z: Z + s * 9.05, ry: s > 0 ? 0 : Math.PI, ownUV: true });
    // rastalar: zal atrofida halqa (to'rt yo'lakni ochiq qoldirib)
    const AWN = [0xd83a34, 0x2f8f4e, 0xf0b429, 0x2f74c0, 0xe07a2f, 0x8a3fb0];
    const GOODS = [
      [0x2f9e44, 0.34, 3], // tarvuz
      [0xf2c94c, 0.3, 4], // qovun
      [0xc0262d, 0.1, 14], // anor
      [0xe6492d, 0.09, 16], // pomidor
      [0xf28c28, 0.085, 16], // apelsin
      [0x8bc34a, 0.08, 18], // olma
      [0xd9a066, 0.16, 6], // non
      [0x7b3f1d, 0.05, 30], // ziravor/mayiz
    ];
    let n = 0;
    // har chorakda 3 ta rasta — x va z o'qlari bo'ylab kirish yo'laklari ochiq qoladi
    for (let k = 0; k < 12; k++) {
      const a = Math.floor(k / 3) * (Math.PI / 2) + ((k % 3) + 1) * (Math.PI / 8);
      const R = 17.5,
        cx = X + Math.sin(a) * R,
        cz = Z + Math.cos(a) * R;
      const ry = a + Math.PI; // rasta o'rtaga qaraydi
      const awn = matVariant('trimWhite', AWN[n % AWN.length], { roughness: 0.8 });
      b.push(cx, y, cz, ry);
      b.box('deckWood', 3.4, 0.9, 1.3, 0, 0.45, 0);
      for (const sx of [-1.6, 1.6]) for (const sz of [-0.6, 1.4]) b.box('lampPole', 0.07, 2.7, 0.07, sx, 1.35, sz);
      b.box(awn, 3.8, 0.08, 2.6, 0, 2.65, 0.4, 0, { rx: -0.22 });
      b.box('trimWhite', 3.8, 0.24, 0.04, 0, 2.45, 1.7);
      const [col, rad, cnt] = GOODS[n % GOODS.length];
      const gm = matVariant('trimWhite', col, { roughness: 0.6 });
      for (let q = 0; q < cnt; q++) {
        const px = -1.4 + ((q * 0.618) % 1) * 2.8,
          pz = -0.4 + ((q * 0.371) % 1) * 0.8;
        b.sphere(gm, rad, px, 0.9 + rad + (q % 3) * rad * 0.6, pz, { seg: 8, segY: 6 });
      }
      b.pop();
      box(cx - 2, cx + 2, cz - 2, cz + 2);
      n++;
    }
    // chetlarda daraxt, skameyka, chiroq
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      trees.add('round', X + sx * 23.5, Z + sz * 23.5, 0.95, y);
      bench(b, X + sx * 24, y, Z + sz * 15, (sx * Math.PI) / 2);
      yardLamp(b, X + sx * 11, Z + sz * 11, y);
    }
  },
  hospital(b, trees, r, bl, y) {
    // SENSEY SHIFOXONASI: oq bino, qizil xoch, tez yordam kirishi va vertolyot maydonchasi
    const X = bl.x,
      Z = bl.z;
    const white = matVariant('panelWall', 0xf4f6f8);
    const red = matVariant('trimWhite', 0xd8262e, { roughness: 0.5 });
    walls(b, white, 40, 15, 14, X, y + 0.6, Z - 12);
    walls(b, white, 14, 9, 16, X - 13, y + 0.6, Z + 3);
    b.box('concreteDark', 40.4, 0.7, 14.4, X, y + 0.35, Z - 12);
    b.box('glassCityLit', 40.1, 1.2, 14.1, X, y + 4.2, Z - 12);
    b.box('glassCityLit', 40.1, 1.2, 14.1, X, y + 10.2, Z - 12);
    b.box(red, 40.6, 0.5, 14.6, X, y + 15.8, Z - 12);
    b.box('roofFlat', 40, 0.2, 14, X, y + 16, Z - 12);
    b.box('roofFlat', 14, 0.2, 16, X - 13, y + 9.7, Z + 3);
    box(X - 20.2, X + 20.2, Z - 19.2, Z - 4.8);
    box(X - 20.2, X - 5.8, Z - 5, Z + 11.2);
    // qizil xoch (old va tom ustida yonadi)
    const cross = new THREE.MeshBasicMaterial({ color: 0xff3038, toneMapped: false });
    cross.userData.noCast = true;
    for (const [w, h] of [[1.0, 3.4], [3.4, 1.0]]) b.box(cross, w, h, 0.12, X + 12, y + 12.5, Z - 4.9);
    const sign = canvasMat(1024, 128, (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8262e';
      g.font = '800 78px Manrope, "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SENSEY SHIFOXONASI', w / 2, h / 2 + 4, w - 50);
    }, 0.5);
    b.add(new THREE.PlaneGeometry(16, 2), sign, { x: X - 4, y: y + 13.2, z: Z - 4.88, ownUV: true });
    // tez yordam kirishi: soyabon, eshik, ikki mashina joyi
    b.box(red, 12, 0.4, 5, X + 8, y + 4.0, Z - 2.3);
    for (const sx of [-5.6, 5.6]) b.box('lampPole', 0.18, 4, 0.18, X + 8 + sx, y + 2, Z + 0.1);
    b.box('doorDark', 4, 2.8, 0.15, X + 8, y + 1.6, Z - 4.85);
    b.box('glassCityLit', 3.8, 2.6, 0.17, X + 8, y + 1.6, Z - 4.83);
    parkingRow(b, X + 10, Z + 6, 5, y);
    // tomdagi vertolyot maydonchasi
    b.add(new THREE.CylinderGeometry(5.5, 5.5, 0.25, 32), 'concreteDark', { x: X + 8, y: y + 16.2, z: Z - 12 });
    b.add(new THREE.RingGeometry(3.6, 4.0, 32), 'roadLine', { x: X + 8, y: y + 16.34, z: Z - 12, rx: -Math.PI / 2 });
    for (const [w, d, dx] of [[0.5, 3, -1], [0.5, 3, 1], [2, 0.5, 0]]) b.flat('roadLine', w, d, X + 8 + dx * 0.9, y + 16.35, Z - 12);
    // bog': skameyka va daraxtlar
    for (const s of [-1, 1]) {
      trees.add('round', X + 2 + s * 4, Z + 18, 0.9, 0);
      bench(b, X + 2 + s * 4, y, Z + 14.5, Math.PI);
      trees.add('tall', X + 22, Z + s * 9, 0.8, 0);
    }
    yardLamp(b, X + 2, Z + 10, y);
    yardLamp(b, X + 18, Z + 14, y);
  },
};

// ─────────── Stadion ───────────
function stadium(b, trees) {
  const S = STADIUM;
  const P = S.plaza;
  b.ground('stoneSlabs', P.x1, P.x2, P.z1, P.z2, 0.12, 0.12, HOLES);
  b.add(new THREE.CircleGeometry(1, 64), 'stoneSlabs', { x: S.x, y: 0.115, z: S.z, rx: -Math.PI / 2, sx: S.a + 8, sy: S.b + 8 });
  // maydon
  const pitch = [matVariant('lawn', 0xa5dd7c), matVariant('lawn', 0x8cc968)];
  for (let k = 0; k < 10; k++) b.flat(pitch[k % 2], S.pw / 10, S.pd, S.x - S.pw / 2 + (k + 0.5) * (S.pw / 10), 0.14, S.z);
  const L = (w, d, x, z) => b.flat('roadLine', w, d, S.x + x, 0.16, S.z + z);
  const hw = S.pw / 2 - 4,
    hd = S.pd / 2 - 4;
  for (const s of [-1, 1]) {
    L(hw * 2, 0.14, 0, s * hd);
    L(0.14, hd * 2, s * hw, 0);
    L(0.14, 22, s * (hw - 11), 0);
    L(11, 0.14, s * (hw - 5.5), 11);
    L(11, 0.14, s * (hw - 5.5), -11);
    const gx = S.x + s * hw;
    for (const q of [-3.6, 3.6]) b.box('trimWhite', 0.14, 2.44, 0.14, gx, 1.36, S.z + q);
    b.box('trimWhite', 0.14, 0.14, 7.3, gx, 2.58, S.z);
    b.box('glassRail', 1.6, 2.4, 7.2, gx + s * 0.9, 1.34, S.z);
  }
  L(0.14, hd * 2, 0, 0);
  b.add(new THREE.RingGeometry(8.4, 8.54, 48), 'roadLine', { x: S.x, y: 0.16, z: S.z, rx: -Math.PI / 2 });
  // tribunalar: pog'onali elliptik halqalar (shahar rangidagi o'rindiqlar)
  const seatA = matVariant('trimWhite', 0x2d77b8, { roughness: 0.65 }),
    seatB = matVariant('trimWhite', 0xf0f2f2, { roughness: 0.65 });
  const a0 = S.a - 12,
    b0 = S.b - 12;
  const SEG = 64;
  const ring = (key, a1, b1, a2, b2, y1, y2) => {
    // ellips halqa: ichki cheti (a1,b1,y1) → tashqi cheti (a2,b2,y2)
    const pos = [];
    for (let i = 0; i < SEG; i++) {
      const p = (i / SEG) * Math.PI * 2,
        q = ((i + 1) / SEG) * Math.PI * 2;
      const A = [a1 * Math.cos(p), y1, b1 * Math.sin(p)],
        B = [a1 * Math.cos(q), y1, b1 * Math.sin(q)],
        C = [a2 * Math.cos(q), y2, b2 * Math.sin(q)],
        D = [a2 * Math.cos(p), y2, b2 * Math.sin(p)];
      pos.push(...A, ...C, ...B, ...A, ...D, ...C); // ichkaridan tashqariga chaqirilsa — pastga, aksincha — tepaga qaraydi
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, key, { x: S.x, y: 0, z: S.z });
  };
  const ROWS = 12;
  for (let k = 0; k < ROWS; k++) {
    const y1 = 1.4 + k * 0.72,
      a1 = a0 + k,
      b1 = b0 + k;
    ring(k === 0 ? 'concrete' : k % 6 === 5 ? seatB : seatA, a1, b1, a1, b1, y1 + (k ? 0 : 0), k ? y1 - 0.72 : 0.12); // old tomoni (tik)
    ring(k % 6 === 5 ? seatB : 'concrete', a1 + 1, b1 + 1, a1, b1, y1, y1); // supa
  }
  const topY = 1.4 + ROWS * 0.72;
  const oa = S.a + 0.4,
    ob = S.b + 0.4;
  ring(matVariant('concrete', 0xf1eee6), oa, ob, oa, ob, 0.1, topY + 2.6); // tashqi devor
  ring(seatA, oa + 0.06, ob + 0.06, oa + 0.06, ob + 0.06, topY - 0.6, topY + 1.4); // ko'k chiziq
  ring('glassCityLit', oa + 0.05, ob + 0.05, oa + 0.05, ob + 0.05, 0.5, 3.6); // pastki qavat: oynalar
  ring('concrete', oa - 0.4, ob - 0.4, oa - 0.4, ob - 0.4, topY + 2.6, topY - 0.8);
  ring('trimWhite', oa, ob, oa - 0.4, ob - 0.4, topY + 2.6, topY + 2.6);
  // soyabon tom
  ring(matVariant('trimWhite', 0xe9eef2), oa + 1.5, ob + 1.5, oa - 13, ob - 13, topY + 5.2, topY + 7.2);
  ring('trimWhite', oa - 13, ob - 13, oa + 1.5, ob + 1.5, topY + 7.0, topY + 5.0);
  for (let i = 0; i < 32; i++) {
    const p = ((i + 0.5) / 32) * Math.PI * 2;
    const x = S.x + Math.cos(p) * (oa + 0.5),
      z = S.z + Math.sin(p) * (ob + 0.5);
    b.box('towerFrame', 0.5, topY + 5, 0.5, x, (topY + 5) / 2, z, -p);
  }
  // projektor minoralari
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = S.x + sx * (S.a - 6),
        z = S.z + sz * (S.b - 2);
      b.cyl('lampPole', 0.35, 0.6, 30, x, 15, z, 10);
      b.push(x, 30, z, Math.atan2(-sx, -sz));
      b.box('frameBlack', 7, 3.6, 0.5, 0, 0.5, 0.4, 0, { rx: 0.35 });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.box('lampHead', 1.2, 1.2, 0.16, -2.5 + i * 1.66, 1.3 - j * 1.6, 0.62 + j * 0.45, 0, { rx: 0.35 });
      b.pop();
    }
  addLamp(S.x, S.z, 30, 26, 46, 1900);
  // kirish peshtoqi va yozuv (janubda — metro va yo'l tomonda)
  const gz = S.z + S.b + 1.2;
  const sign = canvasMat(1200, 150, (g, w, h) => {
    g.fillStyle = '#0f3a5c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '800 88px Manrope, "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.letterSpacing = '12px';
    g.fillText('SENSEY ARENA', w / 2, h / 2 + 4, w - 80);
  }, 0.8);
  b.box('concrete', 30, 9, 2.4, S.x, 4.6, gz);
  for (const q of [-9, 0, 9]) b.box('doorDark', 5, 3.4, 0.3, S.x + q, 1.85, gz + 1.15);
  b.add(new THREE.PlaneGeometry(22, 2.75), sign, { x: S.x, y: 6.8, z: gz + 1.24, ownUV: true });
  for (let x = P.x1 + 8; x < P.x2; x += 18) {
    trees.add('round', x, P.z1 + 3, 0.85, 0.12);
    yardLamp(b, x + 9, P.z2 - 2, 0.12);
    bench(b, x + 5, 0.12, P.z1 + 3, 0);
  }
  // to'siqlar: ellips ustma-ust to'rtburchaklar bilan
  for (let k = 0; k < 8; k++) {
    const p = ((k + 0.5) / 8) * (Math.PI / 2);
    const bx = Math.cos(p) * (oa + 0.6),
      bz = Math.sin(p) * (ob + 0.6);
    SKYLINE_BOXES.push({ x1: S.x - bx, x2: S.x + bx, z1: S.z - bz, z2: S.z + bz, stadium: true });
  }
  SKYLINE_BOXES.push({ x1: S.x - 15.2, x2: S.x + 15.2, z1: gz - 2, z2: gz + 1.5, stadium: true });
}
