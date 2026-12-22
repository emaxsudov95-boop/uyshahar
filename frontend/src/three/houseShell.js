// Uy qobig'i: tashqi/ichki devorlar, derazalar, eshiklar, pol-shift va tom.
// city=true — shahar uchun yengil versiya (faqat tashqi ko'rinish),
// city=false — interyer turi uchun to'liq versiya (ichki devorlar, pollar, shiftlar).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat, matVariant } from './materials.js';
import { BASE_Y, EXT_T, FLOOR_H, INT_T, SLAB_T, WALL_H, floorY, stairVoid } from './plan.js';
import { rng } from './textures.js';
import { windowPane } from './facade.js';
import { houseDetails } from './houseDetails.js';

// Har bir uy o'ziga xos ko'rinishi uchun: rang palitralari (uslub bo'yicha)
const DOORS = [0x1f2f4a, 0x24412f, 0x7a2323, 0x1a1a1a, 0x5b3a29];
const PAINTS = [0xf2eee7, 0xe9ddcb, 0xdfe3e0, 0xe6dccf, 0xd5dbcc, 0xe6d6cf, 0xd3dce3, 0xeee4d3];
const WOOD_FLOORS = [0xf0e2d0, 0xd9b99a, 0xb8916e, 0xece6dd, 0xc9a27c];
const SOFAS = ['fabricSand', 'fabricGrey', 'fabricOlive', 'fabricBlue', 'fabricWhite', 'leather', 'fabricRust'];

/**
 * Uy dizayni to'plami: uslub + "urug'" (seed) asosida har bir uy uchun takrorlanmas ranglar va shakllar.
 * Bir uy har doim bir xil ko'rinadi (seed o'zgarmaydi), lekin qo'shni uylar bir-biridan farq qiladi.
 */
export function styleKit(style, seed = 0) {
  const r = rng(seed * 7919 + 13);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const v = (key, color) => (color === 0xffffff ? key : matVariant(key, color));
  const door = r() < 0.35 ? 'doorWood' : matVariant('doorDark', pick(DOORS));
  const interior = {
    paints: { living: pick(PAINTS), master: pick(PAINTS), bedroom: pick(PAINTS), study: pick(PAINTS), hall: pick(PAINTS) },
    floorWood: matVariant('floorWood', pick(WOOD_FLOORS)),
    sofa: pick(SOFAS),
    cabinet: pick(['cabinetWhite', 'cabinetDark', 'cabinetSage', matVariant('cabinetWhite', 0x5e7686), matVariant('cabinetWhite', 0xd8c3a5)]),
  };
  let kit;
  switch (style) {
    case 'classic': {
      const wall = v('brick', pick([0xffffff, 0xffffff, 0xd9b8a8, 0xb59a8c, 0xf3eee8]));
      kit = {
        wall, accent: wall,
        frame: pick(['frameWhite', 'frameWhite', 'frameBlack']),
        roof: pick(['gable', 'gable', 'hip']),
        roofMat: pick(['roofSlate', matVariant('roofSlate', 0x9c948d), matVariant('roofTiles', 0xa4705a), matVariant('roofSlate', 0x7b8a99)]),
        garage: pick(['garageWhite', 'garageWood']),
        door, trim: 'trimWhite', plinth: 'concreteDark', muntins: r() < 0.75, chimney: r() < 0.8,
      };
      break;
    }
    case 'mediterranean': {
      const wall = v('stuccoCream', pick([0xffffff, 0xe0a882, 0xf2e2b8, 0xf3efe8, 0xe9cfa3, 0xd9b9a0]));
      kit = {
        wall, accent: wall,
        frame: pick(['frameBronze', 'frameWhite', 'frameBlack']),
        roof: pick(['hip', 'hip', 'gable']),
        roofMat: v('roofTiles', pick([0xffffff, 0xe0b49b, 0xc98e74, 0xb9a08a])),
        garage: pick(['garageWood', 'garageWhite']),
        door, trim: 'trimWhite', plinth: 'concreteDark',
        shutters: r() < 0.85,
        shutter: pick(['doorWood', matVariant('doorDark', 0x3e5a45), matVariant('doorDark', 0x3d5670), matVariant('trimWhite', 0xe8e4dc)]),
        chimney: r() < 0.4,
      };
      break;
    }
    case 'dark': {
      kit = {
        wall: v('darkClad', pick([0xffffff, 0xffffff, 0xb8a490, 0x9aa3ad, 0x8d8a83])),
        accent: v('woodClad', pick([0xffffff, 0xc49a74, 0x9b7556])),
        frame: pick(['frameBlack', 'frameBronze']),
        roof: pick(['flat', 'shed', 'shed']),
        roofMat: matVariant('roofSlate', pick([0x55585c, 0x3c3f43, 0x6b625a])),
        garage: pick(['garageDark', 'garageWood']),
        door: 'doorWood', trim: 'frameBlack', plinth: 'concreteDark', balcony: r() < 0.6,
      };
      break;
    }
    case 'tower':
      kit = { wall: 'concrete', accent: 'concrete', frame: 'frameBlack', roof: 'none', roofMat: 'roofFlat', garage: 'garageDark', door: 'doorDark', trim: 'frameBlack', plinth: 'concrete' };
      break;
    default: {
      const dark = r() < 0.18;
      kit = {
        wall: v('stuccoWhite', dark ? 0x6a6d72 : pick([0xffffff, 0xffffff, 0xd9d6cf, 0xe6ddcf, 0xd0d6da])),
        accent: pick(['woodClad', matVariant('woodClad', 0xb98c62), matVariant('woodClad', 0x8f6b4e), 'concrete', 'darkClad']),
        frame: pick(['frameBlack', 'frameBlack', 'frameBronze', 'frameWhite']),
        roof: pick(['flat', 'flat', 'shed']),
        roofMat: matVariant('roofSlate', pick([0x55585c, 0x7a7d80, 0x4a4d52])),
        garage: pick(['garageWood', 'garageWhite', 'garageDark']),
        door, trim: 'frameBlack', plinth: 'concrete', balcony: r() < 0.55,
      };
    }
  }
  kit.interior = interior;
  kit.shutter = kit.shutter || 'doorWood';
  return kit;
}

export function roomWallMat(room, kit) {
  if (!room) return 'wall';
  if (room.type === 'bath') return 'wallTile';
  if (room.type === 'garage') return 'concrete';
  const paint = kit?.interior?.paints[room.type] ?? kit?.interior?.paints.living;
  if (paint) return matVariant('wall', paint);
  if (room.type === 'master') return 'wallWarm';
  if (room.type === 'study') return 'wallGreen';
  return 'wall';
}

export function roomFloorMat(room, kit) {
  if (room.type === 'bath') return 'floorTile';
  if (room.type === 'garage') return 'floorGarage';
  if (room.type === 'kitchen' || room.type === 'hall') return 'floorStone';
  return kit?.interior?.floorWood || 'floorWood';
}

// Devor bo'lagini qo'shish: o'q bo'ylab s1..s2, balandlik y1..y2, chiziqdan perpendikulyar siljish off
function piece(b, key, w, s1, s2, y1, y2, t, off = 0) {
  if (s2 - s1 < 0.01 || y2 - y1 < 0.01) return;
  const len = s2 - s1,
    mid = (s1 + s2) / 2,
    h = y2 - y1;
  if (w.axis === 'x') b.box(key, len, h, t, mid, y1 + h / 2, w.c + off);
  else b.box(key, t, h, len, w.c + off, y1 + h / 2, mid);
}

// Devor chizig'idagi nuqta koordinatasi
function at(w, s, off = 0) {
  return w.axis === 'x' ? { x: s, z: w.c + off } : { x: w.c + off, z: s };
}

function wallLayers(b, w, y0, y1, layers, openings, fy) {
  // layers: [{ key, t, off }]
  const sorted = [...openings].sort((p, q) => p.c - q.c);
  let cur = w.a;
  for (const o of sorted) {
    const s = o.c - o.w / 2,
      e = o.c + o.w / 2;
    for (const L of layers) {
      piece(b, L.key, w, cur, s, y0, y1, L.t, L.off);
      if (o.sill > 0) piece(b, L.key, w, s, e, y0, fy + o.sill, L.t, L.off);
      piece(b, L.key, w, s, e, fy + o.top, y1, L.t, L.off);
    }
    cur = e;
  }
  for (const L of layers) piece(b, L.key, w, cur, w.b, y0, y1, L.t, L.off);
}

function windowFill(b, w, o, fy, kit, opts, r, outward) {
  const s = o.c - o.w / 2,
    e = o.c + o.w / 2;
  const y1 = fy + o.sill,
    y2 = fy + o.top;
  const h = y2 - y1;
  const id = 1 + Math.floor(r() * 58); // xona ko'rinishi (rasm, parda, chiroq) shu songa bog'liq
  const fr = kit.frame;
  const fw = 0.055,
    fd = 0.1;
  // shisha
  if (opts.city) {
    const p = at(w, o.c, outward * 0.04);
    b.add(windowPane(o.w, h, o.sill, id), 'winRoom', { x: p.x, y: (y1 + y2) / 2, z: p.z, ry: w.axis === 'x' ? (outward > 0 ? 0 : Math.PI) : (outward * Math.PI) / 2 });
  } else piece(b, 'glassInterior', w, s, e, y1, y2, 0.02, outward * 0.02);
  // rom
  piece(b, fr, w, s, e, y1, y1 + fw, fd, outward * 0.02);
  piece(b, fr, w, s, e, y2 - fw, y2, fd, outward * 0.02);
  piece(b, fr, w, s, s + fw, y1, y2, fd, outward * 0.02);
  piece(b, fr, w, e - fw, e, y1, y2, fd, outward * 0.02);
  // oraliq ustunlar
  const nv = o.kind === 'glass' ? Math.max(1, Math.round(o.w / 1.5)) : o.w > 1.5 ? 2 : 1;
  for (let k = 1; k < nv; k++) {
    const c = s + (o.w * k) / nv;
    piece(b, fr, w, c - fw / 2, c + fw / 2, y1, y2, fd, outward * 0.02);
  }
  if (kit.muntins && o.kind === 'window') {
    piece(b, fr, w, s, e, y1 + h * 0.5 - 0.02, y1 + h * 0.5 + 0.02, 0.05, outward * 0.03);
    piece(b, fr, w, s, e, y1 + h * 0.5 - 0.02, y1 + h * 0.5 + 0.02, 0.05, -outward * 0.03);
  }
  // tashqi deraza tokchasi
  if (o.sill > 0.2) piece(b, kit.trim === 'frameBlack' ? 'frameBlack' : 'trimWhite', w, s - 0.06, e + 0.06, y1 - 0.06, y1, 0.08, outward * (EXT_T / 2 + 0.03));
  if (kit.muntins && o.sill > 0.2) piece(b, 'trimWhite', w, s - 0.08, e + 0.08, y2, y2 + 0.14, 0.05, outward * (EXT_T / 2 + 0.02));
  // O'rta yer dengizi uslubi: yog'och darpardalar
  if (kit.shutters && o.kind === 'window' && o.w < 1.8) {
    const sw = Math.min(0.55, o.w / 2);
    piece(b, kit.shutter, w, s - sw - 0.05, s - 0.05, y1, y2, 0.04, outward * (EXT_T / 2 + 0.03));
    piece(b, kit.shutter, w, e + 0.05, e + sw + 0.05, y1, y2, 0.04, outward * (EXT_T / 2 + 0.03));
  }
  // ichki tokcha (interyer)
  if (!opts.city && o.sill > 0.2) piece(b, 'cabinetWhite', w, s - 0.04, e + 0.04, y1 - 0.03, y1, 0.18, -outward * 0.12);
}

function frontDoor(b, w, o, fy, kit, outward) {
  const s = o.c - o.w / 2,
    e = o.c + o.w / 2;
  const y1 = fy,
    y2 = fy + o.top;
  piece(b, kit.door, w, s + 0.04, e - 0.04, y1, y2 - 0.04, 0.07, outward * 0.05);
  piece(b, kit.frame, w, s, s + 0.05, y1, y2, 0.14, outward * 0.03);
  piece(b, kit.frame, w, e - 0.05, e, y1, y2, 0.14, outward * 0.03);
  piece(b, kit.frame, w, s, e, y2 - 0.05, y2, 0.14, outward * 0.03);
  // tutqich
  const hp = at(w, e - 0.18, outward * 0.12);
  b.box('metalBlack', w.axis === 'x' ? 0.03 : 0.04, 0.6, w.axis === 'x' ? 0.04 : 0.03, hp.x, y1 + 1.05, hp.z);
  const hp2 = at(w, e - 0.18, -outward * 0.02);
  b.box('metalBlack', w.axis === 'x' ? 0.03 : 0.04, 0.6, w.axis === 'x' ? 0.04 : 0.03, hp2.x, y1 + 1.05, hp2.z);
}

function interiorDoor(b, w, o, fy, r) {
  const s = o.c - o.w / 2,
    e = o.c + o.w / 2;
  const top = fy + o.top;
  // nalichniklar (ikkala tomonda)
  for (const sg of [1, -1]) {
    piece(b, 'trimWhite', w, s - 0.07, s, fy, top + 0.07, 0.02, sg * (INT_T / 2 + 0.01));
    piece(b, 'trimWhite', w, e, e + 0.07, fy, top + 0.07, 0.02, sg * (INT_T / 2 + 0.01));
    piece(b, 'trimWhite', w, s - 0.07, e + 0.07, top, top + 0.07, 0.02, sg * (INT_T / 2 + 0.01));
  }
  if (o.kind !== 'door') return;
  // ochiq eshik tabaqasi (devorga qarab 90° burilgan) — yo'lak/zalga emas, xona ichiga ochiladi,
  // shunda zal va zina oldi bo'sh qoladi
  let sg = r() < 0.5 ? 1 : -1;
  const corridor = (rm) => rm && (rm.type === 'hall' || rm.type === 'landing');
  if (corridor(w.roomB) && !corridor(w.roomA)) sg = -1;
  else if (corridor(w.roomA) && !corridor(w.roomB)) sg = 1;
  const hinge = at(w, s + 0.02, sg * 0.04);
  const leafW = o.w - 0.06;
  o.leaf = { s: s + 0.02, sg, len: leafW + 0.04 }; // walker.js uchun (tabaqa ham to'siq)
  if (w.axis === 'x') b.box('cabinetWhite', 0.04, o.top - 0.02, leafW, hinge.x + 0.02, fy + (o.top - 0.02) / 2, hinge.z + sg * leafW / 2);
  else b.box('cabinetWhite', leafW, o.top - 0.02, 0.04, hinge.x + sg * leafW / 2, fy + (o.top - 0.02) / 2, hinge.z + 0.02);
  const hp = w.axis === 'x' ? { x: hinge.x + 0.05, z: hinge.z + sg * (leafW - 0.08) } : { x: hinge.x + sg * (leafW - 0.08), z: hinge.z + 0.05 };
  b.sphere('brass', 0.025, hp.x, fy + 1.0, hp.z, { seg: 8, segY: 6 });
}

/**
 * Uy qobig'ini quradi.
 * @returns {{ group: THREE.Group, garageDoors: THREE.Mesh[], parts: object }}
 */
export function buildShell(plan, property, opts = {}) {
  const city = !!opts.city;
  const kit = styleKit(plan.style, plan.seed);
  const r = rng((property.plot || property.towerFloor || 7) * 31 + 5);
  const b = new Builder(); // asosiy (devorlar, derazalar)
  const floorsB = [new Builder(), new Builder()]; // interyer: har qavat uchun alohida
  const ceilB = [new Builder(), new Builder()];
  const garageDoors = [];

  const target = (f) => (city ? b : floorsB[f]);

  for (const w of plan.walls) {
    const f = w.floor;
    const fy = floorY(f);
    const T = target(f);
    if (w.none) continue;
    if (w.ext) {
      const room = w.roomA || w.roomB;
      const outward = w.roomA ? 1 : -1;
      const isGarage = room.type === 'garage';
      const y0 = f === 0 ? 0 : fy;
      const y1 = isGarage ? 3.05 : fy + FLOOR_H;
      const side = w.axis === 'z' ? (w.roomA ? 'E' : 'W') : w.roomA ? 'S' : 'N';
      let ext = kit.wall;
      if ((room.type === 'hall' || room.type === 'landing') && side === 'S') ext = kit.accent;
      if (isGarage && (plan.style === 'modern' || plan.style === 'dark')) ext = plan.style === 'modern' ? 'stuccoGrey' : kit.wall;
      if (plan.style === 'modern' && room.type === 'living' && side === 'W') ext = 'woodClad';
      const layers = city
        ? [{ key: ext, t: EXT_T, off: 0 }]
        : [
            { key: ext, t: 0.1, off: outward * (EXT_T / 2 - 0.05) },
            { key: roomWallMat(room, kit), t: EXT_T - 0.1, off: -outward * 0.05 },
          ];
      wallLayers(T, w, y0, y1, layers, w.openings, fy);
      // poydevor (plinth)
      if (f === 0 && !plan.apartment) piece(T, kit.plinth, w, w.a - 0.02, w.b + 0.02, 0, BASE_Y, EXT_T + 0.04, 0);
      for (const o of w.openings) {
        if (o.kind === 'window' || o.kind === 'glass') windowFill(T, w, o, fy, kit, { city }, r, outward);
        else if (o.kind === 'front') frontDoor(T, w, o, fy, kit, outward);
        else if (o.kind === 'garage') {
          const len = o.w,
            h = o.top;
          const geo = new THREE.BoxGeometry(w.axis === 'x' ? len : 0.08, h, w.axis === 'x' ? 0.08 : len);
          const p = at(w, o.c, outward * 0.06);
          const m = new THREE.Mesh(geo, mat(kit.garage));
          // UV: garaj eshigi tekstura proporsiyasi
          m.position.set(p.x, h / 2 + 0.02, p.z);
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData = { closedY: h / 2 + 0.02, openY: h + 0.35, open: 0, target: 0, far: 260 };
          garageDoors.push(m);
          // garaj eshigi romi
          piece(T, kit.frame, w, o.c - len / 2 - 0.06, o.c - len / 2, 0, h + 0.06, 0.16, outward * 0.04);
          piece(T, kit.frame, w, o.c + len / 2, o.c + len / 2 + 0.06, 0, h + 0.06, 0.16, outward * 0.04);
          piece(T, kit.frame, w, o.c - len / 2 - 0.06, o.c + len / 2 + 0.06, h, h + 0.06, 0.16, outward * 0.04);
        }
      }
    } else if (city) {
      // shaharda faqat garaj bilan umumiy devor ko'rinishi mumkin (garaj tomi ustida)
      if (w.roomA.type === 'garage' || w.roomB.type === 'garage') piece(T, kit.wall, w, w.a, w.b, 2.9, fy + FLOOR_H, EXT_T, 0);
    } else {
      // ichki devor: ikki tomoni har xil material bo'lishi mumkin (hammom — plitka)
      const y0 = fy,
        y1 = fy + WALL_H;
      const layers = [
        { key: roomWallMat(w.roomA, kit), t: INT_T / 2, off: -INT_T / 4 },
        { key: roomWallMat(w.roomB, kit), t: INT_T / 2, off: INT_T / 4 },
      ];
      wallLayers(T, w, y0, y1, layers, w.openings, fy);
      for (const o of w.openings) interiorDoor(T, w, o, fy, r);
    }
  }

  if (!city) buildFloorsAndCeilings(plan, floorsB, ceilB, kit);
  else {
    buildCityExtras(b, plan, kit);
    houseDetails(b, plan, kit, property.plot || plan.seed || 1);
  }
  // 2-qavat balkoni (ba'zi zamonaviy uylarda) — shaharda ham, ichkaridan ham ko'rinadi
  if (kit.balcony && plan.floors === 2 && !plan.apartment) buildBalcony(city ? b : floorsB[1], plan, kit);

  const group = new THREE.Group();
  const parts = {};
  if (city) {
    const main = b.build({ name: 'shell' });
    group.add(main);
    parts.roof = buildRoof(plan, kit);
    if (parts.roof) group.add(parts.roof);
  } else {
    parts.floors = floorsB.slice(0, plan.floors).map((fb, i) => {
      const g = fb.build({ name: 'floor' + i });
      group.add(g);
      return g;
    });
    parts.ceilings = ceilB.slice(0, plan.floors).map((cb, i) => {
      const g = cb.build({ name: 'ceil' + i });
      group.add(g);
      return g;
    });
  }
  for (const gd of garageDoors) group.add(gd);
  return { group, garageDoors, parts, kit };
}

function buildBalcony(b, plan, kit) {
  // orqa tomonda, asosiy yotoqxona derazasi oldida osma balkon
  const master = plan.rooms.find((r) => r.type === 'master') || plan.rooms.find((r) => r.floor === 1);
  if (!master) return;
  const w = Math.min(4.2, master.x2 - master.x1 - 0.6);
  const cx = (master.x1 + master.x2) / 2;
  const y = floorY(1);
  const depth = 1.5;
  const z = plan.zB - EXT_T / 2 - depth / 2;
  b.box(kit.wall, w, 0.22, depth, cx, y - 0.11, z);
  b.box('deckWood', w - 0.06, 0.02, depth - 0.06, cx, y + 0.01, z);
  b.box('glassRail', w, 1.0, 0.02, cx, y + 0.5, z - depth / 2 + 0.02);
  b.box('glassRail', 0.02, 1.0, depth, cx - w / 2 + 0.02, y + 0.5, z);
  b.box('glassRail', 0.02, 1.0, depth, cx + w / 2 - 0.02, y + 0.5, z);
  b.box(kit.frame, w + 0.04, 0.04, 0.05, cx, y + 1.0, z - depth / 2 + 0.02);
}

const stairVoidX1 = (plan) => stairVoid(plan).x1;

function buildFloorsAndCeilings(plan, floorsB, ceilB, kit) {
  const st = plan.stairs;
  for (const room of plan.rooms) {
    const f = room.floor;
    const fy = room.type === 'garage' ? 0.05 : floorY(f);
    const B = floorsB[f];
    const w = room.x2 - room.x1,
      d = room.z2 - room.z1,
      cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    const voidHere = st && f === 1 && room.type === 'landing';
    const slabKey = 'ceiling';
    // Pol qoplamasi va uning ostidagi plita
    const addFloor = (x1, x2, z1, z2) => {
      if (x2 - x1 < 0.01 || z2 - z1 < 0.01) return;
      B.flat(roomFloorMat(room, kit), x2 - x1, z2 - z1, (x1 + x2) / 2, fy + 0.004, (z1 + z2) / 2);
      if (f === 0) B.box(room.type === 'garage' ? 'concrete' : 'concreteDark', x2 - x1, fy, z2 - z1, (x1 + x2) / 2, fy / 2, (z1 + z2) / 2);
      else B.box(slabKey, x2 - x1, SLAB_T, z2 - z1, (x1 + x2) / 2, fy - SLAB_T / 2, (z1 + z2) / 2);
    };
    if (voidHere) {
      const vx1 = stairVoidX1(plan),
        vx2 = st.x2 + 0.12,
        vz1 = st.z1,
        vz2 = st.z2;
      addFloor(room.x1, room.x2, room.z1, vz1);
      addFloor(room.x1, room.x2, vz2, room.z2);
      addFloor(vx2, room.x2, vz1, vz2);
      addFloor(room.x1, vx1, vz1, vz2);
      // bo'shliq atrofida shisha panjara (zinaning yuqori uchi ochiq — tushish uchun)
      const rz1 = vz1 + (vz2 - vz1) * 0.25;
      for (const rx of [vx2, vx1]) {
        // sharq va g'arb tomonda (g'arbda — hammom eshigidan keladigan yo'lak)
        if (rx === vx1 && vx1 - room.x1 < 0.5) continue;
        B.box('glassRail', 0.02, 1.0, vz2 - rz1, rx, fy + 0.5, (rz1 + vz2) / 2);
        B.box('metalBlack', 0.05, 0.05, vz2 - rz1, rx, fy + 1.0, (rz1 + vz2) / 2);
      }
      B.box('glassRail', vx2 - vx1, 1.0, 0.02, (vx1 + vx2) / 2, fy + 0.5, vz2);
      B.box('metalBlack', vx2 - vx1, 0.05, 0.05, (vx1 + vx2) / 2, fy + 1.0, vz2);
    } else addFloor(room.x1, room.x2, room.z1, room.z2);

    // Shift
    const ch = room.type === 'garage' ? 3.0 : fy + WALL_H;
    const C = ceilB[room.type === 'garage' ? 0 : f];
    if (st && f === 0 && room.type === 'hall' && plan.floors > 1) {
      // zinapoya tepasida shiftda teshik (ilgari zina shiftga kirib ketardi)
      const vx1 = stairVoidX1(plan),
        vx2 = st.x2 + 0.12;
      const cf = (x1, x2, z1, z2) => {
        if (x2 - x1 > 0.01 && z2 - z1 > 0.01) C.flat('ceiling', x2 - x1, z2 - z1, (x1 + x2) / 2, ch - 0.002, (z1 + z2) / 2, { rx: Math.PI / 2 });
      };
      cf(room.x1, room.x2, room.z1, st.z1);
      cf(room.x1, room.x2, st.z2, room.z2);
      cf(vx2, room.x2, st.z1, st.z2);
      cf(room.x1, vx1, st.z1, st.z2);
    } else C.flat('ceiling', w, d, cx, ch - 0.002, cz, { rx: Math.PI / 2 });
    if (room.type === 'garage') C.box('roofFlat', w + 0.3, 0.25, d + 0.3, cx, ch + 0.13, cz);
    else if (f === plan.floors - 1) C.box('ceiling', w, SLAB_T, d, cx, ch + SLAB_T / 2, cz);
    // LED yashirin yoritish (mehmonxona va yotoqxonada)
    if (room.type === 'living' || room.type === 'master') {
      const ins = 0.45;
      // LED chiziqlar xonaning o'z svet tugmasiga bog'liq — alohida yig'iladi (interior.js)
      const LB = (room._ledB = new Builder());
      LB.box('led', w - ins * 2, 0.02, 0.03, cx, ch - 0.12, room.z1 + ins);
      LB.box('led', w - ins * 2, 0.02, 0.03, cx, ch - 0.12, room.z2 - ins);
      LB.box('led', 0.03, 0.02, d - ins * 2, room.x1 + ins, ch - 0.12, cz);
      LB.box('led', 0.03, 0.02, d - ins * 2, room.x2 - ins, ch - 0.12, cz);
      // tushirilgan shift (gipsokarton) chetlari
      C.box('ceiling', w, 0.12, ins - 0.05, cx, ch - 0.06, room.z1 + (ins - 0.05) / 2);
      C.box('ceiling', w, 0.12, ins - 0.05, cx, ch - 0.06, room.z2 - (ins - 0.05) / 2);
      C.box('ceiling', ins - 0.05, 0.12, d, room.x1 + (ins - 0.05) / 2, ch - 0.06, cz);
      C.box('ceiling', ins - 0.05, 0.12, d, room.x2 - (ins - 0.05) / 2, ch - 0.06, cz);
    }
    // Plintuslar
    if (room.type !== 'garage' && room.type !== 'bath') {
      const skirt = (side) => {
        const along = side === 'N' || side === 'S';
        const blocks = room.sides[side]
          .filter((o) => o.kind !== 'window' && o.kind !== 'stairs')
          .map((o) => [o.c - o.w / 2, o.c + o.w / 2])
          .sort((p, q) => p[0] - q[0]);
        let cur = along ? room.x1 : room.z1;
        const end = along ? room.x2 : room.z2;
        const segs = [];
        for (const [s, e] of blocks) {
          if (s > cur) segs.push([cur, s]);
          cur = Math.max(cur, e);
        }
        if (cur < end) segs.push([cur, end]);
        const inset = room.ext[side] ? EXT_T / 2 + 0.006 : INT_T / 2 + 0.006;
        for (const [s, e] of segs) {
          if (e - s < 0.1) continue;
          if (along) {
            const z = side === 'N' ? room.z1 + inset : room.z2 - inset;
            B.box('trimWhite', e - s, 0.09, 0.012, (s + e) / 2, fy + 0.045, z);
          } else {
            const x = side === 'W' ? room.x1 + inset : room.x2 - inset;
            B.box('trimWhite', 0.012, 0.09, e - s, x, fy + 0.045, (s + e) / 2);
          }
        }
      };
      ['N', 'S', 'W', 'E'].forEach(skirt);
    }
  }

  // Zinapoya
  if (st) {
    // Zina: pastdan (z2) yuqoriga (z1) ko'tariladi. Pog'onalar uzunlikning 80% ida (walker.js ham shu qiyalikda yuradi),
    // qolgan 20% — 2-qavat sathidagi maydoncha, undan sharq tomonga zalga chiqiladi.
    const B = floorsB[0];
    const y0 = floorY(0);
    const L = st.z2 - st.z1;
    const Ls = L * 0.8;
    const n = st.steps - 1; // oxirgi (16-) pog'ona — maydoncha
    const rise = FLOOR_H / st.steps;
    const run = Ls / n;
    const w = st.x2 - st.x1;
    const xc = (st.x1 + st.x2) / 2;
    for (let i = 0; i < n; i++) {
      const top = y0 + rise * (i + 1);
      const z = st.z2 - run * (i + 0.5);
      B.box('wall', w, top - y0 - 0.04, run, xc, y0 + (top - y0 - 0.04) / 2, z);
      B.box('oak', w + 0.02, 0.04, run + 0.025, xc, top - 0.02, z + 0.0125);
    }
    // yuqori maydoncha: zal poligacha (bo'shliq chetigacha) yetadi — oraliq qolmasin
    const pz1 = st.z1,
      pz2 = st.z2 - Ls,
      px2 = st.x2 + 0.12;
    const yt = floorY(1);
    B.box('wall', px2 - st.x1, yt - y0 - 0.04, pz2 - pz1, (st.x1 + px2) / 2, y0 + (yt - y0 - 0.04) / 2, (pz1 + pz2) / 2);
    B.box('oak', px2 - st.x1, 0.04, pz2 - pz1, (st.x1 + px2) / 2, yt - 0.02, (pz1 + pz2) / 2);
    // shisha panjara — faqat pog'onali qism bo'ylab (maydonchada zal panjarasi davom etadi)
    const len = Math.hypot(Ls, FLOOR_H);
    const ang = Math.atan2(FLOOR_H, Ls);
    const rx = st.x2 + 0.03;
    const mz = st.z2 - Ls / 2;
    B.box('glassRail', 0.02, 0.9, len, rx, y0 + FLOOR_H / 2 + 0.5, mz, 0, { rx: ang });
    B.box('metalBlack', 0.045, 0.045, len, rx, y0 + FLOOR_H / 2 + 0.96, mz, 0, { rx: ang });
    B.box('metalBlack', 0.05, 0.96, 0.05, rx, y0 + 0.48, st.z2 - 0.03); // pastki ustuncha
    // devor tomonda yog'och tutqich
    B.box('walnut', 0.05, 0.05, len, st.x1 + 0.03, y0 + FLOOR_H / 2 + 0.9, mz, 0, { rx: ang });
  }
}

// Shahar versiyasi: soyabon, chiroqlar, kirish zinasi
function buildCityExtras(b, plan, kit) {
  const fd = plan.frontDoor;
  const modern = plan.style === 'modern' || plan.style === 'dark';
  // kirish soyaboni
  if (modern) b.box(plan.style === 'modern' ? 'woodClad' : 'concrete', 2.6, 0.18, 1.5, fd.x, 2.85, plan.zF + 0.75);
  else {
    b.box('trimWhite', 2.0, 0.14, 1.1, fd.x, 2.75, plan.zF + 0.55);
    b.box('trimWhite', 0.12, 2.5, 0.12, fd.x - 0.9, 1.25 + BASE_Y, plan.zF + 1.0);
    b.box('trimWhite', 0.12, 2.5, 0.12, fd.x + 0.9, 1.25 + BASE_Y, plan.zF + 1.0);
  }
  // zinapoya
  b.box('concrete', 1.8, BASE_Y, 0.9, fd.x, BASE_Y / 2, plan.zF + 0.45);
  // devor chiroqlari
  for (const dx of [-0.85, 0.85]) {
    b.box('metalBlack', 0.12, 0.3, 0.1, fd.x + dx, 2.0, plan.zF + 0.2);
    b.box('lampHead', 0.08, 0.2, 0.02, fd.x + dx, 2.0, plan.zF + 0.26);
  }
  if (plan.garage) {
    const g = plan.garage;
    b.box('metalBlack', 0.12, 0.3, 0.1, g.x1 + 0.35, 2.7, g.z2 + 0.2);
    b.box('lampHead', 0.08, 0.2, 0.02, g.x1 + 0.35, 2.7, g.z2 + 0.26);
    b.box('metalBlack', 0.12, 0.3, 0.1, g.x2 - 0.35, 2.7, g.z2 + 0.2);
    b.box('lampHead', 0.08, 0.2, 0.02, g.x2 - 0.35, 2.7, g.z2 + 0.26);
  }
  // uy raqami
  b.box(kit.trim === 'frameBlack' ? 'brass' : 'metalBlack', 0.35, 0.18, 0.02, fd.x + 1.2, 2.1, plan.zF + EXT_T / 2 + 0.01);
}

// ───────── Tom ─────────
const _n = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3();
function polyGeo(tris, inside) {
  const pos = [];
  for (const [a, b, c] of tris) {
    _u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_u, _w);
    const cx = (a[0] + b[0] + c[0]) / 3 - inside[0],
      cy = (a[1] + b[1] + c[1]) / 3 - inside[1],
      cz = (a[2] + b[2] + c[2]) / 3 - inside[2];
    if (_n.x * cx + _n.y * cy + _n.z * cz < 0) pos.push(...a, ...c, ...b);
    else pos.push(...a, ...b, ...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const quad = (a, b, c, d) => [
  [a, b, c],
  [a, c, d],
];

function buildRoof(plan, kit) {
  if (kit.roof === 'none') return null;
  const b = new Builder();
  const top = floorY(plan.floors - 1) + FLOOR_H;
  const { W, D } = plan;
  const ov = 0.45;
  const x1 = -W / 2 - ov,
    x2 = W / 2 + ov,
    z1 = -D / 2 - ov,
    z2 = D / 2 + ov;

  if (kit.roof === 'flat') {
    const modern = plan.style === 'modern';
    b.box(kit.wall, W + (modern ? 0.7 : 0.2), 0.42, D + (modern ? 0.7 : 0.2), 0, top + 0.21, 0);
    b.box('roofFlat', W - 0.1, 0.05, D - 0.1, 0, top + 0.44, 0);
    // parapet ichki chetlari
    b.box('frameBlack', W + (modern ? 0.72 : 0.22), 0.04, D + (modern ? 0.72 : 0.22), 0, top + 0.44, 0, 0, {});
    if (modern) {
      // yog'och sofit (pastki yuz)
      b.box('woodClad', W + 0.66, 0.02, D + 0.66, 0, top - 0.005, 0);
    }
    // quyosh panellari
    if (plan.floors === 2 && (plan.seed || 0) % 2 === 0) {
      for (let i = 0; i < 4; i++) b.box('blackGlass', 1.0, 0.04, 1.7, -W / 4 + i * 1.1, top + 0.62, -D / 6, 0, { rx: -0.25 });
    }
  } else if (kit.roof === 'shed') {
    // bir tomonlama qiya tom: old tomoni baland, orqasi past (zamonaviy uslub)
    const h = D * Math.tan((11 * Math.PI) / 180);
    const ang = Math.atan2(h, D);
    const len = Math.hypot(D + ov * 2, h);
    b.box(kit.roofMat, W + ov * 2, 0.22, len, 0, top + h / 2 + 0.11, 0, 0, { rx: -ang });
    b.box(kit.frame, W + ov * 2 + 0.04, 0.3, 0.06, 0, top + h + ov * Math.tan(ang) + 0.05, D / 2 + ov);
    // yon uchburchak devorlar
    const tri = [
      [[-W / 2, top, -D / 2], [-W / 2, top, D / 2], [-W / 2, top + h, D / 2]],
      [[W / 2, top, -D / 2], [W / 2, top, D / 2], [W / 2, top + h, D / 2]],
    ];
    b.add(polyGeo(tri, [0, top + h * 0.3, 0]), kit.wall);
    // old tomonda yuqori lenta derazalar (clerestory)
    b.box('glassCityLit', W * 0.7, h * 0.6, 0.05, 0, top + h * 0.45, D / 2 + 0.02);
    b.box(kit.wall, W, h, 0.3, 0, top + h / 2, D / 2 - 0.15);
  } else if (kit.roof === 'gable') {
    const h = (D / 2 + ov) * Math.tan((34 * Math.PI) / 180);
    const yr = top + h;
    const tris = [
      ...quad([x1, top, z1], [x2, top, z1], [x2, yr, 0], [x1, yr, 0]),
      ...quad([x1, top, z2], [x2, top, z2], [x2, yr, 0], [x1, yr, 0]),
      ...quad([x1, top - 0.12, z1], [x2, top - 0.12, z1], [x2, top - 0.12, z2], [x1, top - 0.12, z2]),
      ...quad([x1, top - 0.12, z1], [x1, top, z1], [x2, top, z1], [x2, top - 0.12, z1]),
      ...quad([x1, top - 0.12, z2], [x1, top, z2], [x2, top, z2], [x2, top - 0.12, z2]),
    ];
    b.add(polyGeo(tris, [0, top + h * 0.3, 0]), kit.roofMat);
    // frontonlar (uchburchak devorlar)
    const gable = [
      [[-W / 2, top, -D / 2], [-W / 2, top, D / 2], [-W / 2, yr - 0.05, 0]],
      [[W / 2, top, -D / 2], [W / 2, top, D / 2], [W / 2, yr - 0.05, 0]],
    ];
    b.add(polyGeo(gable, [0, top + 0.5, 0]), kit.wall);
    b.box('trimWhite', x2 - x1 + 0.04, 0.12, 0.2, 0, yr + 0.02, 0);
    // mo'ri
    if (kit.chimney) {
      b.box('brick', 0.9, h + 1.2, 0.9, W / 2 - 1.6, top + (h + 1.2) / 2, -D / 5);
      b.box('concreteDark', 1.05, 0.12, 1.05, W / 2 - 1.6, top + h + 1.26, -D / 5);
    }
  } else if (kit.roof === 'hip') {
    const h = (Math.min(W, D) / 2 + ov) * Math.tan((27 * Math.PI) / 180);
    const yr = top + h;
    const rl = Math.max(0, (W - D) / 2);
    const tris = [
      ...quad([x1, top, z1], [x2, top, z1], [rl, yr, 0], [-rl, yr, 0]),
      ...quad([x1, top, z2], [x2, top, z2], [rl, yr, 0], [-rl, yr, 0]),
      [[x1, top, z1], [x1, top, z2], [-rl, yr, 0]],
      [[x2, top, z1], [x2, top, z2], [rl, yr, 0]],
      ...quad([x1, top - 0.14, z1], [x2, top - 0.14, z1], [x2, top - 0.14, z2], [x1, top - 0.14, z2]),
      ...quad([x1, top - 0.14, z1], [x1, top, z1], [x2, top, z1], [x2, top - 0.14, z1]),
      ...quad([x1, top - 0.14, z2], [x1, top, z2], [x2, top, z2], [x2, top - 0.14, z2]),
      ...quad([x1, top - 0.14, z1], [x1, top, z1], [x1, top, z2], [x1, top - 0.14, z2]),
      ...quad([x2, top - 0.14, z1], [x2, top, z1], [x2, top, z2], [x2, top - 0.14, z2]),
    ];
    b.add(polyGeo(tris, [0, top + h * 0.3, 0]), kit.roofMat);
    b.box('trimWhite', x2 - x1 + 0.02, 0.1, z2 - z1 + 0.02, 0, top - 0.19, 0);
    if (kit.chimney) {
      b.box(kit.wall, 0.8, h + 0.9, 0.8, -W / 2 + 2.2, top + (h + 0.9) / 2, D / 6);
      b.box('roofTiles', 1.0, 0.1, 1.0, -W / 2 + 2.2, top + h + 0.95, D / 6);
    }
  }

  // Garaj tomi
  if (plan.garage) {
    const g = plan.garage;
    const gw = g.x2 - g.x1,
      gd = g.z2 - g.z1;
    const cx = (g.x1 + g.x2) / 2,
      cz = (g.z1 + g.z2) / 2;
    if (kit.roof === 'flat' || kit.roof === 'shed') {
      b.box(kit.wall, gw + 0.5, 0.3, gd + 0.5, cx + 0.2, 3.2, cz + 0.1);
      b.box('roofFlat', gw - 0.2, 0.04, gd - 0.2, cx + 0.2, 3.36, cz + 0.1);
    } else {
      const ov2 = 0.35;
      const yt = 3.05,
        h = 1.0;
      const gx1 = g.x1,
        gx2 = g.x2 + ov2,
        gz1 = g.z1 - ov2,
        gz2 = g.z2 + ov2;
      const tris = [
        ...quad([gx1, yt + h, gz1], [gx2, yt + h * 0.35, gz1], [gx2, yt + h * 0.35, gz2], [gx1, yt + h, gz2]),
        ...quad([gx1, yt - 0.1, gz1], [gx2, yt - 0.1, gz1], [gx2, yt - 0.1, gz2], [gx1, yt - 0.1, gz2]),
        ...quad([gx2, yt - 0.1, gz1], [gx2, yt + h * 0.35, gz1], [gx2, yt + h * 0.35, gz2], [gx2, yt - 0.1, gz2]),
      ];
      b.add(polyGeo(tris, [(gx1 + gx2) / 2, yt + 0.2, (gz1 + gz2) / 2]), kit.roofMat);
      const side = [
        ...quad([gx1, yt, gz1], [gx2, yt, gz1], [gx2, yt + h * 0.35, gz1], [gx1, yt + h, gz1]),
        ...quad([gx1, yt, gz2], [gx2, yt, gz2], [gx2, yt + h * 0.35, gz2], [gx1, yt + h, gz2]),
      ];
      b.add(polyGeo(side, [(gx1 + gx2) / 2, yt + 0.3, (gz1 + gz2) / 2]), kit.wall);
    }
  }
  return b.build({ name: 'roof' });
}
