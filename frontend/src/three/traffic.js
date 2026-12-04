// Avtomobillar: yo'llarda harakatlanadigan va hovli/garajlarda turgan mashinalar.
// Barcha mashinalar InstancedMesh orqali chiziladi (har bir detal turi uchun bitta draw call).
import * as THREE from 'three';
import { loadGLTF, loadTexture, MODELS } from './assets.js';
import { carLoops } from './layout.js';
import { mat } from './materials.js';

const COLORS = [0xf2f2f0, 0x14161a, 0x8a1c1c, 0x2b3f5c, 0x9aa0a6, 0x3c4a3a, 0xc9b79c, 0x5a5f66, 0xe8e4dc, 0x1d2b3a];
const MAX = 80;
const LANE = 2.5;

function loopPath(L) {
  // O'ng tomonlama harakat: soat yo'nalishida (ekranda) — ichki qator, aksincha — tashqi qator
  const off = L.cw ? LANE : -LANE;
  const x1 = L.x1 + off,
    z1 = L.z1 + off,
    x2 = L.x2 - off,
    z2 = L.z2 - off;
  let pts = [
    [x1, z1],
    [x2, z1],
    [x2, z2],
    [x1, z2],
  ];
  if (!L.cw) pts = pts.reverse();
  // burchaklarni yumaloqlash
  const R = 5;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const p = pts[i],
      prev = pts[(i + 3) % 4],
      next = pts[(i + 1) % 4];
    const d1 = new THREE.Vector2(p[0] - prev[0], p[1] - prev[1]).normalize();
    const d2 = new THREE.Vector2(next[0] - p[0], next[1] - p[1]).normalize();
    const a = new THREE.Vector2(p[0] - d1.x * R, p[1] - d1.y * R);
    const b = new THREE.Vector2(p[0] + d2.x * R, p[1] + d2.y * R);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const q = new THREE.Vector2()
        .addScaledVector(a, (1 - t) * (1 - t))
        .addScaledVector(new THREE.Vector2(p[0], p[1]), 2 * t * (1 - t))
        .addScaledVector(b, t * t);
      out.push(new THREE.Vector3(q.x, 0.02, q.y));
    }
  }
  // yoy uzunligi bo'yicha jadval
  const samples = [];
  let total = 0;
  for (let i = 0; i < out.length; i++) {
    const a = out[i],
      b = out[(i + 1) % out.length];
    const len = a.distanceTo(b);
    samples.push({ a, b, s: total, len });
    total += len;
  }
  return { samples, total };
}

function samplePath(path, s, outPos) {
  s = ((s % path.total) + path.total) % path.total;
  let lo = 0,
    hi = path.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (path.samples[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  const seg = path.samples[lo];
  const t = seg.len > 0 ? (s - seg.s) / seg.len : 0;
  outPos.lerpVectors(seg.a, seg.b, t);
  return Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
}

export class Traffic {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    this.moving = [];
    this.parked = new Map(); // kalit -> [{ x, z, ry, garage, color }]
    this.garageVisible = new Set();
    this.ready = false;
    this.paths = carLoops().map(loopPath);
  }

  async load() {
    let gltf;
    try {
      gltf = await loadGLTF(MODELS.car);
    } catch {
      return;
    }
    const aoTex = await loadTexture(MODELS.carShadow);
    const model = gltf.scene.children[0];
    model.updateMatrixWorld(true);
    // o'lcham: uzunligi 4.5 m bo'lsin
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    this.scale = 4.5 / Math.max(size.x, size.z);
    // ferrari.glb modelining oldi -z tomonga qaragan, shuning uchun 180° buramiz
    this.forwardOffset = (size.x > size.z ? -Math.PI / 2 : 0) + Math.PI;

    const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.25 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0b0f14, metalness: 0.6, roughness: 0.02, transparent: true, opacity: 0.82 });
    const replace = (o) => {
      const n = o.name;
      if (n === 'body') return paint;
      if (n.startsWith('rim_') || n === 'trim') return chrome;
      if (n === 'glass') return glass;
      return o.material;
    };

    const rootInv = model.matrixWorld.clone().invert();
    const wheelNames = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    this.parts = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      let w = o;
      while (w && w !== model && !wheelNames.includes(w.name)) w = w.parent;
      const isWheel = w && w !== model;
      const m = replace(o);
      const im = new THREE.InstancedMesh(o.geometry, m, MAX);
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      im.count = 0;
      if (m === paint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      const part = { im, paint: m === paint };
      if (isWheel) {
        part.wheelLocal = rootInv.clone().multiply(w.matrixWorld);
        part.rel = w.matrixWorld.clone().invert().multiply(o.matrixWorld);
      } else part.local = rootInv.clone().multiply(o.matrixWorld);
      this.parts.push(part);
      this.group.add(im);
    });

    // soya (AO) tekisligi
    if (aoTex) {
      const sm = new THREE.MeshBasicMaterial({ map: aoTex, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true, premultipliedAlpha: true, depthWrite: false });
      const geo = new THREE.PlaneGeometry(0.655 * 4, 1.3 * 4);
      geo.rotateX(-Math.PI / 2);
      if (this.forwardOffset) geo.rotateY(Math.PI / 2);
      geo.translate(0, 0.01, 0);
      const im = new THREE.InstancedMesh(geo, sm, MAX);
      im.frustumCulled = false;
      im.count = 0;
      im.renderOrder = 1;
      this.parts.push({ im, local: new THREE.Matrix4().makeScale(1 / this.scale, 1, 1 / this.scale), shadow: true });
      this.group.add(im);
    }
    // faralar
    const lights = new THREE.BoxGeometry(0.28, 0.08, 0.05);
    const head = new THREE.InstancedMesh(lights, mat('carLight'), MAX * 2);
    const tail = new THREE.InstancedMesh(lights, mat('carTail'), MAX * 2);
    for (const im of [head, tail]) {
      im.frustumCulled = false;
      im.count = 0;
      this.group.add(im);
    }
    this.head = head;
    this.tail = tail;

    // harakatlanuvchi mashinalar
    let ci = 0;
    this.paths.forEach((path, pi) => {
      const n = pi < 2 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        this.moving.push({
          path,
          s: (path.total / n) * k + pi * 13,
          speed: 0,
          target: 9 + ((ci * 37) % 5),
          color: COLORS[ci++ % COLORS.length],
          pos: new THREE.Vector3(),
          ry: 0,
          spin: 0,
        });
      }
    });
    this.ready = true;
    this._rebuildStatic = true;
  }

  setParked(key, list) {
    this.parked.set(key, list.map((p, i) => ({ ...p, color: p.color ?? COLORS[(key.length * 7 + i * 3 + (p.x | 0)) % COLORS.length] })));
    this._rebuildStatic = true;
  }

  removeParked(key) {
    this.parked.delete(key);
    this._rebuildStatic = true;
  }

  showGarage(key, on) {
    if (on) this.garageVisible.add(key);
    else this.garageVisible.delete(key);
    this._rebuildStatic = true;
  }

  _writeCar(i, x, y, z, ry, color, spin) {
    const M = this._m || (this._m = new THREE.Matrix4());
    const T = this._t || (this._t = new THREE.Matrix4());
    const R = this._r || (this._r = new THREE.Matrix4());
    M.makeRotationY(ry + this.forwardOffset);
    M.scale(new THREE.Vector3(this.scale, this.scale, this.scale));
    M.setPosition(x, y, z);
    for (const p of this.parts) {
      if (p.wheelLocal) {
        R.makeRotationX(spin);
        T.copy(M).multiply(p.wheelLocal).multiply(R).multiply(p.rel);
      } else T.copy(M).multiply(p.local);
      p.im.setMatrixAt(i, T);
      if (p.paint) p.im.setColorAt(i, (this._c || (this._c = new THREE.Color())).setHex(color));
    }
    // faralar (dunyo koordinatalarida)
    const fx = Math.sin(ry),
      fz = Math.cos(ry);
    const rx = Math.cos(ry),
      rz = -Math.sin(ry);
    for (let s = 0; s < 2; s++) {
      const side = s ? 0.62 : -0.62;
      R.makeRotationY(ry);
      R.setPosition(x + fx * 2.18 + rx * side, y + 0.66, z + fz * 2.18 + rz * side);
      this.head.setMatrixAt(i * 2 + s, R);
      R.setPosition(x - fx * 2.2 + rx * side, y + 0.78, z - fz * 2.2 + rz * side);
      this.tail.setMatrixAt(i * 2 + s, R);
    }
  }

  /** Eng yaqin turgan (garajda bo'lmagan) mashinani topish: { key, index, car, dist } */
  nearestParked(x, z, maxDist = 4.5) {
    let best = null;
    for (const [key, list] of this.parked) {
      list.forEach((p, index) => {
        if (p.garage) return;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < maxDist && (!best || d < best.dist)) best = { key, index, car: p, dist: d };
      });
    }
    return best;
  }

  takeParked(key, index) {
    const list = this.parked.get(key);
    if (!list) return null;
    const [car] = list.splice(index, 1);
    this._rebuildStatic = true;
    return car;
  }

  /** O'yinchi boshqaradigan mashina: { x, z, y, ry, speed, color, spin } yoki null */
  setPlayer(car) {
    this.player = car;
  }

  update(dt, camPos) {
    if (!this.ready) return;
    const n = this.moving.length;
    // mashinalar o'yinchi mashinasi va ko'chada yurgan o'yinchi oldida ham to'xtaydi
    const obstacles = [...this.moving];
    if (this.player) obstacles.push({ pos: this.player });
    if (this.pedestrian) obstacles.push({ pos: this.pedestrian });
    for (const r of this.remote || []) obstacles.push({ pos: r });
    // oldindagi mashinaga yaqinlashganda sekinlash
    for (const c of this.moving) {
      let free = 1;
      const fx = Math.sin(c.ry),
        fz = Math.cos(c.ry);
      for (const o of obstacles) {
        if (o === c) continue;
        const dx = o.pos.x - c.pos.x,
          dz = o.pos.z - c.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead <= 0 || ahead > 12) continue;
        const lat = Math.abs(dx * fz - dz * fx);
        if (lat < 2.2) free = Math.min(free, (ahead - 5.5) / 6.5);
      }
      const target = c.target * Math.max(0, free);
      c.speed += (target - c.speed) * Math.min(1, dt * (target < c.speed ? 4 : 1.2));
      c.s += c.speed * dt;
      c.ry = samplePath(c.path, c.s, c.pos);
      c.spin -= (c.speed * dt) / 0.34;
    }
    let i = 0;
    if (this.player) {
      const p = this.player;
      this._writeCar(i++, p.x, p.y ?? 0.03, p.z, p.ry, p.color, p.spin || 0);
    }
    // do'stlarning mashinalari (real vaqtda)
    for (const p of this.remote || []) if (i < MAX) this._writeCar(i++, p.x, p.y ?? 0.03, p.z, p.ry, p.color, p.spin || 0);
    for (const c of this.moving) this._writeCar(i++, c.pos.x, c.pos.y, c.pos.z, c.ry, c.color, c.spin);
    if (this._rebuildStatic) {
      this._static = [];
      for (const [key, list] of this.parked)
        for (const p of list) if (!p.garage || this.garageVisible.has(key)) this._static.push(p);
      this._rebuildStatic = false;
    }
    for (const p of this._static) {
      if (i >= MAX) break;
      this._writeCar(i++, p.x, p.y ?? 0.03, p.z, p.ry, p.color, 0);
    }
    for (const p of this.parts) {
      p.im.count = i;
      p.im.instanceMatrix.needsUpdate = true;
      if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true;
    }
    this.head.count = this.tail.count = i * 2;
    this.head.instanceMatrix.needsUpdate = true;
    this.tail.instanceMatrix.needsUpdate = true;
    void n;
    void camPos;
  }
}
