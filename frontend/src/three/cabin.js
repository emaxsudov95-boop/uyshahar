// Jamoat transporti saloni: o'yinchi (Ride) va yo'lovchilar (Agent) harakatlanayotgan avtobus yoki metro vagoni ichida
// yuradi, o'tiradi, turadi. Hamma hisob vagonning o'z koordinatalarida bo'ladi (+z — oldinga, +x — chap tomon, y — yer sathidan).
//
// "Transport" obyekti: { f: { x, y, z, ry }, spec: { floor, hw, z1, z2, seats, solids, doors }, open: 0…1, side, acc, taken:Set }
//   seats — { x, z, ry, h } (h — o'rindiq balandligi poldan), solids — { x1, x2, z1, z2 }, doors — { side: ±1, z, w }
import * as THREE from 'three';
import { makePlayerAvatar } from './carDoor.js';
import { plantFoot, poseAvatar, setHip, smooth } from './avatarPose.js';

const EYE = 1.7;
const R = 0.23; // o'yinchi "yelkasi" — salonda
const REACH = 0.46; // o'rindiq oldida turish joyi (o'rindiq markazidan oldinga)
const _a = { x: 0, z: 0 };
const _b = { x: 0, z: 0 };
const _t = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function toWorld(f, lx, lz, out = {}) {
  const c = Math.cos(f.ry),
    s = Math.sin(f.ry);
  out.x = f.x + lx * c + lz * s;
  out.z = f.z - lx * s + lz * c;
  return out;
}
export function toLocal(f, x, z, out = {}) {
  const c = Math.cos(f.ry),
    s = Math.sin(f.ry),
    dx = x - f.x,
    dz = z - f.z;
  out.x = dx * c - dz * s;
  out.z = dx * s + dz * c;
  return out;
}
const seatFront = (s, k = REACH) => ({ x: s.x + Math.sin(s.ry) * k, z: s.z + Math.cos(s.ry) * k });

// ─────────────────────────── Yo'lovchilar ───────────────────────────
/** Bekatda kutadigan, eshikdan kirib-chiqadigan, o'tiradigan yoki tutqichni ushlab turadigan odam */
export class Agent {
  constructor(world, seed) {
    this.world = world;
    this.av = makePlayerAvatar(world.people, seed, seed % 3);
    this.av.obj.traverse((o) => o.isMesh && (o.frustumCulled = true));
    world.crowd.group.add(this.av.obj);
    this.pace = 1.05 + (seed % 5) * 0.07;
    this.free();
  }

  get male() {
    return this.av.type.gender !== 'f';
  }

  /** Bo'shatish (yashirish) */
  free() {
    if (this.V && this.seat) this.V.taken.delete(this.seat);
    this.V = null;
    this.seat = null;
    this.state = 'free';
    this.path = null;
    this.end = null;
    this.sitK = this.sitTo = 0; // oldin o'tirgan bo'lsa ham keyingi safar tik turadi
    this.hold = 0;
    this.sole = null;
    this.speed = 0;
    this.pos = this.pos || new THREE.Vector3(); // dunyo koordinatasi (oyoq osti)
    this.av.obj.visible = false;
    return this;
  }

  /** Dunyoda kutib turish: floorFn — shu joydagi yer sathi */
  wait(x, z, ry, floorFn) {
    this.free();
    Object.assign(this, { state: 'wait', x, z, ry, face: ry, floorFn });
    return this;
  }

  /** Skameykada o'tirib kutish (frame — skameyka turgan joy, seat — { x, z, ry, h }) */
  waitSeat(V, seat, floorFn) {
    this.free();
    this.floorFn = floorFn;
    return this.put(V, seat, 'wait');
  }

  /** Salonga darhol joylashtirish: seat yoki turish joyi */
  put(V, place, state = 'in') {
    if (state === 'in') this.free();
    this.V = V;
    this.state = state;
    if (place.h !== undefined) {
      this.seat = place;
      V.taken.add(place);
      const p = seatFront(place);
      Object.assign(this, { x: p.x, z: p.z, ry: place.ry, face: place.ry, sitK: 1, sitTo: 1 });
    } else Object.assign(this, { x: place.x, z: place.z, ry: place.ry, face: place.ry, sitK: 0, sitTo: 0, hold: 1 });
    return this;
  }

  /** Eshikdan kirib, joyiga o'tadi */
  board(V, door, place) {
    const p = toLocal(V.f, this.pos.x, this.pos.z);
    if (this.V && this.seat) this.V.taken.delete(this.seat);
    this.ry -= V.f.ry - (this.V ? this.V.f.ry : 0);
    this.V = V;
    this.x = p.x;
    this.z = p.z;
    this.state = 'in';
    this.sitTo = 0;
    this.hold = 0;
    this.seat = null;
    const s = door.side,
      hw = V.spec.hw;
    const path = [{ x: s * (hw + 0.75), z: door.z }, { x: s * (hw - 0.45), z: door.z }];
    if (place.h !== undefined) {
      V.taken.add(place);
      this.seat = place;
      const f = seatFront(place);
      const ax = V.spec.aisle ?? 0;
      path.push({ x: ax, z: door.z }, { x: ax, z: f.z }, f);
      this.end = { ry: place.ry, sit: 1 };
    } else {
      path.push({ x: V.spec.aisle ?? 0, z: door.z }, { x: V.spec.aisle ?? 0, z: place.z }, { x: place.x, z: place.z });
      this.end = { ry: place.ry, sit: 0 };
    }
    this.path = path;
    return this;
  }

  /** O'rnidan turib, eshikdan tushadi va to (dunyo nuqtalari) bo'ylab ketadi */
  alight(door, to) {
    const V = this.V,
      s = door.side,
      hw = V.spec.hw,
      ax = V.spec.aisle ?? 0;
    if (this.seat) V.taken.delete(this.seat);
    this.seat = null;
    this.sitTo = 0;
    this.hold = 0;
    this.state = 'out';
    this.path = [{ x: ax, z: this.z }, { x: ax, z: door.z }, { x: s * (hw - 0.4), z: door.z }, { x: s * (hw + 0.8), z: door.z }];
    this.end = { away: to };
    return this;
  }

  /** Dunyo nuqtalari bo'ylab yurish; done — tugaganda */
  walk(points, done) {
    this.path = points;
    this.end = { done };
    return this;
  }

  _arrived() {
    const e = this.end;
    this.path = null;
    this.end = null;
    if (!e) return;
    if (e.away) {
      // salondan tushdi: endi dunyo koordinatalarida yuradi
      const w = toWorld(this.V.f, this.x, this.z);
      this.ry += this.V.f.ry;
      this.floorFn = this.V.ground;
      this.V = null;
      this.x = w.x;
      this.z = w.z;
      this.state = 'away';
      this.walk([...e.away], () => this.free());
      return;
    }
    if (e.ry !== undefined) {
      this.face = e.ry;
      this.sitTo = e.sit ? 1 : 0;
      this.hold = e.sit ? 0 : 1;
    }
    e.done?.();
  }

  update(dt, cam) {
    if (this.state === 'free') return;
    const V = this.V;
    let want = 0;
    if (this.path && this.sitK < 0.05) {
      const p = this.path[0];
      const dx = p.x - this.x,
        dz = p.z - this.z;
      const l = Math.hypot(dx, dz);
      const last = this.path.length === 1;
      want = last ? Math.min(this.pace, 0.35 + l * 1.6) : this.pace;
      const step = this.speed * dt;
      if (l < Math.max(0.12, step)) {
        this.path.shift();
        if (!this.path.length) {
          this._arrived();
          if (this.state === 'free') return;
        }
      } else {
        this.face = Math.atan2(dx, dz);
        // burilib olmaguncha sekinroq — yonboshlab sirpanmasin
        const turn = Math.abs(diff(this.face, this.ry));
        want *= turn > 1.2 ? 0.25 : turn > 0.6 ? 0.6 : 1;
        this.x += (dx / l) * step;
        this.z += (dz / l) * step;
      }
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 5);
    if (this.speed < 0.02 && !want) this.speed = 0;
    this.ry += diff(this.face, this.ry) * Math.min(1, dt * 6);
    this.sitK += Math.sign((this.sitTo || 0) - this.sitK) * Math.min(Math.abs((this.sitTo || 0) - this.sitK), dt * 1.25);

    // dunyodagi joyi
    let wx = this.x,
      wz = this.z,
      wry = this.ry,
      fy;
    const V2 = this.V;
    if (V2) {
      const w = toWorld(V2.f, this.x, this.z, _a);
      wx = w.x;
      wz = w.z;
      wry += V2.f.ry;
      fy = Math.abs(this.x) < V2.spec.hw + 0.12 ? V2.f.y + V2.spec.floor : (this.floorFn || V2.ground)(wx, wz);
    } else fy = this.floorFn(wx, wz);
    this.sole = this.sole === null || Math.abs(fy - this.sole) > 1.2 ? fy : this.sole + (fy - this.sole) * Math.min(1, dt * 12);
    this.pos.set(wx, this.sole, wz);
    const d = Math.hypot(cam.x - wx, cam.y - this.sole, cam.z - wz);
    const av = this.av;
    av.obj.visible = d < (this.far || 75);
    if (!av.obj.visible) return;
    const w = smooth(this.sitK);
    av.sitW = w;
    this._acc = (this._acc || 0) + dt;
    if (d > 30 && this._acc < 0.05 && V === null) {
      // uzoqdagi odam: suyaklar siyrakroq yangilanadi, joyi esa har kadr
      av.obj.position.set(wx, this.sole, wz);
      av.obj.rotation.set(0, wry, 0);
      return;
    }
    poseAvatar(av, this._acc, this.speed, { arms: 0.3 });
    this._acc = 0;
    if (w > 0.002 && this.seat !== undefined) {
      const rig = av.rig;
      const hipS = rig.hipH * av.obj.scale.y;
      const sh = (this.seat?.h ?? this._h ?? 0.45) + 0.1;
      if (this.seat) this._h = this.seat.h;
      const back = REACH * w;
      setHip(av, wx - Math.sin(wry) * back, this.sole + hipS + (sh - hipS) * w, wz - Math.cos(wry) * back, wry);
      if (d < 26)
        for (let i = 0; i < 2; i++) {
          const s = (i ? -1 : 1) * Math.max(rig.hipX || 0.1, 0.1);
          _t.set(wx + Math.cos(wry) * s - Math.sin(wry) * 0.04, this.sole + rig.ankleH, wz - Math.sin(wry) * s - Math.cos(wry) * 0.04);
          plantFoot(av, i, _t, w, wry);
        }
    } else {
      av.obj.position.set(wx, this.sole, wz);
      av.obj.rotation.set(0, wry, 0);
      // tutqichni ushlab turadi
      if (this.hold && this.speed < 0.1 && !this.path) {
        av.rig.arm[1]?.quaternion.multiply(_q.setFromAxisAngle(_z, -2.35));
        av.rig.fore[1]?.quaternion.multiply(_q.setFromAxisAngle(_z, -0.35));
      }
    }
  }
}

/** Yo'lovchilar to'plami: modellar kerak bo'lganda (kadrda bittadan) yaratiladi, avtobus va metro birga ishlatadi */
export class Crowd {
  constructor(world, max) {
    this.world = world;
    this.max = max;
    this.list = [];
    /** Yo'lovchilar, haydovchilar va o'yinchining o'z tanasi — metroda ham chiziladi (piyodalar esa yo'q) */
    this.group = new THREE.Group();
    this.group.name = 'crowd';
  }

  /** Bo'sh odam; hozircha yo'q bo'lsa — null (keyingi kadrda urinib ko'riladi) */
  take() {
    const a = this.list.find((q) => q.state === 'free');
    if (a) return a;
    if (this.list.length >= this.max || !this.world.people?.ready || this._made) return null;
    this._made = true;
    const n = new Agent(this.world, 3 + this.list.length * 7);
    this.list.push(n);
    return n;
  }

  update(dt, cam) {
    this._made = false;
    for (const a of this.list) a.update(dt, cam);
  }

  /** Metroda soyasi tushadigan odamlar: yo'lovchilar, kassir, o'yinchi */
  avatars(world) {
    const L = (this._av ||= []);
    L.length = 0;
    for (const a of this.list) L.push(a.av);
    if (world.metro.cashier) L.push(world.metro.cashier.av);
    if (world.street.body?.av) L.push(world.street.body.av);
    return L;
  }

  clear() {
    for (const a of this.list) {
      a.free();
      a.stop = a.m = null;
    }
  }

  hit(x, z, x0, z0, y, r = 0.5) {
    for (const a of this.list) {
      if (a.state === 'free' || !a.av.obj.visible || Math.abs(a.pos.y - y) > 1) continue;
      const d = (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2;
      if (d < r * r && d < (a.pos.x - x0) ** 2 + (a.pos.z - z0) ** 2) return true;
    }
    return false;
  }
}

// ─────────────────────────── O'yinchi ───────────────────────────
export class Ride {
  /** street — StreetMode, V — transport, door — kirilgan eshik */
  constructor(street, V, door) {
    this.street = street;
    this.V = V;
    this.mode = 'board';
    this.seat = null;
    this.sitK = 0;
    this.bob = 0;
    this.lean = 0;
    this.ry0 = V.f.ry;
    this.local = toLocal(V.f, street.pos.x, street.pos.z);
    this.y = street.pos.y;
    const s = door.side,
      hw = V.spec.hw;
    this.path = [{ x: s * (hw + 0.6), z: door.z }, { x: s * (hw - 0.42), z: door.z }, { x: (V.spec.aisle ?? 0) + s * 0.25, z: door.z + 0.1 }];
    V.rider = this;
    street.vy = 0;
  }

  get busy() {
    return this.mode !== 'in';
  }

  _free(x, z) {
    const s = this.V.spec;
    if (Math.abs(x) > s.hw - R || z < s.z1 + R || z > s.z2 - R) return false;
    for (const b of s.solids) if (x > b.x1 - R && x < b.x2 + R && z > b.z1 - R && z < b.z2 + R) return false;
    return true;
  }

  /** Ochiq eshiklar (hozir tushsa bo'ladigan tomonda) */
  _doors() {
    const V = this.V;
    return V.open > 0.85 ? V.spec.doors.filter((d) => d.side === V.side) : [];
  }

  /** Yaqindagi eshik yoki o'rindiq: ikkalasi ham yaqin bo'lsa — o'yinchi qaragani. { door } | { seat } | null */
  aim() {
    const V = this.V,
      st = this.street,
      L = this.local;
    const ry = Math.atan2(-Math.sin(st.yaw), -Math.cos(st.yaw)) - V.f.ry; // qaragan tomoni (lokal)
    const fx = Math.sin(ry),
      fz = Math.cos(ry);
    let best = null;
    const test = (x, z, r, o) => {
      const dx = x - L.x,
        dz = z - L.z,
        l = Math.hypot(dx, dz);
      if (l > r) return;
      const k = l - 0.7 * ((dx * fx + dz * fz) / (l || 1));
      if (!best || k < best.k) best = { ...o, k };
    };
    for (const d of this._doors()) test(d.side * (V.spec.hw - 0.3), d.z, 1.3, { door: d });
    for (const s of V.spec.seats) if (!V.taken.has(s)) test(s.x, s.z, 1.15, { seat: s });
    return best;
  }
  interact() {
    if (this.busy) return;
    if (this.seat) return this._stand();
    const a = this.aim();
    if (a?.door) this.leave(a.door);
    else if (a) this._sit(a.seat);
  }

  _sit(s) {
    this.seat = s;
    this.V.taken.add(s);
    this.from = { ...this.local };
    this.street.pitch = -0.05;
    this.held = true; // yurish tugmasi bosilib turgan bo'lsa — qo'yib yuborilguncha darrov turib ketmaydi
    this.faceT = 0.7; // shuncha vaqtda o'rindiq qaragan tomonga buriladi
    this.street.emit();
  }

  _stand() {
    const s = this.seat;
    if (!s) return;
    this.V.taken.delete(s);
    this.seat = null;
    // yo'lakka turadi: o'rindiq oldi yoki eng yaqin bo'sh joy
    const V = this.V,
      ax = V.spec.aisle ?? 0;
    const f = seatFront(s);
    let best = null;
    for (const q of [f, { x: ax, z: f.z }, { x: ax, z: s.z }, { x: ax, z: s.z - 0.4 }, { x: ax, z: s.z + 0.5 }])
      if (this._free(q.x, q.z)) {
        best = q;
        break;
      }
    this.from = { x: s.x, z: s.z };
    this.local = best || { x: ax, z: s.z };
    this.street.emit();
  }

  /** Eshikdan tushish */
  leave(door) {
    if (this.seat) this._stand();
    const s = door.side,
      hw = this.V.spec.hw;
    this.mode = 'exit';
    this.path = [{ x: s * (hw - 0.4), z: door.z }, { x: s * (hw + 0.85), z: door.z }];
    this.street.prompt = null;
  }

  /** Animatsiyasiz darhol tushirish (ko'cha rejimidan chiqish, poyga boshlanishi, oxirgi bekat) */
  drop() {
    const V = this.V;
    if (this.seat) V.taken.delete(this.seat);
    V.rider = null;
    this.street.ride = null;
  }

  _finish() {
    const st = this.street;
    const w = toWorld(this.V.f, this.local.x, this.local.z);
    const V = this.V;
    this.drop();
    st.pos.set(w.x, this.y, w.z);
    V.onLeft?.(st);
    st.emit();
  }

  /** input: { f, s, mag, run } — yurish tugmalari */
  update(dt, input) {
    const st = this.street,
      V = this.V,
      S = V.spec;
    // transport burilsa — qarash yo'nalishi ham birga buriladi
    st.yaw += diff(V.f.ry, this.ry0);
    this.ry0 = V.f.ry;
    st._moving = false;
    st._vel = 0;
    const L = this.local;
    const fl = V.f.y + S.floor;

    if (this.path) {
      const p = this.path[0];
      const dx = p.x - L.x,
        dz = p.z - L.z,
        l = Math.hypot(dx, dz),
        step = 1.75 * dt;
      st._moving = true;
      st._vel = 1.6;
      this.bob += dt * 8.5;
      if (l <= step) {
        L.x = p.x;
        L.z = p.z;
        this.path.shift();
        if (!this.path.length) {
          this.path = null;
          if (this.mode === 'exit') return this._finish();
          this.mode = 'in';
        }
      } else {
        L.x += (dx / l) * step;
        L.z += (dz / l) * step;
      }
    } else if (this.seat) {
      if (!input.f && !input.s) this.held = false;
      else if (!this.held) this._stand();
    } else if (input.f || input.s) {
      const run = input.run && S.roomy;
      const v = (run ? 3 : 1.7) * input.mag * dt;
      const yw = st.yaw;
      const wx = -Math.sin(yw) * input.f + Math.cos(yw) * input.s,
        wz = -Math.cos(yw) * input.f - Math.sin(yw) * input.s;
      const n = Math.hypot(wx, wz) || 1;
      const c = Math.cos(V.f.ry),
        s = Math.sin(V.f.ry);
      const mx = ((wx * c - wz * s) / n) * v,
        mz = ((wx * s + wz * c) / n) * v;
      // ochiq eshikka qarab yursa — tushadi
      for (const d of this._doors())
        if (Math.abs(L.z - d.z) < d.w / 2 - 0.1 && (L.x + mx) * d.side > S.hw - R - 0.02 && mx * d.side > Math.abs(mz) * 0.6) return this.leave(d);
      let moved = false;
      const hit = (x, z) => {
        const w = toWorld(V.f, x, z, _a),
          o = toWorld(V.f, L.x, L.z, _b);
        return V.crowd?.hit(w.x, w.z, o.x, o.z, fl, 0.42);
      };
      if (this._free(L.x + mx, L.z) && !hit(L.x + mx, L.z)) {
        L.x += mx;
        moved = true;
      }
      if (this._free(L.x, L.z + mz) && !hit(L.x, L.z + mz)) {
        L.z += mz;
        moved = true;
      }
      if (moved) {
        st._moving = true;
        st._running = !!run;
        st._vel = (v / Math.max(dt, 1e-3)) * (input.f < 0 ? -1 : 1);
        this.bob += dt * 9;
      }
    }
    // pol sathi: eshikdan kirayotganda trotuardan zinaga
    const w = toWorld(V.f, L.x, L.z, _a);
    const out = Math.abs(L.x) > S.hw + 0.12;
    const fy = out ? V.ground(w.x, w.z) : fl;
    this.y += (fy - this.y) * Math.min(1, dt * (out || this.mode !== 'in' ? 11 : 60));
    this.sitK += Math.sign((this.seat ? 1 : 0) - this.sitK) * Math.min(Math.abs((this.seat ? 1 : 0) - this.sitK), dt * 1.5);
    st.pos.set(w.x, this.y, w.z);
    this._camera(dt, w);
    this._prompt();
  }

  _camera(dt, w) {
    const st = this.street,
      V = this.V,
      cam = st.world.camera;
    const k = smooth(this.sitK);
    if (this.seat && this.faceT > 0) {
      this.faceT -= dt;
      const want = Math.atan2(-Math.sin(this.seat.ry + V.f.ry), -Math.cos(this.seat.ry + V.f.ry));
      st.yaw += diff(want, st.yaw) * Math.min(1, dt * 6);
    }
    // tezlanish va tormozda gavda chayqaladi
    this.lean += (THREE.MathUtils.clamp(-(V.acc || 0) * 0.045, -0.12, 0.12) - this.lean) * Math.min(1, dt * 3);
    const jolt = V.speed > 2 ? Math.sin(performance.now() / 95) * 0.0035 + Math.sin(performance.now() / 41) * 0.0015 : 0;
    let x = w.x,
      z = w.z;
    let y = this.y + EYE + Math.sin(this.bob) * (st._moving ? 0.03 : 0);
    if (this.sitK > 0.001) {
      const s = this.seat || this._last;
      if (this.seat) this._last = this.seat;
      if (s) {
        const e = toWorld(V.f, s.x + Math.sin(s.ry) * 0.16, s.z + Math.cos(s.ry) * 0.16, _b);
        x += (e.x - x) * k;
        z += (e.z - z) * k;
        y += (V.f.y + V.spec.floor + s.h + 0.76 - y) * k;
      }
    }
    const fx = Math.sin(V.f.ry),
      fz = Math.cos(V.f.ry);
    cam.position.set(x + fx * this.lean, y + jolt, z + fz * this.lean);
    cam.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    st.world.engine.focusShadows(st.pos, 34);
  }

  _prompt() {
    const st = this.street,
      V = this.V;
    const a = this.busy || this.seat ? null : this.aim();
    let p;
    if (this.busy) p = null;
    else if (this.seat) p = `E — o'rindan turish · ${V.status()}`;
    else if (a?.door) p = `E — tushish: ${V.stopName()}`;
    else if (a) p = `E — o'tirish · ${V.status()}`;
    else p = V.status();
    if (p !== st.prompt) {
      st.prompt = p;
      st.emit();
    }
  }
}
