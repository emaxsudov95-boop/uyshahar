// Avtomobillar: yo'llarda harakatlanadigan va hovli/garajlarda turgan mashinalar.
// Har xil turlar: sport (GLB modeli), sedan, hetchbek, SUV, taksi, furgon, pikap va shahar avtobusi.
// Barcha mashinalar InstancedMesh orqali chiziladi (har bir tur va detal uchun bitta draw call).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loadGLTF, loadTexture, MODELS } from './assets.js';
import { carLoops } from './layout.js';
import { mat } from './materials.js';

// Haqiqiy ko'chalardagidek ranglar: oq, qora, kumush ko'p, ba'zan yorqin ranglar
const PAINTS = [
  0xf2f2f0, 0x14161a, 0xb9bdc2, 0x8a1c1c, 0x2b3f5c, 0x5a5f66, 0xe8e4dc, 0x1d2b3a, 0x1f4fa8, 0xb83a1e, 0x3c4a3a, 0xc9b79c,
  0xd98a1c, 0x2f6b4f, 0x6b2c5f, 0x0f5a6e, 0x7a7f86, 0x4a2e22, 0xe0d2b0, 0x9a1f3a,
];
const FIXED = { taxi: [0xf2c230], bus: [0xd23a2a, 0x2c6fb7, 0xf2f2f0, 0x2f8a55] };
// yo'lda yuradigan mashinalar ketma-ketligi (har xil bo'lsin)
const ROAD_MIX = ['sedan', 'suv', 'hatch', 'taxi', 'sport', 'van', 'pickup', 'sedan', 'bus', 'suv', 'hatch', 'sedan', 'taxi', 'pickup', 'sport', 'suv', 'van', 'hatch'];
// hovlilarda turadiganlar (avtobus va taksisiz)
const PARK_MIX = ['sedan', 'suv', 'sport', 'hatch', 'pickup', 'suv', 'sedan', 'van', 'sport', 'hatch'];
const MAX = 80;
const LANE = 2.5;

// Tur o'lchamlari (metr): L — uzunlik, W — kenglik, clear — yerdan balandlik, cab* — salon (oynali qism),
// tf/tb — old/orqa oyna qiyaligi, wr — g'ildirak radiusi, axF/axR — o'qlar, speed — tezlik koeffitsienti
const SPECS = {
  sedan: { L: 4.75, W: 1.84, clear: 0.3, bodyH: 0.66, cabL: 2.6, cabH: 0.6, cabZ: -0.2, tf: 0.66, tb: 0.46, wr: 0.34, axF: 1.45, axR: -1.4 },
  hatch: { L: 4.05, W: 1.76, clear: 0.28, bodyH: 0.66, cabL: 2.4, cabH: 0.64, cabZ: -0.35, tf: 0.62, tb: 0.14, wr: 0.32, axF: 1.25, axR: -1.25 },
  suv: { L: 4.85, W: 1.96, clear: 0.42, bodyH: 0.82, cabL: 3.15, cabH: 0.72, cabZ: -0.32, tf: 0.52, tb: 0.1, wr: 0.42, axF: 1.5, axR: -1.45 },
  taxi: { L: 4.75, W: 1.84, clear: 0.3, bodyH: 0.66, cabL: 2.6, cabH: 0.6, cabZ: -0.2, tf: 0.66, tb: 0.46, wr: 0.34, axF: 1.45, axR: -1.4, sign: true },
  van: { L: 5.2, W: 2.0, clear: 0.36, bodyH: 0.85, cabL: 4.3, cabH: 1.15, cabZ: -0.38, tf: 0.62, tb: 0.02, wr: 0.38, axF: 1.75, axR: -1.7, panel: 0.62, speed: 0.9 },
  pickup: { L: 5.35, W: 1.98, clear: 0.46, bodyH: 0.8, cabL: 2.05, cabH: 0.76, cabZ: 0.5, tf: 0.48, tb: 0.06, wr: 0.42, axF: 1.75, axR: -1.65, bed: true },
  bus: { L: 11.5, W: 2.5, clear: 0.36, bodyH: 0.95, cabL: 11.1, cabH: 1.5, cabZ: 0, tf: 0.12, tb: 0, wr: 0.5, axF: 3.9, axR: -3.5, roof: 0.34, speed: 0.72 },
  sport: { L: 4.5, W: 1.95 },
};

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

/** Bitta qism (box) — ixtiyoriy ravishda tepasi qiyalangan (oyna, kapot) */
function part(list, w, h, d, x, y, z, taper, round = 0) {
  let g = round ? new RoundedBoxGeometry(w, h, d, 2, round) : new THREE.BoxGeometry(w, h, d);
  if (g.index) g = g.toNonIndexed();
  if (taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // tepaga qarab asta-sekin torayadi (yumaloq qirralar buzilmasin)
      const t = Math.max(0, p.getY(i) / (h / 2));
      if (!t) continue;
      p.setX(i, p.getX(i) * (1 + ((taper.x ?? 1) - 1) * t));
      p.setZ(i, p.getZ(i) > 0 ? p.getZ(i) - (taper.f || 0) * t : p.getZ(i) + (taper.b || 0) * t);
    }
    if (!round) g.computeVertexNormals(); // yumaloq qismda silliq normallar saqlanadi
  }
  g.translate(x, y, z);
  list.push(g);
}

/** Protsedural mashina geometriyasi: { paint, glass, dark, lit } (+z — oldi) */
function buildKind(S) {
  const paint = [],
    glass = [],
    dark = [],
    lit = [];
  const { L, W, clear, bodyH, cabL, cabH, cabZ, tf, tb } = S;
  const top = clear + bodyH;
  // kuzov: yuqori qirralari biroz yumaloq (tepasi torroq), kapot va bagaj qiyaroq
  part(paint, W, bodyH, L, 0, clear + bodyH / 2, 0, { x: 0.97, f: S.bus ? 0.05 : 0.22, b: 0.12 }, Math.min(0.16, bodyH * 0.24));
  // salon (oynalar) va tom
  const cw = W * 0.88;
  part(glass, cw, cabH, cabL, 0, top + cabH / 2, cabZ, { x: 0.9, f: tf, b: tb }, S.bus ? 0 : 0.06);
  const roofL = cabL - tf - tb;
  const roofZ = cabZ + (tb - tf) / 2;
  part(paint, cw * 0.9 + 0.02, S.roof || 0.07, roofL + 0.02, 0, top + cabH + (S.roof || 0.07) / 2 - 0.01, roofZ);
  // oyna orasidagi ustunlar (B-ustun) va eshik chiziqlari
  if (!S.bus) {
    part(paint, cw * 0.95, cabH * 0.92, 0.12, 0, top + cabH * 0.46, cabZ + (S.panel ? cabL * 0.18 : 0.05), { x: 0.94 });
    part(dark, W + 0.01, 0.02, 0.02, 0, clear + bodyH * 0.55, 0.05);
  }
  // furgon: salonning orqa qismi — metall panel (oyna faqat oldinda)
  if (S.panel) {
    const pl = cabL * S.panel;
    part(paint, cw * 0.9 + 0.03, cabH, pl, 0, top + cabH / 2, cabZ - cabL / 2 + pl / 2);
  }
  // avtobus: yon oynalar orasidagi ustunlar, eshiklar
  if (S.bus) {
    for (let z = -L / 2 + 1.2; z < L / 2 - 1; z += 1.55) part(paint, cw + 0.02, cabH, 0.14, 0, top + cabH / 2, z);
    part(dark, 0.05, cabH + bodyH * 0.8, 1.1, W / 2 + 0.01, clear + (cabH + bodyH * 0.8) / 2 + 0.15, L / 2 - 1.4);
    part(dark, 0.05, cabH + bodyH * 0.8, 1.1, W / 2 + 0.01, clear + (cabH + bodyH * 0.8) / 2 + 0.15, 0.2);
    part(lit, 1.6, 0.26, 0.04, 0, top + cabH - 0.2, L / 2 + 0.01); // marshrut tablosi
  }
  // pikap: ochiq kuzov (bort devorlari)
  if (S.bed) {
    const bz1 = -L / 2 + 0.08,
      bz2 = cabZ - cabL / 2 - 0.1;
    const bl = bz2 - bz1;
    for (const s of [-1, 1]) part(paint, 0.08, 0.42, bl, s * (W / 2 - 0.06), top + 0.21, (bz1 + bz2) / 2);
    part(paint, W - 0.04, 0.42, 0.08, 0, top + 0.21, bz1 + 0.04);
    part(dark, W - 0.2, 0.02, bl - 0.1, 0, top + 0.01, (bz1 + bz2) / 2);
  }
  // taksi: tomidagi chiroqli belgi
  if (S.sign) part(lit, 0.62, 0.2, 0.26, 0, top + cabH + 0.17, roofZ, { x: 0.85, f: 0.04, b: 0.04 });
  // ko'zgular
  if (!S.bus) for (const s of [-1, 1]) part(paint, 0.2, 0.12, 0.1, s * (cw / 2 + 0.08), top + 0.1, cabZ + cabL / 2 - tf - 0.1);
  // bamperlar, panjara, ostki qora qism
  for (const s of [-1, 1]) part(dark, W + 0.04, 0.24, 0.16, 0, clear + 0.1, s * (L / 2 + 0.02));
  part(dark, W * 0.5, bodyH * 0.32, 0.03, 0, clear + bodyH * 0.45, L / 2 + 0.01);
  part(dark, W - 0.12, 0.2, L - 0.8, 0, clear - 0.06, 0);
  // g'ildirak arkalari (qora)
  for (const z of [S.axF, S.axR]) for (const s of [-1, 1]) part(dark, 0.06, S.wr * 0.5, S.wr * 2.3, s * (W / 2 + 0.005), clear + 0.08, z);
  const merge = (l) => (l.length ? mergeGeometries(l, false) : null);
  return { paint: merge(paint), glass: merge(glass), dark: merge(dark), lit: merge(lit) };
}

export class Traffic {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    this.moving = [];
    this.parked = new Map(); // kalit -> [{ x, z, ry, garage, color, kind }]
    this.garageVisible = new Set();
    this.ready = false;
    this.hasSport = false;
    this.paths = carLoops().map(loopPath);
  }

  _inst(geo, material, count = MAX, colored = false) {
    const im = new THREE.InstancedMesh(geo, material, count);
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.count = 0;
    if (colored) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.group.add(im);
    return im;
  }

  async load() {
    // ── protsedural turlar (model yuklanmasa ham ishlaydi) ──
    const paintP = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.5, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 });
    const glassP = new THREE.MeshStandardMaterial({ color: 0x0e141a, metalness: 0.75, roughness: 0.04 });
    const darkP = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.62, metalness: 0.2 });
    this.kinds = {};
    for (const [k, S] of Object.entries(SPECS)) {
      if (k === 'sport') continue;
      const g = buildKind(S);
      this.kinds[k] = {
        S,
        paint: this._inst(g.paint, paintP, MAX, true),
        glass: this._inst(g.glass, glassP),
        dark: this._inst(g.dark, darkP),
        lit: g.lit ? this._inst(g.lit, mat('carLight')) : null,
      };
    }
    // g'ildiraklar (barcha protsedural turlar uchun umumiy): shina + disk
    const tire = new THREE.CylinderGeometry(1, 1, 1, 18);
    tire.rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(0.62, 0.62, 1.06, 12);
    hub.rotateZ(Math.PI / 2);
    this.tires = this._inst(tire, new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.92 }), MAX * 4);
    this.hubs = this._inst(hub, new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.3 }), MAX * 4);

    // faralar va stop-chiroqlar
    const lights = new THREE.BoxGeometry(0.3, 0.09, 0.05);
    this.head = this._inst(lights, mat('carLight'), MAX * 2);
    this.tail = this._inst(lights, mat('carTail'), MAX * 2);

    // ── sport mashina (GLB modeli) ──
    try {
      const gltf = await loadGLTF(MODELS.car);
      this._loadSport(gltf);
      this.hasSport = true;
    } catch {
      /* model yuklanmasa — sport o'rniga sedan */
    }
    // soya (AO) tekisligi — barcha turlar uchun
    const aoTex = await loadTexture(MODELS.carShadow).catch(() => null);
    if (aoTex) {
      const sm = new THREE.MeshBasicMaterial({ map: aoTex, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true, premultipliedAlpha: true, depthWrite: false });
      const geo = new THREE.PlaneGeometry(0.655 * 4, 1.3 * 4);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0.01, 0);
      this.shadow = this._inst(geo, sm);
      this.shadow.renderOrder = 1;
      this.shadow.receiveShadow = false;
    }

    // harakatlanuvchi mashinalar: har xil tur va rang
    let ci = 0;
    this.paths.forEach((path, pi) => {
      const n = pi < 2 ? 4 : pi < 6 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const kind = this._kind(ROAD_MIX[ci % ROAD_MIX.length]);
        const S = SPECS[kind];
        this.moving.push({
          path,
          s: (path.total / n) * k + pi * 13,
          speed: 0,
          target: (9 + ((ci * 37) % 5)) * (S.speed || 1),
          kind,
          half: S.L / 2,
          color: this._color(kind, ci * 7 + pi),
          pos: new THREE.Vector3(),
          ry: 0,
          spin: 0,
        });
        ci++;
      }
    });
    this.ready = true;
    this._rebuildStatic = true;
  }

  _loadSport(gltf) {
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
      const part = { im: this._inst(o.geometry, m, MAX, m === paint), paint: m === paint };
      if (isWheel) {
        part.wheelLocal = rootInv.clone().multiply(w.matrixWorld);
        part.rel = w.matrixWorld.clone().invert().multiply(o.matrixWorld);
      } else part.local = rootInv.clone().multiply(o.matrixWorld);
      this.parts.push(part);
    });
  }

  _kind(k) {
    return k === 'sport' && !this.hasSport && this.ready ? 'sedan' : k;
  }

  _color(kind, seed) {
    const list = FIXED[kind] || PAINTS;
    return list[Math.abs(seed) % list.length];
  }

  setParked(key, list) {
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
    this.parked.set(
      key,
      list.map((p, i) => {
        const seed = Math.abs(h + i * 13 + (p.x | 0));
        const kind = p.kind || PARK_MIX[seed % PARK_MIX.length];
        return { ...p, kind, color: p.color ?? this._color(kind, seed * 7 + i) };
      })
    );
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

  /** Bitta mashinani yozish (tur bo'yicha o'z InstancedMesh'iga) */
  _writeCar(car) {
    const { x, z, ry, color } = car;
    const y = car.y ?? car.pos?.y ?? 0.03;
    let kind = car.kind || 'sport';
    if (kind === 'sport' && !this.hasSport) kind = 'sedan';
    const cnt = this._cnt;
    const M = this._m || (this._m = new THREE.Matrix4());
    const T = this._t || (this._t = new THREE.Matrix4());
    const R = this._r || (this._r = new THREE.Matrix4());
    const C = (this._c || (this._c = new THREE.Color())).setHex(color);
    const V = this._v || (this._v = new THREE.Vector3());
    const S = SPECS[kind] || SPECS.sedan;
    if (kind === 'sport') {
      const i = cnt.sport++;
      if (i >= MAX) return;
      M.makeRotationY(ry + this.forwardOffset);
      M.scale(V.set(this.scale, this.scale, this.scale));
      M.setPosition(x, y, z);
      for (const p of this.parts) {
        if (p.wheelLocal) {
          R.makeRotationX(car.spin || 0);
          T.copy(M).multiply(p.wheelLocal).multiply(R).multiply(p.rel);
        } else T.copy(M).multiply(p.local);
        p.im.setMatrixAt(i, T);
        if (p.paint) p.im.setColorAt(i, C);
      }
    } else {
      const K = this.kinds[kind];
      const i = cnt[kind]++;
      if (i >= MAX) return;
      M.makeRotationY(ry);
      M.setPosition(x, y, z);
      K.paint.setMatrixAt(i, M);
      K.paint.setColorAt(i, C);
      K.glass.setMatrixAt(i, M);
      K.dark.setMatrixAt(i, M);
      if (K.lit) K.lit.setMatrixAt(i, M);
      // g'ildiraklar (dumaloq bo'lgani uchun aylanishi ko'rinmaydi — faqat joylashuv)
      for (const az of [S.axF, S.axR])
        for (const s of [-1, 1]) {
          const w = cnt.wheel++;
          if (w >= MAX * 4) continue;
          T.makeScale(0.24, S.wr, S.wr).setPosition(s * (S.W / 2 - 0.14), S.wr, az);
          T.premultiply(M);
          this.tires.setMatrixAt(w, T);
          this.hubs.setMatrixAt(w, T);
        }
    }
    // soya
    if (this.shadow) {
      const si = cnt.shadow++;
      if (si < MAX) {
        T.makeRotationY(ry).scale(V.set(S.W / 1.95, 1, S.L / 4.5)).setPosition(x, y, z);
        this.shadow.setMatrixAt(si, T);
      }
    }
    // faralar (dunyo koordinatalarida)
    const li = cnt.light++;
    if (li >= MAX) return;
    const fx = Math.sin(ry),
      fz = Math.cos(ry);
    const rx = Math.cos(ry),
      rz = -Math.sin(ry);
    const sport = kind === 'sport';
    const hf = sport ? 2.18 : S.L / 2 + 0.01,
      hb = sport ? 2.2 : S.L / 2 + 0.01;
    const hy = sport ? 0.66 : S.clear + S.bodyH * 0.68,
      ty = sport ? 0.78 : S.clear + S.bodyH * 0.74;
    const lx = sport ? 0.62 : S.W / 2 - 0.3;
    for (let s = 0; s < 2; s++) {
      const side = s ? lx : -lx;
      R.makeRotationY(ry);
      R.setPosition(x + fx * hf + rx * side, y + hy, z + fz * hf + rz * side);
      this.head.setMatrixAt(li * 2 + s, R);
      R.setPosition(x - fx * hb + rx * side, y + ty, z - fz * hb + rz * side);
      this.tail.setMatrixAt(li * 2 + s, R);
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

  /** O'yinchi boshqaradigan mashina: { x, z, y, ry, speed, color, kind, spin } yoki null */
  setPlayer(car) {
    this.player = car;
  }

  update(dt) {
    if (!this.ready) return;
    // mashinalar o'yinchi mashinasi va ko'chada yurgan o'yinchi oldida ham to'xtaydi
    const obstacles = [...this.moving];
    if (this.player) obstacles.push({ pos: this.player });
    if (this.pedestrian) obstacles.push({ pos: this.pedestrian, half: 0.5 });
    for (const r of this.remote || []) obstacles.push({ pos: r });
    // oldindagi mashinaga yaqinlashganda sekinlash (uzun avtobus — kattaroq masofa)
    for (const c of this.moving) {
      let free = 1;
      const fx = Math.sin(c.ry),
        fz = Math.cos(c.ry);
      for (const o of obstacles) {
        if (o === c) continue;
        const dx = o.pos.x - c.pos.x,
          dz = o.pos.z - c.pos.z;
        const ahead = dx * fx + dz * fz;
        const gap = c.half + (o.half ?? 2.25) + 1;
        if (ahead <= 0 || ahead > gap + 6.5) continue;
        const lat = Math.abs(dx * fz - dz * fx);
        if (lat < 2.3) free = Math.min(free, (ahead - gap) / 6.5);
      }
      const target = c.target * Math.max(0, free);
      c.speed += (target - c.speed) * Math.min(1, dt * (target < c.speed ? 4 : 1.2));
      c.s += c.speed * dt;
      c.ry = samplePath(c.path, c.s, c.pos);
      c.spin -= (c.speed * dt) / 0.34;
      c.x = c.pos.x;
      c.z = c.pos.z;
    }
    const cnt = (this._cnt = { sport: 0, wheel: 0, shadow: 0, light: 0 });
    for (const k in this.kinds) cnt[k] = 0;
    if (this.player) this._writeCar(this.player);
    // do'stlarning mashinalari (real vaqtda)
    for (const p of this.remote || []) this._writeCar(p);
    for (const c of this.moving) this._writeCar(c);
    if (this._rebuildStatic) {
      this._static = [];
      for (const [key, list] of this.parked)
        for (const p of list) if (!p.garage || this.garageVisible.has(key)) this._static.push(p);
      this._rebuildStatic = false;
    }
    for (const p of this._static) {
      if (cnt.light >= MAX) break;
      this._writeCar(p);
    }
    const flush = (im, n) => {
      im.count = Math.min(n, im.instanceMatrix.count);
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    };
    for (const p of this.parts || []) flush(p.im, cnt.sport);
    for (const k in this.kinds) {
      const K = this.kinds[k];
      for (const im of [K.paint, K.glass, K.dark, K.lit]) if (im) flush(im, cnt[k]);
    }
    flush(this.tires, cnt.wheel);
    flush(this.hubs, cnt.wheel);
    if (this.shadow) flush(this.shadow, cnt.shadow);
    flush(this.head, cnt.light * 2);
    flush(this.tail, cnt.light * 2);
  }
}
