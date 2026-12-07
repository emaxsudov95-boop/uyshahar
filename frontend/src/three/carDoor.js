// Mashinaga o'tirish va tushish (GTA uslubida): odam haydovchi eshigiga keladi, eshikni ochadi, o'tiradi,
// oyoqlarini ichkariga oladi va eshikni yopadi; tushishda — teskarisi: eshik ochiladi, odam oyoqlarini tashqariga
// chiqarib turadi, chetga o'tadi va eshik "gup" etib yopiladi. Kamera bu paytda yon tomondan kuzatadi.
// Mashina lokal o'qlari: +z — oldi, +x — chap (haydovchi) tomoni, y — yuqori.
import * as THREE from 'three';
import { SPECS } from './carModels.js';
import { groundY } from './layout.js';

const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
const smooth = (k) => {
  k = clamp01(k);
  return k * k * (3 - 2 * k);
};
const span = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _q = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const DOOR_OPEN = 1.2; // ~69°
const HIP_STAND = 0.9; // tik turgan odamning tos balandligi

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

// O'tirish holati: son oldinga (Z+), boldir pastga (Z−), qo'llar rulga, gavda biroz orqaga
const SIT = [
  ['Bip01_L_Thigh', 1.4],
  ['Bip01_R_Thigh', 1.4],
  ['Bip01_L_Calf', -1.25],
  ['Bip01_R_Calf', -1.25],
  ['Bip01_Spine', -0.12],
  ['Bip01_L_UpperArm', -0.75],
  ['Bip01_R_UpperArm', -0.75],
];

/** O'yinchining odam modeli (bitta, qayta ishlatiladi) */
export function makePlayerAvatar(people, seed = 0) {
  const av = people?.makeAvatar?.(seed);
  if (!av) return null;
  av.obj.visible = false;
  av.obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  const byName = new Map();
  av.obj.traverse((o) => byName.set(o.name, o));
  av.sit = SIT.map(([n, a]) => [byName.get(n), a]).filter(([b]) => b);
  av.sitW = 0;
  return av;
}

/** Animatsiya kadri: mixer + o'tirish holati (mixer suyaklarni har kadr qayta yozadi — qo'shimcha burilish to'planmaydi) */
export function poseAvatar(av, dt, speed) {
  const w = smooth((speed - 0.05) / 0.45);
  av.walk.setEffectiveWeight(av.idle ? w : 1);
  av.walk.timeScale = Math.max(speed, 0.35) / av.clipSpeed;
  av.idle?.setEffectiveWeight(1 - w);
  av.mixer.update(dt);
  if (av.sitW > 0.001) for (const [b, a] of av.sit) b.quaternion.multiply(_q.setFromAxisAngle(_z, a * av.sitW));
}

/**
 * Bitta animatsiya: mode 'exit' yoki 'enter'.
 * car — { x, y, z, ry, kind, color }; street — StreetMode. done() animatsiya tugaganda chaqiriladi.
 */
export class CarDoorAnim {
  constructor(street, mode, car, opts = {}) {
    this.s = street;
    this.world = street.world;
    this.mode = mode;
    this.car = car;
    this.av = street.avatar;
    this.t = 0;
    this.opts = opts;
    this.g = doorGeom(car.kind || 'sport');
    const d = buildDoor(this.g, car.color ?? 0x8a1c1c, this.g.sport);
    this.door = d;
    this.carRoot = new THREE.Group();
    this.carRoot.add(d.root);
    this.world.scene.add(this.carRoot);
    this.av.obj.visible = true;
    if (!this.av.obj.parent) this.world.scene.add(this.av.obj);
    this._syncCar();
    this.prevPos = new THREE.Vector3();
    this.camPos = this.world.camera.position.clone();
    this.camLook = new THREE.Vector3();
    this.world.camera.getWorldDirection(this.camLook).multiplyScalar(6).add(this.camPos);
    this.speed = 0;
    this.doorSound = { open: false, close: false };
    if (mode === 'enter') this._planWalk(opts.from, opts.yaw ?? 0);
    else this.total = 3.3;
  }

  _syncCar() {
    const c = this.car;
    this.carRoot.position.set(c.x, c.y ?? groundY(c.x, c.z) + 0.03, c.z);
    this.carRoot.rotation.set(c.pitch || 0, c.ry, c.roll || 0, 'YXZ'); // tepalikda — mashina qiyaligi bilan
    this.carRoot.updateMatrixWorld(true);
  }

  /** Lokal (mashina) nuqtasini dunyo koordinatasiga */
  _toWorld(x, y, z, out = new THREE.Vector3()) {
    return this.carRoot.localToWorld(out.set(x, y, z));
  }

  /** O'yinchidan haydovchi eshigigacha yo'l (mashinani aylanib o'tadi) */
  _planWalk(from, yaw) {
    const g = this.g;
    const p = this.carRoot.worldToLocal(new THREE.Vector3(from.x, 0, from.z));
    const P1 = new THREE.Vector3(g.x + 1.0, 0, g.zR - 0.5);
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
    if (len > 14) {
      pts.splice(0, pts.length - 1, P1.clone().add(new THREE.Vector3(1.6, 0, -2.2)));
      len = pts[0].distanceTo(P1);
    }
    this.path = pts;
    this.pathLen = len;
    this.walkT = Math.max(0.35, len / 1.75);
    this.startYaw = yaw;
    this.total = this.walkT + 3.0;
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

  /** Lokal holat: odam joyi (x,y,z), burilishi, o'tirish darajasi, eshik burchagi, kamera rejimi */
  _state(t) {
    const g = this.g;
    const sx = g.x - 0.5,
      sy = g.hip - HIP_STAND,
      sz = g.seatZ;
    const st = { x: sx, y: sy, z: sz, yaw: 0, sit: 1, door: 0, cam: 'side' };
    if (this.mode === 'exit') {
      st.door = DOOR_OPEN * smooth(span(t, 0.05, 0.6)) * (1 - smooth(span(t, 2.0, 2.45)));
      // 1) eshik tomonga burilib, oyoqlarini tashqariga chiqaradi
      const a = smooth(span(t, 0.45, 1.05));
      st.yaw = lerp(0, Math.PI / 2, a);
      st.x = lerp(sx, g.x - 0.12, a);
      // 2) o'rnidan turib, tashqariga qadam qo'yadi
      const b = smooth(span(t, 1.0, 1.65));
      st.sit = 1 - b;
      st.y = lerp(sy, 0, b);
      st.x = lerp(st.x, g.x + 0.5, b);
      // 3) eshik ortidan chetga o'tadi (eshik yopiladi), so'ng mashinadan biroz yuz o'giradi
      const c = smooth(span(t, 1.6, 2.35));
      st.x = lerp(st.x, g.x + 1.05, c);
      st.z = lerp(sz, g.zR - 0.55, c);
      st.yaw = angLerp(st.yaw, Math.atan2(0.55, -1), c);
      const e = smooth(span(t, 2.35, 2.9));
      st.yaw = angLerp(st.yaw, Math.atan2(1, -0.35), e);
      st.cam = t > 2.45 ? 'eye' : 'side';
      return st;
    }
    // ── enter ──
    const T = this.walkT;
    if (t < T) {
      const v = new THREE.Vector3();
      const yaw = this._pathAt((t / T) * this.pathLen, v);
      return { x: v.x, y: 0, z: v.z, yaw, sit: 0, door: 0, cam: t < 0.15 ? 'eye' : 'side', walking: true };
    }
    const u = t - T;
    st.door = DOOR_OPEN * smooth(span(u, 0.0, 0.5)) * (1 - smooth(span(u, 2.35, 2.8)));
    const P1 = this.path[this.path.length - 1];
    // eshik yoniga keladi va orqasini o'rindiqqa o'giradi
    const a = smooth(span(u, 0.25, 0.85));
    st.x = lerp(P1.x, g.x + 0.5, a);
    st.z = lerp(P1.z, sz, a);
    st.yaw = angLerp(Math.atan2(g.x + 0.5 - P1.x, sz - P1.z), Math.PI / 2, smooth(span(u, 0.55, 1.0)));
    // o'tiradi
    const b = smooth(span(u, 0.95, 1.6));
    st.sit = b;
    st.y = lerp(0, sy, b);
    st.x = lerp(st.x, g.x - 0.12, b);
    // oyoqlarini ichkariga olib, rulga buriladi
    const c = smooth(span(u, 1.6, 2.25));
    st.yaw = angLerp(st.yaw, 0, c);
    st.x = lerp(st.x, sx, c);
    st.walking = u > 0.2 && u < 0.85;
    st.cam = u > 2.5 ? 'chase' : 'side';
    st.hide = u > 2.3;
    return st;
  }

  /** @returns {boolean} tugadimi */
  update(dt) {
    this.t += dt;
    const t = this.t;
    const g = this.g;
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
    const closing = this.mode === 'exit' ? t > 2.4 : t > this.walkT + 2.75;
    if (closing && !this.doorSound.close) {
      this.doorSound.close = true;
      this.s.audio?.door(false);
    }
    // odam
    const av = this.av;
    const wp = this._toWorld(st.x, 0, st.z, _v);
    const gy = Math.max(groundY(wp.x, wp.z), this.carRoot.position.y - 0.03);
    av.obj.position.set(wp.x, gy + st.y, wp.z);
    av.obj.rotation.set(0, this.car.ry + st.yaw, 0);
    const moved = this.prevPos.lengthSq() ? av.obj.position.distanceTo(this.prevPos) / Math.max(dt, 1e-3) : 0;
    this.prevPos.copy(av.obj.position);
    this.speed += ((st.walking || (st.sit < 0.05 && moved > 0.3) ? Math.min(moved, 2.2) : 0) - this.speed) * Math.min(1, dt * 10);
    av.sitW = st.sit;
    poseAvatar(av, dt, this.speed);
    // kamera
    const cam = this.world.camera;
    const eye = _w.set(wp.x, gy + 1.62, wp.z);
    let desired, look;
    if (st.cam === 'eye') {
      const fy = this.car.ry + st.yaw;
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
    this.world.engine.focusShadows(av.obj.position, 40);
    return t >= this.total;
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
    return { x: this.av.obj.position.x, z: this.av.obj.position.z, ry: this.av.obj.rotation.y };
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
