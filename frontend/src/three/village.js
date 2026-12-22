// Qishloqning jamoat joylari: bozor (rastalar, sotuvchilar), charxpalakli maydon va arg'imchoq, maktab va bolalar maydonchasi,
// mini futbol maydoni (bolalar o'ynaydi) va otda sayr (otxona yonidan). layout.js → VILLAGE_PUBLIC.
// O'yinchi: bozorda meva tatib ko'radi, arg'imchoqda uchadi, otga minib qishloq va tepaliklar bo'ylab chopadi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';
import { mat, matVariant } from './materials.js';
import { PASTURES, VILLAGE_PUBLIC, groundY } from './layout.js';
import { addLamp } from './city.js';
import { COUNTRY_BOXES } from './countryside.js';
import { rng } from './textures.js';
import { windowPane } from './facade.js';
import { makePlayerAvatar } from './carDoor.js';
import { poseAvatar, rigAvatar } from './avatarPose.js';
import { dress } from './outfit.js';
import { makeFootballer } from './football/kit.js';
import { advance, pose } from './football/pose.js';

const at = (type) => VILLAGE_PUBLIC.find((p) => p.type === type);
const BZ = at('bazaar'),
  SQ = at('square'),
  SC = at('school'),
  PT = at('pitch');
const Y = 0.03;
const block = (P, x1, x2, z1, z2) => COUNTRY_BOXES.push({ x1: P.x + x1, x2: P.x + x2, z1: P.z + z1, z2: P.z + z2 });
const { clamp, lerp } = THREE.MathUtils;
const AX = new THREE.Vector3(0, 0, 1),
  AY = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(),
  _v = new THREE.Vector3();
const FONT = '"Exo 2", Manrope, Arial, sans-serif';

function boardMat(text, bg, fg = '#fff3d6', w = 1024, h = 180) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9b77a';
  g.lineWidth = 9;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = fg;
  g.font = `800 ${Math.round(h * 0.5)}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.54, w - 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12, roughness: 0.7 });
  m.userData.ownUV = true;
  return m;
}

// ═════════════ bozor ═════════════
/** Rasta orqasidagi sotuvchilar va oldidagi xaridorlar joylari (lokal) */
const SELL = [],
  BUY = [];
function bazaar(b) {
  const r = rng(404);
  const wood = matVariant('deckWood', 0x9a7148),
    dark = matVariant('deckWood', 0x6b4a2e),
    white = matVariant('trimWhite', 0xf3efe4);
  const C = (h) => matVariant('trimWhite', h, { roughness: 0.7 });
  const cloth = [C(0xd8453a), C(0x2f7a4d), C(0xe0a22e), C(0x2f6fb0), C(0x8a4aa0), C(0xe0713a)];
  b.push(BZ.x, 0, BZ.z);
  b.flat('pavers', 50, 50, 0, Y + 0.01, 0);
  const goods = [
    [0xd42f26, 0.055],
    [0xe88a1c, 0.065],
    [0x7fae3a, 0.06],
    [0xb52d3a, 0.05],
    [0xf0c93a, 0.06],
    [0x6d3a7a, 0.045],
  ];
  const heap = (x, z, col, q, w, d) => {
    // qutidagi meva uyumi
    b.box(wood, w, 0.16, d, x, 0.98, z);
    const nx = Math.floor(w / (q * 2.1)),
      nz = Math.floor(d / (q * 2.1));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) b.add(new THREE.IcosahedronGeometry(q, 1), col, { x: x - w / 2 + q * 1.1 + i * q * 2.1, y: 1.07 + r() * 0.03 + (i > 0 && i < nx - 1 && j > 0 && j < nz - 1 ? q * 0.8 : 0), z: z - d / 2 + q * 1.1 + j * q * 2.1 });
  };
  let k = 0;
  for (const z of [-15, -3.5, 8])
    for (const x of [-16.5, -5.5, 5.5, 16.5]) {
      b.push(x, 0, z);
      const m = cloth[k % cloth.length];
      for (const sx of [-2.6, 2.6]) for (const sz of [-1.6, 1.6]) b.cyl(dark, 0.05, 0.06, 2.7, sx, 1.35, sz, 7);
      // yo'l-yo'l soyabon
      for (let i = 0; i < 8; i++) b.box(i & 1 ? white : m, 0.7, 0.03, 3.9, -2.45 + i * 0.7, 2.78, 0, 0, { rx: 0.13 });
      for (let i = 0; i < 8; i++) b.box(i & 1 ? white : m, 0.7, 0.24, 0.02, -2.45 + i * 0.7, 2.42, 1.94);
      b.boxB(wood, 5, 0.86, 1.1, 0, Y, 0.75);
      b.box(dark, 5.2, 0.06, 1.3, 0, 0.92, 0.75);
      const type = k % 6;
      if (type === 4) {
        // kulolchilik: lagan va kosalar
        for (let i = 0; i < 9; i++) {
          const col = [0x1f6fb0, 0x2a9a8a, 0xf2efe6][i % 3];
          b.cyl(C(col), 0.2, 0.09, 0.09, -2 + i * 0.5, 1.0, 0.5, 16);
          b.cyl(C(0xf2efe6), 0.17, 0.17, 0.012, -2 + i * 0.5, 1.047, 0.5, 16);
          b.cyl(C([0xc97a4a, 0x1f6fb0][i % 2]), 0.09, 0.13, 0.32, -2 + i * 0.5, 1.12, 1.05, 12);
        }
      } else if (type === 5) {
        // gilamlar
        const rug = [0xb23a2e, 0x2f4f8f, 0x8a2f4a, 0x2f6f5a].map((h) => matVariant('rug', h, { side: THREE.DoubleSide }));
        for (let i = 0; i < 4; i++) b.plane(rug[i], 1.15, 1.9, -1.9 + i * 1.27, 1.7, -1.62);
        for (let i = 0; i < 6; i++) b.cyl(rug[(i + 1) % 4], 0.16, 0.16, 1.2, -2 + i * 0.8, 1.12, 0.75, 10, { rx: Math.PI / 2 });
      } else {
        for (let i = 0; i < 4; i++) {
          const [c, q] = goods[(k * 2 + i) % goods.length];
          heap(-1.85 + i * 1.23, 0.75, C(c), q, 1.08, 0.95);
        }
      }
      // rasta yonida: tarvuz-qovun uyumi yoki don qoplari
      if (type === 1 || type === 3)
        for (let i = 0; i < 9; i++) b.sphere(i % 3 === 2 ? C(0xe0b53a) : C(0x3f7a34), 0.19, 2.95 + (i % 3) * 0.36, Y + 0.18 + Math.floor(i / 6) * 0.28, 1.6 + Math.floor((i % 6) / 3) * 0.38, { seg: 12, segY: 9, sx: i % 3 === 2 ? 1.3 : 1 });
      else if (type === 0 || type === 2)
        for (let i = 0; i < 3; i++) {
          b.cyl(matVariant('fabricSand', 0xd9c49a), 0.27, 0.3, 0.62, 3.05 + (i % 2) * 0.55, Y + 0.31, 1.1 + i * 0.5, 12);
          b.cyl(C([0xe6cf8a, 0xf2ead8, 0xb5763a][i]), 0.24, 0.24, 0.03, 3.05 + (i % 2) * 0.55, Y + 0.63, 1.1 + i * 0.5, 12);
        }
      b.pop();
      block(BZ, x - 2.7, x + 2.7, z - 0.1, z + 1.5);
      SELL.push({ x: x + (r() - 0.5) * 2, z: z - 0.7, ry: 0 });
      if (k % 3 !== 1) BUY.push({ x: x + (r() - 0.5) * 3, z: z + 2.1, ry: Math.PI });
      k++;
    }
  // kirish ravog'i (sharqiy tomonda — asosiy ko'cha)
  for (const s of [-1, 1]) b.boxB(dark, 0.4, 4.6, 0.4, 25.5, 0, s * 4);
  b.box(dark, 0.5, 0.4, 9, 25.5, 4.6, 0);
  const sign = boardMat('QISHLOQ BOZORI', '#5a2c18');
  for (const s of [-1, 1]) b.plane(sign, 7.4, 1.25, 25.5 + s * 0.27, 3.75, 0, { ry: (s * Math.PI) / 2 });
  // bayroqchalar
  for (let i = 0; i < 22; i++) {
    const g = new THREE.ConeGeometry(0.16, 0.34, 3);
    b.add(g, cloth[i % cloth.length], { x: -21 + i * 2, y: 3.5 - Math.sin(((i % 11) / 10) * Math.PI) * 0.5, z: 2.2, rx: Math.PI });
  }
  for (const x of [-21.5, 22.5]) b.cyl(dark, 0.06, 0.08, 3.7, x, 1.85, 2.2, 7);
  b.pop();
  block(BZ, 25.2, 25.8, -4.3, -3.7);
  block(BZ, 25.2, 25.8, 3.7, 4.3);
}

// ═════════════ maydon: charxpalak, ariq, arg'imchoq, so'rilar ═════════════
const WHEEL = { x: SQ.x - 9, z: SQ.z - 6, r: 2.7 };
const SWING = { x: SQ.x + 11, z: SQ.z + 9, h: 5.4, L: 4.3 };
function square(b, trees) {
  const stone = 'fountainStone',
    wood = matVariant('deckWood', 0x8a6340),
    dark = matVariant('deckWood', 0x5f4128),
    cl = (h) => matVariant('fabricRust', h);
  b.push(SQ.x, 0, SQ.z);
  b.flat('stoneSlabs', 50, 50, 0, Y + 0.01, 0);
  // ko'kalamzor burchaklar: maysa, gulzor va buta hoshiya
  const g0 = rng(909);
  for (const [x, z, w, d] of [[-17.5, -17.5, 13, 13], [15.5, -17.5, 17, 12], [-17.5, 21, 13, 6], [17.5, 21, 13, 6]]) {
    b.boxB('curb', w + 0.4, 0.2, d + 0.4, x, Y, z);
    b.boxB('lawn', w, 0.22, d, x, Y, z);
    for (const s of [-1, 1]) b.boxB('hedge', w - 0.6, 0.5, 0.45, x, Y + 0.2, z + s * (d / 2 - 0.45));
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2,
        q = Math.min(w, d) * (0.22 + g0() * 0.06),
        fx = x + Math.cos(a) * q * 1.5,
        fz = z + Math.sin(a) * q;
      b.add(new THREE.IcosahedronGeometry(0.1 + g0() * 0.04, 0), 'hedge', { x: fx, y: Y + 0.26, z: fz, ry: g0() * 3 });
      b.add(new THREE.IcosahedronGeometry(0.045 + g0() * 0.03, 0), ['flowerRed', 'flowerYellow', 'flowerWhite'][Math.floor(i / 6) % 3], { x: fx, y: Y + 0.38 + g0() * 0.05, z: fz, ry: g0() * 3 });
    }
  }
  // markazdagi doira naqsh
  for (const [r1, r2, m] of [[7.2, 7.6, matVariant('stoneSlabs', 0xa8653f)], [5.2, 5.4, matVariant('stoneSlabs', 0x4f7f8a)]]) b.add(new THREE.RingGeometry(r1, r2, 48), m, { x: 6, y: Y + 0.02, z: 8, rx: -Math.PI / 2 });
  // ariq (g'arbdan sharqqa) va charxpalak hovuzi
  for (const s of [-1, 1]) b.boxB(stone, 50, 0.34, 0.35, 0, Y, -6 + s * 1.35);
  b.flat('poolWater', 50, 2.35, 0, Y + 0.17, -6);
  b.flat(matVariant('concrete', 0x5a6a5e), 50, 2.35, 0, Y + 0.03, -6);
  // ko'prikchalar
  for (const x of [-20, 4, 18]) {
    b.box(wood, 2.6, 0.12, 3.6, x, Y + 0.42, -6);
    for (const s of [-1, 1]) b.box(dark, 0.08, 0.7, 3.4, x + s * 1.25, Y + 0.75, -6);
  }
  // charxpalak tirgagi
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) b.box(dark, 0.22, 4.4, 0.22, -9 + q * 0.95, 2.05, -6 + s * 1.75, 0, { rz: q * 0.42 });
    b.box(dark, 0.5, 0.3, 0.3, -9, 3.0, -6 + s * 1.75);
  }
  // chinor atrofidagi tosh supa
  b.cyl(stone, 3.1, 3.3, 0.5, 6, 0.28, 8, 28);
  b.cyl('soil', 2.7, 2.7, 0.03, 6, 0.54, 8, 24);
  // arg'imchoq: ikki tomonda uchoyoq, tepada xoda
  const sx = SWING.x - SQ.x,
    sz = SWING.z - SQ.z;
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.09, 0.13, SWING.h * 1.06, 9);
      b.add(g, dark, { x: sx + s * 2.2, y: SWING.h / 2, z: sz + q * 0.95, rx: -q * 0.34 });
    }
  b.cyl(dark, 0.11, 0.11, 5, sx, SWING.h, sz, 10, { rz: Math.PI / 2 });
  const sg = boardMat("ARG'IMCHOQ", '#2f6b4a', '#fff', 640, 130);
  for (const s of [-1, 1]) b.plane(sg, 2.6, 0.52, sx, SWING.h + 0.45, sz + s * 0.03, { ry: s > 0 ? 0 : Math.PI });
  // so'rilar (tapchan): ko'rpacha, xontaxta, choynak
  for (const [x, z, c] of [[-14, 12, 0xb0302f], [-4, 17, 0x2f5fa8], [-19, 3, 0x2f7a4d]]) {
    b.push(x, 0, z);
    b.box(wood, 3.4, 0.12, 2.6, 0, 0.55, 0);
    for (const q of [-1.6, 1.6]) for (const w of [-1.2, 1.2]) b.boxB(dark, 0.14, 0.95, 0.14, q, Y, w);
    b.box(dark, 3.4, 0.08, 0.08, 0, 0.95, -1.2);
    for (const q of [-1.6, 1.6]) b.box(dark, 0.08, 0.08, 2.5, q, 0.95, 0);
    b.box(cl(c), 3.1, 0.1, 0.75, 0, 0.66, -0.8);
    for (const q of [-1.15, 1.15]) b.box(cl(c), 0.75, 0.1, 1.5, q, 0.66, 0.35);
    b.box('oak', 1.1, 0.06, 0.8, 0, 0.86, 0.2);
    b.sphere(matVariant('ceramic', 0x1f6fb0), 0.1, 0.15, 0.98, 0.2, { seg: 12, segY: 9 });
    for (const q of [-0.2, 0.35]) b.cyl('ceramic', 0.055, 0.035, 0.05, q, 0.92, 0.35, 10);
    b.cyl(matVariant('ceramic', 0xe0a25a), 0.17, 0.17, 0.05, -0.25, 0.92, 0.08, 14);
    b.pop();
    block(SQ, x - 1.75, x + 1.75, z - 1.35, z + 1.35);
  }
  for (const [x, z] of [[-22, -20], [22, -20], [22, 20], [-22, 20], [0, -16]]) {
    b.cyl('lampPole', 0.06, 0.09, 3.8, x, 1.9, z, 8);
    b.sphere('lampHead', 0.24, x, 3.95, z, { seg: 12, segY: 8 });
    addLamp(SQ.x + x, SQ.z + z, 3.95, 3.9, 10, 32);
  }
  for (const [x, z, ry] of [[-12, -14, 0], [12, -14, 0], [20, 4, Math.PI / 2]]) {
    b.push(x, 0, z, ry);
    b.box('benchWood', 2, 0.07, 0.5, 0, 0.48, 0);
    b.box('benchWood', 2, 0.45, 0.06, 0, 0.78, -0.26, 0, { rx: -0.14 });
    for (const q of [-0.8, 0.8]) b.boxB('lampPole', 0.07, 0.46, 0.45, q, Y, 0);
    b.pop();
    block(SQ, x - 1, x + 1, z - 0.5, z + 0.5);
  }
  b.pop();
  trees.add('round', SQ.x + 6, SQ.z + 8, 2.0, 0.5);
  for (const [x, z] of [[-23, -23], [23, -12], [-23, 23], [-10, 23], [23, 23]]) trees.add('round', SQ.x + x, SQ.z + z, 0.9);
  // to'siqlar
  block(SQ, 2.9, 9.1, 4.9, 11.1);
  for (const [a, c] of [[-25, -21.3], [-18.7, 2.7], [5.3, 16.7], [19.3, 25]]) block(SQ, a, c, -7.5, -4.5); // ariq (ko'prikchalar ochiq)
  for (const s of [-1, 1]) block(SQ, sx + s * 2.2 - 0.25, sx + s * 2.2 + 0.25, sz - 1.9, sz + 1.9);
}

function waterWheel() {
  const g = new THREE.Group();
  const parts = [],
    pads = [];
  const add = (l, geo, x, y, z, rz = 0, rx = 0) => {
    const q = geo.index ? geo.toNonIndexed() : geo;
    if (rx) q.rotateX(rx);
    if (rz) q.rotateZ(rz);
    q.translate(x, y, z);
    l.push(q);
  };
  const R = WHEEL.r;
  for (const s of [-1, 1]) {
    add(parts, new THREE.TorusGeometry(R, 0.09, 6, 36), 0, 0, s * 0.75);
    add(parts, new THREE.TorusGeometry(R * 0.62, 0.06, 6, 28), 0, 0, s * 0.75);
    for (let i = 0; i < 6; i++) add(parts, new THREE.BoxGeometry(R * 2, 0.11, 0.08), 0, 0, s * 0.75, (i * Math.PI) / 6);
  }
  add(parts, new THREE.CylinderGeometry(0.16, 0.16, 3.9, 12), 0, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const p = new THREE.BoxGeometry(0.62, 0.05, 1.5);
    p.rotateZ(a);
    p.translate(Math.cos(a) * (R - 0.12), Math.sin(a) * (R - 0.12), 0);
    pads.push(p.toNonIndexed());
    // sopol ko'zachalar
    const c = new THREE.CylinderGeometry(0.1, 0.14, 0.34, 9);
    c.rotateZ(a);
    c.translate(Math.cos(a + 0.12) * (R + 0.05), Math.sin(a + 0.12) * (R + 0.05), 0.95);
    pads.push(c.toNonIndexed());
  }
  const w1 = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.9 })),
    w2 = new THREE.Mesh(mergeGeometries(pads), new THREE.MeshStandardMaterial({ color: 0x9a6b42, roughness: 0.85 }));
  w1.castShadow = w2.castShadow = true;
  g.add(w1, w2);
  g.position.set(WHEEL.x, 3.0, WHEEL.z);
  return g;
}

// ═════════════ maktab ═════════════
function school(b, trees) {
  const r = rng(515);
  const wall = matVariant('stuccoCream', 0xf0d9a8),
    white = 'trimWhite',
    blue = matVariant('trimWhite', 0x2f6fb8);
  b.push(SC.x, 0, SC.z);
  b.flat('pavers', 50, 50, 0, Y + 0.01, 0);
  // bino: 2 qavat, 30 × 11
  const W = 30,
    D = 11,
    H = 7.2,
    z0 = -17;
  b.boxB('concreteDark', W + 0.4, 0.5, D + 0.4, 0, 0, z0);
  b.boxB(wall, W, H, D, 0, 0.4, z0);
  b.box(white, W + 0.5, 0.35, D + 0.5, 0, H + 0.4, z0);
  b.box(white, W + 0.14, 0.18, D + 0.14, 0, 4.0, z0);
  b.box(matVariant('roofTiles', 0xb5654a), W + 1.2, 0.2, D * 0.62, 0, H + 1.55, z0 + D * 0.27, 0, { rx: 0.4 });
  b.box(matVariant('roofTiles', 0xb5654a), W + 1.2, 0.2, D * 0.62, 0, H + 1.55, z0 - D * 0.27, 0, { rx: -0.4 });
  for (const s of [-1, 1]) {
    const t = new THREE.Shape();
    t.moveTo(-D / 2 - 0.2, 0);
    t.lineTo(D / 2 + 0.2, 0);
    t.lineTo(0, 2.35);
    b.add(new THREE.ShapeGeometry(t), wall, { x: s * (W / 2 + 0.01), y: H + 0.5, z: z0, ry: (s * Math.PI) / 2 });
  }
  const zf = z0 + D / 2;
  for (const y of [1.3, 4.9])
    for (let i = 0; i < 9; i++) {
      const x = -13 + i * 3.25;
      if (y < 2 && Math.abs(x) < 2) continue;
      b.add(windowPane(2.1, 1.75, 0.9, 1 + Math.floor(r() * 58)), 'winRoom', { x, y: y + 0.87, z: zf + 0.03 });
      for (const q of [-1.08, 0, 1.08]) b.box(white, 0.08, 1.85, 0.08, x + q, y + 0.87, zf + 0.05);
      for (const q of [-0.9, 0.9]) b.box(white, 2.25, 0.08, 0.1, x, y + 0.87 + q, zf + 0.06);
    }
  // orqa devor derazalari
  const zr = z0 - D / 2;
  for (const y of [1.3, 4.9])
    for (let i = 0; i < 8; i++) {
      const x = -12.2 + i * 3.5;
      b.add(windowPane(1.9, 1.65, 0.9, 1 + Math.floor(r() * 58)), 'winRoom', { x, y: y + 0.87, z: zr - 0.03, ry: Math.PI });
      for (const q of [-0.98, 0, 0.98]) b.box(white, 0.08, 1.75, 0.08, x + q, y + 0.87, zr - 0.05);
      for (const q of [-0.85, 0.85]) b.box(white, 2.05, 0.08, 0.1, x, y + 0.87 + q, zr - 0.06);
    }
  // peshayvon va eshik
  for (const x of [-2.6, -0.9, 0.9, 2.6]) b.cyl(white, 0.18, 0.21, 3.5, x, 2.15, zf + 2.2, 14);
  b.box(white, 6.4, 0.35, 3, 0, 4.05, zf + 1.3);
  b.boxB('concrete', 6.4, 0.4, 3, 0, 0, zf + 1.4);
  b.boxB('concrete', 6.4, 0.2, 0.7, 0, 0, zf + 3.2);
  b.boxB(blue, 2.2, 2.6, 0.1, 0, 0.4, zf + 0.06);
  b.plane(boardMat('QISHLOQ MAKTABI', '#1f4f8f', '#fff'), 6, 1.05, 0, 4.75, zf + 2.83);
  b.box(blue, 6.2, 1.2, 0.08, 0, 4.75, zf + 2.77);
  // bayroq
  b.cyl('steel', 0.05, 0.07, 8, 9, 4, zf + 6, 10);
  b.plane(matVariant('trimWhite', 0x0099b5, { side: THREE.DoubleSide }), 1.8, 0.33, 9.95, 7.6, zf + 6);
  b.plane(matVariant('trimWhite', 0xf7f7f4, { side: THREE.DoubleSide }), 1.8, 0.33, 9.95, 7.27, zf + 6);
  b.plane(matVariant('trimWhite', 0x1eb53a, { side: THREE.DoubleSide }), 1.8, 0.33, 9.95, 6.94, zf + 6);

  // bolalar maydonchasi: sirpanchiq, tahtaravalli, turnik, qum
  const red = matVariant('trimWhite', 0xe03b30),
    yel = matVariant('trimWhite', 0xf5b82e);
  b.boxB('curb', 16, 0.2, 11, -13, 0, 14);
  b.flat('sand', 15.6, 10.6, -13, 0.215, 14);
  b.push(-17, 0.2, 14);
  b.box(yel, 1.6, 0.1, 1.6, 0, 1.9, 0);
  for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) b.cyl(blue, 0.05, 0.05, 3.2, x, 1.6, z, 8);
  b.add(new THREE.ConeGeometry(1.5, 0.9, 4), red, { y: 3.6, ry: Math.PI / 4 });
  b.box(red, 0.75, 0.06, 3.5, 0, 1.0, 2.35, 0, { rx: 0.58 });
  for (const s of [-1, 1]) b.box(yel, 0.06, 0.26, 3.5, s * 0.4, 1.1, 2.35, 0, { rx: 0.58 });
  for (let i = 0; i < 5; i++) b.box(blue, 0.8, 0.05, 0.12, 0, 0.35 + i * 0.36, -0.95 - (4 - i) * 0.1);
  b.pop();
  b.push(-10, 0.2, 12);
  b.cyl(blue, 0.12, 0.2, 0.6, 0, 0.3, 0, 10);
  b.box(yel, 3.8, 0.08, 0.32, 0, 0.62, 0, 0, { rz: 0.14 });
  for (const s of [-1, 1]) b.box(red, 0.05, 0.3, 0.3, s * 1.4, 0.78 + s * 0.2, 0);
  b.pop();
  b.push(-8.5, 0.2, 17);
  for (const x of [0, 1.6, 3.2]) b.cyl('steel', 0.04, 0.04, 2.3 - x * 0.2, x - 1.6, 1.1 - x * 0.1, 0, 8);
  b.box('steel', 1.6, 0.045, 0.045, -0.8, 2.2, 0);
  b.box('steel', 1.6, 0.045, 0.045, 0.8, 1.85, 0);
  b.pop();
  for (const [x, z] of [[-22, 3], [22, 3], [22, 22], [4, 22]]) {
    b.cyl('lampPole', 0.06, 0.09, 4, x, 2, z, 8);
    b.box('lampHead', 0.4, 0.1, 0.3, x, 4.02, z);
    addLamp(SC.x + x, SC.z + z, 4, 3.9, 10, 30);
  }
  // gulzor va panjara
  for (const s of [-1, 1]) {
    b.boxB('hedge', 9, 0.7, 0.8, s * 9.5, 0, zf + 1.2);
    b.boxB('curb', 9.4, 0.18, 2, s * 9.5, 0, zf + 2.6);
    for (let i = 0; i < 26; i++) b.add(new THREE.IcosahedronGeometry(0.09 + r() * 0.05, 0), ['flowerRed', 'flowerYellow', 'flowerWhite'][i % 3], { x: s * 9.5 - 4.3 + i * 0.34, y: 0.3 + r() * 0.1, z: zf + 2.6 + (r() - 0.5) * 1.3 });
  }
  b.pop();
  for (const [x, z] of [[14, 10], [20, 14], [12, 20], [-23, 24]]) trees.add('round', SC.x + x, SC.z + z, 0.95);
  block(SC, -W / 2 - 0.3, W / 2 + 0.3, z0 - D / 2 - 0.3, zf + 0.2);
  for (const x of [-2.6, -0.9, 0.9, 2.6]) block(SC, x - 0.25, x + 0.25, zf + 1.95, zf + 2.45);
  block(SC, -18, -16, 13, 17.8);
  block(SC, -12, -8, 11.7, 12.3);
}

// ═════════════ mini futbol maydoni ═════════════
const PL = 21,
  PW = 12.5; // yarim o'lchamlar
function pitchGround(b) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d');
  const kx = 1024 / 46,
    kz = 640 / 29;
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i & 1 ? '#5a8a44' : '#4b7a38';
    g.fillRect((i * 1024) / 12, 0, 1024 / 12 + 1, 640);
  }
  const r = rng(77);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(25,50,12,.14)' : 'rgba(185,205,120,.12)';
    g.fillRect(r() * 1024, r() * 640, 1 + r() * 1.5, 1);
  }
  g.strokeStyle = '#f2f5ea';
  g.lineWidth = 3;
  const X = (x) => 512 + x * kx,
    Z = (z) => 320 + z * kz;
  g.strokeRect(X(-PL), Z(-PW), PL * 2 * kx, PW * 2 * kz);
  g.beginPath();
  g.moveTo(X(0), Z(-PW));
  g.lineTo(X(0), Z(PW));
  g.moveTo(X(3), Z(0));
  g.arc(X(0), Z(0), 3 * kx, 0, 7);
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(X(s * PL), Z(0), 6 * kx, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  m.userData.ownUV = true;
  b.push(PT.x, 0, PT.z);
  b.plane(m, 46, 29, 0, Y + 0.012, 0, { rx: -Math.PI / 2 });
  const net = 'glassRail',
    pole = matVariant('trimWhite', 0xf4f4f0);
  for (const s of [-1, 1]) {
    for (const q of [-1.6, 1.6]) b.cyl(pole, 0.05, 0.05, 2.05, s * PL, 1.03, q, 10);
    b.cyl(pole, 0.05, 0.05, 3.3, s * PL, 2.05, 0, 10, { rx: Math.PI / 2 });
    b.box(net, 0.02, 2, 3.2, s * (PL + 1), 1, 0, 0, { rz: s * 0.3 });
    // skameyka va muxlis bolalar joyi
    b.box('benchWood', 6, 0.08, 0.45, s * 9, 0.46, PW + 3.2);
    for (const q of [-2.6, 0, 2.6]) b.boxB('lampPole', 0.08, 0.44, 0.4, s * 9 + q, Y, PW + 3.2);
    block(PT, s * 9 - 3, s * 9 + 3, PW + 2.9, PW + 3.5);
  }
  // past panjara va projektorlar
  for (let x = -23; x <= 23; x += 2.3) for (const z of [-15, 15]) b.cyl('metalRail', 0.03, 0.03, 1, x, 0.5, z, 6);
  for (const z of [-15, 15]) b.box('metalRail', 46, 0.05, 0.05, 0, 1, z);
  for (const x of [-22.5, 22.5]) for (const z of [-14.5, 14.5]) {
    b.cyl('lampPole', 0.08, 0.13, 7.5, x, 3.75, z, 8);
    b.box('lampHead', 0.9, 0.35, 0.12, x, 7.5, z, 0, { rx: z > 0 ? -0.6 : 0.6 });
    addLamp(PT.x + x * 0.7, PT.z + z * 0.5, 7.5, 7.4, 15, 80);
  }
  const sg = boardMat('MINI FUTBOL', '#1f6b3f', '#fff', 640, 130);
  b.box('frameBlack', 5.2, 1.1, 0.08, 0, 2.6, -16);
  for (const q of [-2.4, 2.4]) b.cyl('lampPole', 0.05, 0.05, 2.4, q, 1.2, -16, 8);
  for (const s of [-1, 1]) b.plane(sg, 5, 1, 0, 2.6, -16 + s * 0.05, { ry: s > 0 ? 0 : Math.PI });
  b.pop();
  block(PT, -23, 23, -15.1, -14.9);
  block(PT, -23, -4, 14.9, 15.1);
  block(PT, 4, 23, 14.9, 15.1);
}

// ═════════════ ot ═════════════
const HP = PASTURES.find((p) => p.id === 'horses');
const POST = { x: HP.x1 - 3.4, z: (HP.z1 + HP.z2) / 2 - 16 };

function horse(coat = 0x7a4526) {
  const col = new THREE.Color();
  const P = (geo, hex, x, y, z, o = {}) => {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.s) g.scale(...o.s);
    if (o.rx) g.rotateX(o.rx);
    if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    col.setHex(hex);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const dark = 0x1d1512,
    lea = 0x5a2f18,
    M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const mesh = (list) => {
    const m = new THREE.Mesh(mergeGeometries(list), M);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const S = (r) => new THREE.SphereGeometry(r, 20, 14);
  const root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  body.add(
    mesh([
      P(new THREE.CapsuleGeometry(0.315, 0.72, 8, 20), coat, 0, 1.27, -0.02, { rx: Math.PI / 2, s: [0.92, 1, 1.06] }),
      P(S(0.33), coat, 0, 1.27, 0.5, { s: [0.88, 1.08, 0.95] }),
      P(S(0.36), coat, 0, 1.32, -0.52, { s: [0.92, 0.98, 1.02] }),
      P(S(0.24), coat, 0, 1.5, 0.36, { s: [0.62, 0.7, 1.2] }),
      // egar, ko'rpacha, ayil
      P(new THREE.CylinderGeometry(0.352, 0.352, 0.62, 22, 1, true, -1.25, 2.5), 0x9e1f2c, 0, 1.275, 0.02, { rx: 0 }),
      P(new THREE.CylinderGeometry(0.362, 0.362, 0.5, 20, 1, false, -0.8, 1.6), lea, 0, 1.28, 0.02),
      P(S(0.1), lea, 0, 1.68, 0.24, { s: [1.3, 0.9, 0.7] }),
      P(S(0.12), lea, 0, 1.67, -0.22, { s: [1.7, 0.8, 0.6] }),
      P(new THREE.TorusGeometry(0.335, 0.016, 6, 24), lea, 0, 1.26, 0.2, { s: [0.97, 1.02, 1] }),
    ].map((g, i) => {
      // egar silindrlari ot bo'ylab yotadi va ustini qoplaydi
      if (i === 4 || i === 5) {
        g.translate(0, i === 4 ? -1.275 : -1.28, -0.02);
        g.rotateX(Math.PI / 2);
        g.rotateZ(Math.PI);
        g.translate(0, i === 4 ? 1.275 : 1.28, 0.02);
      }
      return g;
    }))
  );
  const neck = new THREE.Group();
  neck.position.set(0, 1.42, 0.62);
  neck.add(
    mesh([
      P(new THREE.CylinderGeometry(0.125, 0.225, 0.85, 16), coat, 0, 0.34, 0.24, { rx: 0.62, s: [0.82, 1, 1.15] }),
      P(new THREE.BoxGeometry(0.05, 0.86, 0.15), dark, 0, 0.42, 0.08, { rx: 0.62 }),
      P(S(0.145), coat, 0, 0.68, 0.5, { s: [0.8, 0.95, 1] }),
      P(new THREE.CapsuleGeometry(0.098, 0.34, 6, 14), coat, 0, 0.56, 0.7, { rx: 2.15, s: [0.88, 1, 1.05] }),
      P(S(0.092), 0x2a1c16, 0, 0.42, 0.9, { s: [0.92, 0.85, 1] }),
      P(new THREE.ConeGeometry(0.04, 0.15, 8), coat, -0.07, 0.87, 0.43, { rx: -0.12 }),
      P(new THREE.ConeGeometry(0.04, 0.15, 8), coat, 0.07, 0.87, 0.43, { rx: -0.12 }),
      P(S(0.022), 0x0a0807, -0.108, 0.68, 0.6),
      P(S(0.022), 0x0a0807, 0.108, 0.68, 0.6),
      P(new THREE.TorusGeometry(0.105, 0.009, 5, 16), lea, 0, 0.5, 0.79, { rx: 0.6 }),
      P(new THREE.TorusGeometry(0.135, 0.009, 5, 16), lea, 0, 0.66, 0.56, { rx: 1.25 }),
    ])
  );
  body.add(neck);
  const tail = new THREE.Group();
  tail.position.set(0, 1.46, -0.84);
  tail.add(mesh([P(new THREE.CapsuleGeometry(0.06, 0.62, 5, 10), dark, 0, -0.38, -0.08, { rx: 0.16, s: [1, 1, 1.3] })]));
  body.add(tail);
  const legs = [];
  for (const [x, z, hind] of [[-0.165, 0.5, 0], [0.165, 0.5, 0], [-0.18, -0.56, 1], [0.18, -0.56, 1]]) {
    const up = new THREE.Group(),
      lo = new THREE.Group();
    up.position.set(x, 1.1, z);
    lo.position.y = -0.54;
    up.add(mesh([P(new THREE.CylinderGeometry(hind ? 0.135 : 0.105, 0.062, 0.58, 12), coat, 0, -0.27, 0), P(S(0.066), coat, 0, -0.54, 0)]), lo);
    lo.add(mesh([P(new THREE.CylinderGeometry(0.056, 0.043, 0.42, 10), dark, 0, -0.22, 0), P(S(0.052), dark, 0, -0.42, 0.01), P(new THREE.CylinderGeometry(0.056, 0.078, 0.1, 12), 0x120d0b, 0, -0.5, 0.02)]));
    body.add(up);
    legs.push({ up, lo, hind });
  }
  return { root, body, neck, tail, legs };
}

/** Ot yurishi: qadam, yo'rtish, chopish. ph — faza, v — tezlik (m/s) */
function gait(H, ph, v, t) {
  const g = clamp((v - 4.5) / 3, 0, 1),
    m = clamp(v / 1.4, 0, 1),
    A = lerp(0.32, 0.62, clamp(v / 8, 0, 1)) * m;
  const walk = [0, 0.5, 0.75, 0.25],
    run = [0.08, 0, 0.55, 0.48];
  H.legs.forEach((L, i) => {
    const p = (ph + lerp(walk[i], run[i], g > 0.5 ? 1 : 0)) * Math.PI * 2;
    const s = Math.sin(p),
      lift = Math.max(0, Math.cos(p));
    L.up.rotation.x = -s * A;
    L.lo.rotation.x = (L.hind ? -1 : 1) * lift * A * 1.5 + (L.hind ? -0.1 : 0.03);
  });
  const w = Math.sin(ph * Math.PI * 2);
  H.body.position.y = m * lerp(0.015, 0.09, g) * Math.abs(Math.sin(ph * Math.PI * (g > 0.5 ? 2 : 4)));
  H.body.rotation.x = g * w * 0.07;
  H.neck.rotation.x = m * w * lerp(0.05, 0.13, g) + g * 0.22 + (1 - m) * Math.sin(t * 0.6) * 0.05;
  H.tail.rotation.x = -0.1 - g * 0.75 + Math.sin(t * 2.2) * 0.06;
  H.tail.rotation.z = Math.sin(t * 1.4) * 0.16 * (1 - g);
}

// ═════════════ boshqaruvchi ═════════════
export class Village {
  constructor(world, trees) {
    this.world = world;
    const b = new Builder();
    SELL.length = BUY.length = 0;
    bazaar(b);
    square(b, trees);
    school(b, trees);
    pitchGround(b);
    // ot bog'lanadigan xoda va oxur
    b.push(POST.x, 0, POST.z);
    for (const s of [-1.6, 1.6]) b.cyl('trunk', 0.08, 0.1, 1.25, s * 0, 0.62, s, 8);
    b.cyl('trunk', 0.055, 0.055, 3.4, 0, 1.12, 0, 8, { rx: Math.PI / 2 });
    b.boxB(matVariant('deckWood', 0x6b4a2e), 0.7, 0.5, 1.6, 0.6, 0, 0);
    b.box(matVariant('sand', 0xc9ab4e), 0.6, 0.1, 1.5, 0.6, 0.5, 0);
    const sg = boardMat('OTDA SAYR', '#6b3a1a', '#ffe9c4', 640, 130);
    for (const s of [-1, 1]) b.cyl('trunk', 0.06, 0.07, 2.6, 1.3, 1.3, -3 + s * 1.1, 8);
    for (const s of [-1, 1]) b.plane(sg, 2.4, 0.5, 1.3 + s * 0.05, 2.35, -3, { ry: (s * Math.PI) / 2 });
    b.pop();
    COUNTRY_BOXES.push({ x1: POST.x - 0.2, x2: POST.x + 1.1, z1: POST.z - 1.8, z2: POST.z + 1.8 });
    this.group = b.build({ name: 'village-public', chunk: 60 });
    this.dyn = new THREE.Group();
    this.dyn.name = 'village-life';
    this.wheel = waterWheel();
    this.dyn.add(this.wheel);
    this._swing();
    this.horse = { H: horse(0x7a4526), x: POST.x - 1.9, z: POST.z + 0.2, y: Y, ry: -Math.PI / 2, v: 0, ph: 0, vy: 0 };
    this.dyn.add(this.horse.H.root);
    world.scene.add(this.group, this.dyn);
    this.mode = null;
    this.npc = [];
    this.t = 0;
  }
  get st() {
    return this.world.street;
  }

  _swing() {
    const g = new THREE.Group();
    g.position.set(SWING.x, SWING.h, SWING.z);
    const rope = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 1 });
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, SWING.L, 6), rope);
      r.position.set(s * 0.62, -SWING.L / 2, 0);
      r.castShadow = true;
      g.add(r);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.42), mat('benchWood'));
    seat.position.y = -SWING.L;
    seat.castShadow = true;
    g.add(seat);
    this.swing = { g, a: 0, w: 0 };
    this.dyn.add(g);
  }

  // ─────────── odamlar ───────────
  _spawn() {
    const ppl = this.world.people;
    if (this.spawned || !ppl?.ready) return;
    this.spawned = true;
    const add = (i, x, z, ry, o = {}) => {
      const av = makePlayerAvatar(ppl, i % ppl.types.length, i % 3);
      if (!av) return null;
      dress(ppl, av, 900 + i * 17, { fine: ppl.fine, plain: true });
      if (o.kid) {
        const k = o.kid;
        av.obj.scale.setScalar(k);
        av.obj.getObjectByName('Bip01_Head')?.scale.setScalar(1.25);
      }
      av.walk.setEffectiveWeight(0);
      av.idle?.setEffectiveWeight(1);
      if (av.idle) av.idle.time = i * 0.7;
      av.obj.position.set(x, Y, z);
      av.obj.rotation.y = ry;
      this.dyn.add(av.obj);
      const n = { av, x, z, ry, ...o };
      this.npc.push(n);
      return n;
    };
    let i = 0;
    for (const s of SELL) add([3, 9, 2, 6, 7, 8][i % 6] + (i++, 0), BZ.x + s.x, BZ.z + s.z, s.ry + (Math.random() - 0.5) * 0.4);
    for (const s of BUY) add([0, 4, 5, 1, 8, 2][i % 6] + (i++, 0), BZ.x + s.x, BZ.z + s.z, s.ry + (Math.random() - 0.5) * 0.5);
    for (const [x, z, ry] of [[-15, 9.4, 0.2], [-12.6, 9.6, -0.4], [15, -11.5, 2.4], [16.2, -10.8, -1.2]]) add([9, 3, 0, 5][i % 4] + (i++, 0), SQ.x + x, SQ.z + z, ry);
    // rastalar oralab yurgan xaridorlar
    for (let k = 0; k < 7; k++) add([1, 4, 5, 0, 7, 8, 3][k], BZ.x + (Math.random() - 0.5) * 36, BZ.z + [-9, 3.4, 13][k % 3], 0, { stroll: true, row: k % 3 });
    // maktab hovlisida yugurib yurgan bolalar
    for (let k = 0; k < 5; k++) add([5, 7, 0, 6, 7][k], SC.x + (Math.random() - 0.5) * 20 + 6, SC.z + 4 + Math.random() * 14, 0, { kid: 0.58 + (k % 3) * 0.06, run: true, ph: k, tx: null });
    add(6, SC.x - 4, SC.z + 5, 1.2);
    this._kids(ppl);
  }

  /** Mini futbol: 3 × 3 bola */
  _kids(ppl) {
    const K = [
      { c1: 0xf2c230, c2: 0x1f6fd0, shorts: 0x1f3f8a, socks: 0xf2f2ee, num: 0x1f6fd0, pattern: 'plain' },
      { c1: 0xd8332b, c2: 0xffffff, shorts: 0xffffff, socks: 0xd8332b, num: 0xffffff, pattern: 'plain' },
    ];
    this.kids = [];
    for (let i = 0; i < 6; i++) {
      const t = i % 2;
      const av = makeFootballer(ppl, K[t], [7, 9, 10, 11, 4, 5][i], { head: i, tone: i % 3, hair: i });
      if (!av) return;
      const k = 0.68 + (i % 3) * 0.04;
      av.obj.scale.setScalar(k);
      av.obj.getObjectByName('Bip01_Head')?.scale.setScalar(1.24);
      this.dyn.add(av.obj);
      const home = [[-13, 0], [-5, -5], [-3, 5]][i >> 1];
      this.kids.push({ av, t, hx: home[0] * (t ? -1 : 1), hz: home[1], x: home[0] * (t ? -1 : 1), z: home[1], ry: 0, sp: 0, ph: i, act: null, at: 0, side: 1, cool: 0, y: Y });
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 }));
    ball.castShadow = true;
    this.dyn.add(ball);
    this.ball = { m: ball, x: 0, y: 0.12, z: 0, vx: 0, vy: 0, vz: 0, wait: 1 };
  }
  _playKids(dt) {
    const B = this.ball,
      L = this.kids;
    if (!B) return;
    if (B.wait > 0) B.wait -= dt;
    B.vy -= 9.8 * dt;
    B.x += B.vx * dt;
    B.z += B.vz * dt;
    B.y += B.vy * dt;
    if (B.y < 0.15) {
      B.y = 0.15;
      B.vy = B.vy < -1.5 ? -B.vy * 0.45 : 0;
      const f = Math.exp(-0.9 * dt);
      B.vx *= f;
      B.vz *= f;
    }
    if (Math.abs(B.z) > PW) ((B.z = Math.sign(B.z) * PW), (B.vz *= -0.5));
    if (Math.abs(B.x) > PL) {
      if (Math.abs(B.z) < 1.6 && B.y < 2) {
        const win = B.x > 0 ? 0 : 1;
        for (const p of L) if (p.t === win) ((p.act = 'joy'), (p.at = 0));
        Object.assign(B, { x: 0, z: 0, y: 0.15, vx: 0, vz: 0, vy: 0, wait: 3 });
      } else ((B.x = Math.sign(B.x) * PL), (B.vx *= -0.5));
    }
    const near = [0, 1].map((t) => L.filter((p) => p.t === t).sort((a, b) => Math.hypot(a.x - B.x, a.z - B.z) - Math.hypot(b.x - B.x, b.z - B.z))[0]);
    for (const p of L) {
      const d = p.t ? -1 : 1;
      p.cool -= dt;
      let tx = p.hx + B.x * 0.45,
        tz = p.hz + B.z * 0.3,
        want = 2.2;
      if (B.wait > 0) {
        tx = p.hx;
        tz = p.hz;
      } else if (near[p.t] === p) {
        tx = B.x - d * 0.35;
        tz = B.z;
        want = 4.3;
        if (Math.hypot(B.x - p.x, B.z - p.z) < 0.75 && p.cool <= 0 && B.y < 0.7) {
          const gx = d * PL - B.x,
            gz = -B.z + (Math.random() - 0.5) * 5,
            D = Math.hypot(gx, gz) || 1,
            far = D > 12;
          const v = far ? 5 + Math.random() * 3 : 9 + Math.random() * 4;
          B.vx = (gx / D) * v;
          B.vz = (gz / D) * v + (Math.random() - 0.5) * 2;
          B.vy = far ? 0.5 : 1 + Math.random() * 2.2;
          p.cool = 0.6;
          p.act = 'kick';
          p.at = 0.2;
        }
      }
      const dx = tx - p.x,
        dz = tz - p.z,
        q = Math.hypot(dx, dz),
        v = p.act === 'joy' ? 0 : Math.min(want, q * 3);
      p.sp += (v - p.sp) * Math.min(1, dt * 6);
      if (q > 0.05) {
        p.x += (dx / q) * p.sp * dt;
        p.z += (dz / q) * p.sp * dt;
      }
      const a = p.sp > 0.5 ? Math.atan2(dx, dz) : Math.atan2(B.x - p.x, B.z - p.z);
      p.ry += Math.atan2(Math.sin(a - p.ry), Math.cos(a - p.ry)) * Math.min(1, dt * 8);
      p.ph = advance(p.ph, p.sp * 1.35, dt);
      if (p.act && (p.at += dt) > (p.act === 'joy' ? 2.4 : 0.62)) p.act = null;
      const s = (p.s ||= {});
      Object.assign(s, { x: PT.x + p.x, y: Y, z: PT.z + p.z, ry: p.ry, sp: p.sp * 1.3, ph: p.ph, act: p.act, at: p.at, side: 1 });
      pose(p.av, s, dt);
    }
    B.m.position.set(PT.x + B.x, B.y, PT.z + B.z);
    B.m.rotation.x += B.vz * dt * 6;
    B.m.rotation.z -= B.vx * dt * 6;
  }

  // ─────────── o'yinchi ───────────
  _spot(pos) {
    if (!pos || this.mode) return null;
    const h = this.horse;
    if (Math.hypot(pos.x - h.x, pos.z - h.z) < 2.6) return { id: 'horse', text: "E — otga minish 🐎" };
    if (Math.hypot(pos.x - SWING.x, pos.z - SWING.z) < 2.4) return { id: 'swing', text: "E — arg'imchoqda uchish" };
    if (Math.abs(pos.x - PT.x) < 24 && Math.abs(pos.z - PT.z) < 17) return { id: 'pitch', text: 'E — SENSEY FUTBOL menyusi ⚽' };
    if (Math.abs(pos.x - BZ.x) < 25 && Math.abs(pos.z - BZ.z) < 22) {
      const s = SELL.find((q) => Math.hypot(pos.x - BZ.x - q.x, pos.z - BZ.z - q.z - 2.6) < 1.9);
      if (s) return { id: 'taste', text: "E — sotuvchidan tatib ko'rish 🍉" };
    }
    return null;
  }
  prompt(pos) {
    return this._spot(pos)?.text || null;
  }
  interact(pos) {
    const s = this._spot(pos);
    if (!s) return false;
    if (s.id === 'horse') this._mount();
    else if (s.id === 'swing') {
      this.mode = 'swing';
      this.swing.w = 0.6;
      this.st.game = this;
      this.camYaw = this.camPitch = 0;
      this.world.hooks.onToast?.("Arg'imchoq! Space — kuchliroq uchish, E — tushish");
    } else if (s.id === 'pitch') {
      this.world.releaseInput?.();
      this.world.hooks.onFootball?.();
    } else {
      const F = ['🍉 Tarvuz — asalday!', '🍇 Uzum juda shirin!', '🍑 Shaftoli zo\'r ekan!', '🍈 Mirzacho\'l qovuni!', '🍎 Olma — qarsillaydi!'];
      const now = performance.now();
      if (now < (this.tasteAt || 0)) this.world.hooks.onToast?.("😊 Sotuvchi: «Yana birozdan keyin keling, mehmon!»");
      else {
        this.tasteAt = now + 90000;
        const L = this.world.life;
        if (L?.food !== undefined) L.food = Math.min(100, L.food + 12);
        this.world.hooks.onToast?.(`${F[Math.floor(Math.random() * F.length)]} To'qlik +12%`);
      }
    }
    this.st.emit();
    return true;
  }

  _mount() {
    const st = this.st,
      ppl = this.world.people;
    this.mode = 'horse';
    st.game = this;
    this.camYaw = this.camPitch = 0;
    this._cam = null;
    if (!this.rider && ppl?.ready) this.rider = makePlayerAvatar(ppl, st._seed());
    if (this.rider) {
      this.horse.H.body.add(this.rider.obj);
      this.rider.obj.visible = true;
      this.rider.obj.position.set(0, 0.83, 0.02);
      this.rider.obj.rotation.set(0, 0, 0);
    }
    this.world.traffic.pedestrian = null;
    this.world.hooks.onToast?.("🐎 Otdasiz! W — yurish, Shift — chopish, A/D — burilish, Space — sakrash, E — tushish");
  }

  leave() {
    const st = this.st;
    if (this.mode === 'horse') {
      const h = this.horse;
      this.rider?.obj.parent?.remove(this.rider.obj);
      h.v = 0;
      const a = h.ry + Math.PI / 2;
      let x = h.x + Math.sin(a) * 1.3,
        z = h.z + Math.cos(a) * 1.3;
      if (st.blocked(x, z, 0.35)) ((x = h.x - Math.sin(a) * 1.3), (z = h.z - Math.cos(a) * 1.3));
      if (st.blocked(x, z, 0.35)) ((x = h.x), (z = h.z));
      st.pos.set(x, st.floor(x, z), z);
      st.yaw = h.ry + Math.PI;
      st.pitch = 0;
    } else if (this.mode === 'swing') {
      st.pos.set(SWING.x, st.floor(SWING.x, SWING.z + 2.6), SWING.z + 2.6);
      st.yaw = 0;
      st.pitch = 0;
    }
    this.mode = null;
    st.game = null;
    st.vy = 0;
    st.prompt = null;
    const c = this.world.camera;
    if (c.fov !== 70) {
      c.fov = 70;
      c.updateProjectionMatrix();
    }
    st._place();
    st.emit();
  }
  reset() {
    if (this.mode) this.leave();
  }
  look(dy, dp) {
    this.camYaw = clamp((this.camYaw || 0) + dy, -2.6, 2.6);
    this.camPitch = clamp((this.camPitch || 0) + dp, -0.6, 0.6);
    this._lookT = 1.6;
  }
  action() {
    if (this.mode === 'swing') this.swing.w += Math.sign(this.swing.w || 1) * 0.45;
    else if (this.mode === 'horse' && this.horse.y <= groundY(this.horse.x, this.horse.z) + 0.06) this.horse.vy = 5.2;
  }
  tap() {
    this.action();
  }

  /** street.update: o'yinchi otda yoki arg'imchoqda */
  update(dt, inp) {
    dt = Math.min(dt, 0.05);
    const cam = this.world.camera,
      st = this.st;
    if ((this._lookT = (this._lookT || 0) - dt) <= 0 && this.mode === 'horse' && this.horse.v > 1) this.camYaw *= Math.exp(-2.2 * dt);
    if (this.mode === 'swing') {
      const S = this.swing;
      if (inp.f) S.w += Math.sign(S.w || 1) * inp.f * dt * 0.5;
      const a = S.a;
      cam.position.set(SWING.x, SWING.h - Math.cos(a) * (SWING.L - 0.95), SWING.z + Math.sin(a) * (SWING.L - 0.95));
      cam.rotation.set(a * 0.5 + this.camPitch, Math.PI + this.camYaw, 0, 'YXZ');
      st.pos.set(SWING.x, 0, SWING.z);
      this.world.engine.focusShadows(st.pos, 34);
      const p = "Space — kuchliroq · E — tushish";
      if (st.prompt !== p) ((st.prompt = p), st.emit());
      return;
    }
    const h = this.horse;
    const top = inp.run ? 10.5 : 4.6;
    const f = inp.f * (inp.mag || 1);
    const want = f > 0 ? top * f : f < 0 ? (h.v > 0.5 ? 0 : -1.2) : 0;
    h.v += clamp(want - h.v, -9 * dt, (inp.run ? 4.6 : 3.4) * dt);
    const turn = -inp.s * lerp(1.9, 1.15, clamp(Math.abs(h.v) / 10, 0, 1)) * (h.v < -0.1 ? -1 : 1);
    this.tv = (this.tv || 0) + (turn - (this.tv || 0)) * Math.min(1, dt * 5);
    h.ry += this.tv * dt;
    const nx = h.x + Math.sin(h.ry) * h.v * dt,
      nz = h.z + Math.cos(h.ry) * h.v * dt;
    const ok = (x, z) => !st.blocked(x, z, 0.7) && !this.world.people.hit(x, z, h.x, h.z, 0.9);
    if (ok(nx, nz)) ((h.x = nx), (h.z = nz));
    else if (ok(nx, h.z)) ((h.x = nx), (h.v *= 0.94));
    else if (ok(h.x, nz)) ((h.z = nz), (h.v *= 0.94));
    else h.v *= Math.exp(-9 * dt);
    const g = groundY(h.x, h.z);
    h.vy -= 13 * dt;
    h.y += h.vy * dt;
    if (h.y < g) {
      if (h.vy < -3) this._clop(1.4);
      h.y = g;
      h.vy = 0;
    } else if (h.vy < 0 && h.y - g < 0.35) h.y = lerp(h.y, g, Math.min(1, dt * 12));
    st.pos.set(h.x, h.y, h.z);
    st.yaw = h.ry + Math.PI;
    this.world.traffic.pedestrian = st.pos;
    // chavandoz
    const R = this.rider;
    if (R) {
      const r = rigAvatar(R);
      R.walk.setEffectiveWeight(0);
      R.idle?.setEffectiveWeight(1);
      R.mixer.update(dt);
      const k = clamp(h.v / 9, 0, 1),
        b = Math.sin(h.ph * Math.PI * 2) * 0.06 * k;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        r.thigh[i]?.quaternion.multiply(_q.setFromAxisAngle(AY, s * -0.42)).multiply(_q.setFromAxisAngle(AX, 0.98 + b));
        r.calf[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, -0.95));
        r.arm[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, -0.62 + b));
        r.fore[i]?.quaternion.multiply(_q.setFromAxisAngle(AX, -0.75));
      }
      r.spine?.quaternion.multiply(_q.setFromAxisAngle(AX, 0.06 + k * 0.3 + b));
    }
    // kamera orqada
    const a = h.ry + Math.PI - this.camYaw,
      d = 5.6 + clamp(h.v, 0, 10) * 0.16;
    _v.set(h.x + Math.sin(a) * d * Math.cos(this.camPitch), h.y + 2.75 - Math.sin(this.camPitch) * 3, h.z + Math.cos(a) * d * Math.cos(this.camPitch));
    _v.y = Math.max(_v.y, groundY(_v.x, _v.z) + 0.6);
    if (!this._cam) this._cam = _v.clone();
    this._cam.lerp(_v, 1 - Math.exp(-7 * dt));
    cam.position.copy(this._cam);
    cam.lookAt(h.x + Math.sin(h.ry) * 1.4, h.y + 1.9, h.z + Math.cos(h.ry) * 1.4);
    const fov = 62 + clamp(h.v - 4, 0, 7) * 1.6;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
    this.world.engine.focusShadows(_v.set(h.x, h.y, h.z), 30);
    const p = 'E — otdan tushish';
    if (st.prompt !== p) ((st.prompt = p), st.emit());
  }

  _clop(k = 1) {
    const st = this.st;
    if (st.audio && !st.audio.enabled) return;
    try {
      const ac = this.world.audioCtx(),
        o = ac.createOscillator(),
        g = ac.createGain(),
        t = ac.currentTime;
      o.type = 'triangle';
      o.frequency.setValueAtTime(190 + Math.random() * 60, t);
      o.frequency.exponentialRampToValueAtTime(75, t + 0.07);
      g.gain.setValueAtTime(0.09 * k, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.1);
    } catch {
      /* ovozsiz */
    }
  }

  /** Har kadr (world._updateSurface) */
  tick(dt, cam) {
    this.t += dt;
    const d = Math.min(...VILLAGE_PUBLIC.map((p) => Math.hypot(cam.x - p.x, cam.z - p.z)));
    const h = this.horse,
      dh = Math.hypot(cam.x - h.x, cam.z - h.z);
    this.dyn.visible = d < 330 || dh < 260;
    if (!this.dyn.visible) return;
    if (d < 260) this._spawn();
    this.wheel.rotation.z -= dt * 0.42;
    // arg'imchoq — mayatnik
    const S = this.swing;
    S.w += -(9.8 / SWING.L) * Math.sin(S.a) * dt;
    S.w *= Math.exp(-(this.mode === 'swing' ? 0.045 : 0.25) * dt);
    S.w = clamp(S.w, -1.75, 1.75);
    S.a = clamp(S.a + S.w * dt, -1.1, 1.1);
    S.g.rotation.x = -S.a;
    // ot
    const v = Math.abs(h.v),
      old = h.ph;
    h.ph += ((h.v / lerp(1.7, 3.4, clamp(v / 9, 0, 1))) * dt) % 1;
    if (v > 0.4 && Math.floor(h.ph * 2) !== Math.floor(old * 2) && dh < 40) this._clop(0.7);
    if (this.mode !== 'horse') h.y = groundY(h.x, h.z);
    gait(h.H, h.ph, v, this.t);
    h.H.root.position.set(h.x, h.y + 0.02, h.z);
    // qiyalikda ot ham egiladi
    const s = 0.9,
      gf = groundY(h.x + Math.sin(h.ry) * s, h.z + Math.cos(h.ry) * s),
      gb = groundY(h.x - Math.sin(h.ry) * s, h.z - Math.cos(h.ry) * s);
    const pit = h.vy > 0.5 ? -0.16 : -Math.atan2(gf - gb, s * 2);
    this.pit = (this.pit || 0) + (pit - (this.pit || 0)) * Math.min(1, dt * 7);
    h.H.root.rotation.set(this.pit, h.ry, -(this.tv || 0) * 0.05 * clamp(v / 6, 0, 1), 'YXZ');
    if (d > 150) {
      for (const n of this.npc) n.av.obj.visible = false;
      for (const p of this.kids || []) p.av.obj.visible = false;
      return;
    }
    for (const n of this.npc) {
      const q = Math.hypot(cam.x - n.x, cam.z - n.z);
      n.av.obj.visible = q < 110;
      if (q > 60) continue;
      if (n.stroll) {
        // xaridor qator bo'ylab yuradi, vaqti-vaqti bilan rastaga qarab to'xtaydi
        if (n.wait > 0) n.wait -= dt;
        else if (n.tx === undefined || Math.abs(n.tx - n.x) < 0.3) {
          n.tx = BZ.x + (Math.random() - 0.5) * 38;
          n.wait = 2 + Math.random() * 5;
        }
        const go = n.wait > 0 ? 0 : 1.05,
          a = go ? (n.tx > n.x ? Math.PI / 2 : -Math.PI / 2) : Math.PI;
        n.sp = (n.sp || 0) + (go - (n.sp || 0)) * Math.min(1, dt * 3);
        n.ry += Math.atan2(Math.sin(a - n.ry), Math.cos(a - n.ry)) * Math.min(1, dt * 3.5);
        n.x += Math.sign(n.tx - n.x) * n.sp * dt;
        n.av.obj.position.set(n.x, Y, n.z);
        n.av.obj.rotation.y = n.ry;
        poseAvatar(n.av, dt, n.sp);
      } else if (n.run) {
        // bolalar quvlashmachoq o'ynaydi
        if (!n.tx || Math.hypot(n.tx - n.x, n.tz - n.z) < 0.6) {
          n.tx = SC.x - 2 + Math.random() * 24;
          n.tz = SC.z + 1 + Math.random() * 19;
          n.pace = Math.random() < 0.25 ? 0 : 1.6 + Math.random() * 1.8;
          n.wait = n.pace ? 0 : 1 + Math.random() * 2;
        }
        if (n.wait > 0) n.wait -= dt;
        else if (!n.pace) n.pace = 2.4;
        const a = Math.atan2(n.tx - n.x, n.tz - n.z),
          sp = n.wait > 0 ? 0 : n.pace;
        n.ry += Math.atan2(Math.sin(a - n.ry), Math.cos(a - n.ry)) * Math.min(1, dt * 5);
        n.sp = (n.sp || 0) + (sp - (n.sp || 0)) * Math.min(1, dt * 4);
        n.x += Math.sin(n.ry) * n.sp * dt;
        n.z += Math.cos(n.ry) * n.sp * dt;
        n.ph = advance(n.ph, n.sp * 1.5, dt);
        pose(n.av, Object.assign((n.s ||= {}), { x: n.x, y: Y, z: n.z, ry: n.ry, sp: n.sp * 1.5, ph: n.ph, act: null, at: 0 }), dt);
      } else n.av.mixer.update(dt);
    }
    const kd = Math.hypot(cam.x - PT.x, cam.z - PT.z) < 120;
    for (const p of this.kids || []) p.av.obj.visible = kd;
    if (kd) this._playKids(Math.min(dt, 0.05));
  }
}
