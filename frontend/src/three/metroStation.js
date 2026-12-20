// Metro bekati: ko'chadagi kirish (soyabon, zina), yo'lak, chipta zali, platforma va tunnel bo'lagi.
// Hamma bekat bitta rejada: lokal o'qlar — u (x bo'ylab, zal tomonga musbat), v (z bo'ylab). Bezagi — har bekatda o'zgacha.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { canvasMat } from './city.js';
import { METRO, STATIONS } from './layout.js';
import { mat, matVariant, nightGlow } from './materials.js';

export const { P, H, TRACK, HALF, ST, HALL, SW, SL } = METRO;
export const U2 = HALF + ST; // platforma zinasining yuqori uchi = zal boshi
export const U3 = U2 + HALL; // zal oxiri
export const SHAFT = 2.6; // platforma zinasining yarim kengligi
export const HALLW = 5; // zalning yarim kengligi
export const GATE = 43.2; // turniketlar chizig'i
export const LANES_V = [-1.95, -0.65, 0.65, 1.95];
export const BED = P - 1.15; // temir yo'l tagi
export const TUBE = 1.95; // tunnel yarim kengligi
export const SEG = 6; // tunnel bo'lagining uzunligi
const CEIL = P + 3.9;
const VIA_U = U2 + 8.4; // yon yo'lak zaldan shu joyda chiqadi (layout.js dagi via)
const font = (w, px) => `${w} ${px}px Manrope, "Segoe UI", Arial, sans-serif`;

const THEMES = [
  { accent: '#159aa6', deep: '#0a4e63', pale: '#e9f6f5', gold: '#d9b25f', floor: 'marble', col: 0xeef1f0, wall: 0xe4eeec, band: 0x159aa6, round: true },
  { accent: '#2f9e57', deep: '#12472c', pale: '#f0f6ec', gold: '#f2c14e', floor: 'floorStone', col: 0xdfe4e2, wall: 0xe7ece4, band: 0x2f9e57, round: false },
  { accent: '#c8812f', deep: '#5c2f16', pale: '#fbf1de', gold: '#e9c46a', floor: 'marble', col: 0xe7d3b1, wall: 0xf0e4cd, band: 0xb9782f, round: true },
  { accent: '#2459b8', deep: '#0f2a66', pale: '#eef3fb', gold: '#e0b64e', floor: 'marble', col: 0xf2f2ee, wall: 0xdfe8f6, band: 0x2459b8, round: true },
  { accent: '#5a6b86', deep: '#151c28', pale: '#dfe5ee', gold: '#9fd0ff', floor: 'floorStone', col: 0x8d97a6, wall: 0xc9d0da, band: 0x2b3648, round: false },
];

const solidMat = (color, o = {}) => {
  const { noCast, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...rest });
  if (noCast) m.userData.noCast = true;
  return m;
};
let _c = null;
/** Hamma bekatlarda bir xil materiallar */
export function common() {
  if (_c) return _c;
  return (_c = {
    ceil: solidMat(0xe9e8e3, { roughness: 0.95, noCast: true }),
    ceilDark: solidMat(0x6d7075, { roughness: 0.95, noCast: true }),
    glow: solidMat(0xffffff, { emissive: 0xfff1da, emissiveIntensity: 2.6, noCast: true }),
    glowCool: solidMat(0xffffff, { emissive: 0xeaf4ff, emissiveIntensity: 2.4, noCast: true }),
    bed: matVariant('concreteDark', 0x4a4a4c),
    dark: matVariant('concreteDark', 0x3b3c40),
    tube: matVariant('concreteDark', 0x57585c),
    rib: matVariant('concreteDark', 0x47484c),
    rail: matVariant('steel', 0x9a9da2, { roughness: 0.35 }),
    granite: matVariant('floorStone', 0x8a8c90),
    tactile: solidMat(0xe9b824, { roughness: 0.8 }),
    edge: solidMat(0xf2f2ee, { roughness: 0.7 }),
    steel: matVariant('steel', 0xc6cacf, { roughness: 0.3 }),
    glass: matVariant('glassInterior', 0xbfd2d8, { opacity: 0.24, side: THREE.DoubleSide }),
    black: matVariant('frameBlack', 0x1c1f23, { roughness: 0.45, metalness: 0.4 }),
    info: infoMat(),
  });
}

// ─────────── umumiy rasm: chiziq sxemasi, "M" belgisi, yozuvlar ───────────
export const INFO = { w: 1024, h: 640 };
function infoMat() {
  const m = canvasMat(
    INFO.w,
    INFO.h,
    (g, w) => {
      // 0…256 — chiziq sxemasi
      g.fillStyle = '#f7f8fa';
      g.fillRect(0, 0, w, 256);
      g.fillStyle = '#e0353b';
      g.fillRect(0, 0, w, 44);
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.font = font(800, 28);
      g.fillText('SENSEY METRO · YANGI SHAHAR — BIZNES MARKAZ', w / 2, 24);
      g.strokeStyle = '#e0353b';
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(90, 130);
      g.lineTo(w - 90, 130);
      g.stroke();
      STATIONS.forEach((s, i) => {
        const x = 90 + ((w - 180) * i) / (STATIONS.length - 1);
        g.beginPath();
        g.arc(x, 130, 19, 0, 7);
        g.fillStyle = '#fff';
        g.fill();
        g.lineWidth = 8;
        g.stroke();
        g.fillStyle = '#1b2430';
        g.font = font(800, 27);
        g.fillText(s.name, x, i % 2 ? 84 : 186, 190);
      });
      // 256…448 — "M" va METRO
      g.fillStyle = '#e0353b';
      g.fillRect(0, 256, w, 192);
      g.fillStyle = '#fff';
      g.font = font(900, 176);
      g.fillText('M', 110, 362);
      g.textAlign = 'left';
      g.font = font(900, 120);
      g.fillText('METRO', 250, 360);
      // 448…544 — KASSA, 544…640 — turniket ko'rsatmasi
      g.fillStyle = '#14325c';
      g.fillRect(0, 448, w, 96);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = font(900, 64);
      g.fillText("KASSA · YO'L HAQI $3", w / 2, 500);
      g.fillStyle = '#0e1116';
      g.fillRect(0, 544, w, 96);
      g.fillStyle = '#6dff8f';
      g.font = font(800, 50);
      g.fillText('▲  POYEZDLARGA  ▲', w / 2, 594);
    },
    0.55
  );
  return m;
}

/** To'qqizinchi asr naqqoshligidagidek sakkiz qirrali yulduzlar (girih) */
function girih(g, x, y, s, n, T) {
  g.save();
  g.beginPath();
  g.rect(x, y, s, s);
  g.clip();
  g.fillStyle = T.deep;
  g.fillRect(x, y, s, s);
  const c = s / n;
  const star = (cx, cy, r, color, k = 0.7654) => {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        q = i % 2 ? r * k : r;
      g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const cx = x + (i + 0.5) * c,
        cy = y + (j + 0.5) * c;
      star(cx, cy, c * 0.52, T.accent);
      star(cx, cy, c * 0.42, T.pale);
      star(cx, cy, c * 0.34, T.deep);
      star(cx, cy, c * 0.26, T.gold, 0.5);
      g.beginPath();
      g.arc(cx, cy, c * 0.08, 0, 7);
      g.fillStyle = T.pale;
      g.fill();
      star(x + i * c, y + j * c, c * 0.2, T.gold, 0.5);
      star(x + i * c, y + j * c, c * 0.12, T.accent);
    }
  g.restore();
}

const TEX = 1024;
/** Bekat rasmi: nomi, yo'nalishlar, chiqish, naqsh va devoriy rasm */
function stationMat(s, T) {
  return canvasMat(
    TEX,
    TEX,
    (g, w) => {
      const bar = (y, h, bg, text, size, color = '#fff', align = 'center') => {
        g.fillStyle = bg;
        g.fillRect(0, y, w, h);
        g.fillStyle = color;
        g.textAlign = align;
        g.textBaseline = 'middle';
        g.font = font(900, size);
        g.fillText(text, align === 'center' ? w / 2 : 40, y + h / 2 + 4, w - 80);
      };
      bar(0, 150, T.deep, s.name.toUpperCase(), 104);
      g.fillStyle = T.gold;
      g.fillRect(0, 0, w, 8);
      g.fillRect(0, 142, w, 8);
      bar(150, 90, '#11151b', 'BIZNES MARKAZ TOMON  ►', 56, '#ffd76a');
      bar(240, 90, '#11151b', '◄  YANGI SHAHAR TOMON', 56, '#ffd76a');
      bar(330, 90, '#0d7a43', "KO'CHAGA CHIQISH  ▲", 58);
      bar(420, 92, T.accent, `SENSEY METRO · ${s.name}`, 46);
      girih(g, 0, 512, 512, 4, T);
      // devoriy rasm: katta gul (shamsa)
      const cx = 768,
        cy = 768;
      const gr = g.createRadialGradient(cx, cy, 20, cx, cy, 360);
      gr.addColorStop(0, T.accent);
      gr.addColorStop(1, T.deep);
      g.fillStyle = gr;
      g.fillRect(512, 512, 512, 512);
      for (let k = 5; k >= 1; k--) {
        const r = k * 46;
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8 + (k % 2) * (Math.PI / 16);
          g.save();
          g.translate(cx, cy);
          g.rotate(a);
          g.beginPath();
          g.moveTo(r * 0.35, 0);
          g.quadraticCurveTo(r * 0.75, r * 0.26, r, 0);
          g.quadraticCurveTo(r * 0.75, -r * 0.26, r * 0.35, 0);
          g.fillStyle = [T.gold, T.pale, T.accent][(k + i) % 3];
          g.fill();
          g.lineWidth = 2;
          g.strokeStyle = T.deep;
          g.stroke();
          g.restore();
        }
      }
      g.beginPath();
      g.arc(cx, cy, 24, 0, 7);
      g.fillStyle = T.gold;
      g.fill();
      g.lineWidth = 12;
      g.strokeStyle = T.gold;
      g.strokeRect(526, 526, 484, 484);
    },
    0.3
  );
}
const R_NAME = [0, 0, TEX, 150],
  R_EAST = [0, 150, TEX, 90],
  R_WEST = [0, 240, TEX, 90],
  R_EXIT = [0, 330, TEX, 90],
  R_GIRIH = [0, 512, 512, 512],
  R_MURAL = [512, 512, 512, 512];

/** Rasmning (px) bo'lagi tushirilgan tekislik */
export function picPlane(w, h, [x, y, rw, rh], tw = TEX, th = TEX) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * rw) / tw, 1 - (y + (1 - uv.getY(k)) * rh) / th);
  return geo;
}

/** Profil (v, y nuqtalar) bo'ylab cho'zilgan sirt. v o'sib borsa — ichi pastga qaraydi */
export function sweep(pts, u1, u2) {
  const geo = new THREE.BufferGeometry();
  const pos = [],
    idx = [];
  pts.forEach(([v, y], i) => {
    pos.push(u1, y, v, u2, y, v);
    if (i) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
const arc = (v1, v2, y1, y2, rise, n = 12) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    return [v1 + (v2 - v1) * k, y1 + (y2 - y1) * k + rise * Math.sin(Math.PI * k)];
  });
/** Tunnel kesimi (poyezd o'qiga nisbatan): tik devor va gumbaz */
const tubeProfile = () => {
  const out = [[-TUBE, BED], [-TUBE, P + 0.9]];
  for (let i = 1; i < 12; i++) {
    const a = Math.PI - (i * Math.PI) / 12;
    out.push([Math.cos(a) * TUBE, P + 0.9 + Math.sin(a) * 2.15]);
  }
  out.push([TUBE, P + 0.9], [TUBE, BED]);
  return out;
};

/** Tunnelning bir bo'lagi (6 m): poyezd ichidan ham, platformadan ham shu ko'rinadi. 180° burilganda ham bir xil */
export function tunnelModel() {
  const C = common();
  const b = new Builder();
  const h = SEG / 2;
  b.add(sweep(tubeProfile(), -h, h), C.tube);
  for (const u of [-h + 0.15, -1, 1, h - 0.15]) {
    // tyubing halqalari
    const p = tubeProfile().map(([v, y]) => [v * 0.965, y > P + 0.9 ? P + 0.9 + (y - P - 0.9) * 0.965 : y]);
    b.add(sweep(p, u - 0.11, u + 0.11), C.rib);
  }
  b.flat(C.bed, SEG, 2 * TUBE, 0, BED, 0);
  for (const q of [-1, 1]) {
    b.box(C.rail, SEG, 0.15, 0.07, 0, BED + 0.1, q * 0.76);
    for (let i = 0; i < 3; i++) b.box(C.black, SEG, 0.05, 0.06, 0, P + 0.15 + i * 0.16, q * (TUBE - 0.06)); // kabellar
    b.box(C.glowCool, 0.9, 0.09, 0.07, 0, P + 1.55, q * (TUBE - 0.1)); // tunnel chirog'i
    b.box(C.black, 1.0, 0.16, 0.05, 0, P + 1.55, q * (TUBE - 0.05));
  }
  for (let i = 0; i < 8; i++) b.box(C.dark, 0.24, 0.06, 2.4, -h + (i + 0.5) * 0.75, BED + 0.02, 0);
  return b.build({ name: 'metro-tunnel' });
}

// ─────────────────────────── Bekat ───────────────────────────
export class Station {
  constructor(s, i) {
    this.s = s;
    this.i = i;
    this.name = s.name;
    this.T = THEMES[s.theme];
    const h = (this.h = s.hall);
    this.f = { x: s.x, y: P, z: s.z, ry: h > 0 ? 0 : Math.PI };
    const m = s.mouth;
    this.mu = (m.x - s.x) * h; // ko'cha zinasining pastki uchi
    this.mv = (m.z - s.z) * h;
    this.md = m.dir * h; // yuqoriga yo'nalish (u bo'ylab)
    this.side = s.via.length ? Math.sign(this.mv) : 0; // yon yo'lak qaysi tomonda (0 — to'g'ri davom etadi)
    const sg = this.side;
    const st = { k: 'street', u1: Math.min(this.mu, this.mu + this.md * SL), u2: Math.max(this.mu, this.mu + this.md * SL), v1: this.mv - SW, v2: this.mv + SW };
    // yuriladigan joylar (lokal to'rtburchaklar)
    this.rects = [
      { k: 'platform', u1: -HALF + 0.1, u2: HALF, v1: -5.5, v2: 5.5 },
      { k: 'shaft', u1: HALF, u2: U2, v1: -SHAFT, v2: SHAFT },
      { k: 'hall', u1: U2, u2: U3, v1: -HALLW, v2: HALLW },
      ...(sg
        ? [
            { k: 'leg1', u1: VIA_U - SW, u2: VIA_U + SW, v1: Math.min(sg * HALLW, this.mv + sg * SW), v2: Math.max(sg * HALLW, this.mv + sg * SW) },
            { k: 'leg2', u1: this.mu, u2: VIA_U + SW, v1: this.mv - SW, v2: this.mv + SW },
          ]
        : [{ k: 'leg2', u1: U3, u2: this.mu, v1: -SW, v2: SW }]),
      st,
    ];
    // to'siqlar (lokal)
    this.solids = [];
    const box = (u1, u2, v1, v2) => this.solids.push({ u1, u2, v1, v2 });
    for (let k = 0; k < 10; k++) for (const q of [-1, 1]) box(-27.38 + 6 * k, -26.62 + 6 * k, q * 3.2 - 0.38, q * 3.2 + 0.38);
    this.benches = [-21, -9, 3, 15];
    for (const u of this.benches) box(u - 0.95, u + 0.95, -0.46, 0.46);
    for (const q of [-1, 1]) box(GATE - 0.06, GATE + 0.06, Math.min(q * 2.73, q * HALLW), Math.max(q * 2.73, q * HALLW));
    for (let k = 0; k < 5; k++) box(GATE - 0.65, GATE + 0.65, -2.6 + 1.3 * k - 0.13, -2.6 + 1.3 * k + 0.13);
    this.boothSide = sg ? -sg : -1;
    const bs = this.boothSide;
    box(49.6, 53.2, Math.min(bs * 3.5, bs * HALLW), Math.max(bs * 3.5, bs * HALLW)); // kassa
    box(45.6, 47.7, Math.min(bs * 4.35, bs * HALLW), Math.max(bs * 4.35, bs * HALLW)); // chipta avtomatlari
    this.gates = LANES_V.map((v) => ({ v, open: 0, until: 0 }));
    /** Skameyka va kassa — odam o'tiradigan "salon" (cabin.js) */
    this.ground = (x, z) => this.floor(x, z);
    this.bench = { f: this.f, spec: { floor: 0, hw: 99 }, taken: new Set(), ground: this.ground, seats: [] };
    for (const u of this.benches) for (const du of [-0.5, 0.5]) for (const q of [-1, 1]) this.bench.seats.push({ x: u + du, z: q * 0.2, ry: q > 0 ? 0 : Math.PI, h: 0.45 });
    this.booth = { f: { ...this.f, y: H }, spec: { floor: 0, hw: 99 }, taken: new Set(), ground: this.ground };
    // yo'lak, zal va platforma chiroqlari: o'yinchiga eng yaqin uchtasi haqiqiy chiroq bo'ladi
    this.lamps = [];
    const lamp = (u, v, y) => {
      const w = this.toW(u, v);
      this.lamps.push(new THREE.Vector3(w.x, y, w.z));
    };
    for (let u = -24; u <= 24; u += 6) lamp(u, 0, P + 3.7);
    lamp(34.8, 0, -4.2);
    for (const u of [42, 47.5, 53]) lamp(u, 0, H + 2.6);
    if (sg) for (let v = HALLW + 4; v < Math.abs(this.mv); v += 5) lamp(VIA_U, sg * v, H + 2.4);
    for (let u = Math.min(this.mu, VIA_U) + 2; u < Math.max(this.mu, sg ? VIA_U : U3); u += 5) if (sg || u > U3) lamp(u, this.mv, H + 2.4);
  }

  toW(u, v, out = {}) {
    out.x = this.s.x + u * this.h;
    out.z = this.s.z + v * this.h;
    return out;
  }
  u(x) {
    return (x - this.s.x) * this.h;
  }
  v(z) {
    return (z - this.s.z) * this.h;
  }

  /** Nuqta qaysi qismda (lokal) */
  rectAt(u, v, pad = 0) {
    for (const r of this.rects) if (u > r.u1 - pad && u < r.u2 + pad && v > r.v1 - pad && v < r.v2 + pad) return r;
    return null;
  }

  level(r, u) {
    if (r.k === 'platform') return P;
    if (r.k === 'shaft') return P + ((H - P) * (u - HALF)) / ST;
    if (r.k === 'street') return H + (this.s.top - H) * Math.min(1, Math.max(0, ((u - this.mu) * this.md) / SL));
    return H;
  }

  /** Yer osti polining balandligi (dunyo koordinatasi) */
  floor(x, z) {
    const u = this.u(x),
      v = this.v(z);
    const r = this.rectAt(u, v, 0.02);
    return r ? this.level(r, u) : Math.abs(u) < HALF + 1 ? P : H;
  }

  /** Devor, ustun, turniket: shu nuqtaga o'tib bo'lmaydimi (r — yelka radiusi) */
  solid(x, z, r) {
    const u = this.u(x),
      v = this.v(z);
    for (const a of [-r, r]) for (const c of [-r, r]) if (!this.rectAt(u + a, v + c, 0.001)) return true;
    for (const b of this.solids) if (u > b.u1 - r && u < b.u2 + r && v > b.v1 - r && v < b.v2 + r) return true;
    if (Math.abs(u - GATE) < r + 0.05) {
      const g = this.gates.find((q) => Math.abs(q.v - v) < 0.5);
      if (g && g.open < 0.6) return true;
    }
    return false;
  }

  /** Zinadan chiqib ketadigan odam yo'li (platformadagi joydan) */
  pathUp(u, sd) {
    const g = Math.max(-24, Math.min(24, Math.round(u / 6) * 6));
    const L = [[g, sd * 4.3], [g, sd * 1.6], [28.6, sd * 1.2], [U2 + 0.3, sd * 1.1], [GATE - 1.1, sd * 0.65], [GATE + 1.2, sd * 0.65], [VIA_U, 0]];
    if (this.side) L.push([VIA_U, this.side * Math.min(Math.abs(this.mv) - 1, HALLW + 5)]);
    else L.push([U3 + 6, 0]);
    return L.map(([a, c]) => this.toW(a, c));
  }
  /** Zaldan platformadagi joyga */
  pathDown(u, sd, v) {
    const g = Math.max(-24, Math.min(24, Math.round(u / 6) * 6));
    return [[U2 + 0.3, sd * 1.1], [28.6, sd * 1.2], [g, sd * 1.6], [g, sd * 4.2], [u, v]].map(([a, c]) => this.toW(a, c));
  }

  // ─────────── yer osti qismi ───────────
  build() {
    if (this.group) return this.group;
    const C = common(),
      T = this.T;
    const pic = stationMat(this.s, T);
    const wall = matVariant('wallTile', T.wall, { roughness: 0.28 });
    const band = solidMat(new THREE.Color(T.band).getHex(), { roughness: 0.35 });
    const gold = solidMat(T.gold, { roughness: 0.3, metalness: 0.85 });
    const column = matVariant('marble', T.col, { roughness: 0.25 });
    const floor = mat(T.floor);
    // shiftdagi bezaklar polga soya tashlamasin
    const up = (m) => {
      const c = m.clone();
      c.userData = { ...m.userData, noCast: true };
      return c;
    };
    const goldUp = up(gold),
      bandUp = up(band),
      beam = up(column);
    pic.userData.noCast = true;
    const b = new Builder();
    b.push(this.s.x, 0, this.s.z, this.f.ry);
    const bx = (m, u1, u2, y1, y2, v1, v2) => b.box(m, u2 - u1, y2 - y1, v2 - v1, (u1 + u2) / 2, (y1 + y2) / 2, (v1 + v2) / 2);
    /** Koshinli devor: pastda granit, o'rtada rangli chiziq */
    const tiled = (u1, u2, v1, v2, y0, y1) => {
      const du = u2 - u1 > v2 - v1 ? 0 : 0.012,
        dv = du ? 0 : 0.012;
      bx(C.granite, u1 - du, u2 + du, y0, y0 + 0.2, v1 - dv, v2 + dv);
      bx(wall, u1, u2, y0 + 0.2, y1, v1, v2);
      bx(band, u1 - du * 0.6, u2 + du * 0.6, y0 + 1.2, y0 + 1.34, v1 - dv * 0.6, v2 + dv * 0.6);
    };
    const sign = (rect, w, h, u, y, v, ry) => b.add(picPlane(w, h, rect), pic, { x: u, y, z: v, ry });
    const info = (rect, w, h, u, y, v, ry) => b.add(picPlane(w, h, rect, INFO.w, INFO.h), C.info, { x: u, y, z: v, ry });

    // ── platforma ──
    bx(floor, -HALF, HALF, P - 0.12, P, -5.5, 5.5);
    bx(C.dark, -HALF, HALF, BED, P - 0.12, -5.42, 5.42);
    // pol naqshi: granit yo'laklar va o'rtadagi romblar
    b.flat(C.granite, 2 * HALF, 0.16, 0, P + 0.003, 0);
    for (let k = 0; k < 10; k++) {
      const sq = new THREE.PlaneGeometry(1.5, 1.5);
      for (const [m, w, y] of [[C.granite, 1, 0.004], [bandUp, 0.8, 0.006], [floor, 0.62, 0.008]]) b.add(sq.clone().scale(w, w, 1).rotateZ(Math.PI / 4), m, { x: -27 + 6 * k, y: P + y, z: 0, rx: -Math.PI / 2 });
      b.flat(C.granite, 0.16, 6.4, -24 + 6 * Math.min(k, 8), P + 0.003, 0);
    }
    for (const q of [-1, 1]) {
      b.flat(C.granite, 2 * HALF, 0.95, 0, P + 0.003, q * 3.2);
      b.flat(C.tactile, 2 * HALF, 0.34, 0, P + 0.004, q * 4.86);
      b.flat(C.edge, 2 * HALF, 0.16, 0, P + 0.004, q * 5.4);
      // relslar
      b.flat(C.bed, 2 * HALF, 3.8, 0, BED, q * 7.3);
      for (const e of [-1, 1]) bx(C.rail, -HALF, HALF, BED + 0.02, BED + 0.17, q * TRACK + e * 0.76 - 0.035, q * TRACK + e * 0.76 + 0.035);
      for (let i = 0; i < 80; i++) b.box(C.dark, 0.24, 0.06, 2.4, -HALF + (i + 0.5) * 0.75, BED + 0.02, q * TRACK);
      // yo'l ortidagi devor: granit, koshin, naqshli lavhalar va bekat nomi
      const v = q * 9.2;
      const w = (m, y1, y2, d = 0) => bx(m, -HALF, HALF, y1, y2, Math.min(v, v + q * 0.3) - (q > 0 ? d : 0), Math.max(v, v + q * 0.3) + (q < 0 ? d : 0));
      w(C.dark, BED, P + 0.1);
      w(wall, P + 0.1, CEIL + 0.2);
      w(band, P + 0.1, P + 0.24, 0.02);
      w(band, P + 2.62, P + 2.72, 0.02);
      const face = q > 0 ? Math.PI : 0;
      for (let k = 0; k < 5; k++) {
        const u = -24 + 12 * k;
        sign(R_NAME, 5.2, 0.76, u, P + 2.0, q * 9.17, face);
        if (k < 4) {
          b.box(gold, 2.5, 2.0, 0.05, u + 6, P + 1.5, q * 9.185);
          sign(R_GIRIH, 2.34, 1.84, u + 6, P + 1.5, q * 9.155, face);
        }
      }
      // yon neflar shifti va chiroqlari
      b.add(sweep(q > 0 ? arc(3.2, 9.22, CEIL - 0.02, CEIL - 0.1, 0.5) : arc(-9.22, -3.2, CEIL - 0.1, CEIL - 0.02, 0.5), -HALF, HALF), C.ceil);
      for (let k = 0; k < 10; k++) bx(C.glow, -28.6 + 6 * k, -25.4 + 6 * k, CEIL + 0.36, CEIL + 0.42, q * 6.1 - 0.12, q * 6.1 + 0.12);
      // ustunlar qatori ustidagi to'sin
      bx(beam, -HALF, HALF, CEIL - 0.32, CEIL + 0.06, q * 3.2 - 0.42, q * 3.2 + 0.42);
      bx(goldUp, -HALF, HALF, CEIL - 0.36, CEIL - 0.31, q * 3.2 - 0.44, q * 3.2 + 0.44);
      for (let k = 0; k < 10; k++) {
        const u = -27 + 6 * k;
        bx(C.granite, u - 0.44, u + 0.44, P, P + 0.28, q * 3.2 - 0.44, q * 3.2 + 0.44);
        if (T.round) {
          b.cyl(column, 0.33, 0.36, CEIL - P - 0.9, u, P + 0.28 + (CEIL - P - 0.9) / 2, q * 3.2, 20);
          b.cyl(gold, 0.39, 0.36, 0.08, u, P + 0.34, q * 3.2, 20);
          b.cyl(column, 0.56, 0.33, 0.36, u, CEIL - 0.48, q * 3.2, 20);
          b.cyl(gold, 0.36, 0.36, 0.07, u, CEIL - 0.7, q * 3.2, 20);
        } else {
          b.rbox(column, 0.66, CEIL - P - 0.6, 0.66, 0.05, u, P + 0.28 + (CEIL - P - 0.6) / 2, q * 3.2);
          for (const e of [-1, 1]) b.box(C.glowCool, 0.05, CEIL - P - 1.2, 0.02, u, P + 0.6 + (CEIL - P - 1.2) / 2, q * 3.2 + e * 0.336);
        }
      }
    }
    // markaziy nef: gumbazsimon shift, qovurg'alar, qandillar
    b.add(sweep(arc(-3.2, 3.2, CEIL, CEIL, 1.35, 16), -HALF, HALF), C.ceil);
    for (let k = 0; k <= 10; k++) {
      const u = Math.min(HALF - 0.15, Math.max(-HALF + 0.15, -30 + 6 * k));
      b.add(sweep(arc(-3.2, 3.2, CEIL - 0.02, CEIL - 0.02, 1.28, 16), u - 0.16, u + 0.16), bandUp);
    }
    for (let u = -27; u <= 27; u += 6) {
      const y = CEIL + 1.22;
      if (T.round) {
        b.add(new THREE.CircleGeometry(1.45, 32), goldUp, { x: u, y: y - 0.03, z: 0, rx: Math.PI / 2 });
        const g = new THREE.CircleGeometry(1.36, 32);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (R_MURAL[0] + 26 + uv.getX(i) * 460) / TEX, 1 - (R_MURAL[1] + 26 + uv.getY(i) * 460) / TEX);
        b.add(g, pic, { x: u, y: y - 0.05, z: 0, rx: Math.PI / 2 });
        b.cyl(goldUp, 0.018, 0.018, 0.75, u, y - 0.4, 0, 6);
        b.add(new THREE.TorusGeometry(0.62, 0.045, 8, 28), goldUp, { x: u, y: y - 0.78, z: 0, rx: Math.PI / 2 });
        b.add(new THREE.TorusGeometry(0.62, 0.05, 8, 28), C.glow, { x: u, y: y - 0.84, z: 0, rx: Math.PI / 2 });
        b.sphere(C.glow, 0.17, u, y - 0.82, 0, { seg: 12, segY: 8 });
        for (let i = 0; i < 4; i++) b.cyl(goldUp, 0.012, 0.012, 0.62, u + Math.cos((i * Math.PI) / 2) * 0.31, y - 0.78, Math.sin((i * Math.PI) / 2) * 0.31, 5, { rz: i % 2 ? 0 : Math.PI / 2, rx: i % 2 ? Math.PI / 2 : 0 });
      } else {
        bx(C.black, u - 2, u + 2, y - 0.5, y - 0.42, -0.2, 0.2);
        bx(C.glowCool, u - 1.94, u + 1.94, y - 0.53, y - 0.49, -0.15, 0.15);
        for (const e of [-1.5, 1.5]) b.cyl(C.black, 0.012, 0.012, 0.5, u + e, y - 0.2, 0, 5);
      }
    }
    // skameykalar (orqama-orqa) va osma yo'nalish lavhalari
    for (const u of this.benches) {
      bx(C.granite, u - 0.9, u + 0.9, P, P + 0.34, -0.3, 0.3);
      for (const q of [-1, 1]) b.rbox('benchWood', 1.9, 0.07, 0.42, 0.02, u, P + 0.4, q * 0.23);
      b.rbox('benchWood', 1.9, 0.42, 0.05, 0.02, u, P + 0.68, 0);
    }
    for (const u of [-15, 9]) {
      for (const q of [-1, 1]) {
        const east = q * this.h > 0; // janubiy yo'lda poyezdlar sharqqa yuradi
        bx(C.black, u - 1.5, u + 1.5, P + 2.72, P + 3.06, q * 3.95 - 0.04, q * 3.95 + 0.04);
        for (const e of [-1, 1]) {
          sign(east ? R_EAST : R_WEST, 2.9, 0.26, u, P + 2.89, q * 3.95 + e * 0.045, e > 0 ? 0 : Math.PI);
          b.cyl(C.black, 0.015, 0.015, 1.0, u + e * 1.3, P + 3.55, q * 3.95, 5);
        }
      }
    }
    sign(R_EXIT, 3.2, 0.28, 29.9, P + 3.35, 0, -Math.PI / 2);
    bx(C.black, 29.92, 29.98, P + 3.18, P + 3.52, -1.65, 1.65);
    sign(R_NAME, 2.1, 0.3, 30, P + 3.35, 0, Math.PI / 2);

    // ── platforma uchlaridagi devorlar: tunnel og'izlari ──
    const ends = (sgn) => {
      const sh = new THREE.Shape();
      sh.moveTo(-9.3, BED);
      sh.lineTo(9.3, BED);
      sh.lineTo(9.3, P + 5.5);
      sh.lineTo(-9.3, P + 5.5);
      sh.closePath();
      for (const q of [-1, 1]) {
        const p = new THREE.Path();
        tubeProfile().forEach(([v, y], i) => p[i ? 'lineTo' : 'moveTo'](q * TRACK + v, Math.max(y, BED + 0.001)));
        p.closePath();
        sh.holes.push(p);
      }
      if (sgn > 0) {
        const p = new THREE.Path();
        p.moveTo(-SHAFT, P + 0.001);
        p.lineTo(SHAFT, P + 0.001);
        p.lineTo(SHAFT, CEIL - 0.02);
        p.lineTo(-SHAFT, CEIL - 0.02);
        p.closePath();
        sh.holes.push(p);
      }
      b.add(new THREE.ShapeGeometry(sh), wall, { x: sgn * HALF, y: 0, z: 0, ry: (-sgn * Math.PI) / 2 });
      for (const q of [-1, 1]) {
        // og'iz hoshiyasi
        const p = tubeProfile().map(([v, y]) => [q * TRACK + v * 1.0, y]);
        b.add(sweep(p, sgn > 0 ? HALF - 0.22 : -HALF - 0.02, sgn > 0 ? HALF + 0.02 : -HALF + 0.22), C.granite);
        b.box(C.black, 0.12, 1.0, 0.05, sgn * (HALF - 0.12), P + 0.5, q * 5.35);
      }
    };
    ends(1);
    ends(-1);
    // platforma oxiridagi devoriy rasm
    b.box(gold, 0.06, 3.1, 5.3, -HALF + 0.04, P + 1.85, 0);
    for (let k = -1; k <= 1; k++) sign(R_MURAL, 1.68, 2.86, -HALF + 0.08, P + 1.85, k * 1.72, Math.PI / 2);

    // ── platformadan zalga zina ──
    const n = 30;
    for (let i = 0; i < n; i++) {
      const d = ST / n,
        e = (H - P) / n;
      bx(floor, HALF + i * d, HALF + (i + 1) * d + 0.02, P + i * e - 0.1, P + (i + 1) * e, -SHAFT, SHAFT);
      bx(C.black, HALF + i * d, HALF + i * d + 0.04, P + (i + 1) * e - 0.005, P + (i + 1) * e + 0.004, -SHAFT, SHAFT);
    }
    const yc = (u) => CEIL - 0.02 + ((H + 3 - CEIL + 0.02) * (u - HALF)) / ST;
    for (const q of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(HALF, P - 0.2);
      sh.lineTo(U2, H - 0.2);
      sh.lineTo(U2, yc(U2));
      sh.lineTo(HALF, yc(HALF));
      sh.closePath();
      const g = new THREE.ShapeGeometry(sh);
      if (q > 0) {
        // ichkariga qarasin: uchburchaklar yo'nalishini almashtiramiz
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]];
        g.attributes.normal.array.forEach((_, i, a) => i % 3 === 2 && (a[i] = -1));
      }
      b.add(g, wall, { z: q * SHAFT });
      const len = Math.hypot(ST, H - P);
      const a = Math.atan2(H - P, ST);
      for (const y of [0.92, 0.6]) b.cyl(C.steel, 0.026, 0.026, len, HALF + ST / 2, (P + H) / 2 + y, q * (SHAFT - 0.1), 8, { rz: Math.PI / 2 + a });
      b.box(band, len, 0.14, 0.02, HALF + ST / 2, (P + H) / 2 + 1.35, q * (SHAFT - 0.012), 0, { rz: a });
      for (let i = 1; i < 4; i++) b.box(C.glow, 0.9, 0.1, 0.05, HALF + (ST * i) / 4, (P + ((H - P) * i) / 4) + 2.3, q * (SHAFT - 0.04), 0, { rz: a });
    }
    for (let i = 0; i <= 10; i++) b.cyl(C.steel, 0.02, 0.02, 0.92, HALF + (ST * i) / 10, P + ((H - P) * i) / 10 + 0.46, 0, 6);
    b.cyl(C.steel, 0.026, 0.026, Math.hypot(ST, H - P), HALF + ST / 2, (P + H) / 2 + 0.92, 0, 8, { rz: Math.PI / 2 + Math.atan2(H - P, ST) });
    b.add(this._slope(HALF, U2, yc(HALF), yc(U2), SHAFT), C.ceil);

    // ── chipta zali ──
    bx(floor, U2, U3, H - 0.25, H, -HALLW, HALLW);
    bx(C.ceil, U2 - 0.1, U3 + 0.1, H + 3, H + 3.1, -HALLW - 0.1, HALLW + 0.1);
    for (const u of [42, 47.5, 53]) for (const v of [-3.2, 0, 3.2]) {
      b.box(goldUp, 1.5, 0.05, 1.0, u, H + 2.985, v);
      b.box(C.glow, 1.4, 0.05, 0.9, u, H + 2.97, v);
    }
    const sg = this.side;
    for (const q of [-1, 1]) {
      const v1 = q > 0 ? HALLW : -HALLW - 0.2,
        v2 = v1 + 0.2;
      if (q === sg) {
        tiled(U2, VIA_U - SW, v1, v2, H, H + 3);
        tiled(VIA_U + SW, U3, v1, v2, H, H + 3);
        bx(wall, VIA_U - SW, VIA_U + SW, H + 2.7, H + 3, v1, v2);
        sign(R_EXIT, 2.9, 0.26, VIA_U, H + 2.84, q * (HALLW - 0.02), q > 0 ? Math.PI : 0);
      } else tiled(U2, U3, v1, v2, H, H + 3);
      tiled(U2 - 0.2, U2, q > 0 ? SHAFT : -HALLW, q > 0 ? HALLW : -SHAFT, H, H + 3); // zina og'zining ikki yoni
    }
    if (sg) tiled(U3, U3 + 0.2, -HALLW, HALLW, H, H + 3);
    else {
      tiled(U3, U3 + 0.2, -HALLW, -SW, H, H + 3);
      tiled(U3, U3 + 0.2, SW, HALLW, H, H + 3);
      bx(wall, U3, U3 + 0.2, H + 2.7, H + 3, -SW, SW);
      sign(R_EXIT, 2.9, 0.26, U3 - 0.02, H + 2.84, 0, -Math.PI / 2);
    }
    // zalda: naqsh, sxema, "poyezdlarga" yozuvi
    const bs = this.boothSide;
    b.add(picPlane(3.0, 0.28, [0, 544, 1024, 96], INFO.w, INFO.h), C.info, { x: GATE + 0.3, y: H + 2.55, z: 0, ry: Math.PI / 2 });
    b.add(picPlane(3.0, 0.28, R_EXIT), pic, { x: GATE + 0.22, y: H + 2.55, z: 0, ry: -Math.PI / 2 });
    bx(C.black, GATE + 0.23, GATE + 0.29, H + 2.39, H + 2.71, -1.55, 1.55);
    for (const e of [-1.4, 1.4]) b.cyl(C.black, 0.015, 0.015, 0.3, GATE + 0.26, H + 2.85, e, 5);
    const fb = bs > 0 ? Math.PI : 0;
    info([0, 0, 1024, 256], 3.0, 0.75, 41.4, H + 1.75, bs * (HALLW - 0.03), fb);
    if (sg) {
      b.box(gold, 0.05, 2.1, 2.1, U3 - 0.03, H + 1.6, 0);
      sign(R_GIRIH, 2.0, 2.0, U3 - 0.06, H + 1.6, 0, -Math.PI / 2);
    }
    // kassa
    const v0 = bs * 3.5;
    bx(band, 49.6, 53.2, H, H + 1.05, Math.min(v0, v0 + bs * 0.1), Math.max(v0, v0 + bs * 0.1));
    bx(C.granite, 49.5, 53.3, H + 1.05, H + 1.1, Math.min(v0 - bs * 0.14, v0 + bs * 0.35), Math.max(v0 - bs * 0.14, v0 + bs * 0.35));
    bx(C.glass, 49.6, 53.2, H + 1.1, H + 2.35, Math.min(v0, v0 + bs * 0.02), Math.max(v0, v0 + bs * 0.02));
    for (const u of [49.6, 51.4, 53.2]) bx(C.black, u - 0.04, u + 0.04, H, H + 2.95, Math.min(v0, v0 + bs * 0.08), Math.max(v0, v0 + bs * 0.08));
    for (const u of [49.6, 53.2]) {
      bx(band, u - 0.03, u + 0.03, H, H + 1.05, Math.min(v0, bs * HALLW), Math.max(v0, bs * HALLW));
      bx(C.glass, u - 0.01, u + 0.01, H + 1.05, H + 2.35, Math.min(v0, bs * HALLW), Math.max(v0, bs * HALLW));
    }
    bx(C.black, 49.6, 53.2, H + 2.35, H + 2.95, Math.min(v0, v0 + bs * 0.08), Math.max(v0, v0 + bs * 0.08));
    info([0, 448, 1024, 96], 3.4, 0.32, 51.4, H + 2.64, v0 - bs * 0.01, fb);
    b.box(C.black, 0.5, 0.34, 0.04, 50.6, H + 1.35, v0 + bs * 0.42, 0);
    b.rbox('fabricBlue', 0.5, 0.09, 0.46, 0.03, 51.6, H + 0.46, bs * 4.25);
    b.cyl(C.black, 0.03, 0.2, 0.42, 51.6, H + 0.21, bs * 4.25, 10);
    // chipta avtomatlari
    for (const u of [46.1, 47.2]) {
      b.rbox(C.steel, 0.86, 1.75, 0.55, 0.04, u, H + 0.875, bs * 4.68);
      b.box(band, 0.8, 0.16, 0.02, u, H + 1.64, bs * 4.4);
      b.box(C.glowCool, 0.46, 0.34, 0.015, u - 0.08, H + 1.32, bs * 4.4);
      b.box('screen', 0.12, 0.2, 0.02, u + 0.27, H + 1.2, bs * 4.4);
      b.box(C.black, 0.3, 0.1, 0.03, u, H + 0.72, bs * 4.4);
    }
    // turniketlar
    for (const q of [-1, 1]) {
      bx(C.glass, GATE - 0.012, GATE + 0.012, H + 0.12, H + 1.25, Math.min(q * 2.75, q * HALLW), Math.max(q * 2.75, q * HALLW));
      bx(C.steel, GATE - 0.03, GATE + 0.03, H + 1.25, H + 1.3, Math.min(q * 2.75, q * HALLW), Math.max(q * 2.75, q * HALLW));
      for (const e of [2.78, 3.9, 4.95]) bx(C.steel, GATE - 0.025, GATE + 0.025, H, H + 1.26, q * e - 0.025, q * e + 0.025);
    }
    for (let k = 0; k < 5; k++) {
      const v = -2.6 + 1.3 * k;
      b.rbox(C.steel, 1.3, 0.98, 0.24, 0.06, GATE, H + 0.49, v);
      b.rbox(C.black, 1.2, 0.03, 0.2, 0.012, GATE, H + 0.99, v);
      b.box(C.glowCool, 0.16, 0.012, 0.12, GATE + 0.42, H + 1.008, v);
      b.box(band, 1.24, 0.06, 0.25, GATE, H + 0.8, v);
    }

    // ── yo'laklar ──
    const top = H + 2.75;
    const strip = (u1, u2, v1, v2) => {
      bx(floor, u1, u2, H - 0.2, H, v1, v2);
      bx(C.ceil, u1 - 0.1, u2 + 0.1, top, top + 0.1, v1 - 0.1, v2 + 0.1);
    };
    const a1 = this.mv - SW,
      a2 = this.mv + SW;
    if (sg) {
      const far = this.mv + sg * SW; // burchak devorining ichki yuzi
      const near = this.mv - sg * SW;
      strip(VIA_U - SW, VIA_U + SW, Math.min(sg * HALLW, far), Math.max(sg * HALLW, far));
      strip(this.mu, VIA_U - SW, a1, a2);
      const span = (p, q) => [Math.min(p, q), Math.max(p, q)];
      let [p, q] = span(sg * (HALLW + 0.2), far);
      tiled(VIA_U + SW, VIA_U + SW + 0.2, p, q, H, top);
      [p, q] = span(sg * (HALLW + 0.2), near);
      tiled(VIA_U - SW - 0.2, VIA_U - SW, p, q, H, top);
      [p, q] = span(far, far + sg * 0.2);
      tiled(this.mu, VIA_U + SW + 0.2, p, q, H, top);
      [p, q] = span(near, near - sg * 0.2);
      tiled(this.mu, VIA_U - SW, p, q, H, top);
      const l = Math.abs(far) - HALLW - 1.6;
      bx(C.glow, VIA_U - 0.12, VIA_U + 0.12, top - 0.03, top + 0.02, Math.min(sg * (HALLW + 0.8), sg * (HALLW + 0.8 + l)), Math.max(sg * (HALLW + 0.8), sg * (HALLW + 0.8 + l)));
      bx(C.glow, this.mu + 0.6, VIA_U - SW - 0.4, top - 0.03, top + 0.02, this.mv - 0.12, this.mv + 0.12);
      // burchakda naqsh va yo'l ko'rsatkich
      b.box(gold, 2.1, 1.5, 0.04, VIA_U, H + 1.75, far - sg * 0.02);
      sign(R_GIRIH, 2.0, 1.4, VIA_U, H + 1.75, far - sg * 0.045, sg > 0 ? Math.PI : 0);
      sign(R_EXIT, 1.9, 0.18, VIA_U - SW - 0.6, H + 2.5, this.mv, Math.PI / 2);
      b.add(picPlane(1.9, 0.18, [0, 544, 1024, 96], INFO.w, INFO.h), C.info, { x: VIA_U - SW - 0.66, y: H + 2.5, z: this.mv, ry: -Math.PI / 2 });
    } else {
      strip(U3 + 0.1, this.mu, a1, a2);
      tiled(U3 + 0.2, this.mu, a1 - 0.2, a1, H, top);
      tiled(U3 + 0.2, this.mu, a2, a2 + 0.2, H, top);
      bx(C.glow, U3 + 0.6, this.mu - 0.6, top - 0.03, top + 0.02, -0.12, 0.12);
      for (const q of [-1, 1]) {
        b.box(gold, 2.5, 1.3, 0.04, U3 + 7, H + 1.7, q * (SW - 0.01));
        sign(R_NAME, 2.4, 0.35, U3 + 7, H + 2.05, q * (SW - 0.035), q > 0 ? Math.PI : 0);
        info([0, 0, 1024, 256], 2.4, 0.6, U3 + 7, H + 1.5, q * (SW - 0.035), q > 0 ? Math.PI : 0);
      }
    }
    b.pop();
    this.group = b.build({ name: 'metro-' + this.s.id });
    this.pic = pic;
    this.group.visible = false;
    return this.group;
  }

  /** Qiya shift (u bo'ylab pastdan yuqoriga), pastga qaraydi */
  _slope(u1, u2, y1, y2, hw) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([u1, y1, -hw, u2, y2, -hw, u2, y2, hw, u1, y1, hw], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(8), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return g;
  }

  // ─────────── ko'chadagi kirish ───────────
  /** Zina, panjara, soyabon va "M" belgisi (hamma bekatniki bitta Builder'ga) */
  surface(b, boxes, lamp) {
    const C = common();
    const wall = matVariant('wallTile', 0xd9dde0, { roughness: 0.3 });
    const stone = matVariant('fountainStone', 0xb9b7b1, { roughness: 0.6 });
    const roof = nightGlow(matVariant('glassInterior', 0xa9c6cf, { opacity: 0.34, side: THREE.DoubleSide, emissive: new THREE.Color(0xbfe3ff), emissiveIntensity: 0 }), 0.12);
    const strip = nightGlow(matVariant('trimWhite', 0xffffff, { emissive: new THREE.Color(0xfff2dc), emissiveIntensity: 0.3 }), 3, 0.3);
    const { mu, mv, md } = this;
    const top = this.s.top;
    b.push(this.s.x, 0, this.s.z, this.f.ry);
    const bx = (m, u1, u2, y1, y2, v1, v2) => b.box(m, Math.abs(u2 - u1), y2 - y1, Math.abs(v2 - v1), (u1 + u2) / 2, (y1 + y2) / 2, (v1 + v2) / 2);
    const n = 28,
      d = (SL / n) * md,
      e = (top - H) / n;
    for (let i = 0; i < n; i++) {
      bx(stone, mu + i * d, mu + (i + 1) * d + 0.02 * md, H + i * e - 0.12, H + (i + 1) * e, mv - SW, mv + SW);
      bx(C.black, mu + i * d, mu + i * d + 0.035 * md, H + (i + 1) * e - 0.004, H + (i + 1) * e + 0.004, mv - SW, mv + SW);
    }
    const ue = mu + md * SL;
    const a = Math.atan2(top - H, SL) * md,
      len = Math.hypot(SL, top - H);
    for (const q of [-1, 1]) {
      const v = mv + q * SW;
      bx(wall, mu - 0.2 * md, ue, H - 0.3, top, v, v + q * 0.2); // devor: chuqurdan yer yuzigacha
      bx(stone, mu - 0.2 * md, ue, top - 0.06, top + 0.98, v, v + q * 0.2); // panjara
      bx(C.steel, mu - 0.2 * md, ue, top + 0.98, top + 1.03, v - q * 0.03, v + q * 0.23);
      b.cyl(C.steel, 0.026, 0.026, len, (mu + ue) / 2, (H + top) / 2 + 0.92, mv + q * (SW - 0.08), 8, { rz: Math.PI / 2 + a });
      for (let i = 0; i <= 4; i++) b.cyl(C.black, 0.045, 0.045, 1.75, mu + ((ue - mu) * i) / 4, top + 1.85, v + q * 0.1, 8);
      b.box(C.black, SL + 1.4, 0.08, 0.08, (mu + ue) / 2 + 0.3 * md, top + 2.75, v + q * 0.1);
      boxes.push(this._worldBox(Math.min(mu - 0.2 * md, ue), Math.max(mu - 0.2 * md, ue), Math.min(v, v + q * 0.2), Math.max(v, v + q * 0.2)));
    }
    // chuqur tomondagi panjara va peshona devor
    bx(stone, mu, mu - 0.2 * md, top - 0.06, top + 0.98, mv - SW - 0.2, mv + SW + 0.2);
    bx(C.steel, mu + 0.03 * md, mu - 0.23 * md, top + 0.98, top + 1.03, mv - SW - 0.23, mv + SW + 0.23);
    bx(wall, mu, mu - 0.2 * md, H + 2.75, top, mv - SW, mv + SW);
    b.add(picPlane(2.5, 0.615, [0, 256, 780, 192], INFO.w, INFO.h), C.info, { x: mu + 0.012 * md, y: top - 1.0, z: mv, ry: (md * Math.PI) / 2 });
    boxes.push(this._worldBox(Math.min(mu, mu - 0.2 * md), Math.max(mu, mu - 0.2 * md), mv - SW - 0.2, mv + SW + 0.2));
    // soyabon
    const pts = arc(mv - SW - 0.45, mv + SW + 0.45, top + 2.78, top + 2.78, 0.55, 10);
    const g = sweep(pts, Math.min(mu - 0.4 * md, ue + md), Math.max(mu - 0.4 * md, ue + md));
    b.add(g, roof);
    for (let i = 0; i <= 5; i++) {
      const u = mu - 0.4 * md + (SL + 1.4) * md * (i / 5);
      const p = arc(mv - SW - 0.45, mv + SW + 0.45, top + 2.76, top + 2.76, 0.55, 10);
      b.add(sweep(p, u - 0.04, u + 0.04), C.black);
      b.add(sweep(p.map(([q, y]) => [q, y + 0.07]).reverse(), u - 0.04, u + 0.04), C.black);
    }
    b.box(strip, SL, 0.05, 0.12, (mu + ue) / 2, top + 3.2, mv);
    // peshtoq: bekat nomi
    bx(C.black, ue + 0.98 * md, ue + 1.06 * md, top + 2.5, top + 3.0, mv - SW - 0.3, mv + SW + 0.3);
    b.add(picPlane(1.9, 0.46, [0, 256, 780, 192], INFO.w, INFO.h), C.info, { x: ue + 1.075 * md, y: top + 2.75, z: mv, ry: (md * Math.PI) / 2 });
    // "M" ustuni
    const pu = ue + 1.2 * md,
      pv = mv + SW + 0.75;
    b.box(C.black, 0.16, 4.4, 0.16, pu, top + 2.2, pv);
    b.box(C.black, 1.14, 1.14, 0.2, pu, top + 4.6, pv);
    for (const q of [-1, 1]) b.add(picPlane(1.06, 1.06, [10, 258, 200, 188], INFO.w, INFO.h), C.info, { x: pu, y: top + 4.6, z: pv + q * 0.105, ry: q > 0 ? 0 : Math.PI });
    boxes.push(this._worldBox(pu - 0.12, pu + 0.12, pv - 0.12, pv + 0.12));
    b.pop();
    const w = this.toW((mu + ue) / 2, mv);
    lamp?.(w.x, w.z, top + 3.1, 3.1, 7, 1.1);
  }

  _worldBox(u1, u2, v1, v2) {
    const p = this.toW(u1, v1),
      q = this.toW(u2, v2);
    return { x1: Math.min(p.x, q.x), x2: Math.max(p.x, q.x), z1: Math.min(p.z, q.z), z2: Math.max(p.z, q.z) };
  }
}
