// Protsedura daraxtlar: tana + shoxlar + yuzlab barg "kartochkalari" (alfa tekstura).
// Har bir tur InstancedMesh orqali chiziladi — yuzlab daraxt bir necha draw call'da.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './materials.js';
import { rng } from './textures.js';

const windUniform = { value: 0 };

function leafMaterial() {
  const m = mat('leaves').clone();
  m.vertexColors = true; // toj ichidagi barglar qorong'iroq (crown)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniform;
    shader.fragmentShader = shader.fragmentShader
      // barg chetidagi qora hoshiya ketadi, uzoqda barglar yo'qolib qolmaydi (kichraygan mip'da shaffoflik kuchaytiriladi)
      .replace('#include <map_fragment>', `
        vec4 lf = texture2D(map, vMapUv);
        lf.rgb /= max(lf.a, 0.08);
        vec2 ldx = dFdx(vMapUv) * 512.0, ldy = dFdy(vMapUv) * 512.0;
        lf.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(ldx, ldx), dot(ldy, ldy))));
        diffuseColor *= lf;`)
      // "kartochka"ning orqa tomoni qop-qora bo'lib qolmasin: normal har doim toj sirtidan tashqariga
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      // barg yaltirashi juda kam (aks holda toj chetlari oqarib, plastmassadek ko'rinadi)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.12;\nmaterial.specularColor *= 0.4;\nmaterial.specularColorBlended *= 0.4;')
      // quyosh barglar orasidan o'tib, ularni ichidan yoritadi
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          vec3 sunD = directionalLights[0].direction;
          float thru = pow(max(dot(-normalize(vViewPosition), sunD), 0.0), 3.0) * 0.22 + max(dot(-normal, sunD), 0.0) * 0.05;
          outgoingLight += diffuseColor.rgb * vec3(1.15, 1.1, 0.55) * directionalLights[0].color * thru;
        #endif
        #include <opaque_fragment>`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float hh = max(position.y - 1.5, 0.0);
        float sw = sin(uTime * 1.4 + ip.x * 0.21 + ip.z * 0.17 + position.y * 0.7) * 0.035 * hh;
        transformed.x += sw;
        transformed.z += sw * 0.6;`
      );
  };
  m.customProgramCacheKey = () => 'leaves-wind3';
  return m;
}

function paint(g, colorAt) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.fill(colorAt(i), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

function crown(r, count, center, radii, size, stretch = 1) {
  const geos = [];
  const depth = []; // har bir barg to'plamining yorug'ligi: ichkarida va pastda — soyada
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1,
      th = r() * Math.PI * 2;
    const rad = 0.45 + Math.pow(r(), 0.6) * 0.55;
    depth.push((0.42 + 0.58 * Math.min(1, Math.max(0, (rad - 0.45) / 0.45))) * (0.8 + 0.2 * (u * 0.5 + 0.5)));
    const s = Math.sqrt(1 - u * u);
    const p = new THREE.Vector3(Math.cos(th) * s * radii.x * rad, u * radii.y * rad, Math.sin(th) * s * radii.z * rad).add(center);
    const sz = size * (0.75 + r() * 0.5);
    const g = new THREE.PlaneGeometry(sz, sz * stretch);
    g.rotateX(r() * Math.PI);
    g.rotateY(r() * Math.PI * 2);
    g.rotateZ((r() - 0.5) * 1.2);
    g.translate(p.x, p.y, p.z);
    geos.push(g);
  }
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  paint(merged, (i) => depth[i >> 2]);
  // Sferik normallar — barglar hajmli va yumshoq yoritiladi
  const pos = merged.attributes.position,
    nor = merged.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(center);
    v.set(v.x / radii.x, v.y / radii.y + 0.35, v.z / radii.z).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  return merged;
}

function trunkGeo(r, h, r0, r1, branches, branchY) {
  const geos = [];
  const t = new THREE.CylinderGeometry(r1, r0, h, 7, 3);
  // tanani biroz egri qilamiz
  const p = t.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h + 0.5;
    p.setX(i, p.getX(i) + Math.sin(y * 3.1) * 0.08);
  }
  t.translate(0, h / 2, 0);
  geos.push(t);
  for (let i = 0; i < branches; i++) {
    const len = 1.2 + r() * 1.3;
    const b = new THREE.CylinderGeometry(r1 * 0.35, r1 * 0.7, len, 5);
    b.translate(0, len / 2, 0);
    b.rotateZ(0.6 + r() * 0.5);
    b.rotateY(r() * Math.PI * 2);
    b.translate(0, branchY + r() * 0.8, 0);
    geos.push(b);
  }
  const g = mergeGeometries(geos.map((x) => x.toNonIndexed()));
  geos.forEach((x) => x.dispose());
  return g;
}

function makeVariant(type) {
  const r = rng(type.length * 977 + 13);
  switch (type) {
    case 'round':
      return { trunk: trunkGeo(r, 3.6, 0.24, 0.13, 4, 2.4), leaves: crown(r, 70, new THREE.Vector3(0, 5.2, 0), new THREE.Vector3(2.9, 2.5, 2.9), 1.9) };
    case 'tall':
      return { trunk: trunkGeo(r, 2.2, 0.17, 0.1, 0, 0), leaves: crown(r, 55, new THREE.Vector3(0, 5.6, 0), new THREE.Vector3(1.25, 4.4, 1.25), 1.4) };
    case 'bush':
      return { trunk: null, leaves: crown(r, 20, new THREE.Vector3(0, 0.75, 0), new THREE.Vector3(1.0, 0.75, 1.0), 1.0) };
    case 'palm': {
      // palma: egilgan tana va osilib turgan barglar
      const segs = [];
      let x = 0,
        y = 0;
      for (let i = 0; i < 8; i++) {
        const c = new THREE.CylinderGeometry(0.17 - i * 0.008, 0.2 - i * 0.008, 1.0, 7);
        c.rotateZ(-0.05 * i);
        c.translate(x, y + 0.5, 0);
        segs.push(c.toNonIndexed());
        x += Math.sin(0.05 * i) * 1.0;
        y += Math.cos(0.05 * i) * 1.0;
      }
      const trunk = mergeGeometries(segs);
      const fronds = [];
      for (let i = 0; i < 11; i++) {
        const f = new THREE.PlaneGeometry(1.1, 4.2, 1, 4);
        const fp = f.attributes.position;
        for (let k = 0; k < fp.count; k++) {
          const yy = fp.getY(k) + 2.1; // 0..4.2
          fp.setY(k, yy);
          fp.setZ(k, -0.12 * yy * yy);
        }
        f.rotateX(-Math.PI / 2 + 0.35);
        f.rotateY((i / 11) * Math.PI * 2 + r() * 0.3);
        f.translate(x, y, 0);
        fronds.push(f);
      }
      const leaves = mergeGeometries(fronds);
      const nor = leaves.attributes.normal;
      for (let k = 0; k < nor.count; k++) nor.setXYZ(k, 0, 1, 0);
      paint(leaves, () => 1);
      return { trunk, leaves };
    }
  }
}

const variants = {};
function variant(type) {
  return variants[type] || (variants[type] = makeVariant(type));
}

export class Trees {
  constructor() {
    this.items = { round: [], tall: [], bush: [], palm: [] };
    this.group = new THREE.Group();
    this.group.name = 'trees';
    this.leafMat = leafMaterial();
    this.r = rng(4242);
  }

  /** set — to'plam nomi (masalan, 'city' yoki 'plot12'), keyin uni alohida tozalash mumkin */
  add(type, x, z, s = 1, y = 0, set = 'city') {
    // tasodifiy qiymatlar joylashuvdan kelib chiqadi — uchastka qayta qurilganda daraxtlar "sakramaydi"
    const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(x * 39.346 + z * 11.135) * 24634.6345) % 1;
    this.items[type].push({ x, y, z, s: s * (0.85 + h * 0.3), ry: h2 * Math.PI * 2, tint: (h + h2) % 1, set });
  }

  clearSet(set) {
    for (const k of Object.keys(this.items)) this.items[k] = this.items[k].filter((it) => it.set !== set);
  }

  build() {
    for (const c of this.group.children) c.dispose?.();
    this.group.clear();
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = new THREE.Vector3(),
      sc = new THREE.Vector3(),
      col = new THREE.Color();
    for (const [type, list] of Object.entries(this.items)) {
      if (!list.length) continue;
      const v = variant(type);
      const leaves = new THREE.InstancedMesh(v.leaves, this.leafMat, list.length);
      leaves.castShadow = true;
      leaves.receiveShadow = true;
      let trunk = null;
      if (v.trunk) {
        trunk = new THREE.InstancedMesh(v.trunk, mat('trunk'), list.length);
        trunk.castShadow = true;
        trunk.receiveShadow = true;
      }
      list.forEach((it, i) => {
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, it.ry);
        m4.compose(p.set(it.x, it.y, it.z), q, sc.set(it.s, it.s * (0.9 + it.tint * 0.25), it.s));
        leaves.setMatrixAt(i, m4);
        trunk?.setMatrixAt(i, m4);
        const hue = type === 'palm' ? 0.2 : 0.17 + it.tint * 0.08;
        col.setHSL(hue, 0.35 + it.tint * 0.2, 0.42 + it.tint * 0.18);
        if (type === 'tall') col.multiplyScalar(0.78);
        leaves.setColorAt(i, col);
      });
      leaves.computeBoundingSphere();
      this.group.add(leaves);
      if (trunk) {
        trunk.computeBoundingSphere();
        this.group.add(trunk);
      }
      // uzoqdagilarni chizmaslik uchun (tez rejim) — to'liq ro'yxat nusxasi
      for (const im of [leaves, trunk]) {
        if (!im) continue;
        im.userData.all = { m: im.instanceMatrix.array.slice(), c: im.instanceColor?.array.slice(), xz: list.map((it) => [it.x, it.z]), n: list.length };
      }
    }
    this._cullAt = null;
    return this.group;
  }

  /** Tez rejim (telefon): faqat kameradan r metr ichidagi daraxtlar chiziladi; r=null — hammasi */
  _cull(cx, cz, r) {
    for (const im of this.group.children) {
      const a = im.userData.all;
      if (!a) continue;
      if (r == null) {
        if (im.count === a.n && !im.userData.culled) continue;
        im.instanceMatrix.array.set(a.m);
        if (a.c) im.instanceColor.array.set(a.c);
        im.count = a.n;
        im.userData.culled = false;
      } else {
        const r2 = r * r;
        const M = im.instanceMatrix.array;
        const C = im.instanceColor?.array;
        let n = 0;
        for (let i = 0; i < a.n; i++) {
          const [x, z] = a.xz[i];
          if ((x - cx) ** 2 + (z - cz) ** 2 > r2) continue;
          if (n !== i) {
            M.set(a.m.subarray(i * 16, i * 16 + 16), n * 16);
            if (C) C.set(a.c.subarray(i * 3, i * 3 + 3), n * 3);
          }
          n++;
        }
        im.count = n;
        im.userData.culled = true;
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  /** cull — { x, z, r } (tez rejimda ko'chada) yoki null */
  update(dt, t, cull = null) {
    windUniform.value = t;
    if (!cull) {
      if (this._cullAt) {
        this._cullAt = null;
        this._cull(0, 0, null);
      }
      return;
    }
    // kamera 15 m dan ko'p siljiganda qayta saralanadi (har kadr emas)
    const c = this._cullAt;
    if (c && (c.x - cull.x) ** 2 + (c.z - cull.z) ** 2 < 225 && c.r === cull.r) return;
    this._cullAt = { x: cull.x, z: cull.z, r: cull.r };
    this._cull(cull.x, cull.z, cull.r);
  }
}
