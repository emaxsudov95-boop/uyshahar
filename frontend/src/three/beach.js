// Sohil plyaji — qishloq oldida, ko'l bo'yida: oq qum, shezlong va soyabonlar, palmalar, yog'och yo'lak,
// plyaj bar, muzqaymoq aravachasi, qutqaruvchi minorasi, voleybol maydoni, kiyinish kabinalari va dush,
// suvga kirib boradigan pirs va qayiqlar. Odamlar quyoshda yotadi, sohil bo'ylab sayr qiladi, cho'miladi,
// voleybol o'ynaydi; o'yinchi ham bo'sh shezlongga yotib dam olishi mumkin (E).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant } from './materials.js';
import { BEACH, FAR_SHORE, PIER, SWIM, shoreY } from './layout.js';
import { makePlayerAvatar, poseAvatar } from './carDoor.js';
import { attachTo, findBone } from './restaurant.js';
import { rng } from './textures.js';
import { addLamp } from './city.js';

/** O'yinchi uchun to'siqlar (dunyo koordinatalarida) */
export const BEACH_BOXES = [];

// lokal koordinatalar: u = x − OX (g'arbga manfiy), v = z − OZ (suvga manfiy, qishloqqa musbat)
const OX = BEACH.x2;
const OZ = FAR_SHORE;
const LEN = BEACH.x2 - BEACH.x1;
const DEPTH = BEACH.z2 - FAR_SHORE;
const SAND_Y = 0.035;
const HIP = 0.9; // odam modelida tosning oyoqdan balandligi (restoran mijozlaridagidek)
const PU = PIER.x - OX;
const PV1 = PIER.z1 - OZ;
const PV2 = PIER.z2 - OZ;
const BAR = { u: -34, v: 25 };
const CART = { u: -62, v: 31 };
const GUARD = { u: -150, v: 8 };
const VB = { u: -238, v: 18 };
const CABINS = { u: -196, v: 33 };
const CASTLE = { u: -122, v: 6.5 };
const WALK_V = 38; // yog'och yo'lak: v 38…41
const ROWS = [11, 18.5, 26]; // shezlong qatorlari
const LIE_TILT = 0.96; // yotgan odam: gavda 35° ko'tarilgan suyanchiqda
const KEEP_OUT = [
  [BAR.u - 8, BAR.u + 8, 19, 31],
  [CART.u - 5, CART.u + 5, 27, 35],
  [PU - 5, PU + 5, -50, 7],
  [GUARD.u - 5, GUARD.u + 5, 2, 13],
  [CABINS.u - 6, CABINS.u + 18, 29, 37],
  [VB.u - 12, VB.u + 12, VB.v - 7, VB.v + 7],
  [CASTLE.u - 4, CASTLE.u + 4, 3, 10],
  [-96, -86, 23, 37], // tir (beachGames.js)
  [-216, -208, 29, 38], // o'yinlar kioski
  [-254, -245, 14, 26], // voleybol belgisi
  [-191, -180, -2, 9], // suzish poygasi starti
];
const kept = (u, v, m = 0) => KEEP_OUT.some(([a, b, c, d]) => u > a - m && u < b + m && v > c - m && v < d + m);
const block = (u1, u2, v1, v2) =>
  BEACH_BOXES.push({ x1: OX + Math.min(u1, u2), x2: OX + Math.max(u1, u2), z1: OZ + Math.min(v1, v2), z2: OZ + Math.max(v1, v2), beach: true });
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const UP = new THREE.Vector3(0, 1, 0);
const SANS = 'Manrope, "Segoe UI", Arial, sans-serif';

// odam holatlari: suyak → burilish (lokal Z o'qi bo'yicha, carDoor.js dagi o'tirishdagidek)
const POSES = {
  // shezlongda yotish: gavda suyanchiq bo'ylab, oyoqlar to'g'ri, qo'llar yonda
  lie: [
    ['Bip01_L_Thigh', 0.6],
    ['Bip01_R_Thigh', 0.62],
    ['Bip01_L_Calf', -0.06],
    ['Bip01_R_Calf', -0.12],
    ['Bip01_L_UpperArm', 0.1],
    ['Bip01_R_UpperArm', 0.1],
  ],
  // sochiqda o'tirish: oyoqlar oldinga uzatilgan, qo'llar orqaga tiralgan
  towel: [
    ['Bip01_L_Thigh', 1.42],
    ['Bip01_R_Thigh', 1.32],
    ['Bip01_L_Calf', -0.1],
    ['Bip01_R_Calf', -0.42],
    ['Bip01_Spine', -0.08],
    ['Bip01_L_UpperArm', 0.5],
    ['Bip01_R_UpperArm', 0.5],
  ],
  // stul / bar kursisida o'tirish
  seat: [
    ['Bip01_L_Thigh', 1.4],
    ['Bip01_R_Thigh', 1.4],
    ['Bip01_L_Calf', -1.25],
    ['Bip01_R_Calf', -1.25],
    ['Bip01_Spine', -0.05],
    ['Bip01_L_UpperArm', -0.32],
    ['Bip01_R_UpperArm', -0.32],
  ],
  // suzish: qo'llar oldinga
  swim: [
    ['Bip01_L_UpperArm', -0.85],
    ['Bip01_R_UpperArm', -0.85],
  ],
  // voleybol: to'pni urish (qo'llar tepaga)
  hit: [
    ['Bip01_L_UpperArm', -2.3],
    ['Bip01_R_UpperArm', -2.3],
  ],
};

// ─────────────────────────── yozuvlar va teksturalar ───────────────────────────
function canvasMat(w, h, draw, { emissive = 0, side = THREE.FrontSide, alpha = false, roughness = 0.8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness, metalness: 0, side });
  if (emissive) {
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveMap = t;
    m.emissiveIntensity = emissive;
  }
  if (alpha) m.alphaTest = 0.5;
  m.userData.ownUV = true;
  return m;
}
/** Chiziqli mato: soyabon (aylana bo'ylab) yoki sochiq (uzunasiga) */
function stripes(cols, n, along = false) {
  return canvasMat(
    along ? 16 : 256,
    along ? 256 : 16,
    (g, w, h) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = cols[i % cols.length];
        if (along) g.fillRect(0, (h * i) / n, w, h / n + 1);
        else g.fillRect((w * i) / n, 0, w / n + 1, h);
      }
    },
    { side: THREE.DoubleSide, roughness: 0.92 }
  );
}

function beachBoard(g, w, h) {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#22a6d8');
  grd.addColorStop(1, '#0d6b98');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  // quyosh
  const sx = h * 0.6,
    sy = h * 0.46;
  g.fillStyle = '#ffd34d';
  g.beginPath();
  g.arc(sx, sy, h * 0.2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffd34d';
  g.lineWidth = h * 0.04;
  g.lineCap = 'round';
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    g.beginPath();
    g.moveTo(sx + Math.cos(a) * h * 0.27, sy + Math.sin(a) * h * 0.27);
    g.lineTo(sx + Math.cos(a) * h * 0.36, sy + Math.sin(a) * h * 0.36);
    g.stroke();
  }
  // to'lqinlar
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = h * 0.035;
  for (const y of [0.8, 0.9]) {
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const yy = h * y + Math.sin((x / w) * Math.PI * 16 + y * 9) * h * 0.025;
      if (x) g.lineTo(x, yy);
      else g.moveTo(x, yy);
    }
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.font = `800 ${Math.round(h * 0.4)}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = `${Math.round(h * 0.06)}px`;
  g.fillText('SOHIL PLYAJI', w * 0.57, h * 0.43, w - h * 1.5);
  g.letterSpacing = '0px';
  g.strokeStyle = '#ffffff';
  g.lineWidth = h * 0.045;
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
}
function barBoard(g, w, h) {
  g.fillStyle = '#4a2f1b';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9b46a';
  g.lineWidth = h * 0.08;
  g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  // kokteyl qadahi
  const cx = h * 0.62,
    cy = h * 0.5,
    s = h * 0.5;
  g.fillStyle = '#ff9f43';
  g.beginPath();
  g.moveTo(cx - s * 0.45, cy - s * 0.42);
  g.lineTo(cx + s * 0.45, cy - s * 0.42);
  g.lineTo(cx, cy + s * 0.12);
  g.closePath();
  g.fill();
  g.strokeStyle = '#f6e7c8';
  g.lineWidth = h * 0.04;
  g.beginPath();
  g.moveTo(cx, cy + s * 0.12);
  g.lineTo(cx, cy + s * 0.5);
  g.moveTo(cx - s * 0.25, cy + s * 0.5);
  g.lineTo(cx + s * 0.25, cy + s * 0.5);
  g.moveTo(cx + s * 0.12, cy - s * 0.42);
  g.lineTo(cx + s * 0.38, cy - s * 0.78);
  g.stroke();
  g.fillStyle = '#ffd34d';
  g.font = `800 ${Math.round(h * 0.5)}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = `${Math.round(h * 0.05)}px`;
  g.fillText('PLYAJ BAR', w * 0.56, h * 0.53, w - h * 1.5);
  g.letterSpacing = '0px';
}
function menuBoard(g, w, h) {
  g.fillStyle = '#23352b';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#a07a4a';
  g.lineWidth = 14;
  g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = '#ffd34d';
  g.textAlign = 'center';
  g.font = `800 ${Math.round(w * 0.14)}px ${SANS}`;
  g.fillText('MENYU', w / 2, h * 0.15);
  g.font = `600 ${Math.round(w * 0.075)}px ${SANS}`;
  g.fillStyle = '#f3efe2';
  g.textAlign = 'left';
  const items = [
    ['Limonad', '$4'],
    ['Muzli choy', '$3'],
    ['Kokos suvi', '$6'],
    ['Mevali kokteyl', '$8'],
    ['Muzqaymoq', '$5'],
    ['Tarvuz bo‘lagi', '$3'],
  ];
  items.forEach(([n, p], i) => {
    const y = h * (0.29 + i * 0.11);
    g.textAlign = 'left';
    g.fillText(n, w * 0.1, y);
    g.textAlign = 'right';
    g.fillText(p, w * 0.9, y);
  });
}
function plainBoard(g, w, h, text, bg, fg = '#ffffff') {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(h * 0.5)}px ${SANS}`;
  g.fillText(text, w / 2, h * 0.54, w - h * 0.5);
}
function netTexture(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = '#f2f2f2';
  g.lineWidth = 1.6;
  for (let x = 0; x <= w; x += 6) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
  }
  for (let y = 0; y <= h; y += 6) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, 6);
  g.fillRect(0, h - 3, w, 3);
}

// ─────────────────────────── qismlar ───────────────────────────
/** Palma barglari: uzun, uchiga qarab ingichkalashgan, yoysimon egilgan barg */
function frondGeo(droop) {
  const g = new THREE.PlaneGeometry(1, 1, 2, 7);
  const p = g.attributes.position;
  const L = 3.1;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5; // 0 — asosi, 1 — uchi
    const s = p.getX(i); // −0.5…0.5
    const w = 0.78 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.92) * (1 - t * 0.35) + 0.04;
    const zz = t * L * (1 - 0.18 * t);
    const yy = 0.55 * t - droop * 1.9 * t * t - Math.abs(s) * 0.25 * t;
    p.setXYZ(i, s * w, yy, zz);
  }
  g.computeVertexNormals();
  return g;
}

/** Palma (lokal u, v koordinatalarda) */
function palm(b, M, x, z, h, lean, dir, rot) {
  const dx = Math.sin(dir),
    dz = Math.cos(dir);
  const P = (t) => new THREE.Vector3(x + dx * lean * t * t, SAND_Y + h * t, z + dz * lean * t * t);
  const n = 7;
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const a = P(i / n),
      c = P((i + 1) / n);
    const d = c.clone().sub(a);
    const len = d.length();
    q.setFromUnitVectors(UP, d.normalize());
    e.setFromQuaternion(q);
    const r0 = 0.21 - 0.08 * (i / n),
      r1 = 0.21 - 0.08 * ((i + 1) / n);
    b.add(new THREE.CylinderGeometry(r1, r0 + 0.012, len + 0.05, 8), M.trunk, { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, z: (a.z + c.z) / 2, rx: e.x, ry: e.y, rz: e.z });
    if (i % 2 === 0) b.add(new THREE.TorusGeometry(r0 + 0.005, 0.025, 4, 10), M.trunkDark, { x: a.x, y: a.y + 0.05, z: a.z, rx: Math.PI / 2 + e.x, rz: e.z });
  }
  const top = P(1);
  for (let k = 0; k < 9; k++) {
    const ang = rot + (k / 9) * Math.PI * 2;
    b.add(frondGeo(0.62 + (k % 3) * 0.12), M.frond, { x: top.x, y: top.y - 0.05, z: top.z, ry: ang });
  }
  for (let k = 0; k < 3; k++) {
    const ang = rot + k * 2.1;
    b.sphere(M.coco, 0.11, top.x + Math.sin(ang) * 0.17, top.y - 0.2, top.z + Math.cos(ang) * 0.17, { seg: 8, segY: 6 });
  }
  block(x - 0.25, x + 0.25, z - 0.25, z + 0.25);
}

/** Shezlong (lokal: oyoq tomoni −v, ya'ni suvga qarab) */
function sunbed(b, M, cushion) {
  const a = 0.61,
    L = 0.78;
  for (const su of [-0.29, 0.29]) {
    b.box(M.frame, 0.05, 0.3, 0.05, su, SAND_Y + 0.15, -0.86);
    b.box(M.frame, 0.05, 0.3, 0.05, su, SAND_Y + 0.15, 0.22);
    b.box(M.frame, 0.05, 0.7, 0.05, su, SAND_Y + 0.35, 0.78);
    b.box(M.frame, 0.04, 0.05, 1.3, su, 0.335, -0.33);
  }
  b.box(M.frame, 0.66, 0.05, 1.24, 0, 0.345, -0.33);
  b.box(cushion, 0.6, 0.06, 1.2, 0, 0.4, -0.33);
  const cy = 0.37 + (Math.sin(a) * L) / 2,
    cv = 0.27 + (Math.cos(a) * L) / 2;
  b.box(M.frame, 0.66, 0.05, L, 0, cy, cv, 0, { rx: -a });
  b.box(cushion, 0.6, 0.06, L - 0.06, 0, cy + Math.cos(a) * 0.055, cv - Math.sin(a) * 0.055, 0, { rx: -a });
}

function umbrella(b, M, canopy) {
  b.cyl(M.pole, 0.025, 0.025, 2.35, 0, SAND_Y + 1.17, 0, 6);
  b.add(new THREE.CylinderGeometry(0.05, 1.45, 0.42, 8, 1, true), canopy, { y: 2.2 });
  b.cyl(M.pole, 0.06, 0.06, 0.08, 0, 2.44, 0, 6);
}

function lamp(b, u, v) {
  b.cyl('lampPole', 0.06, 0.08, 4.2, u, SAND_Y + 2.1, v, 8);
  b.box('lampPole', 0.08, 0.08, 0.7, u, 4.2, v - 0.3);
  b.box('lampHead', 0.42, 0.1, 0.32, u, 4.12, v - 0.62);
  addLamp(OX + u, OZ + v - 0.62, 4.12, 4.05, 9, 30);
  block(u - 0.15, u + 0.15, v - 0.15, v + 0.15);
}

function bench(b, u, v) {
  b.box('benchWood', 1.8, 0.06, 0.45, u, 0.46, v);
  b.box('benchWood', 1.8, 0.4, 0.05, u, 0.72, v + 0.22, 0, { rx: -0.12 });
  for (const s of [-0.75, 0.75]) b.box('lampPole', 0.06, 0.44, 0.4, u + s, 0.24, v);
  block(u - 0.95, u + 0.95, v - 0.28, v + 0.3);
}

function lifeguardTower(b, M, sign) {
  const { u, v } = GUARD;
  b.push(u, 0, v);
  for (const sx of [-0.8, 0.8]) for (const sz of [-0.8, 0.8]) b.box(M.white, 0.13, 2.35, 0.13, sx, SAND_Y + 1.17, sz);
  for (const sz of [-0.8, 0.8]) b.box(M.white, 1.6, 0.08, 0.08, 0, 1.0, sz, 0, { rz: 0.9 });
  b.box(M.wood, 2.0, 0.1, 2.0, 0, 2.35, 0);
  // panjara: orqa va yonlar
  b.box(M.red, 2.0, 0.75, 0.06, 0, 2.78, 0.97);
  for (const sx of [-0.97, 0.97]) b.box(M.red, 0.06, 0.75, 2.0, sx, 2.78, 0);
  b.box(M.white, 2.0, 0.08, 0.08, 0, 3.17, 0.97);
  // stul (o'rindiq tepasi 2.8)
  b.box(M.wood, 0.6, 0.06, 0.5, 0, 2.77, 0.15);
  b.box(M.wood, 0.6, 0.55, 0.05, 0, 3.05, 0.42, 0, { rx: -0.15 });
  for (const sx of [-0.25, 0.25]) for (const sz of [-0.05, 0.35]) b.box(M.white, 0.04, 0.37, 0.04, sx, 2.58, sz);
  // tom
  for (const sx of [-0.9, 0.9]) for (const sz of [-0.9, 0.9]) b.box(M.white, 0.06, 2.0, 0.06, sx, 3.4, sz);
  b.box(M.red, 2.5, 0.1, 2.5, 0, 4.42, 0);
  b.box(M.white, 2.55, 0.06, 2.55, 0, 4.34, 0);
  b.plane(sign, 1.9, 0.42, 0, 4.0, -0.93, { ry: Math.PI });
  // narvon (oldinda, suv tomonda)
  const lv0 = -2.0,
    lv1 = -0.95;
  const ang = Math.atan2(2.35, lv1 - lv0);
  const len = Math.hypot(2.35, lv1 - lv0);
  for (const sx of [-0.32, 0.32]) b.box(M.white, 0.07, 0.07, len, sx, SAND_Y + 1.17, (lv0 + lv1) / 2, 0, { rx: -ang });
  for (let k = 1; k < 7; k++) {
    const t = k / 7;
    b.box(M.wood, 0.64, 0.04, 0.1, 0, SAND_Y + 2.35 * t, lv0 + (lv1 - lv0) * t);
  }
  // qutqaruv halqasi
  b.add(new THREE.TorusGeometry(0.32, 0.08, 8, 20), M.red, { x: 0.88, y: 1.5, z: -0.86, ry: 0 });
  // bayroq
  b.cyl(M.pole, 0.03, 0.035, 5.6, -1.4, SAND_Y + 2.8, 0.9, 6);
  b.plane(M.flag, 1.0, 0.6, -0.9, 5.25, 0.9);
  b.pop();
  block(u - 1.05, u + 1.05, v - 2.15, v + 1.05);
  block(u - 1.5, u - 1.3, v + 0.8, v + 1.0);
}

function beachBar(b, M, signs) {
  const { u, v } = BAR;
  b.push(u, 0, v);
  b.box(M.woodDark, 9.6, 0.15, 6.4, 0, 0.075, 0);
  for (const sx of [-4.6, 4.6]) for (const sz of [-2.9, 2.9]) b.cyl(M.trunk, 0.12, 0.14, 2.9, sx, 1.45, sz, 8);
  // somon tom
  const roof = new THREE.CylinderGeometry(0.15, 6.9, 1.8, 4, 1).rotateY(Math.PI / 4).scale(1.0, 1, 0.68);
  b.add(roof, M.straw, { y: 2.9 + 0.9 });
  b.add(new THREE.CylinderGeometry(6.95, 6.95, 0.12, 4, 1).rotateY(Math.PI / 4).scale(1.0, 1, 0.68), M.straw, { y: 2.88 });
  // peshtaxta (suv tomonda) — mijozlar qumda, kursilarda o'tiradi
  b.box(M.wood, 7.2, 1.0, 0.55, 0, 0.65, -2.15);
  b.box(M.woodDark, 7.5, 0.07, 0.85, 0, 1.18, -2.2);
  for (let k = 0; k < 9; k++) b.box(M.trunk, 0.09, 0.95, 0.04, -3.4 + k * 0.85, 0.65, -2.45);
  // orqa javon va shishalar
  b.box(M.woodDark, 7.0, 1.9, 0.4, 0, 1.1, 2.75);
  b.box(M.wood, 7.0, 0.05, 0.42, 0, 1.45, 2.55);
  b.box(M.wood, 7.0, 0.05, 0.42, 0, 1.85, 2.55);
  const bottleM = [M.bottleG, M.bottleA, M.bottleC];
  for (const y of [1.48, 1.88])
    for (let k = 0; k < 16; k++) b.cyl(bottleM[k % 3], 0.04, 0.045, 0.28, -3.2 + k * 0.42, y + 0.14, 2.47, 8);
  // sovutgich va meva
  b.box(M.white, 1.1, 0.9, 0.6, 2.6, 0.6, 1.5);
  b.box(M.blue, 1.12, 0.06, 0.62, 2.6, 1.08, 1.5);
  for (let k = 0; k < 4; k++) b.sphere(M.melon, 0.17, -2.6 + k * 0.38, 1.38, -2.12, { seg: 10, segY: 8 });
  // yozuv tom chetida (old va orqa tomonda)
  b.plane(signs.bar, 3.8, 0.95, 0, 3.3, -3.4, { ry: Math.PI });
  b.plane(signs.bar, 3.8, 0.95, 0, 3.3, 3.4);
  // kursilar (qumda, peshtaxta oldida)
  for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
    b.cyl(M.woodDark, 0.21, 0.21, 0.06, sx, 0.78, -3.1, 12);
    b.cyl(M.pole, 0.03, 0.03, 0.75, sx, 0.4, -3.1, 6);
    b.cyl(M.pole, 0.2, 0.22, 0.03, sx, SAND_Y + 0.02, -3.1, 12);
    b.add(new THREE.TorusGeometry(0.15, 0.015, 4, 12), M.pole, { x: sx, y: 0.3, z: -3.1, rx: Math.PI / 2 });
  }
  // menyu taxtasi
  b.box(M.woodDark, 0.08, 1.2, 0.08, 5.6, SAND_Y + 0.6, -2.6);
  b.plane(signs.menu, 0.9, 1.15, 5.6, 1.55, -2.65, { ry: Math.PI });
  b.plane(signs.menu, 0.9, 1.15, 5.6, 1.55, -2.55);
  b.pop();
  // to'siqlar: peshtaxta va bar ichi (o'yinchi barmen yoniga o'tmaydi), ustunlar, kursilar
  block(u - 4.8, u + 4.8, v - 2.45, v + 3.2);
  for (const sx of [-2.4, -0.8, 0.8, 2.4]) block(u + sx - 0.2, u + sx + 0.2, v - 3.3, v - 2.9);
  block(u + 5.5, u + 5.7, v - 2.75, v - 2.45);
}

function iceCreamCart(b, M, sign, canopy) {
  const { u, v } = CART;
  b.push(u, 0, v, 0.2);
  b.box(M.white, 1.8, 0.85, 0.9, 0, 0.75, 0);
  b.box(M.pink, 1.82, 0.22, 0.92, 0, 0.42, 0);
  b.box(M.pole, 1.6, 0.04, 0.7, 0, 1.2, 0);
  for (const sx of [-0.55, 0.55])
    for (const sz of [-0.48, 0.48]) b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16), M.tire, { x: sx, y: 0.33, z: sz, rx: Math.PI / 2 });
  b.box(M.pole, 0.04, 0.04, 0.5, -1.05, 0.95, 0, 0, { rz: 0.3 });
  b.plane(sign, 1.6, 0.4, 0, 0.78, -0.46, { ry: Math.PI });
  b.plane(sign, 1.6, 0.4, 0, 0.78, 0.46);
  b.cyl(M.pole, 0.025, 0.025, 1.7, 0.7, 1.95, 0, 6);
  b.add(new THREE.CylinderGeometry(0.05, 1.15, 0.35, 8, 1, true), canopy, { x: 0.7, y: 2.75 });
  b.pop();
  block(u - 1.15, u + 1.15, v - 0.75, v + 0.75);
}

function cabinsAndShowers(b, M) {
  const { u, v } = CABINS;
  const cols = [M.blue, M.yellow, M.teal, M.red];
  for (let i = 0; i < 4; i++) {
    const cu = u + i * 1.75;
    b.box(cols[i], 1.4, 2.2, 0.06, cu, SAND_Y + 1.1, v + 0.67);
    for (const s of [-0.67, 0.67]) b.box(cols[i], 0.06, 2.2, 1.4, cu + s, SAND_Y + 1.1, v);
    b.box(M.white, 1.42, 1.85, 0.05, cu, SAND_Y + 1.1, v - 0.67);
    b.box(M.white, 1.6, 0.08, 1.6, cu, SAND_Y + 2.26, v);
    b.box(M.wood, 1.3, 0.04, 1.3, cu, SAND_Y + 0.05, v);
    block(cu - 0.72, cu + 0.72, v - 0.72, v + 0.72);
  }
  for (const su of [u + 9, u + 12]) {
    b.box(M.wood, 1.2, 0.06, 1.2, su, SAND_Y + 0.03, v);
    b.cyl(M.pole, 0.035, 0.035, 2.3, su, SAND_Y + 1.15, v + 0.45, 8);
    b.box(M.pole, 0.05, 0.05, 0.45, su, 2.28, v + 0.25);
    b.cyl(M.pole, 0.1, 0.06, 0.06, su, 2.24, v + 0.05, 10);
    block(su - 0.1, su + 0.1, v + 0.35, v + 0.55);
  }
}

function volleyCourt(b, M, net) {
  const { u, v } = VB;
  const hu = 8,
    hv = 4;
  for (const [w, d, x, z] of [
    [hu * 2, 0.06, 0, -hv],
    [hu * 2, 0.06, 0, hv],
    [0.06, hv * 2, -hu, 0],
    [0.06, hv * 2, hu, 0],
  ])
    b.box(M.rope, w, 0.02, d, u + x, SAND_Y + 0.01, v + z);
  for (const s of [-1, 1]) {
    b.cyl(M.pole, 0.05, 0.05, 2.6, u, SAND_Y + 1.3, v + s * 4.75, 8);
    block(u - 0.1, u + 0.1, v + s * 4.75 - 0.1, v + s * 4.75 + 0.1);
  }
  b.plane(net, 9.5, 1.0, u, 1.95, v, { ry: Math.PI / 2 });
  block(u - 0.04, u + 0.04, v - 4.75, v + 4.75);
}

function pier(b, M) {
  const len = PV2 - PV1;
  b.box(M.wood, PIER.w, 0.12, len, PU, PIER.y - 0.06, (PV1 + PV2) / 2);
  for (let k = 0; k < Math.floor(len / 0.5); k++) b.box(M.woodDark, PIER.w, 0.01, 0.025, PU, PIER.y + 0.002, PV1 + 0.25 + k * 0.5);
  b.box(M.wood, PIER.w, 0.17, 0.8, PU, 0.085, PV2 + 0.4); // qumga tushadigan zinapoya
  for (let v = PV1 + 0.3; v < PV2 - 1; v += 3)
    for (const s of [-1, 1]) b.cyl(M.trunk, 0.11, 0.12, 2.3, PU + s * (PIER.w / 2 - 0.05), PIER.y - 1.27, v, 8);
  // panjara (qirg'oqdan 1 m keyin boshlanadi)
  const r1 = PV1,
    r2 = -1;
  for (const s of [-1, 1]) {
    const x = PU + s * (PIER.w / 2 - 0.05);
    for (let v = r1 + 0.1; v <= r2; v += 3) b.box(M.woodDark, 0.09, 1.0, 0.09, x, PIER.y + 0.5, v);
    b.box(M.wood, 0.08, 0.07, r2 - r1, x, PIER.y + 1.0, (r1 + r2) / 2);
    b.box(M.wood, 0.05, 0.05, r2 - r1, x, PIER.y + 0.55, (r1 + r2) / 2);
    block(x - 0.15, x + 0.15, r1, r2);
  }
  b.box(M.wood, PIER.w, 0.07, 0.08, PU, PIER.y + 1.0, PV1 + 0.05);
  for (const s of [-1, 1]) {
    b.cyl('lampPole', 0.05, 0.06, 3.2, PU + s * 1.3, PIER.y + 1.6, PV1 + 1.2, 8);
    b.sphere('lampHead', 0.2, PU + s * 1.3, PIER.y + 3.3, PV1 + 1.2, { seg: 12, segY: 8 });
  }
  // suvga tushadigan narvon
  for (const s of [-0.25, 0.25]) b.box(M.pole, 0.04, 1.2, 0.04, PU + 1.2 + s, PIER.y - 0.5, PV1 - 0.05);
  // suzish hududi chegarasi: qalqovuchlar
  for (let u = -LEN + 14, k = 0; u < -8; u += 5, k++) b.sphere(k % 2 ? M.white : M.red, 0.22, u, -0.5, -52, { seg: 10, segY: 6 });
}

function sandCastle(b, M) {
  const { u, v } = CASTLE;
  b.cyl(M.sandWet, 0.65, 0.75, 0.28, u, SAND_Y + 0.14, v, 16);
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
    b.cyl(M.sandWet, 0.14, 0.16, 0.42, u + x, SAND_Y + 0.49, v + z, 10);
    b.add(new THREE.ConeGeometry(0.15, 0.16, 10), M.sandWet, { x: u + x, y: SAND_Y + 0.78, z: v + z });
  }
  b.cyl(M.sandWet, 0.24, 0.28, 0.6, u, SAND_Y + 0.58, v, 12);
  b.add(new THREE.ConeGeometry(0.26, 0.3, 12), M.sandWet, { x: u, y: SAND_Y + 1.03, z: v });
  b.cyl(M.red, 0.13, 0.1, 0.22, u + 1.0, SAND_Y + 0.11, v + 0.3, 12);
  b.box(M.yellow, 0.1, 0.02, 0.45, u + 1.15, SAND_Y + 0.02, v - 0.25, 0.6);
  block(u - 0.8, u + 0.8, v - 0.8, v + 0.8);
}

/** Qayiq (alohida obyekt — suvda chayqaladi) */
function rowboat(color, wood) {
  const g = new THREE.Group();
  const hullM = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hullM);
  hull.scale.set(0.72, 0.42, 1.9);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 6, 36), wood);
  rim.scale.set(0.72, 1.9, 1);
  rim.rotation.x = Math.PI / 2;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 24), wood);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(0.6, 1.6, 1);
  floor.position.y = -0.26;
  g.add(hull, rim, floor);
  for (const z of [-0.55, 0.6]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.26), wood);
    seat.position.set(0, -0.08, z);
    g.add(seat);
  }
  for (const s of [-1, 1]) {
    const oar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 2.1), wood);
    oar.position.set(s * 0.28, -0.2, 0.05);
    oar.rotation.y = s * 0.08;
    g.add(oar);
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ─────────────────────────── plyaj ───────────────────────────
export class Beach {
  constructor() {
    const b = new Builder();
    const r = rng(9091);
    BEACH_BOXES.length = 0;
    const M = {
      sand: matVariant('sand', 0xecd29c),
      sandWet: matVariant('sand', 0xc9b48a),
      wood: matVariant('deckWood', 0xa98059),
      woodDark: matVariant('deckWood', 0x7a5a3c),
      white: matVariant('trimWhite', 0xf4f2ec),
      frame: matVariant('trimWhite', 0xf7f6f2, { roughness: 0.35 }),
      red: matVariant('trimWhite', 0xd23a2e),
      blue: matVariant('trimWhite', 0x2f7fc8),
      yellow: matVariant('trimWhite', 0xf2c43a),
      teal: matVariant('trimWhite', 0x1fa38a),
      pink: matVariant('trimWhite', 0xf28db2),
      rope: matVariant('trimWhite', 0x2a5fb0),
      bin: matVariant('trimWhite', 0x2f6b3f, { roughness: 0.6 }),
      tire: matVariant('trimWhite', 0x1d1d1f, { roughness: 0.9 }),
      pole: matVariant('trimWhite', 0xdfe2e5, { roughness: 0.3, metalness: 0.6 }),
      trunk: matVariant('trunk', 0x8a6d4e),
      trunkDark: matVariant('trunk', 0x5f4a35),
      coco: matVariant('trunk', 0x5a3e24),
      frond: new THREE.MeshStandardMaterial({ color: 0x4d7d2e, roughness: 0.85, side: THREE.DoubleSide }),
      straw: matVariant('sand', 0xb48f55),
      flag: matVariant('trimWhite', 0xe0362a, { side: THREE.DoubleSide }),
      melon: matVariant('trimWhite', 0x3f7d2a, { roughness: 0.5 }),
      bottleG: matVariant('trimWhite', 0x2f6b3a, { roughness: 0.15 }),
      bottleA: matVariant('trimWhite', 0x8a4b17, { roughness: 0.15 }),
      bottleC: matVariant('trimWhite', 0xd9e6ea, { roughness: 0.1 }),
      cushion: [0x2a7fd4, 0xf3efe6, 0x1fa38a, 0xe9734a].map((c) => matVariant('trimWhite', c, { roughness: 0.95 })),
    };
    this.M = M;
    this.signs = {
      beach: canvasMat(1024, 256, beachBoard, { emissive: 0.35 }),
      bar: canvasMat(1024, 256, barBoard, { emissive: 0.4 }),
      menu: canvasMat(256, 320, menuBoard, { emissive: 0.2 }),
      cart: canvasMat(512, 128, (g, w, h) => plainBoard(g, w, h, 'MUZQAYMOQ', '#e85d8f'), { emissive: 0.3 }),
      guard: canvasMat(512, 112, (g, w, h) => plainBoard(g, w, h, 'QUTQARUVCHI', '#c62828'), { emissive: 0.3 }),
    };
    const net = canvasMat(512, 48, netTexture, { side: THREE.DoubleSide, alpha: true });
    const canopies = [
      stripes(['#e94b3c', '#f7f3ea'], 8),
      stripes(['#2a7fd4', '#f7f3ea'], 8),
      stripes(['#f2c230', '#f7f3ea'], 8),
      stripes(['#1fa38a', '#f7f3ea'], 8),
    ];
    const towelMats = [
      stripes(['#e94b3c', '#ffffff', '#2a7fd4'], 9, true),
      stripes(['#f2c230', '#1fa38a'], 8, true),
      stripes(['#9b59b6', '#f7f3ea'], 10, true),
      stripes(['#ff8c42', '#ffffff', '#ff8c42', '#2b2b2b'], 8, true),
    ];

    b.push(OX, 0, OZ);
    // ── qum va yog'och yo'lak ──
    b.flat(M.sand, LEN, DEPTH + 0.5, -LEN / 2, SAND_Y, DEPTH / 2 + 0.25);
    // yo'lak ko'prikdan keladigan asfalt yo'lgacha (u = +11) davom etadi
    b.box(M.wood, LEN + 11, 0.08, 3, -LEN / 2 + 5.5, SAND_Y + 0.02, WALK_V + 1.5);
    for (let u = -LEN; u < 11; u += 0.6) b.box(M.woodDark, 0.025, 0.01, 3, u, SAND_Y + 0.065, WALK_V + 1.5);
    // qishloq ko'chasiga olib chiquvchi yo'lakchalar va suv tomonga taxta yo'lakchalar
    for (const u of [-89, -229]) b.box(M.wood, 2.4, 0.08, 18.5, u, 0.06, WALK_V + 3 + 9.25);
    for (const u of [-130, -275, -15]) b.box(M.wood, 1.6, 0.05, 8, u, SAND_Y + 0.02, WALK_V - 4);
    // chiroqlar, palmalar, o'rindiqlar, axlat qutilari
    for (let u = -LEN + 6; u < 6; u += 24) lamp(b, u, WALK_V + 3.6);
    for (let u = -LEN + 18; u < -6; u += 24) {
      palm(b, M, u + (r() - 0.5) * 3, 35.2 + (r() - 0.5) * 1.5, 7 + r() * 2.5, 1.2 + r() * 1.6, Math.PI + (r() - 0.5) * 1.4, r() * 6);
      if (r() < 0.55) palm(b, M, u + 4 + r() * 2, 33 + r() * 1.5, 5.5 + r() * 2, 1.8 + r() * 1.5, Math.PI + (r() - 0.5) * 2, r() * 6);
    }
    for (const [u, v] of [[-45, 31], [-25, 33], [-160, 30], [-205, 30.5], [-255, 31], [-112, 14], [-185, 9]])
      palm(b, M, u, v, 6.5 + r() * 2.5, 1.5 + r() * 1.6, r() * 6.28, r() * 6);
    for (let u = -LEN + 30; u < -10; u += 48) bench(b, u, WALK_V + 4.3);
    for (let u = -LEN + 42; u < -10; u += 48) {
      b.cyl(M.bin, 0.28, 0.25, 0.85, u, SAND_Y + 0.43, WALK_V - 1.2, 12);
      b.cyl(M.white, 0.3, 0.3, 0.05, u, SAND_Y + 0.88, WALK_V - 1.2, 12);
      block(u - 0.3, u + 0.3, WALK_V - 1.5, WALK_V - 0.9);
    }
    // ── kirish ravog'i va katta yozuv ──
    for (const v of [WALK_V - 0.4, WALK_V + 3.4]) {
      b.box(M.white, 0.3, 4.6, 0.3, -4, SAND_Y + 2.3, v);
      block(-4.2, -3.8, v - 0.2, v + 0.2);
    }
    b.box(M.white, 0.4, 0.3, 4.4, -4, 4.55, WALK_V + 1.5);
    b.box(M.white, 0.34, 1.12, 4.3, -4, 3.75, WALK_V + 1.5);
    b.plane(this.signs.beach, 4.2, 1.05, -3.82, 3.75, WALK_V + 1.5, { ry: Math.PI / 2 });
    b.plane(this.signs.beach, 4.2, 1.05, -4.18, 3.75, WALK_V + 1.5, { ry: -Math.PI / 2 });
    for (const s of [-1, 1]) b.box(M.white, 0.14, 3.2, 0.14, -12 + s * 2.6, SAND_Y + 1.6, DEPTH - 0.4);
    b.box(M.white, 5.7, 1.5, 0.08, -12, 3.55, DEPTH - 0.4);
    b.plane(this.signs.beach, 5.4, 1.35, -12, 3.55, DEPTH - 0.45, { ry: Math.PI });
    b.plane(this.signs.beach, 5.4, 1.35, -12, 3.55, DEPTH - 0.35);
    block(-14.8, -9.2, DEPTH - 0.6, DEPTH - 0.2);

    // ── shezlong va soyabonlar ──
    this.beds = [];
    let gi = 0;
    for (const v of ROWS)
      for (let u = -LEN + 10; u < -44; u += 7.5) {
        if (kept(u, v, 2.2) || r() < 0.1) continue;
        const cush = M.cushion[gi % M.cushion.length];
        b.push(u, 0, v + 0.15);
        umbrella(b, M, canopies[gi % canopies.length]);
        b.pop();
        block(u - 0.07, u + 0.07, v + 0.08, v + 0.22);
        for (const s of [-1, 1]) {
          const bu = u + s * 0.95;
          b.push(bu, 0, v);
          sunbed(b, M, cush);
          b.pop();
          block(bu - 0.36, bu + 0.36, v - 0.92, v + 0.86);
          this.beds.push({ u: bu, v, x: OX + bu, z: OZ + v, taken: null });
        }
        // soyabon yonida kichik stolcha (ba'zilarida)
        if (r() < 0.45) {
          b.cyl(M.white, 0.22, 0.22, 0.03, u, 0.45, v - 0.55, 12);
          b.cyl(M.pole, 0.02, 0.02, 0.42, u, 0.24, v - 0.55, 6);
          if (r() < 0.6) b.cyl(M.bottleC, 0.035, 0.04, 0.2, u + 0.06, 0.56, v - 0.5, 8);
        }
        gi++;
      }
    // ── sochiqlar (suvga yaqin) ──
    this.towels = [];
    for (let tries = 0; tries < 400 && this.towels.length < 14; tries++) {
      const u = -LEN + 14 + r() * (LEN - 50),
        v = 6.2 + r() * 2.8;
      if (kept(u, v, 1.5) || this.towels.some((t) => Math.hypot(t.u - u, t.v - v) < 3.5)) continue;
      const ry = (r() - 0.5) * 0.5;
      b.plane(towelMats[this.towels.length % towelMats.length], 0.95, 1.85, u, SAND_Y + 0.008, v, { rx: -Math.PI / 2, rz: ry });
      this.towels.push({ u, v, ry });
    }
    b.sphere(canopies[0], 0.22, -80, SAND_Y + 0.22, 7.2, { seg: 16, segY: 10 });

    lifeguardTower(b, M, this.signs.guard);
    beachBar(b, M, this.signs);
    iceCreamCart(b, M, this.signs.cart, canopies[2]);
    cabinsAndShowers(b, M);
    volleyCourt(b, M, net);
    pier(b, M);
    sandCastle(b, M);
    b.pop();

    this.group = b.build({ name: 'beach' });
    this.group.traverse((o) => {
      if (o.isMesh && (o.material === M.sand || o.material === M.wood)) o.castShadow = false;
    });
    // ── harakatlanadigan qismlar: qayiqlar, voleybol to'pi, odamlar ──
    this.dyn = new THREE.Group();
    this.dyn.position.set(OX, 0, OZ);
    this.group.add(this.dyn);
    const wood = new THREE.MeshStandardMaterial({ color: 0x9c7450, roughness: 0.7 });
    this.boats = [
      { u: PU - 3.0, v: PV1 + 8, ry: 0.12, c: 0xf2f0ea },
      { u: PU + 3.0, v: PV1 + 14, ry: -0.08, c: 0x2f7fc8 },
      { u: PU + 15, v: -22, ry: 0.9, c: 0xd23a2e },
    ].map((p, i) => {
      const g = rowboat(p.c, wood);
      g.position.set(p.u, -0.3, p.v);
      g.rotation.y = p.ry;
      this.dyn.add(g);
      return { g, ph: i * 1.7 };
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf6e7a8, roughness: 0.5 }));
    this.ball.castShadow = true;
    this.ball.visible = false;
    this.dyn.add(this.ball);

    this.boxes = BEACH_BOXES;
    this.npcs = [];
    this.solid = []; // o'yinchi orasidan o'tib keta olmaydigan odamlar
    this.time = 0;
    this.r = rng(5150);
  }

  // ─────────── odamlar ───────────
  _mk(people, i, pose = null) {
    const n = people.types.length;
    const av = makePlayerAvatar(people, i % n);
    if (!av) return null;
    av.obj.visible = true;
    av.walk.setEffectiveWeight(0);
    av.idle?.setEffectiveWeight(1);
    if (av.idle) av.idle.time = this.r() * av.idle.getClip().duration;
    av.bones = new Map();
    av.obj.traverse((o) => av.bones.set(o.name, o));
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    av.obj.position.set(0, -HIP, 0);
    pivot.add(av.obj);
    this.dyn.add(pivot);
    if (pose) this._pose(av, pose);
    av.mixer.update(0);
    return { av, pivot, u: 0, v: 0, y: HIP, yaw: 0, tilt: 0, speed: 0, acc: this.r() * 0.2 };
  }
  _pose(av, name, w = 1) {
    av.sit = POSES[name].map(([n, a]) => [av.bones.get(n), a]).filter(([bn]) => bn);
    av.sitW = w;
  }

  spawn(people) {
    if (this.spawned || !people?.ready || !people.types.length) return;
    this.spawned = true;
    const r = rng(2468);
    let ti = 0;
    const add = (s, kind, solid = true) => {
      if (!s) return null;
      s.kind = kind;
      this.npcs.push(s);
      if (solid) this.solid.push(s);
      return s;
    };
    // shezlonglarda yotganlar
    const free = [...this.beds];
    for (let k = 0; k < 8 && free.length; k++) {
      const bed = free.splice(Math.floor(r() * free.length), 1)[0];
      const s = add(this._mk(people, ti++, 'lie'), 'lie', false);
      if (!s) break;
      bed.taken = 'npc';
      Object.assign(s, { u: bed.u, v: bed.v + 0.2, y: 0.495, yaw: Math.PI, tilt: LIE_TILT });
    }
    // sochiqda o'tirganlar
    for (const t of this.towels.slice(0, 4)) {
      const s = add(this._mk(people, ti++, 'towel'), 'towel');
      if (s) Object.assign(s, { u: t.u, v: t.v + 0.35, y: 0.105, yaw: Math.PI + t.ry * 0.8, tilt: 0.15 });
    }
    // suv bo'yida turib suhbatlashayotganlar (oyog'i suvda)
    for (const [u, v, yaw] of [
      [-171, -9.6, Math.PI / 2 + 0.3],
      [-169.5, -9.4, -Math.PI / 2 - 0.2],
      [-63, -10.4, Math.PI],
    ]) {
      const s = add(this._mk(people, ti++), 'stand');
      if (s) Object.assign(s, { u, v, y: shoreY(OZ + v) + HIP, yaw });
    }
    // cho'milayotganlar (chuqurroqda, boshi va yelkasi suvdan chiqib turadi)
    for (const [cu, cv, R] of [
      [-205, -24, 4],
      [-148, -29, 5],
      [-70, -21, 3.5],
      [-262, -27, 4.5],
      [-120, -19, 3],
    ]) {
      const s = add(this._mk(people, ti++, 'swim'), 'swim', false);
      if (s) Object.assign(s, { cu, cv, R, a: r() * 6.28, w: (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.08), ph: r() * 6, tilt: 0.35, speed: 0.55 });
    }
    // sohil bo'ylab sayr qilayotganlar (ho'l qum ustida)
    for (const [a, bnd, u] of [
      [-300, -106, -240],
      [-300, -106, -150],
      [-94, -48, -70],
    ]) {
      const s = add(this._mk(people, ti++), 'stroll');
      if (s) Object.assign(s, { a, b: bnd, u, v: -2.6, dir: r() < 0.5 ? -1 : 1, pace: 0.85 + r() * 0.35, pause: 0 });
    }
    // qutqaruvchi minorada
    {
      const s = add(this._mk(people, 3, 'seat'), 'guard', false);
      if (s) {
        Object.assign(s, { u: GUARD.u, v: GUARD.v + 0.1, y: 2.865, yaw: Math.PI, tilt: 0, scan: 0 });
        this._shirt(s.av, 0xd23a2e);
      }
    }
    // barmen va bar mijozlari
    {
      const s = add(this._mk(people, 8), 'bar');
      if (s) {
        Object.assign(s, { u: BAR.u, v: BAR.v - 1.0, y: 0.15 + HIP, yaw: Math.PI, tz: BAR.u, timer: 3 });
        this._shirt(s.av, 0xf2f0ea);
      }
      for (const sx of [-2.4, 0.8]) {
        const c = add(this._mk(people, ti++, 'seat'), 'stool');
        if (c) Object.assign(c, { u: BAR.u + sx, v: BAR.v - 3.15, y: 0.875, yaw: 0 });
      }
    }
    // voleybolchilar: ikki jamoa, to'r ikki tomonida
    this.volley = [];
    for (const [du, dv, team] of [
      [-4.5, -1.8, 0],
      [-3.0, 2.0, 0],
      [4.2, 1.9, 1],
      [3.0, -2.1, 1],
    ]) {
      const s = add(this._mk(people, ti++), 'volley');
      if (!s) continue;
      Object.assign(s, { u: VB.u + du, v: VB.v + dv, hu: VB.u + du, hv: VB.v + dv, y: SAND_Y + HIP, team, yaw: team ? -Math.PI / 2 : Math.PI / 2, hitW: 0, goal: null });
      this._pose(s.av, 'hit', 0);
      this.volley.push(s);
    }
    if (this.volley.length >= 2) this._serve(this.volley[0], this.volley.find((p) => p.team !== this.volley[0].team) || this.volley[1]);
    for (const s of this.npcs) this._place(s);
  }

  /** Ish kiyimi (qutqaruvchi — qizil, barmen — oq): ko'krakka rangli parcha */
  _shirt(av, color) {
    const bone = findBone(av, /Spine2$/) || findBone(av, /Spine1$/);
    if (!bone) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.32), new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
    attachTo(av, bone, m, new THREE.Vector3(0, -0.02, 0.15));
  }

  _place(s) {
    s.pivot.position.set(s.u, s.y, s.v);
    s.pivot.rotation.set(-s.tilt, s.yaw, 0, 'YXZ');
  }

  // ─────────── voleybol ───────────
  _serve(from, to) {
    const r = this.r;
    const sameTeam = from.team === to.team;
    const side = to.team ? 1 : -1;
    const gu = VB.u + side * (1.6 + r() * 5.2),
      gv = VB.v + (r() - 0.5) * 6.6;
    to.goal = { u: gu, v: gv };
    from.hitW = 1;
    this.flight = {
      a: new THREE.Vector3(from.u, 2.25, from.v),
      c: new THREE.Vector3(gu, 2.2, gv),
      t: 0,
      T: sameTeam ? 1.1 : 1.45 + r() * 0.35,
      H: sameTeam ? 2.2 : 3.6 + r() * 1.5,
      from,
      to,
      passes: sameTeam ? (this.flight?.passes || 0) + 1 : 0,
    };
    this.ball.visible = true;
  }

  _updateVolley(dt) {
    const f = this.flight;
    if (!f) return;
    f.t += dt;
    const k = Math.min(1, f.t / f.T);
    this.ball.position.set(f.a.x + (f.c.x - f.a.x) * k, f.a.y + (f.c.y - f.a.y) * k + 4 * f.H * k * (1 - k), f.a.z + (f.c.z - f.a.z) * k);
    for (const p of this.volley) {
      const target = p.goal || { u: p.hu, v: p.hv }; // qabul qiluvchi — to'p tushadigan joyga, qolganlar — o'z joyiga
      const dx = target.u - p.u,
        dz = target.v - p.v;
      const d = Math.hypot(dx, dz);
      const left = Math.max(0.15, f.T - f.t);
      const want = p === f.to ? Math.min(3.2, d / left) : Math.min(0.9, d);
      p.speed += (want - p.speed) * Math.min(1, dt * 6);
      if (d > 0.03) {
        const step = Math.min(d, p.speed * dt);
        p.u += (dx / d) * step;
        p.v += (dz / d) * step;
      } else p.speed = 0;
      // to'pga qarab turadi
      const by = Math.atan2(this.ball.position.x - p.u, this.ball.position.z - p.v);
      p.yaw += angDiff(by, p.yaw) * Math.min(1, dt * 6);
      p.hitW = Math.max(0, p.hitW - dt * 2.2);
      p.av.sitW = Math.sin(Math.min(1, p.hitW) * Math.PI * 0.5);
      p.y = SAND_Y + HIP + Math.max(0, Math.sin(p.hitW * Math.PI)) * 0.22;
    }
    if (k >= 1) {
      const hitter = f.to;
      hitter.goal = null; // urgandan keyin o'z joyiga qaytadi
      const mates = this.volley.filter((p) => p.team === hitter.team && p !== hitter);
      const rivals = this.volley.filter((p) => p.team !== hitter.team);
      const pass = mates.length && f.passes < 1 && this.r() < 0.45;
      const next = pass ? mates[0] : rivals[Math.floor(this.r() * rivals.length)];
      if (next) this._serve(hitter, next);
    }
  }

  // ─────────── o'yinchi bilan aloqa ───────────
  inside(x, z) {
    if (x < BEACH.x1 || x > BEACH.x2 || z > BEACH.z2) return false;
    if (z > FAR_SHORE - SWIM - 1) return true; // qalqovuchlargacha — suzish hududi
    return Math.abs(x - PIER.x) < PIER.w && z > PIER.z1;
  }
  zoneName(x, z) {
    const u = x - OX,
      v = z - OZ;
    if (Math.abs(x - PIER.x) < PIER.w / 2 + 0.2 && z < PIER.z2 && z > PIER.z1) return 'Sohil plyaji · Pirs';
    if (v < 0) return 'Sohil plyaji · Suvda 🌊';
    if (Math.abs(u - BAR.u) < 6 && v > BAR.v - 5 && v < BAR.v + 4) return 'Sohil plyaji · Plyaj bar';
    if (Math.abs(u - VB.u) < 9 && Math.abs(v - VB.v) < 5) return 'Sohil plyaji · Voleybol maydoni';
    return 'Sohil plyaji';
  }
  /** Eng yaqin bo'sh shezlong (o'yinchi yotishi uchun) */
  nearBed(pos) {
    if (!pos || !this.inside(pos.x, pos.z)) return null;
    let best = null,
      bd = 1.6;
    for (const bed of this.beds) {
      if (bed.taken) continue;
      const d = Math.hypot(pos.x - bed.x, pos.z - (bed.z - 0.1));
      if (d < bd) {
        bd = d;
        best = bed;
      }
    }
    return best;
  }
  /** Shezlongda yotgandagi ko'z (kamera) nuqtasi */
  bedEye(bed) {
    return new THREE.Vector3(bed.x, 1.0, bed.z + 0.8);
  }
  prompt(pos) {
    return this.nearBed(pos) ? 'E — shezlongda yotib dam olish 🌴' : null;
  }
  /** O'yinchi (x0,z0) dan (x,z) ga o'tsa, odamga urilib qoladimi */
  hit(x, z, x0, z0, r = 0.5) {
    if (!this.solid.length || !this.inside(x, z)) return false;
    for (const s of this.solid) {
      const sx = OX + s.u,
        sz = OZ + s.v;
      const d = Math.hypot(x - sx, z - sz);
      if (d < r && d < Math.hypot(x0 - sx, z0 - sz)) return true;
    }
    return false;
  }

  update(dt, cam, player, night = 0) {
    this.time += dt;
    const t = this.time;
    this.signs.beach.emissiveIntensity = 0.35 + night * 1.3;
    this.signs.bar.emissiveIntensity = 0.4 + night * 1.5;
    this.signs.cart.emissiveIntensity = this.signs.guard.emissiveIntensity = 0.3 + night * 0.8;
    // kameradan plyajgacha masofa (plyaj uzun — eng yaqin nuqtasigacha)
    let dist = 0;
    if (cam) {
      const cx = Math.min(BEACH.x2, Math.max(BEACH.x1, cam.x)),
        cz = Math.min(BEACH.z2, Math.max(PIER.z1, cam.z));
      dist = Math.hypot(cam.x - cx, cam.z - cz, Math.max(0, cam.y - 20));
    }
    const vis = dist < 240;
    this.dyn.visible = vis;
    if (!vis) return;
    for (const [i, bt] of this.boats.entries()) {
      bt.g.position.y = -0.2 + Math.sin(t * 1.1 + bt.ph) * 0.035;
      bt.g.rotation.z = Math.sin(t * 0.9 + bt.ph + i) * 0.03;
      bt.g.rotation.x = Math.sin(t * 0.7 + bt.ph) * 0.02;
    }
    if (dist > 150) {
      for (const s of this.npcs) s.av.obj.visible = false; // bir necha piksel — chizilmaydi
      return;
    }
    const near = dist < 70;
    const pu = player ? player.x - OX : 1e9,
      pv = player ? player.z - OZ : 1e9;
    if (!this.volleyOff) this._updateVolley(dt); // o'yinchi voleybol o'ynayotganda maydon unga bo'shatiladi
    this.ball.visible = !this.volleyOff && !!this.flight;
    for (const s of this.npcs) {
      switch (s.kind) {
        case 'swim': {
          s.a += s.w * dt;
          s.u = s.cu + Math.cos(s.a) * s.R;
          s.v = s.cv + Math.sin(s.a) * s.R;
          s.yaw = Math.atan2(-Math.sin(s.a) * Math.sign(s.w), Math.cos(s.a) * Math.sign(s.w));
          s.y = -0.88 + Math.sin(t * 1.7 + s.ph) * 0.05; // yelkasi suvdan chiqib turadi
          break;
        }
        case 'stroll': {
          if (s.pause > 0) {
            s.pause -= dt;
            s.speed = Math.max(0, s.speed - dt * 3);
            s.yaw += angDiff(Math.PI, s.yaw) * Math.min(1, dt * 2); // suvga qarab turadi
            if (s.pause <= 0) s.dir = -s.dir;
            break;
          }
          const ahead = (pu - s.u) * s.dir > 0 && Math.hypot(pu - s.u, pv - s.v) < 1.1;
          s.speed += ((ahead ? 0 : s.pace) - s.speed) * Math.min(1, dt * 3);
          s.u += s.dir * s.speed * dt;
          s.yaw += angDiff(s.dir > 0 ? Math.PI / 2 : -Math.PI / 2, s.yaw) * Math.min(1, dt * 5);
          if ((s.dir > 0 && s.u > s.b) || (s.dir < 0 && s.u < s.a)) s.pause = 2 + this.r() * 3;
          s.y = shoreY(OZ + s.v) + HIP;
          break;
        }
        case 'guard': {
          s.scan += dt * 0.35;
          s.yaw = Math.PI + Math.sin(s.scan) * 0.55;
          break;
        }
        case 'bar': {
          s.timer -= dt;
          if (s.timer <= 0) {
            s.timer = 3 + this.r() * 5;
            s.tz = BAR.u + (this.r() - 0.5) * 5;
          }
          const d = s.tz - s.u;
          s.speed = Math.abs(d) > 0.05 ? Math.min(0.8, Math.abs(d)) : 0;
          s.u += Math.sign(d) * Math.min(Math.abs(d), s.speed * dt);
          s.yaw += angDiff(s.speed > 0.05 ? (d > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI, s.yaw) * Math.min(1, dt * 5);
          break;
        }
        default:
          break;
      }
      this._place(s);
      const was = s.av.obj.visible;
      if (s.kind === 'volley' && this.volleyOff) {
        s.av.obj.visible = false;
        continue;
      }
      if (!(s.av.obj.visible = this.view.person(OX + s.u, s.y, OZ + s.v, 130))) continue;
      s.acc += dt;
      if (!was || near || s.acc > 0.12) {
        poseAvatar(s.av, s.acc, s.speed || 0);
        s.acc = 0;
      }
    }
  }
}
