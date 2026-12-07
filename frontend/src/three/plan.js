// Uy rejasi generatori: uy ma'lumotlaridan (maydon, qavatlar, yotoqxonalar, garaj) xonalar,
// devorlar, eshik va derazalarni hisoblab chiqaradi. Tashqi ko'rinish ham, interyer ham shu rejadan quriladi,
// shuning uchun shahardagi uy derazalari ichkaridagi derazalar bilan aynan mos tushadi.

export const FLOOR_H = 3.2; // qavatdan qavatgacha
export const WALL_H = 2.95; // xona ichki balandligi (shiftgacha)
export const BASE_Y = 0.25; // birinchi qavat poli (poydevor ustida)
export const EXT_T = 0.3; // tashqi devor qalinligi
export const INT_T = 0.12; // ichki devor qalinligi
export const SLAB_T = FLOOR_H - WALL_H;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;
const key = (v) => Math.round(v * 1000);

export const ROOM_NAMES = {
  living: 'Mehmonxona',
  kitchen: 'Oshxona',
  master: 'Asosiy yotoqxona',
  bedroom: 'Yotoqxona',
  bath: 'Hammom',
  hall: 'Kirish zali',
  landing: 'Ikkinchi qavat zali',
  study: 'Ish xonasi',
  garage: 'Garaj',
};

const SOLID = new Set(['bath|kitchen', 'bath|living', 'kitchen|master', 'kitchen|study', 'bath|hall-x']);
const OPEN = new Set(['kitchen|living']);
const ARCH = new Set(['hall|kitchen', 'hall|living']);

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

export function floorY(i) {
  return BASE_Y + i * FLOOR_H;
}

// oddiy deterministik tasodif (bir uy har doim bir xil chiqishi uchun)
function seeded(seed) {
  let s = (seed * 2654435761) >>> 0 || 7;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function makePlan(p) {
  // biznes binosining tepasidagi penthaus ham kvartira kabi quriladi
  const apartment = p.kind === 'apartment' || p.kind === 'building';
  const floors = apartment ? 1 : clamp(p.floors || 1, 1, 2);
  const beds = clamp(p.bedrooms || 2, 1, 6);
  const style = apartment ? 'tower' : p.style || 'modern';
  // urug': uchastka/qavat raqami va uslubdan — har bir uy o'ziga xos rejaga ega bo'ladi
  const seed = (p.plot || 0) * 101 + (p.towerFloor || 0) * 37 + (p.slot || 0) * 53 +['modern', 'classic', 'dark', 'mediterranean', 'tower'].indexOf(style) * 7 + 1;
  const rs = seeded(seed);
  const aspect = 1.3 + rs() * 0.45;
  const per = ((p.area || 150) * (apartment ? 0.9 : 0.8)) / floors;
  let W = Math.sqrt(per * aspect);
  let D = per / W;
  W = r1(clamp(W, 11, apartment ? 21 : 17.5));
  D = r1(clamp(D, 8.2, apartment ? 13.5 : 11.5));

  const xL = -W / 2,
    xR = W / 2,
    zB = -D / 2,
    zF = D / 2;
  const zM = r1(zB + D * (0.52 + rs() * 0.1));
  const livW = 1.1 + rs() * 0.45;
  const hallW = 0.8 + rs() * 0.22;
  const rooms = [];
  let bedNo = 1;
  const R = (type, w, extra = {}) => {
    let name = ROOM_NAMES[type];
    if (type === 'bedroom') name = `${ROOM_NAMES.bedroom} ${++bedNo}`;
    if (type === 'bath' && extra.guest) name = 'Mehmon hammomi';
    return { type, w, name, ...extra };
  };

  const strip = (list, x1, x2, z1, z2, floor) => {
    const total = list.reduce((s, r) => s + r.w, 0);
    let x = x1;
    list.forEach((r, i) => {
      const nx = i === list.length - 1 ? x2 : r1(x + ((x2 - x1) * r.w) / total);
      rooms.push({ ...r, floor, x1: x, x2: nx, z1, z2 });
      x = nx;
    });
  };

  if (floors === 2) {
    strip([R('living', livW), R('kitchen', 1)], xL, xR, zB, zM, 0);
    strip([beds >= 4 ? R('bedroom', 1.1) : R('study', 1.1), R('bath', 0.75, { guest: true }), R('hall', hallW)], xL, xR, zM, zF, 0);
    const upBack = [R('master', 1.15 + rs() * 0.3), R('bedroom', 1)];
    if (beds >= 5) upBack.push(R('bedroom', 1));
    strip(upBack, xL, xR, zB, zM, 1);
    // 2-qavat zali pastdagi zaldan zina kengligicha (g'arbga) kattaroq: zina bo'shlig'i zal ichida qoladi,
    // uning g'arbida yo'lak — hammom eshigi zina bo'shlig'iga emas, shu yo'lakka ochiladi
    const hall0 = rooms.find((r) => r.type === 'hall');
    const lx1 = r1(hall0.x1 - 1.3);
    strip([beds >= 3 ? R('bedroom', 1) : R('study', 1), R('bath', 0.8)], xL, lx1, zM, zF, 1);
    strip([R('landing', 1)], lx1, xR, zM, zF, 1);
  } else {
    const back = [R('living', livW), R('kitchen', 1)];
    const front = [R('master', 1.2)];
    if (beds >= 2) front.push(R('bedroom', 1));
    if (beds >= 3) back.unshift(R('bedroom', 0.95));
    if (beds >= 4) front.push(R('bedroom', 0.95));
    front.push(R('bath', 0.75));
    front.push(R('hall', apartment ? 0.8 : hallW));
    strip(back, xL, xR, zB, zM, 0);
    strip(front, xL, xR, zM, zF, 0);
  }

  let garage = null;
  if (!apartment && p.garage > 0) {
    const gw = p.garage >= 2 ? 6.6 : 4.2;
    const gd = Math.min(6.8, D);
    garage = { type: 'garage', name: ROOM_NAMES.garage, floor: 0, x1: xR, x2: r1(xR + gw), z1: r1(zF - gd), z2: zF, cars: p.garage };
    rooms.push(garage);
  }

  rooms.forEach((r, i) => {
    r.id = i;
    r.sides = { N: [], S: [], W: [], E: [] };
    r.ext = { N: false, S: false, W: false, E: false };
  });

  // Zinapoya (2 qavatli uylarda kirish zalida)
  let stairs = null;
  const hall = rooms.find((r) => r.type === 'hall');
  if (floors === 2 && hall) {
    stairs = { x1: hall.x1 + 0.1, x2: hall.x1 + 1.15, z1: hall.z1 + 0.15, z2: hall.z2 - 0.4, steps: 16 };
  }

  const walls = [];
  for (let f = 0; f < floors; f++) {
    const fr = rooms.filter((r) => r.floor === f);
    walls.push(...computeWalls(fr, f, style, stairs));
  }

  // Har bir xona tomoniga teshiklarni yozib qo'yamiz (mebel joylashtirish uchun)
  for (const w of walls) {
    const sideNeg = w.axis === 'z' ? 'E' : 'S'; // manfiy tomondagi xona uchun bu devor qaysi tomoni
    const sidePos = w.axis === 'z' ? 'W' : 'N';
    if (w.roomA) {
      if (!w.roomB) w.roomA.ext[sideNeg] = true;
      w.roomA.sides[sideNeg].push(...w.openings.map((o) => ({ ...o })), ...(w.none ? [{ c: (w.a + w.b) / 2, w: w.b - w.a, kind: 'none' }] : []));
    }
    if (w.roomB) {
      if (!w.roomA) w.roomB.ext[sidePos] = true;
      w.roomB.sides[sidePos].push(...w.openings.map((o) => ({ ...o })), ...(w.none ? [{ c: (w.a + w.b) / 2, w: w.b - w.a, kind: 'none' }] : []));
    }
  }
  if (stairs) {
    // zinapoya joylashgan devorni "band" deb belgilaymiz
    hall.sides.W.push({ c: (stairs.z1 + stairs.z2) / 2, w: stairs.z2 - stairs.z1 + 0.4, kind: 'stairs' });
    const landing = rooms.find((r) => r.type === 'landing');
    if (landing) landing.sides.W.push({ c: (stairs.z1 + stairs.z2) / 2, w: stairs.z2 - stairs.z1 + 0.4, kind: 'stairs' });
  }

  // Kvartiralarda kirish zalining old devorida lift eshigi (mebel u yerga qo'yilmaydi)
  let lift = null;
  if (apartment && hall) {
    const lo = walls.flatMap((w) => w.openings).find((o) => o.kind === 'lift');
    const lx = lo ? lo.c : (hall.x1 + hall.x2) / 2;
    // dw — eshik kengligi, cw/cd — kabina kengligi va chuqurligi (devor ortida)
    lift = { x: lx, z: zF, dw: 1.2, cw: 1.7, cd: 1.6 };
    hall.sides.S.push({ c: lx, w: 1.9, kind: 'lift' });
  }

  const frontDoorWall = walls.find((w) => w.openings.some((o) => o.kind === 'front'));
  const frontDoor = frontDoorWall
    ? { x: frontDoorWall.openings.find((o) => o.kind === 'front').c, z: zF }
    : { x: hall ? (hall.x1 + hall.x2) / 2 : 0, z: zF };

  return { W, D, xL, xR, zB, zF, zM, floors, style, apartment, rooms, walls, garage, stairs, frontDoor, lift, pool: !!p.pool, seed };
}

function computeWalls(fr, floor, style, stairs) {
  const out = [];
  const big = style === 'modern' || style === 'dark' || style === 'tower';

  // Vertikal chiziqlar (x = const), devor z bo'ylab yo'nalgan
  const linesX = new Map();
  const linesZ = new Map();
  for (const r of fr) {
    for (const [c, side] of [
      [r.x1, 'pos'],
      [r.x2, 'neg'],
    ]) {
      const k = key(c);
      if (!linesX.has(k)) linesX.set(k, { c, items: [] });
      linesX.get(k).items.push({ r, side, a: r.z1, b: r.z2 });
    }
    for (const [c, side] of [
      [r.z1, 'pos'],
      [r.z2, 'neg'],
    ]) {
      const k = key(c);
      if (!linesZ.has(k)) linesZ.set(k, { c, items: [] });
      linesZ.get(k).items.push({ r, side, a: r.x1, b: r.x2 });
    }
  }

  const process = (lines, axis) => {
    for (const { c, items } of lines.values()) {
      const pts = [...new Set(items.flatMap((i) => [key(i.a), key(i.b)]))].sort((a, b) => a - b).map((k) => k / 1000);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1];
        if (b - a < 0.05) continue;
        const mid = (a + b) / 2;
        const A = items.find((it) => it.side === 'neg' && it.a <= mid && it.b >= mid)?.r || null; // manfiy tomondagi xona
        const B = items.find((it) => it.side === 'pos' && it.a <= mid && it.b >= mid)?.r || null; // musbat tomondagi xona
        if (!A && !B) continue;
        // Ketma-ket bir xil juftlikdagi bo'laklarni birlashtiramiz
        const prev = out[out.length - 1];
        if (prev && prev.axis === axis && prev.c === c && prev.b === a && prev.roomA === A && prev.roomB === B) {
          prev.b = b;
          continue;
        }
        out.push({ floor, axis, c, a, b, roomA: A, roomB: B, ext: !(A && B), openings: [], none: false });
      }
    }
  };
  process(linesX, 'z');
  process(linesZ, 'x');

  for (const w of out) {
    const L = w.b - w.a;
    if (!w.ext) {
      const ta = w.roomA.type,
        tb = w.roomB.type;
      const pk = pairKey(ta, tb);
      if (OPEN.has(pk)) {
        w.none = true;
        continue;
      }
      const isGarage = ta === 'garage' || tb === 'garage';
      if (isGarage) {
        if ((ta === 'hall' || tb === 'hall') && L > 1.3) w.openings.push({ c: w.a + Math.min(L / 2, 1.1), w: 0.9, sill: 0, top: 2.15, kind: 'door' });
        continue;
      }
      if (ARCH.has(pk) && L > 1.8) {
        let lo = w.a;
        if (stairs && w.axis === 'x') lo = Math.max(lo, stairs.x2 + 0.1);
        const ow = Math.min(1.8, w.b - lo - 0.3);
        if (ow > 0.9) w.openings.push({ c: (lo + w.b) / 2, w: ow, sill: 0, top: 2.4, kind: 'arch' });
        continue;
      }
      if (SOLID.has(pk) || L < 1.3) continue;
      // Zinapoya devoriga eshik qo'ymaymiz
      if (stairs && w.axis === 'x' && (ta === 'hall' || ta === 'landing' || tb === 'hall' || tb === 'landing')) {
        const sx = stairs.x2 + 0.05;
        const lo = Math.max(w.a, sx);
        if (w.b - lo > 1.2) w.openings.push({ c: lo + 0.6, w: 0.9, sill: 0, top: 2.15, kind: 'door' });
        continue;
      }
      if (stairs && w.axis === 'z' && Math.abs(w.c - stairs.x1 + 0.1) < 0.01) continue;
      const cpos = L < 2.6 ? (w.a + w.b) / 2 : w.b - 0.85;
      w.openings.push({ c: cpos, w: 0.9, sill: 0, top: 2.15, kind: 'door' });
      continue;
    }

    // ─── Tashqi devor ───
    const room = w.roomA || w.roomB;
    const side = w.axis === 'z' ? (w.roomA ? 'E' : 'W') : w.roomA ? 'S' : 'N';
    const t = room.type;
    const add = (c, width, sill, top, kind = 'window') => {
      const half = width / 2;
      const cc = clamp(c, w.a + 0.4 + half, w.b - 0.4 - half);
      if (width < 0.5 || w.b - w.a < width + 0.8) return;
      w.openings.push({ c: cc, w: width, sill, top, kind });
    };
    const mid = (w.a + w.b) / 2;

    if (style === 'tower') {
      if (t === 'bath') add(mid, Math.min(1.2, L - 1), 1.3, 2.4);
      else if (t === 'hall') {
        if (side !== 'S') add(mid, Math.min(1.6, L - 1), 0.05, 2.75, 'glass');
        else w.openings.push({ c: mid, w: 1.2, sill: 0, top: 2.2, kind: 'lift' }); // S devorida — lift eshigi (kabina devor ortida)
      }
      else {
        const n = Math.max(1, Math.round(L / 6));
        const seg = L / n;
        for (let k = 0; k < n; k++) add(w.a + seg * (k + 0.5), seg - 0.6, 0.05, 2.8, 'glass');
      }
      continue;
    }
    if (t === 'garage') {
      if (side === 'S') add(mid, (w.b - w.a) - 1.0, 0, 2.35, 'garage');
      else if (side !== 'N' && L > 3) add(mid, 0.9, 1.5, 2.2);
      continue;
    }
    if (t === 'hall') {
      if (side === 'S' && floor === 0) {
        const left = stairs ? stairs.x2 + 0.1 : w.a + 0.4;
        const c = (Math.max(left, w.a) + w.b) / 2;
        add(c, 1.05, 0, 2.4, 'front');
      } else add(mid, 1.1, 0.9, 2.3);
      continue;
    }
    if (t === 'landing') {
      add(mid, big ? 1.6 : 1.1, big ? 0.4 : 0.9, 2.4);
      continue;
    }
    if (t === 'living') {
      if (side === 'N') add(mid, L - 0.9, 0.02, big ? 2.65 : 2.4, 'glass');
      else add(mid, Math.min(big ? 2.6 : 1.8, L * 0.45), big ? 0.35 : 0.75, big ? 2.6 : 2.35);
      continue;
    }
    if (t === 'kitchen') {
      if (side === 'N') add(mid, L - 1.2, big ? 0.02 : 0.95, big ? 2.6 : 2.3, big ? 'glass' : 'window');
      else add(mid, 1.4, 1.05, 2.3);
      continue;
    }
    if (t === 'bath') {
      add(mid, 0.8, 1.55, 2.25);
      continue;
    }
    if (t === 'study') {
      add(mid, big ? 2.0 : 1.5, big ? 0.4 : 0.8, 2.4);
      continue;
    }
    // yotoqxonalar
    const longSide = side === 'N' || side === 'S';
    if (L > 5.2 && !big) {
      add(w.a + L * 0.28, 1.2, 0.8, 2.3);
      add(w.a + L * 0.72, 1.2, 0.8, 2.3);
    } else add(mid, longSide ? Math.min(big ? 2.4 : 1.6, L * 0.5) : 1.2, big ? 0.4 : 0.8, big ? 2.55 : 2.35);
  }

  // Ichki devorlar: zinapoya bo'ylab devor bo'lmasin (zal ichida)
  return out;
}

/** 2-qavat polidagi zina bo'shlig'i (g'arbiy cheti — pastdagi zal devorining ichki yuzasi) */
export function stairVoid(plan) {
  const st = plan.stairs;
  const hall = plan.rooms.find((r) => r.type === 'hall');
  return { x1: Math.max(st.x1 - 0.1, hall ? hall.x1 + INT_T / 2 : -Infinity), x2: st.x2 + 0.12, z1: st.z1, z2: st.z2 };
}

/** Xona tomoni bo'yicha bo'sh oraliqlar (mebel uchun) */
export function freeSpans(room, side, margin = 0.15) {
  const along = side === 'N' || side === 'S';
  const a = (along ? room.x1 : room.z1) + 0.2;
  const b = (along ? room.x2 : room.z2) - 0.2;
  const blocks = room.sides[side]
    .filter((o) => o.kind !== 'window' || o.sill < 0.75)
    .map((o) => [o.c - o.w / 2 - margin, o.c + o.w / 2 + margin])
    .sort((p, q) => p[0] - q[0]);
  const spans = [];
  let cur = a;
  for (const [s, e] of blocks) {
    if (s > cur) spans.push([cur, Math.min(s, b)]);
    cur = Math.max(cur, e);
  }
  if (cur < b) spans.push([cur, b]);
  return spans.filter(([s, e]) => e - s > 0.3).map(([s, e]) => ({ a: s, b: e, len: e - s, c: (s + e) / 2 }));
}

/** Tomonda baland deraza bormi (mebel tepasida qolishi mumkin bo'lgan) */
export function hasWindow(room, side) {
  return room.sides[side].some((o) => o.kind === 'window' || o.kind === 'glass');
}
