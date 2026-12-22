// Mashinaga o'tirish va tushish (GTA uslubida): odam haydovchi eshigiga keladi, eshikni ochadi, o'tiradi,
// oyoqlarini ichkariga oladi va eshikni yopadi; tushishda — teskarisi: eshik ochiladi, odam oyoqlarini tashqariga
// chiqarib turadi, chetga o'tadi va eshik "gup" etib yopiladi. Kamera bu paytda yon tomondan kuzatadi.
// Mashina lokal o'qlari: +z — oldi, +x — chap (haydovchi) tomoni, y — yuqori.
import * as THREE from 'three';
import { SPECS } from './carModels.js';
import { groundY, strideY, surfaceY } from './layout.js';
import { plantFoot, poseAvatar, rigAvatar, setHip } from './avatarPose.js';
import { dress } from './outfit.js';

export { poseAvatar };

const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
const smooth = (k) => {
  k = clamp01(k);
  return k * k * (3 - 2 * k);
};
const span = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _f = new THREE.Vector3();
const DOOR_OPEN = 1.2; // ~69°

/** Haydovchi eshigi va o'rindig'i (lokal koordinatalarda) */
export function doorGeom(kind) {
  if (kind === 'sport') return { W: 1.95, L: 4.5, x: 0.95, zF: 0.62, zR: -0.58, y1: 0.26, belt: 0.74, roof: 1.13, wsTop: -0.02, gx: 0.82, seatZ: -0.3, hip: 0.32, sport: true };
  const S = SPECS[kind] || SPECS.sedan;
  const zF = S.wsBase + 0.02;
  let zR = S.doors === 4 ? S.wsTop + (S.roofEnd - S.wsTop) * 0.46 : S.rearBase + 0.35;
  if (S.panel) zR = zF - 1.05; // furgon: faqat kabina eshigi
  return {
    W: S.W, L: S.L, x: S.W / 2, zF, zR, y1: S.c + 0.1, belt: S.belt, roof: S.roof, wsTop: Math.max(S.wsTop, zR + 0.15), gx: (S.W * 0.84) / 2,
    seatZ: zR + 0.32 * (zF - zR), hip: THREE.MathUtils.clamp(S.roof - 0.95, 0.3, 0.85),
  };
}

/** (z,y) profildan x bo'ylab qalinlikdagi detal: x ∈ [x0 - t/2, x0 + t/2] */
function slab(pts, t, x0) {
  const s = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); // shakl x → z, chuqurlik → -x
  g.translate(x0 + t / 2, 0, 0);
  return g;
}

const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.8 });
const seatMat = new THREE.MeshStandardMaterial({ color: 0x2c2b2a, roughness: 0.9 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.6 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1015, metalness: 0.2, roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.85 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ea, metalness: 1, roughness: 0.14 });

/** Ochiladigan eshik (ilmog'i old chetida) va eshik o'rnidagi qorong'i "teshik" (ichki qism) */
function buildDoor(g, color, sport) {
  const root = new THREE.Group();
  const paint = sport
    ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 })
    : new THREE.MeshPhysicalMaterial({ color, metalness: 0.62, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 });
  const len = g.zF - g.zR;
  // ── eshik o'rni (kuzovda): qorong'i ichki qism, o'rindiq yoni, ostona ──
  const hole = new THREE.Group();
  const lower = [[g.zF - 0.03, g.y1 + 0.02], [g.zR + 0.03, g.y1 + 0.02], [g.zR + 0.03, g.belt - 0.02], [g.zF - 0.03, g.belt - 0.02]];
  hole.add(new THREE.Mesh(slab(lower, 0.012, g.x + 0.007), darkMat));
  const sz = g.seatZ;
  hole.add(new THREE.Mesh(slab([[sz + 0.32, g.y1 + 0.12], [sz - 0.28, g.y1 + 0.12], [sz - 0.3, g.belt - 0.06], [sz - 0.12, g.belt - 0.04], [sz + 0.3, g.y1 + 0.32]], 0.01, g.x + 0.015), seatMat));
  hole.add(new THREE.Mesh(slab([[g.zF - 0.02, g.y1 - 0.02], [g.zR + 0.02, g.y1 - 0.02], [g.zR + 0.02, g.y1 + 0.05], [g.zF - 0.02, g.y1 + 0.05]], 0.03, g.x + 0.01), trimMat));
  root.add(hole);
  // ── eshik tabaqasi: ilmoq (pivot) — old pastki burchakda ──
  const pivot = new THREE.Group();
  pivot.position.set(g.x, 0, g.zF);
  const rel = (pts) => pts.map(([z, y]) => [z - g.zF, y]);
  // tashqi bo'yalgan panel + ichki qoplama
  pivot.add(new THREE.Mesh(slab(rel([[g.zF, g.y1], [g.zR, g.y1], [g.zR, g.belt + 0.02], [g.zF, g.belt + 0.02]]), 0.035, -0.018), paint));
  pivot.add(new THREE.Mesh(slab(rel([[g.zF - 0.04, g.y1 + 0.05], [g.zR + 0.04, g.y1 + 0.05], [g.zR + 0.04, g.belt - 0.01], [g.zF - 0.04, g.belt - 0.01]]), 0.04, -0.055), trimMat));
  // oyna romi va oyna (biroz ichkarida)
  const gx = g.gx - g.x;
  const top = g.roof - 0.05;
  const win = rel([[g.zF - 0.02, g.belt + 0.02], [g.zR + 0.02, g.belt + 0.02], [g.zR + 0.02, top], [g.wsTop, top]]);
  pivot.add(new THREE.Mesh(slab(win, 0.012, gx + 0.01), glassMat));
  const strut = (z1, y1, z2, y2) => {
    const dz = z2 - z1,
      dy = y2 - y1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, Math.hypot(dz, dy)), paint);
    m.position.set(gx + 0.01, (y1 + y2) / 2, (z1 + z2) / 2 - g.zF);
    m.rotation.x = -Math.atan2(dy, dz);
    pivot.add(m);
  };
  strut(g.zF - 0.01, g.belt + 0.02, g.wsTop, top); // A-ustun bo'ylab
  strut(g.wsTop, top, g.zR + 0.01, top); // tepasi
  strut(g.zR + 0.01, top, g.zR + 0.01, g.belt + 0.02); // orqasi
  // tutqich
  const hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.16), chromeMat);
  hd.position.set(0.012, g.belt - 0.12, -len + 0.32);
  pivot.add(hd);
  pivot.traverse((o) => o.isMesh && (o.castShadow = true));
  root.add(pivot);
  return { root, pivot, hole, paint };
}

/** O'yinchining odam modeli (bitta, qayta ishlatiladi). idle — turish holati klipi (people.js CLIPS) */
export function makePlayerAvatar(people, seed = 0, idle = 0, look = null) {
  const av = people?.makeAvatar?.(seed, idle);
  if (!av) return null;
  if (look !== null) dress(people, av, look, { fine: people.fine, plain: true }); // look - kiyim ranglari uchun son
  av.obj.visible = false;
  av.obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  rigAvatar(av);
  av.sitW = 0;
  return av;
}

/**
 * Bitta animatsiya: mode 'exit' yoki 'enter'.
 * car — { x, y, z, ry, kind, color }; street — StreetMode.
 * opts: av — odam modeli (standart — o'yinchi), side — 1 haydovchi (chap) eshigi, −1 old yo'lovchi (o'ng) eshigi,
 * cam — kamera boshqarilsinmi, from/yaw — qayerdan yurib keladi, pace — yurish tezligi (m/s).
 * Hisob "eshik tomoni" ramkasida: +x — eshik tomon; o'ng eshik uchun hammasi ko'zgudagidek aks etadi.
 */
export class CarDoorAnim {
  constructor(street, mode, car, opts = {}) {
    this.s = street;
    this.world = street.world;
    this.mode = mode;
    this.car = car;
    this.av = opts.av || street.avatar;
    this.t = 0;
    this.opts = opts;
    this.side = opts.side || 1;
    this.useCam = opts.cam !== false;
    this.g = doorGeom(car.kind || 'sport');
    const d = buildDoor(this.g, car.color ?? 0x8a1c1c, this.g.sport);
    this.door = d;
    this.carRoot = new THREE.Group();
    d.root.scale.x = this.side;
    this.carRoot.add(d.root);
    this.world.scene.add(this.carRoot);
    this.av.obj.visible = true;
    if (!this.av.obj.parent) this.world.scene.add(this.av.obj);
    this._syncCar();
    this.prevPos = new THREE.Vector3();
    if (this.useCam) {
      this.camPos = this.world.camera.position.clone();
      this.camLook = new THREE.Vector3();
      this.world.camera.getWorldDirection(this.camLook).multiplyScalar(6).add(this.camPos);
    }
    this.speed = 0;
    this.doorSound = { open: false, close: false };
    this.sole = null; // oyoq osti sathi (silliq)
    if (mode === 'enter') this._planWalk(opts.from, opts.yaw ?? 0);
    else this.total = 3.7;
  }

  _syncCar() {
    const c = this.car;
    this.carRoot.position.set(c.x, c.y ?? groundY(c.x, c.z) + 0.03, c.z);
    this.carRoot.rotation.set(c.pitch || 0, c.ry, c.roll || 0, 'YXZ'); // tepalikda — mashina qiyaligi bilan
    this.carRoot.updateMatrixWorld(true);
  }

  /** Eshik ramkasidagi nuqtani dunyo koordinatasiga */
  _toWorld(x, y, z, out = new THREE.Vector3()) {
    return this.carRoot.localToWorld(out.set(x * this.side, y, z));
  }

  /** Odamdan eshikkacha yo'l (mashinani aylanib o'tadi) */
  _planWalk(from, yaw) {
    const g = this.g;
    const p = this.carRoot.worldToLocal(new THREE.Vector3(from.x, 0, from.z));
    p.x *= this.side;
    const P1 = new THREE.Vector3(g.x + 1.0, 0, g.zR - 0.45);
    const pts = [new THREE.Vector3(p.x, 0, p.z)];
    if (p.x < g.x + 0.3) {
      const endZ = (p.z >= 0 ? 1 : -1) * (g.L / 2 + 1.1);
      if (p.x < -0.3 && Math.abs(p.z) < g.L / 2 + 0.9) pts.push(new THREE.Vector3(-(g.W / 2 + 1.0), 0, endZ));
      if (Math.abs(p.z) < g.L / 2 + 0.9 || p.x < -0.3) pts.push(new THREE.Vector3(g.W / 2 + 1.0, 0, endZ));
    }
    pts.push(P1);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
    // juda uzoq bo'lsa — eshik oldiga yaqinroqdan boshlaymiz
    if (len > (this.opts.far || 14)) {
      pts.splice(0, pts.length - 1, P1.clone().add(new THREE.Vector3(1.6, 0, -2.2)));
      len = pts[0].distanceTo(P1);
    }
    this.path = pts;
    this.pathLen = len;
    this.walkT = Math.max(0.35, len / (this.opts.pace || 1.75));
    this.startYaw = yaw;
    this.total = this.walkT + 3.2;
  }

  _pathAt(d, out) {
    const pts = this.path;
    for (let i = 1; i < pts.length; i++) {
      const L = pts[i].distanceTo(pts[i - 1]);
      if (d <= L || i === pts.length - 1) {
        const k = L > 0 ? Math.min(1, d / L) : 1;
        out.lerpVectors(pts[i - 1], pts[i], k);
        return Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }
      d -= L;
    }
    out.copy(pts[pts.length - 1]);
    return 0;
  }

  /**
   * Holat (eshik ramkasida): tos joyi (x, z), ko'tarilishi up (0 — o'rindiqda, 1 — tik), burilishi yaw, egilish lean,
   * feet — ikki oyoq nuqtasi: [orqadagi, oldindagi] = { in: 0 ichkarida … 1 tashqarida, lift }, plant — oyoqlar joyiga mixlanganmi.
   */
  _state(t) {
    const g = this.g;
    const sx = g.x - 0.5, // o'rindiq
      sz = g.seatZ,
      ex = g.x - 0.14, // ostona yonida, oyoqlar tashqarida
      ox = g.x + 0.44; // tashqarida tik turgan joy
    const st = { x: sx, z: sz, up: 0, yaw: 0, lean: 0, plant: 1, a: 0, b: 0, liftA: 0, liftB: 0, door: 0, reach: 0, cam: 'side' };
    if (this.mode === 'exit') {
      st.door = DOOR_OPEN * smooth(span(t, 0.05, 0.65)) * (1 - smooth(span(t, 2.55, 3.0)));
      st.reach = smooth(span(t, 0, 0.2)) * (1 - smooth(span(t, 0.5, 0.75)));
      // 1) eshik tomonga buriladi: avval bir oyog'ini, keyin ikkinchisini tashqariga — yerga qo'yadi
      const a = smooth(span(t, 0.5, 1.2));
      st.yaw = (Math.PI / 2) * a;
      st.x = lerp(sx, ex, a);
      st.a = smooth(span(t, 0.5, 0.98));
      st.b = smooth(span(t, 0.78, 1.25));
      st.liftA = Math.sin(Math.PI * st.a);
      st.liftB = Math.sin(Math.PI * st.b);
      // 2) oldinga egilib, oyoqlariga tayanib turadi
      st.x = lerp(st.x, ox, smooth(span(t, 1.15, 1.75)));
      st.up = smooth(span(t, 1.28, 2.0));
      st.lean = 0.62 * Math.sin(Math.PI * span(t, 1.05, 2.0));
      st.plant = 1 - smooth(span(t, 1.95, 2.15));
      // 3) eshik ortidan chetga o'tadi (eshik yopiladi), so'ng mashinadan yuz o'giradi
      const c = span(t, 2.0, 2.85);
      const e = c * c * (3 - 2 * c);
      st.x = lerp(st.x, g.x + 1.15, e);
      st.z = lerp(sz, g.zR - 0.6, e);
      st.yaw = angLerp(st.yaw, Math.atan2(0.71, -1), smooth(span(t, 1.95, 2.35)));
      st.yaw = angLerp(st.yaw, Math.atan2(1, -0.35), smooth(span(t, 2.75, 3.3)));
      st.walking = c > 0.02 && c < 0.98;
      st.cam = t > 2.8 ? 'eye' : 'side';
      return st;
    }
    // ── enter ──
    const T = this.walkT;
    if (t < T) {
      const v = new THREE.Vector3();
      const yaw = this._pathAt((t / T) * this.pathLen, v);
      return { ...st, x: v.x, z: v.z, up: 1, yaw, plant: 0, cam: t < 0.15 ? 'eye' : 'side', walking: true };
    }
    const u = t - T;
    st.door = DOOR_OPEN * smooth(span(u, 0.1, 0.6)) * (1 - smooth(span(u, 2.5, 2.95)));
    st.reach = smooth(span(u, 0, 0.18)) * (1 - smooth(span(u, 0.45, 0.7)));
    const P1 = this.path[this.path.length - 1];
    // ochiq eshik yoniga o'tib, orqasini o'rindiqqa o'giradi
    const a = smooth(span(u, 0.3, 0.95));
    st.x = lerp(P1.x, ox, a);
    st.z = lerp(P1.z, sz, a);
    st.yaw = angLerp(Math.atan2(ox - P1.x, sz - P1.z), Math.PI / 2, smooth(span(u, 0.6, 1.05)));
    st.plant = smooth(span(u, 0.95, 1.1));
    st.walking = u > 0.28 && u < 0.95;
    st.a = st.b = 1; // oyoqlar tashqarida, yerda
    // o'tiradi: tosi orqaga-pastga, gavdasi oldinga
    st.up = 1 - smooth(span(u, 1.05, 1.75));
    st.x = lerp(st.x, ex, smooth(span(u, 1.1, 1.75)));
    st.lean = 0.6 * Math.sin(Math.PI * span(u, 1.0, 1.85));
    // oyoqlarini birma-bir ichkariga olib, oldinga buriladi
    const c = smooth(span(u, 1.75, 2.45));
    st.yaw = lerp(st.yaw, 0, c);
    st.x = lerp(st.x, sx, c);
    st.b = 1 - smooth(span(u, 1.75, 2.2));
    st.a = 1 - smooth(span(u, 2.0, 2.48));
    st.liftA = Math.sin(Math.PI * st.a);
    st.liftB = Math.sin(Math.PI * st.b);
    if (u < 1.75) st.liftA = st.liftB = 0;
    st.cam = u > 2.75 ? 'chase' : 'side';
    st.hide = u > 2.6;
    return st;
  }

  /** @returns {boolean} tugadimi */
  update(dt) {
    this.t += dt;
    const t = this.t;
    const g = this.g,
      sd = this.side;
    this._syncCar();
    const st = this._state(t);
    // eshik
    this.door.pivot.rotation.y = -st.door;
    this.door.hole.visible = st.door > 0.02;
    this.door.pivot.visible = true;
    if (st.door > 0.05 && !this.doorSound.open) {
      this.doorSound.open = true;
      this.s.audio?.door(true);
    }
    const closing = this.mode === 'exit' ? t > 2.94 : t > this.walkT + 2.9;
    if (closing && !this.doorSound.close) {
      this.doorSound.close = true;
      this.s.audio?.door(false);
    }
    this._body(st, dt);
    if (this.useCam) this._camera(st, dt);
    else this.av.obj.visible = !st.hide;
    return t >= this.total;
  }

  /** Odam: tosi o'rindiq ↔ tik turish balandligida, oyoqlari yerda (trotuar, yo'l, kuzov poli) */
  _body(st, dt) {
    const av = this.av,
      g = this.g,
      sd = this.side,
      R = av.rig;
    const base = this.carRoot.position.y;
    const wp = this._toWorld(st.x, 0, st.z, _v);
    const wx = wp.x,
      wz = wp.z;
    const ry = this.car.ry + st.yaw * sd;
    // oyoq osti: yurganda bordyurga silliq ko'tariladi/tushadi
    const floor = st.walking ? strideY(wx, wz, ry) : surfaceY(wx, wz);
    this.sole = this.sole === null ? floor : this.sole + (floor - this.sole) * Math.min(1, dt * 14);
    const scale = av.obj.scale.y;
    const stand = this.sole + (R?.hipH || 0.9) * scale;
    const seat = base + g.hip;
    av.sitW = 1 - st.up;
    const moved = this.prevPos.lengthSq() ? Math.hypot(wx - this.prevPos.x, wz - this.prevPos.z) / Math.max(dt, 1e-3) : 0;
    this.prevPos.set(wx, this.sole, wz);
    this.speed += ((st.walking ? Math.min(moved, 2.4) : 0) - this.speed) * Math.min(1, dt * 10);
    setHip(av, wx, lerp(seat, stand, st.up), wz, ry);
    // eshik tutqichiga cho'zilgan qo'l: ilmoqqa yaqin (oldindagi) qo'l
    poseAvatar(av, dt, st.plant > 0.5 ? 0 : this.speed, { lean: st.lean, arms: this.opts.arms, reach: st.reach > 0.01 ? { i: sd > 0 ? 1 : 0, k: st.reach } : null });
    if (st.plant > 0.001) {
      av.obj.updateMatrixWorld(true);
      const hx = R?.hipX || 0.09;
      const ankle = (R?.ankleH || 0.1) * scale;
      const inY = g.y1 - 0.06 + ankle; // kuzov poli
      // [a — orqadagi oyoq (z−), b — oldindagi (z+)]; tashqariga qaraganda chap oyoq orqada (o'ng eshikda — aksincha)
      const put = (k, lift, dz, i) => {
        const ix = g.x - 0.5 + dz * 0.9,
          iz = g.seatZ + 0.6;
        const oxx = g.x + 0.44,
          oz = g.seatZ + dz;
        this._toWorld(lerp(ix, oxx, k), 0, lerp(iz, oz, k), _f);
        const out = surfaceY(_f.x, _f.z) + ankle;
        _f.y = lerp(base + inY, out, smooth(k)) + lift * (g.sport ? 0.2 : 0.15);
        plantFoot(av, i, _f, st.plant, this.car.ry + sd * lerp(0, Math.PI / 2, k));
      };
      const A = sd > 0 ? 0 : 1; // orqadagi oyoq (chap eshikda — chap oyoq)
      put(st.a, st.liftA, -hx - 0.03, A);
      put(st.b, st.liftB, hx + 0.05, 1 - A);
    }
  }

  _camera(st, dt) {
    const g = this.g,
      av = this.av;
    const cam = this.world.camera;
    const px = this.prevPos.x,
      pz = this.prevPos.z;
    const eye = _w.set(px, this.sole + 1.68, pz);
    let desired, look;
    if (st.cam === 'eye') {
      const fy = this.car.ry + st.yaw * this.side;
      desired = eye.clone();
      look = eye.clone().add(new THREE.Vector3(Math.sin(fy) * 6, -0.3, Math.cos(fy) * 6));
    } else if (st.cam === 'chase') {
      const c = this.car;
      desired = new THREE.Vector3(c.x - Math.sin(c.ry) * 7.5, this.carRoot.position.y + 3.0, c.z - Math.cos(c.ry) * 7.5);
      look = new THREE.Vector3(c.x + Math.sin(c.ry) * 2, this.carRoot.position.y + 1.1, c.z + Math.cos(c.ry) * 2);
    } else {
      desired = this._sideCam();
      look = this._toWorld(g.x + 0.25, 1.0, (g.zF + g.zR) / 2 - 0.2, new THREE.Vector3());
    }
    const k = 1 - Math.exp(-dt * (st.cam === 'eye' ? 7 : 4));
    this.camPos.lerp(desired, k);
    this.camLook.lerp(look, k);
    cam.position.copy(this.camPos);
    cam.lookAt(this.camLook);
    // kamera odamning boshiga juda yaqin — modelni yashiramiz (ko'z ichidan ko'rinmasin)
    av.obj.visible = !st.hide && !(st.cam === 'eye' && this.camPos.distanceTo(eye) < 0.9);
    this.world.engine.focusShadows(_f.set(px, this.sole, pz), 40);
  }

  /** Yon tomondan (orqa-chap 3/4) kuzatuvchi kamera; bino ichiga tushsa — old tomondan yoki balandroqdan */
  _sideCam() {
    if (this._side) return this._toWorld(...this._side, new THREE.Vector3());
    const g = this.g;
    const cands = [
      [g.x + 3.7, 1.8, g.zR - 3.3],
      [g.x + 3.9, 1.9, g.zF + 2.6],
      [g.x + 2.2, 3.6, g.zR - 2.2],
      [g.x + 1.2, 4.5, -g.L / 2 - 1.5],
    ];
    for (const c of cands) {
      const p = this._toWorld(...c, new THREE.Vector3());
      if (!this.s.blocked(p.x, p.z, 0.35)) {
        this._side = c;
        return p;
      }
    }
    this._side = cands[3];
    return this._toWorld(...this._side, new THREE.Vector3());
  }

  /** Odamning hozirgi joyi va qaragan tomoni (tushish tugaganda — piyoda rejimiga) */
  standing() {
    return { x: this.prevPos.x, y: this.sole ?? 0, z: this.prevPos.z, ry: this.av.obj.rotation.y };
  }

  dispose() {
    this.world.scene.remove(this.carRoot);
    this.carRoot.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    this.door.paint.dispose();
    this.av.obj.visible = false;
    this.av.sitW = 0;
  }
}
