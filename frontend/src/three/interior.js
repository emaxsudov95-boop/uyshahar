// Interyer: reja asosida to'liq uy (ichki devorlar, pollar, shiftlar) va har bir xonaga mos mebel.
// Har bir xona uchun "foto ko'rinish" (kamera nuqtasi) hisoblanadi — videodagidek xonama-xona tur.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { buildShell } from './houseShell.js';
import { EXT_T, INT_T, WALL_H, floorY, freeSpans } from './plan.js';
import * as F from './furniture.js';
import { mat } from './materials.js';
import { rng } from './textures.js';

const OPP = { N: 'S', S: 'N', W: 'E', E: 'W' };
const SIDES = ['N', 'S', 'W', 'E'];

function inset(room, side) {
  return (room.ext[side] ? EXT_T / 2 : INT_T / 2) + 0.01;
}
function sideLen(room, side) {
  return side === 'N' || side === 'S' ? room.x2 - room.x1 : room.z2 - room.z1;
}
function depthFrom(room, side) {
  const d = side === 'N' || side === 'S' ? room.z2 - room.z1 : room.x2 - room.x1;
  return d - inset(room, side) - inset(room, OPP[side]);
}
function along(room, side) {
  return side === 'N' || side === 'S' ? [room.x1, room.x2] : [room.z1, room.z2];
}
/** Devor ichki yuzasidagi nuqta va yo'nalish (lokal +z — xona ichiga) */
function frame(room, side, t) {
  const i = inset(room, side);
  switch (side) {
    case 'N':
      return { x: t, z: room.z1 + i, ry: 0, nx: 0, nz: 1 };
    case 'S':
      return { x: t, z: room.z2 - i, ry: Math.PI, nx: 0, nz: -1 };
    case 'W':
      return { x: room.x1 + i, z: t, ry: Math.PI / 2, nx: 1, nz: 0 };
    default:
      return { x: room.x2 - i, z: t, ry: -Math.PI / 2, nx: -1, nz: 0 };
  }
}
function hasKind(room, side, ...kinds) {
  return room.sides[side].some((o) => kinds.includes(o.kind));
}

function pickSide(room, { minLen = 1, exclude = [], score = () => 0 }) {
  let best = null;
  for (const s of SIDES) {
    if (exclude.includes(s)) continue;
    if (hasKind(room, s, 'none', 'glass', 'garage')) continue;
    for (const sp of freeSpans(room, s)) {
      if (sp.len < minLen) continue;
      const sc = sp.len + score(s, sp);
      if (!best || sc > best.score) best = { side: s, sp, score: sc };
    }
  }
  return best;
}

function place(B, room, side, t, fy, fn, dz = 0, ry = 0, dx = 0) {
  const f = frame(room, side, t);
  B.push(f.x, fy, f.z, f.ry);
  B.push(dx, 0, dz, ry);
  fn();
  B.pop();
  B.pop();
}

let curPlan = null; // buildInterior paytida — eshik tabaqalarini tekshirish uchun
/** Nuqta biror ochiq eshik tabaqasiga juda yaqinmi (kamera uning ortida qolib ketmasin) */
function nearLeaf(floor, p, pad = 0.5) {
  for (const w of curPlan?.walls || []) {
    if (w.floor !== floor) continue;
    for (const o of w.openings) {
      const L = o.leaf;
      if (!L) continue;
      const e = w.c + L.sg * L.len;
      const r = w.axis === 'x' ? [L.s, L.s + 0.06, Math.min(w.c, e), Math.max(w.c, e)] : [Math.min(w.c, e), Math.max(w.c, e), L.s, L.s + 0.06];
      if (p.x > r[0] - pad && p.x < r[1] + pad && p.z > r[2] - pad && p.z < r[3] + pad) return true;
    }
  }
  return false;
}

function makeView(room, fy, focusSide, focusT, lookY = 1.0, lookDepth = 0.6) {
  const opp = OPP[focusSide];
  const [a, b] = along(room, opp);
  const len = b - a;
  const m = Math.min(0.75, len * 0.3);
  // kamera eshik oldida (ochiq tabaqa ortida) turib qolmasin — eshiklardan uzoqroq nuqtani tanlaymiz
  const doors = room.sides[opp].filter((o) => o.kind === 'door' || o.kind === 'arch' || o.kind === 'front');
  const free = (t) => doors.every((o) => Math.abs(t - o.c) > o.w / 2 + 0.55);
  const cands = room.id % 2 ? [a + m, b - m, (a + b) / 2] : [b - m, a + m, (a + b) / 2];
  const camAt = (t) => {
    const f = frame(room, opp, t);
    return { x: f.x + f.nx * 0.5, z: f.z + f.nz * 0.5 };
  };
  const t = cands.find((t) => free(t) && !nearLeaf(room.floor, camAt(t))) ?? cands.find(free) ?? cands[0];
  const f = frame(room, opp, t);
  const ff = frame(room, focusSide, focusT);
  return {
    pos: new THREE.Vector3(f.x + f.nx * 0.5, fy + 1.55, f.z + f.nz * 0.5),
    look: new THREE.Vector3(ff.x + ff.nx * lookDepth, fy + lookY, ff.z + ff.nz * lookDepth),
  };
}

function centerView(room, fy) {
  const cx = (room.x1 + room.x2) / 2,
    cz = (room.z1 + room.z2) / 2;
  return {
    pos: new THREE.Vector3(room.x1 + 0.6, fy + 1.55, room.z2 - 0.6),
    look: new THREE.Vector3(cx + 0.5, fy + 1.0, cz - 0.5),
  };
}

function curtainsFor(B, room, fy, r) {
  for (const s of SIDES) {
    for (const o of room.sides[s]) {
      if (o.kind !== 'window' && o.kind !== 'glass') continue;
      if (o.sill > 1.2) continue;
      const h = Math.min(WALL_H - 0.05, o.top + 0.25);
      for (const e of [-1, 1]) {
        const t = o.c + e * (o.w / 2 + 0.12);
        const [a, b] = along(room, s);
        if (t < a + 0.25 || t > b - 0.25) continue;
        place(B, room, s, t, fy, () => F.curtains(B, 0.55, h, r));
      }
      // parda karnizi
      place(B, room, s, o.c, fy, () => B.box('metalBlack', o.w + 0.8, 0.03, 0.03, 0, h + 0.02, 0.1));
    }
  }
}

// ───────────────────── Xona sxemalari ─────────────────────
const LAYOUT = {
  living(B, C, room, fy, r, ctx) {
    const pick = pickSide(room, { minLen: 2.0, score: (s) => (room.ext[s] ? 0 : 0.3) });
    curtainsFor(B, room, fy, r);
    if (!pick) return centerView(room, fy);
    const { side, sp } = pick;
    const depth = depthFrom(room, side);
    const wallLen = sideLen(room, side);
    const sofaW = Math.max(2.0, Math.min(3.0, wallLen - 1.6));
    const dist = Math.max(2.4, Math.min(3.6, depth - 0.9));
    const ctz = (0.45 + dist - 0.98) / 2 + 0.1;
    place(B, room, side, sp.c, fy, () => {
      F.tvWall(B, Math.min(sp.len - 0.2, 2.6));
      B.push(0, 0, dist, Math.PI);
      F.sofa(B, sofaW, ctx?.sofa || 'fabricSand', dist > 3.0);
      B.pop();
      B.push(0, 0, ctz, 0);
      F.rug(B, sofaW + 0.8, Math.min(2.8, dist - 0.3));
      F.coffeeTable(B, true);
      B.pop();
      B.push(sofaW / 2 + 0.45, 0, dist - 0.45, 0);
      F.floorLamp(B);
      B.pop();
      if (wallLen > sofaW + 2.4) {
        B.push(-sofaW / 2 - 0.9, 0, ctz, Math.PI / 2 + 0.5);
        F.armchair(B);
        B.pop();
      }
      // TV yonida rasm
      if (sp.len > 4.2) {
        B.push(sp.len / 2 - 0.6, 0, 0, 0);
        F.painting(B, 0.6, 0.8, room.id + 3, 1.5);
        B.pop();
      }
    });
    // kitob javoni boshqa devorda
    const shelf = pickSide(room, { minLen: 1.5, exclude: [side, OPP[side]] });
    if (shelf) place(B, room, shelf.side, shelf.sp.c, fy, () => F.bookshelf(B, Math.min(1.6, shelf.sp.len - 0.2), 2.1, r));
    // o'simliklar burchaklarda
    const [a, b] = along(room, OPP[side]);
    place(B, room, OPP[side], a + 0.45, fy, () => F.plant(B, 1.1, r), 0.35);
    place(B, room, side, along(room, side)[1] - 0.4, fy, () => F.plant(B, 0.9, r), 0.35);
    void b;
    return makeView(room, fy, OPP[side], sp.c, 0.9, dist - 0.4);
  },

  kitchen(B, C, room, fy, r, ctx) {
    const pick = pickSide(room, { minLen: 1.8, score: (s) => (room.ext[s] ? 0.4 : 0) });
    if (!pick) return centerView(room, fy);
    const { side, sp } = pick;
    const depth = depthFrom(room, side);
    const runLen = Math.min(sp.len, 5.4);
    const win = room.sides[side].find((o) => o.kind === 'window' && o.sill >= 0.85 && Math.abs(o.c - sp.c) < runLen / 2);
    const f0 = frame(room, side, sp.c);
    // lokal x o'qi bo'yicha deraza siljishi
    let sinkX;
    if (win) {
      const dirX = side === 'N' ? 1 : side === 'S' ? -1 : side === 'W' ? -1 : 1;
      sinkX = (win.c - sp.c) * dirX;
    }
    const cabinet = ctx.cabinet || (ctx.style === 'dark' ? 'cabinetDark' : 'cabinetWhite');
    place(B, room, side, sp.c, fy, () => {
      // muzlatkich eshigi va plita joyi keyin kerak bo'ladi (ochish, ovqat pishirish animatsiyasi)
      const out = {};
      F.kitchenRun(B, runLen, { window: !!win, cabinet, sinkX, out });
      ctx.kitchens?.push({ anchor: B.top.clone(), floor: room.floor, room, ...out });
    });
    const ceil = fy + WALL_H;
    let used = 0.62;
    if (depth >= 3.9) {
      const il = Math.min(runLen - 0.6, 2.6);
      const iz = 0.62 + 1.1 + 0.5;
      place(B, room, side, sp.c, fy, () => {
        B.push(0, 0, iz, 0);
        F.island(B, il);
        for (let k = 0; k < 3; k++) {
          B.push(-il / 2 + (il / 3) * (k + 0.5), 0, 0.82, 0);
          F.stool(B);
          B.pop();
        }
        B.pop();
      });
      place(C, room, side, sp.c, fy, () => {
        for (const x of [-il / 4, il / 4]) {
          C.push(x, 0, iz, 0);
          F.pendant(C, 2.1, WALL_H);
          C.pop();
        }
      });
      used = iz + 0.5 + 0.9;
    }
    if (depth - used >= 2.3) {
      const dz = used + (depth - used) / 2;
      const len = Math.min(2.2, sideLen(room, side) - 1.6);
      place(B, room, side, sp.c, fy, () => {
        B.push(0, 0, dz, 0);
        F.diningTable(B, len, r);
        B.pop();
      });
      place(C, room, side, sp.c, fy, () => {
        C.push(0, 0, dz, 0);
        F.pendant(C, 1.75, WALL_H, 'brass');
        C.pop();
      });
    } else if (used < 1) {
      // orol sig'masa — ovqatlanish stoli
      place(B, room, side, sp.c, fy, () => {
        B.push(0, 0, Math.min(depth - 0.9, 2.0), 0);
        F.diningTable(B, Math.min(1.8, sideLen(room, side) - 1.6), r);
        B.pop();
      });
    }
    void ceil;
    void f0;
    return makeView(room, fy, side, sp.c, 1.0, 0.4);
  },

  bedroom(B, C, room, fy, r, ctx, master = false) {
    const bedW = master ? 1.8 : 1.6;
    curtainsFor(B, room, fy, r);
    const pick = pickSide(room, {
      minLen: bedW + 0.2,
      score: (s) => (room.ext[s] ? 0 : 0.6) + (room.sides[s].some((o) => o.kind === 'window') ? -3 : 0),
    });
    if (!pick) return centerView(room, fy);
    const { side, sp } = pick;
    const depth = depthFrom(room, side);
    // karavot tepasidagi rasm deraza/parda ustiga tushmasin
    const pw = bedW * 0.7;
    const artOk = !room.sides[side].some((o) => (o.kind === 'window' || o.kind === 'glass') && Math.abs(o.c - sp.c) < o.w / 2 + pw / 2 + 0.7);
    place(B, room, side, sp.c, fy, () => {
      F.bed(B, bedW, master);
      if (sp.len >= bedW + 1.15) {
        for (const s of [-1, 1]) {
          B.push(s * (bedW / 2 + 0.42), 0, 0, 0);
          F.nightstand(B);
          B.pop();
        }
      }
      B.push(0, 0, 1.3, 0);
      F.rug(B, bedW + 1.3, 2.6, master ? 'rug' : 'rugGrey');
      B.pop();
      if (master && depth > 3.4) {
        B.push(0, 0, 2.62, 0);
        F.bench(B, Math.min(1.4, bedW - 0.2));
        B.pop();
      }
      if (artOk) F.painting(B, pw, 0.55, room.id + 11, 1.72);
    });
    // shkaf
    const wd = pickSide(room, { minLen: 1.2, exclude: [side, depth < 3.6 ? OPP[side] : 'x'] });
    if (wd) place(B, room, wd.side, wd.sp.c, fy, () => F.wardrobe(B, Math.min(2.4, wd.sp.len - 0.1)));
    const dr = pickSide(room, { minLen: 1.1, exclude: [side, wd?.side] });
    if (dr && depthFrom(room, dr.side) > 2.6) place(B, room, dr.side, dr.sp.c, fy, () => (ctx.study ? F.desk(B, 1.2) : F.dresser(B, Math.min(1.3, dr.sp.len - 0.1))));
    // o'simlik
    const [a] = along(room, OPP[side]);
    place(B, room, OPP[side], a + 0.4, fy, () => F.plant(B, 0.85, r), 0.3);
    place(C, room, side, sp.c, fy, () => {
      C.push(0, 0, 1.4, 0);
      F.ceilingLamp(C, WALL_H);
      C.pop();
    });
    return makeView(room, fy, side, sp.c, 0.75, 1.0);
  },

  bath(B, C, room, fy, r) {
    const pick = pickSide(room, { minLen: 0.9, score: (s) => (room.sides[s].some((o) => o.kind === 'window') ? -2.5 : 0) });
    if (!pick) return centerView(room, fy);
    const { side, sp } = pick;
    const vw = Math.min(sp.len - 0.15, 1.8);
    place(B, room, side, sp.c, fy, () => F.vanity(B, vw));
    const tub = pickSide(room, { minLen: 1.85, exclude: [side] });
    let used = [side];
    if (tub && depthFrom(room, tub.side) > 1.7) {
      place(B, room, tub.side, tub.sp.c, fy, () => F.bathtub(B));
      used.push(tub.side);
    } else {
      const sh = pickSide(room, { minLen: 1.0, exclude: [side] });
      if (sh) {
        place(B, room, sh.side, sh.sp.a + 0.55, fy, () => F.shower(B, 1.0, Math.min(1.1, depthFrom(room, sh.side) - 0.6)));
        used.push(sh.side);
      }
    }
    const wc = pickSide(room, { minLen: 0.7, exclude: used });
    if (wc) {
      place(B, room, wc.side, wc.sp.c, fy, () => F.toilet(B));
      used.push(wc.side);
    }
    const tr = pickSide(room, { minLen: 0.7, exclude: used });
    if (tr) place(B, room, tr.side, tr.sp.c, fy, () => F.towelRail(B));
    place(C, room, side, sp.c, fy, () => {
      C.push(0, 0, depthFrom(room, side) / 2, 0);
      F.ceilingLamp(C, WALL_H);
      C.pop();
    });
    void r;
    return makeView(room, fy, side, sp.c, 1.2, 0.3);
  },

  hall(B, C, room, fy, r) {
    const pick = pickSide(room, { minLen: 1.0, exclude: ['S'] });
    if (pick) place(B, room, pick.side, pick.sp.c, fy, () => F.consoleTable(B, Math.min(1.2, pick.sp.len - 0.2)));
    const cb = pickSide(room, { minLen: 1.1, exclude: [pick?.side, 'S'] });
    if (cb) place(B, room, cb.side, cb.sp.c, fy, () => F.coatBench(B));
    const cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    if (!room.sides.W.some((o) => o.kind === 'stairs')) {
      B.push(cx, fy, cz, 0);
      F.rug(B, 1.2, Math.min(2.6, room.z2 - room.z1 - 1), 'rugGrey');
      B.pop();
    }
    C.push(cx, fy, cz, 0);
    F.pendant(C, 2.3, WALL_H, 'brass');
    C.pop();
    const fv = room.sides.S.find((o) => o.kind === 'front');
    const t = fv ? fv.c : cx;
    return {
      pos: new THREE.Vector3(t, fy + 1.55, room.z2 - 0.55),
      look: new THREE.Vector3(cx - 0.4, fy + 1.1, room.z1 - 1.5),
    };
  },

  landing(B, C, room, fy, r) {
    const pick = pickSide(room, { minLen: 1.2 });
    if (pick)
      place(B, room, pick.side, pick.sp.c, fy, () => {
        F.bench(B, 1.1);
        F.painting(B, 0.9, 0.65, room.id + 21, 1.55);
      });
    const cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    C.push(cx + 0.6, fy, cz, 0);
    F.ceilingLamp(C, WALL_H);
    C.pop();
    void r;
    return { pos: new THREE.Vector3(room.x2 - 0.5, fy + 1.55, room.z2 - 0.5), look: new THREE.Vector3(room.x1, fy + 0.6, room.z1) };
  },

  study(B, C, room, fy, r) {
    curtainsFor(B, room, fy, r);
    const pick = pickSide(room, { minLen: 1.3 });
    if (!pick) return centerView(room, fy);
    const { side, sp } = pick;
    place(B, room, side, sp.c, fy, () => {
      F.desk(B, Math.min(1.6, sp.len - 0.2));
      B.push(0, 0, 1.05, Math.PI);
      F.officeChair(B);
      B.pop();
    });
    const sh = pickSide(room, { minLen: 1.2, exclude: [side] });
    if (sh) place(B, room, sh.side, sh.sp.c, fy, () => F.bookshelf(B, Math.min(1.8, sh.sp.len - 0.2), 2.2, r));
    const ac = pickSide(room, { minLen: 1.0, exclude: [side, sh?.side] });
    if (ac && depthFrom(room, ac.side) > 2.2)
      place(B, room, ac.side, ac.sp.c, fy, () => {
        F.armchair(B, 'leather');
        B.push(0.65, 0, 0.3, 0);
        F.floorLamp(B);
        B.pop();
      }, 0.15);
    const cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    B.push(cx, fy, cz, 0);
    F.rug(B, 1.8, 1.4, 'rugGrey');
    B.pop();
    C.push(cx, fy, cz, 0);
    F.ceilingLamp(C, WALL_H);
    C.pop();
    return makeView(room, fy, side, sp.c, 1.0, 0.5);
  },

  garage(B, C, room, fy, r) {
    const back = 'N';
    const [a, b] = along(room, back);
    place(B, room, back, (a + b) / 2, fy, () => F.garageShelves(B, Math.min(2.6, b - a - 0.6), r));
    const side = room.sides.E.length === 0 || room.ext.E ? 'E' : 'W';
    const [sa, sb] = along(room, side);
    place(B, room, side, sa + 1.4, fy, () => F.workbench(B, 1.6));
    const cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    for (const dx of room.x2 - room.x1 > 5 ? [-1.6, 1.6] : [0]) {
      C.push(cx + dx, 3.0 - 0.05, cz, 0);
      C.push(0, 0, 0, Math.PI / 2);
      F.ledTube(C, 2.2);
      C.pop();
      C.pop();
    }
    void sb;
    return {
      pos: new THREE.Vector3(room.x1 + 0.6, fy + 1.6, room.z1 + 0.6),
      look: new THREE.Vector3(cx + 0.4, fy + 0.6, room.z2 - 1.2),
    };
  },
};

/** Qavat tablosi (raqamli, to'q sariq) */
function floorScreen(text, w = 0.42, h = 0.13) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const x = c.getContext('2d');
  x.fillStyle = '#07090b';
  x.fillRect(0, 0, 256, 80);
  x.fillStyle = '#ff9a3c';
  x.font = '700 54px Manrope, monospace';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 128, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}

/**
 * Kvartira kirish zalidagi lift: devordagi eshik o'rni, ikki tabaqali surma po'lat eshik (animatsiya world.js'da),
 * devor ortidagi kabina (oyna, tutqich, shift chirog'i, qavat tugmalari paneli) va tablolar.
 * @returns {{ group, doors: THREE.Mesh[], closedX: number[], spot: object }}
 */
function buildLift(plan, property) {
  const hall = plan.rooms.find((r) => r.type === 'hall');
  const fy = hall.fy;
  const { x: cx, cw, cd } = plan.lift;
  const zi = plan.zF - EXT_T / 2; // devorning zal tomonidagi yuzasi
  const zo = plan.zF + EXT_T / 2; // kabina tomonidagi yuzasi
  const B = new Builder();
  // ── zal tomoni: tosh qoplama (eshik o'rni ochiq), po'lat rom, chaqirish tugmasi ──
  B.push(cx, fy, zi, Math.PI); // lokal +z — zal ichiga
  for (const s of [-1, 1]) B.box('stoneSlabs', 0.35, 2.62, 0.04, s * 0.775, 1.31, 0.02);
  B.box('stoneSlabs', 1.9, 0.42, 0.04, 0, 2.41, 0.02);
  for (const s of [-1, 1]) B.box('steel', 0.08, 2.3, 0.1, s * 0.64, 1.15, 0.03);
  B.box('steel', 1.36, 0.1, 0.1, 0, 2.3, 0.03);
  B.box('metalBlack', 1.2, 0.02, 0.34, 0, 0.01, 0.05); // ostona
  B.box('metalBlack', 0.11, 0.26, 0.025, 0.8, 1.15, 0.05);
  B.cyl('led', 0.022, 0.022, 0.02, 0.8, 1.21, 0.065, 12, { rx: Math.PI / 2 });
  B.cyl('steel', 0.022, 0.022, 0.02, 0.8, 1.09, 0.065, 12, { rx: Math.PI / 2 });
  B.pop();
  // ── kabina (devor ortida) ──
  const kz = zo + cd / 2;
  B.box('walnut', cw, 0.06, cd, cx, fy - 0.03, kz); // pol
  B.box('stoneSlabs', cw - 0.1, 0.005, cd - 0.1, cx, fy + 0.003, kz);
  for (const s of [-1, 1]) {
    B.box('steel', 0.04, 2.5, cd, cx + s * (cw / 2 + 0.02), fy + 1.25, kz); // yon devorlar
    B.cyl('steel', 0.02, 0.02, cd - 0.3, cx + s * (cw / 2 - 0.05), fy + 0.92, kz, 10, { rx: Math.PI / 2 }); // tutqich
    B.box('steel', 0.04, 2.5, 0.06, cx + s * (cw / 2 - 0.25), fy + 1.25, zo + 0.03); // old devor (eshik yonlari)
  }
  B.box('steel', cw, 0.3, 0.06, cx, fy + 2.35, zo + 0.03);
  B.box('steel', cw + 0.08, 2.5, 0.04, cx, fy + 1.25, zo + cd + 0.02); // orqa devor
  B.box('mirror', cw - 0.3, 1.3, 0.01, cx, fy + 1.55, zo + cd - 0.005); // oyna
  B.cyl('steel', 0.02, 0.02, cw - 0.3, cx, fy + 0.92, zo + cd - 0.06, 10, { rz: Math.PI / 2 });
  B.box('cabinetWhite', cw + 0.08, 0.06, cd + 0.06, cx, fy + 2.53, kz); // shift
  B.box('bulb', cw - 0.5, 0.01, cd - 0.5, cx, fy + 2.495, kz); // shift chirog'i
  // ichki tugmalar paneli (o'ng devorda, eshik yonida)
  const px = cx + cw / 2 - 0.005;
  B.box('metalBlack', 0.015, 0.62, 0.24, px, fy + 1.2, zo + 0.32);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) B.cyl(i === 5 && j === 0 ? 'led' : 'steel', 0.024, 0.024, 0.02, px - 0.012, fy + 0.96 + i * 0.085, zo + 0.27 + j * 0.1, 12, { rz: Math.PI / 2 });
  const group = B.build({ name: 'lift' });
  // ── surma eshiklar (alohida mesh — ochiladi/yopiladi) ──
  const doors = [];
  const closedX = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.61, 2.2, 0.04), mat('steel'));
    d.position.set(cx + s * 0.305, fy + 1.1, plan.zF);
    d.castShadow = true;
    group.add(d);
    doors.push(d);
    closedX.push(d.position.x);
  }
  // tablolar: zal tomonida va kabina ichida (eshik tepasida)
  const out = floorScreen(`▲ ${property.towerFloor || 1}`);
  out.position.set(cx, fy + 2.5, zi - 0.045);
  out.rotation.y = Math.PI;
  group.add(out);
  const inn = floorScreen(`${property.towerFloor || 1}`, 0.3, 0.1);
  inn.position.set(cx, fy + 2.3, zo + 0.065);
  group.add(inn);
  return { group, doors, closedX, spot: { room: { id: 'lift', floor: 0, lightOff: false }, pos: new THREE.Vector3(cx, fy + 2.3, kz) } };
}
// O'chirilgan chiroq uchun materiallar (nur chiqarmaydi)
const offCache = new Map();
function offMat(m) {
  let o = offCache.get(m.uuid);
  if (!o) {
    o = m.clone();
    if (o.isMeshBasicMaterial) o.color.setHex(0x3b3b3b);
    if (o.emissive) o.emissiveIntensity = 0;
    offCache.set(m.uuid, o);
  }
  return o;
}

/** Xonadagi shift chiroqlarini yoqish/o'chirish (ko'rinishi; nur — world.js'da) */
export function setRoomLight(room, on) {
  room.lightOff = !on;
  for (const g of [room.lamps, room.leds]) g?.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.onMat) o.userData.onMat = o.material;
    const base = o.userData.onMat;
    const glows = base.isMeshBasicMaterial || (base.emissive && base.emissiveIntensity > 0);
    o.material = on || !glows ? base : offMat(base);
  });
}

export function buildInterior(plan, property) {
  const shell = buildShell(plan, property, { city: false });
  curPlan = plan;
  const r = rng((property.plot || property.towerFloor || 3) * 17 + 1);
  const fb = [new Builder(), new Builder()];
  const ctx = { style: plan.style, sofa: shell.kit.interior?.sofa, cabinet: shell.kit.interior?.cabinet, kitchens: [] };
  const lightSpots = [];

  for (const room of plan.rooms) {
    const fy = room.type === 'garage' ? 0.05 : floorY(room.floor);
    // shift chiroqlari har xona uchun alohida — har birini o'zi yoqib/o'chirish mumkin
    const B = fb[room.floor],
      C = new Builder();
    let view;
    switch (room.type) {
      case 'master':
        view = LAYOUT.bedroom(B, C, room, fy, r, ctx, true);
        break;
      case 'bedroom':
        view = LAYOUT.bedroom(B, C, room, fy, r, ctx, false);
        break;
      default:
        view = (LAYOUT[room.type] || ((...a) => centerView(a[2], a[3])))(B, C, room, fy, r, ctx);
    }
    room.view = view;
    room.fy = fy;
    const cx = (room.x1 + room.x2) / 2,
      cz = (room.z1 + room.z2) / 2;
    room.center = new THREE.Vector3(cx, fy, cz);
    lightSpots.push({ room, pos: new THREE.Vector3(cx + 0.3, room.type === 'garage' ? 2.8 : fy + WALL_H - 0.12, cz - 0.3) });
    room.lightOff = false;
    room.lamps = C.empty ? null : C.build({ name: 'ceilLamps' + room.id });
    if (room.lamps) shell.parts.ceilings[room.floor].add(room.lamps);
    // shiftdagi yashirin LED chiziqlar (houseShell.js) — ham shu xonaning svetiga bog'liq
    room.leds = room._ledB && !room._ledB.empty ? room._ledB.build({ name: 'leds' + room.id, shadows: false }) : null;
    delete room._ledB;
    if (room.leds) shell.parts.ceilings[room.floor].add(room.leds);
  }

  shell.parts.floors.forEach((g, i) => g.add(fb[i].build({ name: 'furniture' + i })));
  // oshxona: muzlatkich eshigi (alohida, ochiladi) — oshxona qatori koordinatasida
  const kitchen = ctx.kitchens[0] || null;
  if (kitchen) {
    const frame = new THREE.Group();
    frame.matrixAutoUpdate = false;
    frame.matrix.copy(kitchen.anchor);
    shell.parts.floors[kitchen.floor].add(frame);
    kitchen.frame = frame;
    if (kitchen.fridge) {
      kitchen.door = fridgeDoor(kitchen.fridge);
      frame.add(kitchen.door);
    }
  }
  let lift = null;
  if (plan.lift) {
    lift = buildLift(plan, property);
    shell.parts.floors[0].add(lift.group);
    lightSpots.push(lift.spot);
  }

  // xonalarni bosish uchun ko'rinmas tekisliklar
  const proxies = [];
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const room of plan.rooms) {
    const w = room.x2 - room.x1,
      d = room.z2 - room.z1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.1, d - 0.1), proxyMat);
    m.position.set((room.x1 + room.x2) / 2, room.fy + 0.05, (room.z1 + room.z2) / 2);
    m.userData.room = room;
    shell.group.add(m);
    proxies.push(m);
  }

  return {
    group: shell.group,
    plan,
    rooms: plan.rooms,
    floors: shell.parts.floors,
    ceilings: shell.parts.ceilings,
    garageDoors: shell.garageDoors,
    proxies,
    lightSpots,
    lift,
    kitchen,
  };
}

/** Muzlatkich eshigi: o'ng chetidagi lo'la atrofida ochiladi (pivot.rotation.y > 0 — tashqariga) */
function fridgeDoor(f) {
  const pivot = new THREE.Group();
  pivot.position.set(f.x, 0, f.d);
  const door = new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.01, f.h - 0.02, 0.05), mat(f.cab));
  door.position.set(-f.w / 2, f.h / 2, 0.025);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.03), mat('steel'));
  handle.position.set(-f.w + 0.08, 1.2, 0.065);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.02, 0.006, 0.006), mat('carbon'));
  seam.position.set(-f.w / 2, 1.62, 0.052); // muzlatgich bo'limi chizig'i
  pivot.add(door, handle, seam);
  // eshik ichidagi tokchalar (shishalar bilan)
  for (const y of [0.55, 1.1]) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.14, 0.1, 0.07), mat('glassRail'));
    sh.position.set(-f.w / 2, y, -0.035);
    pivot.add(sh);
    for (let k = 0; k < 4; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10), mat(['ceramic', 'glassRail', 'ceramic', 'brass'][k]));
      b.position.set(-0.12 - k * ((f.w - 0.24) / 3.2), y + 0.12, -0.035);
      pivot.add(b);
    }
  }
  pivot.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  pivot.userData = { open: 0, target: 0 };
  return pivot;
}
