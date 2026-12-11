// SENSEY MARKET mahsulotlarining ko'rinishi: har bir mahsulot — haqiqiy qadoq shakli (PET shisha, tetrapak, karton quti,
// chips paketi, qop, banka, shisha idish, stakan…) va unga chizilgan yorliq.
// Hamma yorliqlar BITTA atlas teksturada: har mahsulotning bo'laklari bitta geometriyaga birlashtirilgan
// (rang — vertex color, yorliq — atlasdagi o'z katagi), shuning uchun javondagi minglab mahsulot ~80 draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOODS } from '../../../backend/game/rules.js';

// ─────────────── mahsulotlar ta'rifi ───────────────
// w, h, d — o'lchami (m), bg — yorliq foni, ac — urg'u rangi, la — yorliqning ko'rinadigan yuzasi eni/bo'yi,
// parts — bo'laklar: g (shakl), s (o'lcham), p (pastki markaz), L (yorliq) yoki c (rang), cap (yorliqli bo'lak usti rangi)
export const PROD = {};
const def = (id, o) => (PROD[id] = { id, ac: '#ffffff', ...o });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

const pet = (h, r, liquid, cap) => ({
  w: 2 * r, d: 2 * r, h, la: (Math.PI * r) / (h * 0.32),
  parts: [
    { g: 'bottle', c: liquid, s: [2 * r, h, 2 * r] },
    { g: 'band', L: true, p: [0, h * 0.16, 0], s: [2 * r * 1.04, h * 0.32, 2 * r * 1.04] },
    { g: 'cyl6', c: cap, p: [0, h * 0.935, 0], s: [r * 0.5, h * 0.075, r * 0.5] },
  ],
});
const box = (w, h, d, cap) => ({ w, h, d, la: w / h, parts: [{ g: 'box', L: true, s: [w, h, d], cap }] });
const carton = (w, h, d, top) => ({
  w, h, d, la: w / (h * 0.8),
  parts: [{ g: 'box', L: true, s: [w, h * 0.8, d] }, { g: 'prism', c: top, p: [0, h * 0.8, 0], s: [w, h * 0.17, d] }, { g: 'box', c: top, p: [0, h * 0.97, 0], s: [w, h * 0.03, 0.006] }],
});
const tetra = (w, h, d, cap) => ({
  w, h, d, la: w / h,
  parts: [{ g: 'box', L: true, s: [w, h, d] }, { g: 'cyl6', c: cap, p: [w * 0.22, h, 0], s: [0.022, 0.014, 0.022] }],
});
const bag = (w, h, d) => ({ w, h, d, la: w / h, parts: [{ g: 'bag', L: true, s: [w, h, d] }] });
const sack = (w, h, d) => ({ w, h, d, la: w / h, parts: [{ g: 'sack', L: true, s: [w, h, d] }] });
const can = (h, r, rim = 0xb8bcc0) => ({
  w: 2 * r, d: 2 * r, h, la: (Math.PI * r) / h,
  parts: [{ g: 'cyl', L: true, s: [2 * r, h * 0.94, 2 * r], cap: rim }, { g: 'cyl', c: rim, p: [0, h * 0.94, 0], s: [2 * r * 0.96, h * 0.06, 2 * r * 0.96] }],
});
const jar = (h, r, glass, lid) => ({
  w: 2 * r, d: 2 * r, h, la: (Math.PI * r) / (h * 0.5),
  parts: [
    { g: 'cyl', c: glass, s: [2 * r, h * 0.86, 2 * r] },
    { g: 'band', L: true, p: [0, h * 0.2, 0], s: [2 * r * 1.02, h * 0.5, 2 * r * 1.02] },
    { g: 'cyl', c: lid, p: [0, h * 0.84, 0], s: [2 * r * 1.04, h * 0.16, 2 * r * 1.04] },
  ],
});
const jug = (w, h, d, cap) => ({
  w, h, d, la: w / (h * 0.86),
  parts: [{ g: 'rbox', L: true, s: [w, h * 0.86, d], cap }, { g: 'cyl', c: cap, p: [0, h * 0.86, 0], s: [w * 0.42, h * 0.14, w * 0.42] }],
});
const tray = (w, d, food, foodS, sticker = true) => ({
  w, d, h: 0.06, la: 1.4, stack: 2,
  parts: [
    { g: 'box', c: 0xf4f4f0, s: [w, 0.022, d] },
    ...food,
    ...(sticker ? [{ g: 'box', L: true, top: true, p: [w * 0.22, foodS, d * 0.12], s: [w * 0.34, 0.003, d * 0.4] }] : []),
  ],
});

// sut mahsulotlari
def('milk', { bg: '#2f6fb5', wt: '1 L', ...carton(0.075, 0.25, 0.075, 0xf4f4f0) });
def('kefir', { bg: '#2e7d32', wt: '0.9 L', ...pet(0.24, 0.042, 0xf4f4f0, 0x2e7d32) });
def('ayran', { bg: '#1d8fd1', wt: '0.5 L', ...pet(0.2, 0.034, 0xf4f4f0, 0x1d8fd1) });
def('yogurt', { bg: '#e0457b', wt: '150 g', w: 0.08, d: 0.08, h: 0.08, la: 2.4, stack: 2, parts: [{ g: 'cup', L: true, s: [0.08, 0.072, 0.08], cap: 0xf2f2f2 }, { g: 'cyl', c: 0xe9e9ee, p: [0, 0.072, 0], s: [0.084, 0.006, 0.084] }] });
def('qaymoq', { bg: '#f5f1e6', ac: '#2a63b0', wt: '400 g', w: 0.1, d: 0.1, h: 0.08, la: 2.6, stack: 2, parts: [{ g: 'cup', L: true, s: [0.1, 0.07, 0.1], cap: 0xf5f1e6 }, { g: 'cyl', c: 0x2a63b0, p: [0, 0.07, 0], s: [0.104, 0.01, 0.104] }] });
def('tvorog', { bg: '#3a7fc4', wt: '200 g', stack: 4, ...box(0.11, 0.045, 0.08) });
def('cheese', { bg: '#f2c14e', ac: '#b3261e', wt: '1 kg', w: 0.14, d: 0.14, h: 0.07, la: 3.1, stack: 2, parts: [{ g: 'cyl', L: true, s: [0.14, 0.07, 0.14], cap: 0xf2c14e }] });
def('butter', { bg: '#f6d65a', ac: '#2f6fb5', wt: '200 g', stack: 4, ...box(0.1, 0.04, 0.065) });
def('egg', { bg: '#b8956a', ac: '#ffffff', wt: '10 dona', stack: 3, ...box(0.3, 0.07, 0.11, 0xc9ae88) });
// ichimliklar
def('water', { bg: '#1d8fd1', wt: '1.5 L', ...pet(0.31, 0.043, 0xd4ecf8, 0x1d6fd1) });
def('soda', { bg: '#2a8a3a', ac: '#f08a24', wt: '1.5 L', ...pet(0.31, 0.043, 0xf07a1a, 0x2a8a3a) });
def('cola', { bg: '#c8102e', wt: '1.5 L', ...pet(0.31, 0.043, 0x2a0d08, 0xc8102e) });
def('lemonade', { bg: '#f2d23e', ac: '#2a8a3a', wt: '1 L', ...pet(0.29, 0.04, 0xe9f2b0, 0x2a8a3a) });
def('icetea', { bg: '#6b8e23', ac: '#ffd36b', wt: '1 L', ...pet(0.28, 0.04, 0xc0661c, 0xf2c14e) });
def('energy', { bg: '#1b1b1e', ac: '#7cff2a', wt: '0.45 L', ...can(0.16, 0.031) });
def('juice', { bg: '#f08a24', ac: '#2e8b3a', wt: '1 L', ...tetra(0.075, 0.2, 0.06, 0x2e8b3a) });
def('coffee', { bg: '#5b2c1a', ac: '#e0b53a', wt: '100 g', ...jar(0.15, 0.042, 0x3a2412, 0xc62828) });
def('tea', { bg: '#2e7d32', ac: '#e0b53a', wt: '25 paket', ...box(0.09, 0.15, 0.07) });
// bakaleya
def('pasta', { bg: '#2a4f9e', ac: '#ffd36b', wt: '500 g', ...bag(0.12, 0.26, 0.05) });
def('rice', { bg: '#f3efe2', ac: '#c62828', wt: '1 kg', ...sack(0.15, 0.25, 0.08) });
def('flour', { bg: '#e7d3a1', ac: '#8a5a2b', wt: '2 kg', ...sack(0.17, 0.29, 0.1) });
def('grechka', { bg: '#8a5a2b', ac: '#f2c14e', wt: '900 g', ...sack(0.13, 0.23, 0.07) });
def('oats', { bg: '#d9a441', ac: '#5b8a3a', wt: '500 g', ...box(0.15, 0.21, 0.07) });
def('sugar', { bg: '#f5f5f5', ac: '#1d4f91', wt: '1 kg', ...sack(0.13, 0.21, 0.08) });
def('salt', { bg: '#1d4f91', wt: '1 kg', w: 0.08, d: 0.08, h: 0.15, la: 1.8, parts: [{ g: 'cyl', L: true, s: [0.08, 0.13, 0.08], cap: 0xf4f4f0 }, { g: 'cyl', c: 0xf4f4f0, p: [0, 0.13, 0], s: [0.06, 0.02, 0.06] }] });
def('cereal', { bg: '#d9342b', ac: '#ffd36b', wt: '375 g', ...box(0.19, 0.28, 0.07) });
def('bread', { bg: '#c98a3a', wt: '1 dona', w: 0.25, d: 0.12, h: 0.11, la: 2, parts: [
  { g: 'sph', c: 0xb9772e, s: [0.25, 0.1, 0.12] },
  { g: 'sph', c: 0xd9a35a, p: [0, 0.035, 0], s: [0.21, 0.075, 0.085] },
  { g: 'box', L: true, p: [0, 0.03, 0.058], s: [0.09, 0.04, 0.004] },
] });
// shirinliklar
def('chocolate', { bg: '#5b2c1a', ac: '#e0b53a', wt: '90 g', ...box(0.075, 0.16, 0.018) });
def('candy', { bg: '#e0457b', ac: '#ffd36b', wt: '300 g', ...bag(0.14, 0.2, 0.05) });
def('wafer', { bg: '#f2c14e', ac: '#8b4a2b', wt: '200 g', ...bag(0.085, 0.21, 0.035) });
def('cookies', { bg: '#d2421d', ac: '#ffd36b', wt: '300 g', ...box(0.16, 0.2, 0.05) });
def('cake', { bg: '#f7d6e0', ac: '#c62828', wt: '1 kg', w: 0.22, d: 0.22, h: 0.13, la: 1.9, parts: [{ g: 'box', L: true, s: [0.22, 0.105, 0.22], cap: 0xf7d6e0 }, { g: 'box', c: 0xfdf2e6, p: [0, 0.105, 0], s: [0.226, 0.025, 0.226] }] });
def('gum', { bg: '#2bb3c0', wt: '10 dona', ...box(0.07, 0.1, 0.022) });
def('nuts', { bg: '#8b4a2b', ac: '#f2c14e', wt: '200 g', ...bag(0.12, 0.18, 0.05) });
def('chips', { bg: '#e8b10e', ac: '#c62828', wt: '150 g', ...bag(0.17, 0.25, 0.07) });
// konserva va souslar
def('canned', { bg: '#c9302c', ac: '#ffd36b', wt: '400 g', ...can(0.11, 0.04) });
def('tomatopaste', { bg: '#b3261e', ac: '#3f8f4f', wt: '380 g', ...can(0.085, 0.045) });
def('ketchup', { bg: '#c62828', ac: '#3f8f4f', wt: '500 g', ...jug(0.075, 0.2, 0.048, 0xf4f4f0) });
def('mayo', { bg: '#f2efe6', ac: '#2a63b0', wt: '400 g', ...jug(0.075, 0.19, 0.048, 0x2a63b0) });
def('honey', { bg: '#f2c14e', ac: '#8b4a2b', wt: '500 g', ...jar(0.13, 0.042, 0xd99a1e, 0xe0b53a) });
def('jam', { bg: '#d94a3a', ac: '#f7d6e0', wt: '350 g', ...jar(0.115, 0.04, 0x7a1424, 0xd94a3a) });
def('spices', { bg: '#e8771d', ac: '#3f8f4f', wt: '50 g', ...jar(0.1, 0.026, 0x9a3a12, 0x1b1b1e) });
def('oil', { bg: '#2f7d32', ac: '#f2c14e', wt: '1 L', ...pet(0.3, 0.048, 0xe8c04a, 0x2a6b2a) });
// maishiy kimyo
def('detergent', { bg: '#f08c1e', ac: '#1d4f91', wt: '3 kg', ...box(0.22, 0.28, 0.08) });
def('dishsoap', { bg: '#8ac43f', ac: '#ffffff', wt: '0.5 L', ...jug(0.075, 0.24, 0.045, 0x2e7d32) });
def('soap', { bg: '#e25a9c', wt: '100 g', stack: 5, ...box(0.09, 0.035, 0.06) });
def('shampoo', { bg: '#5a3fb0', ac: '#f7d6e0', wt: '400 ml', ...jug(0.08, 0.22, 0.05, 0xf4f4f0) });
def('toothpaste', { bg: '#3aa0d8', ac: '#ffffff', wt: '100 ml', stack: 4, ...box(0.19, 0.045, 0.04) });
def('tissue', { bg: '#ffffff', ac: '#3aa0d8', wt: '2 rulon', w: 0.22, d: 0.11, h: 0.22, la: 2.5, parts: [
  { g: 'cyl', c: 0xf7f7f7, p: [-0.055, 0, 0], s: [0.11, 0.22, 0.11] },
  { g: 'cyl', c: 0xf7f7f7, p: [0.055, 0, 0], s: [0.11, 0.22, 0.11] },
  { g: 'box', L: true, p: [0, 0.07, 0.054], s: [0.2, 0.08, 0.004] },
] });
// muzlatkich
def('meat', { bg: '#9e1b1b', wt: '1 kg', ...tray(0.2, 0.15, [{ g: 'sph', c: 0x9e1b1b, p: [0, 0.012, 0], s: [0.17, 0.05, 0.12] }, { g: 'sph', c: 0xe8d6c8, p: [0.04, 0.03, -0.02], s: [0.05, 0.02, 0.04] }], 0.06) });
def('chicken', { bg: '#e9a35a', wt: '1.5 kg', ...tray(0.22, 0.15, [{ g: 'sph', c: 0xf0c9a8, p: [0, 0.012, 0], s: [0.17, 0.08, 0.12] }, { g: 'sph', c: 0xe9b98f, p: [-0.07, 0.03, 0.03], s: [0.06, 0.04, 0.04] }], 0.088) });
def('fish', { bg: '#2f6fb5', wt: '1 kg', ...tray(0.26, 0.12, [{ g: 'sph', c: 0xb8c4cc, p: [0, 0.015, 0], s: [0.22, 0.05, 0.07] }, { g: 'prism', c: 0x8f9ca6, p: [-0.12, 0.02, 0], s: [0.04, 0.04, 0.05] }], 0.06) });
def('sausage', { bg: '#8a3a2a', wt: '500 g', w: 0.26, d: 0.1, h: 0.05, la: 2, stack: 3, parts: [
  { g: 'sph', c: 0x8a3a2a, p: [0, 0, -0.025], s: [0.26, 0.05, 0.05] },
  { g: 'sph', c: 0x9a4a32, p: [0, 0, 0.025], s: [0.26, 0.05, 0.05] },
  { g: 'box', L: true, p: [0, 0.012, 0.05], s: [0.08, 0.03, 0.003] },
] });
def('chuchvara', { bg: '#1d4f91', ac: '#ffd36b', wt: '800 g', ...bag(0.18, 0.26, 0.05) });
def('frozenveg', { bg: '#2e8b3a', ac: '#f2c14e', wt: '400 g', ...bag(0.17, 0.24, 0.05) });
def('icecream', { bg: '#5aa0dc', ac: '#f7d6e0', wt: '500 g', stack: 2, w: 0.13, d: 0.13, h: 0.095, la: 3.2, parts: [{ g: 'cyl', L: true, s: [0.13, 0.08, 0.13], cap: 0x5aa0dc }, { g: 'cyl', c: 0xf7f7f7, p: [0, 0.08, 0], s: [0.135, 0.014, 0.135] }] });
// mevalar: aravachada — bir kilogramlik uyum (yoki bitta katta meva)
for (const [id, col, r, el, n] of [
  ['apple', 0xb3261e, 0.042, 1, 4], ['tomato', 0xd23a22, 0.04, 1, 4], ['potato', 0xa8814f, 0.04, 1, 4], ['onion', 0xc9a46a, 0.038, 1, 4],
  ['cucumber', 0x4f8a2a, 0.024, 3.6, 4], ['carrot', 0xe8771d, 0.022, 4.2, 4], ['banana', 0xf0d23a, 0.026, 4.6, 4],
  ['orange', 0xe0702a, 0.038, 1, 4], ['pepper', 0x3f8a2a, 0.04, 1, 3], ['eggplant', 0x4a2a5a, 0.036, 2.6, 2],
  ['watermelon', 0x2f6b2a, 0.13, 1.25, 1], ['melon', 0xd9c26a, 0.1, 1.35, 1],
]) {
  const s = [2 * r * el, 2 * r, 2 * r];
  const spots = n === 1 ? [[0, 0, 0]] : [[-0.55, 0, -0.5], [0.55, 0, -0.35], [0, 0, 0.6], [0.05, 0.85, 0]].slice(0, n);
  const parts = spots.map(([a, y, b]) => ({ g: 'sph', c: col, p: [a * r * el * 1.6, y * r * 2, b * r * 2.1], s }));
  if (id === 'watermelon') parts.push({ g: 'sph', c: 0x4f9a3a, p: [0, 0.01, 0], s: [s[0] * 1.01, s[1] * 0.98, s[2] * 0.7] }); // chiziqlar
  def(id, { bg: hex(col), produce: true, w: n === 1 ? s[0] : 4 * r * el, h: n === 1 ? s[1] : 3.6 * r, d: n === 1 ? s[2] : 4.2 * r, parts });
}

// ─────────────── atlas: barcha yorliqlar bitta teksturada ───────────────
const CELL_W = 256,
  CELL_H = 128,
  COLS = 8,
  ROWS = 16;
const ATLAS_W = CELL_W * COLS,
  ATLAS_H = CELL_H * ROWS;
const FONT = 'Manrope, "Segoe UI", Arial, sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
function fitText(g, text, max, size, weight = 800) {
  let s = size;
  do g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > max && --s > 6);
  return s;
}
const ids = Object.keys(PROD);
const cellOf = new Map(ids.map((id, i) => [id, i + 1])); // 0 — oq katak (rangli bo'laklar uchun)
const cellUV = (c, u, v) => {
  const col = c % COLS,
    row = Math.floor(c / COLS);
  const pu = 1.5 / ATLAS_W,
    pv = 1.5 / ATLAS_H;
  return [col / COLS + pu + u * (1 / COLS - 2 * pu), 1 - (row + 1) / ROWS + pv + v * (1 / ROWS - 2 * pv)];
};
const WHITE = cellUV(0, 0.5, 0.5);

/** Bitta yorliq: VW×VH — yuzaning haqiqiy nisbatidagi virtual o'lcham (matn cho'zilmasin) */
function drawLabel(g, id, VW, VH) {
  const d = PROD[id];
  const it = FOODS[id];
  const dark = lum(d.bg) > 0.72;
  g.fillStyle = d.bg;
  g.fillRect(0, 0, VW, VH);
  // urg'u: pastki to'lqin va yuqori chiziq
  g.fillStyle = d.ac;
  g.globalAlpha = 0.9;
  g.beginPath();
  g.moveTo(0, VH * 0.86);
  g.quadraticCurveTo(VW * 0.5, VH * 0.74, VW, VH * 0.86);
  g.lineTo(VW, VH);
  g.lineTo(0, VH);
  g.fill();
  g.globalAlpha = 1;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const name = it.name.toUpperCase();
  if (VW / VH < 1.15) {
    // tik yorliq: yuqorida brend, o'rtada katta belgi, pastda nomi
    g.fillStyle = dark ? '#c62828' : 'rgba(255,255,255,.88)';
    fitText(g, 'SENSEY', VW * 0.8, VH * 0.08, 900);
    g.fillText('SENSEY', VW / 2, VH * 0.08);
    const es = Math.min(VW * 0.62, VH * 0.3);
    g.font = `${es}px ${EMOJI}`;
    g.fillText(it.emoji, VW / 2, VH * 0.36);
    g.fillStyle = dark ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.92)';
    g.fillRect(0, VH * 0.56, VW, VH * 0.18);
    g.fillStyle = dark ? '#1b1b1e' : '#1b1b1e';
    fitText(g, name, VW * 0.92, VH * 0.11);
    g.fillText(name, VW / 2, VH * 0.652);
    if (d.wt) {
      g.fillStyle = lum(d.ac) > 0.6 ? '#1b1b1e' : '#ffffff';
      fitText(g, d.wt, VW * 0.8, VH * 0.07, 700);
      g.fillText(d.wt, VW / 2, VH * 0.93);
    }
  } else {
    // keng yorliq: chapda belgi, o'ngda nomi
    const es = Math.min(VH * 0.56, VW * 0.3);
    g.font = `${es}px ${EMOJI}`;
    g.fillText(it.emoji, es * 0.62 + VW * 0.02, VH * 0.48);
    const x0 = es * 1.25 + VW * 0.03;
    g.fillStyle = dark ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.92)';
    g.fillRect(x0, VH * 0.3, VW - x0, VH * 0.36);
    g.fillStyle = '#1b1b1e';
    g.textAlign = 'left';
    fitText(g, name, VW - x0 - 8, VH * 0.24);
    g.fillText(name, x0 + 5, VH * 0.49);
    g.fillStyle = dark ? '#c62828' : 'rgba(255,255,255,.9)';
    fitText(g, 'SENSEY', VW * 0.3, VH * 0.16, 900);
    g.fillText('SENSEY', x0 + 5, VH * 0.15);
    if (d.wt) {
      g.textAlign = 'right';
      g.fillStyle = lum(d.ac) > 0.6 ? '#1b1b1e' : '#ffffff';
      fitText(g, d.wt, VW * 0.35, VH * 0.13, 700);
      g.fillText(d.wt, VW - 6, VH * 0.92);
    }
  }
}

let atlasTex = null;
function atlas() {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas');
  c.width = ATLAS_W;
  c.height = ATLAS_H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, CELL_W, CELL_H);
  for (const id of ids) {
    const ci = cellOf.get(id);
    const x = (ci % COLS) * CELL_W,
      y = Math.floor(ci / COLS) * CELL_H;
    const a = PROD[id].la || 2;
    // virtual o'lcham: yuza nisbati a (eni/bo'yi) — katakka siqib chiziladi
    const VH = 128,
      VW = 128 * a;
    g.save();
    g.beginPath();
    g.rect(x, y, CELL_W, CELL_H);
    g.clip();
    g.translate(x, y);
    g.scale(CELL_W / VW, CELL_H / VH);
    drawLabel(g, id, VW, VH);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  atlasTex = t;
  return t;
}

let goodsMat = null;
/** Barcha mahsulotlar uchun yagona material */
export function goodsMaterial() {
  return (goodsMat ||= new THREE.MeshStandardMaterial({ map: atlas(), vertexColors: true, roughness: 0.42, metalness: 0.02 }));
}

// ─────────────── geometriyalar ───────────────
/** Geometriyani birlik o'lchamga keltiradi: x, z ∈ [−0.5, 0.5], y ∈ [0, 1] */
function unitize(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(1 / (b.max.x - b.min.x), 1 / (b.max.y - b.min.y), 1 / (b.max.z - b.min.z));
  return geo;
}
function deformBox(segX, segY, segZ, fn) {
  const g = new THREE.BoxGeometry(1, 1, 1, segX, segY, segZ);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g.translate(0, 0.5, 0);
}
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  // chips/makaron paketi: yuqori va pastki choki siqilgan, o'rtasi bo'rtgan
  bag: () =>
    deformBox(3, 4, 1, (v) => {
      const ex = Math.abs(v.x) * 2,
        ey = Math.abs(v.y) * 2;
      v.z *= Math.sqrt(Math.max(0, 1 - ey ** 6)) * (1 - 0.45 * ex ** 4) * 1.1;
      v.x *= 1 - 0.05 * ey ** 4;
    }),
  // guruch/un qopi: yumshoq, yuqorisi biroz yig'ilgan
  sack: () =>
    deformBox(3, 4, 1, (v) => {
      const ex = Math.abs(v.x) * 2,
        ey = Math.abs(v.y) * 2;
      v.z *= (1 - 0.55 * ey ** 8) * (1 - 0.32 * ex ** 6);
      if (v.y > 0) v.x *= 1 - 0.1 * ey ** 6;
    }),
  // qirralari yumaloq flakon (ketchup, shampun)
  rbox: () =>
    deformBox(2, 3, 2, (v) => {
      const R = [0.22, 0.08, 0.3];
      const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -0.5 + R[0], 0.5 - R[0]), THREE.MathUtils.clamp(v.y, -0.5 + R[1], 0.5 - R[1]), THREE.MathUtils.clamp(v.z, -0.5 + R[2], 0.5 - R[2]));
      const u = v.clone().sub(c);
      const len = u.length();
      if (len > 1e-6) {
        u.divideScalar(len);
        v.set(c.x + u.x * R[0], c.y + u.y * R[1], c.z + u.z * R[2]);
      }
    }),
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0),
  cyl6: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1).translate(0, 0.5, 0),
  band: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true).translate(0, 0.5, 0),
  cup: () => new THREE.CylinderGeometry(0.5, 0.4, 1, 12).translate(0, 0.5, 0),
  sph: () => new THREE.SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0),
  bottle: () =>
    new THREE.LatheGeometry([[0.001, 0], [0.5, 0.03], [0.5, 0.58], [0.3, 0.76], [0.2, 0.88], [0.2, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 8),
  // tetrapak/sut paketining tomsimon tepasi (qirrasi x bo'ylab)
  prism: () => unitize(new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)),
};
const BASE = {};
const shape = (g) => (BASE[g] ||= SHAPES[g]());
const BOXLIKE = new Set(['box', 'bag', 'sack', 'rbox']);
const CYLLIKE = new Set(['cyl', 'band', 'cup']);

/** Bitta bo'lak: o'lchamga keltirilgan geometriya, UV — atlasdagi katakka, rang — vertex color */
function partGeo(id, pt) {
  const g = shape(pt.g).clone();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...(pt.p || [0, 0, 0])), new THREE.Quaternion(), new THREE.Vector3(...pt.s));
  g.applyMatrix4(m);
  const n = g.attributes.position.count;
  const uv = g.attributes.uv;
  const uv0 = uv.array.slice(); // asl UV (indeksda cho'qqi bir necha marta uchraydi — qayta-qayta o'zgartirmaslik uchun)
  const ou = (i) => uv0[i * 2],
    ov = (i) => uv0[i * 2 + 1];
  const col = new Float32Array(n * 3);
  const tint = new THREE.Color();
  const setSolid = (i, c) => {
    uv.setXY(i, WHITE[0], WHITE[1]);
    tint.setHex(c); // (sRGB → chiziqli fazoga three.js o'zi o'tkazadi)
    col.set([tint.r, tint.g, tint.b], i * 3);
  };
  const setLabel = (i, u, v) => {
    const [a, b] = cellUV(cellOf.get(id), u, v);
    uv.setXY(i, a, b);
    col.set([1, 1, 1], i * 3);
  };
  const solidCol = pt.cap ?? parseInt(PROD[id].bg.slice(1), 16);
  if (!pt.L) {
    for (let i = 0; i < n; i++) setSolid(i, pt.c);
  } else if (BOXLIKE.has(pt.g)) {
    // guruhlar: 0 +x, 1 −x, 2 +y, 3 −y, 4 +z (old), 5 −z
    const idx = g.index.array;
    for (const gr of g.groups) {
      const face = gr.materialIndex;
      const label = pt.top ? face === 2 : face !== 2 && face !== 3;
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const i = idx[k];
        if (label) setLabel(i, ou(i), ov(i));
        else setSolid(i, solidCol);
      }
    }
  } else if (CYLLIKE.has(pt.g)) {
    // yon sirt: oldingi yarmida butun yorliq (orqasi — ko'zgu aksi), qopqoqlar — rangli
    const idx = g.index.array;
    for (const gr of g.groups) {
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const i = idx[k];
        if (gr.materialIndex !== 0) {
          setSolid(i, solidCol);
          continue;
        }
        const th = ou(i) * Math.PI * 2;
        const a = th > Math.PI ? th - Math.PI * 2 : th;
        const ut = Math.abs(a) <= Math.PI / 2 ? (a + Math.PI / 2) / Math.PI : a > 0 ? (1.5 * Math.PI - a) / Math.PI : (-0.5 * Math.PI - a) / Math.PI;
        setLabel(i, ut, ov(i));
      }
    }
  } else for (let i = 0; i < n; i++) setSolid(i, solidCol);
  uv.needsUpdate = true;
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.clearGroups();
  return g;
}

const GEO = new Map();
/** Mahsulotning birlashtirilgan geometriyasi (pastki markazi — 0, oldi — +z) */
export function productGeo(id) {
  if (!GEO.has(id)) {
    const parts = PROD[id].parts.map((pt) => partGeo(id, pt));
    const merged = mergeGeometries(parts, false);
    merged.computeBoundingSphere();
    GEO.set(id, merged);
  }
  return GEO.get(id);
}

/** Aravachaga tushadigan bitta mahsulot */
export function productMesh(id) {
  const m = new THREE.Mesh(productGeo(id), goodsMaterial());
  m.castShadow = true;
  return m;
}

// ─────────────── narx yorliqlari (ikkinchi atlas) ───────────────
const UNIT = { apple: '1 kg', cucumber: '1 kg', carrot: '1 kg', banana: '1 kg', tomato: '1 kg', potato: '1 kg', onion: '1 kg', orange: '1 kg', pepper: '1 kg', eggplant: '1 kg' };
// katak: kichik yorliq (256×128 dizayn) ustida katta kartochka (256×156 dizayn) — atlasda 0.625 masshtabda
const TS = 0.625;
const TAG_W = 160,
  TAG_H = 80,
  CARD_H = 98;
const TROW = TAG_H + CARD_H;
const TCOLS = 12;
let tagTex = null;
function tagAtlas() {
  if (tagTex) return tagTex;
  const rows = Math.ceil(ids.length / TCOLS);
  const c = document.createElement('canvas');
  c.width = TAG_W * TCOLS;
  c.height = rows * TROW;
  const g = c.getContext('2d');
  ids.forEach((id, i) => {
    const it = FOODS[id];
    const unit = UNIT[id] || (PROD[id].produce ? '1 dona' : 'dona');
    const x = (i % TCOLS) * TAG_W,
      y = Math.floor(i / TCOLS) * TROW;
    tagDraw(g, it, unit, x, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData = { h: c.height };
  tagTex = t;
  return t;
}
/** Kichik yorliq va katta kartochka (256 asosli dizayn, TS masshtabda) */
function tagDraw(g, it, unit, x, y) {
  {
    const TAG_W = 256,
      TAG_H = 128,
      CARD_H = 156;
    // kichik yorliq (tokcha qirrasida)
    g.save();
    g.translate(x, y);
    g.scale(TS, TS);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, TAG_W, TAG_H);
    g.fillStyle = '#ffd84a';
    g.fillRect(0, TAG_H - 26, TAG_W, 26);
    g.fillStyle = '#1b1b1e';
    g.textBaseline = 'middle';
    fitText(g, it.name, 160, 24, 700);
    g.fillText(it.name, 10, 26);
    g.fillStyle = '#c62828';
    g.font = `900 58px ${FONT}`;
    g.fillText(`$${it.price}`, 10, 72);
    g.font = `40px ${EMOJI}`;
    g.fillText(it.emoji, TAG_W - 60, 62);
    g.fillStyle = '#5a4300';
    g.font = `700 15px ${FONT}`;
    g.fillText(unit, 10, TAG_H - 13);
    g.restore();
    // katta sariq kartochka (javon tepasida)
    g.save();
    g.translate(x, y + TAG_H * TS);
    g.scale(TS, TS);
    g.fillStyle = '#ffd84a';
    g.fillRect(0, 0, TAG_W, CARD_H);
    g.fillStyle = '#c62828';
    g.fillRect(0, 0, TAG_W, 40);
    g.fillStyle = '#ffffff';
    g.textBaseline = 'middle';
    fitText(g, it.name.toUpperCase(), TAG_W - 58, 22);
    g.fillText(it.name.toUpperCase(), 10, 21);
    g.font = `28px ${EMOJI}`;
    g.fillText(it.emoji, TAG_W - 40, 21);
    g.fillStyle = '#c62828';
    g.font = `900 76px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(`$${it.price}`, TAG_W / 2, 92);
    g.fillStyle = '#5a4300';
    g.font = `700 16px ${FONT}`;
    g.fillText(unit === 'dona' ? 'narxi · 1 dona' : `narxi · ${unit}`, TAG_W / 2, 140);
    g.restore();
  }
}
/** Narx yorliqlari to'plami: add(id, big, x, y, z, ry, w, h) → build() — bitta mesh */
export function tagBatch() {
  const tex = tagAtlas();
  const H = tex.userData.h,
    W = TAG_W * TCOLS;
  const geos = [];
  return {
    add(id, big, x, y, z, ry, w, h) {
      const i = ids.indexOf(id);
      const cx = (i % TCOLS) * TAG_W,
        cy = Math.floor(i / TCOLS) * TROW + (big ? TAG_H : 0);
      const ch = big ? CARD_H : TAG_H;
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + 1 + uv.getX(k) * (TAG_W - 2)) / W, 1 - (cy + 1 + (1 - uv.getY(k)) * (ch - 2)) / H);
      g.rotateY(ry);
      g.translate(x, y, z);
      geos.push(g);
    },
    build() {
      const m = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32, roughness: 0.8 }));
      m.name = 'priceTags';
      return m;
    },
  };
}

// ─────────────── aravacha ───────────────
export const CART_LEN = 0.86;
/** Aravacha geometriyalari materiallar bo'yicha birlashtirilgan: { chrome, red, rubber, net } (+z — oldi, tutqich −z da) */
export function cartGeos() {
  const L = CART_LEN,
    W = 0.56,
    y0 = 0.44,
    y1 = 0.95;
  const out = { chrome: [], red: [], rubber: [], net: [] };
  const add = (k, geo, x, y, z, rx = 0, rz = 0) => {
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)));
    out[k].push(geo);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  for (const s of [-1, 1]) {
    for (const y of [y0, (y0 + y1) / 2, y1]) add('chrome', B(0.014, 0.014, L), (s * W) / 2, y, 0);
    for (let i = 0; i <= 9; i++) add('chrome', B(0.006, y1 - y0, 0.006), (s * W) / 2, (y0 + y1) / 2, -L / 2 + (i * L) / 9);
    add('red', B(0.012, 0.16, L * 0.7), (s * W) / 2 + s * 0.008, y1 - 0.12, 0.04);
    add('chrome', B(0.02, 0.2, 0.02), (s * W) / 2, y1 + 0.08, -L / 2 - 0.06, -0.5);
    add('chrome', B(0.024, 0.42, 0.024), (s * W) / 2 - s * 0.04, 0.24, -L / 2 + 0.06, 0.12);
    add('chrome', B(0.024, 0.42, 0.024), (s * W) / 2 - s * 0.04, 0.24, L / 2 - 0.06, -0.12);
  }
  for (const z of [-L / 2, L / 2]) for (const y of [y0, y1]) add('chrome', B(W, 0.014, 0.014), 0, y, z);
  for (let i = 1; i < 7; i++) for (const z of [-L / 2, L / 2]) add('chrome', B(0.006, y1 - y0, 0.006), -W / 2 + (i * W) / 7, (y0 + y1) / 2, z);
  for (let i = 0; i <= 8; i++) add('chrome', B(W, 0.006, 0.006), 0, y0, -L / 2 + (i * L) / 8);
  add('net', B(W - 0.02, 0.004, L - 0.02), 0, y0 + 0.002, 0);
  add('red', new THREE.CylinderGeometry(0.022, 0.022, W + 0.08, 12), 0, y1 + 0.16, -L / 2 - 0.13, 0, Math.PI / 2);
  add('chrome', B(W - 0.1, 0.012, L - 0.1), 0, 0.14, 0);
  for (const sx of [-0.22, 0.22]) for (const sz of [-0.33, 0.33]) add('rubber', new THREE.CylinderGeometry(0.055, 0.055, 0.035, 14), sx, 0.055, sz, 0, Math.PI / 2);
  const res = {};
  for (const k of Object.keys(out)) res[k] = mergeGeometries(out[k].map((g) => (g.index ? g : g)), false);
  return res;
}
let cartMatsCache = null;
export function cartMats() {
  return (cartMatsCache ||= {
    chrome: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 0.75, roughness: 0.32 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.9 }),
    net: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.35 }),
  });
}
