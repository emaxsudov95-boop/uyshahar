// Shaharni "paketlash": bir xil materialli yuzlab mesh (yo'l, devor, tom, rom …) bitta chizish buyrug'iga yig'iladi.
// Har kadrda faqat ekranga tushadigan va shu masofada ko'rinadigan bo'laklar chiziladi (WEBGL_multi_draw).
// Geometriya oldindan dunyo koordinatasiga o'tkaziladi, shuning uchun hamma bo'lakning matritsasi bir xil (birlik).
import * as THREE from 'three';
import { twin } from './materials.js';

// Hamma bo'lak birlik matritsada: har nuqta uchun matritsani teksturadan o'qish kerak emas (videokartaga yengil)
THREE.ShaderChunk.batching_pars_vertex = '';
THREE.ShaderChunk.batching_vertex = `#ifdef USE_BATCHING
	const mat4 batchingMatrix = mat4( 1.0 );
#endif`;

const _m = new THREE.Matrix4();
const _f = new THREE.Frustum();
const _eye = new THREE.Vector3(); // chizilayotgan kamera joyi (har render boshida)
const _P = new Float64Array(24);
const cams = new WeakMap();

/** Kamera ko'rish hududining 6 tekisligi (24 son). Kamera o'zgarmagan bo'lsa — tayyori qaytadi */
function planesOf(camera) {
  let c = cams.get(camera);
  if (!c) cams.set(camera, (c = { k: new Float64Array(32), p: new Float64Array(24) }));
  const a = camera.projectionMatrix.elements,
    b = camera.matrixWorldInverse.elements,
    k = c.k;
  let same = true;
  for (let i = 0; i < 16; i++)
    if (k[i] !== a[i] || k[16 + i] !== b[i]) {
      same = false;
      k[i] = a[i];
      k[16 + i] = b[i];
    }
  if (!same) {
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    _f.planes.forEach((q, i) => c.p.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4));
  }
  return c.p;
}

/** Mayda detallar ko'rinish masofasiga ko'paytuvchi (sifatga qarab, world.js) */
export const LOD = { k: 1 };

// ─────────── bir xil teksturali, faqat rangi va yaltiroqligi farq qiladigan materiallar → bitta paket ───────────
const uid = (t) => (t ? t.uuid : 0);
/** Qaysi materiallar birlasha oladi: kalit bir xil bo'lsa — rang har nuqtada saqlanadi (aTint) */
function mixKey(m) {
  const c = m.color;
  if (m.type !== 'MeshStandardMaterial' || m.emissive.getHex() || m.emissiveMap || m.alphaMap || m.vertexColors || m.userData.nightMax || Math.max(c.r, c.g, c.b) > 1) return m.uuid;
  const own = Object.hasOwn(m, 'onBeforeCompile') ? (Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : m.uuid) : '';
  return ['mix', own, uid(m.map), uid(m.bumpMap), uid(m.normalMap), uid(m.roughnessMap), uid(m.metalnessMap), m.bumpScale, m.normalScale.x, m.side, m.alphaTest, m.polygonOffset && m.polygonOffsetFactor + ':' + m.polygonOffsetUnits, m.flatShading].join('|');
}

function mixMaterial(m) {
  const c = m.clone();
  c.userData = { ...m.userData };
  c.name = 'mix:' + m.name;
  c.color.setRGB(1, 1, 1);
  c.roughness = c.metalness = 1;
  const own = Object.hasOwn(m, 'onBeforeCompile') ? m.onBeforeCompile : null;
  const key = own && Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
  c.onBeforeCompile = (sh, r) => {
    own?.(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTint;\nflat varying vec4 vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying vec4 vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint.rgb;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat tPack = floor( vTint.a * 65535.0 + 0.5 );\nroughnessFactor *= floor( tPack / 256.0 ) / 255.0;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= mod( tPack, 256.0 ) / 255.0;');
  };
  c.customProgramCacheKey = () => 'mix|' + key;
  return c;
}

function tint(geo, m) {
  const n = geo.attributes.position.count,
    a = new Uint16Array(n * 4),
    q = (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535);
  const v = [q(m.color.r), q(m.color.g), q(m.color.b), Math.round(m.roughness * 255) * 256 + Math.round(m.metalness * 255)];
  for (let i = 0; i < a.length; i++) a[i] = v[i & 3];
  geo.setAttribute('aTint', new THREE.BufferAttribute(a, 4, true));
}

class Batch extends THREE.BatchedMesh {
  constructor(list, material) {
    const verts = list.reduce((s, q) => s + q.geo.attributes.position.count, 0);
    super(list.length, verts, 0, material);
    const n = list.length;
    this.name = 'batch:' + material.name;
    this.perObjectFrustumCulled = this.sortObjects = false;
    this.matrixAutoUpdate = false;
    this.S = new Float32Array(n * 4); // markaz va radius
    this.F = new Float32Array(n); // ko'rinish masofasi
    this.on = new Uint8Array(n).fill(1);
    this.hint = 0;
    this.A = new Int32Array(n);
    this.N = new Int32Array(n);
    let at = 0;
    list.forEach((q, i) => {
      const s = q.geo.boundingSphere;
      this.S.set([s.center.x, s.center.y, s.center.z, s.radius], i * 4);
      this.F[i] = q.far;
      this.A[i] = at;
      at += this.N[i] = q.geo.attributes.position.count;
      this.addInstance(this.addGeometry(q.geo));
    });
    this.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.boundingBox = new THREE.Box3();
    this._indirectTexture.needsUpdate = true; // hammasi 0 — birlik matritsa; boshqa yangilanmaydi
    this._multiDrawBytesPerElement = 1;
  }

  /** i-bo'lak shu masofada va shu tekisliklar ichida ko'rinadimi */
  _sees(i, P, k) {
    const { S, F } = this,
      j = i * 4,
      x = S[j],
      y = S[j + 1],
      z = S[j + 2],
      r = S[j + 3];
    if (F[i] < 1e6) {
      const d = F[i] * k + r;
      if ((x - _eye.x) * (x - _eye.x) + (y - _eye.y) * (y - _eye.y) + (z - _eye.z) * (z - _eye.z) > d * d) return false;
    }
    for (let q = 0; q < 24; q += 4) if (P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3] < -r) return false;
    return true;
  }

  /** three.js so'raydi: umuman chizish kerakmi. Hech bir bo'lagi ko'rinmasa — paket butunlay tashlab ketiladi */
  intersectsFrustum(f) {
    for (let i = 0; i < 6; i++) {
      const q = f.planes[i];
      _P[i * 4] = q.normal.x;
      _P[i * 4 + 1] = q.normal.y;
      _P[i * 4 + 2] = q.normal.z;
      _P[i * 4 + 3] = q.constant;
    }
    const { on } = this;
    const h = this.hint; // o'tgan safar ko'ringan bo'lak — ko'pincha hozir ham ko'rinadi
    if (on[h] && this._sees(h, _P, LOD.k)) return true;
    for (let i = 0; i < on.length; i++)
      if (on[i] && this._sees(i, _P, LOD.k)) {
        this.hint = i;
        return true;
      }
    return false;
  }

  _fill(camera, k) {
    const P = planesOf(camera),
      { on, A, N } = this,
      st = this._multiDrawStarts,
      ct = this._multiDrawCounts;
    let m = 0,
      end = -1;
    for (let i = 0; i < on.length; i++) {
      if (!on[i] || !this._sees(i, P, k)) continue;
      if (A[i] === end) ct[m - 1] += N[i]; // yonma-yon bo'laklar bitta qilib chiziladi
      else {
        st[m] = A[i];
        ct[m++] = N[i];
      }
      end = A[i] + N[i];
    }
    this._multiDrawCount = m;
  }

  onBeforeRender(renderer, scene, camera) {
    this._fill(camera, LOD.k);
  }
  onBeforeShadow(renderer, object, camera, shadowCamera) {
    this._fill(shadowCamera, LOD.k * 0.6); // mayda narsaning soyasi yaqindagina ko'zga tashlanadi
  }
}
export class StaticBatch {
  constructor(scene) {
    this.scene = scene;
    scene.onBeforeRender = (renderer, s, camera) => _eye.setFromMatrixPosition(camera.matrixWorld);
    this.queue = [];
    this.mixes = new Map();
    this.owners = new Map(); // kalit (masalan, uchastka) → [{ batch, i }]
  }

  /** Builder yasagan qo'zg'almas mesh'larni yig'ish. deep — ichki guruhlardan ham; skip — qo'zg'aladigan qismlar */
  take(root, { key = '', deep = false, skip = null } = {}) {
    if (!root) return this;
    root.updateMatrixWorld(true);
    const walk = (o, top) => {
      for (const c of o.children) {
        if (skip?.includes(c) || !c.visible) continue;
        if (c.isMesh && c.userData.b && !c.material.transparent && !c.renderOrder) this.queue.push({ mesh: c, key });
        else if (deep && !c.isMesh) walk(c, false);
      }
    };
    walk(root, true);
    return this;
  }

  /** Yig'ilganlarni materiallar bo'yicha paketlarga aylantirish (min — shundan kam bo'lsa, oddiy mesh'ligicha qoladi) */
  build(min = 3) {
    const groups = new Map();
    for (const q of this.queue) {
      const k = `${mixKey(q.mesh.material)}|${+q.mesh.castShadow}|${+q.mesh.receiveShadow}`;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = []));
      g.push(q);
    }
    this.queue = [];
    for (const list of groups.values()) {
      if (list.length < min) continue;
      const src = list[0].mesh;
      const mix = list.some((q) => q.mesh.material !== src.material);
      for (const q of list) {
        const geo = q.mesh.geometry;
        geo.applyMatrix4(q.mesh.matrixWorld);
        geo.computeBoundingSphere();
        if (mix) tint(geo, q.mesh.material);
        q.geo = geo;
        q.far = q.mesh.userData.far ?? 1e9;
        const c = geo.boundingSphere.center;
        q.cell = Math.round(c.x / 80) * 4096 + Math.round(c.z / 80);
      }
      list.sort((a, b) => a.cell - b.cell); // qo'shni bo'laklar buferda ham yonma-yon turadi
      const batch = new Batch(list, mix ? this._mix(src.material) : twin(src.material, 'batch'));
      batch.castShadow = src.castShadow;
      batch.receiveShadow = src.receiveShadow;
      this.scene.add(batch);
      list.forEach((q, i) => {
        q.mesh.removeFromParent();
        q.geo.dispose();
        if (!q.key) return;
        let o = this.owners.get(q.key);
        if (!o) this.owners.set(q.key, (o = []));
        o.push({ batch, i });
      });
    }
    return this;
  }

  _mix(m) {
    const k = mixKey(m);
    let c = this.mixes.get(k);
    if (!c) this.mixes.set(k, (c = mixMaterial(m)));
    return c;
  }

  /** Uyning ichiga kirilganda tashqi ko'rinishini yashirish / qaytarish */
  setVisible(key, on) {
    for (const q of this.owners.get(key) || []) q.batch.on[q.i] = on ? 1 : 0;
  }

  /** Uy buzildi yoki qayta qurildi: eski bo'laklari endi chizilmaydi */
  drop(key) {
    const L = this.owners.get(key);
    if (!L) return;
    this.setVisible(key, false);
    this.owners.delete(key);
    for (const b of new Set(L.map((q) => q.batch)))
      if (!b.on.includes(1)) {
        this.scene.remove(b);
        b.dispose();
      }
  }
}
