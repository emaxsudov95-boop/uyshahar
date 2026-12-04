// Uy ichida "odamdek" yurish: devorlar to'sadi, eshik va arkalardan o'tiladi, zinadan qavatga chiqiladi.
// Barcha hisob-kitoblar uyning lokal koordinatalarida (reja koordinatalari) olib boriladi.
import { EXT_T, FLOOR_H, INT_T, floorY } from './plan.js';

const PASSABLE = new Set(['door', 'arch']);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Walker {
  constructor(plan) {
    this.plan = plan;
    this.r = 0.27; // odam "radiusi"
    this.rects = [[], []];
    for (const w of plan.walls) {
      if (w.none) continue;
      const T = w.ext ? EXT_T : INT_T;
      // devorning to'siq qismlari = butun uzunlik minus o'tish mumkin bo'lgan teshiklar
      const holes = w.openings
        .filter((o) => PASSABLE.has(o.kind) && o.sill === 0)
        .map((o) => [o.c - o.w / 2 + 0.05, o.c + o.w / 2 - 0.05])
        .sort((p, q) => p[0] - q[0]);
      let cur = w.a;
      const solid = [];
      for (const [s, e] of holes) {
        if (s > cur) solid.push([cur, s]);
        cur = Math.max(cur, e);
      }
      if (cur < w.b) solid.push([cur, w.b]);
      for (const [s, e] of solid) {
        this.rects[w.floor].push(
          w.axis === 'x' ? { x1: s, x2: e, z1: w.c - T / 2, z2: w.c + T / 2 } : { x1: w.c - T / 2, x2: w.c + T / 2, z1: s, z2: e }
        );
      }
    }
    const st = plan.stairs;
    if (st) {
      const top = st.z1 + (st.z2 - st.z1) * 0.25;
      // 1-qavat: zinaga faqat pastki uchidan kiriladi (yon tomonda panjara)
      this.rects[0].push({ x1: st.x2, x2: st.x2 + 0.06, z1: st.z1, z2: st.z2 - 0.9 });
      // 2-qavat: bo'shliq atrofida panjara, faqat yuqori uchidan tushiladi
      this.rects[1].push({ x1: st.x2 + 0.09, x2: st.x2 + 0.15, z1: top, z2: st.z2 });
      this.rects[1].push({ x1: st.x1 - 0.1, x2: st.x2 + 0.15, z1: st.z2, z2: st.z2 + 0.06 });
    }
  }

  floorOf(y) {
    return y > floorY(0) + FLOOR_H * 0.5 && this.plan.floors > 1 ? 1 : 0;
  }

  onStairs(x, z) {
    const st = this.plan.stairs;
    return st && x >= st.x1 - 0.05 && x <= st.x2 + 0.05 && z >= st.z1 && z <= st.z2;
  }

  /** Pol balandligi (oyoq ostidagi sath) */
  heightAt(x, z, curY) {
    const st = this.plan.stairs;
    if (this.onStairs(x, z)) {
      const p = clamp((st.z2 - z) / (st.z2 - st.z1) / 0.8, 0, 1);
      return floorY(0) + FLOOR_H * p;
    }
    const g = this.plan.garage;
    if (g && x > g.x1 && z > g.z1 && this.floorOf(curY) === 0) return 0.05;
    return this.floorOf(curY) === 1 ? floorY(1) : floorY(0);
  }

  blocked(x, z, floor) {
    const r = this.r;
    for (const s of this.rects[floor]) if (x > s.x1 - r && x < s.x2 + r && z > s.z1 - r && z < s.z2 + r) return true;
    const p = this.plan;
    let xMax = p.xR;
    if (floor === 0 && p.garage && z >= p.garage.z1 + r && z <= p.garage.z2 - r) xMax = p.garage.x2;
    return x < p.xL + r || x > xMax - r || z < p.zB + r || z > p.zF - r;
  }

  /** pos = { x, z, y } (y — pol sathi). Devor bo'ylab sirpanib harakatlanadi. */
  move(pos, dx, dz) {
    const f = this.floorOf(pos.y);
    const stuck = this.blocked(pos.x, pos.z, f);
    if (stuck || !this.blocked(pos.x + dx, pos.z, f)) pos.x += dx;
    if (stuck || !this.blocked(pos.x, pos.z + dz, f)) pos.z += dz;
    pos.y = this.heightAt(pos.x, pos.z, pos.y);
    return pos;
  }

  /** a dan b gacha to'g'ri yo'l ochiqmi — ochiq bo'lsa yetib boriladigan oxirgi nuqtani qaytaradi */
  reach(a, b) {
    const f = this.floorOf(a.y);
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(len / 0.15));
    let last = { x: a.x, z: a.z };
    for (let i = 1; i <= steps; i++) {
      const x = a.x + (dx * i) / steps,
        z = a.z + (dz * i) / steps;
      if (this.blocked(x, z, f)) break;
      last = { x, z };
    }
    return last;
  }

  roomAt(x, z, y) {
    const f = this.floorOf(y);
    return (
      this.plan.rooms.find((r) => (r.type === 'garage' ? f === 0 : r.floor === f) && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) || null
    );
  }
}
