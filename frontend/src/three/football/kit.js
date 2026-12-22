// Futbolchi modeli: shahardagi haqiqiy odam modeliga (Rocketbox) futbol formasi kiydiriladi.
//  1) geometriya: keng shim boldir va tizza shakliga toraytiriladi (getr, tizza, shorti etagi), yengdan pasti — bilak;
//  2) rang: shader odamning tik turgan holatidagi nuqtasiga qarab bo'yaydi — futbolka, raqam, shorti, getr, butsi, teri.
// Suyaklar o'zgarmaydi, shuning uchun forma tana bilan birga egiladi. Bitta shader hamma futbolchiga yetadi.
import * as THREE from 'three';

const HEADS = [1, 5, 7]; // people.types dagi yosh erkaklar
const REF = 9; // hakam
const { clamp, smoothstep: ss, lerp } = THREE.MathUtils;

// tik turgan holatdagi bo'g'imlar (metr) — hamma modelda bir xil skelet
const HIP = [0.088, 0.895, 0],
  KNEE = [0.109, 0.497, 0.016],
  ANK = [0.117, 0.102, -0.015];
const SHO = new THREE.Vector3(0.21, 1.428, -0.025),
  ELB = new THREE.Vector3(0.416, 1.23, -0.019),
  WRI = new THREE.Vector3(0.588, 1.046, 0.081);
export const KIT = { boot: 0.092, sock: 0.41, hem: 0.56, waist: 0.93, sleeve: 0.2 };

/** Oyoq radiusi (tizza, boldir, to'piq) — orqada boldir mushagi bo'rtadi */
function legR(y, back) {
  const calf = 0.05 + 0.014 * Math.exp(-(((y - 0.35) / 0.1) ** 2)) * (back ? 1.5 : 0.75);
  if (y < 0.16) return lerp(0.042, calf, ss(y, 0.08, 0.16));
  if (y < 0.46) return calf;
  return lerp(calf, 0.074, ss(y, 0.46, 0.6)); // tizzadan songa
}

const cache = new Map();
/** Modelning tana mesh'idan futbolchi geometriyasi (bir marta hisoblanadi) */
function kitGeometry(mesh, root) {
  if (cache.has(mesh.geometry.uuid)) return cache.get(mesh.geometry.uuid);
  const src = mesh.geometry,
    n = src.attributes.position.count;
  root.updateMatrixWorld(true);
  // tik holatda hamma suyak uchun bir xil: dunyo = bone · inverse · bind · nuqta
  const inv0 = root.matrixWorld.clone().invert();
  const M = inv0.multiply(mesh.skeleton.bones[0].matrixWorld).multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix);
  const Mi = M.clone().invert(),
    N = new THREE.Matrix3().getNormalMatrix(M);
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3),
    B = new Float32Array(n * 3),
    Nn = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4);
  const v = new THREE.Vector3(),
    a = new THREE.Vector3(),
    d = new THREE.Vector3();
  const pos = src.attributes.position,
    nor = src.attributes.normal;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    const s = v.x < 0 ? -1 : 1,
      ax = Math.abs(v.x);
    const arm = ax > 0.42 || ax > 0.2 && v.y > 0.95 && v.y < 1.5 && ax > 0.215 + (1.43 - v.y) * 0.06;
    if (arm) {
      // bilak: yengdan pasti qo'l qalinligida
      a.set(ax, v.y, v.z);
      const up = a.distanceTo(SHO) < SHO.distanceTo(ELB);
      const p0 = up ? SHO : ELB,
        p1 = up ? ELB : WRI;
      d.subVectors(p1, p0);
      const L = d.length();
      d.divideScalar(L);
      const t = clamp(v.set(ax, a.y, a.z).sub(p0).dot(d) / L, 0, 1.3);
      const c = v.copy(p0).addScaledVector(d, t * L);
      const along = up ? t * L : SHO.distanceTo(ELB) + t * L;
      const hand = !up && t > 0.93;
      const r = a.distanceTo(c);
      const R = up ? 0.05 : lerp(0.045, 0.03, clamp(t, 0, 1));
      if (!hand && along > KIT.sleeve && r > R) a.lerpVectors(c, a, (R + (r - R) * 0.12) / r);
      v.set(a.x * s, a.y, a.z);
    } else if (v.y < KIT.waist && v.y > 0.07 && ax < 0.32) {
      const up = v.y > KNEE[1];
      const p0 = up ? HIP : KNEE,
        p1 = up ? KNEE : ANK;
      const t = clamp((p0[1] - v.y) / (p0[1] - p1[1]), 0, 1.1);
      const cx = lerp(p0[0], p1[0], t) * s,
        cz = lerp(p0[2], p1[2], t);
      const dx = v.x - cx,
        dz = v.z - cz,
        r = Math.hypot(dx, dz) || 1e-4;
      if (v.y < KIT.hem) {
        const R = legR(v.y, dz < 0);
        const k = Math.min(1, (R + Math.max(0, r - R) * 0.06) / r);
        const f = v.y < 0.13 ? ss(v.y, 0.07, 0.13) : 1; // butsi shakli qoladi
        v.x = cx + dx * lerp(1, k, f);
        v.z = cz + dz * lerp(1, k, f);
      } else {
        // shorti etagi biroz kengroq
        const w = 1 + 0.16 * (1 - ss(v.y, KIT.hem, 0.74)) * (dx * s > -0.02 ? 1 : 0.2);
        v.x = cx + dx * w;
        v.z = cz + dz * w;
      }
    }
    B[i * 3] = v.x;
    B[i * 3 + 1] = v.y;
    B[i * 3 + 2] = v.z;
    v.applyMatrix4(Mi);
    P[i * 3] = v.x;
    P[i * 3 + 1] = v.y;
    P[i * 3 + 2] = v.z;
    d.fromBufferAttribute(nor, i).applyMatrix3(N).normalize();
    Nn[i * 3] = d.x;
    Nn[i * 3 + 1] = d.y;
    Nn[i * 3 + 2] = d.z;
    uv[i * 2] = src.attributes.uv.getX(i);
    uv[i * 2 + 1] = src.attributes.uv.getY(i);
    for (let k = 0; k < 4; k++) {
      si[i * 4 + k] = src.attributes.skinIndex.getComponent(i, k);
      sw[i * 4 + k] = src.attributes.skinWeight.getComponent(i, k);
    }
  }
  // oyoqlarda sirt o'zgardi — normal o'q chizig'idan tashqariga
  for (let i = 0; i < n; i++) {
    const y = B[i * 3 + 1],
      x = B[i * 3];
    if (y > 0.13 && y < KIT.hem - 0.01 && Math.abs(x) < 0.3) {
      const s = x < 0 ? -1 : 1,
        cx = (y > KNEE[1] ? lerp(KNEE[0], HIP[0], (y - KNEE[1]) / (HIP[1] - KNEE[1])) : lerp(ANK[0], KNEE[0], (y - ANK[1]) / (KNEE[1] - ANK[1]))) * s,
        cz = y > KNEE[1] ? 0.012 : lerp(ANK[2], KNEE[2], (y - ANK[1]) / (KNEE[1] - ANK[1]));
      d.set(x - cx, 0.05, B[i * 3 + 2] - cz).normalize();
      Nn[i * 3] = d.x;
      Nn[i * 3 + 1] = d.y;
      Nn[i * 3 + 2] = d.z;
    }
  }
  const back = new THREE.Matrix3().getNormalMatrix(Mi),
    Nl = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    d.set(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]).applyMatrix3(back).normalize();
    Nl[i * 3] = d.x;
    Nl[i * 3 + 1] = d.y;
    Nl[i * 3 + 2] = d.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Nl, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aBind', new THREE.BufferAttribute(B, 3));
  g.setAttribute('aBindN', new THREE.BufferAttribute(Nn, 3));
  if (src.index) g.setIndex(Array.from(src.index.array));
  cache.set(mesh.geometry.uuid, g);
  return g;
}

let numTex = null;
/** 0…24 raqamlari — bitta niqob rasm (5 × 5) */
function numbers() {
  if (numTex) return numTex;
  const c = document.createElement('canvas');
  c.width = c.height = 1280;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1280, 1280);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 236px "Exo 2", "Arial Narrow", Arial, sans-serif';
  for (let i = 0; i < 25; i++) g.fillText(String(i), (i % 5) * 256 + 128, Math.floor(i / 5) * 256 + 140, 226);
  numTex = new THREE.CanvasTexture(c);
  numTex.anisotropy = 4;
  return numTex;
}

const PATTERNS = { plain: 0, stripes: 1, checks: 2, sash: 3, halves: 4, hoops: 5, sleeves: 6, band: 7 };

/** kit: { c1, c2, shorts, socks, num, pattern }, tone — teri rangi ko'paytuvchisi */
function kitMaterial(base, kit, number, tone) {
  const m = base.clone();
  m.roughness = 0.72;
  const C = (h) => new THREE.Color(h);
  const u = {
    kC1: { value: C(kit.c1) },
    kC2: { value: C(kit.c2) },
    kSh: { value: C(kit.shorts) },
    kSo: { value: C(kit.socks) },
    kNu: { value: C(kit.num) },
    kBo: { value: C(kit.boots ?? 0x15161a) },
    kSk: { value: C(0xc9977b).multiply(tone) },
    kPat: { value: PATTERNS[kit.pattern] || 0 },
    kNum: { value: number },
    kAt: { value: numbers() },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBind;\nattribute vec3 aBindN;\nvarying vec3 kP;\nvarying vec3 kN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nkP = aBind;\nkN = aBindN;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 kP; varying vec3 kN;
        uniform vec3 kC1, kC2, kSh, kSo, kNu, kBo, kSk;
        uniform float kPat, kNum;
        uniform sampler2D kAt;
        float kRough;
        float kDigit(vec2 q) {
          if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
          vec2 c = vec2(mod(kNum, 5.0), floor(kNum / 5.0));
          return texture2D(kAt, vec2((c.x + q.x) / 5.0, 1.0 - (c.y + 1.0 - q.y) / 5.0)).r;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `vec4 kT = texture2D(map, vMapUv);
        vec3 kB = texture2D(map, vMapUv, 4.5).rgb;
        float kD = clamp(dot(kT.rgb, vec3(0.33)) / max(dot(kB, vec3(0.33)), 0.02), 0.55, 1.4);   // asl kiyimdagi burma va soyalar
        float ax = abs(kP.x);
        vec3 col; kRough = 0.72;
        vec3 sh0 = vec3(0.21, 1.428, -0.025);
        float along = dot(vec3(ax, kP.y, kP.z) - sh0, normalize(vec3(0.206, -0.198, 0.006)));
        bool arm = ax > 0.42 || (ax > 0.2 && kP.y > 0.93 && kP.y < 1.5 && ax > 0.205 + (1.43 - kP.y) * 0.06);
        if (arm && along > 0.2) {
          col = along > 0.52 ? kT.rgb * (kSk / vec3(0.584, 0.309, 0.198)) : kSk * mix(1.0, kD, 0.25);
          kRough = 0.55;
        } else if (!arm && kP.y < 0.92) {
          if (kP.y < 0.092) { col = kP.y < 0.018 ? vec3(0.85) : kBo; kRough = 0.35; if (abs(kP.z - 0.06 - ax * 0.2) < 0.012) col = kC2; }
          else if (kP.y < 0.405) { col = kSo * mix(1.0, kD, 0.35); if (kP.y > 0.365 && kP.y < 0.385) col = kC2; }
          else if (kP.y < 0.56) { col = kSk * (0.93 + 0.1 * smoothstep(0.44, 0.52, kP.y)); kRough = 0.55; }
          else {
            col = kSh * mix(1.0, kD, 0.8) * (0.86 + 0.14 * smoothstep(0.0, 0.035, ax));
            if (kN.x * sign(kP.x) > 0.75 && abs(kP.z) < 0.02) col = kC1;
            if (kN.z > 0.0) col = mix(col, kNu == kSh ? kC1 : kNu, kDigit(vec2((kP.x - 0.075) / 0.075, (kP.y - 0.62) / 0.085)));
          }
        } else {
          vec3 a = kC1;
          float x = kP.x, y = kP.y;
          if (kPat < 0.5) {}
          else if (kPat < 1.5) a = mod((x + 5.0365) / 0.073, 2.0) < 1.0 ? kC1 : kC2;
          else if (kPat < 2.5) a = mod(floor((x + 5.0) / 0.062) + floor(y / 0.062), 2.0) < 1.0 ? kC1 : kC2;
          else if (kPat < 3.5) a = abs(y - 1.18 - x * 1.25) < 0.055 ? kC2 : kC1;
          else if (kPat < 4.5) a = x > 0.0 ? kC1 : kC2;
          else if (kPat < 5.5) a = mod(y / 0.075, 2.0) < 1.0 ? kC1 : kC2;
          else if (kPat < 6.5) a = arm ? kC2 : kC1;
          else a = y > 1.2 && y < 1.3 ? kC2 : kC1;
          if (arm && along > 0.175) a = kC2;                                        // yeng hoshiyasi
          if (!arm && y > 1.44 && length(vec2(x, kP.z + 0.015)) < 0.088) a = kC2;                                           // yoqa
          col = a * mix(1.0, kD, 0.75);
          bool bk = kN.z < 0.0;
          float dg = bk ? kDigit(vec2(0.5 - x / 0.25, (y - 1.13) / 0.25)) : kDigit(vec2((x + 0.105) / 0.085, (y - 1.27) / 0.085));
          if (!arm) {
            if (bk && kPat > 0.5 && kPat < 5.6) { float pn = smoothstep(0.02, 0.0, max(abs(x) - 0.13, abs(y - 1.255) - 0.13)); col = mix(col, kC1 * mix(1.0, kD, 0.75), pn); }
            col = mix(col, kNu, dg);
            if (!bk) { float cr = length(vec2(x - 0.075, (y - 1.315) * 0.85)); if (cr < 0.026) col = cr < 0.02 ? kC2 : vec3(0.9, 0.75, 0.3); }
          }
        }
        diffuseColor.rgb = col;`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;');
  };
  m.customProgramCacheKey = () => 'football-kit-4';
  return m;
}

const TONES = [
  [1, 1, 1],
  [0.94, 0.88, 0.84],
  [0.8, 0.68, 0.6],
  [0.62, 0.48, 0.4],
  [0.44, 0.32, 0.26],
];
const HAIR = [0x1a1512, 0x2a1c12, 0x3f2a18, 0x6b4a28, 0x8a6a3c];

/**
 * Futbolchi: { obj, mixer, idle, walk, rig … } (people.makeAvatar bilan bir xil).
 * look: { head, tone, hair } — yuz, teri va soch rangi; kit — forma; number — raqam.
 */
export function makeFootballer(people, kit, number, look = {}) {
  const men = HEADS.filter((i) => people.types[i]?.gender === 'm');
  const idx = look.ref ? REF : men.length ? men[(look.head || 0) % men.length] : 0;
  const av = people.makeAvatar(idx, 0);
  if (!av) return null;
  // umumiy ro'yxatdan chiqariladi: shahar odamlari bilan birga yashirilmasin
  const k = people.avatars.indexOf(av);
  if (k >= 0) people.avatars.splice(k, 1);
  const tone = new THREE.Color(...(TONES[look.tone || 0] || TONES[0]));
  av.obj.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (/body/.test(o.material.name)) {
      const geo = kitGeometry(o, people.types[idx].scene === av.obj ? av.obj : restRoot(people, idx, o));
      o.geometry = geo;
      o.material = kitMaterial(o.material, kit, number, tone);
      av.kitMesh = o;
    } else {
      const hair = /opacity/.test(o.material.name);
      o.material = o.material.clone();
      if (hair) {
        o.material.color.setHex(HAIR[(look.hair ?? 1) % HAIR.length]).multiplyScalar(3.2);
      } else o.material.color.copy(tone);
    }
    o.castShadow = !look.noShadow;
    o.receiveShadow = true;
  });
  return av;
}
// kitGeometry tik turgan (animatsiyasiz) skelet talab qiladi — asl sahna aynan shunday
function restRoot(people, idx, mesh) {
  const root = people.types[idx].scene;
  root.updateMatrixWorld(true);
  // asl sahnadagi xuddi shu mesh skeletidan foydalanamiz
  let src = null;
  root.traverse((o) => o.isSkinnedMesh && o.name === mesh.name && (src = o));
  if (src && !cache.has(mesh.geometry.uuid)) {
    const g = kitGeometry(src, root);
    cache.set(mesh.geometry.uuid, g);
  }
  return root;
}

export function setKit(av, kit, number) {
  const u = av.kitMesh?.material.userData.u;
  if (!u) return;
  u.kC1.value.setHex(kit.c1);
  u.kC2.value.setHex(kit.c2);
  u.kSh.value.setHex(kit.shorts);
  u.kSo.value.setHex(kit.socks);
  u.kNu.value.setHex(kit.num);
  u.kPat.value = PATTERNS[kit.pattern] || 0;
  if (number !== undefined) u.kNum.value = number;
}

/** Teri va soch rangi: look { tone, hair } */
export function setLook(av, look) {
  const tone = new THREE.Color(...(TONES[look.tone || 0] || TONES[0]));
  av.obj.traverse((o) => {
    if (!o.isMesh) return;
    if (o === av.kitMesh) o.material.userData.u.kSk.value.setHex(0xc9977b).multiply(tone);
    else if (/opacity/.test(o.material.name)) o.material.color.setHex(look.tone > 2 ? 0x1a1512 : HAIR[(look.hair ?? 1) % HAIR.length]).multiplyScalar(3.2);
    else o.material.color.copy(tone);
  });
}

export function dropFootballer(av) {
  av.mixer.stopAllAction();
  av.obj.parent?.remove(av.obj);
  av.obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material.dispose();
    o.skeleton?.dispose?.();
  });
}
