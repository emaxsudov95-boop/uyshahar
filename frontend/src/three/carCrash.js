// Mashina to'qnashuvlari: mashinalar bir-biriga kirib ketmaydi — urilganda bir-biridan qaytadi,
// kuzov urilgan joyidan pachoq bo'ladi (metall eziladi, bo'yoq tirnaladi, oyna yoriladi),
// uchqun va oyna siniqlari sachraydi, ko'p urilsa — dvigateldan tutun chiqadi.
// Offroad va botqoqda mashina loyga botadi (avtomoykada yuviladi).
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { SPECS } from './carModels.js';
import { FAR_SHORE, OFFROAD, groundY, swampDepth } from './layout.js';

const MAX_DENTS = 8;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ─────────── silliq shovqin (bir joydagi uchlar bir xil siljisin — kuzovda yoriq paydo bo'lmasin) ───────────
function hash(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  let fx = x - ix,
    fy = y - iy,
    fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), l(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
    l(l(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), l(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy),
    fz
  );
}

// ─────────── kuzov materiali: loy, tirnalgan bo'yoq, yorilgan oyna (shader qo'shimchasi) ───────────
const GLSL_NOISE = `
float cbHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cbNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cbHash(i), cbHash(i + vec3(1,0,0)), f.x), mix(cbHash(i + vec3(0,1,0)), cbHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cbHash(i + vec3(0,0,1)), cbHash(i + vec3(1,0,1)), f.x), mix(cbHash(i + vec3(0,1,1)), cbHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

function patchBody(mat, u, role) {
  const paint = role === 'paint',
    glass = role === 'glass';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = u.dirt;
    sh.uniforms.uDents = u.dents;
    sh.uniforms.uCrack = u.crack;
    sh.vertexShader = 'varying vec3 vCarP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position;');
    sh.fragmentShader =
      `uniform float uDirt; uniform float uCrack; uniform vec4 uDents[${MAX_DENTS}]; varying vec3 vCarP;\n${GLSL_NOISE}\n` +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float cbN = cbNoise(vCarP * 3.7) * 0.6 + cbNoise(vCarP * 13.0) * 0.4;
          float cbLow = 1.0 - smoothstep(0.2, 1.1, vCarP.y);
          float dirtM = clamp(uDirt * (0.3 + cbLow * 1.0) * (0.45 + cbN * 1.1) * ${glass ? '0.55' : '1.0'}, 0.0, 0.93);
          float scr = 0.0;
          ${
            paint
              ? `for (int i = 0; i < ${MAX_DENTS}; i++) {
            vec4 d = uDents[i];
            if (d.w <= 0.0) continue;
            float k = 1.0 - distance(vCarP, d.xyz) / d.w;
            if (k <= 0.0) continue;
            float streak = smoothstep(0.58, 0.86, cbNoise(vec3(vCarP.x * 2.5, vCarP.y * 46.0, vCarP.z * 2.5)));
            scr = max(scr, k * (0.25 + streak * 0.75));
          }
          scr = clamp(scr * 1.3, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.6, 0.58), scr * 0.8);`
              : ''
          }
          ${
            glass
              ? `float crk = 1.0 - smoothstep(0.0, 0.035, abs(cbNoise(vCarP * vec3(5.0, 7.0, 5.0)) - 0.5));
          crk = max(crk, 1.0 - smoothstep(0.0, 0.025, abs(cbNoise(vCarP * 13.0 + 3.0) - 0.5)));
          scr = crk * uCrack;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.8, 0.8), scr * 0.85);`
              : ''
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.23, 0.16), dirtM);`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, max(dirtM, scr * 0.75));')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.04, max(dirtM, scr * 0.5));')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - max(dirtM, scr);\n#endif');
  };
  mat.customProgramCacheKey = () => 'carBody-' + role;
}

/** Atributlarni oddiy Float32 ko'rinishga keltirish (siqilgan/aralash GLB atributlari bo'lsa) */
function toFloat(geo) {
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name];
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized) {
      const n = a.count,
        s = a.itemSize;
      const out = new Float32Array(n * s);
      for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) out[i * s + k] = a.getComponent ? a.getComponent(i, k) : [a.getX(i), a.getY(i), a.getZ(i), a.getW?.(i)][k];
      geo.setAttribute(name, new THREE.BufferAttribute(out, s));
    }
  }
  return geo;
}

// ─────────── deformatsiyalanadigan kuzov ───────────
/** O'yinchi mashinasi uchun alohida (instancing'siz) kuzov: geometriya mashina lokal koordinatalarida (metr) */
export function buildBody(traffic, car) {
  let kind = car.kind || 'sport';
  if (kind === 'sport' && !traffic.hasSport) kind = 'sedan';
  const u = {
    dirt: { value: car.dirt || 0 },
    crack: { value: 0 },
    dents: { value: Array.from({ length: MAX_DENTS }, () => new THREE.Vector4()) },
  };
  const group = new THREE.Group();
  group.name = 'playerCarBody';
  group.matrixAutoUpdate = false;
  const meshes = [];
  const owned = [];
  const add = (geo, material) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    const pos = geo.attributes.position;
    meshes.push({ mesh: m, geo, orig: pos.array.slice(), on: geo.attributes.normal ? geo.attributes.normal.array.slice() : null });
  };
  const clones = new Map();
  const cm = (m, role) => {
    let c = clones.get(m);
    if (!c) {
      c = m.clone();
      if (role === 'paint') c.color.setHex(car.color ?? 0xffffff);
      patchBody(c, u, role);
      clones.set(m, c);
      owned.push(c);
    }
    return c;
  };
  if (kind === 'sport') {
    const base = new THREE.Matrix4().makeRotationY(traffic.forwardOffset).scale(new THREE.Vector3(traffic.scale, traffic.scale, traffic.scale));
    const M = new THREE.Matrix4();
    for (const p of traffic.parts) {
      if (p.wheelLocal) continue;
      const g = toFloat(p.im.geometry.clone());
      g.applyMatrix4(M.copy(base).multiply(p.local));
      if (!g.attributes.normal) g.computeVertexNormals();
      const mt = p.im.material;
      add(g, cm(mt, p.paint ? 'paint' : mt.transparent ? 'glass' : 'other'));
    }
  } else {
    const K = traffic.kinds[kind];
    // katta tekis panellar (eshik, kapot) mayda uchburchaklarga bo'linadi — urilgan joyi botib kirsin
    const tess = new TessellateModifier(0.3, 12);
    for (const [im, role, t] of [
      [K.paint, 'paint', true],
      [K.glass, 'glass', true],
      [K.dark, 'other', true],
      [K.chrome, null, false],
      [K.plate, null, false],
      [K.lit, null, false],
    ]) {
      if (!im) continue;
      let g = im.geometry.clone();
      if (t) g = tess.modify(g);
      add(g, role ? cm(im.material, role) : im.material);
    }
  }
  const S = SPECS[kind] || SPECS.sedan;
  const body = { group, meshes, u, kind, S, dentI: 0, owned };
  traffic.addBody(body);
  return body;
}

export function disposeBody(traffic, body) {
  if (!body) return;
  traffic.removeBody(body);
  for (const m of body.meshes) m.geo.dispose();
  for (const mt of body.owned) mt.dispose();
}

/** Kuzovni p nuqtadan (lokal) dir yo'nalishida ezish; k — zarba kuchi (0..1) */
export function dentBody(body, p, dir, k) {
  const R = 0.55 + k * 0.95,
    R2 = R * R;
  const depth = 0.07 + k * 0.5;
  const MAXOFF = 0.75;
  for (const m of body.meshes) {
    const pos = m.geo.attributes.position;
    const a = pos.array,
      o = m.orig;
    const moved = m.moved || (m.moved = new Uint8Array(a.length / 3));
    let changed = false;
    for (let i = 0, v = 0; i < a.length; i += 3, v++) {
      const dx = a[i] - p.x,
        dy = a[i + 1] - p.y,
        dz = a[i + 2] - p.z;
      const along = dx * dir.x + dy * dir.y + dz * dir.z;
      // urilish yo'nalishi bo'yicha masofa kamroq hisoblanadi — chuqurga ichkariga ham tarqaladi
      const d2 = dx * dx + dy * dy + dz * dz - along * along * 0.5;
      if (d2 >= R2) continue;
      let w = 1 - Math.sqrt(Math.max(0, d2)) / R;
      w = w * w * (3 - 2 * w);
      const ox = o[i],
        oy = o[i + 1],
        oz = o[i + 2];
      const n1 = vnoise(ox * 4.3, oy * 4.3, oz * 4.3) - 0.5;
      const n2 = vnoise(oz * 5.1 + 7.3, ox * 5.1, oy * 5.1) - 0.5;
      const n3 = vnoise(oy * 6.7, oz * 6.7 + 3.1, ox * 6.7) - 0.5;
      const push = depth * w * (0.7 + n1 * 1.0);
      let nx = a[i] + dir.x * push + n2 * depth * 0.7 * w;
      let ny = a[i + 1] + dir.y * push + (n3 * 0.8 + 0.18) * depth * 0.6 * w; // metall burishib, biroz yuqoriga bo'rtadi
      let nz = a[i + 2] + dir.z * push + n1 * depth * 0.7 * w;
      const ex = nx - ox,
        ey = ny - oy,
        ez = nz - oz;
      const el = Math.hypot(ex, ey, ez);
      if (el > MAXOFF) {
        const s = MAXOFF / el;
        nx = ox + ex * s;
        ny = oy + ey * s;
        nz = oz + ez * s;
      }
      a[i] = nx;
      a[i + 1] = Math.max(0.06, ny);
      a[i + 2] = nz;
      moved[v] = 1;
      changed = true;
    }
    if (changed) {
      pos.needsUpdate = true;
      fixNormals(m);
      m.geo.computeBoundingSphere();
    }
  }
  // bo'yoq tirnalgan joy (shader uchun)
  const d = body.u.dents.value[body.dentI++ % MAX_DENTS];
  d.set(p.x, p.y, p.z, R * 0.9);
}

/** Ezilgan joylarda normallar: asl silliq normal bilan ezilgan uchburchak normali aralashmasi (metall burishgani ko'rinadi) */
function fixNormals(m) {
  const g = m.geo;
  const nAttr = g.attributes.normal;
  if (!nAttr || !m.on) return;
  const a = g.attributes.position.array,
    n = nAttr.array,
    o = m.orig,
    on = m.on,
    moved = m.moved;
  const idx = g.index ? g.index.array : null;
  const cnt = idx ? idx.length : a.length / 3;
  const acc = m.acc || (m.acc = new Float32Array(a.length));
  acc.fill(0);
  for (let t = 0; t < cnt; t += 3) {
    const i0 = idx ? idx[t] : t,
      i1 = idx ? idx[t + 1] : t + 1,
      i2 = idx ? idx[t + 2] : t + 2;
    if (!moved[i0] && !moved[i1] && !moved[i2]) continue;
    const ax = a[i0 * 3],
      ay = a[i0 * 3 + 1],
      az = a[i0 * 3 + 2];
    const ux = a[i1 * 3] - ax,
      uy = a[i1 * 3 + 1] - ay,
      uz = a[i1 * 3 + 2] - az;
    const vx = a[i2 * 3] - ax,
      vy = a[i2 * 3 + 1] - ay,
      vz = a[i2 * 3 + 2] - az;
    const cx = uy * vz - uz * vy,
      cy = uz * vx - ux * vz,
      cz = ux * vy - uy * vx;
    for (const i of [i0, i1, i2]) {
      acc[i * 3] += cx;
      acc[i * 3 + 1] += cy;
      acc[i * 3 + 2] += cz;
    }
  }
  for (let v = 0; v < moved.length; v++) {
    if (!moved[v]) continue;
    const i = v * 3;
    let fx = acc[i],
      fy = acc[i + 1],
      fz = acc[i + 2];
    const fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-9) continue;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    // uchburchak aylanish tartibi teskari bo'lsa ham normal tashqariga qarasin
    if (fx * on[i] + fy * on[i + 1] + fz * on[i + 2] < 0) {
      fx = -fx;
      fy = -fy;
      fz = -fz;
    }
    const off = Math.hypot(a[i] - o[i], a[i + 1] - o[i + 1], a[i + 2] - o[i + 2]);
    const w = clamp(off / 0.05, 0, 1) * 0.85;
    let x = on[i] * (1 - w) + fx * w,
      y = on[i + 1] * (1 - w) + fy * w,
      z = on[i + 2] * (1 - w) + fz * w;
    const l = Math.hypot(x, y, z) || 1;
    n[i] = x / l;
    n[i + 1] = y / l;
    n[i + 2] = z / l;
  }
  nAttr.needsUpdate = true;
}

/** Ta'mirlash: kuzov asl holiga qaytadi */
export function repairBody(body) {
  for (const m of body.meshes) {
    m.geo.attributes.position.array.set(m.orig);
    m.geo.attributes.position.needsUpdate = true;
    if (m.on) {
      m.geo.attributes.normal.array.set(m.on);
      m.geo.attributes.normal.needsUpdate = true;
    }
    m.moved?.fill(0);
    m.geo.computeBoundingSphere();
  }
  for (const d of body.u.dents.value) d.set(0, 0, 0, 0);
  body.u.crack.value = 0;
  body.headBroken = body.tailBroken = false;
}

// ─────────── effektlar: uchqun, oyna siniqlari, tutun ───────────
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

class CrashFX {
  constructor(group) {
    // uchqunlar va oyna siniqlari
    const N = 360;
    this.sp = Array.from({ length: N }, () => ({ life: 1, max: 1, x: 0, y: -60, z: 0, vx: 0, vy: 0, vz: 0, glass: 0 }));
    this.spPos = new Float32Array(N * 3).fill(-60);
    this.spCol = new Float32Array(N * 3);
    const g1 = new THREE.BufferGeometry();
    g1.setAttribute('position', new THREE.BufferAttribute(this.spPos, 3));
    g1.setAttribute('color', new THREE.BufferAttribute(this.spCol, 3));
    const tex = dotTexture();
    this.spark = new THREE.Points(g1, new THREE.PointsMaterial({ size: 0.13, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.spark.frustumCulled = false;
    this.spark.name = 'crashSparks';
    group.add(this.spark);
    this.si = 0;
    // tutun (o'lchami va shaffofligi har zarrada alohida)
    const M = 140;
    this.sm = Array.from({ length: M }, () => ({ life: 1, max: 1, x: 0, y: -60, z: 0, vx: 0, vy: 0, vz: 0, s: 1, dark: 0 }));
    this.smPos = new Float32Array(M * 3).fill(-60);
    this.smSize = new Float32Array(M);
    this.smAlpha = new Float32Array(M);
    this.smCol = new Float32Array(M * 3);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(this.smPos, 3));
    g2.setAttribute('aSize', new THREE.BufferAttribute(this.smSize, 1));
    g2.setAttribute('aAlpha', new THREE.BufferAttribute(this.smAlpha, 1));
    g2.setAttribute('aCol', new THREE.BufferAttribute(this.smCol, 3));
    this.smMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 400 } },
      vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aCol; uniform float uScale; varying float vA; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(0.1, -mv.z); vA = aAlpha; vC = aCol; }`,
      fragmentShader: `varying float vA; varying vec3 vC;
        void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.05, r) * vA); }`,
    });
    this.smoke = new THREE.Points(g2, this.smMat);
    this.smoke.frustumCulled = false;
    this.smoke.name = 'carSmoke';
    group.add(this.smoke);
    this.mi = 0;
    this.smAcc = 0;
    this.alive = 0;
  }

  /** Uchqunlar (va kuchli zarbada oyna siniqlari) */
  burst(x, y, z, n, k, glass = 0) {
    for (let j = 0; j < n; j++) {
      const q = this.sp[this.si];
      this.si = (this.si + 1) % this.sp.length;
      const g = Math.random() < glass;
      const a = Math.random() * Math.PI * 2;
      const v = (g ? 1.5 : 2.5) + Math.random() * (3 + k * 6);
      q.x = x + (Math.random() - 0.5) * 0.4;
      q.y = y + (g ? 0.5 : 0) + Math.random() * 0.3;
      q.z = z + (Math.random() - 0.5) * 0.4;
      q.vx = Math.cos(a) * v;
      q.vz = Math.sin(a) * v;
      q.vy = 1 + Math.random() * (g ? 3.5 : 4.5);
      q.life = 0;
      q.max = g ? 1.4 + Math.random() * 1.2 : 0.25 + Math.random() * 0.45;
      q.glass = g ? 1 : 0;
    }
    this.alive = 3;
  }

  /** Dvigateldan tutun: kuchi (0..1), dark — qora tutun */
  puff(x, y, z, k, dark) {
    const q = this.sm[this.mi];
    this.mi = (this.mi + 1) % this.sm.length;
    q.x = x + (Math.random() - 0.5) * 0.5;
    q.y = y;
    q.z = z + (Math.random() - 0.5) * 0.5;
    q.vx = (Math.random() - 0.5) * 0.6;
    q.vz = (Math.random() - 0.5) * 0.6;
    q.vy = 0.8 + Math.random() * 0.9 * (0.5 + k);
    q.life = 0;
    q.max = 1.6 + Math.random() * 1.4;
    q.s = 0.5 + Math.random() * 0.4;
    q.dark = dark;
    this.alive = 4;
  }

  update(dt, renderer) {
    if (this.alive <= 0) return;
    this.alive -= dt;
    this.smMat.uniforms.uScale.value = renderer.domElement.height / 2;
    const sp = this.sp;
    for (let i = 0; i < sp.length; i++) {
      const q = sp[i];
      if (q.life < q.max) {
        q.life += dt;
        q.vy -= 9.8 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        const gy = groundY(q.x, q.z) + 0.02;
        if (q.y < gy) {
          // siniqlar yerda sakrab, to'xtaydi; uchqunlar so'nadi
          q.y = gy;
          q.vy *= -0.3;
          q.vx *= 0.5;
          q.vz *= 0.5;
          if (!q.glass) q.life += 0.15;
        }
      }
      const t = q.life / q.max;
      const dead = t >= 1;
      this.spPos[i * 3] = q.x;
      this.spPos[i * 3 + 1] = dead ? -60 : q.y;
      this.spPos[i * 3 + 2] = q.z;
      const f = dead ? 0 : 1 - t;
      if (q.glass) {
        const glint = 0.35 + 0.65 * Math.abs(Math.sin(q.life * 23 + i));
        this.spCol[i * 3] = 0.55 * f * glint;
        this.spCol[i * 3 + 1] = 0.7 * f * glint;
        this.spCol[i * 3 + 2] = 0.8 * f * glint;
      } else {
        this.spCol[i * 3] = 1.6 * f;
        this.spCol[i * 3 + 1] = (0.55 + 0.4 * f) * f;
        this.spCol[i * 3 + 2] = 0.12 * f * f;
      }
    }
    this.spark.geometry.attributes.position.needsUpdate = true;
    this.spark.geometry.attributes.color.needsUpdate = true;
    const sm = this.sm;
    for (let i = 0; i < sm.length; i++) {
      const q = sm[i];
      if (q.life < q.max) {
        q.life += dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        q.vy *= 1 - 0.3 * dt;
      }
      const t = q.life / q.max;
      const dead = t >= 1;
      this.smPos[i * 3] = q.x;
      this.smPos[i * 3 + 1] = dead ? -60 : q.y;
      this.smPos[i * 3 + 2] = q.z;
      this.smSize[i] = q.s * (0.6 + t * 2.6);
      this.smAlpha[i] = dead ? 0 : Math.min(1, t * 6) * (1 - t) * (q.dark ? 0.75 : 0.45);
      const c = q.dark ? 0.08 : 0.62;
      this.smCol[i * 3] = c;
      this.smCol[i * 3 + 1] = c;
      this.smCol[i * 3 + 2] = c * 1.02;
    }
    const at = this.smoke.geometry.attributes;
    at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aCol.needsUpdate = true;
  }
}

// ─────────── to'qnashuvlar ───────────
/** Mashina to'rtburchagi (yuqoridan): markaz, oldinga va chapga o'qlar, yarim uzunlik/kenglik */
function obb(x, z, ry, kind, o = {}) {
  const S = SPECS[kind] || SPECS.sedan;
  o.x = x;
  o.z = z;
  o.fx = Math.sin(ry);
  o.fz = Math.cos(ry);
  o.rx = Math.cos(ry);
  o.rz = -Math.sin(ry);
  o.hl = S.L / 2 - 0.05;
  o.hw = S.W / 2 - 0.02;
  o.r = Math.hypot(o.hl, o.hw);
  return o;
}

/** Ajratuvchi o'q teoremasi: kesishsa — { depth, nx, nz } (n — B dan A ga qarab) */
function sat(A, B) {
  let best = Infinity,
    bx = 0,
    bz = 0;
  const dx = A.x - B.x,
    dz = A.z - B.z;
  const axes = [A.fx, A.fz, A.rx, A.rz, B.fx, B.fz, B.rx, B.rz];
  for (let i = 0; i < 8; i += 2) {
    const ax = axes[i],
      az = axes[i + 1];
    const ra = A.hl * Math.abs(A.fx * ax + A.fz * az) + A.hw * Math.abs(A.rx * ax + A.rz * az);
    const rb = B.hl * Math.abs(B.fx * ax + B.fz * az) + B.hw * Math.abs(B.rx * ax + B.rz * az);
    const d = dx * ax + dz * az;
    const ov = ra + rb - Math.abs(d);
    if (ov <= 0) return null;
    if (ov < best) {
      best = ov;
      const s = d < 0 ? -1 : 1;
      bx = ax * s;
      bz = az * s;
    }
  }
  return { depth: best, nx: bx, nz: bz };
}

const mass = (kind) => (kind === 'bus' ? 6 : kind === 'van' || kind === 'pickup' ? 1.5 : kind === 'suv' ? 1.3 : 1);

export class CarCrash {
  constructor(street) {
    this.street = street;
    this.fx = new CrashFX(street.world.traffic.group);
    this.loose = new Set(); // turtki yeb sirpanayotgan turgan mashinalar
    this.wallT = 0;
    this.fineT = 0;
    this.shake = 0;
    this._A = {};
    this._B = {};
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3();
  }

  get traffic() {
    return this.street.world.traffic;
  }

  /** Haydalayotgan mashina boshqa mashinalarga kirib ketmasin: itarib chiqarish, zarba, ezilish */
  collide(c) {
    const T = this.traffic;
    const A = obb(c.x, c.z, c.ry, c.kind, this._A);
    const B = this._B;
    const test = (o, type) => {
      if (o === c) return;
      const ox = o.x ?? o.pos?.x,
        oz = o.z ?? o.pos?.z;
      if (ox === undefined) return;
      const ddx = ox - c.x,
        ddz = oz - c.z;
      if (ddx * ddx + ddz * ddz > 196) return;
      // ko'prik/tepalikda balandlik farqi katta bo'lsa (biri yuqorida) — urilmaydi
      const oy = o.y ?? o.pos?.y ?? c.y;
      if (Math.abs(oy - c.y) > 1.6) return;
      obb(ox, oz, o.ry || 0, o.kind || 'sport', B);
      const hit = sat(A, B);
      if (hit) this._resolve(c, o, type, hit, A, B);
    };
    for (const m of T.moving) test(m, 'ai');
    for (const p of T._static || []) if (!p.garage) test(p, 'park');
    for (const r of T.remote || []) test(r, 'remote');
  }

  _resolve(c, o, type, hit, A, B) {
    const { depth, nx, nz } = hit;
    const mP = mass(c.kind);
    // turgan mashina qo'l tormozida (og'irroq), yo'ldagisi o'z yo'lidan deyarli chiqmaydi
    const mO = type === 'remote' ? 1e6 : type === 'ai' ? mass(o.kind) * 2.2 : mass(o.kind) * 1.5;
    // tezliklar
    const vPx = A.fx * c.speed,
      vPz = A.fz * c.speed;
    let vOx = 0,
      vOz = 0;
    if (type === 'ai') {
      vOx = Math.sin(o.ry) * o.speed;
      vOz = Math.cos(o.ry) * o.speed;
    } else if (type === 'park') {
      vOx = o.vx || 0;
      vOz = o.vz || 0;
    }
    // bir-biridan ajratish (turgan mashina ham biroz suriladi)
    const share = type === 'park' ? mO / (mP + mO) : 1;
    c.x += nx * (depth + 0.01) * share;
    c.z += nz * (depth + 0.01) * share;
    if (type === 'park') {
      o.x -= nx * (depth + 0.01) * (1 - share);
      o.z -= nz * (depth + 0.01) * (1 - share);
    }
    const closing = -((vPx - vOx) * nx + (vPz - vOz) * nz);
    if (closing <= 0.05) return;
    // zarba (impuls) va qaytish
    const e = 0.15;
    const j = ((1 + e) * closing) / (1 / mP + 1 / mO);
    const vx = vPx + (nx * j) / mP,
      vz = vPz + (nz * j) / mP;
    c.speed = vx * A.fx + vz * A.fz;
    // urilgan nuqta (o'yinchi mashinasi chetida, lokal): to'qnashuv tomoniga qarab
    const ln = nx * A.rx + nz * A.rz, // n lokal x (chap) bo'yicha
      fn = nx * A.fx + nz * A.fz; // n lokal z (old) bo'yicha
    const lx = clamp(-ln * 2.5, -1, 1) * A.hw,
      lz = clamp(-fn * 2.5, -1, 1) * A.hl;
    const cx = c.x + A.fx * lz + A.rx * lx,
      cz = c.z + A.fz * lz + A.rz * lx;
    // aylanish: zarba markazdan chetda bo'lsa mashina burilib ketadi
    const Fx = nx * j,
      Fz = nz * j;
    const I = (mP * (A.hl * A.hl + A.hw * A.hw)) / 3;
    c.yawV = clamp((c.yawV || 0) + ((cz - c.z) * Fx - (cx - c.x) * Fz) / I * 0.6, -3.5, 3.5);
    if (type === 'park') {
      o.vx = vOx - (nx * j) / mO;
      o.vz = vOz - (nz * j) / mO;
      const Io = (mO * (B.hl * B.hl + B.hw * B.hw)) / 3;
      o.vr = clamp((o.vr || 0) - ((cz - o.z) * Fx - (cx - o.x) * Fz) / Io * 0.6, -3, 3);
      this.loose.add(o);
    } else if (type === 'ai') {
      // yo'ldagi mashina to'xtaydi, biroz chetga suriladi va signal chaladi
      o.stun = Math.max(o.stun || 0, 2 + closing * 0.15);
      o.speed = Math.max(0, o.speed - (j / mO) * 1.5);
      const push = Math.min(1.1, (j / mO) * 0.09);
      o.kx = (o.kx || 0) - nx * push;
      o.kz = (o.kz || 0) - nz * push;
      o.kr = clamp((o.kr || 0) + (Math.random() - 0.5) * push * 0.5, -0.5, 0.5);
      o.wait = 3;
    }
    // urilgan mashinaning nuqtasi (uchqunlar uchun) va o'yinchi mashinasining ezilishi
    this.impact(c, lx, lz, ln, fn, closing, cx, cz);
    // yo'ldagi yoki turgan mashinani urib ketish — jarima
    if (type !== 'remote' && closing > 3.5 && this.fineT <= 0) {
      this.fineT = 8;
      this.street.world.hooks.onFine?.('crash', { speed: Math.round(closing * 3.6) });
    }
  }

  /** Devor/to'siqqa urilish: n — to'siqdan mashinaga qarab (dunyo), s — urilish tezligi */
  wall(c, nx, nz, s) {
    const A = obb(c.x, c.z, c.ry, c.kind, this._A);
    const ln = nx * A.rx + nz * A.rz,
      fn = nx * A.fx + nz * A.fz;
    const lx = clamp(-ln * 2.5, -1, 1) * A.hw,
      lz = clamp(-fn * 2.5, -1, 1) * A.hl;
    const cx = c.x + A.fx * lz + A.rx * lx,
      cz = c.z + A.fz * lz + A.rz * lx;
    // devor bo'ylab ishqalanib borsa — uchqun
    if (s > 2 && Math.abs(c.speed) > 4) this.fx.burst(cx, c.y + 0.35, cz, 2, 0.2);
    if (this.wallT > 0) return;
    if (s < 2.5) return;
    this.wallT = 0.35;
    this.impact(c, lx, lz, ln, fn, s, cx, cz);
  }

  /** Zarba: ovoz, uchqun, kuzov ezilishi, shikast */
  impact(c, lx, lz, dirx, dirz, s, wx, wz) {
    this.street.audio?.crash(s);
    if (s < 2.2) return;
    const k = clamp((s - 2) / 20, 0.04, 1);
    this.shake = Math.max(this.shake, k * 0.5);
    this.fx.burst(wx, c.y + 0.45, wz, Math.round(8 + k * 50), k, k > 0.4 ? 0.35 : 0);
    c.dmg = Math.min(100, (c.dmg || 0) + k * 26);
    if (!c.body) c.body = buildBody(this.traffic, c);
    const dl = Math.hypot(dirx, dirz) || 1;
    const S = c.body.S;
    const h = S.bus ? 0.9 : (S.c || 0.2) + 0.38;
    dentBody(c.body, this._v.set(lx, h, lz), this._d.set(dirx / dl, -0.05, dirz / dl).normalize(), k);
    // old/orqa tomondan kuchli urilsa — faralar yoki stop-chiroqlar sinadi
    if (k > 0.3 && Math.abs(lz) > c.body.S.L * 0.3) c.body[lz > 0 ? 'headBroken' : 'tailBroken'] = true;
    // kuchli zarbalardan keyin oyna yoriladi
    if (k > 0.35 || c.dmg > 55) c.body.u.crack.value = Math.min(1, c.body.u.crack.value + k * 0.9 + 0.1);
  }

  /** Har kadr: c — haydalayotgan mashina (yoki null) */
  update(dt, c) {
    this.wallT = Math.max(0, this.wallT - dt);
    this.fineT = Math.max(0, this.fineT - dt);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    // turtki yegan turgan mashinalar sirpanib to'xtaydi
    for (const p of this.loose) {
      const v = Math.hypot(p.vx || 0, p.vz || 0);
      if (v < 0.05 && Math.abs(p.vr || 0) < 0.05) {
        p.vx = p.vz = p.vr = 0;
        this.loose.delete(p);
        continue;
      }
      const dec = Math.min(v, 9 * dt);
      if (v > 0) {
        p.vx -= (p.vx / v) * dec;
        p.vz -= (p.vz / v) * dec;
      }
      const nx = p.x + p.vx * dt,
        nz = p.z + p.vz * dt;
      if (this.street.blocked(nx, nz, 1.1)) {
        p.vx *= -0.2;
        p.vz *= -0.2;
      } else {
        p.x = nx;
        p.z = nz;
      }
      p.ry += (p.vr || 0) * dt;
      p.vr = (p.vr || 0) * Math.exp(-3 * dt);
      p.y = groundY(p.x, p.z) + 0.03;
    }
    if (c) {
      // loy va chang: offroad, qishloq tuproq yo'llari va botqoq
      const v = Math.abs(c.speed);
      if (v > 0.5) {
        let rate = 0.0004;
        if (c.z >= FAR_SHORE) rate = 0.004;
        if (c.x > OFFROAD.x1 && c.x < OFFROAD.x2 && c.z > OFFROAD.z1) rate = 0.016;
        const wet = swampDepth(c.x, c.z);
        if (wet > 0) rate = 0.06 + wet * 0.2;
        c.dirt = Math.min(1, (c.dirt || 0) + rate * Math.min(1.5, v / 8) * dt);
      }
      if ((c.dirt || 0) > 0.1 && !c.body) c.body = buildBody(this.traffic, c);
      if (c.body) c.body.u.dirt.value = c.dirt || 0;
      // shikastlangan dvigateldan tutun
      if ((c.dmg || 0) > 45) {
        const k = (c.dmg - 45) / 55;
        this.smAcc = (this.smAcc || 0) + dt * (4 + k * 14);
        const S = SPECS[c.kind] || SPECS.sedan;
        const fx = Math.sin(c.ry),
          fz = Math.cos(c.ry);
        while (this.smAcc >= 1) {
          this.smAcc -= 1;
          const fwd = S.L / 2 - (S.bus ? 0.6 : 0.9);
          this.fx.puff(c.x + fx * fwd, c.y + (S.c || 0.2) + 0.75, c.z + fz * fwd, k, c.dmg > 78 ? 1 : 0);
        }
      }
    }
    this.fx.update(dt, this.street.world.engine.renderer);
  }
}
