// Odamlar bir-biriga o'xshamasin: har bir odamga o'z kiyim rangi (ustki va pastki kiyim alohida), teri va soch ohangi,
// bo'yi va gavdasi, ba'zilariga ryukzak, sumka yoki kepka. Asl rasm (burma, tugma, tikuv) saqlanadi — faqat matoning rangi almashadi.
// Yaqindan qaraganda mato va teri relyefi ko'rinadi (bump), teri esa matodan boshqacha yaltiraydi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const C = (h) => new THREE.Color(h);
const luma = (r, g, b) => 0.3 * r + 0.55 * g + 0.15 * b;

// kiyim ranglari (haqiqiy ko'chadagidek: ko'pi bosiq, ozi yorqin)
const TOP_M = [0xf1efe9, 0x23262d, 0x2d4a72, 0x6b7480, 0x3c5a43, 0x8a2f35, 0xb9a27e, 0x1f2f4c, 0x9fb4c9, 0x4a4038, 0xc9682f, 0x58708c];
const TOP_F = [0xf4eee6, 0xc94f6d, 0x2f6f78, 0xe0b04a, 0x2a2d36, 0x7a4a86, 0xd98a7a, 0x3f5f9a, 0x8fa98a, 0xb5323f, 0xa9c4dc, 0x6d5a4c];
const BOT = [0x24324d, 0x1b1d22, 0x4a5a70, 0x8c7f68, 0x3a3f36, 0x5b6470, 0x33291f, 0x6d86a5];
const HAIR = [0x17120f, 0x241a13, 0x3a281a, 0x57402a, 0x8a6b42, 0x6f6a66];
const SKIN = [
  [1, 1, 1],
  [1.04, 1.02, 1],
  [0.94, 0.9, 0.87],
  [0.86, 0.79, 0.73],
  [0.75, 0.65, 0.57],
];

/** Model turi bo'yicha: tik turgan holatga o'tkazish matritsasi, ustki va pastki kiyimning o'rtacha rangi */
function analyse(T) {
  if (T.outfit !== undefined) return T.outfit;
  let body = null;
  T.scene.updateMatrixWorld(true);
  T.scene.traverse((o) => o.isMesh && /_body/.test(o.material.name) && (body = o));
  if (!body?.material.map?.image) return (T.outfit = null);
  const M = T.scene.matrixWorld.clone().invert().multiply(body.skeleton.bones[0].matrixWorld).multiply(body.skeleton.boneInverses[0]).multiply(body.bindMatrix);
  const S = 256,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  const top = [],
    bot = [];
  try {
    g.drawImage(body.material.map.image, 0, 0, S, S);
    const px = g.getImageData(0, 0, S, S).data;
    const pos = body.geometry.attributes.position,
      uv = body.geometry.attributes.uv,
      v = new THREE.Vector3(),
      q = new THREE.Color();
    // GLTF rasmlari ag'darilmaydi (flipY = false): v — tepadan pastga
    const tr = body.material.map.matrix;
    body.material.map.updateMatrix();
    const u2 = new THREE.Vector2();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      u2.fromBufferAttribute(uv, i).applyMatrix3(tr);
      const x = Math.min(S - 1, Math.max(0, Math.floor((u2.x - Math.floor(u2.x)) * S))),
        y = Math.min(S - 1, Math.max(0, Math.floor((u2.y - Math.floor(u2.y)) * S))),
        k = (y * S + x) * 4;
      q.setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace);
      if (isSkin(q)) continue;
      if (v.y > 1.08 && v.y < 1.42) top.push([q.r, q.g, q.b]);
      else if (v.y > 0.35 && v.y < 0.8 && Math.abs(v.x) < 0.3) bot.push([q.r, q.g, q.b]);
    }
  } catch {
    return (T.outfit = null);
  }
  const mid = (l) => {
    if (l.length < 20) return new THREE.Color(0.1, 0.1, 0.1);
    const s = l.sort((a, b) => luma(...a) - luma(...b));
    const m = s.slice(Math.floor(s.length * 0.3), Math.ceil(s.length * 0.7));
    const r = m.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
    return new THREE.Color(r[0] / m.length, r[1] / m.length, r[2] / m.length);
  };
  return (T.outfit = { M, top: mid(top), bot: mid(bot), bare: bot.length < 60 });
}
const isSkin = (q) => {
  const s = q.r + q.g + q.b;
  return q.r / s > 0.43 && q.g / s > 0.255 && q.g / s < 0.345 && q.b / s < 0.285 && s > 0.12;
};

const GLSL_V = '#include <common>\nuniform mat4 oM;\nvarying vec3 oP;';
const GLSL_F = `#include <common>
varying vec3 oP;
uniform vec3 oTop, oBot, oTa, oBa, oSk;
uniform vec2 oOn;
uniform vec3 oArm;
float oSkinK;
float oLum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }`;
const GLSL_MAP = `#include <map_fragment>
{
  vec3 c = diffuseColor.rgb;
  float s = c.r + c.g + c.b + 1e-4;
  vec3 h = c / s;
  // teri: qizg'ish-jigarrang nisbat
  oSkinK = smoothstep(0.415, 0.44, h.r) * smoothstep(0.245, 0.262, h.g) * smoothstep(0.35, 0.335, h.g) * smoothstep(0.30, 0.275, h.b) * smoothstep(0.08, 0.16, s);
  // teri faqat ochiq joylarda: bo'yin, yoqa oldi, yengdan pasti, kalta yubkada oyoq (jigarrang mato "teri" deb hisoblanmasin)
  float ax = abs(oP.x);
  bool open = ax > oArm.x || (oP.y > 1.43 && ax < 0.1) || (oArm.y > 0.0 && oP.y > 1.2 && ax < 0.1 && oP.z > 0.0) || (oP.y < oArm.z);
  if (!open) oSkinK = 0.0;
  // ustki kiyim yoki pastki: balandlik va rang yaqinligi
  float dT = distance(c, oTa), dB = distance(c, oBa);
  float near = distance(oTa, oBa);
  float score = (dB - dT) / (dB + dT + 0.02) * smoothstep(0.03, 0.14, near) + (oP.y - 0.94) * 9.0;
  float isT = smoothstep(-0.12, 0.12, score);
  vec3 tint = mix(oBot, oTop, isT);
  float k = oLum(c) / max(oLum(mix(oBa, oTa, isT)), 0.012);
  float on = mix(oOn.y, oOn.x, isT) * (1.0 - oSkinK) * smoothstep(0.085, 0.13, oP.y);
  on *= 1.0 - smoothstep(2.0, 3.4, k) * smoothstep(0.16, 0.34, oLum(c));                       // boshqa rangdagi mayda qism (oq yoqa, tugma) o'z holicha
  vec3 n = tint * clamp(k, 0.22, 1.9);
  diffuseColor.rgb = mix(c, min(n, vec3(0.92)), on);
  diffuseColor.rgb *= mix(vec3(1.0), oSk, oSkinK);
}`;

// ochiq joylar: [yeng uzunligi (|x|), yoqasi ochiqmi, oyoq shu balandlikdan pastda ochiq] - model turi bo'yicha
const OPEN = { 0: [0.31, 1, 0], 2: [0.55, 1, 0.56], 4: [0.57, 1, 0], 6: [0.57, 1, 0], 7: [0.43, 0, 0], 8: [0.57, 1, 0.52] };

/** Tana materiali: kiyim va teri rangi */
function bodyMaterial(base, inf, o, fine, arm) {
  const m = base.clone();
  m.userData.outfit = true;
  const u = {
    oM: { value: inf.M },
    oTa: { value: inf.top },
    oBa: { value: inf.bot },
    oTop: { value: C(o.top ?? 0xffffff) },
    oBot: { value: C(o.bot ?? 0xffffff) },
    oOn: { value: new THREE.Vector2(o.top == null ? 0 : 1, o.bot == null ? 0 : 1) },
    oSk: { value: new THREE.Vector3(...o.skin) },
    oArm: { value: new THREE.Vector3(...arm) },
  };
  if (fine) {
    m.bumpMap = m.map; // mato to'qimasi, burma va tikuvlar yorug'likda bo'rtib ko'rinadi
    m.bumpScale = 1.6;
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', GLSL_V).replace('#include <begin_vertex>', '#include <begin_vertex>\noP = (oM * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', GLSL_F)
      .replace('#include <map_fragment>', GLSL_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.52, oSkinK);');
  };
  m.customProgramCacheKey = () => 'outfit-4';
  return m;
}

/** Yuz: teri ohangi, yumshoq yaltirash va mayda relyef */
function headMaterial(base, o, fine) {
  const m = base.clone();
  m.color.setRGB(...o.skin);
  m.roughness = 0.5;
  if (fine) {
    m.bumpMap = m.map;
    m.bumpScale = 0.9;
  }
  return m;
}

// ─────────── buyumlar ───────────
const mats = new Map();
const mat = (color, r = 0.8, metal = 0) => {
  const k = color + '|' + r;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: r, metalness: metal }));
  return mats.get(k);
};
let geos = null;
function goods() {
  if (geos) return geos;
  const box = (w, h, d, r, x, y, z) => {
    const g = new RoundedBoxGeometry(w, h, d, 3, r);
    g.translate(x, y, z);
    return g;
  };
  const merge = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  const strap = (x) => {
    const t = new THREE.TorusGeometry(0.17, 0.014, 6, 18, Math.PI * 1.15);
    t.scale(0.6, 1, 1);
    t.rotateY(Math.PI / 2);
    t.rotateX(0.35);
    t.translate(x, 1.29, 0.015);
    return t;
  };
  const cap = new THREE.SphereGeometry(0.108, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  cap.scale(0.92, 0.86, 1.12);
  const brim = new THREE.CylinderGeometry(0.088, 0.092, 0.008, 22, 1, false, -Math.PI / 2, Math.PI);
  brim.scale(0.98, 1, 1.25);
  brim.translate(0, 0.006, 0.075);
  return (geos = {
    // orqadagi ryukzak (tik turgan odam koordinatalarida)
    pack: merge([box(0.29, 0.42, 0.15, 0.05, 0, 1.24, -0.2), box(0.23, 0.2, 0.06, 0.03, 0, 1.14, -0.29), strap(0.115), strap(-0.115)]),
    // qo'ldagi sumka: nuqta (0,0,0) — kaft
    bag: merge([
      box(0.3, 0.22, 0.1, 0.03, 0, -0.3, 0),
      (() => {
        const t = new THREE.TorusGeometry(0.09, 0.007, 6, 18, Math.PI);
        t.scale(1, 2.05, 1);
        t.translate(0, -0.19, 0);
        return t;
      })(),
    ]),
    shop: merge([
      box(0.26, 0.32, 0.12, 0.012, 0, -0.35, 0),
      (() => {
        const t = new THREE.TorusGeometry(0.07, 0.005, 5, 14, Math.PI);
        t.scale(1, 2.6, 1);
        t.translate(0, -0.19, 0);
        return t;
      })(),
    ]),
    cap: merge([cap, brim]),
  });
}

/** Buyumni suyakka "tikish": joyi tik turgan odam koordinatalarida beriladi */
function attach(av, T, boneName, geo, material, x = 0, y = 0, z = 0, rz = 0) {
  const rest = T.scene.getObjectByName(boneName),
    bone = av.obj.getObjectByName(boneName);
  if (!rest || !bone) return null;
  T.scene.updateMatrixWorld(true);
  const m = new THREE.Mesh(geo, material);
  m.matrix.copy(rest.matrixWorld).invert().multiply(T.scene.matrixWorld).multiply(new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z));
  m.matrixAutoUpdate = false;
  m.castShadow = true;
  m.name = 'acc';
  bone.add(m);
  return m;
}

const seedRnd = (s) => {
  let a = (s * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Odamni kiyintirish. seed — bir xil son har doim bir xil odamni beradi.
 * opts: { fine — yaqindan ko'rinadigan relyef (kuchli qurilmada), keep — asl kiyimi qolsin, plain — buyumsiz }
 */
export function dress(people, av, seed, { fine = true, keep = false, plain = false, top, bot } = {}) {
  const T = av.type,
    inf = T && analyse(T);
  const idx = T.id; // modelning HUMANS dagi raqami
  const r = seedRnd(seed + 11);
  const f = T.gender === 'f';
  const pal = f ? TOP_F : TOP_M;
  const o = {
    top: keep || r() < 0.14 ? null : pal[Math.floor(r() * pal.length)],
    bot: keep || r() < 0.3 ? null : BOT[Math.floor(r() * BOT.length)],
    skin: SKIN[[0, 0, 1, 1, 2, 2, 3, 4][Math.floor(r() * 8)]],
  };
  if (top !== undefined) o.top = top; // ish kiyimi
  if (bot !== undefined) o.bot = bot;
  const hair = r() < 0.35 ? null : HAIR[Math.floor(r() * (f ? 5 : HAIR.length))];
  av.obj.traverse((m) => {
    if (!m.isMesh || m.name === 'acc') return;
    const n = m.material.name;
    if (/_body/.test(n)) {
      if (inf) m.material = bodyMaterial(m.material, inf, o, fine, OPEN[idx] || [0.57, 0, 0]);
    } else if (/_head/.test(n)) m.material = headMaterial(m.material, o, fine);
    else if (/_opacity/.test(n) && hair) {
      m.material = m.material.clone();
      m.material.color.setHex(hair).multiplyScalar(2.6);
    }
  });
  // bo'y va gavda
  const hgt = (f ? 0.96 : 0.98) + r() * 0.09,
    wide = hgt * (0.95 + r() * 0.12);
  av.obj.scale.set(wide, hgt, wide);
  if (plain) return av;
  const G = goods();
  const a = r();
  const col = [0x1d2129, 0x5b2f26, 0x23406b, 0x7a1f2c, 0x3b4a35, 0xb99b6b][Math.floor(r() * 6)];
  if (!f && idx !== 3 && a < 0.2) attach(av, T, 'Bip01_Spine2', G.pack, mat(col, 0.85));
  else if (f && a < 0.4) attach(av, T, 'Bip01_L_Hand', G.bag, mat(col, 0.5), 0.6, 1.03, 0.085, 0.72); // qo'l pastga tushganda sumka tik osilib turadi
  else if (a > 0.86) (av.busyR = true), attach(av, T, 'Bip01_R_Hand', G.shop, mat([0xf4f1ea, 0xff2f8f, 0xd9b38a][Math.floor(r() * 3)], 0.75), -0.6, 1.03, 0.085, -0.72);
  if (idx === 9 && r() < 0.55) attach(av, T, 'Bip01_Head', G.cap, mat([0x1a2236, 0x2b2b2b, 0x7a2f2a, 0xd8d2c4][Math.floor(r() * 4)], 0.9), 0, 1.695, 0.012);
  return av;
}

// ─────────── soyabon (yomg'irda) ───────────
/** Hamma ochiq soyabonlar — bitta chaqiruvda chiziladi */
export class Umbrellas {
  constructor(n = 40) {
    const dome = new THREE.SphereGeometry(0.56, 16, 5, 0, Math.PI * 2, 0, Math.PI * 0.36);
    dome.scale(1, 0.72, 1);
    dome.translate(0, 0.36, 0);
    const p = dome.attributes.position;
    // qirralari: 8 ta sim orasida mato biroz ichkariga tortilgan
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)),
        r = Math.hypot(p.getX(i), p.getZ(i));
      const k = 1 - 0.05 * Math.pow(Math.abs(Math.sin(a * 4)), 0.8) * (r / 0.5);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    dome.computeVertexNormals();
    this.top = new THREE.InstancedMesh(dome, new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), n);
    const pole = new THREE.CylinderGeometry(0.007, 0.007, 0.92, 6);
    pole.translate(0, 0.32, 0);
    this.pole = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.35, metalness: 0.7 }), n);
    const cols = [0x1b1d24, 0x24365c, 0x8c1f33, 0x1b1d24, 0xff2f8f, 0x2f6f5f, 0xf2c230, 0x3b3f4a];
    for (let i = 0; i < n; i++) this.top.setColorAt(i, C(cols[i % cols.length]));
    this.group = new THREE.Group();
    this.group.name = 'umbrellas';
    for (const m of [this.top, this.pole]) {
      m.frustumCulled = false;
      m.castShadow = m === this.top;
      m.count = 0;
      this.group.add(m);
    }
    this.n = 0;
    this.max = n;
  }
  begin() {
    this.n = 0;
  }
  add(x, y, z, ry, tilt = 0.16) {
    if (this.n >= this.max) return;
    const o = (this._o ||= new THREE.Object3D());
    o.position.set(x, y, z);
    o.rotation.set(tilt, ry, 0, 'YXZ');
    o.updateMatrix();
    this.top.setMatrixAt(this.n, o.matrix);
    this.pole.setMatrixAt(this.n, o.matrix);
    this.n++;
  }
  end() {
    for (const m of [this.top, this.pole]) {
      m.count = this.n;
      if (this.n) m.instanceMatrix.needsUpdate = true;
    }
    this.group.visible = this.n > 0;
  }
}