// Shahar muhiti: yer, yo'llar, trotuarlar, chiroqlar, markaziy bog', sohil bo'yi, ko'l,
// uzoqdagi shahar siluetlari va Sensey Tower minorasi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat } from './materials.js';
import { rng } from './textures.js';
import {
  BLOCKS, BRIDGE, BUSINESS, BUSINESS_AREA, EDGE, EDGE_N, EDGE_X, FAR_SHORE, PARK, PLOT_W, RACE, ROADS_X, ROADS_Z, ROAD_W,
  SHORE_Z, SIDEWALK_W, TOWER, VILLAGE_BLOCKS, VILLAGE_ROADS_X, VILLAGE_ROADS_Z, RACE_ROAD_X, ELYOR_TOWER, bridgeX, bridgeDeck,
} from './layout.js';
import { matVariant } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Uzoqdagi osmono'par binolar (ko'chada yurganda to'siq bo'ladi) */
export const SKYLINE_BOXES = [];

const SW_H = 0.15; // trotuar balandligi

export function buildCity(trees) {
  const b = new Builder();
  const r = rng(2026);

  // ── Yer ──
  b.flat('lawnDark', 3400, 1700 + SHORE_Z, 0, 0, -(1700 - SHORE_Z) / 2 - SHORE_Z + SHORE_Z, {});
  // ── Ko'l ──
  b.flat('seaWater', 6000, 3000, 0, -0.55, SHORE_Z + 1500 - 10);
  // qarama-qarshi qirg'oq (boshqa viloyat)
  b.flat('lawnDark', 6000, 2000, 0, 0.02, FAR_SHORE + 1000);
  b.add(new THREE.PlaneGeometry(6000, 16), 'sand', { x: 0, y: -0.3, z: FAR_SHORE - 6, rx: -Math.PI / 2 - 0.07 });

  buildRoads(b, r);
  buildSidewalks(b);
  buildLamps(b);
  buildPark(b, trees, r);
  buildWaterfront(b, trees, r);
  buildOutskirts(trees, r);
  buildSkyline(b, r);
  buildBridge(b);
  buildVillage(b, trees, r);
  buildBusinessPlaza(b, trees);
  buildRaceTrack(b, trees, r);

  const group = b.build({ name: 'city' });
  // Ulkan tekisliklar soyani yuzaki qabul qiladi, lekin soya tashlamasin
  group.traverse((o) => {
    if (o.isMesh && ['lawnDark', 'seaWater', 'concreteDark', 'skyline'].includes(o.name)) o.castShadow = false;
  });
  return group;
}

function buildRoads(b, r) {
  const y = 0.02;
  const half = ROAD_W / 2;
  for (const zr of ROADS_Z) {
    for (let i = 0; i < ROADS_X.length - 1; i++) {
      const x1 = ROADS_X[i] + half,
        x2 = ROADS_X[i + 1] - half;
      const len = x2 - x1,
        cx = (x1 + x2) / 2;
      b.flat('asphalt', len, ROAD_W, cx, y, zr);
      roadMarkings(b, 'x', cx, zr, len);
    }
  }
  for (const xr of ROADS_X) {
    for (let i = 0; i < ROADS_Z.length - 1; i++) {
      const z1 = ROADS_Z[i] + half,
        z2 = ROADS_Z[i + 1] - half;
      const len = z2 - z1,
        cz = (z1 + z2) / 2;
      b.flat('asphalt', ROAD_W, len, xr, y, cz);
      roadMarkings(b, 'z', xr, cz, len);
    }
  }
  for (const xr of ROADS_X) for (const zr of ROADS_Z) b.flat('asphalt', ROAD_W, ROAD_W, xr, y, zr);
}

function roadMarkings(b, axis, c1, c2, len) {
  const y = 0.03;
  const L = (w, d, x, z) => (axis === 'x' ? b.flat('roadLine', w, d, x, y, z) : b.flat('roadLine', d, w, z, y, x));
  // c1 — yo'l bo'ylab markaz, c2 — ko'ndalang markaz
  const along = axis === 'x' ? c1 : c2;
  const across = axis === 'x' ? c2 : c1;
  // markaziy uzuq chiziq
  for (let s = -len / 2 + 6; s < len / 2 - 6; s += 6) L(3, 0.14, along + s + 1.5, across);
  // chekka chiziqlar
  L(len - 8, 0.12, along, across - ROAD_W / 2 + 0.45);
  L(len - 8, 0.12, along, across + ROAD_W / 2 - 0.45);
  // piyodalar o'tish joylari (zebra)
  for (const end of [-1, 1]) {
    const base = along + end * (len / 2 - 2.2);
    for (let k = 0; k < 8; k++) L(2.6, 0.5, base, across - ROAD_W / 2 + 1 + k * 1.15);
    L(0.3, ROAD_W / 2 - 0.6, base - end * 2.0, across + end * (ROAD_W / 4));
  }
}

function sidewalkRing(b, cx, cz, inner, outer) {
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
  b.box('sidewalk', w, SW_H, zLen, -EDGE_X - w / 2, SW_H / 2, zMid);
  b.box('sidewalk', w, SW_H, zLen, EDGE_X + w / 2, SW_H / 2, zMid);
}

function lamp(b, x, z, ry) {
  const y0 = SW_H;
  b.cyl('lampPole', 0.07, 0.11, 7, x, y0 + 3.5, z, 10);
  b.cyl('lampPole', 0.16, 0.18, 0.4, x, y0 + 0.2, z, 10);
  b.push(x, y0, z, ry);
  b.box('lampPole', 0.08, 0.08, 1.6, 0, 6.9, 0.75);
  b.box('lampPole', 0.36, 0.12, 0.7, 0, 6.85, 1.5);
  b.box('lampHead', 0.3, 0.03, 0.6, 0, 6.78, 1.5);
  b.pop();
}

function buildLamps(b) {
  const off = ROAD_W / 2 + 0.6;
  const x0 = ROADS_X[0] + 5,
    x1 = ROADS_X[ROADS_X.length - 1] - 5;
  const z0 = ROADS_Z[0] + 5,
    z1 = ROADS_Z[ROADS_Z.length - 1] - 5;
  for (const zr of ROADS_Z)
    for (let x = x0; x <= x1; x += 25) {
      if (ROADS_X.some((xr) => Math.abs(xr - x) < 8 || Math.abs(xr - x - 12) < 8)) continue;
      lamp(b, x, zr - off, 0);
      lamp(b, x + 12, zr + off, Math.PI);
    }
  for (const xr of ROADS_X)
    for (let z = z0; z <= z1; z += 25) {
      if (ROADS_Z.some((zr) => Math.abs(zr - z) < 8 || Math.abs(zr - z - 12) < 8)) continue;
      lamp(b, xr - off, z + 12, Math.PI / 2);
      lamp(b, xr + off, z, -Math.PI / 2);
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
  b.flat('lawn', size, size, x, 0.02, z);
  // yo'laklar
  b.box('pavers', size, 0.05, 3.2, x, 0.045, z);
  b.box('pavers', 3.2, 0.05, size, x, 0.045, z);
  // o'rtada Markaz Tower turadi (city.js buildTower) — atrofida skameykalar va kichik suv havzalari
  for (const s of [-1, 1]) {
    bench(b, x + s * 21.5, 0.08, z - 6, (s * Math.PI) / 2);
    bench(b, x + s * 21.5, 0.08, z + 6, (s * Math.PI) / 2);
    bench(b, x - 6, 0.08, z + s * 21.5, s > 0 ? 0 : Math.PI);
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
  }
}

function buildWaterfront(b, trees, r) {
  const z1 = EDGE,
    z2 = SHORE_Z - 2;
  const X = EDGE_X + 60;
  // sohil bo'yi maydoni
  b.box('stoneSlabs', X * 2, SW_H, z2 - z1, 0, SW_H / 2, (z1 + z2) / 2);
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
  for (let x = -X + 8; x < X; x += 16) {
    if (Math.abs(x - TOWER.x) < TOWER.w / 2 + 6) continue;
    trees.add('palm', x, z2 - 3, 1, SW_H);
    trees.add('palm', x + 8, z1 + 3, 0.9, SW_H);
    bench(b, x + 4, SW_H, z2 - 1.2, Math.PI);
  }
  for (let x = -X + 4; x < X; x += 20) {
    b.cyl('lampPole', 0.07, 0.1, 4.2, x, SW_H + 2.1, z2 - 0.5, 10);
    b.sphere('lampHead', 0.28, x, SW_H + 4.35, z2 - 0.5, { seg: 12, segY: 8 });
  }
}

function buildOutskirts(trees, r) {
  // shahar tashqarisidagi o'rmon
  const RA = { x1: RACE.cx - RACE.half - RACE.r - 25, x2: RACE.cx + RACE.half + RACE.r + 25, z1: RACE.cz - RACE.r - 40, z2: EDGE_N };
  for (let i = 0; i < 1900; i++) {
    const x = (r() - 0.5) * 1200,
      z = EDGE_N + 10 - Math.pow(r(), 1.4) * 520 + (r() < 0.5 ? r() * 640 : 0);
    if (Math.abs(x) < EDGE_X + 8 && z > EDGE_N - 8) continue;
    if (z > EDGE + SIDEWALK_W - 2) continue;
    if (x > BUSINESS_AREA.x1 - 6 && x < BUSINESS_AREA.x2 + 6 && z > BUSINESS_AREA.z1 - 6 && z < BUSINESS_AREA.z2 + 6) continue;
    if (x > RA.x1 && x < RA.x2 && z > RA.z1 && z < RA.z2) continue;
    if (Math.abs(x - BRIDGE.x) < 16 && z > EDGE - 20) continue;
    if (x < -170 && x > BRIDGE.x - 14 && z > ROADS_Z[ROADS_Z.length - 1] - 9 && z < EDGE + 6) continue; // ko'prikka yo'l
    if (Math.abs(x - RACE_ROAD_X) < 12 && z > RA.z2 - 70 && z < EDGE_N) continue; // trassaga yo'l
    trees.add(r() < 0.35 ? 'tall' : 'round', x, z, 0.9 + r() * 0.5);
  }
  // ko'cha bo'yidagi daraxtlar (trotuarlarda)
  for (const bl of [...BLOCKS, PARK]) {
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
    const z = 600 + r() * 380;
    const center = Math.exp(-Math.pow(x / 500, 2));
    const h = 25 + r() * 70 + center * r() * 150;
    const w = 18 + r() * 26,
      d = 18 + r() * 26;
    if (x < -140) continue; // g'arb tomonda qishloq va dalalar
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
  }
}

// ─────────── Ko'prik (narigi viloyatga) — ilonsimon, to'lqinli ───────────
function buildBridge(b) {
  const B = BRIDGE;
  // shahar janubiy yo'lidan ko'prikka olib boruvchi yo'l
  b.flat('asphalt', Math.abs(B.x) - ROADS_X[ROADS_X.length - 1] + 6, ROAD_W, (B.x + ROADS_X[0]) / 2 - 2, 0.021, ROADS_Z[ROADS_Z.length - 1]);
  b.flat('asphalt', ROAD_W, B.z1 - ROADS_Z[ROADS_Z.length - 1] + 6, B.x, 0.021, (B.z1 + ROADS_Z[ROADS_Z.length - 1]) / 2);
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
      if (z > B.z1 + 6 && z < B.z2 - 8) seg('metalRail', 0.12, 1.1, a, c, s * (B.w / 2 - 0.3), 0.55);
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
  b.flat('asphalt', ROAD_W, VILLAGE_ROADS_Z[0] - B.z2 + 6, B.x, 0.03, (B.z2 + VILLAGE_ROADS_Z[0]) / 2);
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
  for (const bl of VILLAGE_BLOCKS) {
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
    const fx = -640 - (i % 3) * 95 + r() * 10,
      fz = 600 + Math.floor(i / 3) * 70 + r() * 10;
    const m = crops[Math.floor(r() * crops.length)];
    for (let s = 0; s < 6; s++) b.flat(m, 80, 8, fx, 0.05, fz + s * 10 - 25);
  }
  // qishloq atrofidagi daraxtlar va mevali bog'lar
  for (let i = 0; i < 260; i++) {
    const x = -900 + r() * 700,
      z = FAR_SHORE + 20 + r() * 420;
    const inVillage = x > x0 - 12 && x < x1 + 12 && z > z0 - 12 && z < z1 + 12;
    const inFields = x < -585 && x > -880 && z < 1010;
    if (inVillage || inFields || Math.abs(x - BRIDGE.x) < 12) continue;
    trees.add(r() < 0.3 ? 'tall' : 'round', x, z, 0.85 + r() * 0.5);
  }
  for (const bl of VILLAGE_BLOCKS) {
    const o = PLOT_W / 2 + 1.5;
    for (let s = -20; s <= 20; s += 20) trees.add('round', bl.x + s, bl.z - o, 0.7, 0.1);
  }
}

// ─────────── Biznes markazi maydoni ───────────
function buildBusinessPlaza(b, trees) {
  const A = BUSINESS_AREA;
  b.box('stoneSlabs', A.x2 - A.x1, 0.15, A.z2 - A.z1, (A.x1 + A.x2) / 2, 0.075, (A.z1 + A.z2) / 2);
  // binolar orasidagi yo'l va daraxtlar
  b.flat('asphalt', 10, A.z2 - A.z1 - 4, 276, 0.16, (A.z1 + A.z2) / 2);
  for (let z = A.z1 + 8; z < A.z2; z += 16) {
    trees.add('round', 268, z, 0.8, 0.15);
    trees.add('round', 284, z + 8, 0.8, 0.15);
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
    const g = new THREE.RingGeometry(R - w / 2, R + w / 2, 48, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI);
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
      for (let k = 0; k < 40; k++) {
        const a = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + ((k + 0.5) / 40) * Math.PI;
        b.box(k % 2 ? red : 'trimWhite', 0.8, 0.12, (Math.PI * rad) / 40, cx + s * half + Math.cos(a) * rad, 0.06, cz - Math.sin(a) * rad, a);
      }
    }
  // start/finish chizig'i (shaxmat)
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) b.flat((i + j) % 2 ? 'trimWhite' : 'metalBlack', 1, 1, cx - 0.5 + j, 0.04, cz + R - w / 2 + 0.5 + i);
  // start darvozasi
  for (const e of [-1, 1]) b.box('towerFrame', 0.6, 7, 0.6, cx, 3.5, cz + R + e * (w / 2 + 1.2));
  b.box('frameBlack', 1.2, 1.4, w + 3, cx, 7.2, cz + R);
  b.box('lampHead', 1.25, 0.5, w, cx, 7.2, cz + R);
  // tomoshabinlar tribunasi
  for (let k = 0; k < 6; k++) b.box('concrete', 120, 0.5, 1.2, cx, 0.5 + k * 0.6, cz - R - w / 2 - 6 - k * 1.2);
  b.box('frameBlack', 124, 0.3, 9, cx, 5.2, cz - R - w / 2 - 9);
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
    const shift = Math.floor(r() * 8) / 8;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.max(2, Math.round(w / 8)) + shift);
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
export function makePlotSign(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#1b1d21';
  g.fillRect(0, 0, 512, 60);
  g.fillStyle = '#e8d9bd';
  g.font = '700 30px Manrope, sans-serif';
  g.textAlign = 'center';
  g.fillText('SENSEY CITY', 256, 41);
  g.fillStyle = '#1b1d21';
  g.font = '600 44px "Cormorant Garamond", Georgia, serif';
  g.fillText(text, 256, 140);
  g.font = '500 24px Manrope, sans-serif';
  g.fillStyle = '#6b6258';
  g.fillText("Uy qurish uchun bo'sh uchastka", 256, 196);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.06), [
    mat('trimWhite'), mat('trimWhite'), mat('trimWhite'), mat('trimWhite'),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }),
    mat('trimWhite'),
  ]);
  board.position.y = 1.9;
  board.castShadow = true;
  grp.add(board);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.08), mat('metalBlack'));
    post.position.set(sx * 1.05, 1.25, -0.06);
    post.castShadow = true;
    grp.add(post);
  }
  return grp;
}
