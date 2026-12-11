// CITY MALL — sohil bo'yidagi savdo markazi (Sensey Restaurant'ning g'arbida), ichkariga kirib yuriladi.
// O'rtada atrium (marmar pol, daraxtli gulzor, yo'l ko'rsatkich ustuni), g'arbiy yarmida supermarket
// (javonlar qatori, muzlatkichlar, meva-sabzavot rastalari, kassalar), sharqiy yarmida kiyim do'koni
// (aylana ilgichlar, stol ustida taxlangan kiyimlar, manekenlar, kiyinish xonalari, kassa).
// Ichkarida xaridorlar javonlar orasida yurib narsa tanlaydi, kassirlar ishlaydi.
// Do'kon ichida E — xarid oynasi (street.js → hooks.onShop).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant } from './materials.js';
import { MALL } from './layout.js';
import { makePlayerAvatar, poseAvatar } from './carDoor.js';
import { attachTo, findBone } from './restaurant.js';
import { rng } from './textures.js';

/** Devorlar, javonlar, peshtaxtalar — ko'chada yurganda to'siq (street.js) */
export const MALL_BOXES = [];

const M = MALL;
const HW = M.w / 2,
  HD = M.d / 2;
const FY = 0.18; // pol sathi
const H = 6.2; // ichki ship balandligi
const FH = M.h; // fasad balandligi
const T = 0.3; // devor qalinligi
const DOOR_W = 4.2; // kirish eshigi (o'rtada, shimolda)
const AW = 6; // atrium: x −6…6
const OPEN = { z1: -5, z2: 3 }; // atriumdan do'konlarga kirish joyi
const Z0 = -HD; // shimoliy fasad (ko'cha tomoni)
const UP = new THREE.Vector3(0, 1, 0);
const XAX = new THREE.Vector3(1, 0, 0);

const lx = (x) => M.x + x;
const lz = (z) => M.z + z;
const block = (x1, x2, z1, z2) => MALL_BOXES.push({ x1: lx(x1), x2: lx(x2), z1: lz(z1), z2: lz(z2), mall: true });
const lerp = ([a, b], t) => a + (b - a) * t;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ─── supermarket rejasi ───
const SHELF_X = [-35, -31, -27, -23, -19]; // ikki tomonlama javonlar (z bo'ylab)
const SHELF_Z = [-7, 7];
const LEVELS = [0.12, 0.55, 0.98, 1.41]; // javon tokchalari
const FLEVELS = [0.2, 0.62, 1.04, 1.46]; // muzlatkich tokchalari
const CHECKOUTS = [-9.2, -5.8]; // kassa peshtaxtalari (z); x: −14.2…−11.4
const PL_Z = 4.6; // atriumdagi gulzor
// ─── kiyim do'koni rejasi ───
const RACKS = [];
for (const x of [14, 20, 26, 32]) for (const z of [-5.5, 6.5]) RACKS.push({ x, z });
const TABLES = [14, 20, 26, 32].map((x) => ({ x, z: 0.5 }));
const FIT = { x1: 36.3, z1: 0, n: 3, w: 1.8 }; // kiyinish xonalari (sharqiy devor yonida)
const FCOUNTER = { x: 8.5, z: 6.5 }; // kiyim do'koni kassasi

// Javon yo'laklari: nomi va mahsulot turlari (yo'lakning chap/o'ng tomoni)
const CATS = {
  dairy: { shape: 'bottle', p: 0.35, col: [0xf6f6f2, 0x3a7fc4, 0xe6c34a, 0xd94a3a, 0x9fd0f0], h: [0.14, 0.24] },
  drinks: { shape: 'bottle', p: 0.9, col: [0xc8102e, 0x1d4f91, 0x2e8b3a, 0xf0a30a, 0x6b2c91, 0x0f7f8a, 0x3a1a12], h: [0.22, 0.34], r: [0.035, 0.05] },
  juice: { shape: 'box', p: 0.15, col: [0xf08a24, 0xe23b3b, 0xf3d23e, 0x7cbf3a, 0x9b3a8a], h: [0.2, 0.26] },
  pasta: { shape: 'box', p: 0, col: [0xf3e4b0, 0x2a4f9e, 0xd94032, 0x3f8f4f, 0xe7d3a1], h: [0.18, 0.3] },
  cereal: { shape: 'box', p: 0, col: [0xd9a441, 0xb8352a, 0x355f9e, 0xf1d04b, 0x5b8a3a], h: [0.26, 0.36], w: [0.18, 0.26] },
  sweets: { shape: 'box', p: 0, col: [0xe0457b, 0x8b4a2b, 0xf2c14e, 0x6a3fa0, 0xe86a2c, 0x2bb3c0], h: [0.08, 0.2] },
  snacks: { shape: 'box', p: 0, col: [0xe8b10e, 0xd2421d, 0x2a63b0, 0x7a2f8f, 0x3c9a3c], h: [0.16, 0.28] },
  canned: { shape: 'can', p: 0.9, col: [0xb0b4b8, 0xc9302c, 0x2f6e3a, 0xd8a23a, 0x2d4f8a], h: [0.1, 0.13], r: [0.038, 0.045] },
  sauces: { shape: 'bottle', p: 0.6, col: [0xb3261e, 0xe0b53a, 0x5a7d2a, 0x7a3b1d, 0xf2efe6], h: [0.14, 0.22], r: [0.03, 0.042] },
  house: { shape: 'bottle', p: 0.75, col: [0x3aa0d8, 0xf2f2f2, 0x8ac43f, 0xe25a9c, 0xf08c1e, 0x5a3fb0], h: [0.24, 0.36], r: [0.045, 0.065] },
};
const AISLES = [
  { lane: -36.8, name: 'Sut mahsulotlari', cats: ['dairy'] },
  { lane: -33, name: 'Ichimliklar', cats: ['drinks', 'juice'] },
  { lane: -29, name: 'Non, un, makaron', cats: ['pasta', 'cereal'] },
  { lane: -25, name: 'Shirinliklar', cats: ['sweets', 'snacks'] },
  { lane: -21, name: 'Konserva, souslar', cats: ['canned', 'sauces'] },
  { lane: -17, name: "Maishiy kimyo", cats: ['house'] },
];
// meva-sabzavot yashiklari: [rang, radius, mahsulot (o'yinchi oladi), cho'ziqlik]
const PRODUCE = [
  [0xb3261e, 0.042, 'apple'], [0x4f8a2a, 0.024, 'cucumber', 3.6], [0xe8771d, 0.022, 'carrot', 4.2], [0xf0d23a, 0.026, 'banana', 4.6],
  [0xd23a22, 0.04, 'tomato'], [0xa8814f, 0.04, 'potato'], [0xc9a46a, 0.038, 'onion'], [0x2f6b2a, 0.13],
  [0xd9c26a, 0.1], [0x4a2a5a, 0.03, null, 3], [0xe0702a, 0.03], [0x3f7a2a, 0.034],
];
const BIN_CX = [-35, -30.6, -26.2, -21.8]; // rastalar (har birida 3 ta yashik)

// ─── Sensey Market: o'yinchi aravachaga oladigan mahsulotlar ───
// shelf — javon x, s — javonning qaysi tomoni (yo'lakka qaragan), z — bo'lim markazi (eni 1.2 m)
const SHELF_ZONES = [
  ['milk', -35, -1, -5.2], ['yogurt', -35, -1, -2.2], ['cheese', -35, -1, 0.8], ['egg', -35, -1, 3.8],
  ['water', -35, 1, -4.4], ['soda', -35, 1, -0.6],
  ['juice', -31, -1, -2.8],
  ['pasta', -31, 1, -4.4], ['rice', -31, 1, -1], ['flour', -31, 1, 2.6],
  ['bread', -27, -1, -3.6], ['tea', -27, -1, 1.8],
  ['chocolate', -27, 1, -3.6], ['cookies', -27, 1, 0.4],
  ['chips', -23, -1, -1.6],
  ['canned', -23, 1, -2.4],
  ['oil', -19, -1, -0.2],
];
const FREEZER_ZONES = [['meat', -6.4], ['chicken', -2.6], ['icecream', 2.6]]; // muzlatkichda (eni 1.5 m)
const FZ_W = 1.5;
const fxFront = -HW + T / 2 + 0.8 - 0.07; // muzlatkich tokchalarining old qirrasi
/** O'yin mantiqi (market.js) uchun: mahsulot bo'limlari, aravachalar joyi, kassalar — mahalliy koordinatalarda */
export const MARKET = {
  FY,
  LEVELS,
  FLEVELS,
  checkouts: CHECKOUTS,
  corral: { x: -8.3, z: 6.85 },
  freezerFront: -HW + T / 2 + 0.8, // muzlatkich shisha eshigi / sarlavhasining old yuzasi
  area: { x1: -HW + 0.2, x2: -AW, z1: -HD, z2: HD },
  zones: [
    ...SHELF_ZONES.map(([id, shelf, s, z]) => ({ id, kind: 'shelf', shelf, s, z, w: 1.2, x: shelf + s * 0.43, nx: s, nz: 0 })),
    ...FREEZER_ZONES.map(([id, z]) => ({ id, kind: 'freezer', s: 1, z, w: FZ_W, x: fxFront, nx: 1, nz: 0 })),
    ...PRODUCE.slice(0, 12)
      .map(([, , id], i) => id && { id, kind: 'bin', x: BIN_CX[Math.floor(i / 3)] - 1.26 + (i % 3) * 1.26, z: 9.95, w: 1.2, nx: 0, nz: -1 })
      .filter(Boolean),
  ],
  toWorld: (x, z) => [lx(x), lz(z)],
  toLocal: (x, z) => [x - M.x, z - M.z],
};
const CLOTH = [0x1f2a44, 0x1a1a1c, 0xeeeeea, 0xcdb79e, 0x6b6b3a, 0x6e1f2a, 0x3b5b85, 0x8a8a8a, 0xd99aa8, 0xc9a13a, 0x8fb4d8, 0xb32a2a, 0x2f5d50];

// ─── xaridorlar yuradigan nuqtalar ───
// Har nuqta bitta "yo'lak" (lane, x = const) ga bog'langan: yo'lak bo'ylab boriladi, keyin yon tomonga bir qadam.
// Yo'laklar orasida faqat ko'ndalang yo'laklar (lanesZ) orqali o'tiladi — javonlarga urilmaydi.
const SHOPS = {
  market: { lanesZ: [-9.2, 8.4], door: { lane: -17, x: -17, z: -1 }, gate: [-7.6, -1] },
  fashion: { lanesZ: [-8.5, -2.5, 3.5, 9.5], door: { lane: 11, x: 11, z: -1 }, gate: [7.6, -1] },
};
export const SPOTS = { market: [], fashion: [] };
const spot = (shop, lane, x, z, yaw, extra) => SPOTS[shop].push({ shop, lane, x, z, yaw, ...extra });
for (const a of AISLES)
  for (const z of [-5, -1.5, 2, 5.5]) {
    spot('market', a.lane, a.lane - 0.72, z, -Math.PI / 2);
    if (a.lane < -18) spot('market', a.lane, a.lane + 0.72, z, Math.PI / 2);
  }
for (const a of AISLES.slice(0, 5)) spot('market', a.lane, a.lane, 9.1, 0); // meva-sabzavot rastalari
for (const zc of CHECKOUTS) spot('market', -17, -13.0, zc - 0.95, 0, { pay: true });
for (const r of RACKS) {
  spot('fashion', r.x - 3, r.x - 1.75, r.z, Math.PI / 2);
  spot('fashion', r.x + 3, r.x + 1.75, r.z, -Math.PI / 2);
}
for (const t of TABLES) {
  spot('fashion', t.x - 3, t.x - 1.55, t.z, Math.PI / 2);
  spot('fashion', t.x + 3, t.x + 1.55, t.z, -Math.PI / 2);
}
for (const L of [11, 17, 23, 29]) spot('fashion', L, L, 10.25, 0); // devor bo'ylab ilgichlar
for (let i = 0; i < FIT.n; i++) spot('fashion', 35, 35.5, FIT.z1 + FIT.w * (i + 0.5), Math.PI / 2);
spot('fashion', 35, 37.4, -6.5, Math.PI / 2); // katta oyna oldida
spot('fashion', 11, FCOUNTER.x, FCOUNTER.z - 1.05, 0, { pay: true });

// ─────────────────────────── Yozuvlar ───────────────────────────
function signMat(w, h, draw, emissive = 0.6) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive, roughness: 0.45, metalness: 0.1 });
  m.userData.ownUV = true;
  return m;
}
const SANS = 'Manrope, "Segoe UI", Arial, sans-serif';

function bagIcon(g, cx, cy, s, col) {
  g.fillStyle = col;
  g.fillRect(cx - s * 0.42, cy - s * 0.18, s * 0.84, s * 0.68);
  g.strokeStyle = col;
  g.lineWidth = s * 0.08;
  g.beginPath();
  g.arc(cx, cy - s * 0.18, s * 0.22, Math.PI, 0);
  g.stroke();
}
function cartIcon(g, cx, cy, s, col) {
  g.strokeStyle = col;
  g.lineWidth = s * 0.09;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - s * 0.6, cy - s * 0.42);
  g.lineTo(cx - s * 0.42, cy - s * 0.42);
  g.lineTo(cx - s * 0.24, cy + s * 0.2);
  g.lineTo(cx + s * 0.44, cy + s * 0.2);
  g.lineTo(cx + s * 0.56, cy - s * 0.24);
  g.lineTo(cx - s * 0.34, cy - s * 0.24);
  g.stroke();
  g.fillStyle = col;
  for (const x of [-0.14, 0.36]) {
    g.beginPath();
    g.arc(cx + x * s, cy + s * 0.42, s * 0.09, 0, Math.PI * 2);
    g.fill();
  }
}
function hangerIcon(g, cx, cy, s, col) {
  g.strokeStyle = col;
  g.lineWidth = s * 0.08;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(cx, cy - s * 0.34, s * 0.12, Math.PI * 0.9, Math.PI * 2.35);
  g.moveTo(cx, cy - s * 0.2);
  g.lineTo(cx - s * 0.58, cy + s * 0.3);
  g.lineTo(cx + s * 0.58, cy + s * 0.3);
  g.closePath();
  g.stroke();
}

/** "CITY MALL" — to'q ko'k fonda oq harflar, oltin chiziq, chap tomonida xarid sumkasi belgisi */
function mallBoard(g, w, h) {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#17263f');
  grd.addColorStop(1, '#0c1526');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  bagIcon(g, h * 0.62, h * 0.5, h * 0.55, '#f2c46b');
  bagIcon(g, w - h * 0.62, h * 0.5, h * 0.55, '#f2c46b');
  g.fillStyle = '#ffffff';
  g.font = `800 ${Math.round(h * 0.56)}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = `${Math.round(h * 0.1)}px`;
  g.fillText('CITY MALL', w / 2, h * 0.47, w - h * 2.2);
  g.fillStyle = '#f2c46b';
  g.fillRect(w * 0.26, h * 0.84, w * 0.48, h * 0.03);
}
function shopBoard(g, w, h, { title, sub, bg, fg, accent, icon }) {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  icon(g, h * 0.6, h * 0.52, h * 0.62, accent);
  g.fillStyle = fg;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.letterSpacing = `${Math.round(h * 0.05)}px`;
  g.font = `800 ${Math.round(h * 0.46)}px ${SANS}`;
  g.fillText(title, h * 1.2, h * 0.42, w - h * 1.4);
  g.letterSpacing = '0px';
  g.font = `600 ${Math.round(h * 0.17)}px ${SANS}`;
  g.globalAlpha = 0.85;
  g.fillText(sub, h * 1.22, h * 0.78, w - h * 1.4);
  g.globalAlpha = 1;
}
function plainBoard(g, w, h, text, bg = '#1f7a4d', fg = '#ffffff') {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(h * 0.42)}px ${SANS}`;
  g.fillText(text, w / 2, h * 0.53, w - h * 0.4);
}
/** Yo'l ko'rsatkich: viewer qaragan tomonga qarab strelkalar (chap/o'ng) */
function dirBoard(g, w, h, left, right) {
  g.fillStyle = '#121a2a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2c46b';
  g.textAlign = 'center';
  g.font = `800 ${Math.round(w * 0.14)}px ${SANS}`;
  g.fillText('CITY MALL', w / 2, h * 0.12);
  g.fillRect(w * 0.2, h * 0.16, w * 0.6, 3);
  const row = (y, text, dir, col) => {
    g.fillStyle = col;
    g.fillRect(w * 0.08, y - h * 0.06, w * 0.84, h * 0.12);
    g.fillStyle = '#ffffff';
    g.font = `700 ${Math.round(w * 0.075)}px ${SANS}`;
    g.textAlign = dir < 0 ? 'left' : 'right';
    g.textBaseline = 'middle';
    const arrow = dir < 0 ? '← ' : ' →';
    g.fillText(dir < 0 ? arrow + text : text + arrow, dir < 0 ? w * 0.12 : w * 0.88, y);
  };
  row(h * 0.34, left[0], -1, left[1]);
  row(h * 0.52, right[0], 1, right[1]);
  g.fillStyle = '#c9cfdb';
  g.textAlign = 'center';
  g.font = `600 ${Math.round(w * 0.06)}px ${SANS}`;
  g.fillText('Bankomat · Dam olish joyi', w / 2, h * 0.72);
  g.fillText('Har kuni 08:00 — 23:00', w / 2, h * 0.86);
}

// ─────────────────────────── Bino ───────────────────────────
function glassZ(b, x1, x2, z, y1, y2, band) {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  if (y1 > 0.01) b.box('darkClad', w, y1, T, cx, y1 / 2, z);
  b.box(band, w, FH - y2, T, cx, (y2 + FH) / 2, z);
  b.box('glassInterior', w, y2 - y1, 0.03, cx, (y1 + y2) / 2, z);
  const n = Math.max(1, Math.round(w / 2.4));
  for (let i = 0; i <= n; i++) b.box('frameBlack', 0.08, y2 - y1, 0.16, x1 + (w * i) / n, (y1 + y2) / 2, z);
  b.box('frameBlack', w, 0.08, 0.16, cx, y1, z);
  b.box('frameBlack', w, 0.08, 0.16, cx, y2, z);
}
function wallZ(b, x1, x2, z, face, outer, inner) {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  b.box(outer, w, FH, 0.12, cx, FH / 2, z + face * 0.09);
  b.box(inner, w, H, 0.18, cx, H / 2, z - face * 0.06);
}
function wallX(b, z1, z2, x, face, outer, inner) {
  const d = z2 - z1,
    cz = (z1 + z2) / 2;
  b.box(outer, 0.12, FH, d, x + face * 0.09, FH / 2, cz);
  b.box(inner, 0.18, H, d, x - face * 0.06, H / 2, cz);
}

const PANEL = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
PANEL.userData.noCast = true;
const SKY = new THREE.MeshBasicMaterial({ color: 0xe2eefa });
SKY.userData.noCast = true;
const SPOT = new THREE.MeshBasicMaterial({ color: 0xfff0d8 });
SPOT.userData.noCast = true;
const CEIL = new THREE.MeshStandardMaterial({ color: 0xf3f2ef, emissive: 0xd8d6d0, emissiveIntensity: 0.55, roughness: 0.95 });
CEIL.name = 'ceiling';

function buildShell(b, S) {
  const clad = matVariant('stuccoWhite', 0xe9e6e0);
  const inner = matVariant('wall', 0xf1efea);
  const gold = matVariant('brass', 0xc9a25a, { roughness: 0.35 });
  // poydevor va pollar: supermarket — kafel, atrium — marmar, kiyim do'koni — yog'och
  b.box('fountainStone', M.w + 0.8, FY, M.d + 0.8, 0, FY / 2, 0);
  b.flat('floorTile', HW - AW, M.d, -(HW + AW) / 2, FY + 0.003, 0);
  b.flat('marble', AW * 2, M.d, 0, FY + 0.003, 0);
  b.flat(matVariant('oak', 0xd2b08a), HW - AW, M.d, (HW + AW) / 2, FY + 0.003, 0);
  b.flat(matVariant('rugGrey', 0x2a2a2c), 4.6, 2.4, 0, FY + 0.006, Z0 + 1.5); // kirishdagi gilam

  // ── shimoliy fasad: ikki tomonda vitrinalar, o'rtada kirish portali ──
  const PX = AW + 0.35;
  b.box(clad, 1.2, FH, T, -HW + 0.6, FH / 2, Z0);
  b.box(clad, 1.2, FH, T, HW - 0.6, FH / 2, Z0);
  glassZ(b, -HW + 1.2, -PX, Z0, 0.4, 4.8, clad);
  glassZ(b, PX, HW - 1.2, Z0, 0.4, 4.8, clad);
  glassZ(b, -PX, -DOOR_W / 2, Z0, 0, 4.8, clad);
  glassZ(b, DOOR_W / 2, PX, Z0, 0, 4.8, clad);
  b.box('glassInterior', DOOR_W, 4.8 - 3.1, 0.03, 0, (3.1 + 4.8) / 2, Z0);
  b.box(clad, DOOR_W, FH - 4.8, T, 0, (4.8 + FH) / 2, Z0);
  for (const s of [-1, 1]) b.box('frameBlack', 0.14, 3.1, 0.22, (s * DOOR_W) / 2, 1.55, Z0);
  b.box('frameBlack', DOOR_W + 0.14, 0.14, 0.22, 0, 3.1, Z0);
  block(-HW, -DOOR_W / 2, Z0 - T / 2, Z0 + T / 2);
  block(DOOR_W / 2, HW, Z0 - T / 2, Z0 + T / 2);
  // portal: ikki ustun, tepada "CITY MALL" yozuvi, eshik ustida soyabon
  for (const s of [-1, 1]) {
    b.box('darkClad', 0.7, FH + 1.6, 1.1, s * PX, (FH + 1.6) / 2, Z0 - 0.45);
    block(s * PX - 0.35, s * PX + 0.35, Z0 - 1.0, Z0);
  }
  b.box('darkClad', 2 * PX + 0.7, 2.3, 1.1, 0, FH + 0.45, Z0 - 0.45);
  b.box(gold, 2 * PX + 0.74, 0.06, 1.14, 0, FH - 0.66, Z0 - 0.45);
  b.add(new THREE.PlaneGeometry(11.6, 1.95), S.mall, { x: 0, y: FH + 0.45, z: Z0 - 1.01, ry: Math.PI });
  b.add(new THREE.PlaneGeometry(11.6, 1.95), S.mall, { x: 0, y: FH + 0.45, z: Z0 + 0.11 }); // ichkaridan ham ko'rinadi (ship ustida yashirin)
  b.box('darkClad', 2 * PX - 0.7, 0.22, 2.4, 0, 3.75, Z0 - 1.2);
  b.box(gold, 2 * PX - 0.66, 0.05, 2.44, 0, 3.63, Z0 - 1.2);
  for (const x of [-4, -1.4, 1.4, 4]) for (const z of [Z0 - 0.6, Z0 - 1.8]) b.cyl('lampShade', 0.1, 0.1, 0.03, x, 3.62, z, 14);
  // do'kon yozuvlari vitrinalar ustida
  const sx = (HW + AW) / 2 + 0.2;
  b.add(new THREE.PlaneGeometry(9.6, 1.6), S.market, { x: -sx, y: 6.35, z: Z0 - 0.17, ry: Math.PI });
  b.add(new THREE.PlaneGeometry(9.6, 1.6), S.fashion, { x: sx, y: 6.35, z: Z0 - 0.17, ry: Math.PI });
  // kirish yonida gul tuvaklari
  for (const s of [-1, 1]) {
    const x = s * (PX + 1.3),
      z = Z0 - 0.75;
    b.cyl('potConcrete', 0.4, 0.33, 0.8, x, FY + 0.4, z, 18);
    b.cyl('trunk', 0.04, 0.05, 1.2, x, FY + 1.3, z, 6);
    for (let k = 0; k < 6; k++) b.sphere('plantLeaves', 0.34, x + Math.cos(k) * 0.22, FY + 1.9 + (k % 3) * 0.17, z + Math.sin(k * 1.7) * 0.22, { seg: 8, segY: 6 });
    block(x - 0.42, x + 0.42, z - 0.42, z + 0.42);
  }

  // ── janubiy va yon devorlar (tashqarida vertikal qovurg'alar) ──
  wallZ(b, -HW, HW, HD, 1, clad, inner);
  wallX(b, -HD - T / 2, HD + T / 2, -HW, -1, clad, inner);
  wallX(b, -HD - T / 2, HD + T / 2, HW, 1, clad, inner);
  block(-HW, HW, HD - T / 2, HD + T / 2);
  block(-HW - T / 2, -HW + T / 2, -HD, HD);
  block(HW - T / 2, HW + T / 2, -HD, HD);
  for (let x = -HW + 3; x < HW - 1; x += 4) b.box('darkClad', 0.28, FH - 0.6, 0.3, x, (FH - 0.6) / 2 + 0.3, HD + 0.3);
  for (const s of [-1, 1]) for (let z = -HD + 2.5; z < HD - 1; z += 4) b.box('darkClad', 0.3, FH - 0.6, 0.28, s * (HW + 0.3), (FH - 0.6) / 2 + 0.3, z);
  b.add(new THREE.PlaneGeometry(9, 1.5), S.mall, { x: 0, y: 6.4, z: HD + 0.47 }); // ko'l tomonda ham yozuv
  b.box('darkClad', 9.3, 1.75, 0.12, 0, 6.4, HD + 0.4);

  // ── atrium va do'konlar orasidagi devorlar: shimolda vitrina, o'rtada keng kirish, janubda yaxlit ──
  for (const s of [-1, 1]) {
    const x = s * AW;
    const z1 = Z0 + T / 2,
      z2 = OPEN.z1,
      d = z2 - z1,
      cz = (z1 + z2) / 2;
    b.box('darkClad', T, 0.35, d, x, FY + 0.175, cz);
    b.box(inner, T, H - 3.6, d, x, (3.6 + H) / 2, cz);
    b.box('glassInterior', 0.03, 3.6 - 0.35 - FY, d, x, (0.35 + FY + 3.6) / 2, cz);
    const n = Math.max(1, Math.round(d / 2.2));
    for (let i = 0; i <= n; i++) b.box('frameBlack', 0.16, 3.6 - 0.35 - FY, 0.08, x, (0.35 + FY + 3.6) / 2, z1 + (d * i) / n);
    b.box('frameBlack', 0.16, 0.08, d, x, 3.6, cz);
    block(x - T / 2, x + T / 2, -HD, OPEN.z1);
    const sd = HD - T / 2 - OPEN.z2;
    b.box(inner, T, H, sd, x, H / 2, OPEN.z2 + sd / 2);
    b.box('walnut', 0.04, H - 1.2, sd - 0.4, x + s * -(T / 2 + 0.02), (H - 1.2) / 2 + 0.6, OPEN.z2 + sd / 2); // atrium tomonda yog'och panel
    block(x - T / 2, x + T / 2, OPEN.z2, HD);
    b.box(inner, T, H - 3.6, OPEN.z2 - OPEN.z1, x, (3.6 + H) / 2, (OPEN.z1 + OPEN.z2) / 2);
    b.box('darkClad', T + 0.12, 0.3, OPEN.z2 - OPEN.z1 + 0.3, x, 3.75, (OPEN.z1 + OPEN.z2) / 2);
    for (const zz of [OPEN.z1, OPEN.z2]) b.box('darkClad', T + 0.12, 3.6, 0.15, x, 1.8, zz);
    b.add(new THREE.PlaneGeometry(5.6, 0.93), s < 0 ? S.market : S.fashion, {
      x: x - s * (T / 2 + 0.08),
      y: 4.55,
      z: (OPEN.z1 + OPEN.z2) / 2,
      ry: s < 0 ? Math.PI / 2 : -Math.PI / 2,
    });
  }

  // ── ship va yorug'lik ──
  // ship quyosh nuri tushmaydigan joyda — chiroqlardan yoritilgandek biroz o'zi nurlanadi
  b.add(new THREE.PlaneGeometry(M.w, M.d), CEIL, { x: 0, y: H, z: 0, rx: Math.PI / 2 });
  for (const z of [-9, -4.5, 0, 4.5, 9]) b.add(new THREE.PlaneGeometry(31, 0.26), PANEL, { x: -22.4, y: H - 0.02, z, rx: Math.PI / 2 });
  b.add(new THREE.PlaneGeometry(8.6, 19), SKY, { x: 0, y: H - 0.02, z: -0.5, rx: Math.PI / 2 }); // atrium ustidagi yorug' tom
  for (const s of [-1, 1]) {
    b.box('darkClad', 0.2, 0.3, 19.4, s * 4.4, H - 0.15, -0.5);
    b.box('darkClad', 9, 0.3, 0.2, 0, H - 0.15, -0.5 + s * 9.6);
  }
  for (let x = 9; x < HW - 1; x += 3) for (let z = -9.5; z < HD - 0.5; z += 3) b.cyl(SPOT, 0.11, 0.11, 0.04, x, H - 0.02, z, 12);

  // ── tom: parapet va ventilyatsiya qurilmalari ──
  b.box('roofFlat', M.w + 0.6, 0.45, M.d + 0.6, 0, FH + 0.225, 0);
  for (const s of [-1, 1]) {
    b.box(clad, M.w + 0.6, 0.6, 0.25, 0, FH + 0.75, s * (HD + 0.18));
    b.box(clad, 0.25, 0.6, M.d + 0.6, s * (HW + 0.18), FH + 0.75, 0);
  }
  for (const [x, z] of [[-26, 3], [-13, -2], [18, 4], [30, -3]]) {
    b.box('concreteDark', 3, 1.4, 2, x, FH + 1.15, z);
    b.cyl('metalRail', 0.6, 0.6, 0.2, x, FH + 1.95, z, 16);
  }
}

// ─────────────────────────── Atrium ───────────────────────────
function buildAtrium(b, S) {
  // daraxtli gulzor
  b.cyl('fountainStone', 1.5, 1.55, 0.55, 0, FY + 0.275, PL_Z, 40);
  b.cyl('soil', 1.38, 1.38, 0.02, 0, FY + 0.55, PL_Z, 40);
  b.cyl('trunk', 0.09, 0.14, 2.6, 0, FY + 1.85, PL_Z, 10);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.1;
    b.sphere('plantLeaves', 0.62 - (k % 3) * 0.08, Math.cos(a) * 0.7, FY + 3.1 + (k % 4) * 0.28, PL_Z + Math.sin(a) * 0.7, { seg: 10, segY: 8 });
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    b.sphere('flowerYellow', 0.07, Math.cos(a) * 1.2, FY + 0.62, PL_Z + Math.sin(a) * 1.2, { seg: 6, segY: 4 });
  }
  block(-1.55, 1.55, PL_Z - 1.55, PL_Z + 1.55);
  // skameykalar
  for (const s of [-1, 1]) {
    b.box('benchWood', 0.5, 0.08, 2.2, s * 3.4, FY + 0.45, PL_Z);
    for (const dz of [-0.85, 0.85]) b.box('metalBlack', 0.44, 0.41, 0.06, s * 3.4, FY + 0.205, PL_Z + dz);
    block(s * 3.4 - 0.27, s * 3.4 + 0.27, PL_Z - 1.1, PL_Z + 1.1);
  }
  // yo'l ko'rsatkich ustuni
  b.box('darkClad', 0.9, 2.3, 0.2, 3.9, FY + 1.15, -8.2);
  b.add(new THREE.PlaneGeometry(0.8, 1.6), S.dirN, { x: 3.9, y: FY + 1.3, z: -8.31, ry: Math.PI });
  b.add(new THREE.PlaneGeometry(0.8, 1.6), S.dirS, { x: 3.9, y: FY + 1.3, z: -8.09 });
  block(3.4, 4.4, -8.35, -8.05);
  // bankomat
  b.box(matVariant('cabinetDark', 0x3b4048), 0.55, 1.65, 0.75, -5.55, FY + 0.825, 7.6);
  b.box('screen', 0.02, 0.32, 0.42, -5.27, FY + 1.28, 7.6);
  b.box(matVariant('cabinetWhite', 0x2f7a5a), 0.04, 0.18, 0.75, -5.26, FY + 1.6, 7.6);
  block(-5.85, -5.25, 7.2, 8.0);
  // devor yonida gul tuvaklari
  for (const [x, z] of [[-4.8, 10.6], [4.8, 10.6], [-4.8, -10.6]]) {
    b.cyl('potWhite', 0.32, 0.26, 0.7, x, FY + 0.35, z, 16);
    for (let k = 0; k < 5; k++) b.sphere('plantLeaves', 0.28, x + Math.cos(k * 1.3) * 0.15, FY + 0.95 + (k % 3) * 0.15, z + Math.sin(k * 1.3) * 0.15, { seg: 8, segY: 6 });
    block(x - 0.34, x + 0.34, z - 0.34, z + 0.34);
  }
}

// ─────────────────────────── Supermarket ───────────────────────────
const _mm = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const mtx = (x, y, z, sx, sy, sz, ry = 0) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, ry), _s.set(sx, sy, sz));

/** Bitta javon tokchasini mahsulot bilan to'ldiradi (old tomoni yo'lakka qaragan) */
function fillShelf(P, x, s, y, z1, z2full, cat, r, skip = []) {
  const front = x + s * 0.43;
  let z = z1 + 0.08;
  while (z < z2full - 0.14) {
    // Sensey Market bo'limi (o'yinchi oladigan mahsulot) — bu joyni market.js to'ldiradi
    const sk = skip.find(([a, b]) => z >= a - 0.04 && z < b);
    if (sk) {
      z = sk[1] + 0.05;
      continue;
    }
    const nxt = skip.reduce((m, [a]) => (a > z ? Math.min(m, a) : m), Infinity);
    const z2 = Math.min(z2full, nxt + 0.02);
    if (z2 - z < 0.2) {
      z = nxt;
      continue;
    }
    const col = cat.col[Math.floor(r() * cat.col.length)];
    const n = 2 + Math.floor(r() * 4);
    if (r() < cat.p) {
      const rr = cat.r ? lerp(cat.r, r()) : 0.032 + r() * 0.016;
      const h = lerp(cat.h, r());
      const list = cat.shape === 'can' ? P.can : P.bottle;
      for (let k = 0; k < n && z + 2 * rr < z2 - 0.08; k++) {
        for (const row of [0, 1]) {
          const px = front - s * rr * (1 + row * 2.15);
          list.push(cat.shape === 'can' ? mtx(px, y + h / 2, z + rr, rr * 2, h, rr * 2) : mtx(px, y, z + rr, rr * 2, h, rr * 2), col);
        }
        z += rr * 2 + 0.008;
      }
    } else {
      const w = cat.w ? lerp(cat.w, r()) : 0.06 + r() * 0.14;
      const h = lerp(cat.h, r());
      const d = 0.18 + r() * 0.16;
      for (let k = 0; k < n && z + w < z2 - 0.08; k++) {
        P.box.push(mtx(front - (s * d) / 2, y + h / 2, z + w / 2, d, h, w), col);
        z += w + 0.006;
      }
    }
    z += 0.03 + r() * 0.05;
  }
}

function buildMarket(b, P, r, S) {
  const body = matVariant('cabinetWhite', 0xecebe7);
  const green = matVariant('cabinetWhite', 0x1f7a4d, { roughness: 0.5 });
  const [z1, z2] = SHELF_Z;
  const L = z2 - z1;
  // ── javonlar ──
  for (const x of SHELF_X) {
    b.box(body, 0.9, 0.12, L, x, FY + 0.06, 0);
    b.box(body, 0.05, 1.95, L, x, FY + 0.975, 0);
    for (const y of LEVELS)
      for (const s of [-1, 1]) {
        if (y > 0.2) b.box(body, 0.42, 0.025, L, x + s * 0.235, FY + y - 0.0125, 0);
        b.box(green, 0.012, 0.045, L, x + s * 0.452, FY + y - 0.02, 0);
      }
    for (const zz of [z1, z2]) b.box(body, 0.92, 1.95, 0.05, x, FY + 0.975, zz);
    b.box(green, 0.92, 0.14, L + 0.06, x, FY + 2.02, 0);
    block(x - 0.47, x + 0.47, z1 - 0.04, z2 + 0.04);
    for (const s of [-1, 1]) {
      const lane = x + s * 2;
      const a = AISLES.reduce((best, q) => (Math.abs(q.lane - lane) < Math.abs(best.lane - lane) ? q : best));
      const cat = CATS[a.cats[s > 0 ? 0 : a.cats.length - 1]];
      const skip = SHELF_ZONES.filter((q) => q[1] === x && q[2] === s).map((q) => [q[3] - 0.6, q[3] + 0.6]);
      for (const y of LEVELS) fillShelf(P, x, s, FY + y, z1, z2, cat, r, skip);
    }
    // javon uchlarida aksiya qutilari
    for (const zz of [z1 - 0.45, z2 + 0.45]) {
      const col = [0xd2421d, 0xf2c14e, 0x2a63b0][Math.floor(r() * 3)];
      for (let k = 0; k < 3; k++) P.box.push(mtx(x + (r() - 0.5) * 0.06, FY + 0.15 + k * 0.3, zz, 0.62, 0.28, 0.4, (r() - 0.5) * 0.1), col);
      block(x - 0.35, x + 0.35, zz - 0.22, zz + 0.22);
    }
  }
  // yo'lak yozuvlari (javonlar ustida osilgan, ikki tomonlama)
  AISLES.forEach((a, i) => {
    for (const ry of [0, Math.PI]) b.add(new THREE.PlaneGeometry(2.5, 0.62), S.aisles[i], { x: a.lane, y: 3.6, z: ry ? -0.01 : 0.01, ry });
    for (const dx of [-1, 1]) b.box('metalBlack', 0.015, H - 3.9, 0.015, a.lane + dx * 1.1, (H + 3.9) / 2, 0);
  });

  // ── muzlatkichlar (g'arbiy devor bo'ylab, shisha eshikli) ──
  const fx0 = -HW + T / 2,
    fd = 0.8,
    fx = fx0 + fd / 2;
  const fz1 = -10,
    fz2 = 10,
    FL = fz2 - fz1;
  const inner = new THREE.MeshStandardMaterial({ color: 0xe4edf5, emissive: 0xd4e6ff, emissiveIntensity: 0.7, roughness: 0.6 });
  inner.userData.noCast = true;
  const shelfM = matVariant('cabinetWhite', 0xb8bfc6, { roughness: 0.4 });
  b.box(inner, 0.04, 2.0, FL, fx0 + 0.03, FY + 1.18, 0);
  b.box('cabinetDark', fd, 0.18, FL, fx, FY + 0.09, 0);
  b.box('cabinetDark', fd, 0.32, FL, fx, FY + 2.34, 0);
  b.box(PANEL, 0.02, 0.05, FL, fx0 + fd - 0.06, FY + 2.15, 0);
  for (const y of [...FLEVELS, 1.88]) b.box(shelfM, fd - 0.1, 0.02, FL, fx - 0.03, FY + y, 0);
  for (let z = fz1; z <= fz2 + 0.01; z += 1) {
    b.box('frameBlack', 0.05, 2.0, 0.05, fx0 + fd, FY + 1.18, z);
    if (z < fz2) b.box('metalBlack', 0.04, 0.6, 0.025, fx0 + fd + 0.03, FY + 1.2, z + 0.12);
  }
  b.box('glassInterior', 0.02, 2.0, FL, fx0 + fd, FY + 1.18, 0);
  for (const zz of [fz1, fz2]) b.box('cabinetDark', fd, 2.5, 0.06, fx, FY + 1.25, zz);
  b.add(new THREE.PlaneGeometry(3, 0.75), S.cold, { x: fx0 + 0.06, y: FY + 2.85, z: 0, ry: Math.PI / 2 });
  block(fx0, fx0 + fd + 0.05, fz1 - 0.05, fz2 + 0.05);
  const FCOL = [0xf2f2ee, 0x2f6fb5, 0xf08a24, 0xc4262e, 0x3c8d3a, 0xf0d040, 0x3a1a12, 0xe9e2d0];
  const front = fx0 + fd - 0.07;
  const fskip = FREEZER_ZONES.map(([, zc]) => [zc - FZ_W / 2, zc + FZ_W / 2]);
  for (const y of FLEVELS) {
    let z = fz1 + 0.06;
    while (z < fz2 - 0.12) {
      const sk = fskip.find(([a, b]) => z >= a - 0.04 && z < b);
      if (sk) {
        z = sk[1] + 0.05;
        continue;
      }
      if (fskip.some(([a]) => a > z && a - z < 0.5)) {
        z = fskip.find(([a]) => a > z && a - z < 0.5)[0];
        continue;
      }
      const col = FCOL[Math.floor(r() * FCOL.length)];
      const n = 3 + Math.floor(r() * 4);
      const bottle = r() < 0.55;
      const rr = bottle ? 0.034 + r() * 0.012 : 0.04 + r() * 0.012;
      const h = bottle ? 0.22 + r() * 0.1 : 0.17 + r() * 0.08;
      const lim = Math.min(fz2 - 0.06, ...fskip.filter(([a]) => a > z).map(([a]) => a - 0.03));
      for (let k = 0; k < n && z + 2 * rr < lim; k++) {
        for (let row = 0; row < 3; row++) {
          const px = front - rr * (1 + row * 2.1);
          if (bottle) P.bottle.push(mtx(px, FY + y + 0.01, z + rr, rr * 2, h, rr * 2), col);
          else P.box.push(mtx(px, FY + y + 0.01 + h / 2, z + rr, rr * 2, h, rr * 2), col);
        }
        z += rr * 2 + 0.01;
      }
      z += 0.04;
    }
  }

  // ── meva-sabzavot rastalari (janubiy devor yonida, qiya yashiklar) ──
  const wood = matVariant('benchWood', 0x9a6b44);
  const tilt = -0.28;
  const ca = Math.cos(tilt),
    sa = Math.sin(tilt);
  const R = new THREE.Matrix4().makeRotationAxis(XAX, tilt);
  let pi = 0;
  for (const cx of [-35, -30.6, -26.2, -21.8]) {
    b.box('cabinetDark', 3.8, 0.66, 1.3, cx, FY + 0.33, 10.55);
    block(cx - 1.92, cx + 1.92, 9.86, HD - T / 2);
    for (let j = 0; j < 3; j++) {
      const x = cx - 1.26 + j * 1.26;
      const y0 = FY + 0.84,
        z0 = 10.5;
      const at = (ly, lz2) => [y0 + ly * ca - lz2 * sa, z0 + ly * sa + lz2 * ca];
      b.add(new THREE.BoxGeometry(1.2, 0.04, 1.2), wood, { x, y: y0, z: z0, rx: tilt });
      for (const [ly, lz2, hh] of [[0.07, -0.58, 0.14], [0.11, 0.58, 0.22]]) {
        const [yy, zz] = at(ly, lz2);
        b.add(new THREE.BoxGeometry(1.2, hh, 0.04), wood, { x, y: yy, z: zz, rx: tilt });
      }
      for (const s of [-1, 1]) {
        const [yy, zz] = at(0.09, 0);
        b.add(new THREE.BoxGeometry(0.04, 0.18, 1.2), wood, { x: x + s * 0.58, y: yy, z: zz, rx: tilt });
      }
      // mevalar: yashik tubida qator-qator
      // cho'ziq mevalar (bodring, sabzi, banan) yashik bo'ylab yotadi
      const [col, fr, , el = 1] = PRODUCE[pi++ % PRODUCE.length];
      const step = fr * 2.05;
      const ustep = step * el;
      const base = new THREE.Matrix4().makeTranslation(x, y0, z0).multiply(R);
      for (let layer = 0; layer < (fr < 0.08 ? 2 : 1); layer++)
        for (let u = -0.55 + fr * el + layer * fr; u <= 0.55 - fr * el; u += ustep)
          for (let v = -0.55 + fr + layer * fr; v <= 0.55 - fr; v += step) {
            const ly = 0.02 + fr + layer * fr * 1.5;
            const k = fr * 2 * (0.9 + r() * 0.2);
            const local = new THREE.Matrix4().compose(
              _p.set(u + (r() - 0.5) * fr * 0.3, ly, v + (r() - 0.5) * fr * 0.3),
              el > 1 ? _q.setFromAxisAngle(UP, (r() - 0.5) * 0.25) : _q.identity(),
              _s.set(k * el, k, k)
            );
            const c = new THREE.Color(col).offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.08);
            P.ball.push(_mm.copy(base).multiply(local).clone(), c.getHex());
          }
    }
    // narx taxtachasi
    b.box('cabinetDark', 3.8, 0.5, 0.05, cx, FY + 1.6, 11.15);
  }

  // ── kassalar ──
  const steelM = matVariant('cabinetWhite', 0xa4a8ac, { roughness: 0.55, metalness: 0.35, envMapIntensity: 0.3 });
  for (const zc of CHECKOUTS) {
    b.box('cabinetDark', 2.8, 0.86, 0.8, -12.8, FY + 0.43, zc);
    b.box('rubber', 1.9, 0.02, 0.5, -13.3, FY + 0.87, zc - 0.05);
    b.box(steelM, 0.8, 0.03, 0.72, -11.8, FY + 0.875, zc);
    b.box('metalBlack', 0.05, 0.3, 0.05, -12.4, FY + 1.02, zc + 0.22);
    b.box('screen', 0.36, 0.25, 0.03, -12.4, FY + 1.27, zc + 0.22, 0, { rx: -0.2 });
    b.box('metalBlack', 0.09, 0.04, 0.16, -13.0, FY + 0.9, zc - 0.3);
    b.box(matVariant('cabinetWhite', 0xd94032), 0.4, 0.9, 0.35, -14.4, FY + 0.45, zc); // shirinliklar tokchasi
    b.cyl('metalBlack', 0.025, 0.025, 1.6, -14.1, FY + 1.7, zc + 0.3, 8);
    b.add(new THREE.PlaneGeometry(1.1, 0.28), S.kassa, { x: -14.12, y: FY + 2.6, z: zc + 0.3, ry: -Math.PI / 2 });
    b.add(new THREE.PlaneGeometry(1.1, 0.28), S.kassa, { x: -14.08, y: FY + 2.6, z: zc + 0.3, ry: Math.PI / 2 });
    block(-14.62, -11.4, zc - 0.42, zc + 0.42);
  }

  // ── aravachalar va savatlar (kirish yonida) ──
  const chrome = matVariant('frameBlack', 0xb9bdc2, { metalness: 0.6, roughness: 0.4 });
  const redP = matVariant('cabinetWhite', 0xc62828, { roughness: 0.6 });
  for (let k = 0; k < 5; k++) cart(b, -8.3, 6.2 + k * 0.32, 0, chrome, redP);
  block(-8.75, -7.85, 5.6, 8.0);
  for (let k = 0; k < 7; k++) b.box(redP, 0.46, 0.07, 0.34, -7.3, FY + 0.05 + k * 0.075, -3.8, k * 0.02);
  b.box(redP, 0.46, 0.2, 0.34, -7.3, FY + 0.6, -3.8);
  block(-7.6, -7.0, -4.05, -3.55);
}

function cart(b, x, z, ry, c, red) {
  b.push(x, FY, z, ry);
  const W = 0.55,
    Lc = 0.85,
    y0 = 0.45,
    y1 = 0.92;
  for (const s of [-1, 1]) {
    b.box(c, 0.02, 0.02, Lc, (s * W) / 2, y0, 0);
    b.box(c, 0.02, 0.02, Lc, (s * W) / 2, y1, 0);
    for (let i = 0; i <= 6; i++) b.box(c, 0.008, y1 - y0, 0.008, (s * W) / 2, (y0 + y1) / 2, -Lc / 2 + (i * Lc) / 6);
    b.box(c, 0.02, 0.12, 0.02, (s * W) / 2, 0.96, -Lc / 2 - 0.06);
    b.box(c, 0.025, 0.4, 0.025, (s * W) / 2 - s * 0.05, 0.25, -Lc / 2 + 0.05, 0, { rx: 0.15 });
  }
  for (const zz of [-Lc / 2, Lc / 2]) {
    b.box(c, W, 0.02, 0.02, 0, y0, zz);
    b.box(c, W, 0.02, 0.02, 0, y1, zz);
  }
  b.box(c, W, 0.008, Lc, 0, y0, 0);
  b.box(red, W + 0.06, 0.035, 0.035, 0, 1.02, -Lc / 2 - 0.12);
  b.box(c, 0.03, 0.03, Lc + 0.1, 0, 0.1, 0);
  for (const sx of [-0.22, 0.22]) for (const sz of [-0.33, 0.33]) b.cyl('rubber', 0.05, 0.05, 0.03, sx, 0.05, sz, 10, { rz: Math.PI / 2 });
  b.pop();
}

// ─────────────────────────── Kiyim do'koni ───────────────────────────
function pickCol(r, base) {
  return base ?? CLOTH[Math.floor(r() * CLOTH.length)];
}

function roundRack(b, P, x, z, r, chrome) {
  b.cyl(chrome, 0.32, 0.36, 0.04, x, FY + 0.02, z, 24);
  b.cyl(chrome, 0.025, 0.025, 1.38, x, FY + 0.71, z, 8);
  b.add(new THREE.TorusGeometry(0.75, 0.016, 6, 40), chrome, { x, y: FY + 1.4, z, rx: Math.PI / 2 });
  for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) b.box(chrome, 0.75, 0.015, 0.015, x + Math.cos(a) * 0.375, FY + 1.4, z + Math.sin(a) * 0.375, -a);
  const n = 18;
  let col = pickCol(r);
  for (let i = 0; i < n; i++) {
    if (i % 4 === 0) col = pickCol(r);
    const a = (i / n) * Math.PI * 2 + r() * 0.05;
    const len = 0.62 + r() * 0.32;
    P.box.push(mtx(x + Math.cos(a) * 0.75, FY + 1.36 - len / 2, z + Math.sin(a) * 0.75, 0.46, len, 0.05, -a), col);
  }
  block(x - 1.0, x + 1.0, z - 1.0, z + 1.0);
}

function foldTable(b, P, x, z, r) {
  b.box('walnut', 1.9, 0.06, 0.95, x, FY + 0.82, z);
  for (const s of [-1, 1]) b.box('walnut', 0.06, 0.79, 0.9, x + s * 0.9, FY + 0.395, z);
  for (let i = 0; i < 5; i++)
    for (const j of [-1, 1]) {
      const c = new THREE.Color(pickCol(r));
      const n = 4 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const ck = c.clone().offsetHSL(0, 0, (k % 2) * 0.03);
        P.box.push(mtx(x - 0.72 + i * 0.36 + (r() - 0.5) * 0.02, FY + 0.85 + 0.035 * k + 0.0175, z + j * 0.22, 0.3, 0.033, 0.28, (r() - 0.5) * 0.06), ck.getHex());
      }
    }
  block(x - 0.98, x + 0.98, z - 0.5, z + 0.5);
}

function mannequin(b, x, z, ry, top, bottom, dress) {
  const skin = 'potWhite';
  b.push(x, FY + 0.25, z, ry);
  b.cyl('metalBlack', 0.22, 0.24, 0.03, 0, 0.015, 0, 20);
  if (dress) {
    for (const s of [-1, 1]) b.cyl(skin, 0.05, 0.04, 0.6, s * 0.08, 0.33, 0, 10);
    b.cyl(top, 0.16, 0.32, 0.72, 0, 0.92, 0, 18, { sz: 0.75 });
  } else {
    for (const s of [-1, 1]) b.cyl(bottom, 0.075, 0.06, 0.86, s * 0.09, 0.46, 0, 10);
    b.cyl(bottom, 0.17, 0.17, 0.18, 0, 0.92, 0, 14, { sz: 0.7 });
  }
  b.cyl(top, 0.2, 0.16, 0.55, 0, 1.25, 0, 16, { sz: 0.62 });
  b.sphere(top, 0.2, 0, 1.47, 0, { seg: 14, segY: 8, sy: 0.4, sz: 0.62 });
  for (const s of [-1, 1]) b.cyl(top, 0.05, 0.04, 0.6, s * 0.25, 1.18, 0, 8, { rz: s * 0.08 });
  b.cyl(skin, 0.045, 0.05, 0.12, 0, 1.58, 0, 10);
  b.sphere(skin, 0.11, 0, 1.73, 0, { seg: 14, segY: 10, sy: 1.15 });
  b.pop();
}

function buildFashion(b, P, r, S) {
  const chrome = matVariant('frameBlack', 0xb9bdc2, { metalness: 0.6, roughness: 0.4 });
  for (const q of RACKS) roundRack(b, P, q.x, q.z, r, chrome);
  for (const t of TABLES) foldTable(b, P, t.x, t.z, r);

  // ── janubiy devor bo'ylab uzun ilgich va tepasida taxlangan kiyimlar ──
  const rx1 = 10,
    rx2 = 34,
    rz = 11.2;
  b.box(chrome, rx2 - rx1, 0.03, 0.03, (rx1 + rx2) / 2, FY + 1.75, rz);
  for (let x = rx1; x <= rx2 + 0.01; x += 3) b.box(chrome, 0.03, 0.03, 0.42, x, FY + 1.75, rz + 0.19);
  let col = pickCol(r);
  for (let x = rx1 + 0.08; x < rx2 - 0.05; x += 0.075 + r() * 0.03) {
    if (r() < 0.12) col = pickCol(r);
    const len = 0.7 + (r() < 0.3 ? 0.35 : 0) + r() * 0.08;
    P.box.push(mtx(x, FY + 1.71 - len / 2, rz, 0.05, len, 0.46), col);
  }
  b.box('walnut', rx2 - rx1, 0.04, 0.4, (rx1 + rx2) / 2, FY + 2.3, HD - T / 2 - 0.2);
  for (let x = rx1 + 0.3; x < rx2 - 0.3; x += 0.42) {
    const c = new THREE.Color(pickCol(r));
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) P.box.push(mtx(x, FY + 2.32 + 0.035 * k + 0.0175, HD - T / 2 - 0.2, 0.3, 0.033, 0.28), c.clone().offsetHSL(0, 0, (k % 2) * 0.03).getHex());
  }
  block(rx1, rx2, 10.95, HD - T / 2);

  // ── kiyinish xonalari ──
  const x1 = FIT.x1,
    x2 = HW - T / 2,
    fdp = x2 - x1;
  const curtain = matVariant('fabricGrey', 0x5a4a6a);
  for (let i = 0; i <= FIT.n; i++) b.box('walnut', fdp, 2.3, 0.06, (x1 + x2) / 2, FY + 1.25, FIT.z1 + i * FIT.w);
  b.box('walnut', 0.08, 0.35, FIT.n * FIT.w + 0.06, x1, FY + 2.4, FIT.z1 + (FIT.n * FIT.w) / 2);
  for (let i = 0; i < FIT.n; i++) {
    const za = FIT.z1 + FIT.w * i;
    for (let k = 0; k < 7; k++) b.box(curtain, 0.04, 2.05, 0.16, x1 + 0.06 + (k % 2) * 0.05, FY + 1.17, za + 0.14 + k * 0.15);
    b.box(matVariant('mirror', 0x8a9096, { roughness: 0.08, envMapIntensity: 0.35 }), 0.02, 1.6, 0.7, x2 - 0.02, FY + 1.2, za + FIT.w / 2);
    b.cyl('leather', 0.18, 0.18, 0.45, x2 - 0.5, FY + 0.225, za + FIT.w / 2 + 0.45, 16);
  }
  b.add(new THREE.PlaneGeometry(1.9, 0.36), S.fit, { x: x1 - 0.05, y: FY + 2.85, z: FIT.z1 + (FIT.n * FIT.w) / 2, ry: -Math.PI / 2 });
  block(x1 - 0.06, x2, FIT.z1 - 0.05, FIT.z1 + FIT.n * FIT.w + 0.05);
  // katta oynalar (sharqiy devorda)
  for (const z of [-9.3, -7.9, -6.5, -5.1]) {
    b.box(matVariant('mirror', 0x8a9096, { roughness: 0.08, envMapIntensity: 0.35 }), 0.02, 2.1, 1.25, x2 - 0.01, FY + 1.25, z);
    b.box('walnut', 0.04, 2.2, 0.05, x2 - 0.02, FY + 1.25, z - 0.65);
  }

  // ── vitrina: past supada manekenlar (ko'chaga qaragan) ──
  b.box('marble', 24, 0.25, 1.55, 21, FY + 0.125, -10.72);
  block(9, 33, -HD + T / 2, -9.92);
  const looks = [
    [0x1f2a44, 0x2b2b2e, false],
    [0xb32a2a, 0, true],
    [0xcdb79e, 0x3b5b85, false],
    [0x2f5d50, 0, true],
    [0xeeeeea, 0x1a1a1c, false],
  ];
  looks.forEach(([t, bt, dress], i) => {
    mannequin(b, 11.5 + i * 4.5, -10.72, Math.PI, matVariant('fabricWhite', t), bt ? matVariant('fabricWhite', bt) : null, dress);
  });

  // ── kassa ──
  b.box('walnut', 3.0, 1.0, 0.8, FCOUNTER.x, FY + 0.5, FCOUNTER.z);
  b.box('marble', 3.1, 0.04, 0.86, FCOUNTER.x, FY + 1.02, FCOUNTER.z);
  b.box('screen', 0.4, 0.28, 0.03, FCOUNTER.x + 0.5, FY + 1.27, FCOUNTER.z + 0.15, 0, { rx: 0.25 });
  b.box('metalBlack', 0.05, 0.22, 0.05, FCOUNTER.x + 0.5, FY + 1.13, FCOUNTER.z + 0.17);
  const kraft = matVariant('cabinetWhite', 0xb48a5a, { roughness: 0.9 });
  for (const dx of [-1.0, -0.62]) b.box(kraft, 0.3, 0.36, 0.12, FCOUNTER.x + dx, FY + 1.22, FCOUNTER.z);
  b.add(new THREE.PlaneGeometry(1.1, 0.28), S.kassa, { x: FCOUNTER.x, y: FY + 2.8, z: FCOUNTER.z - 0.02, ry: Math.PI });
  for (const dx of [-0.45, 0.45]) b.box('metalBlack', 0.015, H - FY - 2.95, 0.015, FCOUNTER.x + dx, (H + FY + 2.95) / 2, FCOUNTER.z);
  block(FCOUNTER.x - 1.55, FCOUNTER.x + 1.55, FCOUNTER.z - 0.43, FCOUNTER.z + 0.43);

  // ── poyabzal devori (atrium devorining ichki tomonida) ──
  const sx = AW + T / 2;
  for (let k = 0; k < 5; k++) {
    const y = FY + 0.35 + k * 0.38;
    b.box('walnut', 0.36, 0.025, 2.2, sx + 0.18, y, 4.5);
    for (let z = 3.55; z < 5.5; z += 0.36) {
      const c = pickCol(r);
      for (const dz of [-0.06, 0.06]) P.box.push(mtx(sx + 0.2, y + 0.06, z + dz, 0.26, 0.1, 0.1), c);
    }
  }
  block(sx, sx + 0.4, 3.35, 5.65);
}

/** list — tekis ro'yxat: [matritsa, rang, matritsa, rang, ...] (push(m, rang) bilan to'ldiriladi) */
function instanced(geo, material, list) {
  const n = list.length / 2;
  const m = new THREE.InstancedMesh(geo, material, n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    m.setMatrixAt(i, list[i * 2]);
    m.setColorAt(i, c.setHex(list[i * 2 + 1]));
  }
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.computeBoundingSphere();
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

function bottleGeo() {
  const pts = [
    [0, 0],
    [0.48, 0],
    [0.5, 0.04],
    [0.5, 0.6],
    [0.36, 0.74],
    [0.2, 0.84],
    [0.19, 0.95],
    [0.21, 0.96],
    [0.21, 1],
    [0, 1],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 10);
}

// ─────────────────────────── Savdo markazi ───────────────────────────
export class Mall {
  constructor() {
    const b = new Builder();
    const r = rng(2026);
    this.signs = {
      mall: signMat(2048, 344, mallBoard, 0.7),
      market: signMat(1536, 256, (g, w, h) =>
        shopBoard(g, w, h, { title: 'SENSEY MARKET', sub: "Supermarket · meva-sabzavot · ichimliklar", bg: '#c62828', fg: '#ffffff', accent: '#ffd36b', icon: cartIcon }), 0.6),
      fashion: signMat(1536, 256, (g, w, h) =>
        shopBoard(g, w, h, { title: 'FASHION', sub: "Kiyim-kechak · poyabzal · aksessuarlar", bg: '#1b1519', fg: '#f3d9a4', accent: '#e8a1b8', icon: hangerIcon }), 0.6),
      aisles: AISLES.map((a) => signMat(512, 128, (g, w, h) => plainBoard(g, w, h, a.name), 0.45)),
      cold: signMat(512, 128, (g, w, h) => plainBoard(g, w, h, 'SOVUQ ICHIMLIK VA SUT', '#1d4f91'), 0.5),
      kassa: signMat(512, 128, (g, w, h) => plainBoard(g, w, h, 'KASSA', '#c62828'), 0.6),
      fit: signMat(512, 96, (g, w, h) => plainBoard(g, w, h, 'KIYINISH XONASI', '#2b2230', '#f3d9a4'), 0.45),
      dirN: signMat(256, 512, (g, w, h) => dirBoard(g, w, h, ['FASHION', '#8a3a5a'], ['MARKET', '#c62828']), 0.4),
      dirS: signMat(256, 512, (g, w, h) => dirBoard(g, w, h, ['MARKET', '#c62828'], ['FASHION', '#8a3a5a']), 0.4),
    };
    const P = { box: [], bottle: [], can: [], ball: [] };
    b.push(M.x, 0, M.z);
    buildShell(b, this.signs);
    buildAtrium(b, this.signs);
    buildMarket(b, P, r, this.signs);
    buildFashion(b, P, r, this.signs);
    b.pop();
    this.group = b.build({ name: 'mall' });
    this.group.traverse((o) => {
      if (o.isMesh && ['floorTile', 'marble', 'oak', 'ceiling'].includes(o.material?.name)) o.castShadow = false;
    });
    // mahsulotlar, kiyimlar, mevalar — instanced (bir necha ming dona, bir necha draw call)
    const local = new THREE.Group();
    local.position.set(M.x, 0, M.z);
    const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.02 });
    const geos = { box: new THREE.BoxGeometry(1, 1, 1), bottle: bottleGeo(), can: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), ball: new THREE.SphereGeometry(0.5, 8, 6) };
    for (const k of Object.keys(P)) if (P[k].length) local.add(instanced(geos[k], pm, P[k]));
    this.group.add(local);
    this.goods = local; // uzoqdan ko'rinmaydi — faqat yaqinda chiziladi (update)
    this.itemCount =Object.values(P).reduce((n, l) => n + l.length / 2, 0);

    // ── avtomatik oyna eshik ──
    this.doors = [];
    for (const s of [-1, 1]) {
      const leaf = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W / 2, 2.95, 0.03), matVariant('glassInterior', 0xdbe6ee));
      glass.position.y = 1.475 + FY;
      leaf.add(glass);
      for (const [w, h, x, y] of [
        [DOOR_W / 2, 0.06, 0, FY + 0.03],
        [DOOR_W / 2, 0.06, 0, FY + 2.92],
        [0.05, 2.95, (-s * DOOR_W) / 4 + s * 0.025, FY + 1.475],
      ]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), matVariant('frameBlack', 0x1c1d1f));
        m.position.set(x, y, 0);
        leaf.add(m);
      }
      leaf.userData.s = s;
      leaf.position.set(lx((s * DOOR_W) / 4), 0, lz(Z0 + 0.05));
      this.group.add(leaf);
      this.doors.push(leaf);
    }
    this.doorOpen = 0;

    this.boxes = MALL_BOXES;
    this.staff = [];
    this.shoppers = [];
    this.npcs = [];
    this.taken = new Set();
    this.time = 0;
    this.r = rng(4711);
    this.center = new THREE.Vector3(M.x, 2, M.z);
  }

  // ─────────── kassirlar va xaridorlar ───────────
  spawn(people) {
    if (this.spawned || !people?.ready || !people.types.length) return;
    this.spawned = true;
    const n = people.types.length;
    const r = rng(1313);
    const mk = (i) => {
      const av = makePlayerAvatar(people, i % n);
      if (!av) return null;
      av.obj.visible = true;
      av.walk.setEffectiveWeight(0);
      av.idle?.setEffectiveWeight(1);
      if (av.idle) av.idle.time = r() * av.idle.getClip().duration;
      av.mixer.update(0);
      this.group.add(av.obj);
      return av;
    };
    const apron = (av, color) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
      attachTo(av, findBone(av, /Pelvis$/), new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.58), m), new THREE.Vector3(0, -0.2, 0.14));
      attachTo(av, findBone(av, /Spine2$/) || findBone(av, /Spine1$/), new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), m), new THREE.Vector3(0, -0.02, 0.15));
    };
    // kassirlar: supermarketda yashil, kiyim do'konida qora fartukda
    const cash = [
      ...CHECKOUTS.map((zc) => ({ x: -12.4, z: zc + 0.8, color: 0xc62828 })),
      { x: FCOUNTER.x, z: FCOUNTER.z + 0.85, color: 0x1b1b1e },
    ];
    cash.forEach((c, k) => {
      const av = mk([2, 7, 4][k]);
      if (!av) return;
      apron(av, c.color);
      this.staff.push({ av, x: c.x, z: c.z, yaw: Math.PI, speed: 0 });
    });
    // xaridorlar: supermarketda 5, kiyim do'konida 4 (ba'zilarining qo'lida savat yoki sumka)
    const types = [0, 1, 3, 5, 6, 8, 9, 2, 4];
    for (let i = 0; i < 9; i++) {
      const av = mk(types[i]);
      if (!av) continue;
      const shop = i < 5 ? 'market' : 'fashion';
      const free = SPOTS[shop].filter((p) => !p.pay && !this.taken.has(p));
      const sp = free[Math.floor(r() * free.length)];
      this.taken.add(sp);
      if (i === 1 || i === 3) this._carry(av, 'basket');
      if (i === 6 || i === 8) this._carry(av, 'bag');
      this.shoppers.push({ av, x: sp.x, z: sp.z, yaw: sp.yaw, spot: sp, path: null, pi: 0, speed: 0, pace: 1, timer: 1 + r() * 7, wait: 0, ghost: 0 });
    }
    this.npcs = [...this.staff, ...this.shoppers];
    for (const s of this.npcs) {
      s.av.obj.position.set(lx(s.x), FY, lz(s.z));
      s.av.obj.rotation.y = s.yaw;
    }
  }

  /** Qo'lga savat yoki qog'oz sumka */
  _carry(av, kind) {
    const g = new THREE.Group();
    if (kind === 'basket') {
      const red = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.28), red);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 16, Math.PI), red);
      handle.position.y = 0.1;
      g.add(body, handle);
      g.position.y = -0.24;
    } else {
      const paper = new THREE.MeshStandardMaterial({ color: 0xb48a5a, roughness: 0.9 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.12), paper);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1b1b1e }));
      handle.position.y = 0.18;
      g.add(body, handle);
      g.position.y = -0.3;
    }
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    const holder = new THREE.Group();
    holder.add(g);
    attachTo(av, findBone(av, /R_Hand$/), holder, new THREE.Vector3(0, -0.02, 0));
  }

  /** Bitta do'kon ichida: yo'lak → ko'ndalang yo'lak → boshqa yo'lak → nuqta */
  _inShop(S, a, b) {
    const pts = [];
    if (Math.abs(a.x - a.lane) > 0.01) pts.push([a.lane, a.z]);
    if (Math.abs(a.lane - b.lane) < 0.01) pts.push([b.lane, b.z]);
    else {
      let zc = S.lanesZ[0],
        best = Infinity;
      for (const z of S.lanesZ) {
        const c = Math.abs(a.z - z) + Math.abs(b.z - z);
        if (c < best) {
          best = c;
          zc = z;
        }
      }
      pts.push([a.lane, zc], [b.lane, zc], [b.lane, b.z]);
    }
    if (Math.abs(b.x - b.lane) > 0.01) pts.push([b.x, b.z]);
    return pts;
  }
  _route(a, b) {
    if (a.shop === b.shop) return this._inShop(SHOPS[a.shop], a, b);
    const A = SHOPS[a.shop],
      B = SHOPS[b.shop];
    return [...this._inShop(A, a, A.door), A.gate, B.gate, ...this._inShop(B, B.door, b)];
  }

  _next(s) {
    const r = this.r;
    let shop = s.spot.shop;
    if (!s.spot.pay && r() < 0.12) shop = shop === 'market' ? 'fashion' : 'market';
    const free = SPOTS[shop].filter((p) => p !== s.spot && !this.taken.has(p));
    const pays = free.filter((p) => p.pay);
    const rest = free.filter((p) => !p.pay);
    const list = !s.spot.pay && pays.length && r() < 0.2 ? pays : rest;
    if (!list.length) {
      s.timer = 2;
      return;
    }
    const target = list[Math.floor(r() * list.length)];
    this.taken.delete(s.spot);
    this.taken.add(target);
    s.path = this._route(s.spot, target);
    s.pi = 0;
    s.spot = target;
    s.pace = 0.95 + r() * 0.3;
  }

  /** Yo'l bo'ylab yurish; true — manzilga yetdi. O'yinchi yoki boshqa xaridor yo'lda tursa — kutadi */
  _walk(s, dt, player) {
    if (!s.path || s.pi >= s.path.length) return true;
    const [tx, tz] = s.path[s.pi];
    const dx = tx - s.x,
      dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    const blocker = (px, pz) => (px - s.x) * dx + (pz - s.z) * dz > 0 && Math.hypot(px - s.x, pz - s.z) < 0.85;
    let stop = player && blocker(player.x - M.x, player.z - M.z);
    if (stop) s.lookYaw = Math.atan2(player.x - M.x - s.x, player.z - M.z - s.z);
    if (!stop && s.ghost <= 0) for (const o of this.shoppers) if (o !== s && blocker(o.x, o.z)) stop = true;
    s.ghost -= dt;
    if (stop) {
      s.speed = Math.max(0, s.speed - dt * 4);
      s.wait += dt;
      if (s.wait > 1.4 && !(player && blocker(player.x - M.x, player.z - M.z))) {
        s.ghost = 1.6; // bir-birini kutib qolmasin: biroz yon berib o'tib ketadi
        s.wait = 0;
      }
      return false;
    }
    s.wait = 0;
    s.lookYaw = null;
    s.speed = Math.min(s.pace, s.speed + dt * 2.5);
    const step = Math.min(d, s.speed * dt);
    if (d > 1e-4) {
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
      s.yaw += angDiff(Math.atan2(dx, dz), s.yaw) * Math.min(1, dt * 8);
    }
    if (d - step < 0.05) s.pi++;
    return s.pi >= s.path.length;
  }

  _shopper(s, dt, player) {
    if (s.path) {
      if (this._walk(s, dt, player)) {
        s.path = null;
        s.speed = 0;
        s.timer = s.spot.pay ? 5 + this.r() * 4 : 3 + this.r() * 8;
      }
      return;
    }
    s.yaw += angDiff(s.spot.yaw, s.yaw) * Math.min(1, dt * 4);
    s.timer -= dt;
    if (s.timer <= 0) this._next(s);
  }

  // ─────────── o'yinchi bilan aloqa ───────────
  /** Qaysi do'kon ichida: 'food' (supermarket), 'clothes' (kiyim do'koni) yoki null */
  section(pos) {
    if (!pos) return null;
    const x = pos.x - M.x,
      z = pos.z - M.z;
    if (Math.abs(z) > HD - 0.1) return null;
    if (x < -AW && x > -HW) return 'food';
    if (x > AW && x < HW) return 'clothes';
    return null;
  }
  prompt(pos) {
    const s = this.section(pos);
    // supermarketda — aravacha bilan xarid (market.js o'zi ko'rsatadi)
    return s === 'clothes' ? "E — Kiyim do'koni: kiyim tanlash va kiyish" : null;
  }
  zoneName(x, z) {
    const s = this.section({ x, z });
    return s === 'food' ? 'CITY MALL · Sensey Market' : s === 'clothes' ? "CITY MALL · Kiyim do'koni" : 'CITY MALL';
  }
  inside(x, z) {
    return Math.abs(x - M.x) < HW && Math.abs(z - M.z) < HD;
  }
  /** O'yinchi (x0,z0) dan (x,z) ga o'tsa, kassir yoki xaridorga urilib qoladimi */
  hit(x, z, x0, z0, r = 0.5) {
    if (!this.npcs.length || !this.inside(x, z)) return false;
    for (const s of this.npcs) {
      const sx = lx(s.x),
        sz = lz(s.z);
      const d = Math.hypot(x - sx, z - sz);
      if (d < r && d < Math.hypot(x0 - sx, z0 - sz)) return true;
    }
    return false;
  }

  update(dt, cam, player, night = 0) {
    this.time += dt;
    const dist = cam ? cam.distanceTo(this.center) : 0;
    this.signs.mall.emissiveIntensity = 0.7 + night * 1.6;
    this.signs.market.emissiveIntensity = this.signs.fashion.emissiveIntensity = 0.6 + night * 1.2;
    // ~10 ming mayda mahsulot (≈1 mln uchburchak): uzoqdan baribir ko'rinmaydi — chizmaymiz (telefonda katta yutuq)
    this.goods.visible = dist < 130;
    if (dist > 280) {
      for (const s of this.npcs) s.av.obj.visible = false;
      return;
    }
    // avtomatik eshik: o'yinchi yaqinlashsa ochiladi
    const want = player && Math.hypot(player.x - lx(0), player.z - lz(Z0)) < 4.6 ? 1 : 0;
    this.doorOpen += Math.sign(want - this.doorOpen) * Math.min(Math.abs(want - this.doorOpen), dt * 2.2);
    const k = this.doorOpen * this.doorOpen * (3 - 2 * this.doorOpen);
    for (const d of this.doors) d.position.x = lx((d.userData.s * DOOR_W) / 4 + d.userData.s * k * (DOOR_W / 2 - 0.08));
    for (const s of this.npcs) s.av.obj.visible = true;
    if (dist > 140) return;

    for (const s of this.shoppers) this._shopper(s, dt, player);
    for (const s of this.npcs) {
      s.av.obj.position.set(lx(s.x), FY, lz(s.z));
      const yaw = s.lookYaw ?? s.yaw;
      s.av.obj.rotation.y = s.speed > 0.05 ? s.yaw : s.av.obj.rotation.y + angDiff(yaw, s.av.obj.rotation.y) * Math.min(1, dt * 5);
      // uzoqda — animatsiya kamroq yangilanadi
      s.acc = (s.acc || 0) + dt;
      if (dist < 60 || s.acc > 0.12) {
        poseAvatar(s.av, s.acc, s.speed);
        s.acc = 0;
      }
    }
  }
}
