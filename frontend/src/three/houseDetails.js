// Uylarga jonlilik beradigan tashqi tafsilotlar (faqat shahardagi ko'rinish): karniz, tarnov va suv quvurlari, burchak toshlari,
// qavatlararo belbog', konditsioner, antenna, mansarda derazasi, eshik oldi, gulli tuvaklar, tirmashuvchi o'simlik.
// Hammasi Builder orqali uyning umumiy mesh'lariga qo'shiladi — qo'shimcha chizish buyrug'i deyarli yo'q.
import * as THREE from 'three';
import { matVariant } from './materials.js';
import { BASE_Y, EXT_T, FLOOR_H, floorY } from './plan.js';
import { rng } from './textures.js';
import { windowPane } from './facade.js';

const O = EXT_T / 2; // tashqi devor yuzasi devor o'qidan shuncha narida
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  UP = new THREE.Vector3(0, 1, 0);

/** Ikki nuqta orasidagi quvur */
export function tube(b, key, p, q, r, seg = 7) {
  _a.set(...p);
  _b.set(...q);
  const L = _a.distanceTo(_b);
  if (L < 0.01) return;
  _q.setFromUnitVectors(UP, _b.clone().sub(_a).normalize());
  _e.setFromQuaternion(_q);
  b.add(new THREE.CylinderGeometry(r, r, L, seg), key, { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2, rx: _e.x, ry: _e.y, rz: _e.z });
}

/** Devorda deraza va eshik yo'q joy: side — 'N' | 'S' | 'W' | 'E', f — qavat, half — kerakli yarim kenglik. Topilmasa — null */
function freeSpot(plan, side, f, half, r) {
  const list = plan.walls.filter((w) => w.ext && !w.none && w.floor === f && (w.roomA || w.roomB)?.type !== 'garage' && sideOf(w) === side);
  const tries = [];
  for (const w of list)
    for (let k = 0; k < 6; k++) {
      const s = w.a + half + 0.35 + r() * Math.max(0, w.b - w.a - 2 * half - 0.7);
      if (s - half < w.a + 0.2 || s + half > w.b - 0.2) continue;
      if (w.openings.some((o) => Math.abs(o.c - s) < o.w / 2 + half + 0.25)) continue;
      tries.push({ w, s });
    }
  return tries.length ? tries[Math.floor(r() * tries.length)] : null;
}
const sideOf = (w) => (w.axis === 'z' ? (w.roomA ? 'E' : 'W') : w.roomA ? 'S' : 'N');
const NORM = { N: [0, -1, Math.PI], S: [0, 1, 0], W: [-1, 0, -Math.PI / 2], E: [1, 0, Math.PI / 2] };

/** Devor yuzasidagi lokal tizim: +z — tashqariga, x — devor bo'ylab */
function onWall(b, spot, side, y, fn) {
  const [nx, nz, ry] = NORM[side];
  const w = spot.w;
  const x = w.axis === 'x' ? spot.s : w.c + nx * O,
    z = w.axis === 'x' ? w.c + nz * O : spot.s;
  b.push(x, y, z, ry);
  fn();
  b.pop();
}

const white = 'trimWhite';
let acBody = null,
  acDark = null,
  leaf = null;

/** Konditsionerning tashqi bloki */
function airCon(b) {
  acBody ||= matVariant('trimWhite', 0xe4e4e0, { roughness: 0.45 });
  acDark ||= matVariant('frameBlack', 0x2a2d31);
  b.rbox(acBody, 0.82, 0.56, 0.3, 0.03, 0, 0, 0.24);
  b.cyl(acDark, 0.21, 0.21, 0.02, -0.12, 0, 0.395, 16, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) b.box(acBody, 0.41, 0.012, 0.014, -0.12, 0, 0.41, 0, { rz: (i * Math.PI) / 4 });
  b.box(acDark, 0.13, 0.4, 0.01, 0.28, 0, 0.392);
  for (const s of [-0.3, 0.3]) b.box('metalBlack', 0.03, 0.04, 0.36, s, -0.3, 0.18);
  b.cyl(white, 0.022, 0.022, 1.1, 0.46, 0.35, 0.03, 6);
}

/** Sun'iy yo'ldosh antennasi */
function dish(b) {
  b.cyl('metalBlack', 0.018, 0.018, 0.36, 0, 0, 0.18, 6, { rx: Math.PI / 2 });
  const g = new THREE.SphereGeometry(0.5, 18, 6, 0, Math.PI * 2, 0, 0.62);
  b.add(g, matVariant('trimWhite', 0xd9dadb), { x: 0, y: 0.12, z: 0.82, rx: -Math.PI / 2 - 0.42, sx: 1, sy: 0.8, sz: 1 });
  tube(b, 'metalBlack', [0, -0.05, 0.36], [0, 0.18, 0.72], 0.012, 5);
}

/** Tuvakdagi o'simlik */
function pot(b, x, z, r, y = 0) {
  leaf ||= matVariant('hedge', 0xd9efc0);
  const h = 0.42 + r() * 0.12;
  b.cyl(r() < 0.5 ? 'potConcrete' : matVariant('potWhite', 0xa8573a), 0.2, 0.15, h, x, y + h / 2, z, 12);
  b.cyl('soil', 0.18, 0.18, 0.02, x, y + h, z, 12);
  if (r() < 0.55) {
    // qirqilgan butasimon shar
    b.add(new THREE.IcosahedronGeometry(0.3, 1), leaf, { x, y: y + h + 0.3, z });
    b.cyl('trunk', 0.02, 0.02, 0.16, x, y + h + 0.05, z, 5);
  } else b.add(new THREE.ConeGeometry(0.24, 0.95, 9), leaf, { x, y: y + h + 0.5, z });
}

const FLOWERS = ['flowerRed', 'flowerYellow', 'flowerWhite', matVariant('flowerRed', 0xd9689a), matVariant('flowerRed', 0x8a55c0)];
function blooms(b, x1, x2, y, z, n, r, d = 0.12) {
  leaf ||= matVariant('hedge', 0xd9efc0);
  const key = FLOWERS[Math.floor(r() * FLOWERS.length)],
    key2 = FLOWERS[Math.floor(r() * FLOWERS.length)];
  for (let i = 0; i < n; i++) {
    const x = x1 + ((x2 - x1) * (i + 0.5)) / n + (r() - 0.5) * 0.08,
      q = 0.05 + r() * 0.035;
    b.add(new THREE.IcosahedronGeometry(q * 1.7, 0), leaf, { x, y: y + 0.02, z: z + (r() - 0.5) * d, ry: r() * 3 });
    b.add(new THREE.IcosahedronGeometry(q, 0), r() < 0.7 ? key : key2, { x: x + (r() - 0.5) * 0.05, y: y + 0.09 + r() * 0.06, z: z + (r() - 0.3) * d, ry: r() * 3 });
  }
}

/** Fasad va tom tafsilotlari. b — uyning devor Builder'i (lokal koordinatalar), seed — uy raqami */
export function houseDetails(b, plan, kit, seed) {
  if (plan.apartment) return;
  const r = rng(seed * 613 + 29);
  const st = plan.style,
    classic = st === 'classic',
    med = st === 'mediterranean',
    old = classic || med;
  const top = floorY(plan.floors - 1) + FLOOR_H;
  const X = plan.W / 2 + O,
    Z = plan.D / 2 + O; // tashqi yuzalar
  const trim = kit.trim === 'frameBlack' ? 'frameBlack' : white;

  // ── karniz va belbog' ──
  if (old) {
    b.box(white, X * 2 + 0.26, 0.14, Z * 2 + 0.26, 0, top - 0.27, 0);
    b.box(white, X * 2 + 0.14, 0.12, Z * 2 + 0.14, 0, top - 0.4, 0);
    if (plan.floors === 2) {
      b.box(white, X * 2 + 0.1, 0.13, Z * 2 + 0.1, 0, floorY(1) - 0.02, 0);
      b.box(white, X * 2 + 0.05, 0.05, Z * 2 + 0.05, 0, floorY(1) - 0.11, 0);
    }
  }
  // ── burchak toshlari (g'ishtli uylar) ──
  if (classic) {
    const stone = matVariant('stuccoWhite', 0xe9dfcc);
    const has = plan.garage; // garaj tutashgan burchakda pastki toshlar kerak emas
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        let k = 0;
        for (let y = BASE_Y + 0.1; y < top - 0.75; y += 0.4, k++) {
          if (has && sx > 0 && sz > 0 && y < 3.2) continue;
          const a = k & 1 ? 0.56 : 0.36,
            c = k & 1 ? 0.36 : 0.56;
          b.box(stone, a, 0.34, c, sx * (X + 0.03 - a / 2), y + 0.17, sz * (Z + 0.03 - c / 2));
        }
      }
  }

  // ── tarnov va suv quvurlari ──
  if (kit.roof === 'gable' || kit.roof === 'hip' || kit.roof === 'shed') {
    const gk = kit.roof === 'shed' ? 'frameBlack' : r() < 0.5 ? white : matVariant('frameBronze', 0x5a4636);
    const ov = 0.45,
      ez = plan.D / 2 + ov + 0.05,
      ex = plan.W + ov * 2;
    const sides = kit.roof === 'shed' ? [-1] : [-1, 1];
    for (const s of sides) {
      b.box(gk, ex, 0.02, 0.13, 0, top - 0.1, s * ez);
      b.box(gk, ex, 0.1, 0.015, 0, top - 0.06, s * (ez + 0.062));
      b.box(gk, ex, 0.1, 0.015, 0, top - 0.06, s * (ez - 0.062));
      for (const x of [-1, 1]) {
        if (s > 0 && x > 0 && plan.garage) continue;
        const px = x * (X - 0.32),
          pz = s * (Z + 0.07);
        tube(b, gk, [px, top - 0.12, s * ez], [px, top - 0.42, pz], 0.042, 7);
        tube(b, gk, [px, top - 0.42, pz], [px, 0.32, pz], 0.042, 7);
        tube(b, gk, [px, 0.32, pz], [px, 0.12, s * (Z + 0.3)], 0.042, 7);
        for (let y = 1.2; y < top - 0.8; y += 1.9) b.box(gk, 0.13, 0.03, 0.1, px, y, s * (Z + 0.04));
      }
    }
  }
  if (kit.roof === 'hip') {
    // tom qirralaridagi yumaloq cherepitsa
    const h = (Math.min(plan.W, plan.D) / 2 + 0.45) * Math.tan((27 * Math.PI) / 180),
      rl = Math.max(0, (plan.W - plan.D) / 2),
      ex = plan.W / 2 + 0.45,
      ez = plan.D / 2 + 0.45;
    tube(b, kit.roofMat, [-rl - 0.05, top + h, 0], [rl + 0.05, top + h, 0], 0.1, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tube(b, kit.roofMat, [sx * rl, top + h, 0], [sx * ex, top + 0.02, sz * ez], 0.085, 7);
  }

  // ── mansarda derazalari (ikki nishabli tomda) ──
  if (kit.roof === 'gable' && r() < 0.75) {
    const tan = Math.tan((34 * Math.PI) / 180),
      half = plan.D / 2 + 0.45;
    const n = plan.W > 11 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : (i ? 1 : -1) * plan.W * 0.24,
        zf = plan.D / 2 - 0.75, // old yuzasi
        y0 = top + (half - zf) * tan, // tom shu joyda
        w = 1.35,
        hh = 1.15,
        zb = zf - (hh + 0.35) / tan - 0.2;
      b.box(kit.wall, w, hh + 0.5, zf - zb, x, y0 + hh / 2 - 0.25, (zf + zb) / 2);
      // tomchasi
      const ph = 0.5,
        L = zf - zb + 0.35,
        sl = Math.hypot(w / 2 + 0.18, ph),
        an = Math.atan2(ph, w / 2 + 0.18);
      for (const s of [-1, 1]) b.box(kit.roofMat, sl, 0.07, L, x + (s * (w / 2 + 0.18)) / 2, y0 + hh + ph / 2, (zf + zb) / 2 + 0.05, 0, { rz: -s * an });
      const tri = new THREE.Shape();
      tri.moveTo(-w / 2, 0);
      tri.lineTo(w / 2, 0);
      tri.lineTo(0, ph * 0.88);
      b.add(new THREE.ShapeGeometry(tri), white, { x, y: y0 + hh, z: zf + 0.012 });
      b.add(windowPane(w - 0.42, hh - 0.28, 0.9, 1 + Math.floor(r() * 58)), 'winRoom', { x, y: y0 + hh / 2, z: zf + 0.02 });
      const fw = w - 0.42,
        fh = hh - 0.28;
      for (const s of [-1, 1]) {
        b.box(kit.frame, 0.06, fh + 0.06, 0.06, x + (s * fw) / 2, y0 + hh / 2, zf + 0.03);
        b.box(kit.frame, fw + 0.06, 0.06, 0.06, x, y0 + hh / 2 + (s * fh) / 2, zf + 0.03);
      }
      b.box(kit.frame, 0.035, fh, 0.04, x, y0 + hh / 2, zf + 0.03);
      b.box(kit.frame, fw, 0.035, 0.04, x, y0 + hh / 2, zf + 0.03);
    }
  }
  // mo'ri quvurchalari
  if (kit.chimney && classic) for (const s of [-0.2, 0.2]) b.cyl(matVariant('roofTiles', 0xb5694a), 0.1, 0.12, 0.4, plan.W / 2 - 1.6 + s, top + ((plan.D / 2 + 0.45) * Math.tan((34 * Math.PI) / 180)) + 1.5, -plan.D / 5, 10);
  // tekis tom jihozlari
  if (kit.roof === 'flat') {
    acBody ||= matVariant('trimWhite', 0xe4e4e0, { roughness: 0.45 });
    b.rbox(acBody, 1.1, 0.75, 0.85, 0.04, plan.W / 4, top + 0.85, plan.D / 6);
    b.cyl('frameBlack', 0.32, 0.32, 0.03, plan.W / 4, top + 1.24, plan.D / 6, 14);
    for (const q of [0, 0.5]) b.cyl('steel', 0.06, 0.06, 0.55, plan.W / 4 - 1.3 - q, top + 0.7, plan.D / 4, 8);
  }

  // ── konditsionerlar ──
  const f = plan.floors - 1;
  for (const [side, p] of [['W', 0.8], ['N', 0.7], ['S', 0.22]]) {
    if (r() > p) continue;
    const s = freeSpot(plan, side, f, 0.5, r);
    if (s) onWall(b, s, side, floorY(f) + 2.2, () => airCon(b));
  }
  if (r() < 0.4) {
    const s = freeSpot(plan, r() < 0.5 ? 'W' : 'N', f, 0.6, r);
    if (s) onWall(b, s, s.w && sideOf(s.w), top - 0.8, () => dish(b));
  }
  // elektr hisoblagich qutisi
  {
    const s = freeSpot(plan, 'S', 0, 0.25, r);
    if (s && r() < 0.6)
      onWall(b, s, 'S', 1.55, () => {
        b.box(matVariant('trimWhite', 0xbfc3c6), 0.32, 0.46, 0.12, 0, 0, 0.06);
        b.cyl(white, 0.02, 0.02, 1.3, 0, -0.86, 0.04, 6);
      });
  }

  // ── eshik oldi ──
  const fd = plan.frontDoor,
    zf = plan.zF;
  b.box('concrete', 2.3, BASE_Y * 0.5, 0.5, fd.x, BASE_Y * 0.25, zf + 1.1);
  b.box(matVariant('fabricGrey', 0x4a4038), 0.95, 0.02, 0.55, fd.x, BASE_Y + 0.012, zf + 0.5); // gilamcha
  pot(b, fd.x - 1.32, zf + 0.5, r);
  if (!plan.garage || r() < 0.4) pot(b, fd.x + 1.32, zf + 0.5, r);
  if (old) {
    // eshik ustidagi peshtoq
    b.box(white, 1.6, 0.16, 0.09, fd.x, 2.62, zf + O + 0.04);
    for (const s of [-1, 1]) b.box(white, 0.16, 2.35, 0.07, fd.x + s * 0.68, BASE_Y + 1.17, zf + O + 0.03);
  }

  // ── deraza ostidagi gulli qutilar ──
  if (old || r() < 0.35)
    for (const w of plan.walls) {
      if (!w.ext || w.none || w.axis !== 'x' || sideOf(w) !== 'S' || (w.roomA || w.roomB).type === 'garage') continue;
      for (const o of w.openings) {
        if (o.kind !== 'window' || o.sill < 0.5 || o.w < 0.9 || r() < 0.35) continue;
        const y = floorY(w.floor) + o.sill - 0.2,
          z = w.c + O + 0.2;
        b.box(old ? 'doorWood' : 'frameBlack', o.w, 0.2, 0.24, o.c, y, z);
        blooms(b, o.c - o.w / 2 + 0.08, o.c + o.w / 2 - 0.08, y + 0.14, z, Math.round(o.w * 6), r);
      }
    }

  // ── tirmashuvchi o'simlik (chirmovuq) ──
  if (old && r() < 0.45) {
    const s = freeSpot(plan, r() < 0.6 ? 'S' : 'W', 0, 0.55, r);
    if (s) {
      const side = sideOf(s.w),
        H = plan.floors === 2 ? 4.4 + r() * 1.2 : 2.7;
      onWall(b, s, side, 0, () => {
        for (let i = 0; i < 46; i++) {
          const y = Math.pow(r(), 0.8) * H,
            sp = 0.85 * (1 - (y / H) * 0.45);
          b.plane('leaves', 0.62, 0.62, (r() - 0.5) * 2 * sp, y + 0.15, 0.06 + r() * 0.1, { ry: (r() - 0.5) * 0.9, rx: (r() - 0.5) * 0.7, rz: r() * 6.28 });
        }
        for (const q of [-0.2, 0.15]) b.cyl('trunk', 0.02, 0.035, H * 0.7, q, H * 0.35, 0.03, 5);
      });
    }
  }
}

/** Hovlidagi mayda narsalar: gulzor, axlat qutilari, tosh hoshiya, velosiped */
export function yardDetails(lot, plan, { hx, front, hd, id }) {
  const r = rng(id * 743 + 41);
  const fd = plan.frontDoor;
  // yo'lak bo'yidagi gulzor
  const s = hx + fd.x - 1.55,
    n = Math.max(0, Math.floor((hd - 1.6 - front - 1.4) / 0.3));
  if (n > 6) {
    lot.box('soil', 0.5, 0.06, n * 0.3, s, 0.03, front + 1.4 + n * 0.15);
    for (let i = 0; i < n; i++) {
      const key = FLOWERS[(i * 3 + id) % FLOWERS.length];
      leaf ||= matVariant('hedge', 0xd9efc0);
      const x = s + (r() - 0.5) * 0.26,
        z = front + 1.5 + i * 0.3;
      lot.add(new THREE.IcosahedronGeometry(0.12 + r() * 0.05, 0), leaf, { x, y: 0.12, z, ry: r() * 3 });
      lot.add(new THREE.IcosahedronGeometry(0.055 + r() * 0.03, 0), key, { x: x + 0.03, y: 0.25 + r() * 0.05, z, ry: r() * 3 });
    }
  }
  // g'ildirakli axlat qutilari
  const gx = plan.garage ? hx + plan.garage.x2 + 0.55 : hx + plan.W / 2 + 0.7;
  [0x2f5d3a, 0x2b4c7a].forEach((c, i) => {
    if (r() < 0.25) return;
    lot.push(gx + i * 0.68, 0, front - 0.9, (r() - 0.5) * 0.2);
    const m = matVariant('trimWhite', c, { roughness: 0.6 });
    lot.rbox(m, 0.52, 0.86, 0.56, 0.04, 0, 0.55, 0);
    lot.rbox(m, 0.56, 0.07, 0.64, 0.02, 0, 1.02, 0.02);
    for (const q of [-0.22, 0.22]) lot.cyl('rubber', 0.09, 0.09, 0.05, q, 0.1, -0.24, 10, { rz: Math.PI / 2 });
    lot.pop();
  });
}
