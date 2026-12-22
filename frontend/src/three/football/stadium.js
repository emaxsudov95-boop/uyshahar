// SENSEY ARENA — futbol o'yini uchun to'liq o'lchamli stadion ichi (105 × 68 m): o'rilgan maysa, chiziqlar, to'rli darvozalar,
// ikki yarusli tribunalar, tom va projektorlar, LED reklama taxtalari, katta ekranlar, 11 minggacha muxlis.
// O'yin paytida shahar chizilmaydi (engine.focus) — hamma kuch stadionga qoladi.
// Lokal o'qlar: x — maydon bo'ylab, z — eni (kamera +z tomonda), y — yuqori, markaz — (0, 0, 0).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from '../builder.js';
import { matVariant } from '../materials.js';
import { addWeather } from '../weather.js';
import { rigAvatar } from '../avatarPose.js';
import { PITCH } from './pitch.js';

const P = PITCH;
const FONT = '"Exo 2", Manrope, Arial, sans-serif';

const canvas = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// ─────────── maysa ───────────
const GX = 62,
  GZ = 42; // maysa yarmi (chetlari bilan)
function pitchTexture(low) {
  const W = low ? 1536 : 3072,
    k = W / (GX * 2),
    H = Math.round(GZ * 2 * k);
  return canvas(W, H, (g) => {
    const X = (x) => (x + GX) * k,
      Z = (z) => (z + GZ) * k;
    g.fillStyle = '#46713a';
    g.fillRect(0, 0, W, H);
    // o'rim yo'llari: bo'ylama va ko'ndalang (katak naqsh)
    const n = 18,
      sw = (P.L * 2) / n;
    for (let i = -2; i < n + 2; i++) {
      g.fillStyle = i & 1 ? '#527f43' : '#426a37';
      g.fillRect(X(-P.L + i * sw), 0, sw * k + 1, H);
    }
    g.globalAlpha = 0.16;
    for (let i = -2; i < 14; i++) {
      g.fillStyle = i & 1 ? '#a3c884' : '#16350f';
      g.fillRect(0, Z(-P.W + i * 6.8), W, 6.8 * k + 1);
    }
    g.globalAlpha = 1;
    // mayda dog' va ezilgan joylar
    for (let i = 0; i < (low ? 9000 : 26000); i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(20,50,10,0.10)' : 'rgba(170,215,110,0.09)';
      const s = 1 + Math.random() * 3.5;
      g.fillRect(Math.random() * W, Math.random() * H, s, s * (0.5 + Math.random()));
    }
    for (const s of [-1, 1]) {
      const q = g.createRadialGradient(X(s * (P.L - 3)), Z(0), 0, X(s * (P.L - 3)), Z(0), 9 * k);
      q.addColorStop(0, 'rgba(120,125,60,0.30)');
      q.addColorStop(1, 'rgba(120,125,60,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
    }
    // chiziqlar
    g.strokeStyle = g.fillStyle = '#f4f7f0';
    g.lineWidth = Math.max(2, 0.12 * k);
    const rect = (x1, z1, x2, z2) => g.strokeRect(X(x1), Z(z1), (x2 - x1) * k, (z2 - z1) * k);
    const arc = (x, z, r, a, b) => {
      g.beginPath();
      g.arc(X(x), Z(z), r * k, a, b);
      g.stroke();
    };
    const dot = (x, z) => {
      g.beginPath();
      g.arc(X(x), Z(z), 0.12 * k, 0, 7);
      g.fill();
    };
    rect(-P.L, -P.W, P.L, P.W);
    g.beginPath();
    g.moveTo(X(0), Z(-P.W));
    g.lineTo(X(0), Z(P.W));
    g.stroke();
    arc(0, 0, 9.15, 0, 7);
    dot(0, 0);
    for (const s of [-1, 1]) {
      const x0 = s * P.L;
      rect(Math.min(x0, x0 - s * P.box), -P.boxW, Math.max(x0, x0 - s * P.box), P.boxW);
      rect(Math.min(x0, x0 - s * P.six), -P.sixW, Math.max(x0, x0 - s * P.six), P.sixW);
      dot(x0 - s * P.spot, 0);
      const a = Math.acos((P.box - P.spot) / 9.15);
      if (s > 0) arc(x0 - P.spot, 0, 9.15, Math.PI - a, Math.PI + a);
      else arc(x0 + P.spot, 0, 9.15, -a, a);
      for (const q of [-1, 1]) arc(x0, q * P.W, 1, s > 0 ? (q > 0 ? Math.PI : Math.PI / 2) : q > 0 ? -Math.PI / 2 : 0, s > 0 ? (q > 0 ? Math.PI * 1.5 : Math.PI) : q > 0 ? 0 : Math.PI / 2);
    }
  });
}

function grassMaterial(low) {
  const m = new THREE.MeshStandardMaterial({ map: pitchTexture(low), roughness: 0.92 });
  m.name = 'pitch';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 mP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nmP = position.xz;');
    addWeather(sh, 'mP', 0.3, 0.42);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 mP;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      // yaqindan qaraganda maysa tolalari ko'rinadi
      float gN = wxNoise(mP * vec2(38.0, 14.0)) * 0.55 + wxNoise(mP * vec2(90.0, 34.0)) * 0.45;
      float gF = smoothstep(46.0, 6.0, length(vViewPosition));
      diffuseColor.rgb *= 1.0 + (gN - 0.5) * 0.62 * gF;`
    );
  };
  m.customProgramCacheKey = () => 'pitch-1';
  return m;
}

// ─────────── tribuna shakli: yumaloq burchakli to'g'ri to'rtburchak ───────────
/** Maydondan d metr naridagi halqa nuqtasi: s — 0…1. Qaytaradi [x, z, nx, nz] (n — tashqariga) */
function ringPoint(d, s, out) {
  const hx = 45,
    hz = 26,
    r = 15 + d;
  const c = (Math.PI / 2) * r,
    L = 4 * (hx + hz) + 4 * c;
  let q = s * L;
  const seg = [
    [2 * hx, 0],
    [c, 1],
    [2 * hz, 0],
    [c, 1],
    [2 * hx, 0],
    [c, 1],
    [2 * hz, 0],
    [c, 1],
  ];
  const dirs = [
    [-hx, -hz - r, 1, 0, 0, -1],
    [hx, -hz, -Math.PI / 2],
    [hx + r, -hz, 0, 1, 1, 0],
    [hx, hz, 0],
    [hx, hz + r, -1, 0, 0, 1],
    [-hx, hz, Math.PI / 2],
    [-hx - r, hz, 0, -1, -1, 0],
    [-hx, -hz, Math.PI],
  ];
  for (let i = 0; i < 8; i++) {
    const [len, arc] = seg[i];
    if (q <= len || i === 7) {
      const D = dirs[i];
      if (arc) {
        const a = D[2] + (Math.min(q, len) / len) * (Math.PI / 2),
          nx = Math.cos(a),
          nz = Math.sin(a);
        out[0] = D[0] + nx * r;
        out[1] = D[1] + nz * r;
        out[2] = nx;
        out[3] = nz;
      } else {
        out[0] = D[0] + D[2] * q;
        out[1] = D[1] + D[3] * q;
        out[2] = D[4];
        out[3] = D[5];
      }
      return out;
    }
    q -= len;
  }
  return out;
}
const ringLen = (d) => 4 * 71 + 2 * Math.PI * (15 + d);

/** Halqa bo'ylab lenta: (d1, y1) → (d2, y2). uvK — tekstura takrori (metr) */
function band(d1, y1, d2, y2, uvK = 1, seg = 128, flip = false) {
  const pos = [],
    uv = [],
    a = [],
    b = [];
  const h = Math.hypot(d2 - d1, y2 - y1);
  for (let i = 0; i < seg; i++) {
    const s0 = i / seg,
      s1 = (i + 1) / seg;
    const p = [ringPoint(d1, s0, [...a]), ringPoint(d1, s1, [...a]), ringPoint(d2, s1, [...b]), ringPoint(d2, s0, [...b])];
    const q = [
      [p[0][0], y1, p[0][1]],
      [p[1][0], y1, p[1][1]],
      [p[2][0], y2, p[2][1]],
      [p[3][0], y2, p[3][1]],
    ];
    const L = ringLen(d1);
    const U = [
      [(s0 * L) / uvK, 0],
      [(s1 * L) / uvK, 0],
      [(s1 * L) / uvK, h / uvK],
      [(s0 * L) / uvK, h / uvK],
    ];
    for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      pos.push(...q[k]);
      uv.push(...U[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const TIERS = [
  { d: 0.5, y: 1.3, rows: 15, dep: 0.86, rise: 0.4 },
  { d: 15.5, y: 10.4, rows: 17, dep: 0.86, rise: 0.6 },
];

export class FootballStadium {
  constructor(engine) {
    this.engine = engine;
    this.low = engine.quality === 'low';
    this.group = new THREE.Group();
    this.group.name = 'football-stadium';
    this.t = 0;
    this._pitch();
    this._stands();
    this._goals();
    this._boards();
    this._screens();
  }

  _pitch() {
    const g = new THREE.PlaneGeometry(GX * 2, GZ * 2, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.pitch = new THREE.Mesh(g, grassMaterial(this.low));
    this.pitch.receiveShadow = true;
    this.group.add(this.pitch);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(260, 220).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.95 }));
    out.position.y = -0.06;
    this.group.add(out);
  }

  _stands() {
    const seat = canvas(256, 128, (g, w, h) => {
      g.fillStyle = '#23262e';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const x = i * 32 + 3;
        const grd = g.createLinearGradient(0, 14, 0, 104);
        grd.addColorStop(0, '#4a63d8');
        grd.addColorStop(1, '#22307e');
        g.fillStyle = grd;
        g.beginPath();
        g.roundRect(x, 16, 26, 92, 7);
        g.fill();
      }
    });
    seat.wrapS = seat.wrapT = THREE.RepeatWrapping;
    const seg = this.low ? 72 : 128;
    const seats = [],
      steps = [],
      dark = [],
      white = [];
    for (const T of TIERS) {
      for (let i = 0; i < T.rows; i++) {
        const d = T.d + i * T.dep,
          y = T.y + i * T.rise;
        steps.push(band(d, y, d + T.dep, y, 2, seg));
        seats.push(band(d + T.dep, y, d + T.dep, y + Math.max(0.46, T.rise), 1.7, seg)); // suyanchiqlar (orqadagi qator oldida)
      }
      const end = T.d + T.rows * T.dep,
        yE = T.y + T.rows * T.rise;
      dark.push(band(end + 0.05, yE, end + 0.05, yE + 3.4, 4, seg)); // orqa devor
      white.push(band(T.d - 0.02, T.y - (T === TIERS[0] ? 1.3 : 1.25), T.d - 0.02, T.y + 0.02, 4, seg)); // old bort
    }
    // yuqori yarus osti (VIP oynalar)
    const glass = [band(14.4, 7.6, 14.4, 9.2, 6, seg)];
    // tom: tepadan va ostidan
    const roofIn = 6,
      roofOut = 35;
    const roof = [band(roofIn, 27.2, roofOut, 30.4, 8, seg, true)];
    const under = [band(roofIn, 26.7, roofOut, 29.6, 8, seg)];
    white.push(band(roofIn - 0.02, 26.5, roofIn - 0.02, 27.4, 4, seg));
    dark.push(band(roofOut - 1, 8, roofOut - 1, 30, 8, seg));
    const add = (list, mat, shadow = false) => {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat);
      m.receiveShadow = shadow;
      m.matrixAutoUpdate = false;
      this.group.add(m);
      return m;
    };
    const D = THREE.DoubleSide;
    add(steps, new THREE.MeshStandardMaterial({ color: 0x565b66, roughness: 0.95 }));
    add(seats, new THREE.MeshStandardMaterial({ map: seat, roughness: 0.6, side: D }));
    add(dark, new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.8, side: D }));
    add(white, new THREE.MeshStandardMaterial({ color: 0xd9dde8, roughness: 0.55, side: D }));
    add(roof, new THREE.MeshStandardMaterial({ color: 0xe9ecf4, roughness: 0.5, side: D }));
    add(under, new THREE.MeshStandardMaterial({ color: 0x3a4052, roughness: 0.8, side: D }));
    this.vip = add(glass, new THREE.MeshStandardMaterial({ color: 0x1b2540, emissive: 0xffc98a, emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.4, side: D }));
    // tom chetidagi neon va projektorlar
    this.neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2f9c).multiplyScalar(2.2) });
    add([band(roofIn - 0.05, 26.3, roofIn - 0.05, 26.5, 4, seg), band(TIERS[1].d - 0.06, 9.35, TIERS[1].d - 0.06, 9.5, 4, seg)], this.neon).material.side = D;
    this.flood = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f8ff).multiplyScalar(5) });
    const lamps = [],
      ribs = [],
      a = [];
    const nL = 44;
    for (let i = 0; i < nL; i++) {
      ringPoint(roofIn + 0.9, (i + 0.5) / nL, a);
      const ry = Math.atan2(-a[2], -a[3]);
      for (let k = 0; k < 3; k++) {
        const g = new THREE.BoxGeometry(0.9, 0.5, 0.12);
        g.rotateX(0.75);
        g.translate((k - 1) * 1.02, 0, 0);
        g.rotateY(ry);
        g.translate(a[0], 26.15, a[1]);
        lamps.push(g);
      }
      if (i % 2) continue;
      const p = ringPoint(roofOut - 1, (i + 0.5) / nL, []);
      const rib = new THREE.BoxGeometry(0.4, 1.1, Math.hypot(p[0] - a[0], p[1] - a[1]));
      rib.rotateX(-Math.atan2(3, 28) * 1);
      rib.rotateY(Math.atan2(p[0] - a[0], p[1] - a[1]));
      rib.translate((p[0] + a[0]) / 2, 27.4, (p[1] + a[1]) / 2);
      ribs.push(rib);
    }
    add(lamps, this.flood);
    add(ribs, new THREE.MeshStandardMaterial({ color: 0xaab2c4, roughness: 0.45, metalness: 0.5 }));

    // tunnel, zaxira o'rindiqlari, burchak bayroqchalari
    const b = new Builder();
    const wh = matVariant('trimWhite', 0xf3f4f8),
      gl = 'glassRail',
      pk = matVariant('trimWhite', 0xff2f9c);
    for (const s of [-1, 1]) {
      b.box(wh, 13, 0.12, 2.1, s * 13, 2.25, 38.6);
      b.box(gl, 13, 2.1, 0.06, s * 13, 1.1, 39.6);
      for (const e of [-6.5, 6.5]) b.box(gl, 0.06, 2.1, 2.0, s * 13 + e, 1.1, 38.6);
      for (let i = 0; i < 11; i++) {
        b.box(pk, 0.62, 0.12, 0.6, s * 13 - 5.4 + i * 1.08, 0.55, 38.9);
        b.box(pk, 0.62, 0.75, 0.1, s * 13 - 5.4 + i * 1.08, 0.95, 39.25);
      }
    }
    b.box(matVariant('trimWhite', 0x10131c), 5, 2.9, 0.4, 0, 1.45, 42);
    b.box(pk, 5.4, 0.25, 0.5, 0, 3.0, 42);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.cyl(wh, 0.025, 0.025, 1.5, sx * P.L, 0.75, sz * P.W, 6);
        b.box(pk, 0.42, 0.3, 0.02, sx * (P.L - 0.21), 1.34, sz * P.W);
      }
    this.group.add(b.build({ name: 'arena-props' }));
  }

  _goals() {
    const post = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const net = canvas(128, 128, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 5;
      g.strokeRect(0, 0, w, w);
    });
    net.wrapS = net.wrapT = THREE.RepeatWrapping;
    this.nets = [];
    const geos = [];
    for (const s of [-1, 1]) {
      const x = s * P.L;
      for (const e of [-1, 1]) {
        const c = new THREE.CylinderGeometry(0.06, 0.06, P.bar + 0.06, 14);
        c.translate(x, (P.bar + 0.06) / 2, e * (P.goal + 0.06));
        geos.push(c);
        const r = new THREE.CylinderGeometry(0.03, 0.03, 2.7, 8);
        r.rotateZ(s * 0.424);
        r.translate(x + s * 1.45, 1.22, e * (P.goal + 0.06));
        geos.push(r);
      }
      const bar = new THREE.CylinderGeometry(0.06, 0.06, P.goal * 2 + 0.24, 14);
      bar.rotateX(Math.PI / 2);
      bar.translate(x, P.bar + 0.06, 0);
      geos.push(bar);
      // to'r: tepa, orqa va yon tomonlar — gol bo'lganda bo'rtadi
      const u = { hit: { value: new THREE.Vector3() }, amp: { value: 0 } };
      const m = new THREE.MeshStandardMaterial({ map: net, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9, opacity: 0.8 });
      m.userData.ownUV = true;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.hit = u.hit;
        sh.uniforms.amp = u.amp;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec3 hit;\nuniform float amp;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat nk = exp(-dot(position - hit, position - hit) * 0.9) * amp;\ntransformed.x += ${s.toFixed(1)} * nk;\ntransformed.y += nk * 0.25;`);
      };
      m.customProgramCacheKey = () => 'net' + s;
      const list = [];
      const pl = (w, h, f) => {
        const g = new THREE.PlaneGeometry(w, h, 18, 10);
        const uv = g.attributes.uv,
          p = g.attributes.position;
        for (let i = 0; i < uv.count; i++) {
          const a = uv.getX(i),
            b = uv.getY(i);
          uv.setXY(i, (a * w) / 0.14, (b * h) / 0.14);
          const q = f(a, b);
          p.setXYZ(i, q[0], q[1], q[2]);
        }
        g.computeVertexNormals();
        list.push(g);
      };
      const D0 = 0.9,
        D1 = 2.0; // tepada va pastda chuqurligi
      pl(P.goal * 2, P.bar, (a, b) => [x + s * (D1 + (D0 - D1) * b), b * P.bar, (a - 0.5) * 2 * P.goal]);
      pl(P.goal * 2, D0, (a, b) => [x + s * D0 * b, P.bar, (a - 0.5) * 2 * P.goal]);
      for (const e of [-1, 1]) pl(D1, P.bar, (a, b) => [x + s * a * (D1 + (D0 - D1) * b), b * P.bar, e * P.goal]);
      const mesh = new THREE.Mesh(mergeGeometries(list, false), m);
      mesh.renderOrder = 3;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.nets.push(u);
    }
    const g = new THREE.Mesh(mergeGeometries(geos.map((q) => q.toNonIndexed()), false), post);
    g.castShadow = true;
    this.group.add(g);
  }

  /** To'p to'rga urildi: side −1 (chap) yoki 1 (o'ng), lokal nuqta */
  shakeNet(side, x, y, z, k = 1) {
    const u = this.nets[side < 0 ? 0 : 1];
    u.hit.value.set(x, y, z);
    this.netAmp = [side < 0 ? 0 : 1, 0.75 * k, 0];
  }

  _boards() {
    const ads = [
      ['#e2231a', '#fff', 'SENSEY MARKET'],
      ['#0c0d1e', '#ff4fa3', 'SENSEY CITY'],
      ['#ffd43b', '#141414', 'SENSEY GO  TAKSI'],
      ['#0f4c81', '#fff', 'SENSEY OIL'],
      ['#5b3df0', '#fff', 'senseycity.uz'],
      ['#0b6b45', '#fff', 'QISHLOQ CHOYXONASI'],
      ['#ffffff', '#1670c9', "O'ZBEKISTON OLG'A!"],
      ['#20b2c8', '#fff', 'SENSEY BOATS'],
    ];
    const t = canvas(4096, 64, (g, w, h) => {
      const k = w / ads.length;
      ads.forEach(([bg, fg, s], i) => {
        g.fillStyle = bg;
        g.fillRect(i * k, 0, k, h);
        g.fillStyle = fg;
        g.font = `800 44px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(s, i * k + k / 2, h / 2 + 3, k - 40);
      });
    });
    t.wrapS = THREE.RepeatWrapping;
    this.adTex = t;
    const m = (this.adMat = new THREE.MeshBasicMaterial({ map: t }));
    const list = [];
    const side = (len, x, z, ry) => {
      const g = new THREE.PlaneGeometry(len, 0.95);
      const uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setX(i, (uv.getX(i) * len) / 60);
      g.rotateY(ry);
      g.translate(x, 0.5, z);
      list.push(g);
    };
    side(108, 0, -P.W - 4.2, 0);
    for (const s of [-1, 1]) for (const q of [-1, 1]) side(23, s * (P.L + 4.6), q * 19.5, (-s * Math.PI) / 2);
    side(40, -34, P.W + 4.2, Math.PI);
    side(40, 34, P.W + 4.2, Math.PI);
    this.group.add(new THREE.Mesh(mergeGeometries(list, false), m));
    const back = new THREE.Mesh(mergeGeometries(list.map((g) => g.clone()), false), new THREE.MeshStandardMaterial({ color: 0x15171d, side: THREE.BackSide }));
    this.group.add(back);
    // yuqori yarus old bortidagi LED halqa
    const ring = new THREE.Mesh(band(TIERS[1].d - 0.05, 9.6, TIERS[1].d - 0.05, 10.35, 1, this.low ? 72 : 128), m.clone());
    const uv = ring.geometry.attributes.uv,
      ys = ring.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 48, (ys.getY(i) - 9.6) / 0.75);
    ring.material.side = THREE.DoubleSide;
    ring.material.color.setScalar(0.85);
    this.group.add(ring);
  }

  _screens() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    this.scr = c.getContext('2d');
    this.scrTex = new THREE.CanvasTexture(c);
    this.scrTex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: this.scrTex });
    const fr = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.6 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 64, 20.6, -44);
      g.rotation.y = -s * 0.72;
      const a = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.5), m);
      const b = new THREE.Mesh(new THREE.BoxGeometry(15.8, 8.3, 0.5), fr);
      b.position.z = -0.3;
      g.add(a, b);
      this.group.add(g);
    }
    this.drawScreen({ code: 'SEN', color: '#ff2f9c' }, { code: 'ARN', color: '#5b6cff' }, 0, 0, 0);
  }

  /** Katta ekran: hisob va vaqt; txt — gol paytida katta yozuv */
  drawScreen(A, B, a, b, min, txt = '') {
    const g = this.scr,
      W = 1024,
      H = 512;
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#171a4a');
    grd.addColorStop(1, '#5a1450');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (txt) {
      g.fillStyle = '#ffd43b';
      g.font = `800 210px ${FONT}`;
      g.fillText(txt, W / 2, H / 2 - 30, W - 60);
      g.fillStyle = '#fff';
      g.font = `800 80px ${FONT}`;
      g.fillText(`${A.code} ${a} : ${b} ${B.code}`, W / 2, H - 80);
    } else {
      g.fillStyle = A.color;
      g.fillRect(60, 120, 290, 24);
      g.fillStyle = B.color;
      g.fillRect(W - 350, 120, 290, 24);
      g.fillStyle = '#fff';
      g.font = `800 130px ${FONT}`;
      g.fillText(A.code, 205, 230);
      g.fillText(B.code, W - 205, 230);
      g.font = `800 190px ${FONT}`;
      g.fillText(`${a}:${b}`, W / 2, 240);
      g.font = `700 72px ${FONT}`;
      g.fillStyle = '#ffd43b';
      g.fillText(`${min}'`, W / 2, 400);
    }
    this.scrTex.needsUpdate = true;
  }

  // ─────────── muxlislar ───────────
  /** Odam modellaridan old ko'rinish rasmlari (tik turgan va qo'l ko'targan) → minglab yengil "kartochka" */
  makeCrowd(people) {
    if (this.crowd || !people.types.length) return;
    const R = this.engine.renderer,
      n = people.types.length,
      CW = 128,
      CH = 256;
    const rt = new THREE.WebGLRenderTarget(n * CW, 2 * CH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 2.1));
    const d = new THREE.DirectionalLight(0xffffff, 1.7);
    d.position.set(1, 3, 3);
    sc.add(d);
    const cam = new THREE.OrthographicCamera(-0.5, 0.5, 2.0, 0, 0.1, 10);
    cam.position.set(0, 0, 5);
    const q = new THREE.Quaternion(),
      Z = new THREE.Vector3(0, 0, 1);
    const old = R.getRenderTarget(),
      col = R.getClearColor(new THREE.Color()),
      al = R.getClearAlpha(),
      ac = R.autoClear,
      sm = R.shadowMap.autoUpdate;
    R.shadowMap.autoUpdate = false;
    R.setRenderTarget(rt);
    R.setClearColor(0x000000, 0);
    R.clear();
    R.autoClear = false;
    for (let i = 0; i < n; i++) {
      const av = people.makeAvatar(i, 0);
      people.avatars.splice(people.avatars.indexOf(av), 1);
      const rig = rigAvatar(av);
      sc.add(av.obj);
      av.obj.visible = true;
      av.obj.traverse((o) => (o.frustumCulled = false));
      for (let p = 0; p < 2; p++) {
        av.idle?.setEffectiveWeight(1);
        av.walk.setEffectiveWeight(0);
        av.mixer.update(0.05);
        if (p)
          for (let k = 0; k < 2; k++) {
            rig.arm[k].quaternion.multiply(q.setFromAxisAngle(Z, -2.6));
            rig.fore[k].quaternion.multiply(q.setFromAxisAngle(Z, -0.3));
          }
        rt.viewport.set(i * CW, p * CH, CW, CH);
        rt.scissor.set(i * CW, p * CH, CW, CH);
        rt.scissorTest = true;
        R.setRenderTarget(rt);
        R.render(sc, cam);
      }
      sc.remove(av.obj);
    }
    rt.scissorTest = false;
    rt.viewport.set(0, 0, n * CW, 2 * CH);
    R.setRenderTarget(old);
    R.autoClear = ac;
    R.setClearColor(col, al);
    R.shadowMap.autoUpdate = sm;

    const pos = [],
      dat = [],
      a = [];
    const fill = this.low ? 0.4 : 0.94;
    for (const T of TIERS)
      for (let r = 0; r < T.rows; r++) {
        const dd = T.d + (r + 0.45) * T.dep,
          m = Math.floor(ringLen(dd) / 0.6);
        for (let j = 0; j < m; j++) {
          if (Math.random() > fill) continue;
          const s = (j + 0.5 + (Math.random() - 0.5) * 0.3) / m;
          ringPoint(dd, s, a);
          // zinapoya yo'laklari va tunnel ustida odam yo'q
          if ((s * 26) % 1 < 0.05) continue;
          if (T === TIERS[0] && r < 4 && Math.abs(a[0]) < 4 && a[1] > 0) continue;
          pos.push(a[0], T.y + r * T.rise - 0.42, a[1]);
          dat.push(Math.floor(Math.random() * n), Math.random(), Math.random(), a[0] < 0 ? 0 : 1);
        }
      }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 2, 0, -0.5, 2, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aDat', new THREE.InstancedBufferAttribute(new Float32Array(dat), 4));
    g.instanceCount = pos.length / 3;
    this.cu = { map: { value: rt.texture }, t: { value: 0 }, joy: { value: new THREE.Vector2(0, 0) }, cA: { value: new THREE.Color(1, 1, 1) }, cB: { value: new THREE.Color(1, 1, 1) }, lit: { value: 1 }, n: { value: n } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.cu,
      vertexShader: `
        attribute vec3 aPos; attribute vec4 aDat;
        uniform float t, n; uniform vec2 joy;
        varying vec2 vU; varying vec3 vK; varying float vS;
        void main() {
          float j = aDat.w < 0.5 ? joy.x : joy.y;
          // jamoa hujumda yoki gol urganda o'rnidan turib sakraydi
          float up = step(aDat.z, j * 1.15);
          float hop = up * abs(sin(t * (5.5 + aDat.y * 2.5) + aDat.y * 40.0)) * 0.34;
          vec3 c = (modelMatrix * vec4(aPos, 1.0)).xyz;
          vec2 f = normalize(cameraPosition.xz - c.xz);
          vec3 rt = vec3(f.y, 0.0, -f.x);
          float sway = sin(t * 1.3 + aDat.y * 30.0) * 0.03;
          vec3 p = c + rt * (position.x * 0.98 + sway * position.y) + vec3(0.0, position.y * 0.92 + hop + up * 0.34, 0.0);
          vU = vec2((aDat.x + position.x + 0.5) / n, (position.y / 2.0 + (up > 0.5 && fract(aDat.y * 7.0 + t * 0.4) < 0.75 ? 1.0 : 0.0)) * 0.5);
          vK = vec3(aDat.y, aDat.z, aDat.w);
          vS = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 cA, cB; uniform float lit;
        varying vec2 vU; varying vec3 vK; varying float vS;
        void main() {
          vec4 c = texture2D(map, vU);
          if (c.a < 0.5) discard;
          vec3 k = c.rgb / max(c.a, 0.01);
          // ko'ylak rangi: muxlislarning ko'pi jamoa rangida
          float shirt = smoothstep(0.92, 0.98, vS) * smoothstep(1.52, 1.46, vS);
          float g = dot(k, vec3(0.35, 0.5, 0.15));
          vec3 team = vK.z < 0.5 ? cA : cB;
          vec3 own = 0.5 + 0.5 * cos(6.283 * (vK.x + vec3(0.0, 0.33, 0.67)));
          vec3 tint = vK.y < 0.62 ? team : mix(vec3(0.75), own, 0.55);
          k = mix(k, tint * (0.35 + g * 1.5), shirt * 0.86);
          gl_FragColor = vec4(k * lit * (0.82 + 0.3 * vK.x), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.crowd = new THREE.Mesh(g, m);
    this.crowd.frustumCulled = false;
    this.group.add(this.crowd);
  }

  /** Muxlislar ko'ylagi jamoalar rangida: chapda — A, o'ngda — B */
  setColors(a, b) {
    this.cu?.cA.value.setHex(a);
    this.cu?.cB.value.setHex(b);
  }

  /** joyA/joyB — 0…1 hayajon; night — tun (projektorlar yoniq) */
  update(dt, joyA, joyB, night) {
    this.t += dt;
    this.adTex.offset.x = (this.adTex.offset.x + dt * 0.018) % 1;
    if (this.cu) {
      this.cu.t.value = this.t;
      this.cu.joy.value.set(joyA, joyB);
      this.cu.lit.value = night ? 0.4 : 0.85; // maydon yorqinroq, tribuna biroz soyada
    }
    this.flood.color.setScalar(night ? 5 : 1.3);
    this.neon.color.setHex(0xff2f9c).multiplyScalar(night ? 2.2 : 0.8);
    this.adMat.color.setScalar(night ? 1 : 1.25);
    if (this.netAmp) {
      const [i, a, t] = this.netAmp;
      const nt = (this.netAmp[2] = t + dt);
      this.nets[i].amp.value = a * Math.exp(-nt * 2.6) * Math.cos(nt * 9);
      if (nt > 2) {
        this.nets[i].amp.value = 0;
        this.netAmp = null;
      }
    }
  }
}
