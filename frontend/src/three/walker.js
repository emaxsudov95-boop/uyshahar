// Uy ichida "odamdek" yurish: devorlar to'sadi, eshik va arkalardan o'tiladi, zinadan qavatga chiqiladi.
// Barcha hisob-kitoblar uyning lokal koordinatalarida (reja koordinatalari) olib boriladi.
import { EXT_T, FLOOR_H, INT_T, floorY, stairVoid } from './plan.js';

const PASSABLE = new Set(['door', 'arch', 'lift']);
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
    // Lift: eshik yopiq bo'lsa o'tib bo'lmaydi; ochiq bo'lsa devor ortidagi kabinaga kiriladi
    const L = plan.lift;
    if (L) {
      this.lift = { x1: L.x - L.dw / 2, x2: L.x + L.dw / 2, cx1: L.x - L.cw / 2, cx2: L.x + L.cw / 2, z0: plan.zF + EXT_T / 2, z2: plan.zF + EXT_T / 2 + L.cd };
      this.liftOpen = false;
    }
    const st = plan.stairs;
    if (st) {
      const top = st.z1 + (st.z2 - st.z1) * 0.25;
      const v = stairVoid(plan);
      // 1-qavat: zinaga faqat pastki uchidan kiriladi (yon tomonda panjara)
      this.rects[0].push({ x1: st.x2, x2: st.x2 + 0.06, z1: st.z1, z2: st.z2 - 0.9 });
      // 2-qavat: bo'shliq atrofida panjara (sharq, g'arb, janub), faqat yuqori uchidan tushiladi
      this.rects[1].push({ x1: v.x2 - 0.03, x2: v.x2 + 0.03, z1: top, z2: st.z2 });
      this.rects[1].push({ x1: v.x1 - 0.03, x2: v.x1 + 0.03, z1: top, z2: st.z2 });
      this.rects[1].push({ x1: v.x1, x2: v.x2 + 0.03, z1: st.z2, z2: st.z2 + 0.06 });
    }
    // ochiq turgan ichki eshik tabaqalari ham to'sadi (ilgari ulardan o'tib ketilardi)
    for (const w of plan.walls) {
      for (const o of w.openings) {
        const L = o.leaf;
        if (!L) continue;
        this.rects[w.floor].push(
          w.axis === 'x'
            ? { x1: L.s, x2: L.s + 0.06, z1: Math.min(w.c, w.c + L.sg * L.len), z2: Math.max(w.c, w.c + L.sg * L.len) }
            : { x1: Math.min(w.c, w.c + L.sg * L.len), x2: Math.max(w.c, w.c + L.sg * L.len), z1: L.s, z2: L.s + 0.06 }
        );
      }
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
    const Lf = this.lift;
    if (Lf && floor === 0 && z > p.zF - EXT_T / 2 - r) {
      // eshik yopiq — eshik oralig'idan o'tilmaydi
      if (!this.liftOpen && x > Lf.x1 - r && x < Lf.x2 + r && z < Lf.z0 + r) return true;
      // devor ortida faqat kabina ichida yurish mumkin
      if (z > p.zF - r) return !(x > Lf.cx1 + r && x < Lf.cx2 - r && z < Lf.z2 - r);
    }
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

  /** Odam lift kabinasi ichidami */
  inLift(pos) {
    const L = this.lift;
    return !!L && this.floorOf(pos.y) === 0 && pos.z > L.z0 + 0.15 && pos.x > L.cx1 && pos.x < L.cx2;
  }

  /** Lift eshigi oldida (zal tomonda) turibdimi */
  nearLift(pos) {
    const L = this.lift;
    if (!L || this.floorOf(pos.y) !== 0) return false;
    const cx = (L.x1 + L.x2) / 2;
    return Math.abs(pos.x - cx) < 1.3 && pos.z > this.plan.zF - 2.2 && pos.z <= L.z0 + 0.15;
  }

  roomAt(x, z, y) {
    const f = this.floorOf(y);
    return (
      this.plan.rooms.find((r) => (r.type === 'garage' ? f === 0 : r.floor === f) && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) || null
    );
  }
}
