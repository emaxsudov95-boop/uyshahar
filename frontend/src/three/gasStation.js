// SENSEY OIL — zamonaviy yoqilg'i quyish shoxobchalari (shahar sohili, sharq, g'arb, poyga trassasi va qishloq).
// Har birida: LED chiziqli soyabon va quyosh panellari, ikki orolchada to'rtta kolonka, raqamli narx ustuni,
// oynali 24/7 do'kon, uchta elektromobil quvvatlagichi. Mashinani soyabon ostida (yoki quvvatlash joyida) to'xtatib E bosilsa —
// yoqilg'i oynasi ochiladi (street.js → hooks.onFuel).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant, nightGlow } from './materials.js';
import { AZS_LIST } from './layout.js';
import { addLamp } from './city.js';
import { makePlayerAvatar } from './carDoor.js';
import { dress } from './outfit.js';
import { rng } from './textures.js';
import { FUEL_PRICE } from '../../../backend/game/rules.js';

const HW = 12, // soyabon yarim eni va chuqurligi (AZS_LIST: w, d)
  HD = 7.5,
  CH = 5.1; // soyabon balandligi
const ISL = 3.3; // orolchalar markazi (±z)
const EV = { x1: 15.4, w: 3, n: 3, z1: -2.6, z2: 2.8 }; // quvvatlash joylari

/** Lokal nuqta → dunyo (rot — 90° ga karrali; old tomoni −z — yo'lga qaragan) */
const toWorld = (A, x, z) => {
  const c = Math.round(Math.cos(A.rot)),
    s = Math.round(Math.sin(A.rot));
  return [A.x + x * c + z * s, A.z - x * s + z * c];
};
const toLocal = (A, x, z) => {
  const c = Math.round(Math.cos(A.rot)),
    s = Math.round(Math.sin(A.rot)),
    dx = x - A.x,
    dz = z - A.z;
  return [dx * c - dz * s, dx * s + dz * c];
};

/** To'siqlar (street.js) */
export const GAS_BOXES = [];
for (const A of AZS_LIST) {
  const block = (x1, x2, z1, z2) => {
    const [ax, az] = toWorld(A, x1, z1),
      [bx, bz] = toWorld(A, x2, z2);
    GAS_BOXES.push({ x1: Math.min(ax, bx), x2: Math.max(ax, bx), z1: Math.min(az, bz), z2: Math.max(az, bz), gas: true });
  };
  for (const s of [-1, 1]) block(-6.7, 6.7, s * ISL - 0.7, s * ISL + 0.7);
  block(-8.2, 8.2, HD + 1.2, HD + 6.4); // do'kon
  block(-HW - 2.3, -HW - 0.1, -HD - 2.2, -HD - 1.6); // narx ustuni
  for (let i = 0; i < EV.n; i++) block(EV.x1 + EV.w * (i + 0.5) - 0.35, EV.x1 + EV.w * (i + 0.5) + 0.35, EV.z2 + 0.3, EV.z2 + 0.8);
}

const FONT = '"Exo 2", Manrope, "Segoe UI", Arial, sans-serif';
function canvasMat(w, h, draw, day = 0.5, night = 1.1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: day, roughness: 0.4 });
  m.userData.ownUV = true;
  m.userData.noCast = true;
  return nightGlow(m, night - day, day);
}

/** Bir marta tayyorlanadigan materiallar */
function materials() {
  const M = {};
  M.logo = canvasMat(1024, 128, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#e2231a');
    grd.addColorStop(1, '#ff2f8f');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = `800 italic 86px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SENSEY OIL', w / 2, h / 2 + 5);
  });
  M.price = canvasMat(384, 1280, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#12142a');
    grd.addColorStop(1, '#080914');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    const top = g.createLinearGradient(0, 0, w, 210);
    top.addColorStop(0, '#e2231a');
    top.addColorStop(1, '#ff2f8f');
    g.fillStyle = top;
    g.fillRect(0, 0, w, 210);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = `800 italic 78px ${FONT}`;
    g.fillText('SENSEY', w / 2, 98);
    g.fillText('OIL', w / 2, 178);
    [
      ['AI-95', FUEL_PRICE, '#ff4f5e'],
      ['AI-92', FUEL_PRICE * 0.9, '#ffb02e'],
      ['DIZEL', FUEL_PRICE * 0.95, '#40dcb0'],
      ['EV  ⚡', FUEL_PRICE * 0.5, '#4dc3ff'],
    ].forEach(([n, p, c], i) => {
      const y = 250 + i * 214;
      g.fillStyle = 'rgba(255,255,255,.07)';
      g.beginPath();
      g.roundRect(22, y, w - 44, 194, 22);
      g.fill();
      g.fillStyle = c;
      g.fillRect(22, y + 20, 10, 154);
      g.fillStyle = '#cfd4ee';
      g.font = `700 50px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(n, 52, y + 62);
      g.fillStyle = c;
      g.font = `700 104px "Courier New", monospace`;
      g.textAlign = 'right';
      g.fillText(p.toFixed(2), w - 40, y + 164);
    });
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = `800 62px ${FONT}`;
    g.fillText('24 / 7', w / 2, 1188);
    g.font = `600 34px ${FONT}`;
    g.fillStyle = '#9aa2cc';
    g.fillText('kofe · market · moy', w / 2, 1238);
  }, 0.55, 1.05);
  M.pump = canvasMat(256, 512, (g, w, h) => {
    g.fillStyle = '#0b0d18';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e2231a';
    g.fillRect(0, 0, w, 66);
    g.fillStyle = '#fff';
    g.font = `800 italic 42px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('SENSEY', w / 2, 48);
    g.fillStyle = '#7dffb0';
    g.font = `700 54px "Courier New", monospace`;
    g.textAlign = 'right';
    g.fillText('0.00', w - 22, 140);
    g.fillText('0.00', w - 22, 206);
    g.fillStyle = '#8f97c4';
    g.font = `600 24px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('LITR', 18, 134);
    g.fillText('$', 18, 200);
    ['#ff4f5e', '#ffb02e', '#40dcb0'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(20 + i * 74, 246, 66, 66, 12);
      g.fill();
      g.fillStyle = '#0b0d18';
      g.font = `800 30px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(['95', '92', 'D'][i], 53 + i * 74, 290);
    });
    g.fillStyle = '#1c2140';
    g.beginPath();
    g.roundRect(20, 336, w - 40, 150, 14);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `700 26px ${FONT}`;
    g.fillText('KARTA QO\'YING', w / 2, 394);
    g.fillStyle = '#4dc3ff';
    g.fillRect(64, 420, 128, 40);
  });
  M.ev = canvasMat(256, 512, (g, w, h) => {
    g.fillStyle = '#0a1420';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#23e58a';
    g.beginPath();
    g.moveTo(146, 50);
    g.lineTo(74, 182);
    g.lineTo(124, 182);
    g.lineTo(104, 290);
    g.lineTo(186, 142);
    g.lineTo(134, 142);
    g.fill();
    g.font = `800 56px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('150 kW', w / 2, 376);
    g.fillStyle = '#fff';
    g.font = `600 32px ${FONT}`;
    g.fillText("BO'SH", w / 2, 436);
  });
  // do'kon ichi: muzlatkichlar, javonlar, kofe burchagi
  M.shop = canvasMat(2048, 384, (g, w, h) => {
    g.fillStyle = '#f1ece2';
    g.fillRect(0, 0, w, h);
    const r = rng(77),
      col = ['#e2231a', '#ffb02e', '#2f7dd8', '#2f9e4a', '#ff5fa8', '#f4f4f4', '#7a4de0', '#20b2c8', '#8b4a22'];
    const shelf = (x, ww, rows, fridge) => {
      g.fillStyle = fridge ? '#dff3ff' : '#d8c4a0';
      g.fillRect(x, 36, ww, h - 60);
      for (let i = 0; i < rows; i++) {
        const y = 52 + (i * (h - 96)) / rows,
          hh = (h - 96) / rows - 14;
        for (let q = x + 8; q < x + ww - 14; ) {
          const pw = 9 + r() * 15,
            ph = hh * (0.62 + r() * 0.36);
          g.fillStyle = col[Math.floor(r() * col.length)];
          g.fillRect(q, y + hh - ph, pw, ph);
          g.fillStyle = 'rgba(255,255,255,.55)';
          g.fillRect(q + pw * 0.2, y + hh - ph * 0.7, pw * 0.6, ph * 0.22);
          q += pw + 3;
        }
        g.fillStyle = fridge ? '#9fc4dc' : '#8a6a42';
        g.fillRect(x, y + hh, ww, 7);
      }
      if (fridge)
        for (let q = x; q <= x + ww; q += ww / 3) {
          g.fillStyle = '#2b3038';
          g.fillRect(q - 3, 30, 6, h - 54);
        }
    };
    shelf(20, 560, 5, true);
    shelf(620, 420, 4, false);
    shelf(1070, 420, 4, false);
    g.fillStyle = '#2a211c';
    g.fillRect(1530, 24, 500, h - 40);
    g.fillStyle = '#ffd9a0';
    g.font = `800 italic 74px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('SENSEY KOFE', 1780, 112);
    g.fillStyle = '#e9c79a';
    g.font = `600 34px ${FONT}`;
    ['Espresso  $3', 'Kapuchino  $5', 'Latte  $5', 'Somsa  $4'].forEach((t, i) => g.fillText(t, 1780, 172 + i * 46));
  }, 0.28, 0.95);
  M.sign = canvasMat(1024, 128, (g, w, h) => {
    g.fillStyle = '#10122a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = `800 italic 78px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SENSEY MARKET', w * 0.42, h / 2 + 5);
    g.fillStyle = '#ffe23d';
    g.fillText('24/7', w * 0.87, h / 2 + 5);
  });
  M.evBay = canvasMat(256, 256, (g, w, h) => {
    g.fillStyle = '#1f9e62';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff';
    g.lineWidth = 9;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(146, 56);
    g.lineTo(88, 142);
    g.lineTo(126, 142);
    g.lineTo(110, 206);
    g.lineTo(172, 116);
    g.lineTo(134, 116);
    g.fill();
  }, 0.02, 0.1);
  M.panel = nightGlow(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf6f8ff, emissiveIntensity: 0.5, roughness: 0.3, userData: { noCast: true } }), 1.5, 0.6);
  M.under = nightGlow(new THREE.MeshStandardMaterial({ color: 0xe9ecf2, emissive: 0xdfe6ff, emissiveIntensity: 0.14, roughness: 0.6 }), 0.2, 0.14); // soyabon osti (chiroqlar aksidan yorug')
  M.white = matVariant('trimWhite', 0xf5f6f8, { roughness: 0.38 });
  M.soft = matVariant('trimWhite', 0xdfe2e8, { roughness: 0.6 });
  M.red = matVariant('trimWhite', 0xe2231a, { roughness: 0.4 });
  M.dark = matVariant('trimWhite', 0x14161f, { roughness: 0.35 });
  M.green = nightGlow(new THREE.MeshStandardMaterial({ color: 0x0e8a4c, emissive: 0x23e58a, emissiveIntensity: 0.6, userData: { noCast: true } }), 1.8, 0.6);
  M.glass = 'glassRail';
  return M;
}

/** Yumaloq burchakli yotiq plita (soyabon, tom) */
function slab(b, key, w, d, h, r, x, y, z) {
  const s = new THREE.Shape(),
    a = w / 2,
    c = d / 2;
  s.moveTo(-a + r, -c);
  s.lineTo(a - r, -c);
  s.quadraticCurveTo(a, -c, a, -c + r);
  s.lineTo(a, c - r);
  s.quadraticCurveTo(a, c, a - r, c);
  s.lineTo(-a + r, c);
  s.quadraticCurveTo(-a, c, -a, c - r);
  s.lineTo(-a, -c + r);
  s.quadraticCurveTo(-a, -c, -a + r, -c);
  b.add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }), key, { x, y: y + h, z, rx: Math.PI / 2 });
}
const hoseGeo = (p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), 12, 0.02, 5);

function pump(b, M, x, z) {
  b.push(x, 0.18, z);
  b.rbox(M.white, 0.98, 1.95, 0.5, 0.07, 0, 0.98, 0);
  b.box(M.red, 1.0, 0.16, 0.52, 0, 0.1, 0);
  b.box('neonPink', 1.0, 0.03, 0.53, 0, 1.87, 0);
  for (const s of [-1, 1]) {
    b.push(0, 0, 0, s > 0 ? 0 : Math.PI);
    b.box(M.dark, 0.5, 1.12, 0.02, -0.18, 1.2, 0.25);
    b.plane(M.pump, 0.46, 1.06, -0.18, 1.2, 0.264);
    ['#d63b46', '#e09a22', '#27a886'].forEach((c, i) => {
      const nx = 0.16 + i * 0.13;
      b.box(matVariant('trimWhite', new THREE.Color(c).getHex()), 0.075, 0.2, 0.09, nx, 1.18, 0.3, 0, { rx: 0.25 });
      b.box('metalBlack', 0.028, 0.03, 0.17, nx, 1.08, 0.37, 0, { rx: 0.6 });
      if (i !== 1) b.add(hoseGeo([[nx, 1.24, 0.31], [nx + 0.03, 1.0, 0.42], [nx + 0.02, 0.5, 0.4], [nx, 0.34, 0.33], [nx - 0.02, 0.55, 0.27], [nx, 1.7, 0.24]]), 'rubber');
    });
    b.pop();
  }
  b.pop();
}

/** Bitta shoxobcha (lokal koordinatalar) */
function station(b, M, A, seed) {
  const r = rng(seed * 97 + 5);
  // ── maydon: asfalt, yo'lga ikki kirish, sariq chiziqlar ──
  const X1 = -HW - 3,
    X2 = EV.x1 + EV.w * EV.n + 1.5,
    Z1 = -HD - 3,
    Z2 = HD + 7;
  b.flat('asphalt', X2 - X1, Z2 - Z1, (X1 + X2) / 2, 0.012, (Z1 + Z2) / 2);
  for (const x of [-8.4, 9.4]) b.flat('asphalt', 7.6, A.front - HD - 2.8, x, 0.012, -(A.front + HD + 3.2) / 2);
  const yellow = matVariant('roadLine', 0xffcf2e);
  for (const s of [-1, 1]) {
    // orolcha
    b.boxB('curb', 11.8, 0.18, 1.3, 0, 0, s * ISL);
    for (const e of [-1, 1]) b.cyl('curb', 0.65, 0.65, 0.18, e * 5.9, 0.09, s * ISL, 18);
    for (const q of [-1, 1]) b.box(yellow, 12.2, 0.006, 0.12, 0, 0.022, s * ISL + q * 0.86);
    for (const x of [-3.1, 3.1]) pump(b, M, x, s * ISL);
    // himoya ustunchalari
    for (const e of [-1, 1]) {
      b.cyl(yellow, 0.06, 0.06, 0.9, e * 6.2, 0.6, s * ISL, 10);
      b.cyl('metalBlack', 0.062, 0.062, 0.16, e * 6.2, 0.75, s * ISL, 10);
    }
    // soyabon ustunlari: yengil toraygan, LED chiziqli
    for (const e of [-1, 1]) {
      b.cyl(M.white, 0.17, 0.26, CH, e * 5.2, CH / 2 + 0.1, s * ISL, 14);
      b.box('neonCyan', 0.03, CH - 1.2, 0.03, e * 5.2, CH / 2 + 0.3, s * ISL - 0.235);
    }
    // olov o'chirgich va chelak
    b.cyl(M.red, 0.08, 0.08, 0.5, 0.3, 0.45, s * ISL, 10);
    b.cyl(M.dark, 0.17, 0.14, 0.62, -0.4, 0.49, s * ISL, 12);
  }
  // yo'nalish strelkalari
  const arrow = (x, z, dir) => {
    b.box('roadLine', 1.5, 0.006, 0.16, x, 0.022, z);
    for (const q of [-1, 1]) b.box('roadLine', 0.62, 0.006, 0.16, x + dir * 0.55, 0.022, z + q * 0.2, dir * q * 0.72);
  };
  arrow(-9.6, 0, 1);
  arrow(-9.6, -6, 1);
  arrow(9.6, 6, -1);

  // ── soyabon ──
  slab(b, M.white, HW * 2, HD * 2, 0.62, 1.6, 0, CH + 0.12, 0);
  slab(b, M.under, HW * 2 - 1.2, HD * 2 - 1.2, 0.06, 1.2, 0, CH + 0.05, 0);
  slab(b, 'neonPink', HW * 2 + 0.06, HD * 2 + 0.06, 0.07, 1.62, 0, CH + 0.2, 0);
  for (const z of [-5.6, -1.9, 1.9, 5.6]) b.box(M.panel, 19, 0.03, 0.26, 0, CH + 0.04, z);
  for (const x of [-9, -3, 3, 9]) b.box(M.panel, 0.26, 0.03, 11, x, CH + 0.035, 0);
  for (const s of [-1, 1]) {
    b.plane(M.logo, 6.4, 0.5, 0, CH + 0.48, s * (HD + 0.045), { ry: s > 0 ? 0 : Math.PI });
    b.plane(M.logo, 5, 0.42, s * (HW + 0.045), CH + 0.48, 0, { ry: (s * Math.PI) / 2 });
  }
  // tomda quyosh panellari
  for (let i = -3; i <= 3; i++) for (const z of [-3.6, 0, 3.6]) b.box('blackGlass', 2.6, 0.05, 1.7, i * 2.9, CH + 1.02, z, 0, { rx: -0.22 });

  // ── narx ustuni ──
  const tx = -HW - 1.2,
    tz = -HD - 1.9;
  b.rbox(M.dark, 2.15, 7.1, 0.42, 0.12, tx, 3.6, tz);
  for (const s of [-1, 1]) {
    b.plane(M.price, 1.95, 6.5, tx, 3.72, tz + s * 0.222, { ry: s > 0 ? 0 : Math.PI });
    b.box('neonPink', 0.05, 7.0, 0.44, tx + s * 1.09, 3.6, tz);
  }

  // ── do'kon ──
  const sz = HD + 1.4,
    sd = 4.8,
    sh = 3.5;
  b.push(0, 0, sz);
  b.boxB('concrete', 16.4, 0.14, sd + 0.9, 0, 0, sd / 2 - 0.25);
  b.flat('floorTile', 15.6, sd - 0.2, 0, 0.15, sd / 2);
  b.boxB('stuccoGrey', 16, sh, 0.2, 0, 0.14, sd - 0.1);
  for (const s of [-1, 1]) b.boxB('woodClad', 0.22, sh, sd, s * 7.9, 0.14, sd / 2);
  b.plane(M.shop, 15.4, 2.85, 0, 1.62, sd - 0.22, { ry: Math.PI });
  slab(b, M.white, 17.6, sd + 2.2, 0.36, 0.5, 0, sh + 0.14, sd / 2 - 0.7);
  slab(b, 'neonCyan', 17.64, sd + 2.24, 0.05, 0.5, 0, sh + 0.2, sd / 2 - 0.7);
  for (const x of [-5, 0, 5]) b.box(M.panel, 3.4, 0.03, 0.5, x, sh + 0.1, 1.9);
  for (const x of [-5.5, 5.5]) b.box(M.panel, 1.6, 0.03, 0.3, x, sh + 0.11, -0.8);
  b.box(M.dark, 9.4, 0.86, 0.14, -2.2, sh + 0.98, -1.2);
  b.plane(M.sign, 9.2, 0.78, -2.2, sh + 0.98, -1.28, { ry: Math.PI });
  // oynalar va eshik
  for (let i = 0; i <= 8; i++) b.box('frameBlack', 0.07, sh, 0.12, -7.8 + i * 1.95, 0.14 + sh / 2, 0);
  b.box('frameBlack', 15.7, 0.1, 0.12, 0, 0.2, 0);
  b.box('frameBlack', 15.7, 0.1, 0.12, 0, 2.62, 0);
  b.box(M.glass, 15.6, sh - 0.1, 0.02, 0, 0.14 + sh / 2, 0.01);
  b.box('steel', 0.03, 1.1, 0.05, 3.7, 1.2, -0.08);
  b.box('steel', 0.03, 1.1, 0.05, 4.1, 1.2, -0.08);
  // ichidagi peshtaxta va javonlar
  const goods = [0xe2231a, 0xffb02e, 0x2f7dd8, 0x2f9e4a, 0xf4f4f4, 0x7a4de0];
  b.boxB(M.white, 3, 0.95, 0.7, 5.6, 0.14, 2.6);
  b.boxB('oak', 3.1, 0.05, 0.8, 5.6, 1.09, 2.6);
  b.boxB(M.dark, 0.5, 0.5, 0.4, 6.5, 1.14, 2.6);
  b.boxB(M.red, 0.36, 0.3, 0.06, 5, 1.16, 2.5);
  for (const x of [-5.4, -2.6, 0.2]) {
    b.boxB(M.soft, 1.7, 1.35, 0.5, x, 0.14, 1.9);
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 6; i++) b.boxB(matVariant('trimWhite', goods[Math.floor(r() * goods.length)]), 0.2, 0.26, 0.56, x - 0.65 + i * 0.26, 0.28 + k * 0.42, 1.9);
  }
  // eshik oldida: muz sandig'i, gaz ballonlari, stol
  b.rbox(M.white, 1.5, 0.95, 0.72, 0.06, -6.6, 0.62, -0.75);
  b.box('neonCyan', 1.3, 0.05, 0.02, -6.6, 0.85, -1.12);
  for (let i = 0; i < 3; i++) b.cyl(M.red, 0.15, 0.15, 0.75, 6.4 + i * 0.36, 0.52, -0.7, 12);
  b.pop();

  // ── elektromobil quvvatlash joylari ──
  for (let i = 0; i < EV.n; i++) {
    const x = EV.x1 + EV.w * (i + 0.5);
    b.plane(M.evBay, EV.w - 0.12, EV.z2 - EV.z1, x, 0.02, (EV.z1 + EV.z2) / 2, { rx: -Math.PI / 2 });
    b.boxB('curb', 1.7, 0.11, 0.2, x, 0, EV.z2 - 0.35);
    b.push(x, 0, EV.z2 + 0.55, Math.PI);
    b.rbox(M.white, 0.62, 1.9, 0.36, 0.08, 0, 0.95, 0);
    b.box(M.dark, 0.44, 0.9, 0.02, 0, 1.3, 0.182);
    b.plane(M.ev, 0.4, 0.82, 0, 1.3, 0.194);
    b.box(M.green, 0.64, 0.035, 0.38, 0, 1.78, 0);
    b.box(M.green, 0.035, 1.5, 0.02, -0.27, 0.95, 0.182);
    b.add(hoseGeo([[0.3, 1.25, 0.05], [0.46, 0.95, 0.1], [0.42, 0.3, 0.14], [0.36, 0.22, 0.12], [0.33, 0.6, 0.06], [0.32, 1.0, 0.02]]), 'rubber');
    b.pop();
  }
  {
    const cx = EV.x1 + (EV.w * EV.n) / 2,
      w = EV.w * EV.n + 0.8;
    for (const s of [-1, 1]) {
      b.boxB('frameBlack', 0.14, 3, 0.14, cx + s * (w / 2 - 0.3), 0, EV.z2 + 0.55);
      b.box('frameBlack', 0.12, 0.12, 5.6, cx + s * (w / 2 - 0.3), 3.14, 0.4, 0, { rx: -0.09 });
    }
    b.box('blackGlass', w, 0.05, 5.8, cx, 3.27, 0.4, 0, { rx: -0.09 });
    b.box(M.green, w, 0.05, 0.04, cx, 3.05, -2.5);
    b.box(M.panel, w - 1, 0.03, 0.14, cx, 3.12, 0.6);
  }

  // ── yashil hoshiya ──
  const hed = (x, z, w, d) => {
    b.boxB('curb', w + 0.3, 0.2, d + 0.3, x, 0, z);
    b.boxB('hedge', w, 0.72, d, x, 0.1, z);
  };
  hed(0.5, -HD - 2.6, 8.4, 0.7);
  hed(X1 + 0.5, 3, 0.7, 12);
  hed(X2 - 0.4, 1, 0.7, 10);
}

export class GasStation {
  constructor(world) {
    this.world = world;
    const M = materials(),
      b = new Builder();
    this.parked = []; // quvvatlanayotgan elektromobillar (world.js → traffic.setParked)
    AZS_LIST.forEach((A, i) => {
      b.push(A.x, A.y, A.z, A.rot);
      station(b, M, A, i + 1);
      b.pop();
      // kechasi soyabon ostini yoritadi
      for (const [x, z] of [[-6, -2], [6, -2], [0, 4], [19, 0]]) {
        const [wx, wz] = toWorld(A, x, z);
        addLamp(wx, wz, A.y + CH, CH, x > 15 ? 7 : 11, x > 15 ? 40 : 95);
      }
      // quvvatlanayotgan mashinalar
      const list = [];
      for (let k = 0; k < EV.n; k++) {
        if ((i * 2 + k) % 3 !== 0) continue;
        const [cx, cz] = toWorld(A, EV.x1 + EV.w * (k + 0.5), 0.1);
        list.push({ x: cx, y: A.y + 0.04, z: cz, ry: A.rot, kind: ['hatch', 'sedan', 'suv'][(i + k) % 3] });
      }
      if (list.length) this.parked.push({ key: 'ev' + i, list });
    });
    this.group = b.build({ name: 'gas-station', chunk: 70 });
    this.crew = new THREE.Group();
    this.crew.name = 'gas-crew';
    world.scene.add(this.group, this.crew);
    this.boxes = GAS_BOXES;
    this.staff = [];
  }

  /** Mashina turgan joy: 'fuel' — kolonka yonida, 'ev' — quvvatlash joyida, aks holda null */
  inZone(x, z) {
    for (const A of AZS_LIST) {
      const [lx, lz] = toLocal(A, x, z);
      if (Math.abs(lx) < HW - 1 && Math.abs(lz) < HD + 0.6) return 'fuel';
      if (lx > EV.x1 && lx < EV.x1 + EV.w * EV.n && lz > EV.z1 - 1 && lz < EV.z2) return 'ev';
    }
    return null;
  }

  /** Har shoxobchada qizil formali xodim */
  spawn(people) {
    this.spawned = true;
    AZS_LIST.forEach((A, i) => {
      const av = makePlayerAvatar(people, [7, 5, 3, 1, 9][i % 5], i % 3);
      if (!av) return;
      dress(people, av, 300 + i * 7, { fine: people.fine, plain: true, top: 0xd8231c, bot: 0x23262d });
      av.walk.setEffectiveWeight(0);
      av.idle?.setEffectiveWeight(1);
      const [x, z] = toWorld(A, i % 2 ? 1.3 : -1.6, i % 2 ? -ISL - 1.15 : ISL + 1.15);
      av.obj.position.set(x, A.y + 0.012, z);
      av.obj.rotation.y = A.rot + (i % 2 ? Math.PI : 0) + 0.4;
      this.crew.add(av.obj);
      this.staff.push({ av, x, z });
    });
  }

  update(night = 0, dt = 0, cam = null) {
    if (!this.spawned && this.world.people?.ready) this.spawn(this.world.people);
    if (cam)
      for (const s of this.staff) {
        const d = Math.hypot(cam.x - s.x, cam.z - s.z);
        s.av.obj.visible = d < 130;
        if (d < 60) s.av.mixer.update(dt);
      }
  }
}
