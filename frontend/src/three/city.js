// Shahar muhiti: yer, yo'llar, trotuarlar, chiroqlar, markaziy bog', sohil bo'yi, ko'l,
// uzoqdagi shahar siluetlari va Sensey Tower minorasi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat } from './materials.js';
import { rng } from './textures.js';
import {
  BLOCKS, BRIDGE, BUSINESS, BUSINESS_AREA, EDGE, EDGE_N, EDGE_X, FAR_SHORE, PARK, PLOT_W, RACE, ROADS_X, ROADS_Z, ROAD_W,
  SHORE_Z, SIDEWALK_W, TOWER, VILLAGE_ALL, VILLAGE_ROADS_X, VILLAGE_ROADS_Z, RACE_ROAD_X, ELYOR_TOWER, bridgeX, bridgeDeck,
  LANES, SPACING, MAHALLAS, STREETS_X, STREETS_Z, FIELDS_X, OFFROAD, PASTURES, WORLD, RESTAURANT, MALL, CARWASH, BEACH, OSHXONA, nearAzs,
  HOLES, LINK_Z, STADIUM, STREETS_W, WEST_BLOCKS, WEST_EDGE, WEST_X, inHole,
} from './layout.js';
import { buildWest } from './west.js';
import { matVariant } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildParking } from './parking.js';

/** Uzoqdagi osmono'par binolar va mahalla darvozalari ustunlari (ko'chada yurganda to'siq bo'ladi) */
export const SKYLINE_BOXES = [];

const SW_H = 0.15; // trotuar balandligi

/** Ko'cha chiroqlari (kechasi yerga nur tushiradi — nightLights.js): y — lampa, h — yerdan balandligi, r — nur radiusi, p — kuchi */
export const LAMPS = [];
export const addLamp = (x, z, y, h, r, p) => LAMPS.push({ x, z, y, h, r, p });

export function buildCity(trees) {
  const b = new Builder();
  const r = rng(2026);

  // ── Yer ──
  b.ground('lawnDark', -1700, 1700, -1700, SHORE_Z, 0, 0, HOLES); // metro zinalari ustida — teshik
  // ── Ko'l ──
  b.flat('seaWater', 6000, 3000, 0, -0.55, SHORE_Z + 1500 - 10);
  // qarama-qarshi qirg'oq (boshqa viloyat) — tepaliklar hududi (countryside.js) bundan mustasno
  {
    const O = OFFROAD,
      X1 = -3000,
      X2 = 3000,
      Z1 = FAR_SHORE,
      Z2 = FAR_SHORE + 2000;
    const rect = (x1, x2, z1, z2) => b.flat('lawnDark', x2 - x1, z2 - z1, (x1 + x2) / 2, 0.02, (z1 + z2) / 2);
    rect(X1, X2, Z1, O.z1);
    rect(X1, X2, O.z2, Z2);
    rect(X1, O.x1, O.z1, O.z2);
    rect(O.x2, X2, O.z1, O.z2);
  }
  // narigi qirg'oqdagi qum qiyaligi: yuqori cheti maysa chetiga (FAR_SHORE, y≈0.015) to'g'ri keladi —
  // plyajda suvga kirib borilganda yer sathi shu qiyalik bo'yicha (layout.js → shoreY)
  b.add(new THREE.PlaneGeometry(6000, 14), 'sand', { x: 0, y: 0.015 - 0.0701 * 7, z: FAR_SHORE - 7, rx: -Math.PI / 2 - 0.07 });

  buildRoads(b, r);
  buildSidewalks(b);
  buildLamps(b);
  buildPark(b, trees, r);
  buildWaterfront(b, trees, r);
  buildParking(b); // do'konlar va plyaj oldidagi avtoturargohlar
  buildOutskirts(trees, r);
  buildSkyline(b, r);
  buildBridge(b);
  buildVillage(b, trees, r);
  buildBusinessPlaza(b, trees);
  buildRaceTrack(b, trees, r);
  buildMahallaGates(b);
  buildWest(b, trees, r); // yangi shahar: g'arbdagi tuman, stadion va uni bog'laydigan yo'llar

  const group = b.build({ name: 'city', chunk: 160 });
  // Yerga yopishgan tekisliklar soyani qabul qiladi, lekin soya tashlamaydi (soya xaritasi yengil bo'lsin)
  group.traverse((o) => {
    if (o.isMesh && FLAT.has(o.name)) o.castShadow = false;
  });
  return group;
}
const FLAT = new Set(['lawnDark', 'lawn', 'seaWater', 'concreteDark', 'skyline', 'asphalt', 'roadLine', 'sand', 'sidewalk', 'pavers', 'stoneSlabs', 'curb', 'soil']);

function buildRoads(b) {
  roadGrid(b, ROADS_X, ROADS_Z);
  buildTrafficLights(b, ROADS_X, STREETS_X);
}

/** To'r shaklidagi ko'chalar: asfalt, chiziqlar va chorrahalar */
export function roadGrid(b, X, Z) {
  const y = 0.02;
  const half = ROAD_W / 2;
  const gaps = (R) => [...R].sort((p, q) => p - q);
  const xs = gaps(X),
    zs = gaps(Z);
  for (const zr of zs)
    for (let i = 0; i < xs.length - 1; i++) {
      const len = xs[i + 1] - xs[i] - ROAD_W,
        cx = (xs[i] + xs[i + 1]) / 2;
      b.flat('asphalt', len, ROAD_W, cx, y, zr);
      roadMarkings(b, 'x', cx, zr, len);
    }
  for (const xr of xs)
    for (let i = 0; i < zs.length - 1; i++) {
      const len = zs[i + 1] - zs[i] - half * 2,
        cz = (zs[i] + zs[i + 1]) / 2;
      b.flat('asphalt', ROAD_W, len, xr, y, cz);
      roadMarkings(b, 'z', xr, cz, len);
    }
  for (const xr of xs) for (const zr of zs) b.flat('asphalt', ROAD_W, ROAD_W, xr, y, zr);
}

const LANE_EDGE = LANES[1] + 1.8; // tashqi qator chekkasi (undan keyin — yo'l yoqasi)
const ROAD_YELLOW = matVariant('roadLine', 0xe2b42a);

export function roadMarkings(b, axis, c1, c2, len) {
  const y = 0.03;
  const L = (w, d, x, z, m = 'roadLine') => (axis === 'x' ? b.flat(m, w, d, x, y, z) : b.flat(m, d, w, z, y, x));
  // c1 — yo'l bo'ylab markaz, c2 — ko'ndalang markaz
  const along = axis === 'x' ? c1 : c2;
  const across = axis === 'x' ? c2 : c1;
  const run = len - 11; // chiziqlar zebra va to'xtash chizig'igacha
  // o'rtada ikki qator sariq yaxlit chiziq (qarama-qarshi oqimlarni ajratadi)
  for (const s of [-1, 1]) L(run, 0.13, along, across + s * 0.22, ROAD_YELLOW);
  // qatorlar orasida uzuq oq chiziqlar
  const sep = (LANES[0] + LANES[1]) / 2;
  for (const s of [-1, 1]) for (let t = -run / 2 + 1; t < run / 2 - 3; t += 9) L(3, 0.13, along + t + 1.5, across + s * sep);
  // chekka chiziqlar
  for (const s of [-1, 1]) L(run, 0.14, along, across + s * LANE_EDGE);
  // piyodalar o'tish joylari (zebra) va to'xtash chizig'i
  const n = Math.floor((ROAD_W - 1.6) / 1.15);
  for (const end of [-1, 1]) {
    const base = along + end * (len / 2 - 2.4);
    for (let k = 0; k < n; k++) L(3, 0.55, base, across - ((n - 1) * 1.15) / 2 + k * 1.15);
    // to'xtash chizig'i — chorrahaga yaqinlashayotgan (o'ng tomondagi) qatorlar ustida
    const side = axis === 'x' ? end : -end;
    L(0.45, LANE_EDGE - 0.4, base - end * 2.6, across + side * (LANE_EDGE / 2 + 0.2));
  }
}

// Svetofor chiroqlari: shimol-janub (ns) va g'arb-sharq (ew) oqimlari uchun alohida materiallar — navbatma-navbat yonadi
const TL = {};
for (const ax of ['ns', 'ew'])
  for (const [k, c] of [
    ['r', 0xff2a1a],
    ['y', 0xffae1a],
    ['g', 0x2cff7a],
  ])
    TL[ax + k] = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, emissive: c, emissiveIntensity: 0.04, roughness: 0.35 });
const TL_CYCLE = 28; // s: 11 yashil + 2 sariq + 1 hammasi qizil, keyin teskarisi
/** Hozirgi holat: 'g' | 'y' | 'r' — yo'ldagi mashinalar shunga qarab to'xtaydi */
export const LIGHTS = { ns: 'g', ew: 'r' };

/** Svetoforlarni yangilash (har kadr) */
export function updateCity(t) {
  const ph = t % TL_CYCLE;
  const set = (ax, s) => {
    if (LIGHTS[ax] === s && TL[ax + 'g'].userData.init) return;
    LIGHTS[ax] = s;
    TL[ax + 'g'].userData.init = true;
    TL[ax + 'g'].emissiveIntensity = s === 'g' ? 3 : 0.04;
    TL[ax + 'y'].emissiveIntensity = s === 'y' ? 3 : 0.04;
    TL[ax + 'r'].emissiveIntensity = s === 'r' ? 3 : 0.04;
  };
  set('ns', ph < 11 ? 'g' : ph < 13 ? 'y' : 'r');
  set('ew', ph >= 14 && ph < 25 ? 'g' : ph >= 25 && ph < 27 ? 'y' : 'r');
}

// Chorrahalarda svetoforlar: o'ng burchakda ustun, qo'li yo'l ustiga chiqib turadi, chiroqlar kelayotgan mashinalarga qaraydi
export function buildTrafficLights(b, X, names) {
  const off = ROAD_W / 2 + 0.9;
  const arm = off - LANES[0] + 1.6; // ichki qator ustigacha
  const heads = [off - LANES[1], off - LANES[0]];
  X.forEach((xr, xi) =>
    ROADS_Z.forEach((zr, zi) => {
      // lokal: qo'l −x tomonga, chiroqlar +z tomonga qaraydi
      for (const [sx, sz, ry, ax] of [
        [1, 1, 0, 'ns'], // shimolga ketayotganlar uchun
        [-1, -1, Math.PI, 'ns'], // janubga
        [1, -1, Math.PI / 2, 'ew'], // g'arbga
        [-1, 1, -Math.PI / 2, 'ew'], // sharqqa
      ]) {
        b.push(xr + sx * off, SW_H, zr + sz * off, ry);
        b.cyl('lampPole', 0.1, 0.14, 6.4, 0, 3.2, 0, 10);
        b.box('lampPole', arm, 0.14, 0.14, -arm / 2, 6.25, 0);
        for (const hx of heads) {
          b.box('frameBlack', 0.42, 1.25, 0.36, -hx, 5.5, 0);
          b.box('frameBlack', 0.5, 0.05, 0.22, -hx, 5.98, 0.24); // soyabon
          b.sphere(TL[ax + 'r'], 0.12, -hx, 5.9, 0.16, { seg: 8, segY: 6 });
          b.sphere(TL[ax + 'y'], 0.12, -hx, 5.5, 0.16, { seg: 8, segY: 6 });
          b.sphere(TL[ax + 'g'], 0.12, -hx, 5.1, 0.16, { seg: 8, segY: 6 });
        }
        // ko'cha nomi taxtasi: kesib o'tiladigan ko'chaning nomi (ikki tomonida)
        const name = ax === 'ns' ? STREETS_Z[zi] : names[xi];
        b.box('frameBlack', 3.3, 0.66, 0.05, -2.0, 5.62, 0);
        b.add(signPlane(name), signAtlas(), { x: -2.0, y: 5.62, z: 0.03, ownUV: true });
        b.add(signPlane(name), signAtlas(), { x: -2.0, y: 5.62, z: -0.03, ry: Math.PI, ownUV: true });
        b.box('lampPole', 0.05, 0.3, 0.05, -1.0, 6.05, 0);
        b.box('lampPole', 0.05, 0.3, 0.05, -3.0, 6.05, 0);
        b.pop();
      }
    })
  );
}

/** Matnli material (kanvas tekstura) */
export function canvasMat(w, h, draw, emissive = 0) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive });
  m.userData.ownUV = true;
  return m;
}

// Yashil ko'cha nomi taxtalari: hamma nomlar bitta rasmda (bitta material — kam chizish buyrug'i)
const SIGN_NAMES = [...new Set([...STREETS_Z, ...STREETS_X, ...STREETS_W])];
const SIGN_COLS = 2,
  SIGN_ROWS = Math.ceil(SIGN_NAMES.length / SIGN_COLS);
let _signs = null;
function signAtlas() {
  if (_signs) return _signs;
  const W = 640,
    H = 120;
  _signs = canvasMat(
    W * SIGN_COLS,
    H * SIGN_ROWS,
    (g) => {
      SIGN_NAMES.forEach((name, i) => {
        g.save();
        g.translate((i % SIGN_COLS) * W, Math.floor(i / SIGN_COLS) * H);
        g.fillStyle = '#17633a';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#f2f2ea';
        g.lineWidth = 6;
        g.strokeRect(9, 9, W - 18, H - 18);
        g.fillStyle = '#ffffff';
        g.font = '700 52px Manrope, "Segoe UI", Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(name, W / 2, H / 2 + 3, W - 50);
        g.restore();
      });
    },
    0.12
  );
  return _signs;
}
function signPlane(name) {
  const i = SIGN_NAMES.indexOf(name);
  const g = new THREE.PlaneGeometry(3.2, 0.6);
  const uv = g.attributes.uv;
  const c = i % SIGN_COLS,
    r = Math.floor(i / SIGN_COLS);
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (c + uv.getX(k)) / SIGN_COLS, 1 - (r + 1 - uv.getY(k)) / SIGN_ROWS);
  return g;
}

// ─────────── Mahalla darvozalari (ko'cha ustidagi ravoq, ustida mahalla nomi) ───────────
// axis 'x' — yo'l x bo'ylab ketgan (z = road), ravoq x = at nuqtada; axis 'z' — aksincha
// (joylari trotuar daraxtlari orasiga to'g'ri keladi)
const GATES = [
  { id: 'chinorli', axis: 'x', road: ROADS_Z[2], at: -2.5 * SPACING - 28 },
  { id: 'yangiobod', axis: 'x', road: ROADS_Z[2], at: 2.5 * SPACING + 28 },
  { id: 'bogishamol', axis: 'x', road: ROADS_Z[3], at: -1.5 * SPACING - 20 },
  { id: 'oqtepa', axis: 'x', road: ROADS_Z[3], at: 1.5 * SPACING + 20 },
  { id: 'navroz', axis: 'z', road: ROADS_X[5], at: -1.5 * SPACING - 20 },
  { id: 'markaz', axis: 'z', road: ROADS_X[4], at: 1.5 * SPACING - 20 },
  { id: 'yangishahar', axis: 'x', road: ROADS_Z[2], at: -574 },
  { id: 'yangishahar', axis: 'x', road: ROADS_Z[3], at: -574 },
];
/** Darvoza yaqinidami (chiroq ustunlari qo'yilmaydi) */
const nearGate = (x, z) => GATES.some((G) => (G.axis === 'x' ? Math.abs(x - G.at) < 5 && Math.abs(z - G.road) < 14 : Math.abs(z - G.at) < 5 && Math.abs(x - G.road) < 14));

function buildMahallaGates(b) {
  const tile = matVariant('trimWhite', 0x1f8fa8, { roughness: 0.3, metalness: 0.15 }); // moviy koshin
  const gold = matVariant('trimWhite', 0xd2a548, { roughness: 0.3, metalness: 0.75 });
  const stone = matVariant('trimWhite', 0xe6d6b8, { roughness: 0.7 });
  const half = ROAD_W / 2 + 0.7; // ustunlar trotuar chetida (yo'lak va piyodalarga xalaqit bermaydi)
  for (const G of GATES) {
    const M = MAHALLAS.find((m) => m.id === G.id);
    const sm = canvasMat(
      1400,
      150,
      (g, w, h) => {
        g.fillStyle = '#123a66';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#d9b25a';
        g.lineWidth = 7;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.lineWidth = 2;
        g.strokeRect(24, 24, w - 48, h - 48);
        // naqsh: ikki chetida sakkiz qirrali yulduz
        for (const x of [70, w - 70]) {
          g.save();
          g.translate(x, h / 2);
          g.fillStyle = '#d9b25a';
          for (let k = 0; k < 2; k++) {
            g.rotate(Math.PI / 4);
            g.fillRect(-22, -22, 44, 44);
          }
          g.fillStyle = '#123a66';
          g.beginPath();
          g.arc(0, 0, 12, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        g.fillStyle = '#f7e7bf';
        g.font = '800 78px Manrope, "Segoe UI", Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.letterSpacing = '10px';
        g.fillText(`${M.name.toUpperCase()} MAHALLASI`, w / 2, h / 2 + 4, w - 220);
      },
      0.2
    );
    const [x, z, ry] = G.axis === 'x' ? [G.at, G.road, Math.PI / 2] : [G.road, G.at, 0];
    b.push(x, SW_H, z, ry);
    // lokal: ravoq x bo'ylab (yo'l kengligi), yo'l lokal z bo'ylab o'tadi
    for (const s of [-1, 1]) {
      b.box(stone, 1.7, 0.7, 1.7, s * half, 0.35, 0);
      b.box(tile, 1.1, 8.6, 1.1, s * half, 0.7 + 4.3, 0);
      for (const y of [2.2, 6.4]) b.box(gold, 1.18, 0.12, 1.18, s * half, y, 0);
      b.box(stone, 1.5, 0.4, 1.5, s * half, 9.5, 0);
      b.sphere(tile, 0.75, s * half, 10.1, 0, { seg: 16, segY: 10 });
      b.cyl(gold, 0.03, 0.07, 1.1, s * half, 11.2, 0, 8);
      b.sphere(gold, 0.13, s * half, 11.8, 0, { seg: 8, segY: 6 });
      // to'siq sifatida (mashina va o'yinchi ustundan o'tib ketmasin)
      const wx = x + Math.cos(ry) * s * half,
        wz = z - Math.sin(ry) * s * half;
      SKYLINE_BOXES.push({ x1: wx - 0.9, x2: wx + 0.9, z1: wz - 0.9, z2: wz + 0.9 });
    }
    const span = half * 2 + 1.1;
    b.box(stone, span, 1.9, 0.9, 0, 8.6, 0);
    b.box(gold, span + 0.2, 0.14, 1.0, 0, 7.6, 0);
    b.box(gold, span + 0.2, 0.14, 1.0, 0, 9.6, 0);
    // o'rtadagi ravoq tepasi (kichik gumbaz)
    b.box(stone, 4.2, 1.0, 0.9, 0, 10.05, 0);
    b.add(new THREE.SphereGeometry(1.25, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), tile, { x: 0, y: 10.55, z: 0 });
    b.cyl(gold, 0.04, 0.09, 1.4, 0, 12.3, 0, 8);
    b.sphere(gold, 0.16, 0, 13.0, 0, { seg: 8, segY: 6 });
    // nom taxtasi ikki tomonda
    b.add(new THREE.PlaneGeometry(span - 1.4, 1.5), sm, { x: 0, y: 8.6, z: 0.46, ownUV: true });
    b.add(new THREE.PlaneGeometry(span - 1.4, 1.5), sm, { x: 0, y: 8.6, z: -0.46, ry: Math.PI, ownUV: true });
    b.pop();
  }
}

export function sidewalkRing(b, cx, cz, inner, outer) {
  const w = outer - inner,
    o = (inner + outer) / 2;
  b.box('sidewalk', outer * 2, SW_H, w, cx, SW_H / 2, cz - o);
  b.box('sidewalk', outer * 2, SW_H, w, cx, SW_H / 2, cz + o);
  b.box('sidewalk', w, SW_H, inner * 2, cx - o, SW_H / 2, cz);
  b.box('sidewalk', w, SW_H, inner * 2, cx + o, SW_H / 2, cz);
  // bordyur
  const c = 0.16;
  b.box('curb', outer * 2, SW_H + 0.03, c, cx, (SW_H + 0.03) / 2, cz - outer + c / 2);
  b.box('curb', outer * 2, SW_H + 0.03, c, cx, (SW_H + 0.03) / 2, cz + outer - c / 2);
  b.box('curb', c, SW_H + 0.03, outer * 2, cx - outer + c / 2, (SW_H + 0.03) / 2, cz);
  b.box('curb', c, SW_H + 0.03, outer * 2, cx + outer - c / 2, (SW_H + 0.03) / 2, cz);
}

function buildSidewalks(b) {
  const inner = PLOT_W / 2,
    outer = inner + SIDEWALK_W;
  for (const bl of [...BLOCKS, PARK]) sidewalkRing(b, bl.x, bl.z, inner, outer);
  // shahar tashqarisidagi trotuarlar
  const w = SIDEWALK_W;
  const zLen = EDGE - EDGE_N,
    zMid = (EDGE + EDGE_N) / 2;
  b.box('sidewalk', (EDGE_X + w) * 2, SW_H, w, 0, SW_H / 2, EDGE_N - w / 2);
  sideStrip(b, -EDGE_X - w, -EDGE_X, EDGE_N, EDGE); // yangi shaharga ketadigan yo'llar og'zida — ochiq
  b.box('sidewalk', w, SW_H, zLen, EDGE_X + w / 2, SW_H / 2, zMid);
}

/** z bo'ylab trotuar (x1…x2 kenglikda): bog'lovchi yo'llar kesib o'tadigan joyda uziladi */
export function sideStrip(b, x1, x2, z1, z2) {
  const cuts = LINK_Z.map((l) => ({ x1: -1e4, x2: 1e4, z1: l - ROAD_W / 2, z2: l + ROAD_W / 2 }));
  b.ground('sidewalk', x1, x2, z1, z2, SW_H, SW_H, cuts);
}

export function lamp(b, x, z, ry) {
  if (nearGate(x, z)) return;
  const y0 = SW_H;
  b.cyl('lampPole', 0.07, 0.11, 7, x, y0 + 3.5, z, 10);
  b.cyl('lampPole', 0.16, 0.18, 0.4, x, y0 + 0.2, z, 10);
  b.push(x, y0, z, ry);
  b.box('lampPole', 0.08, 0.08, 1.6, 0, 6.9, 0.75);
  b.box('lampPole', 0.36, 0.12, 0.7, 0, 6.85, 1.5);
  b.box('lampHead', 0.3, 0.03, 0.6, 0, 6.78, 1.5);
  b.pop();
  addLamp(x + Math.sin(ry) * 1.5, z + Math.cos(ry) * 1.5, y0 + 6.78, 6.9, 15, 140);
}

function buildLamps(b) {
  lampGrid(b, ROADS_X, ROADS_Z);
}

/** Ko'cha chiroqlari: har kvartal tomonida, yo'lning ikki tomonida navbatma-navbat */
export function lampGrid(b, X, Z) {
  const xs = [...X].sort((p, q) => p - q),
    zs = [...Z].sort((p, q) => p - q);
  const off = ROAD_W / 2 + 0.6;
  const STEP = 26;
  const clear = ROAD_W / 2 + 6; // chorrahadan (svetofor, zebra) uzoqroqda
  const near = (list, v) => list.some((c) => Math.abs(c - v) < clear);
  for (const zr of zs)
    for (let i = 0; i < xs.length - 1; i++)
      for (let x = xs[i] + clear; x <= xs[i + 1] - clear; x += STEP) {
        if (!near(xs, x)) lamp(b, x, zr - off, 0);
        if (!near(xs, x + STEP / 2)) lamp(b, x + STEP / 2, zr + off, Math.PI);
      }
  for (const xr of xs)
    for (let i = 0; i < zs.length - 1; i++)
      for (let z = zs[i] + clear; z <= zs[i + 1] - clear; z += STEP) {
        if (!near(zs, z + STEP / 2)) lamp(b, xr - off, z + STEP / 2, Math.PI / 2);
        if (!near(zs, z)) lamp(b, xr + off, z, -Math.PI / 2);
      }
}

export function bench(b, x, y, z, ry) {
  b.push(x, y, z, ry);
  for (let i = 0; i < 4; i++) b.box('benchWood', 1.8, 0.04, 0.1, 0, 0.45, -0.18 + i * 0.12);
  for (let i = 0; i < 3; i++) b.box('benchWood', 1.8, 0.1, 0.03, 0, 0.62 + i * 0.12, -0.27, 0, { rx: -0.15 });
  for (const sx of [-0.75, 0.75]) {
    b.box('metalBlack', 0.06, 0.45, 0.5, sx, 0.225, -0.02);
    b.box('metalBlack', 0.06, 0.5, 0.05, sx, 0.7, -0.29);
  }
  b.pop();
}

function buildPark(b, trees, r) {
  const { x, z, size } = PARK;
  const h = size / 2;
  b.ground('lawn', x - h, x + h, z - h, z + h, 0.02, 0, HOLES);
  // yo'laklar
  b.box('pavers', size, 0.05, 3.2, x, 0.045, z);
  b.box('pavers', 3.2, 0.05, size, x, 0.045, z);
  // o'rtada Markaz Tower turadi (city.js buildTower) — atrofida skameykalar va kichik suv havzalari
  for (const s of [-1, 1]) {
    bench(b, x + s * 21.5, 0.08, z - 6, (s * Math.PI) / 2);
    bench(b, x + s * 21.5, 0.08, z + 6, (s * Math.PI) / 2);
    bench(b, x - (s > 0 ? 4 : 6), 0.08, z + s * (s > 0 ? 20.4 : 21.5), s > 0 ? 0 : Math.PI); // janubda — metro zinasi yonida
    bench(b, x + 6, 0.08, z + s * 21.5, s > 0 ? 0 : Math.PI);
    // binoning yon tomonlaridagi uzun suv havzalari
    b.box('fountainStone', 2.6, 0.5, 8, x + s * 24.2, 0.25, z + 12);
    b.box('poolWater', 2.0, 0.05, 7.4, x + s * 24.2, 0.48, z + 12);
  }
  // gulzorlar va daraxtlar
  for (const [qx, qz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cx = x + qx * h * 0.8,
      cz = z + qz * h * 0.8;
    b.add(new THREE.CylinderGeometry(3, 3.1, 0.3, 32), 'curb', { x: cx, y: 0.15, z: cz });
    b.add(new THREE.CircleGeometry(2.85, 32), 'soil', { x: cx, y: 0.31, z: cz, rx: -Math.PI / 2 });
    for (let k = 0; k < 40; k++) {
      const a = r() * Math.PI * 2,
        rr = Math.sqrt(r()) * 2.6;
      b.sphere(['flowerRed', 'flowerYellow', 'flowerWhite'][k % 3], 0.13, cx + Math.cos(a) * rr, 0.42, cz + Math.sin(a) * rr, { seg: 6, segY: 4 });
    }
    trees.add('round', cx, cz, 1.15, 0.3);
    for (let k = 0; k < 3; k++) trees.add('bush', x + qx * (21 - r() * 12), z + qz * (h - 2), 0.9);
  }
  // park chiroqlari
  for (const [dx, dz] of [
    [-12, -22],
    [12, 22],
    [-22, 12],
    [22, -12],
  ]) {
    b.cyl('lampPole', 0.06, 0.08, 3.6, x + dx + 2.2, 1.8, z + dz + 2.2, 8);
    b.sphere('lampHead', 0.25, x + dx + 2.2, 3.7, z + dz + 2.2, { seg: 12, segY: 8 });
    addLamp(x + dx + 2.2, z + dz + 2.2, 3.7, 3.6, 8, 24);
  }
}

function buildWaterfront(b, trees, r) {
  const z1 = EDGE,
    z2 = SHORE_Z - 2;
  const X = EDGE_X + 60;
  // sohil bo'yi maydoni
  b.ground('stoneSlabs', -X, X, z1, z2, SW_H, SW_H, HOLES);
  // dengiz devori
  b.box('fountainStone', X * 2, 2.0, 2, 0, -0.8, z2 + 1);
  b.box('fountainStone', X * 2, 0.12, 2.3, 0, 0.26, z2 + 1);
  // panjara
  for (let x = -X + 1; x < X; x += 2.5) b.box('metalRail', 0.05, 1.05, 0.05, x, 0.8, z2 + 1.6);
  b.box('metalRail', X * 2, 0.06, 0.08, 0, 1.32, z2 + 1.6);
  b.box('metalRail', X * 2, 0.02, 0.02, 0, 0.95, z2 + 1.6);
  b.box('metalRail', X * 2, 0.02, 0.02, 0, 0.6, z2 + 1.6);
  // sohilning ikki chetida qumli plyaj
  for (const s of [-1, 1]) {
    b.flat('sand', 1500, z2 - z1 + 4, s * (X + 750), 0.03, (z1 + z2) / 2 + 2);
    b.add(new THREE.PlaneGeometry(1500, 18), 'sand', { x: s * (X + 750), y: -0.45, z: z2 + 10, rx: -Math.PI / 2 + 0.06 });
  }
  // palmalar, skameykalar, chiroqlar
  // City Mall va avtomoyka atrofida palma o'smaydi (devor/kirish yo'lini to'smasin)
  const free = (x) => Math.abs(x - MALL.x) > MALL.w / 2 + 4 && Math.abs(x - CARWASH.x) > CARWASH.len / 2 + 6;
  for (let x = -X + 8; x < X; x += 16) {
    if (Math.abs(x - TOWER.x) < TOWER.w / 2 + 6) continue;
    if (free(x)) trees.add('palm', x, z2 - 3, 1, SW_H);
    // restoran va oshxona eshigi, AZS kirish yo'li oldida emas
    if (Math.abs(x + 8 - RESTAURANT.x) > RESTAURANT.w / 2 && Math.abs(x + 8 - OSHXONA.x) > OSHXONA.w / 2 && !nearAzs(x + 8, z1 + 3, 1) && free(x + 8))
      trees.add('palm', x + 8, z1 + 3, 0.9, SW_H);
    bench(b, x + 4, SW_H, z2 - 1.2, Math.PI);
  }
  for (let x = -X + 4; x < X; x += 20) {
    b.cyl('lampPole', 0.07, 0.1, 4.2, x, SW_H + 2.1, z2 - 0.5, 10);
    b.sphere('lampHead', 0.28, x, SW_H + 4.35, z2 - 0.5, { seg: 12, segY: 8 });
    addLamp(x, z2 - 0.5, SW_H + 4.35, 4.35, 10, 32);
  }
}

function buildOutskirts(trees, r) {
  // shahar tashqarisidagi o'rmon
  const RA = { x1: RACE.cx - RACE.half - RACE.r - 25, x2: RACE.cx + RACE.half + RACE.r + 25, z1: RACE.cz - RACE.r - 40, z2: EDGE_N };
  const zLast = ROADS_Z[ROADS_Z.length - 1];
  const W = { x1: WEST_EDGE.x1 - 12, x2: WEST_EDGE.x2 + 12 };
  const S = STADIUM;
  for (let i = 0; i < 3100; i++) {
    const x = -1090 + r() * 1990,
      z = EDGE_N + 10 - Math.pow(r(), 1.4) * 520 + (r() < 0.5 ? r() * 680 : 0);
    if (Math.abs(x) < EDGE_X + 8 && z > EDGE_N - 8) continue;
    if (x > W.x1 && x < W.x2 && z > EDGE_N - 14) continue; // yangi shahar
    if (x < -EDGE_X && x > W.x1 && LINK_Z.some((l) => Math.abs(z - l) < 18)) continue; // bog'lovchi yo'llar
    if (((x - S.x) / (S.a + 18)) ** 2 + ((z - S.z) / (S.b + 18)) ** 2 < 1 || (x > S.plaza.x1 - 4 && x < S.plaza.x2 + 4 && z > S.plaza.z1 - 4 && z < -40)) continue; // stadion
    if (z > EDGE + SIDEWALK_W - 2) continue;
    if (nearAzs(x, z, 5)) continue; // yoqilg'i shoxobchalari
    if (x > BUSINESS_AREA.x1 - 6 && x < BUSINESS_AREA.x2 + 6 && z > BUSINESS_AREA.z1 - 6 && z < BUSINESS_AREA.z2 + 6) continue;
    if (x > RA.x1 && x < RA.x2 && z > RA.z1 && z < RA.z2) continue;
    if (Math.abs(x - BRIDGE.x) < 16 && z > EDGE - 20) continue;
    if (x < -EDGE_X + 10 && x > BRIDGE.x - 14 && z > zLast - ROAD_W && z < EDGE + 6) continue; // ko'prikka yo'l
    if (Math.abs(x - RACE_ROAD_X) < ROAD_W && z > RA.z2 - 70 && z < EDGE_N) continue; // trassaga yo'l
    trees.add(r() < 0.35 ? 'tall' : 'round', x, z, 0.9 + r() * 0.5);
  }
  // ko'cha bo'yidagi daraxtlar (trotuarlarda)
  for (const bl of [...BLOCKS, PARK, ...WEST_BLOCKS]) {
    const o = PLOT_W / 2 + SIDEWALK_W - 0.9;
    for (let s = -24; s <= 24; s += 16) {
      trees.add('round', bl.x + s, bl.z - o, 0.75, SW_H);
      trees.add('round', bl.x + s + 8, bl.z + o, 0.75, SW_H);
      trees.add('round', bl.x - o, bl.z + s + 8, 0.75, SW_H);
      trees.add('round', bl.x + o, bl.z + s, 0.75, SW_H);
    }
  }
}

function buildSkyline(b, r) {
  // Ko'lning narigi qirg'og'idagi osmono'par binolar
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 1700;
    const z = FAR_SHORE + 38 + r() * 380;
    const center = Math.exp(-Math.pow(x / 500, 2));
    const h = 25 + r() * 70 + center * r() * 150;
    const w = 18 + r() * 26,
      d = 18 + r() * 26;
    if (x < BRIDGE.x + 135) continue; // g'arb tomonda qishloq va dalalar
    SKYLINE_BOXES.push({ x1: x - w / 2 - 2, x2: x + w / 2 + 2, z1: z - d / 2 - 2, z2: z + d / 2 + 2 });
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    // UV: 1 deraza ≈ 3 m
    for (let f = 0; f < 6; f++) {
      const faceW = f < 2 ? d : w;
      for (let k = 0; k < 4; k++) {
        const idx = f * 4 + k;
        if (f === 2 || f === 3) uv.setXY(idx, 0.01, 0.99);
        else uv.setXY(idx, uv.getX(idx) * (faceW / 48) + r() * 0, uv.getY(idx) * (h / 96));
      }
    }
    b.add(geo, 'skyline', { x, y: 0.4 + h / 2, z, ry: (r() - 0.5) * 0.3, ownUV: true });
    if (h > 120) b.box('lampHead', 1, 3, 1, x, h + 2, z);
    // suvda aks etadigan neon chiziqlar (shaharga qaragan tomonda)
    if (h > 70) {
      const n = ['neonPink', 'neonCyan', 'neonViolet', 'neonAmber'][i % 4];
      b.box(n, 0.7, h * 0.9, 0.7, x - w * 0.3, h * 0.5, z - d / 2 - 0.5);
      if (i % 2) b.box(n, 0.7, h * 0.7, 0.7, x + w * 0.24, h * 0.4, z - d / 2 - 0.5);
    }
  }
}

// ─────────── Ko'prik (narigi viloyatga) — ilonsimon, to'lqinli ───────────
function buildBridge(b) {
  const B = BRIDGE;
  // shahar janubiy yo'lidan (Sohil ko'chasi davomi) ko'prikka olib boruvchi yo'l
  const zs = ROADS_Z[ROADS_Z.length - 1];
  const cx1 = ROADS_X[0] - ROAD_W / 2,
    cx2 = B.x - ROAD_W / 2;
  b.flat('asphalt', cx1 - cx2, ROAD_W, (cx1 + cx2) / 2, 0.021, zs);
  roadMarkings(b, 'x', (cx1 + cx2 + ROAD_W) / 2, zs, cx1 - cx2 - ROAD_W);
  b.flat('asphalt', B.w, B.z1 - zs + 6, B.x, 0.021, (B.z1 + zs) / 2);
  const P = (z) => new THREE.Vector3(bridgeX(z), bridgeDeck(z), z);
  const head = (z) => {
    const a = P(z - 1),
      c = P(z + 1);
    return Math.atan2(c.x - a.x, c.z - a.z);
  };
  /** a→c oralig'iga quti (yo'nalish va qiyalik bo'yicha), side — yon tomonga siljish, dy — balandlik */
  const seg = (key, w, h, a, c, side = 0, dy = 0, extra = 0.35) => {
    const dx = c.x - a.x,
      dz = c.z - a.z,
      dyy = c.y - a.y;
    const hl = Math.hypot(dx, dz);
    const ry = Math.atan2(dx, dz),
      rx = -Math.atan2(dyy, hl);
    b.box(key, w, h, Math.hypot(hl, dyy) + extra, (a.x + c.x) / 2 + Math.cos(ry) * side, (a.y + c.y) / 2 + dy, (a.z + c.z) / 2 - Math.sin(ry) * side, ry, { rx, order: 'YXZ' });
  };
  // yo'l qismi: kichik bo'laklar egri chiziq bo'ylab
  const STEP = 3;
  let i = 0;
  for (let z = B.z1; z < B.z2 - 0.01; z += STEP, i++) {
    const a = P(z),
      c = P(Math.min(B.z2, z + STEP));
    seg('concrete', B.w, 0.8, a, c, 0, -0.42);
    seg('asphalt', B.w - 3, 0.04, a, c, 0, 0.0);
    if (i % 2 === 0 && z > B.z1 + 4 && z < B.z2 - 6) seg('roadLine', 0.16, 0.03, a, c, 0, 0.03, -0.2);
    for (const s of [-1, 1]) {
      seg('curb', 1.4, 0.25, a, c, s * (B.w / 2 - 0.9), 0.12);
      if (z > B.z1 + 6 && z < B.z2 - 8) {
        seg('metalRail', 0.12, 1.1, a, c, s * (B.w / 2 - 0.3), 0.55);
        seg(s > 0 ? 'neonCyan' : 'neonPink', 0.07, 0.07, a, c, s * (B.w / 2 - 0.4), 1.12, 0.45); // panjara ustidagi LED chiziq
      }
    }
  }
  // chiroqlar
  for (let z = B.z1 + B.ramp + 10; z < B.z2 - B.ramp; z += 30) {
    const p = P(z),
      ry = head(z);
    for (const s of [-1, 1]) {
      const ox = Math.cos(ry) * s,
        oz = -Math.sin(ry) * s;
      const e = B.w / 2 - 0.3;
      b.cyl('lampPole', 0.08, 0.1, 6, p.x + ox * e, p.y + 3, p.z + oz * e, 8);
      b.box('lampHead', 0.8, 0.05, 0.3, p.x + ox * (e - 0.6), p.y + 6, p.z + oz * (e - 0.6), ry + Math.PI / 2);
      addLamp(p.x + ox * (e - 0.6), p.z + oz * (e - 0.6), p.y + 6, 5.8, 11, 70);
    }
  }
  // tayanch ustunlar (suvdan yo'lgacha)
  for (let z = B.z1 + B.ramp + 20; z < B.z2 - B.ramp; z += 36) {
    const p = P(z);
    const top = p.y - 0.8,
      bot = -4;
    b.box('fountainStone', 3.2, top - bot, 3.2, p.x, (top + bot) / 2, p.z, head(z));
  }
  // ikki pilon va vantlar (vantli ko'prik) — egri yo'lga moslab buriladi
  for (const zp of [B.z1 + 160, B.z2 - 160]) {
    const p = P(zp),
      ry = head(zp);
    const leg = B.w / 2 + 0.9;
    const lat = (s, d) => new THREE.Vector3(Math.cos(ry) * s * d, 0, -Math.sin(ry) * s * d);
    for (const s of [-1, 1]) {
      const q = p.clone().add(lat(s, leg));
      b.box('towerFrame', 1.4, 45, 2, q.x, 45 / 2 - 4, q.z, ry);
    }
    b.box('towerFrame', B.w + 3.2, 1.6, 2, p.x, 40, p.z, ry);
    for (const s of [-1, 1]) {
      const topP = p.clone().add(lat(s, leg)).setY(38);
      for (let k = 1; k <= 6; k++)
        for (const dz of [-1, 1]) {
          const zt = zp + dz * k * 11;
          const d = P(zt),
            r2 = head(zt);
          const anchor = new THREE.Vector3(d.x + Math.cos(r2) * s * leg, d.y + 0.5, d.z - Math.sin(r2) * s * leg);
          seg('metalRail', 0.06, 0.06, topP, anchor, 0, 0, 0);
        }
    }
  }
  // narigi qirg'oqda qishloqqa yo'l
  b.flat('asphalt', 10, VILLAGE_ROADS_Z[0] - B.z2 + 6, B.x, 0.03, (B.z2 + VILLAGE_ROADS_Z[0]) / 2);
}

// ─────────── Qishloq: tuproq yo'llar, yo'laklar, dalalar ───────────
function buildVillage(b, trees, r) {
  const dirt = matVariant('sand', 0xa88a63);
  const x0 = VILLAGE_ROADS_X[0],
    x1 = VILLAGE_ROADS_X[VILLAGE_ROADS_X.length - 1];
  const z0 = VILLAGE_ROADS_Z[0],
    z1 = VILLAGE_ROADS_Z[VILLAGE_ROADS_Z.length - 1];
  for (const z of VILLAGE_ROADS_Z) b.flat(dirt, x1 - x0 + 8, 8, (x0 + x1) / 2, 0.04, z);
  for (const x of VILLAGE_ROADS_X) b.flat(dirt, 8, z1 - z0 + 8, x, 0.045, (z0 + z1) / 2);
  const inner = PLOT_W / 2,
    outer = inner + 2.2;
  for (const bl of VILLAGE_ALL) {
    const w = outer - inner,
      o = (inner + outer) / 2;
    for (const [dx, dz, bw, bd] of [
      [0, -o, outer * 2, w],
      [0, o, outer * 2, w],
      [-o, 0, w, inner * 2],
      [o, 0, w, inner * 2],
    ])
      b.box('pavers', bw, 0.1, bd, bl.x + dx, 0.05, bl.z + dz);
  }
  // dalalar (bug'doy va ko'kat yo'laklari)
  const crops = [matVariant('lawn', 0xe3cf86), matVariant('lawn', 0x9cbf6a), matVariant('lawn', 0xc8a96a), matVariant('lawn', 0x7fa65a)];
  for (let i = 0; i < 18; i++) {
    const fx = FIELDS_X - (i % 3) * 95 + r() * 10,
      fz = FAR_SHORE + 38 + Math.floor(i / 3) * 70 + r() * 10;
    const m = crops[Math.floor(r() * crops.length)];
    for (let s = 0; s < 6; s++) b.flat(m, 80, 8, fx, 0.05, fz + s * 10 - 25);
  }
  // qishloq atrofidagi daraxtlar va mevali bog'lar (yaylovlar, dalalar va tepaliklar hududidan tashqarida)
  const inPasture = (x, z) => PASTURES.some((p) => x > p.x1 - 6 && x < p.x2 + 6 && z > p.z1 - 6 && z < p.z2 + 6);
  const inOffroad = (x, z) => x > OFFROAD.x1 - 2 && x < OFFROAD.x2 + 2 && z > OFFROAD.z1 - 2 && z < OFFROAD.z2 + 2;
  for (let i = 0; i < 900; i++) {
    const x = WORLD.x1 + 8 + r() * (BRIDGE.x + 125 - WORLD.x1),
      z = FAR_SHORE + 20 + r() * (WORLD.z2 + 160 - FAR_SHORE);
    const inVillage = x > x0 - 12 && x < x1 + 12 && z > z0 - 12 && z < z1 + 12;
    const inFields = x < FIELDS_X + 55 && x > FIELDS_X - 240 && z < FAR_SHORE + 448;
    const onBeach = x > BEACH.x1 - 6 && x < BEACH.x2 + 6 && z < BEACH.z2 + 18; // plyaj va qishloqqa yo'lakchalar
    if (inVillage || inFields || onBeach || inPasture(x, z) || inOffroad(x, z) || nearAzs(x, z, 5) || Math.abs(x - BRIDGE.x) < 12) continue;
    trees.add(r() < 0.3 ? 'tall' : 'round', x, z, 0.85 + r() * 0.5);
  }
  for (const bl of VILLAGE_ALL) {
    const o = PLOT_W / 2 + 1.5;
    for (let s = -20; s <= 20; s += 20) trees.add('round', bl.x + s, bl.z - o, 0.7, 0.1);
  }
  // ko'prikdan tushganda qishloq darvozasi (yog'och ravoq, ustida nomi)
  const gz = z0 - 14,
    gx = BRIDGE.x;
  const wood = matVariant('deckWood', 0x7a5536);
  for (const s of [-1, 1]) {
    b.box(wood, 0.5, 6.2, 0.5, gx + s * 6.4, 3.1, gz);
    b.box('fountainStone', 0.9, 0.6, 0.9, gx + s * 6.4, 0.3, gz);
    SKYLINE_BOXES.push({ x1: gx + s * 6.4 - 0.6, x2: gx + s * 6.4 + 0.6, z1: gz - 0.6, z2: gz + 0.6 });
  }
  b.box(wood, 14.4, 0.45, 0.6, gx, 6.1, gz);
  b.box(matVariant('roofTiles', 0x9a4a32), 15.6, 0.25, 1.6, gx, 6.5, gz);
  const sign = canvasMat(
    1024,
    200,
    (g, w, h) => {
      g.fillStyle = '#3b2a1c';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d9b77a';
      g.lineWidth = 10;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#f3e3bf';
      g.font = '800 92px Manrope, "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText("BOG'LI QISHLOQ", w / 2, h / 2 + 4, w - 70);
    },
    0.15
  );
  for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(9, 1.75), sign, { x: gx, y: 5.0, z: gz + s * 0.32, ry: s > 0 ? 0 : Math.PI });
  b.box(wood, 9.4, 0.12, 0.5, gx, 4.08, gz);
}

// ─────────── Biznes markazi maydoni ───────────
function buildBusinessPlaza(b, trees) {
  const A = BUSINESS_AREA;
  b.ground('stoneSlabs', A.x1, A.x2, A.z1, A.z2, 0.15, 0.15, HOLES);
  // binolar orasidagi yo'l va daraxtlar
  const mx = (BUSINESS[0].x + BUSINESS[1].x) / 2;
  b.flat('asphalt', 10, A.z2 - A.z1 - 4, mx, 0.16, (A.z1 + A.z2) / 2);
  for (let z = A.z1 + 8; z < A.z2; z += 16) {
    trees.add('round', mx - 8, z, 0.8, 0.15);
    trees.add('round', mx + 8, z + 8, 0.8, 0.15);
  }
  for (const bz of BUSINESS) bench(b, bz.x - bz.w / 2 - 4, 0.15, bz.z, Math.PI / 2);
}

// ─────────── Poyga trassasi ───────────
function buildRaceTrack(b, trees, r) {
  const { cx, cz, half, r: R, w } = RACE;
  // to'g'ri qismlar
  for (const s of [-1, 1]) b.flat('asphalt', half * 2, w, cx, 0.03, cz + s * R);
  // burilishlar (yarim halqalar)
  for (const s of [-1, 1]) {
    const g = new THREE.RingGeometry(R - w / 2, R + w / 2, 72, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI);
    b.add(g, 'asphalt', { x: cx + s * half, y: 0.031, z: cz, rx: -Math.PI / 2 });
  }
  // qizil-oq bordyurlar
  const red = matVariant('trimWhite', 0xc62828);
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      for (let x = -half; x < half; x += 4) b.box((x / 4) % 2 ? red : 'trimWhite', 4, 0.12, 0.8, cx + x + 2, 0.06, cz + s * R + e * (w / 2 + 0.4));
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const rad = R + e * (w / 2 + 0.4);
      const n = Math.round((Math.PI * rad) / 4);
      for (let k = 0; k < n; k++) {
        const a = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + ((k + 0.5) / n) * Math.PI;
        b.box(k % 2 ? red : 'trimWhite', 0.8, 0.12, (Math.PI * rad) / n, cx + s * half + Math.cos(a) * rad, 0.06, cz - Math.sin(a) * rad, a);
      }
    }
  // o'rta chiziq (uzuq-uzuq) — to'g'ri yo'llarda
  for (const s of [-1, 1]) for (let x = -half + 6; x < half - 6; x += 12) b.flat('roadLine', 5, 0.22, cx + x + 2.5, 0.04, cz + s * R);
  // start/finish chizig'i (shaxmat)
  for (let i = 0; i < w; i++) for (let j = 0; j < 2; j++) b.flat((i + j) % 2 ? 'trimWhite' : 'metalBlack', 1, 1, cx - 0.5 + j, 0.04, cz + R - w / 2 + 0.5 + i);
  // start joylari (oq ramkalar)
  for (const [dx, dz] of [[-4, -5], [-4, 5], [-14, -5], [-14, 5], [-24, -5], [-24, 5]]) {
    b.flat('roadLine', 0.2, 2.6, cx + dx + 2.2, 0.04, cz + R + dz);
    b.flat('roadLine', 4.4, 0.2, cx + dx, 0.04, cz + R + dz - 1.3);
    b.flat('roadLine', 4.4, 0.2, cx + dx, 0.04, cz + R + dz + 1.3);
  }
  // start darvozasi
  for (const e of [-1, 1]) b.box('towerFrame', 0.6, 7, 0.6, cx, 3.5, cz + R + e * (w / 2 + 1.2));
  b.box('frameBlack', 1.2, 1.4, w + 3, cx, 7.2, cz + R);
  b.box('lampHead', 1.25, 0.5, w, cx, 7.2, cz + R);
  // tomoshabinlar tribunasi
  for (let k = 0; k < 6; k++) b.box('concrete', 200, 0.5, 1.2, cx, 0.5 + k * 0.6, cz - R - w / 2 - 6 - k * 1.2);
  b.box('frameBlack', 204, 0.3, 9, cx, 5.2, cz - R - w / 2 - 9);
  // tribunadagi rangli o'rindiqlar (har pog'onada)
  const seatsR = [matVariant('trimWhite', 0xc62828), matVariant('trimWhite', 0x2d77b8), matVariant('trimWhite', 0xf2c230)];
  for (let k = 0; k < 6; k++) for (let x = -96; x < 96; x += 24) b.box(seatsR[(k + x / 24 + 8) % 3], 22, 0.3, 0.5, cx + x + 12, 0.9 + k * 0.6, cz - R - w / 2 - 6.2 - k * 1.2);
  // tashqi to'siqlar (shinalar devori) — burilishlarda
  for (const s of [-1, 1]) {
    const rad = R + w / 2 + 3.5;
    const n = Math.round((Math.PI * rad) / 1.6);
    for (let k = 0; k < n; k++) {
      const a = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + ((k + 0.5) / n) * Math.PI;
      b.cyl(k % 2 ? 'metalBlack' : red, 0.7, 0.7, 0.9, cx + s * half + Math.cos(a) * rad, 0.45, cz - Math.sin(a) * rad, 10);
    }
  }
  // shahardan trassaga yo'l
  const zFrom = EDGE_N,
    zTo = cz + R + w / 2;
  b.flat('asphalt', ROAD_W, zFrom - zTo + 4, RACE_ROAD_X, 0.025, (zFrom + zTo) / 2);
  // Elyor Tower maydoni: shahar yo'lidan minora eshigigacha tosh maydon, ikki chetida daraxt va chiroqlar
  const E = ELYOR_TOWER;
  const pz1 = EDGE_N + 1,
    pz2 = E.z - E.d / 2 - 12;
  b.box('stoneSlabs', 54, 0.12, pz1 - pz2, E.x, 0.06, (pz1 + pz2) / 2);
  for (const s of [-1, 1]) {
    for (let z = pz1 - 5; z > pz2 + 4; z -= 9) {
      trees.add('round', E.x + s * 23, z, 0.8, 0.12);
      b.cyl('lampPole', 0.07, 0.1, 4.2, E.x + s * 19, 2.2, z - 4, 10);
      b.sphere('lampHead', 0.28, E.x + s * 19, 4.45, z - 4, { seg: 12, segY: 8 });
      addLamp(E.x + s * 19, z - 4, 4.45, 4.3, 10, 32);
    }
    bench(b, E.x + s * 10, 0.12, E.z + E.d / 2 + 14, s * Math.PI / 2);
  }
  // trassa ichi — maysa va daraxtlar
  b.flat('lawn', half * 2, R * 2 - w, cx, 0.02, cz);
  for (let i = 0; i < 14; i++) trees.add('round', cx - half + 15 + i * 14, cz + (r() - 0.5) * 30, 0.9);
}

/** Minora — har bir qavati alohida mesh (interyer turi uchun yashirish mumkin).
 *  spec: { x, z, w, d, floors, floorH, baseH, tint } — Sensey Tower yoki biznes markazidagi bino */
export function buildTower(spec = TOWER, label = 'SENSEY TOWER') {
  const group = new THREE.Group();
  group.name = 'tower';
  const { x, z, w, d, floors, floorH, baseH } = spec;
  group.position.set(x, 0, z);
  group.rotation.y = spec.rot || 0; // eshik qaysi tomonga qaraydi (standart — shimol)
  const pb = new Builder();
  // podium (lobbi)
  pb.box('frameBlack', w + 6, 0.6, d + 6, 0, baseH - 0.3, 0);
  pb.box('glassCityLit', w + 2, baseH - 0.8, d + 2, 0, (baseH - 0.6) / 2 + 0.15, 0);
  for (let i = -3; i <= 3; i++) {
    pb.box('towerFrame', 0.25, baseH - 0.6, 0.25, i * ((w + 2) / 6), (baseH - 0.6) / 2, -(d + 2) / 2);
    pb.box('towerFrame', 0.25, baseH - 0.6, 0.25, i * ((w + 2) / 6), (baseH - 0.6) / 2, (d + 2) / 2);
  }
  pb.box('stoneSlabs', w + 14, 0.2, d + 14, 0, 0.1, 0);
  pb.box('frameBlack', 10, 0.35, 4, 0, 4.2, -(d + 2) / 2 - 2);
  pb.box('lampHead', 9.6, 0.02, 3.6, 0, 4.02, -(d + 2) / 2 - 2);
  // burchak ustunlari
  const H = baseH + floors * floorH;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pb.box('towerFrame', 0.7, H - baseH + 1.5, 0.7, sx * (w / 2), baseH + (H - baseH + 1.5) / 2, sz * (d / 2));
  // tepa qism (toj)
  pb.box('towerFrame', w + 0.6, 0.5, d + 0.6, 0, H + 0.25, 0);
  pb.box('frameBlack', w - 6, 4, d - 6, 0, H + 2.5, 0);
  for (let i = -5; i <= 5; i++) pb.box('towerFrame', 0.2, 6, 0.4, i * (w / 10), H + 3, -d / 2);
  pb.box('lampHead', 0.4, 4, 0.4, 0, H + 6.5, 0);
  if (spec.spire) {
    // shahar ramzi: tepasida baland shpil va yorug' halqalar
    pb.box('towerFrame', w - 8, 3, d - 8, 0, H + 6, 0);
    pb.cyl('towerFrame', 0.35, 1.5, 26, 0, H + 7.5 + 13, 0, 16);
    for (const [y, rr] of [[H + 9, 2.2], [H + 16, 1.6], [H + 23, 1.1]]) pb.cyl('lampHead', rr, rr, 0.35, 0, y, 0, 24);
    pb.sphere('lampHead', 0.7, 0, H + 34, 0, { seg: 16, segY: 10 });
  }
  // neon: burchaklar bo'ylab vertikal chiziqlar, toj va podium hoshiyasi — har binoda o'z rangi
  const neon = ['neonPink', 'neonCyan', 'neonViolet'][Math.abs(spec.slot || 0) % 3],
    neon2 = neon === 'neonCyan' ? 'neonPink' : 'neonCyan';
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    pb.box(neon, 0.34, H - baseH, 0.34, sx * (w / 2 + 0.36), baseH + (H - baseH) / 2, sz * (d / 2 + 0.36));
    if (floors > 24) pb.box(neon, 0.22, H - baseH - 10, 0.22, sx * (w / 2 - 2.2), baseH + (H - baseH) / 2, sz * (d / 2 + 0.16));
  }
  for (const [bw, bd, x0, z0] of [[w + 6.1, 0.12, 0, -(d + 6) / 2], [w + 6.1, 0.12, 0, (d + 6) / 2], [0.12, d + 6.1, -(w + 6) / 2, 0], [0.12, d + 6.1, (w + 6) / 2, 0]]) pb.box(neon2, bw, 0.16, bd, x0, baseH - 0.3, z0);
  for (const [bw, bd, x0, z0] of [[w + 0.9, 0.14, 0, -(d / 2 + 0.36)], [w + 0.9, 0.14, 0, d / 2 + 0.36], [0.14, d + 0.9, -(w / 2 + 0.36), 0], [0.14, d + 0.9, w / 2 + 0.36, 0]]) pb.box(neon2, bw, 0.22, bd, x0, H + 0.25, z0);
  group.add(pb.build({ name: 'towerBase' }));

  // yozuv
  const sign = makeSign(label);
  sign.position.set(0, baseH - 1.7, -(d + 2) / 2 - 0.05);
  sign.rotation.y = Math.PI;
  group.add(sign);

  // qavatlar: bitta birlashtirilgan mesh (kam draw call); har qavatda derazalar naqshi boshqacha
  // rangli shisha: kamroq metall — rangi ko'rinsin, juda qorayib ketmasin
  const glass = spec.tint ? matVariant('towerGlass', spec.tint, { metalness: 0.55, roughness: 0.12 }) : mat('towerGlass');
  const geos = [];
  const r = rng(77 + Math.round(x + z));
  for (let i = 0; i < floors; i++) {
    const geo = new THREE.BoxGeometry(w, floorH, d);
    const uv = geo.attributes.uv;
    // har qavatda yongan derazalar boshqacha: siljish, ba'zan teskari tartib va boshqa zichlik
    const shift = Math.floor(r() * 16) / 16,
      dir = (r() < 0.5 ? -1 : 1) * Math.max(2, Math.round(w / 8));
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * dir + shift);
    geo.translate(0, baseH + i * floorH + floorH / 2, 0);
    geos.push(geo);
  }
  const makeMesh = (list) => {
    const m = new THREE.Mesh(mergeGeometries(list, false), glass);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const full = makeMesh(geos);
  group.add(full);
  let partial = null;
  return {
    group,
    spec,
    /** k-qavatdan boshlab yuqorini yashirish (k=0 — hammasi ko'rinadi) */
    cutFrom(k) {
      if (partial) {
        group.remove(partial);
        partial.geometry.dispose();
        partial = null;
      }
      full.visible = !k;
      if (k > 1) {
        partial = makeMesh(geos.slice(0, k - 1));
        group.add(partial);
      }
      group.userData.cut = k;
    },
  };
}

function makeSign(text) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.fillRect(0, 0, 1024, 128);
  g.font = '600 78px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = '#f2e6d0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '18px';
  g.fillText(text, 512, 66, 980); // uzun nom bo'lsa — siqiladi, taxtadan chiqmaydi
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffe6c0, emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.4 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.75), m);
  return mesh;
}

/** Bo'sh uchastka uchun "Sotuvda" taxtasi */
// Uchastka belgilari: lavha fonida umumiy yozuv, ustida raqami — hammasi bitta rasmda (64 ta belgi = bitta chizish buyrug'i)
const SIGNS = { w: 2048, h: 1024, cols: 8, cw: 256, ch: 48, base: 768, map: new Map() };
function plotSignAtlas() {
  if (SIGNS.m) return SIGNS;
  const c = document.createElement('canvas');
  c.width = SIGNS.w;
  c.height = SIGNS.h;
  const g = (SIGNS.g = c.getContext('2d'));
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 0, SIGNS.w, SIGNS.h);
  const y = SIGNS.base;
  g.fillStyle = '#1b1d21';
  g.fillRect(0, y, 512, 60);
  g.fillStyle = '#e8d9bd';
  g.font = '700 30px Manrope, sans-serif';
  g.textAlign = 'center';
  g.fillText('SENSEY CITY', 256, y + 41);
  g.font = '500 24px Manrope, sans-serif';
  g.fillStyle = '#6b6258';
  g.fillText("Uy qurish uchun bo'sh uchastka", 256, y + 196);
  SIGNS.t = new THREE.CanvasTexture(c);
  SIGNS.t.colorSpace = THREE.SRGBColorSpace;
  SIGNS.t.anisotropy = 4;
  SIGNS.m = new THREE.MeshStandardMaterial({ map: SIGNS.t, roughness: 0.6, name: 'plotSign' });
  SIGNS.m.userData.ownUV = true;
  return SIGNS;
}

/** Atlasdagi (px) to'rtburchakni ko'rsatadigan lavha */
function atlasPlane(w, h, x, y, pw, ph) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * pw) / SIGNS.w, 1 - (y + (1 - uv.getY(i)) * ph) / SIGNS.h);
  return geo;
}

export function makePlotSign(text) {
  const A = plotSignAtlas();
  let i = A.map.get(text);
  if (i === undefined) {
    A.map.set(text, (i = A.map.size));
    A.g.fillStyle = '#1b1d21';
    A.g.font = '600 44px "Cormorant Garamond", Georgia, serif';
    A.g.textAlign = 'center';
    A.g.fillText(text, (i % A.cols) * A.cw + A.cw / 2, Math.floor(i / A.cols) * A.ch + 35);
    A.t.needsUpdate = true;
  }
  const b = new Builder();
  b.box('trimWhite', 2.4, 1.2, 0.06, 0, 1.9, 0);
  b.add(atlasPlane(2.4, 1.2, 0, A.base, 512, 256), A.m, { y: 1.9, z: 0.034 });
  b.add(atlasPlane(1.19, 0.222, (i % A.cols) * A.cw + 1, Math.floor(i / A.cols) * A.ch + 1, A.cw - 2, A.ch - 2), A.m, { y: 1.9 + 0.6 - 125 * (1.2 / 256), z: 0.04 });
  for (const sx of [-1, 1]) b.box('metalBlack', 0.08, 2.5, 0.08, sx * 1.05, 1.25, -0.06);
  return b.build({ name: 'plotSign' });
}
