// SENSEY RESTAURANT — sohil bo'yidagi restoran, ichkariga kirib yuriladi.
// G'arbiy qismida ochiq oshxona: plitalar qatori, o'rtada tayyorlash stoli, burchakda katta qozonda osh —
// u yerda oshpazlar (oq qalpoq va fartukda) ishlaydi. Ofitsiant peshtaxtadan taomni olib stollarga tashiydi,
// barmen bar ortida; mijozlar stollarda o'tirishadi. Janubda ko'lga qaragan terassa.
// Barda E tugmasi bilan taom buyurtma qilsa bo'ladi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat, matVariant } from './materials.js';
import { RESTAURANT } from './layout.js';
import { makePlayerAvatar, poseAvatar } from './carDoor.js';
import { rng } from './textures.js';

/** Devorlar, peshtaxtalar va stollar — ko'chada yurganda to'siq (street.js) */
export const RESTAURANT_BOXES = [];

const R = RESTAURANT;
const HW = R.w / 2,
  HD = R.d / 2;
const FY = 0.18; // pol sathi (sohil maydoni 0.15 m)
const H = 5.0; // ichki balandlik
const T = 0.3; // devor qalinligi
const DOOR_W = 3.0; // shimoliy kirish eshigi (o'rtada)
const TDOOR = { x: 8, w: 2.6 }; // terassaga chiqish
const KX = -7.5; // oshxona peshtaxtasi (pass) o'qi
const TZ = HD + 2.1; // terassa stollari qatori

const lx = (x) => R.x + x;
const lz = (z) => R.z + z;
const block = (x1, x2, z1, z2) => RESTAURANT_BOXES.push({ x1: lx(x1), x2: lx(x2), z1: lz(z1), z2: lz(z2), rest: true });

// zal: 2 ustun × 3 qator, har stolda 4 o'rin (uzun tomonlarida 2 tadan)
const TABLES = [];
for (const z of [-5.6, 0, 5.6]) for (const x of [-3.8, 4.0]) TABLES.push({ x, z });
const TERRACE = [-12.2, -6.8, -1.6, 3.4, 12.6].map((x) => ({ x, z: TZ, terrace: true }));

/** Barcha o'rindiqlar: { x, z, yaw (o'tirgan odam qaragan tomon), table } */
const SEATS = [];
for (const t of TABLES)
  for (const s of [-1, 1]) for (const dz of [-0.42, 0.42]) SEATS.push({ x: t.x + s * 0.78, z: t.z + dz, yaw: (-s * Math.PI) / 2, table: t });
for (const t of TERRACE) for (const s of [-1, 1]) SEATS.push({ x: t.x + s * 0.72, z: t.z, yaw: (-s * Math.PI) / 2, table: t });

const FOOD = {
  osh: 0xc98a3a,
  lagmon: 0xb5652f,
  manti: 0xe2d6bc,
  shashlik: 0x6e3518,
  salad: 0x6f9d3a,
  somsa: 0xd09a4a,
  burger: 0x8a5a2b,
};
const DISHES = [
  { name: 'Toshkent oshi', food: 'osh' },
  { name: "Lag'mon", food: 'lagmon' },
  { name: 'Manti', food: 'manti' },
  { name: 'Shashlik', food: 'shashlik' },
  { name: 'Somsa', food: 'somsa' },
  { name: 'Achchiq-chuchuk salat', food: 'salad' },
  { name: 'Sensey burger', food: 'burger' },
];
const foodMat = (k) => matVariant('soil', FOOD[k], { roughness: 0.7 });
// oshxona po'lati: osmonni ko'zgudek qaytarib chaqnamasin (xira, metall)
const steelM = () => matVariant('cabinetWhite', 0xa4a8ac, { roughness: 0.55, metalness: 0.35, envMapIntensity: 0.3 });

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

/** "SENSEY RESTAURANT" — qora fonda oltin harflar, ikki chetida oshpaz qalpog'i belgisi */
function nameBoard(g, w, h, { text = 'SENSEY RESTAURANT', bg = '#141519', gold = '#e6bb5f', border = true } = {}) {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (border) {
    g.strokeStyle = gold;
    g.lineWidth = Math.max(3, h * 0.035);
    g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
  }
  const hat = (x) => {
    const s = h * 0.24;
    g.fillStyle = gold;
    g.beginPath();
    g.arc(x - s * 0.45, h / 2 - s * 0.25, s * 0.42, 0, Math.PI * 2);
    g.arc(x + s * 0.45, h / 2 - s * 0.25, s * 0.42, 0, Math.PI * 2);
    g.arc(x, h / 2 - s * 0.55, s * 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x - s * 0.55, h / 2 - s * 0.2, s * 1.1, s * 0.75);
    g.fillStyle = bg;
    g.fillRect(x - s * 0.55, h / 2 + s * 0.28, s * 1.1, s * 0.07);
  };
  hat(h * 0.55);
  hat(w - h * 0.55);
  g.fillStyle = gold;
  g.font = `700 ${Math.round(h * 0.5)}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = `${Math.round(h * 0.06)}px`;
  g.fillText(text, w / 2, h / 2 + h * 0.03, w - h * 1.5);
}

// ─────────────────────────── Bino ───────────────────────────
/** x bo'ylab devor (z da): tashqi qoplama + ichki suvoq; face — tashqi tomon (-1: -z, +1: +z) */
function wallZ(b, x1, x2, z, face, outer, inner, y1 = 0, y2 = H) {
  const w = x2 - x1,
    cx = (x1 + x2) / 2,
    h = y2 - y1,
    cy = (y1 + y2) / 2;
  b.box(outer, w, h, 0.12, cx, cy, z + face * 0.09);
  b.box(inner, w, h, 0.18, cx, cy, z - face * 0.06);
}
/** z bo'ylab devor (x da) */
function wallX(b, z1, z2, x, face, outer, inner) {
  const d = z2 - z1,
    cz = (z1 + z2) / 2;
  b.box(outer, 0.12, H, d, x + face * 0.09, H / 2, cz);
  b.box(inner, 0.18, H, d, x - face * 0.06, H / 2, cz);
}
/** Katta oynali devor bo'lagi (vitrina): pastida sokol, tepasida tasma, orasida ustunchalar */
function glassZ(b, x1, x2, z, y1, y2, band) {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  if (y1 > 0.01) b.box('darkClad', w, y1, T, cx, y1 / 2, z);
  b.box(band, w, H - y2, T, cx, (y2 + H) / 2, z);
  b.box('glassInterior', w, y2 - y1, 0.03, cx, (y1 + y2) / 2, z);
  const n = Math.max(1, Math.round(w / 2.3));
  for (let i = 0; i <= n; i++) b.box('frameBlack', 0.08, y2 - y1, 0.16, x1 + (w * i) / n, (y1 + y2) / 2, z);
  b.box('frameBlack', w, 0.08, 0.16, cx, y1, z);
  b.box('frameBlack', w, 0.08, 0.16, cx, y2, z);
}

function buildShell(b, signs) {
  const steelTrim = matVariant('brass', 0xc9a25a, { roughness: 0.35 });
  // poydevor va pollar
  b.box('fountainStone', R.w + 0.8, FY, R.d + 0.8, 0, FY / 2, 0);
  b.flat('floorWood', HW - KX, R.d, (KX + HW) / 2, FY + 0.003, 0);
  b.flat('floorStone', KX + HW, R.d, (KX - HW) / 2, FY + 0.003, 0);
  // kirish oldidagi gilam
  b.flat(matVariant('rugGrey', 0x2a2422), 2.6, 1.6, 0, FY + 0.006, -HD + 1.1);

  // ── shimoliy fasad (ko'cha tomoni): oshxona qismi — yaxlit devor, zal — vitrina, o'rtada eshik ──
  const z0 = -HD;
  wallZ(b, -HW, KX + 0.45, z0, -1, 'darkClad', 'wallTile');
  glassZ(b, KX + 0.45, -DOOR_W / 2, z0, 0.45, 3.6, 'darkClad');
  glassZ(b, DOOR_W / 2, HW, z0, 0.45, 3.6, 'darkClad');
  b.box('darkClad', DOOR_W, H - 3.05, T, 0, (3.05 + H) / 2, z0); // eshik tepasi
  for (const s of [-1, 1]) b.box('frameBlack', 0.14, 3.05, 0.22, (s * DOOR_W) / 2, 1.525, z0);
  b.box('frameBlack', DOOR_W + 0.14, 0.14, 0.22, 0, 3.05, z0);
  block(-HW, -DOOR_W / 2, z0 - T / 2, z0 + T / 2);
  block(DOOR_W / 2, HW, z0 - T / 2, z0 + T / 2);

  // ── janubiy fasad (ko'l tomoni): zal — to'liq oyna, terassaga eshik ──
  const z1 = HD;
  wallZ(b, -HW, KX + 0.45, z1, 1, 'darkClad', 'wallTile');
  glassZ(b, KX + 0.45, TDOOR.x - TDOOR.w / 2, z1, 0.2, 4.2, 'darkClad');
  glassZ(b, TDOOR.x + TDOOR.w / 2, HW, z1, 0.2, 4.2, 'darkClad');
  b.box('darkClad', TDOOR.w, H - 3.0, T, TDOOR.x, (3.0 + H) / 2, z1);
  for (const s of [-1, 1]) b.box('frameBlack', 0.14, 3.0, 0.22, TDOOR.x + (s * TDOOR.w) / 2, 1.5, z1);
  block(-HW, TDOOR.x - TDOOR.w / 2, z1 - T / 2, z1 + T / 2);
  block(TDOOR.x + TDOOR.w / 2, HW, z1 - T / 2, z1 + T / 2);

  // ── yon devorlar ──
  wallX(b, -HD - T / 2, HD + T / 2, -HW, -1, 'darkClad', 'wallTile');
  wallX(b, -HD - T / 2, HD + T / 2, HW, 1, 'darkClad', 'wallWarm');
  block(-HW - T / 2, -HW + T / 2, -HD, HD);
  block(HW - T / 2, HW + T / 2, -HD, HD);

  // ── tom ──
  const roof = matVariant('roofFlat', 0x6d6b67);
  b.box(roof, R.w + 0.6, 0.4, R.d + 0.6, 0, H + 0.2, 0);
  for (const s of [-1, 1]) {
    b.box('darkClad', R.w + 0.6, 0.55, 0.25, 0, H + 0.67, s * (HD + 0.18));
    b.box('darkClad', 0.25, 0.55, R.d + 0.6, s * (HW + 0.18), H + 0.67, 0);
  }
  // fasad bo'ylab oltin chiziq
  b.box(steelTrim, R.w + 0.66, 0.07, 0.04, 0, H - 0.25, -HD - 0.33);
  b.box(steelTrim, R.w + 0.66, 0.07, 0.04, 0, H - 0.25, HD + 0.33);

  // ── ship: qorong'i fon va yog'och reykalar ──
  b.add(new THREE.PlaneGeometry(R.w, R.d), matVariant('ceiling', 0x2b2724), { x: 0, y: H - 0.01, z: 0, rx: Math.PI / 2 });
  for (let x = KX + 0.4; x < HW - 0.2; x += 0.42) b.box('walnut', 0.12, 0.1, R.d - 0.4, x, H - 0.1, 0);

  // ── kirish soyaboni va yozuvlar ──
  b.box('darkClad', 7.2, 0.24, 2.6, 0, 3.45, -HD - 1.3);
  b.box(steelTrim, 7.24, 0.05, 2.64, 0, 3.32, -HD - 1.3);
  for (const s of [-1, 1]) for (const z of [-HD - 0.7, -HD - 2.0]) b.cyl('lampShade', 0.11, 0.11, 0.03, s * 2.2, 3.32, z, 16);
  b.add(new THREE.PlaneGeometry(6.8, 0.62), signs.canopy, { x: 0, y: 3.62, z: -HD - 2.62, ry: Math.PI });
  // tomdagi katta yozuv: ko'cha tomonga va orqasida ko'l tomonga
  const sy = H + 0.4 + 1.25;
  for (const s of [-6.5, 0, 6.5]) {
    b.box('metalBlack', 0.12, 1.5, 0.12, s, H + 0.4 + 0.5, -HD + 1.05);
    b.box('metalBlack', 0.1, 0.1, 0.9, s, H + 0.45, -HD + 1.4);
  }
  b.box('metalBlack', 16.3, 2.35, 0.14, 0, sy, -HD + 0.92);
  b.add(new THREE.PlaneGeometry(16, 2.1), signs.roof, { x: 0, y: sy, z: -HD + 0.84, ry: Math.PI });
  b.add(new THREE.PlaneGeometry(16, 2.1), signs.roof, { x: 0, y: sy, z: -HD + 1.0 });
  // ko'l tomondagi fasadda ham
  b.add(new THREE.PlaneGeometry(9, 0.62), signs.canopy, { x: 1.2, y: 4.6, z: HD + 0.16 });

  // ── kirish yonida gul tuvaklari (zaytun daraxtchalari) va menyu doskasi ──
  for (const s of [-1, 1]) {
    const x = s * 2.6,
      z = -HD - 0.7;
    b.cyl('potConcrete', 0.36, 0.3, 0.75, x, FY + 0.375, z, 18);
    b.cyl('trunk', 0.04, 0.05, 1.1, x, FY + 1.2, z, 6);
    for (let k = 0; k < 6; k++) b.sphere('plantLeaves', 0.32, x + Math.cos(k) * 0.22, FY + 1.75 + (k % 3) * 0.16, z + Math.sin(k * 1.7) * 0.22, { seg: 8, segY: 6 });
    block(x - 0.4, x + 0.4, z - 0.4, z + 0.4);
  }
  b.push(4.4, FY, -HD - 1.6, -0.25);
  b.box('metalBlack', 0.6, 0.95, 0.04, 0, 0.6, 0.12, 0, { rx: 0.18 });
  b.box('metalBlack', 0.6, 0.95, 0.04, 0, 0.6, -0.12, 0, { rx: -0.18 });
  b.add(new THREE.PlaneGeometry(0.52, 0.78), signs.menu, { x: 0, y: 0.62, z: 0.15, rx: 0.18 });
  b.pop();
  block(4.0, 4.8, -HD - 1.9, -HD - 1.3);
}

// ─────────────────────────── Zal: stollar, bar ───────────────────────────
function chair(b, x, z, yaw, seat) {
  b.push(x, FY, z, yaw);
  b.box(seat, 0.44, 0.07, 0.44, 0, 0.46, 0);
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) b.box('metalBlack', 0.03, 0.45, 0.03, sx, 0.225, sz);
  b.box(seat, 0.44, 0.44, 0.05, 0, 0.74, -0.21, 0, { rx: -0.08 });
  b.pop();
}

/** Bir kishilik dasturxon: tarelka (ba'zisida taom), stakan, vilka-pichoq */
function setting(b, x, z, ry, r) {
  b.push(x, FY, z, ry);
  b.cyl('ceramic', 0.125, 0.11, 0.016, 0, 0.785, 0, 22);
  if (r() < 0.6) {
    const f = Object.keys(FOOD)[Math.floor(r() * 7)];
    b.add(new THREE.SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), foodMat(f), { y: 0.792, sy: 0.55 });
  }
  b.box(steelM(), 0.016, 0.006, 0.18, -0.16, 0.781, 0);
  b.box(steelM(), 0.016, 0.006, 0.19, 0.16, 0.781, 0);
  b.cyl('glassRail', 0.032, 0.026, 0.12, 0.17, 0.84, 0.17, 12);
  b.pop();
}

function buildDining(b, r) {
  const leather = matVariant('leather', 0x5a3424);
  const seatT = matVariant('fabricOlive', 0x4d5a45);
  for (const t of TABLES) {
    // oq dasturxon yopilgan stol
    b.box('fabricWhite', 0.96, 0.3, 1.66, t.x, FY + 0.62, t.z);
    b.box('metalBlack', 0.7, 0.02, 1.4, t.x, FY + 0.02, t.z);
    // shamcha va kichik guldon
    b.cyl('brass', 0.035, 0.04, 0.05, t.x, FY + 0.8, t.z - 0.12, 10);
    b.cyl('lampShade', 0.022, 0.022, 0.07, t.x, FY + 0.86, t.z - 0.12, 8);
    b.cyl('glassRail', 0.04, 0.03, 0.16, t.x, FY + 0.85, t.z + 0.15, 10);
    b.sphere('flowerRed', 0.05, t.x, FY + 0.97, t.z + 0.15, { seg: 8, segY: 6 });
    // osma chiroq
    b.cyl('metalBlack', 0.006, 0.006, H - 2.35, t.x, (H + 2.35) / 2, t.z, 4);
    b.add(new THREE.CylinderGeometry(0.08, 0.3, 0.26, 20, 1, true), 'lampShade', { x: t.x, y: 2.25, z: t.z });
    b.sphere('lampShade', 0.06, t.x, 2.15, t.z, { seg: 10, segY: 6 });
    block(t.x - 1.0, t.x + 1.0, t.z - 0.86, t.z + 0.86);
  }
  for (const s of SEATS) {
    if (s.table.terrace) continue;
    chair(b, s.x, s.z, s.yaw, leather);
    setting(b, s.x + Math.sin(s.yaw) * 0.52, s.z, s.yaw, r);
  }
  // kirishdagi administrator stoykasi
  b.box('walnut', 0.9, 1.1, 0.5, -2.7, FY + 0.55, -HD + 0.95);
  b.box('marble', 0.98, 0.04, 0.58, -2.7, FY + 1.12, -HD + 0.95);
  b.cyl('lampShade', 0.05, 0.08, 0.14, -2.95, FY + 1.21, -HD + 0.95, 12);
  block(-3.2, -2.2, -HD + 0.65, -HD + 1.25);

  // ── bar (sharqiy devor yonida) ──
  const bx = 11.8;
  const z1 = -6.3,
    z2 = 3.3;
  b.box('darkClad', 0.8, 1.06, z2 - z1, bx, FY + 0.53, (z1 + z2) / 2);
  b.box('marble', 1.0, 0.05, z2 - z1 + 0.2, bx, FY + 1.085, (z1 + z2) / 2);
  b.box(matVariant('brass', 0xc9a25a, { roughness: 0.35 }), 0.04, 0.05, z2 - z1, bx - 0.42, FY + 0.12, (z1 + z2) / 2);
  for (const z of [z1, z2]) {
    b.box('darkClad', HW - T / 2 - bx, 1.06, 0.5, (bx + HW - T / 2) / 2, FY + 0.53, z);
    b.box('marble', HW - T / 2 - bx + 0.1, 0.05, 0.58, (bx + HW - T / 2) / 2, FY + 1.085, z);
  }
  block(bx - 0.5, HW, z1 - 0.3, z1 + 0.3);
  block(bx - 0.5, HW, z2 - 0.3, z2 + 0.3);
  block(bx - 0.5, bx + 0.42, z1, z2);
  // stullar
  for (let z = z1 + 0.9; z < z2 - 0.4; z += 1.25) {
    b.cyl(leather, 0.2, 0.2, 0.08, bx - 0.85, FY + 0.78, z, 16);
    b.cyl('metalBlack', 0.025, 0.025, 0.74, bx - 0.85, FY + 0.39, z, 8);
    b.cyl('metalBlack', 0.2, 0.22, 0.03, bx - 0.85, FY + 0.015, z, 16);
  }
  block(bx - 1.1, bx - 0.5, z1, z2);
  // orqa javon: ko'zgu, shisha tokchalar va shishalar
  const xw = HW - T / 2;
  b.box('cabinetDark', 0.55, 0.95, z2 - z1 - 0.7, xw - 0.275, FY + 0.475, (z1 + z2) / 2);
  b.box(matVariant('blackGlass', 0x34363a, { roughness: 0.08, metalness: 0.5, envMapIntensity: 0.45 }), 0.02, 1.6, z2 - z1 - 0.7, xw - 0.02, FY + 1.95, (z1 + z2) / 2);
  const BOTTLE = [0x7a3f12, 0x2d5428, 0xc9d3d0, 0x3d1a1a, 0xa8742a].map((c) => matVariant('blackGlass', c, { roughness: 0.1, metalness: 0.2 }));
  for (const y of [1.35, 1.85, 2.35]) {
    b.box('glassRail', 0.32, 0.02, z2 - z1 - 0.7, xw - 0.18, FY + y, (z1 + z2) / 2);
    for (let z = z1 + 0.6; z < z2 - 0.5; z += 0.16 + r() * 0.08) {
      const m = BOTTLE[Math.floor(r() * BOTTLE.length)];
      const h = 0.22 + r() * 0.1;
      b.cyl(m, 0.035, 0.035, h, xw - 0.18, FY + y + 0.01 + h / 2, z, 8);
      b.cyl(m, 0.013, 0.02, 0.08, xw - 0.18, FY + y + h + 0.05, z, 6);
    }
  }
  // bar tepasida osma chiroqlar
  for (let z = z1 + 1.2; z < z2 - 0.5; z += 2.2) {
    b.cyl('metalBlack', 0.005, 0.005, H - 2.6, bx, (H + 2.6) / 2, z, 4);
    b.sphere('lampShade', 0.13, bx, 2.5, z, { seg: 14, segY: 10 });
  }
  // burchaklardagi o'simliklar
  for (const [x, z] of [
    [-6.4, -8.6],
    [14.1, -8.6],
    [14.1, 8.6],
    [-6.4, 8.6],
  ]) {
    b.cyl('potWhite', 0.3, 0.24, 0.6, x, FY + 0.3, z, 16);
    for (let k = 0; k < 7; k++) b.sphere('plantLeaves', 0.3, x + Math.cos(k * 2.1) * 0.2, FY + 0.9 + (k % 4) * 0.22, z + Math.sin(k * 2.1) * 0.2, { seg: 8, segY: 6 });
    block(x - 0.38, x + 0.38, z - 0.38, z + 0.38);
  }
}

function buildTerrace(b, r) {
  const z0 = HD,
    z1 = HD + R.terrace;
  b.box('deckWood', R.w, 0.05, R.terrace, 0, FY - 0.02, (z0 + z1) / 2);
  // shisha panjara (yon tomonlari ochiq — promenaddan ham kiriladi)
  b.box('glassRail', R.w, 1.0, 0.03, 0, FY + 0.55, z1 - 0.08);
  b.box('metalRail', R.w, 0.05, 0.08, 0, FY + 1.07, z1 - 0.08);
  for (let x = -HW; x <= HW + 0.01; x += 2.5) b.box('metalRail', 0.05, 1.05, 0.05, x, FY + 0.53, z1 - 0.08);
  block(-HW, HW, z1 - 0.2, z1);
  const shade = matVariant('fabricSand', 0xe8dcc6, { side: THREE.DoubleSide });
  const chairM = matVariant('woodClad', 0xb98a5a);
  for (const t of TERRACE) {
    b.cyl('marble', 0.45, 0.45, 0.04, t.x, FY + 0.75, t.z, 24);
    b.cyl('metalBlack', 0.03, 0.03, 0.72, t.x, FY + 0.37, t.z, 8);
    b.cyl('metalBlack', 0.24, 0.26, 0.03, t.x, FY + 0.015, t.z, 16);
    // soyabon
    b.cyl('metalBlack', 0.022, 0.022, 2.5, t.x, FY + 1.25, t.z, 6);
    b.add(new THREE.ConeGeometry(1.35, 0.42, 12, 1, true), shade, { x: t.x, y: FY + 2.55, z: t.z });
    block(t.x - 1.0, t.x + 1.0, t.z - 0.5, t.z + 0.5);
  }
  for (const s of SEATS) {
    if (!s.table.terrace) continue;
    chair(b, s.x, s.z, s.yaw, chairM);
    setting(b, s.x + Math.sin(s.yaw) * 0.5, s.z, s.yaw, r);
  }
}

// ─────────────────────────── Oshxona ───────────────────────────
function buildKitchen(b, r) {
  const brushed = matVariant('cabinetWhite', 0x9da1a5, { roughness: 0.55, metalness: 0.35, envMapIntensity: 0.25 });
  const xw = -HW + T / 2; // g'arbiy devorning ichki yuzasi
  // plitalar qatori
  const zA = -7.8,
    zB = 5.6;
  b.box(brushed, 0.85, 0.88, zB - zA, xw + 0.425, FY + 0.44, (zA + zB) / 2);
  b.box(steelM(), 0.9, 0.04, zB - zA, xw + 0.45, FY + 0.9, (zA + zB) / 2);
  for (let z = zA + 0.8; z < zB - 0.4; z += 1.2) b.box('metalBlack', 0.02, 0.5, 0.9, xw + 0.86, FY + 0.45, z); // pech eshiklari
  for (const z of [-6.0, -4.6, -2.4, -1.0, 1.4, 2.8]) {
    b.cyl('metalBlack', 0.14, 0.14, 0.03, xw + 0.42, FY + 0.935, z, 16);
    b.cyl('metalBlack', 0.14, 0.14, 0.03, xw + 0.42, FY + 0.935, z + 0.0, 16);
  }
  // qozonchalar, tova
  for (const z of [-6.0, -2.4, 1.4]) {
    b.cyl(steelM(), 0.16, 0.15, 0.24, xw + 0.42, FY + 1.07, z, 18);
    b.cyl(steelM(), 0.165, 0.165, 0.015, xw + 0.42, FY + 1.19, z, 18);
  }
  for (const z of [-4.6, -1.0, 2.8]) {
    b.cyl('metalBlack', 0.15, 0.13, 0.05, xw + 0.42, FY + 0.975, z, 18);
    b.box('metalBlack', 0.03, 0.025, 0.28, xw + 0.42, FY + 0.99, z + 0.28);
  }
  // so'rg'ich
  b.box(steelM(), 1.15, 0.55, zB - zA + 0.2, xw + 0.575, 2.7, (zA + zB) / 2);
  b.box('led', 0.6, 0.01, zB - zA - 0.4, xw + 0.6, 2.42, (zA + zB) / 2);
  b.box(steelM(), 0.5, H - 2.97, 0.6, xw + 0.25, (H + 2.97) / 2, (zA + zB) / 2);
  // shimoli-g'arbiy burchakda kombi-pech
  b.box(brushed, 0.95, 1.9, 1.5, xw + 0.475, FY + 0.95, -HD + T / 2 + 0.78);
  b.box('blackGlass', 0.02, 0.7, 0.9, xw + 0.96, FY + 1.25, -HD + T / 2 + 0.78);
  // muzlatgichlar (shimoliy devor yonida)
  for (const x of [-10.5, -9.1]) {
    b.box(brushed, 1.35, 2.1, 0.8, x, FY + 1.05, -HD + T / 2 + 0.4);
    b.box('metalBlack', 0.03, 0.9, 0.04, x + 0.5, FY + 1.2, -HD + T / 2 + 0.82);
  }
  // yuvish joyi (janubiy devor yonida)
  b.box(brushed, 4.0, 0.9, 0.8, -10.4, FY + 0.45, HD - T / 2 - 0.4);
  b.box(steelM(), 4.05, 0.04, 0.84, -10.4, FY + 0.92, HD - T / 2 - 0.42);
  b.box('metalBlack', 0.9, 0.02, 0.5, -10.9, FY + 0.935, HD - T / 2 - 0.42);
  b.cyl(steelM(), 0.02, 0.02, 0.4, -10.9, FY + 1.15, HD - T / 2 - 0.15, 8);
  for (let k = 0; k < 8; k++) b.cyl('ceramic', 0.12, 0.11, 0.015, -9.2, FY + 0.95 + k * 0.02, HD - T / 2 - 0.42, 18); // tarelkalar taxlami
  b.box(steelM(), 3.6, 0.03, 0.35, -10.4, 1.9, HD - T / 2 - 0.18); // devordagi tokcha
  for (let x = -12; x < -8.9; x += 0.32) b.cyl('ceramic', 0.06, 0.05, 0.1, x, 1.97, HD - T / 2 - 0.18, 10);

  // ── qozon: katta o'choqda osh damlanmoqda (ustasi shu yerda) ──
  const qx = -13.95,
    qz = 7.7;
  b.cyl('brick', 0.78, 0.82, 0.78, qx, FY + 0.39, qz, 24);
  b.cyl('fountainStone', 0.82, 0.82, 0.06, qx, FY + 0.81, qz, 24);
  b.add(new THREE.SphereGeometry(0.66, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 'metalBlack', { x: qx, y: FY + 1.32, z: qz });
  b.add(new THREE.TorusGeometry(0.66, 0.025, 6, 32), 'metalBlack', { x: qx, y: FY + 1.32, z: qz, rx: Math.PI / 2 });
  b.add(new THREE.CircleGeometry(0.63, 28), foodMat('osh'), { x: qx, y: FY + 1.25, z: qz, rx: -Math.PI / 2 });
  // osh ustida sabzi va go'sht bo'laklari
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2,
      rr = Math.sqrt(r()) * 0.5;
    b.box(k % 3 ? matVariant('soil', 0xd8742c) : foodMat('shashlik'), 0.06, 0.03, 0.025, qx + Math.cos(a) * rr, FY + 1.265, qz + Math.sin(a) * rr, a);
  }
  b.box('metalBlack', 0.5, 0.32, 0.02, qx + 0.79, FY + 0.32, qz); // o'choq og'zi
  // kapgir (cho'mich) qozon chetida
  b.cyl(steelM(), 0.012, 0.012, 1.0, qx + 0.42, FY + 1.55, qz - 0.2, 6, { rz: 0.5 });

  // ── o'rtadagi tayyorlash stoli ──
  const ix1 = -11.6,
    ix2 = -10.4,
    iz = 4.2;
  b.box(steelM(), ix2 - ix1, 0.04, iz * 2, (ix1 + ix2) / 2, FY + 0.92, 0);
  b.box(brushed, ix2 - ix1 - 0.1, 0.03, iz * 2 - 0.1, (ix1 + ix2) / 2, FY + 0.25, 0);
  for (const sx of [ix1 + 0.05, ix2 - 0.05]) for (const sz of [-iz + 0.05, 0, iz - 0.05]) b.box(steelM(), 0.04, 0.9, 0.04, sx, FY + 0.45, sz);
  for (const z of [-2.0, 2.2, -1.2, 2.6]) b.box('oak', 0.42, 0.03, 0.3, z < 0 && z > -1.5 ? ix2 - 0.3 : z > 2.4 ? ix2 - 0.3 : ix1 + 0.3, FY + 0.955, z);
  const VEG = [0xc23b2b, 0xe0a050, 0x4f8a2c, 0xd8742c, 0xe8e0c8];
  for (let k = 0; k < 40; k++) {
    const m = matVariant('soil', VEG[k % VEG.length], { roughness: 0.55 });
    b.sphere(m, 0.035 + r() * 0.02, ix1 + 0.15 + r() * 0.9, FY + 0.97, -3.6 + r() * 0.9 + (k % 2) * 6.2, { seg: 8, segY: 6 });
  }
  for (const z of [-0.2, 0.6]) b.cyl(steelM(), 0.18, 0.12, 0.12, (ix1 + ix2) / 2, FY + 1.0, z, 18);
  // ilgichdagi tovalar
  b.box(steelM(), 0.04, 0.04, 6, (ix1 + ix2) / 2, 2.6, 0);
  for (let z = -2.6; z <= 2.6; z += 0.65) {
    b.cyl(steelM(), 0.004, 0.004, 0.3, (ix1 + ix2) / 2, 2.43, z, 4);
    b.cyl(z > 0 ? 'metalBlack' : 'brass', 0.14, 0.12, 0.04, (ix1 + ix2) / 2, 2.2, z, 16, { rx: Math.PI / 2 });
  }
  for (const s of [-1, 1]) b.cyl(steelM(), 0.006, 0.006, H - 2.6, (ix1 + ix2) / 2, (H + 2.6) / 2, s * 2.9, 4);

  // ── peshtaxta (pass): oshxona va zal orasida, tepasida isituvchi chiroqlar ──
  b.box('darkClad', 0.9, 1.0, R.d - T, KX, FY + 0.5, 0);
  b.box(steelM(), 1.05, 0.05, R.d - T, KX, FY + 1.03, 0);
  const heat = matVariant('bulb', 0x8a4a20, { emissive: new THREE.Color(0xff7a2a), emissiveIntensity: 0.35 });
  for (const z of [-5.4, -3.6, -1.8, 0.8, 2.8, 4.8]) {
    b.cyl('metalBlack', 0.005, 0.005, H - 1.9, KX, (H + 1.9) / 2, z, 4);
    b.cyl('metalBlack', 0.13, 0.17, 0.2, KX, 1.85, z, 16);
    b.cyl(heat, 0.12, 0.12, 0.01, KX, 1.745, z, 14);
  }
  // tayyor taomlar
  for (let k = 0; k < 7; k++) {
    const z = -6.2 + k * 1.9 + r() * 0.5;
    b.cyl('ceramic', 0.13, 0.11, 0.016, KX + (r() - 0.5) * 0.4, FY + 1.065, z, 20);
    const f = Object.keys(FOOD)[k % 7];
    b.add(new THREE.SphereGeometry(0.08, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), foodMat(f), { x: KX, y: FY + 1.072, z, sy: 0.55 });
  }
  block(KX - 0.5, KX + 0.55, -HD, HD);
  // oshxona ustida ham chiroqlar
  for (const z of [-5, 0, 5]) b.box('led', 1.2, 0.02, 0.3, -11, H - 0.03, z);
}

// ─────────────────────────── Odamlar ───────────────────────────
// Oshxonadagi yurish halqasi (plitalar qatori va peshtaxta orasidagi ikki yo'lak)
const RING = [
  [-12.8, -6.4],
  [-9.15, -6.4],
  [-9.15, 6.4],
  [-12.8, 6.4],
];
const RING_SEG = RING.map((a, i) => {
  const b = RING[(i + 1) % RING.length];
  return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
});
let acc = 0;
for (const s of RING_SEG) {
  s.s0 = acc;
  acc += s.len;
}
const RING_LEN = acc;
function ringAt(u) {
  u = ((u % RING_LEN) + RING_LEN) % RING_LEN;
  for (const s of RING_SEG)
    if (u <= s.s0 + s.len) {
      const k = (u - s.s0) / s.len;
      return [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k];
    }
  return RING[0];
}
function ringProject(x, z) {
  let best = 0,
    bd = Infinity;
  for (const s of RING_SEG) {
    const dx = s.b[0] - s.a[0],
      dz = s.b[1] - s.a[1];
    const k = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (s.len * s.len)));
    const px = s.a[0] + dx * k,
      pz = s.a[1] + dz * k;
    const d = Math.hypot(x - px, z - pz);
    if (d < bd) {
      bd = d;
      best = s.s0 + k * s.len;
    }
  }
  return best;
}

// Oshpazlar ish joylari: x, z, qaragan tomoni, ish turi
const STATIONS = [
  { x: -13.5, z: -6.0, yaw: -Math.PI / 2, act: 'stir' },
  { x: -13.5, z: -2.4, yaw: -Math.PI / 2, act: 'stir' },
  { x: -13.5, z: 1.4, yaw: -Math.PI / 2, act: 'stir' },
  { x: -12.6, z: 7.55, yaw: -Math.PI / 2, act: 'stir', qozon: true },
  { x: -12.15, z: -2.0, yaw: Math.PI / 2, act: 'chop' },
  { x: -12.15, z: 2.2, yaw: Math.PI / 2, act: 'chop' },
  { x: -9.85, z: -1.2, yaw: -Math.PI / 2, act: 'chop' },
  { x: -9.85, z: 2.6, yaw: -Math.PI / 2, act: 'chop' },
  { x: -8.5, z: -3.6, yaw: Math.PI / 2, act: 'plate' },
  { x: -8.5, z: 2.8, yaw: Math.PI / 2, act: 'plate' },
  { x: -9.8, z: -7.85, yaw: Math.PI, act: 'idle' },
  { x: -10.6, z: 7.95, yaw: 0, act: 'wash' },
].map((s) => ({ ...s, u: ringProject(s.x, s.z) }));

// Zaldagi yo'laklar to'ri (ofitsiant uchun): x va z chiziqlari kesishmalari
const AX = [-5.95, 0.1, 8.0];
const AZ = [-7.9, -2.8, 2.8, 7.9];
const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const PASS_PICK = [
  { x: -6.45, z: -3.6, yaw: -Math.PI / 2, node: [-5.95, -2.8] },
  { x: -6.45, z: 2.8, yaw: -Math.PI / 2, node: [-5.95, 2.8] },
];
const BAR_PICK = { x: 10.3, z: -1.5, yaw: Math.PI / 2, node: [8.0, -2.8], via: [[8.0, -1.5]] };

/** Stolga xizmat nuqtasi va unga boradigan yo'l */
function serveTarget(t, r) {
  if (t.terrace) return { x: t.x, z: t.z - 0.95, yaw: 0, node: [8.0, 7.9], via: [[8.0, HD + 0.85], [t.x, HD + 0.85]] };
  const za = t.z === 0 ? (r() < 0.5 ? -2.8 : 2.8) : t.z < 0 ? -7.9 : 7.9;
  const s = Math.sign(za - t.z);
  return { x: t.x, z: t.z + s * 1.15, yaw: s > 0 ? Math.PI : 0, node: [nearest(AX, t.x), za], via: [[t.x, za]] };
}

/** Ikki to'r nuqtasi orasida: avval z chizig'i bo'ylab, keyin x chizig'i bo'ylab */
function route(from, to) {
  const pts = [];
  if (from.via) for (let i = from.via.length - 1; i >= 0; i--) pts.push(from.via[i]);
  pts.push(from.node, [to.node[0], from.node[1]], to.node);
  if (to.via) pts.push(...to.via);
  pts.push([to.x, to.z]);
  // takrorlarni olib tashlaymiz
  return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
}

// Ish paytidagi qo'l harakatlari (suyaklar lokal Z o'qi atrofida — oldinga/orqaga)
export function workPose(av, act, t, w) {
  if (w < 0.01 || act === 'idle') return;
  const B = av.arms;
  if (!B) return;
  let ru = 0,
    lu = 0,
    rf = 0,
    lf = 0;
  if (act === 'stir') {
    ru = -0.6 + Math.sin(t * 3.2) * 0.12;
    rf = -0.75 + Math.sin(t * 3.2 + 1.2) * 0.35;
    lu = -0.25;
    lf = -0.5;
  } else if (act === 'chop') {
    ru = -0.5;
    lu = -0.45;
    rf = -0.85 - Math.max(0, Math.sin(t * 9)) * 0.4;
    lf = -0.95;
  } else if (act === 'plate') {
    ru = -0.55 + Math.sin(t * 1.3) * 0.08;
    lu = -0.55 - Math.sin(t * 1.3) * 0.08;
    rf = -0.7;
    lf = -0.7;
  } else if (act === 'wash') {
    ru = -0.5;
    lu = -0.5;
    rf = -0.8 + Math.sin(t * 5) * 0.25;
    lf = -0.8 - Math.sin(t * 5) * 0.25;
  } else if (act === 'carry') {
    ru = -0.35;
    rf = -1.35;
    lu = -0.1;
    lf = -0.2;
  } else if (act === 'pour') {
    ru = -0.7;
    rf = -0.6 + Math.sin(t * 2) * 0.2;
    lu = -0.5;
    lf = -0.9;
  }
  const rot = (bone, a) => bone && a && bone.quaternion.multiply(_q.setFromAxisAngle(_z, a * w));
  rot(B.ru, ru);
  rot(B.lu, lu);
  rot(B.rf, rf);
  rot(B.lf, lf);
}
const _q = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _p = new THREE.Vector3();

export const findBone = (av, re) => {
  let hit = null;
  av.obj.traverse((o) => {
    if (!hit && o.isBone && re.test(o.name)) hit = o;
  });
  return hit;
};

/** Suyakka buyum biriktirish: avatar tik turgan holatda buyumning avatar fazosidagi joyi (ofs) bo'yicha */
export function attachTo(av, bone, mesh, ofs) {
  if (!bone) return;
  av.obj.updateMatrixWorld(true);
  _m.copy(av.obj.matrixWorld).invert().multiply(bone.matrixWorld); // suyak → avatar fazosi
  _p.setFromMatrixPosition(_m);
  _m2.makeTranslation(_p.x + ofs.x, _p.y + ofs.y, _p.z + ofs.z);
  _m.invert().multiply(_m2);
  _m.decompose(mesh.position, mesh.quaternion, mesh.scale);
  bone.add(mesh);
}

const clothWhite = new THREE.MeshStandardMaterial({ color: 0xe4e1da, roughness: 0.92 });
const apronMat = new THREE.MeshStandardMaterial({ color: 0xdedbd3, roughness: 0.95, side: THREE.DoubleSide });

/** Oshpaz qalpog'i (baland oq qalpoq) */
function toque() {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.1, 0.1, 18), clothWhite);
  band.position.y = 0.05;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.107, 0.14, 18), clothWhite);
  body.position.y = 0.16;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 10), clothWhite);
  top.scale.y = 0.55;
  top.position.y = 0.24;
  g.add(band, body, top);
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

export class Restaurant {
  constructor(trees) {
    const b = new Builder();
    const r = rng(515);
    this.signs = {
      roof: signMat(2048, 268, (g, w, h) => nameBoard(g, w, h), 0.7),
      canopy: signMat(1600, 146, (g, w, h) => nameBoard(g, w, h, { border: false }), 0.6),
      menu: signMat(256, 384, (g, w, h) => {
        g.fillStyle = '#1b1d1f';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#e6bb5f';
        g.textAlign = 'center';
        g.font = '700 30px Georgia, serif';
        g.fillText('SENSEY', w / 2, 46);
        g.font = '600 18px Georgia, serif';
        g.fillText('RESTAURANT', w / 2, 72);
        g.fillStyle = '#efe9dc';
        g.font = '500 19px Manrope, "Segoe UI", Arial, sans-serif';
        g.textAlign = 'left';
        DISHES.forEach((d, i) => g.fillText('• ' + d.name, 18, 118 + i * 36, w - 30));
      }, 0.25),
      neon: signMat(1024, 256, (g, w, h) => nameBoard(g, w, h, { text: 'SENSEY', bg: '#0e0f12', gold: '#ffcf7a' }), 0.9),
    };
    b.push(R.x, 0, R.z);
    buildShell(b, this.signs);
    buildDining(b, r);
    buildTerrace(b, r);
    buildKitchen(b, r);
    // bar ustidagi neon yozuv
    b.add(new THREE.PlaneGeometry(3.4, 0.85), this.signs.neon, { x: HW - T / 2 - 0.03, y: 3.75, z: -1.5, ry: -Math.PI / 2 });
    b.pop();
    this.group = b.build({ name: 'restaurant' });
    this.group.traverse((o) => {
      if (o.isMesh && o.material?.name === 'floorWood') o.castShadow = false;
    });

    // ── harakatlanuvchi qismlar: avtomatik oyna eshik, o'choq olovi, bug' ──
    this.doors = [];
    for (const s of [-1, 1]) {
      const leaf = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W / 2, 2.9, 0.03), mat('glassInterior'));
      glass.position.y = 1.45 + FY;
      leaf.add(glass);
      for (const [w, h, x, y] of [
        [DOOR_W / 2, 0.06, 0, FY + 0.03],
        [DOOR_W / 2, 0.06, 0, FY + 2.87],
        [0.05, 2.9, (-s * DOOR_W) / 4 + s * 0.025, FY + 1.45],
      ]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), mat('frameBlack'));
        m.position.set(x, y, 0);
        leaf.add(m);
      }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.9, 0.08), mat('brass'));
      handle.position.set((-s * DOOR_W) / 4 + s * 0.12, FY + 1.1, 0);
      leaf.add(handle);
      leaf.userData.s = s;
      leaf.position.set(lx((s * DOOR_W) / 4), 0, lz(-HD + 0.05));
      this.group.add(leaf);
      this.doors.push(leaf);
    }
    this.doorOpen = 0;

    const fire = mat('fire');
    this.flames = [];
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), fire);
      f.position.set(lx(-13.95 + 0.79), FY + 0.24, lz(7.7 - 0.13 + k * 0.13));
      this.group.add(f);
      this.flames.push(f);
    }
    this._buildSteam();

    this.staff = [];
    this.diners = [];
    this.served = [];
    this.order = null;
    this.time = 0;
    this.r = rng(909);
    this.center = new THREE.Vector3(R.x, 1.5, R.z);
    void trees;
  }

  // ─────────── bug' (qozon va qozonchalardan) ───────────
  _buildSteam() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const N = 70;
    this.steamSrc = [
      [-13.95, FY + 1.35, 7.7, 0.45],
      [-HW + T / 2 + 0.42, FY + 1.22, -6.0, 0.12],
      [-HW + T / 2 + 0.42, FY + 1.22, -2.4, 0.12],
      [-HW + T / 2 + 0.42, FY + 1.22, 1.4, 0.12],
    ];
    const geo = new THREE.BufferGeometry();
    this.steamPos = new Float32Array(N * 3);
    this.steamCol = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.steamPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.steamCol, 3));
    this.steamP = Array.from({ length: N }, (_, i) => ({ life: (i / N) * 3, max: 3, src: i % 4, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
    const m = new THREE.PointsMaterial({
      size: 0.55,
      map: new THREE.CanvasTexture(c),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.steam = new THREE.Points(geo, m);
    this.steam.frustumCulled = false;
    this.group.add(this.steam);
  }

  _updateSteam(dt) {
    const r = this.r;
    this.steamP.forEach((p, i) => {
      p.life += dt;
      if (p.life >= p.max) {
        const s = this.steamSrc[i % 4 === 0 || r() < 0.4 ? 0 : 1 + Math.floor(r() * 3)];
        const a = r() * Math.PI * 2,
          rr = r() * s[3];
        p.x = lx(s[0] + Math.cos(a) * rr);
        p.y = s[1];
        p.z = lz(s[2] + Math.sin(a) * rr);
        p.vx = (r() - 0.5) * 0.12;
        p.vz = (r() - 0.5) * 0.12;
        p.life = 0;
        p.max = 2.2 + r() * 1.6;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += (0.32 + p.life * 0.05) * dt;
      const k = p.life / p.max;
      const a = Math.sin(Math.PI * k) * 0.14;
      this.steamPos.set([p.x, p.y, p.z], i * 3);
      this.steamCol.set([a, a, a], i * 3);
    });
    this.steam.geometry.attributes.position.needsUpdate = true;
    this.steam.geometry.attributes.color.needsUpdate = true;
  }

  // ─────────── xodimlar va mijozlar ───────────
  spawn(people) {
    if (this.spawned || !people?.ready || !people.types.length) return;
    this.spawned = true;
    const n = people.types.length;
    const mk = (i, outfit) => {
      const av = makePlayerAvatar(people, i % n);
      if (!av) return null;
      av.obj.visible = true;
      av.walk.setEffectiveWeight(0);
      av.idle?.setEffectiveWeight(1);
      av.mixer.update(0);
      av.arms = {
        ru: findBone(av, /R_UpperArm$/),
        lu: findBone(av, /L_UpperArm$/),
        rf: findBone(av, /R_Forearm$/),
        lf: findBone(av, /L_Forearm$/),
      };
      if (outfit === 'chef') {
        attachTo(av, findBone(av, /Head$/), toque(), new THREE.Vector3(0, 0.13, -0.01));
        const apron = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.62), apronMat);
        attachTo(av, findBone(av, /Pelvis$/), apron, new THREE.Vector3(0, -0.2, 0.14));
        const bib = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), apronMat);
        attachTo(av, findBone(av, /Spine2$/) || findBone(av, /Spine1$/), bib, new THREE.Vector3(0, -0.02, 0.15));
      } else if (outfit === 'waiter') {
        const apron = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.9, side: THREE.DoubleSide }));
        attachTo(av, findBone(av, /Pelvis$/), apron, new THREE.Vector3(0, -0.22, 0.14));
      }
      this.group.add(av.obj);
      return av;
    };
    const r = rng(4242);
    // oshpazlar: birinchisi — osh ustasi (ko'proq qozon yonida)
    [1, 3, 4, 7].forEach((ti, k) => {
      const av = mk(ti, 'chef');
      if (!av) return;
      const st = STATIONS[[3, 4, 1, 8][k]];
      this.staff.push({ av, kind: 'chef', master: k === 0, st, x: st.x, z: st.z, yaw: st.yaw, path: null, pi: 0, speed: 0, timer: 3 + r() * 8, act: st.act, workW: 1, phase: r() * 10 });
    });
    // ofitsiant
    {
      const av = mk(5, 'waiter');
      if (av) {
        const tray = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 24), mat(steelM()));
        tray.add(disc);
        const food = new THREE.Group();
        for (const [x, z, f] of [
          [-0.08, 0.04, 'osh'],
          [0.09, -0.05, 'salad'],
        ]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.014, 18), mat('ceramic'));
          p.position.set(x, 0.015, z);
          const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), foodMat(f));
          d.scale.y = 0.6;
          d.position.set(x, 0.02, z);
          food.add(p, d);
        }
        tray.add(food);
        tray.position.set(0.12, 1.08, 0.36);
        av.obj.add(tray);
        this.waiter = { av, kind: 'waiter', x: -6.45, z: -3.6, yaw: -Math.PI / 2, path: null, pi: 0, speed: 0, timer: 2, act: 'idle', workW: 0, at: PASS_PICK[0], goal: 'pick', tray, food, carry: false, phase: 0 };
        food.visible = false;
        this.staff.push(this.waiter);
      }
    }
    // barmen
    {
      const av = mk(8, 'waiter');
      if (av) {
        this.bartender = { av, kind: 'bar', x: 13.25, z: -1.5, yaw: -Math.PI / 2, tz: -1.5, speed: 0, timer: 4, act: 'pour', workW: 0, phase: 2 };
        this.staff.push(this.bartender);
      }
    }
    // mijozlar: zalda ~10 ta, terassada 4 ta
    const inside = SEATS.filter((s) => !s.table.terrace);
    const out = SEATS.filter((s) => s.table.terrace);
    const pick = (list, k) => {
      const a = [...list];
      const res = [];
      while (res.length < k && a.length) res.push(...a.splice(Math.floor(r() * a.length), 1));
      return res;
    };
    let ti = 0;
    for (const s of [...pick(inside, 10), ...pick(out, 4)]) {
      const types = [0, 2, 6, 9, 8, 5, 1, 4, 3, 7];
      const av = makePlayerAvatar(people, types[ti++ % types.length] % n, 0, ti * 17 + 3);
      if (!av) continue;
      av.obj.visible = true;
      av.sitW = 1;
      av.idle?.setEffectiveWeight(1);
      if (av.idle) av.idle.time = r() * av.idle.getClip().duration;
      av.obj.position.set(lx(s.x - Math.sin(s.yaw) * 0.06), FY + 0.56 - 0.9, lz(s.z - Math.cos(s.yaw) * 0.06));
      av.obj.rotation.y = s.yaw;
      av.acc = r() * 0.2;
      this.group.add(av.obj);
      this.diners.push({ av, seat: s });
    }
    for (const s of this.staff) this._place(s);
  }

  _place(s) {
    s.av.obj.position.set(lx(s.x), FY, lz(s.z));
    s.av.obj.rotation.y = s.yaw;
  }

  /** Yo'l bo'ylab yurish; true — manzilga yetdi */
  _walk(s, dt, speed, player) {
    if (!s.path || s.pi >= s.path.length) return true;
    const [tx, tz] = s.path[s.pi];
    const dx = tx - s.x,
      dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    // o'yinchi yo'lda tursa — kutib turadi
    if (player) {
      const px = player.x - R.x,
        pz = player.z - R.z;
      const ahead = (px - s.x) * dx + (pz - s.z) * dz > 0;
      if (ahead && Math.hypot(px - s.x, pz - s.z) < 0.85) {
        s.speed = Math.max(0, s.speed - dt * 4);
        s.lookYaw = Math.atan2(px - s.x, pz - s.z);
        return false;
      }
    }
    s.lookYaw = null;
    s.speed = Math.min(speed, s.speed + dt * 2.5);
    const step = Math.min(d, s.speed * dt);
    if (d > 1e-4) {
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
      const want = Math.atan2(dx, dz);
      s.yaw += angDiff(want, s.yaw) * Math.min(1, dt * 8);
    }
    if (d - step < 0.05) s.pi++;
    return s.pi >= s.path.length;
  }

  _chef(s, dt) {
    if (s.path) {
      if (this._walk(s, dt, 0.95)) {
        s.path = null;
        s.speed = 0;
        s.act = s.st.act;
        s.timer = (s.master && s.st.qozon ? 12 : 5) + this.r() * 9;
      }
      s.workW = Math.max(0, s.workW - dt * 3);
      return;
    }
    s.yaw += angDiff(s.st.yaw, s.yaw) * Math.min(1, dt * 4);
    s.workW = Math.min(1, s.workW + dt * 2);
    s.timer -= dt;
    if (s.timer > 0) return;
    // keyingi ish joyi (boshqa oshpaz band qilmagan)
    const busy = new Set(this.staff.filter((o) => o.kind === 'chef' && o !== s).map((o) => o.st));
    const free = STATIONS.filter((t) => t !== s.st && !busy.has(t));
    let next = free[Math.floor(this.r() * free.length)];
    const q = STATIONS.find((t) => t.qozon);
    if (s.master && !busy.has(q) && s.st !== q && this.r() < 0.65) next = q;
    if (!next) return void (s.timer = 3);
    const pts = [[s.x, s.z]];
    const u1 = ringProject(s.x, s.z),
      u2 = next.u;
    let du = u2 - u1;
    if (du > RING_LEN / 2) du -= RING_LEN;
    if (du < -RING_LEN / 2) du += RING_LEN;
    const n = Math.max(1, Math.ceil(Math.abs(du) / 0.6));
    for (let i = 0; i <= n; i++) pts.push(ringAt(u1 + (du * i) / n));
    pts.push([next.x, next.z]);
    s.path = pts;
    s.pi = 1;
    s.st = next;
  }

  _waiterUpdate(s, dt, player) {
    if (s.path) {
      s.workW = s.carry ? Math.min(1, s.workW + dt * 3) : Math.max(0, s.workW - dt * 3);
      s.act = 'carry';
      if (!this._walk(s, dt, 1.25, player)) return;
      s.path = null;
      s.speed = 0;
      s.timer = s.goal === 'serve' ? 2.5 : 3.2;
      return;
    }
    s.yaw += angDiff(s.at.yaw, s.yaw) * Math.min(1, dt * 4);
    s.timer -= dt;
    if (s.timer > 0) return;
    const r = this.r;
    let to;
    if (s.goal === 'pick' || s.goal === 'bar') {
      // taom olindi → band stolga olib boradi
      s.carry = true;
      s.food.visible = true;
      const occupied = [...new Set(this.diners.map((d) => d.seat.table))];
      const t = occupied[Math.floor(r() * occupied.length)] || TABLES[0];
      to = serveTarget(t, r);
      s.goal = 'serve';
    } else {
      // xizmat qilindi → peshtaxtaga yoki barga qaytadi
      s.carry = false;
      s.food.visible = false;
      if (r() < 0.3) {
        to = BAR_PICK;
        s.goal = 'bar';
      } else {
        to = PASS_PICK[Math.floor(r() * 2)];
        s.goal = 'pick';
      }
    }
    s.path = route(s.at, to);
    s.pi = 0;
    s.at = to;
  }

  _bartenderUpdate(s, dt) {
    const o = this.order;
    if (o && o.state === 'wait') {
      s.tz = o.z;
      if (Math.abs(s.z - s.tz) < 0.05) {
        o.state = 'make';
        o.t = 3.5;
      }
    }
    if (o && o.state === 'make') {
      o.t -= dt;
      s.act = 'pour';
      s.workW = Math.min(1, s.workW + dt * 3);
      if (o.t <= 0) this._serve(o);
    }
    const d = s.tz - s.z;
    if (Math.abs(d) > 0.03) {
      s.speed = Math.min(1.0, s.speed + dt * 2.5);
      s.z += Math.sign(d) * Math.min(Math.abs(d), s.speed * dt);
      s.yaw += angDiff(d > 0 ? 0 : Math.PI, s.yaw) * Math.min(1, dt * 8);
      s.workW = Math.max(0, s.workW - dt * 3);
      return;
    }
    s.speed = 0;
    s.yaw += angDiff(-Math.PI / 2, s.yaw) * Math.min(1, dt * 4);
    if (o) return;
    s.timer -= dt;
    s.workW = Math.min(1, s.workW + dt * 2);
    if (s.timer < 0) {
      s.tz = -5.4 + this.r() * 7.8;
      s.timer = 4 + this.r() * 7;
    }
  }

  // ─────────── barda buyurtma ───────────
  _atBar(pos) {
    if (!pos) return false;
    const x = pos.x - R.x,
      z = pos.z - R.z;
    return x > 9.0 && x < 11.0 && z > -6.3 && z < 3.3;
  }
  prompt(pos) {
    if (!this._atBar(pos)) return null;
    if (this.order) return 'Buyurtmangiz tayyorlanmoqda…';
    return this.bartender ? 'E — barda taom buyurtma qilish (SENSEY RESTAURANT)' : null;
  }
  /** E bosilganda; true — restoran bilan bog'liq harakat bajarildi */
  interact(pos, toast, served) {
    if (!this._atBar(pos) || !this.bartender || this.order) return false;
    const dish = DISHES[Math.floor(this.r() * DISHES.length)];
    const z = Math.max(-5.6, Math.min(2.6, pos.z - R.z));
    this.order = { dish, z, state: 'wait', toast, served };
    toast?.(`🍽 Buyurtma: ${dish.name} — oshpazlar tayyorlayapti…`);
    return true;
  }
  _serve(o) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.018, 22), mat('ceramic'));
    const food = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), foodMat(o.dish.food));
    food.scale.y = 0.55;
    food.position.y = 0.01;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 14), mat('ceramic'));
    cup.position.set(0.2, 0.035, 0.12);
    g.add(plate, food, cup);
    g.position.set(lx(11.65), FY + 1.12, lz(o.z));
    this.group.add(g);
    this.served.push(g);
    if (this.served.length > 4) {
      const old = this.served.shift();
      this.group.remove(old);
    }
    o.toast?.(`😋 ${o.dish.name} tayyor! Yoqimli ishtaha!`);
    o.served?.(); // hayot simulyatori: qorin to'yadi
    this.order = null;
  }

  /** O'yinchi (x0,z0) dan (x,z) ga o'tsa, ofitsiant yoki barmenga urilib qoladimi */
  hit(x, z, x0, z0, r = 0.5) {
    for (const s of [this.waiter, this.bartender]) {
      if (!s) continue;
      const sx = lx(s.x),
        sz = lz(s.z);
      const d = Math.hypot(x - sx, z - sz);
      if (d < r && d < Math.hypot(x0 - sx, z0 - sz)) return true;
    }
    return false;
  }

  /** Restoran ichidami (shu jumladan terassa) */
  inside(x, z) {
    return Math.abs(x - R.x) < HW && z > R.z - HD && z < R.z + HD + R.terrace;
  }

  /** Ichkaridagi yorug'lik: o'yinchiga eng yaqin uchta stol ustidagi osma chiroq haqiqiy yonadi */
  lights(pos, night = 0) {
    if (!pos || !this.inside(pos.x, pos.z)) return null;
    this._spots ||= TABLES.map((t) => new THREE.Vector3(lx(t.x), 2.35, lz(t.z)));
    const d = (s) => (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2;
    const spots = [...this._spots].sort((a, b) => d(a) - d(b)).slice(0, 3);
    return { spots, power: 1.2 + night * 7, dist: 11, ambient: 0.1 + night * 0.75 };
  }

  update(dt, cam, player, night = 0) {
    this.time += dt;
    const dist = cam ? cam.distanceTo(this.center) : 0;
    this.signs.roof.emissiveIntensity = 0.55 + night * 1.6;
    this.signs.canopy.emissiveIntensity = 0.5 + night * 1.4;
    this.signs.neon.emissiveIntensity = 0.9 + night * 0.8;
    if (dist > 150) {
      for (const s of this.staff) s.av.obj.visible = false;
      for (const d of this.diners) d.av.obj.visible = false;
      return;
    }
    // avtomatik eshik: o'yinchi yoki ofitsiant yaqinlashsa ochiladi
    const doorX = R.x,
      doorZ = R.z - HD;
    const near = (x, z) => Math.hypot(x - doorX, z - doorZ) < 4.2;
    const want = (player && near(player.x, player.z)) || (this.waiter && near(lx(this.waiter.x), lz(this.waiter.z))) ? 1 : 0;
    this.doorOpen += Math.sign(want - this.doorOpen) * Math.min(Math.abs(want - this.doorOpen), dt * 2.2);
    const k = this.doorOpen * this.doorOpen * (3 - 2 * this.doorOpen);
    for (const d of this.doors) d.position.x = lx((d.userData.s * DOOR_W) / 4 + d.userData.s * k * (DOOR_W / 2 - 0.08));

    if (dist > 120) return;
    for (const [i, f] of this.flames.entries()) {
      const t = this.time * 9 + i * 2.1;
      f.scale.set(1 + Math.sin(t * 1.3) * 0.15, 0.8 + Math.sin(t) * 0.25 + Math.sin(t * 2.7) * 0.12, 1);
    }
    this._updateSteam(dt);

    const lp = player ? { x: player.x, z: player.z } : null;
    for (const s of this.staff) {
      if (s.kind === 'chef') this._chef(s, dt);
      else if (s.kind === 'waiter') this._waiterUpdate(s, dt, lp);
      else this._bartenderUpdate(s, dt);
      const yaw = s.lookYaw ?? s.yaw;
      s.av.obj.position.set(lx(s.x), FY, lz(s.z));
      s.av.obj.rotation.y = s.speed > 0.05 ? s.yaw : s.av.obj.rotation.y + angDiff(yaw, s.av.obj.rotation.y) * Math.min(1, dt * 5);
      if (!(s.av.obj.visible = this.view.person(lx(s.x), FY, lz(s.z), 90))) continue;
      poseAvatar(s.av, dt, s.speed);
      const act = s.kind === 'waiter' ? (s.carry ? 'carry' : 'idle') : s.act;
      workPose(s.av, act, this.time + s.phase, s.workW);
    }
    // o'tirgan mijozlar: yaqinda — har kadr, uzoqroqda — kamroq
    for (const d of this.diners) {
      const was = d.av.obj.visible,
        p = d.av.obj.position;
      if (!(d.av.obj.visible = this.view.person(p.x, p.y, p.z, 90))) continue;
      d.av.acc += dt;
      if (!was || dist < 45 || d.av.acc > 0.25) {
        poseAvatar(d.av, d.av.acc, 0);
        d.av.acc = 0;
      }
    }
  }
}

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
