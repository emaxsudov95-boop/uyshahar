// Protsedural mashina modellari: haqiqiy mashina yon siluetidan (profil) "cho'zib" olingan silliq kuzov,
// oynalar, ustunlar, xrom detallar, raqam taxtalari va diskli g'ildiraklar.
// Lokal o'qlar: +z — mashina oldi, y — yuqori, x — kenglik. O'lchamlar metrda.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// c — kuzov pastining balandligi, belt — oyna osti chizig'i, roof — tom, noseY/tailY — old/orqa balandlik,
// wsBase/wsTop — old oynaning pasti/tepasi (z), roofEnd/rearBase — orqa oynaning tepasi/pasti (z)
export const SPECS = {
  sedan: { name: 'Sedan', top: 210, acc: 6.5, speed: 1.05, L: 4.8, W: 1.84, c: 0.2, belt: 0.98, roof: 1.44, wr: 0.33, axF: 1.43, axR: -1.38, noseY: 0.74, tailY: 0.9, wsBase: 0.8, wsTop: -0.05, roofEnd: -0.95, rearBase: -1.62, doors: 4 },
  coupe: { name: 'Kupe', top: 260, acc: 9, speed: 1.25, L: 4.6, W: 1.88, c: 0.17, belt: 0.88, roof: 1.25, wr: 0.35, axF: 1.4, axR: -1.32, noseY: 0.64, tailY: 0.84, wsBase: 0.74, wsTop: -0.22, roofEnd: -0.78, rearBase: -1.78, doors: 2 },
  hatch: { name: 'Hetchbek', top: 180, acc: 5.5, speed: 0.95, L: 4.1, W: 1.78, c: 0.19, belt: 0.96, roof: 1.48, wr: 0.31, axF: 1.27, axR: -1.24, noseY: 0.74, tailY: 0.98, wsBase: 0.92, wsTop: 0.18, roofEnd: -1.5, rearBase: -1.9, doors: 4 },
  suv: { name: 'SUV', top: 200, acc: 6, speed: 1, L: 4.85, W: 1.96, c: 0.3, belt: 1.18, roof: 1.74, wr: 0.4, axF: 1.48, axR: -1.45, noseY: 0.98, tailY: 1.12, wsBase: 1.02, wsTop: 0.32, roofEnd: -2.02, rearBase: -2.27, doors: 4 },
  taxi: { name: 'Taksi', top: 190, acc: 6, speed: 1.1, L: 4.8, W: 1.84, c: 0.2, belt: 0.98, roof: 1.44, wr: 0.33, axF: 1.43, axR: -1.38, noseY: 0.74, tailY: 0.9, wsBase: 0.8, wsTop: -0.05, roofEnd: -0.95, rearBase: -1.62, doors: 4, sign: true },
  van: { name: 'Furgon', top: 150, acc: 4.5, L: 5.3, W: 2.0, c: 0.26, belt: 1.12, roof: 2.25, wr: 0.37, axF: 1.85, axR: -1.75, noseY: 0.98, tailY: 1.12, wsBase: 1.95, wsTop: 1.28, roofEnd: -2.55, rearBase: -2.6, panel: true, doors: 2, speed: 0.9 },
  pickup: { name: 'Pikap', top: 175, acc: 5.5, speed: 0.95, L: 5.4, W: 2.0, c: 0.32, belt: 1.18, roof: 1.86, wr: 0.42, axF: 1.75, axR: -1.65, noseY: 1.02, tailY: 1.14, wsBase: 1.15, wsTop: 0.55, roofEnd: -0.45, rearBase: -0.6, bed: true, doors: 4 },
  bus: { name: 'Avtobus', top: 120, acc: 3, L: 11.5, W: 2.5, c: 0.34, belt: 1.25, roof: 2.72, wr: 0.5, axF: 2.95, axR: -2.95, noseY: 1.2, tailY: 1.25, wsBase: 5.6, wsTop: 5.45, roofEnd: -5.5, rearBase: -5.58, bus: true, speed: 0.72 },
  sport: { name: 'Ferrari', top: 300, acc: 11, speed: 1.35, L: 4.5, W: 1.95, wr: 0.34 },
};

const CREASE = Math.PI / 3;

function finish(g) {
  if (g.index) g = g.toNonIndexed();
  return g;
}

/** Yon profildan (shape: x — z o'qi, y — balandlik) kenglik bo'yicha cho'zilgan detal, qirralari yumaloq */
function extrude(list, shape, width, bt = 0.05, bs = 0.05, x = 0) {
  const depth = Math.max(0.01, width - 2 * bt);
  let g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bt > 0, bevelThickness: bt, bevelSize: bs, bevelSegments: 3, curveSegments: 14 });
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2 + x, 0, 0);
  g = toCreasedNormals(finish(g), CREASE);
  list.push(g);
}

function box(list, w, h, d, x, y, z, round = 0, rx = 0) {
  let g = round ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)) : new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  list.push(finish(g));
}

/** (z1,y1) dan (z2,y2) gacha qiya ustun (oyna romi) */
function strut(list, x, z1, y1, z2, y2, t, w) {
  const dz = z2 - z1,
    dy = y2 - y1;
  const g = new THREE.BoxGeometry(w, t, Math.hypot(dz, dy));
  g.rotateX(-Math.atan2(dy, dz));
  g.translate(x, (y1 + y2) / 2, (z1 + z2) / 2);
  list.push(finish(g));
}

function bodyShape(S) {
  const { L, c, belt, wr, axF, axR, noseY, tailY, wsBase, rearBase } = S;
  const h = L / 2,
    ra = wr + 0.07;
  const a0 = Math.asin(THREE.MathUtils.clamp((c - wr) / ra, -0.99, 0.99));
  const s = new THREE.Shape();
  s.moveTo(-h + 0.16, c);
  for (const ax of [axR, axF]) {
    s.lineTo(ax - ra * Math.cos(a0), c);
    s.absarc(ax, wr, ra, Math.PI - a0, a0, true); // g'ildirak arkasi
  }
  s.lineTo(h - 0.2, c);
  s.quadraticCurveTo(h + 0.01, c, h, c + 0.24); // old bamper
  s.quadraticCurveTo(h + 0.01, noseY, h - 0.14, noseY + 0.03);
  if (S.bus) s.lineTo(wsBase, belt + 0.02);
  else s.quadraticCurveTo(wsBase + (h - wsBase) * 0.45, belt + 0.02, wsBase, belt + 0.04); // kapot
  s.lineTo(rearBase, belt);
  s.quadraticCurveTo(-h + 0.12, belt - 0.01, -h + 0.03, tailY); // bagaj
  s.quadraticCurveTo(-h - 0.02, c + 0.12, -h + 0.16, c); // orqa bamper
  return s;
}

function glassShape(S) {
  const { belt, roof, wsBase, wsTop, roofEnd, rearBase } = S;
  const g = new THREE.Shape();
  g.moveTo(wsBase + 0.04, belt - 0.04);
  g.quadraticCurveTo(wsTop + (wsBase - wsTop) * 0.22, roof - 0.02, wsTop, roof);
  g.quadraticCurveTo((wsTop + roofEnd) / 2, roof + 0.03, roofEnd, roof);
  g.quadraticCurveTo(rearBase + (roofEnd - rearBase) * 0.15, roof - 0.04, rearBase, belt - 0.04);
  g.lineTo(wsBase + 0.04, belt - 0.04);
  return g;
}

function roofShape(S, t) {
  const { roof, wsTop, roofEnd } = S;
  const z1 = wsTop - 0.12,
    z2 = roofEnd + 0.1,
    m = (z1 + z2) / 2;
  const r = new THREE.Shape();
  r.moveTo(z1, roof - 0.03);
  r.quadraticCurveTo(m, roof + 0.02, z2, roof - 0.03);
  r.lineTo(z2, roof + t - 0.02);
  r.quadraticCurveTo(m, roof + t + 0.03, z1, roof + t - 0.02);
  r.lineTo(z1, roof - 0.03);
  return r;
}

/** Bitta tur uchun geometriyalar: { paint, glass, dark, chrome, plate, lit } */
export function buildKind(S) {
  const P = [],
    G = [],
    D = [],
    C = [],
    PL = [],
    LT = [];
  const { L, W, c, belt, roof, wsBase, wsTop, roofEnd, rearBase, noseY, tailY, axF, axR, wr } = S;
  const h = L / 2;
  const gw = W * (S.bus ? 0.97 : 0.84); // oynali qism biroz ichkarida (haqiqiy mashinalardagidek)

  // ── kuzov va oynalar ──
  extrude(P, bodyShape(S), W, S.bus ? 0.06 : 0.07, S.bus ? 0.05 : 0.06);
  extrude(G, glassShape(S), gw, 0.03, 0.02);
  extrude(P, roofShape(S, S.bus ? 0.22 : 0.05), gw + 0.04, 0.03, 0.02);
  const px = gw / 2 + 0.006;
  if (!S.bus) {
    for (const s of [-1, 1]) {
      strut(P, s * px, wsBase + 0.02, belt - 0.02, wsTop, roof, 0.07, 0.05); // A-ustun
      strut(P, s * px, roofEnd, roof, rearBase, belt - 0.02, S.doors === 2 ? 0.2 : 0.13, 0.05); // C-ustun
      if (S.doors === 4) {
        const zb = wsTop + (roofEnd - wsTop) * 0.46;
        box(P, 0.05, roof - belt, 0.09, s * px, (roof + belt) / 2, zb); // B-ustun
      }
      // oyna osti xrom chizig'i
      box(C, 0.02, 0.022, wsBase - rearBase - 0.1, s * (gw / 2 + 0.012), belt + 0.005, (wsBase + rearBase) / 2);
    }
  }
  // furgon: orqa qismi metall (oyna faqat oldinda)
  if (S.panel) box(P, gw + 0.03, roof - belt + 0.02, 0.75 - rearBase, 0, (roof + belt) / 2, (0.75 + rearBase) / 2, 0.04);
  // avtobus: yon oynalar orasidagi ustunlar, eshiklar, marshrut tablosi
  if (S.bus) {
    for (let z = -h + 1.3; z < h - 1.0; z += 1.45) box(P, gw + 0.03, roof - belt, 0.12, 0, (roof + belt) / 2, z);
    for (const zd of [4.55, 0]) box(D, 0.04, roof - c - 0.25, 1.2, -W / 2 - 0.01, (roof + c) / 2 + 0.05, zd); // eshiklar o'ng (trotuar) tomonda
    box(LT, 1.7, 0.24, 0.04, 0, roof - 0.18, h + 0.04);
    box(D, W - 0.3, 0.22, 0.03, 0, belt + 0.1, h + 0.045); // old oyna osti qora chiziq
  }
  // pikap: ochiq kuzov (ichi qora, chetlari bort)
  if (S.bed) {
    const z1 = -h + 0.12,
      z2 = rearBase - 0.12;
    box(D, W - 0.18, 0.02, z2 - z1, 0, belt + 0.005, (z1 + z2) / 2);
    for (const s of [-1, 1]) box(P, 0.07, 0.07, z2 - z1, s * (W / 2 - 0.08), belt + 0.035, (z1 + z2) / 2, 0.02);
    box(P, W - 0.1, 0.07, 0.07, 0, belt + 0.035, z1, 0.02);
    box(P, W - 0.1, 0.32, 0.07, 0, belt + 0.16, z2 + 0.03, 0.02); // kabina orqa devori
  }
  // taksi: tomidagi chiroqli belgi
  if (S.sign) {
    const zm = (wsTop + roofEnd) / 2;
    box(LT, 0.6, 0.18, 0.24, 0, roof + 0.14, zm, 0.04);
    box(D, 0.64, 0.03, 0.28, 0, roof + 0.045, zm);
  }

  // ── old va orqa qism ──
  if (!S.bus) {
    box(D, W * 0.46, 0.17, 0.06, 0, c + 0.36, h + 0.05, 0.03); // panjara (radiator)
    box(C, W * 0.47, 0.02, 0.065, 0, c + 0.45, h + 0.05); // panjara ustidagi xrom
    box(D, W * 0.7, 0.1, 0.06, 0, c + 0.12, h + 0.01, 0.03); // pastki havo olgich
    box(D, W * 0.8, 0.08, 0.06, 0, c + 0.1, -h - 0.05, 0.03); // orqa diffuzor
    for (const s of [-1, 1]) box(C, 0.07, 0.07, 0.12, s * W * 0.28, c + 0.08, -h - 0.06, 0, 0); // chiqindi quvurlari
  } else {
    box(D, W - 0.2, 0.32, 0.05, 0, c + 0.25, h + 0.05, 0.04);
    box(D, W - 0.2, 0.32, 0.05, 0, c + 0.25, -h - 0.05, 0.04);
  }
  // raqam taxtalari
  box(PL, 0.52, 0.12, 0.02, 0, c + 0.26, h + (S.bus ? 0.06 : 0.08));
  box(PL, 0.52, 0.12, 0.02, 0, S.bus ? c + 0.7 : tailY - 0.3, -h - 0.075);

  // ── yon tomon: eshik chiziqlari, tutqichlar, ko'zgular, ostonalar ──
  if (!S.bus) {
    const doorZ = S.doors === 4 ? [wsBase + 0.02, wsTop + (roofEnd - wsTop) * 0.46, rearBase + 0.25] : [wsBase + 0.02, rearBase + 0.35];
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.004);
      for (const z of doorZ) box(D, 0.008, belt - c - 0.12, 0.012, x, (belt + c + 0.12) / 2, z);
      box(D, 0.008, 0.012, doorZ[0] - doorZ[doorZ.length - 1], x, c + 0.1, (doorZ[0] + doorZ[doorZ.length - 1]) / 2);
      for (let k = 0; k < doorZ.length - 1; k++) box(C, 0.03, 0.025, 0.16, s * (W / 2 + 0.01), belt - 0.12, doorZ[k] - 0.3);
      // ko'zgu
      box(P, 0.2, 0.11, 0.1, s * (gw / 2 + 0.13), belt + 0.1, wsBase - 0.12, 0.03);
      box(D, 0.08, 0.04, 0.05, s * (gw / 2 + 0.03), belt + 0.06, wsBase - 0.08);
      // ostona (qora)
      box(D, 0.05, 0.08, axF - axR - (wr + 0.07) * 2 - 0.05, s * (W / 2 - 0.02), c + 0.03, (axF + axR) / 2);
    }
  }
  const merge = (l) => (l.length ? mergeGeometries(l, false) : null);
  return { paint: merge(P), glass: merge(G), dark: merge(D), chrome: merge(C), plate: merge(PL), lit: merge(LT) };
}

/** Fara va stop-chiroq joylari (lokal): { hz, hy, tz, ty, x } */
export function lightSpots(S) {
  const h = S.L / 2;
  if (S.bus) return { hz: h + 0.04, hy: S.c + 0.55, tz: -h - 0.04, ty: S.c + 0.75, x: S.W / 2 - 0.3 };
  // kuzov qirrasi (bevel) ~6 sm tashqariga chiqadi — chiroqlar undan biroz bo'rtib tursin
  return { hz: h + 0.0, hy: S.noseY - 0.1, tz: -h - 0.01, ty: S.tailY - 0.1, x: S.W / 2 - 0.3 };
}

/** G'ildirak: yumaloq shina (lathe) + ichki qora disk; alyuminiy disk — 5 ta parrak. Birlik radius, kenglik 1 (x o'qi) */
export function wheelGeometries(low = false) {
  // low — kuchsiz qurilmalar uchun (tez rejim): kamroq bo'lak, ~3 baravar kam uchburchak (yuzlab g'ildirak chiziladi)
  const seg = low ? 14 : 28;
  const prof = [
    [0.6, -0.5],
    [0.88, -0.5],
    [0.97, -0.42],
    [1.0, -0.22],
    [1.0, 0.22],
    [0.97, 0.42],
    [0.88, 0.5],
    [0.6, 0.5],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  let tire = new THREE.LatheGeometry(prof, seg);
  tire.rotateZ(Math.PI / 2);
  tire = toCreasedNormals(finish(tire), CREASE);
  const inner = new THREE.CylinderGeometry(0.6, 0.6, 0.04, low ? 12 : 24);
  inner.rotateZ(Math.PI / 2);
  const tireGeo = mergeGeometries([tire, finish(inner)], false);

  const rim = [];
  const ring = new THREE.TorusGeometry(0.6, 0.05, low ? 4 : 8, seg);
  ring.rotateY(Math.PI / 2);
  for (const x of [-0.36, 0.36]) {
    const r = ring.clone();
    r.translate(x, 0, 0);
    rim.push(finish(r));
    const cap = new THREE.CylinderGeometry(0.14, 0.16, 0.06, low ? 8 : 16);
    cap.rotateZ(Math.PI / 2);
    cap.translate(x, 0, 0);
    rim.push(finish(cap));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const sp = new THREE.BoxGeometry(0.06, 0.48, 0.1);
      sp.translate(0, 0.33, 0);
      sp.rotateX(a);
      sp.translate(x, 0, 0);
      rim.push(finish(sp));
    }
  }
  return { tire: tireGeo, rim: mergeGeometries(rim, false) };
}
