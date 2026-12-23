// Avtomobillar: yo'llarda harakatlanadigan va hovli/garajlarda turgan mashinalar.
// Har xil turlar: sport (GLB modeli), sedan, hetchbek, SUV, taksi, furgon, pikap va shahar avtobusi.
// Barcha mashinalar InstancedMesh orqali chiziladi (har bir tur va detal uchun bitta draw call).
import * as THREE from 'three';
import { SPECS, buildKind, lightSpots, wheelGeometries } from './carModels.js';
import { buildCar, plateTexture, wheelRim } from './carBody.js';
import { loadGLTF, loadTexture, MODELS } from './assets.js';
import { BRIDGE, VILLAGE_ROADS_X, VILLAGE_ROADS_Z, bridgeX, carLoops, groundY, LANES, ROADS_X, ROADS_Z, ROAD_W, WEST_X, trailPoints } from './layout.js';
import { flushInstances } from './view.js';
import { LIGHTS } from './city.js';
import { disposeBody } from './carCrash.js';

const CROSS_X = [...ROADS_X, ...WEST_X]; // svetoforli chorrahalar (x)
const STOP_AT = ROAD_W / 2 + 5.4; // to'xtash chizig'i (zebradan oldin) chorraha markazidan shuncha uzoqda

/** Svetofor oldida qancha joy bor (old bamper → to'xtash chizig'i), to'xtash shart bo'lmasa — Infinity */
function lightGap(c, fx, fz) {
  const ew = Math.abs(fx) > Math.abs(fz);
  if (Math.abs(ew ? fx : fz) < 0.92) return Infinity; // burilish ichida
  const s = LIGHTS[ew ? 'ew' : 'ns'];
  if (s === 'g') return Infinity;
  const along = ew ? c.pos.x : c.pos.z,
    dir = Math.sign(ew ? fx : fz);
  let best = Infinity;
  for (const r of ew ? CROSS_X : ROADS_Z) {
    const d = (r - along) * dir;
    if (d > 0 && d < best) best = d;
  }
  const gap = best - STOP_AT - c.half;
  // sariqda: juda yaqin bo'lsa — o'tib ketadi; qizilda: chiziqdan o'tmagan bo'lsa — to'xtaydi
  if (gap < (s === 'y' ? 7 : -0.6) || gap > 40) return Infinity;
  return gap;
}
import { mat, nightGlow } from './materials.js';

// Haqiqiy ko'chalardagidek ranglar: oq, qora, kumush ko'p, ba'zan yorqin ranglar
const PAINTS = [
  0xf2f2f0, 0x14161a, 0xb9bdc2, 0x8a1c1c, 0x2b3f5c, 0x5a5f66, 0xe8e4dc, 0x1d2b3a, 0x1f4fa8, 0xb83a1e, 0x3c4a3a, 0xc9b79c,
  0xd98a1c, 0x2f6b4f, 0x6b2c5f, 0x0f5a6e, 0x7a7f86, 0x4a2e22, 0xe0d2b0, 0x9a1f3a,
];
const FIXED = { taxi: [0xf2c230], bus: [0xd23a2a, 0x2c6fb7, 0xf2f2f0, 0x2f8a55] };
// yo'lda yuradigan mashinalar ketma-ketligi (har xil bo'lsin)
const ROAD_MIX = ['sedan', 'suv', 'hatch', 'taxi', 'sport', 'coupe', 'van', 'pickup', 'sedan', 'van', 'suv', 'hatch', 'coupe', 'sedan', 'taxi', 'pickup', 'sport', 'suv', 'van', 'hatch']; // avtobuslar alohida — bekatma-bekat yuradi (bus.js)
// hovlilarda turadiganlar (avtobus va taksisiz)
const PARK_MIX = ['sedan', 'suv', 'sport', 'coupe', 'hatch', 'pickup', 'suv', 'sedan', 'van', 'coupe', 'hatch'];
const MAX = 320; // (turargohlardagi mashinalar ham shu hisobda)
const SPORT_LOD = 46; // m: shundan uzoqda sport mashina yengil modelda
const SPORT_IN = 15; // m: shundan uzoqda salon va mayda detallari chizilmaydi (oyna orqali ko'rinmaydi)
const KEEP = 36; // m: kamera orqasidagi yaqin mashinalar ham qoladi — soyasi ekranga tushishi mumkin
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0); // alohida kuzovi bor mashinaning instancing nusxasi ko'rinmaydi

/** Silliq ko'p burchakli yo'l: yopiq chiziq bo'ylab (har nuqtada y — yer sathi), burchaklari R radiusda yumaloqlangan */
function polyPath(pts, { R = 6, n = 2, mix = null, noLights = true, roll: withRoll = false, speedMul = 1 } = {}) {
  const out = [];
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const p = pts[i],
      prev = pts[(i - 1 + N) % N],
      next = pts[(i + 1) % N];
    const l1 = Math.hypot(p[0] - prev[0], p[1] - prev[1]),
      l2 = Math.hypot(next[0] - p[0], next[1] - p[1]);
    const d1x = (p[0] - prev[0]) / (l1 || 1),
      d1z = (p[1] - prev[1]) / (l1 || 1);
    const d2x = (next[0] - p[0]) / (l2 || 1),
      d2z = (next[1] - p[1]) / (l2 || 1);
    const turn = Math.abs(d1x * d2z - d1z * d2x);
    if (turn < 0.05) {
      out.push([p[0], p[1]]);
      continue;
    }
    const r = Math.min(R, l1 / 2, l2 / 2);
    const ax = p[0] - d1x * r,
      az = p[1] - d1z * r,
      bx = p[0] + d2x * r,
      bz = p[1] + d2z * r;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      out.push([ax * (1 - t) * (1 - t) + p[0] * 2 * t * (1 - t) + bx * t * t, az * (1 - t) * (1 - t) + p[1] * 2 * t * (1 - t) + bz * t * t]);
    }
  }
  // uzun to'g'ri qismlarni bo'lib chiqamiz (ko'prik va tepaliklarda balandlik silliq o'zgarsin)
  const dense = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[i],
      b = out[(i + 1) % out.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.max(1, Math.ceil(L / 3));
    for (let j = 0; j < k; j++) dense.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  const P = dense.map(([x, z]) => new THREE.Vector3(x, groundY(x, z) + 0.02, z));
  const samples = [];
  let total = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length];
    const len = a.distanceTo(b);
    const hl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    let roll = 0;
    if (withRoll) {
      // yon tomondagi qiyalik (mashina kuzovi yonboshlab turadi)
      const lx = -(b.z - a.z) / hl,
        lz = (b.x - a.x) / hl;
      roll = -Math.atan2(groundY(a.x + lx * 0.8, a.z + lz * 0.8) - groundY(a.x - lx * 0.8, a.z - lz * 0.8), 1.6);
    }
    samples.push({ a, b, s: total, len, pitch: -Math.atan2(b.y - a.y, hl), roll });
    total += len;
  }
  return { samples, total, n, mix, noLights, tilt: true, speedMul };
}

/** O'ng tomondan yurish uchun yo'l markazidan off m o'ngga surilgan chiziq (yopiq) */
function offsetRight(pts, off) {
  const N = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + N) % N],
      b = pts[(i + 1) % N];
    let d1x = p[0] - a[0],
      d1z = p[1] - a[1],
      d2x = b[0] - p[0],
      d2z = b[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1,
      l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1;
    d1z /= l1;
    d2x /= l2;
    d2z /= l2;
    // o'ng tomon (mashina lokal −x): yo'nalish (dx, dz) uchun dunyoda (−dz, dx)
    const n1x = -d1z,
      n1z = d1x,
      n2x = -d2z,
      n2z = d2x;
    let nx = n1x + n2x,
      nz = n1z + n2z;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl;
    nz /= nl;
    const miter = Math.min(2.5, 1 / Math.max(0.3, nx * n1x + nz * n1z));
    return [p[0] + nx * off * miter, p[1] + nz * off * miter];
  });
}

export function loopPath(L) {
  // O'ng tomonlama harakat: soat yo'nalishida (ekranda) — yo'l markazidan ichkariga, aksincha — tashqariga;
  // lane — har yo'nalishdagi 2 qatordan qaysi biri (0 — o'rtaga yaqin, 1 — chekkadagi)
  const lane = LANES[L.lane || 0];
  const off = L.cw ? lane : -lane;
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
  const R = 7;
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
  return { samples, total, n: L.n };
}

export function samplePath(path, s, outPos, car = null) {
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
  if (car && path.tilt) {
    // ko'prik va tepaliklarda kuzov qiyaligi (keyingi bo'lak bilan silliq)
    const nx = path.samples[(lo + 1) % path.samples.length];
    car.pitch = seg.pitch + (nx.pitch - seg.pitch) * t;
    car.roll = seg.roll + (nx.roll - seg.roll) * t;
  }
  return Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
}

/** Qishloq va ko'prik marshrutlari: shahar ↔ ko'prik ↔ qishloq, qishloq ichidagi halqalar va offroad yo'l */
function countryPaths() {
  const B = BRIDGE;
  const VX = VILLAGE_ROADS_X,
    VZ = VILLAGE_ROADS_Z;
  const zs = ROADS_Z[ROADS_Z.length - 1];
  const paths = [];
  // 1) shahardan ko'prik orqali qishloqqa va qaytib (har ikki tomonda o'z qatori)
  const stick = [[ROADS_X[0], zs], [B.x, zs], [B.x, B.z1]];
  for (let z = B.z1 + 6; z < B.z2 - 3; z += 6) stick.push([bridgeX(z), z]);
  stick.push([B.x, B.z2], [B.x, VZ[0]]);
  const village = [[VX[0], VZ[0]], [VX[0], VZ[VZ.length - 1]], [VX[VX.length - 1], VZ[VZ.length - 1]]];
  const city = [[ROADS_X[1], zs], [ROADS_X[1], ROADS_Z[ROADS_Z.length - 2]], [ROADS_X[0], ROADS_Z[ROADS_Z.length - 2]]];
  const route = [...stick, ...village, ...[...stick].reverse(), ...city];
  paths.push(polyPath(offsetRight(route, 2.2), { R: 7, n: 10, mix: ['sedan', 'suv', 'pickup', 'hatch', 'van', 'taxi', 'coupe', 'suv', 'pickup', 'van'], speedMul: 1 }));
  // 2) qishloq ichidagi halqalar (tor tuproq yo'llar — sekinroq)
  const rects = [
    [VX[0], VZ[0], VX[3], VZ[2], 3],
    [VX[2], VZ[2], VX[5], VZ[4], 3],
    [VX[1], VZ[1], VX[4], VZ[3], 2],
  ];
  for (const [x1, z1, x2, z2, n] of rects)
    for (const cw of [true, false]) {
      let pts = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]];
      if (!cw) pts = pts.reverse();
      paths.push(polyPath(offsetRight(pts, 2.0), { R: 5, n, mix: ['pickup', 'hatch', 'suv', 'sedan', 'van', 'pickup'], speedMul: 0.72 }));
    }
  // 3) offroad yo'l: tepaliklar va botqoqlar orqali (yo'ltanlamaslar va pikaplar)
  const trail = trailPoints(5);
  for (const dir of [1, -1]) {
    const pts = dir > 0 ? trail : [...trail].reverse();
    paths.push(polyPath(offsetRight(pts, 1.6), { R: 3, n: 3, mix: ['suv', 'pickup', 'suv'], speedMul: 0.62, roll: true }));
  }
  return paths;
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
    this.paths = [...carLoops().map(loopPath), ...countryPaths()];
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
    // metall bo'yoq (lak qatlami bilan), tonirovka oynalar, xrom, qora plastik, raqam taxtasi
    // tez rejimda (telefon) lak qatlamisiz oddiy material — piksel shaderi ancha yengil
    const paintP = this.low
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.28 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.62, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 });
    const glassP = this.low
      ? new THREE.MeshStandardMaterial({ color: 0x0b1015, metalness: 0.3, roughness: 0.05 })
      : new THREE.MeshPhysicalMaterial({ color: 0x0b1015, metalness: 0.2, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0 });
    const darkP = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.55, metalness: 0.15 });
    const chromeP = new THREE.MeshStandardMaterial({ color: 0xe6e8ea, metalness: 1, roughness: 0.14 });
    const plateP = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.45 });
    const busPlate = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.45 });
    this.kinds = {};
    for (const [k, S] of Object.entries(SPECS)) {
      if (k === 'sport') continue;
      const bus = !!S.bus;
      // yaqinda — batafsil egri kuzov, uzoqda — o'sha shaklning yengil nusxasi (carBody.js)
      const g = bus ? buildKind(S) : buildCar(k, S, !!this.low);
      const f = bus || this.low ? g : buildCar(k, S, true);
      const light = (q) => ({ head: q.head ? this._inst(q.head, mat('carLight')) : null, tail: q.tail ? this._inst(q.tail, mat('carTail')) : null });
      const K = {
        S,
        L: lightSpots(S),
        paint: this._inst(g.paint, paintP, MAX, true),
        glass: this._inst(g.glass, glassP),
        dark: this._inst(g.dark, darkP),
        chrome: g.chrome ? this._inst(g.chrome, chromeP) : null,
        plate: this._inst(g.plate, bus ? busPlate : plateP),
        lit: g.lit ? this._inst(g.lit, mat('carLight')) : null,
        ...light(g),
        // uzoqdagilar: soyasiz, xrom va raqamsiz
        far: { paint: this._inst(f.paint, paintP, MAX, true), glass: this._inst(f.glass, glassP), dark: this._inst(f.dark, darkP), ...light(f) },
      };
      K.paint.castShadow = K.glass.castShadow = true;
      this.kinds[k] = K;
    }
    // g'ildiraklar (barcha protsedural turlar uchun umumiy): yumaloq shina + 5 parrakli alyuminiy disk
    const wg = wheelGeometries(!!this.low);
    this.tires = this._inst(wg.tire, new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.88 }), MAX * 4);
    this.hubs = this._inst(this.low ? wg.rim : wheelRim(), new THREE.MeshStandardMaterial({ color: 0xc4c8cd, metalness: 1, roughness: 0.26 }), MAX * 4);

    // uzoqdagi g'ildirak: 48 uchburchakli silindr (disk o'rtasi ochroq)
    const fw = new THREE.CylinderGeometry(1, 1, 1, 12).toNonIndexed();
    fw.rotateZ(Math.PI / 2);
    const fp = fw.attributes.position,
      fc = new Float32Array(fp.count * 3);
    for (let i = 0; i < fp.count; i++) fc.fill(Math.hypot(fp.getY(i), fp.getZ(i)) < 0.5 ? 0.62 : 0.012, i * 3, i * 3 + 3);
    fw.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    this.wheelsFar = this._inst(fw, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 }), MAX * 4);

    // faralar va stop-chiroqlar (kuzovdan biroz chiqib turadi)
    const lights = new THREE.BoxGeometry(0.36, 0.09, 0.16);
    this.head = this._inst(lights, mat('carLight'), MAX * 2);
    this.tail = this._inst(lights, mat('carTail'), MAX * 2);

    // ── sport mashina (GLB modeli) ──
    try {
      const gltf = await loadGLTF(MODELS.car, { tries: 2 }); // boshqa mashinalarni uzoq kuttirmasin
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
      const n = path.n || 2;
      for (let k = 0; k < n; k++) {
        const kind = this._kind(path.mix ? path.mix[k % path.mix.length] : ROAD_MIX[ci % ROAD_MIX.length]);
        const S = SPECS[kind];
        this.moving.push({
          path,
          s: (path.total / n) * k + pi * 13,
          speed: 0,
          target: (9.5 + ((ci * 37) % 8)) * (S.speed || 1) * (path.speedMul || 1), // har mashina o'z tezligida (sport tez, avtobus sekin)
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
    // modelning o'z chiroqlari yonadi (ustiga qo'yilgan qutichalar emas)
    const red = nightGlow(new THREE.MeshStandardMaterial({ color: 0x8c0d0a, emissive: 0xff0030, emissiveIntensity: 0, roughness: 0.18 }), 2.2);
    const replace = (o) => {
      const n = o.name;
      if (/^lights?_red/i.test(n)) return red;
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
      const inner = /Interior|Leather|Carpet|Carbon|metal_gray|Projector|Turn_Signal|Ferrari|DodgerBlue/i.test(m.name || ''); // faqat yaqindan ko'rinadi
      const part = { im: this._inst(o.geometry, m, MAX, m === paint), paint: m === paint, inner };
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
    // ezilgan/loyli kuzov — alohida mesh (instancing'da faqat g'ildiraklar, chiroqlar va soya qoladi)
    const body = car.body;
    if (body) kind = body.kind;
    // sport mashina modeli juda batafsil (~300 ming uchburchak) — uzoqdagilari yengil kupe sifatida chiziladi
    const cam = this._cam;
    const mine = car === this.player;
    const dist = cam ? Math.hypot(x - cam.x, z - cam.z, y - cam.y) : 0;
    // ekranga tushmaydigan va juda uzoqdagi mashinalar chizilmaydi
    if (!mine && cam) {
      if (this.cullR && dist > this.cullR) return;
      if (dist > KEEP && this.view && !this.view.sees(x, y + 1, z, 7 + dist * 0.04)) return;
    }
    if (!body && kind === 'sport' && !mine && dist > SPORT_LOD) kind = 'coupe';
    const nearCar = mine || !!body || dist < (this.nearR || 80);
    const cnt = this._cnt;
    const M = this._m || (this._m = new THREE.Matrix4());
    const T = this._t || (this._t = new THREE.Matrix4());
    const R = this._r || (this._r = new THREE.Matrix4());
    const C = (this._c || (this._c = new THREE.Color())).setHex(color);
    const V = this._v || (this._v = new THREE.Vector3());
    const E = this._e || (this._e = new THREE.Euler());
    const F = this._f || (this._f = new THREE.Matrix4());
    const S = SPECS[kind] || SPECS.sedan;
    // mashina "ramkasi": burilish + qiyalik (ko'prik, tepaliklar) + joy
    F.makeRotationFromEuler(E.set(car.pitch || 0, ry, car.roll || 0, 'YXZ'));
    F.setPosition(x, y, z);
    if (body) {
      body.group.matrix.copy(F);
      body.group.matrixWorldNeedsUpdate = true;
      body.group.visible = true;
      body.seen = this._frame;
    }
    if (kind === 'sport') {
      const i = cnt.sport++;
      if (i >= MAX) return;
      const full = mine || dist < SPORT_IN;
      const ii = full ? cnt.sportIn++ : 0;
      M.copy(F).multiply(R.makeRotationY(this.forwardOffset));
      M.scale(V.set(this.scale, this.scale, this.scale));
      for (const p of this.parts) {
        if (p.inner && !full) continue;
        if (p.wheelLocal) {
          R.makeRotationX(car.spin || 0);
          T.copy(M).multiply(p.wheelLocal).multiply(R).multiply(p.rel);
        } else if (body) T.copy(ZERO);
        else T.copy(M).multiply(p.local);
        p.im.setMatrixAt(p.inner ? ii : i, T);
        if (p.paint) p.im.setColorAt(i, C);
      }
    } else {
      const K = nearCar ? this.kinds[kind] : this.kinds[kind].far;
      const i = nearCar ? cnt[kind]++ : cnt.far[kind]++;
      if (i >= MAX) return;
      M.copy(F);
      const B = body || car.detailed ? ZERO : M; // yaqindagi avtobusning batafsil modeli alohida chiziladi
      K.paint.setMatrixAt(i, B);
      K.paint.setColorAt(i, C);
      K.glass.setMatrixAt(i, B);
      K.dark.setMatrixAt(i, B);
      if (K.plate) K.plate.setMatrixAt(i, B);
      if (K.chrome) K.chrome.setMatrixAt(i, B);
      if (K.lit) K.lit.setMatrixAt(i, B);
      // singan faralar va stop-chiroqlar yonmaydi
      if (K.head) K.head.setMatrixAt(i, body?.headBroken ? ZERO : M);
      if (K.tail) K.tail.setMatrixAt(i, body?.tailBroken ? ZERO : M);
      // g'ildiraklar: disklar yurganda aylanadi (spin — sport modeli bilan bir xil hisob)
      const roll = (-(car.spin || 0) * 0.34) / S.wr;
      for (const az of [S.axF, S.axR])
        for (const s of [-1, 1]) {
          const fine = mine || dist < (this.low ? 22 : 42);
          const w = fine ? cnt.wheel++ : cnt.wheelFar++;
          if (w >= MAX * 4) continue;
          T.makeRotationX(roll).scale(V.set(0.25, S.wr, S.wr)).setPosition(s * (S.W / 2 - 0.15), S.wr, az);
          T.premultiply(M);
          if (!fine) {
            this.wheelsFar.setMatrixAt(w, T);
            continue;
          }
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
    // faralar (dunyo koordinatalarida) — sport modeli va avtobus uchun; qolganlarining chiroqlari kuzov shaklida (yuqorida)
    cnt.light++;
    const sport = kind === 'sport';
    if (!sport && this.kinds[kind].tail) return;
    const li = cnt.box++;
    if (li >= MAX) return;
    const LS = sport ? null : this.kinds[kind].L;
    const hf = sport ? 1.97 : LS.hz,
      hb = sport ? 2.2 : -LS.tz;
    const hy = sport ? 0.655 : LS.hy,
      ty = sport ? 0.78 : LS.ty;
    const lx = sport ? 0.7 : LS.x;
    for (let s = 0; s < 2; s++) {
      const side = s ? lx : -lx;
      // singan faralar/stop-chiroqlar yonmaydi
      if (body?.headBroken) this.head.setMatrixAt(li * 2 + s, ZERO);
      else {
        R.copy(F).setPosition(V.set(side, hy, hf).applyMatrix4(F));
        if (sport) R.scale(V.set(0.5, 0.42, 1)); // linza ichidagi LED
        this.head.setMatrixAt(li * 2 + s, R);
      }
      if (body?.tailBroken || sport) this.tail.setMatrixAt(li * 2 + s, ZERO);
      else {
        R.copy(F).setPosition(V.set(side, ty, -hb).applyMatrix4(F));
        this.tail.setMatrixAt(li * 2 + s, R);
      }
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

  /** Yonidan o'tayotgan (yoki to'xtagan) mashina — GTA'dagidek tortib olish uchun. Avtobuslar olinmaydi */
  nearestMoving(x, z, maxDist = 3.4) {
    let best = null,
      bd = maxDist;
    for (const c of this.moving) {
      if (c.kind === 'bus' || c.hold !== undefined || c.speed > 7) continue;
      // mashina o'rtasidan emas, eng yaqin yon tomonidan o'lchanadi
      const fx = Math.sin(c.ry),
        fz = Math.cos(c.ry);
      const dx = x - c.pos.x,
        dz = z - c.pos.z;
      const along = THREE.MathUtils.clamp(dx * fx + dz * fz, -c.half, c.half);
      const d = Math.hypot(dx - fx * along, dz - fz * along);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  /** Mashinani oqimdan olish (o'yinchi tortib oldi); 50 soniyadan keyin yo'lning boshqa joyida yangisi chiqadi */
  stealMoving(c) {
    const i = this.moving.indexOf(c);
    if (i < 0) return null;
    this.moving.splice(i, 1);
    (this._respawn ||= []).push({ c, t: 50 });
    return { x: c.pos.x, z: c.pos.z, y: c.pos.y, ry: c.ry, pitch: c.pitch || 0, roll: c.roll || 0, kind: c.kind, color: c.color };
  }

  _respawnCars(dt) {
    if (!this._respawn?.length) return;
    for (const r of this._respawn) r.t -= dt;
    const ready = this._respawn.filter((r) => r.t <= 0);
    if (!ready.length) return;
    this._respawn = this._respawn.filter((r) => r.t > 0);
    for (const { c } of ready) {
      c.s += c.path.total * 0.5;
      c.speed = 0;
      c.stun = 0;
      c.kx = c.kz = c.kr = 0;
      this.moving.push(c);
    }
  }

  /** O'yinchi boshqaradigan mashina: { x, z, y, ry, speed, color, kind, spin } yoki null */
  setPlayer(car) {
    this.player = car;
  }

  update(dt, cam) {
    if (!this.ready) return;
    this._cam = cam;
    this._respawnCars(dt);
    // mashinalar o'yinchi mashinasi va ko'chada yurgan o'yinchi oldida ham to'xtaydi
    const obstacles = [...this.moving];
    if (this.player) obstacles.push({ pos: this.player });
    if (this.pedestrian) obstacles.push({ pos: this.pedestrian, half: 0.5, lat: 1.6 }); // trotuar chetida turgan odam yo'lni to'smaydi
    for (const r of this.remote || []) obstacles.push({ pos: r });
    // oldindagi mashinaga yaqinlashganda sekinlash (uzun avtobus — kattaroq masofa)
    for (const c of this.moving) {
      let free = 1;
      let byPlayer = false; // yo'lni o'yinchi to'sib turibdimi (ovoz: signal chalish uchun)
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
        if (lat < (o.lat || 2.3)) {
          const f = (ahead - gap) / 6.5;
          free = Math.min(free, f);
          if (f < 0.1 && (o.pos === this.player || o.pos === this.pedestrian)) byPlayer = true;
        }
      }
      // qizil/sariq chiroqda to'xtash chizig'i oldida sekinlab to'xtaydi
      const lg = c.path.noLights ? Infinity : lightGap(c, fx, fz);
      if (lg < Infinity) free = Math.min(free, Math.max(0, lg - 0.3) / 14);
      c.wait = byPlayer && c.speed < 0.6 ? (c.wait || 0) + dt : Math.min(0, (c.wait || 0) + dt);
      // urilgan mashina bir necha soniya to'xtab turadi
      if (c.stun > 0) {
        c.stun -= dt;
        free = 0;
      }
      let target = c.target * Math.max(0, free);
      // avtobus: bekatgacha qolgan masofa (bus.js) — silliq tormozlanadi; yo'lovchilar uchun tezlanish ham yumshoq
      if (c.hold !== undefined) target = Math.min(target, c.hold > 0 ? Math.sqrt(2.4 * c.hold) : 0);
      let dv = (target - c.speed) * Math.min(1, dt * (target < c.speed ? (c.stun > 0 ? 9 : 4) : 1.2));
      if (c.soft && !(c.stun > 0)) dv = THREE.MathUtils.clamp(dv, -4.5 * dt, 1.25 * dt);
      c.speed += dv;
      if (c.soft && c.speed < 0.02 && target === 0) c.speed = 0;
      c.s += c.speed * dt;
      c.ry = samplePath(c.path, c.s, c.pos, c);
      if (c.shift) {
        // bekatda trotuar tomonga (o'ngga) yaqinlashadi
        c.pos.x -= Math.cos(c.ry) * c.shift;
        c.pos.z += Math.sin(c.ry) * c.shift;
        c.ry -= c.shiftA || 0;
      }
      // zarbadan chetga surilgan bo'lsa — yurib ketganda asta o'z qatoriga qaytadi
      if (c.kx || c.kz || c.kr) {
        c.pos.x += c.kx;
        c.pos.z += c.kz;
        c.ry += c.kr;
        if (!(c.stun > 0)) {
          const d = Math.exp(-dt * (0.4 + c.speed * 0.12));
          c.kx *= d;
          c.kz *= d;
          c.kr *= d;
          if (Math.abs(c.kx) + Math.abs(c.kz) + Math.abs(c.kr) < 0.01) c.kx = c.kz = c.kr = 0;
        }
      }
      c.spin -= (c.speed * dt) / 0.34;
      c.x = c.pos.x;
      c.z = c.pos.z;
    }
    const cnt = (this._cnt = { sport: 0, sportIn: 0, wheel: 0, wheelFar: 0, shadow: 0, light: 0, box: 0, far: {} });
    for (const k in this.kinds) cnt[k] = cnt.far[k] = 0;
    this._frame = (this._frame || 0) + 1;
    if (this.player) this._writeCar(this.player);
    // do'stlarning mashinalari (real vaqtda)
    for (const p of this.remote || []) this._writeCar(p);
    for (const p of this.racers || []) this._writeCar(p); // poygadagi raqiblar (missions.js)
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
    const flush = flushInstances;
    for (const p of this.parts || []) flush(p.im, p.inner ? cnt.sportIn : cnt.sport);
    for (const k in this.kinds) {
      const K = this.kinds[k];
      for (const im of [K.paint, K.glass, K.dark, K.chrome, K.plate, K.lit, K.head, K.tail]) if (im) flush(im, cnt[k]);
      for (const im of [K.far.paint, K.far.glass, K.far.dark, K.far.head, K.far.tail]) if (im) flush(im, cnt.far[k]);
    }
    flush(this.tires, cnt.wheel);
    flush(this.hubs, cnt.wheel);
    flush(this.wheelsFar, cnt.wheelFar);
    if (this.shadow) flush(this.shadow, cnt.shadow);
    flush(this.head, cnt.box * 2);
    flush(this.tail, cnt.box * 2);
    this._bodiesGC(dt);
  }

  // ─────────── ezilgan/loyli kuzovlar (o'yinchi mashinasi — alohida mesh) ───────────
  addBody(body) {
    (this._bodies ||= new Set()).add(body);
    body.idle = 0;
    this.group.add(body.group);
  }

  removeBody(body) {
    this._bodies?.delete(body);
    this.group.remove(body.group);
  }

  /** Bu kadrda chizilmagan kuzovlar yashiriladi; uzoq vaqt hech kimga tegishli bo'lmasa — xotiradan o'chiriladi */
  _bodiesGC(dt) {
    if (!this._bodies?.size) return;
    let stale = null;
    for (const b of this._bodies) {
      if (b.seen === this._frame) {
        b.idle = 0;
        continue;
      }
      b.group.visible = false;
      b.idle += dt;
      if (b.idle > 6) (stale ||= []).push(b);
    }
    if (!stale) return;
    const used = new Set();
    if (this.player?.body) used.add(this.player.body);
    if (this.keepBody) used.add(this.keepBody);
    for (const list of this.parked.values()) for (const p of list) if (p.body) used.add(p.body);
    for (const b of stale) {
      if (used.has(b)) {
        b.idle = 0;
        continue;
      }
      disposeBody(this, b);
    }
  }
}
