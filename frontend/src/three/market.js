// SENSEY MARKET — City Mall ichidagi supermarketda haqiqiy xarid (birinchi shaxs ko'rinishida):
//  1) kirish yonidagi aravachalardan birini olasiz (E) — u oldingizda yuradi;
//  2) javon, muzlatkich yoki meva rastasiga qarab E — mahsulot aravachaga tushadi (Q — oxirgisini qaytarish);
//  3) kassaga borib E — mahsulotlar lentaga qo'yiladi, kassir skanerlaydi ("pip"), chek yig'iladi;
//  4) chek oynasida to'laysiz (hooks.onMarketPay → /api/game/shop) — xarid uyingizdagi muzlatkichga tushadi.
// To'lanmagan mahsulot bilan do'kondan chiqib bo'lmaydi.
import * as THREE from 'three';
import { MARKET } from './mall.js';
import { FOODS } from '../../../backend/game/rules.js';

const { FY } = MARKET;
const UP = new THREE.Vector3(0, 1, 0);
const MAX_ITEMS = 40;
const CART_D = 0.98; // o'yinchidan aravacha markazigacha (m)
const LEN = 0.86; // aravacha savatining uzunligi
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const ease = (t) => t * t * (3 - 2 * t);
const UNIT = { apple: '1 kg', cucumber: '1 kg', carrot: '1 kg', banana: '1 kg', tomato: '1 kg', potato: '1 kg', onion: '1 kg' };

// ─────────────── mahsulotlar ko'rinishi ───────────────
// har bir mahsulot — bir necha bo'lak: g — shakl, c — rang yoki L — yorliq (nomi va belgisi chizilgan), p — joyi (pastki markaz), s — o'lchami
const PROD = {};
const bottle = (h, r, body, cap) => [
  { g: 'bottle', c: body, p: [0, 0, 0], s: [2 * r, h, 2 * r] },
  { g: 'cyl', L: true, p: [0, h * 0.2, 0], s: [2 * r * 1.04, h * 0.32, 2 * r * 1.04] },
  { g: 'cyl', c: cap, p: [0, h * 0.95, 0], s: [r * 0.5, h * 0.07, r * 0.5] },
];
const box = (w, h, d) => [{ g: 'box', L: true, p: [0, 0, 0], s: [w, h, d] }];
const def = (id, bg, w, h, d, parts, extra) => (PROD[id] = { id, bg, w, h, d, parts: parts || box(w, h, d), ...extra });
def('milk', '#2f6fb5', 0.09, 0.24, 0.09, bottle(0.24, 0.045, 0xf4f4f0, 0x2f6fb5));
def('water', '#1d8fd1', 0.084, 0.3, 0.084, bottle(0.3, 0.042, 0xcfe9f7, 0x1d6fd1));
def('soda', '#c8102e', 0.086, 0.31, 0.086, bottle(0.31, 0.043, 0x3a0d0d, 0xc8102e));
def('oil', '#2f7d32', 0.096, 0.3, 0.096, bottle(0.3, 0.048, 0xe8c04a, 0x2a6b2a));
def('yogurt', '#e0457b', 0.08, 0.08, 0.08, [
  { g: 'cup', L: true, p: [0, 0, 0], s: [0.08, 0.075, 0.08] },
  { g: 'cyl', c: 0xf2f2f2, p: [0, 0.075, 0], s: [0.084, 0.006, 0.084] },
]);
def('icecream', '#5aa0dc', 0.13, 0.092, 0.13, [
  { g: 'cyl', L: true, p: [0, 0, 0], s: [0.13, 0.08, 0.13] },
  { g: 'cyl', c: 0xf7f7f7, p: [0, 0.08, 0], s: [0.135, 0.012, 0.135] },
]);
def('canned', '#c9302c', 0.08, 0.11, 0.08, [
  { g: 'cyl', L: true, p: [0, 0, 0], s: [0.08, 0.1, 0.08] },
  { g: 'cyl', c: 0xb0b4b8, p: [0, 0.1, 0], s: [0.078, 0.01, 0.078] },
]);
def('cheese', '#f2c14e', 0.14, 0.06, 0.1);
def('egg', '#b8956a', 0.3, 0.07, 0.11);
def('juice', '#f08a24', 0.07, 0.21, 0.06);
def('pasta', '#2a4f9e', 0.13, 0.24, 0.06);
def('rice', '#f3efe2', 0.15, 0.25, 0.08);
def('flour', '#e7d3a1', 0.17, 0.28, 0.1);
def('tea', '#2e7d32', 0.09, 0.15, 0.07);
def('chocolate', '#5b2c1a', 0.17, 0.02, 0.075);
def('cookies', '#d2421d', 0.19, 0.06, 0.1);
def('chips', '#e8b10e', 0.17, 0.24, 0.06);
def('bread', '#c98a3a', 0.24, 0.1, 0.12, [
  { g: 'sph', c: 0xc98a3a, p: [0, 0, 0], s: [0.24, 0.1, 0.12] },
  { g: 'sph', c: 0xe2b06a, p: [0, 0.035, 0], s: [0.2, 0.07, 0.08] },
]);
def('meat', '#9e1b1b', 0.2, 0.05, 0.15, [
  { g: 'box', c: 0xf4f4f0, p: [0, 0, 0], s: [0.2, 0.025, 0.15] },
  { g: 'box', c: 0x9e1b1b, p: [0, 0.02, 0], s: [0.17, 0.03, 0.12] },
]);
def('chicken', '#e9b98f', 0.22, 0.07, 0.15, [
  { g: 'box', c: 0xf4f4f0, p: [0, 0, 0], s: [0.22, 0.025, 0.15] },
  { g: 'sph', c: 0xf0c9a8, p: [0, 0.012, 0], s: [0.17, 0.07, 0.12] },
]);
// mevalar: aravachada — bir kilogramlik uyum
for (const [id, col, r, el] of [
  ['apple', 0xb3261e, 0.042, 1], ['tomato', 0xd23a22, 0.04, 1], ['potato', 0xa8814f, 0.04, 1], ['onion', 0xc9a46a, 0.038, 1],
  ['cucumber', 0x4f8a2a, 0.024, 3.6], ['carrot', 0xe8771d, 0.022, 4.2], ['banana', 0xf0d23a, 0.026, 4.6],
]) {
  const s = [2 * r * el, 2 * r, 2 * r];
  const parts = [[-0.55, 0, -0.5], [0.55, 0, -0.35], [0, 0, 0.6], [0.05, 0.85, 0]].map(([a, y, b]) => ({ g: 'sph', c: col, p: [a * r * el * 1.6, y * r * 2, b * r * 2.1], s }));
  def(id, '#' + col.toString(16).padStart(6, '0'), 4 * r * el, 3.6 * r, 4.2 * r, parts, { produce: true });
}

const GEO = (() => {
  const bottleGeo = new THREE.LatheGeometry(
    [[0, 0], [0.48, 0], [0.5, 0.04], [0.5, 0.6], [0.36, 0.74], [0.2, 0.84], [0.19, 0.95], [0.21, 0.96], [0.21, 1], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)),
    14
  );
  return {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0),
    cup: new THREE.CylinderGeometry(0.5, 0.4, 1, 16).translate(0, 0.5, 0),
    sph: new THREE.SphereGeometry(0.5, 12, 8).translate(0, 0.5, 0),
    bottle: bottleGeo,
  };
})();

const FONT = 'Manrope, "Segoe UI", Arial, sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function fitText(g, text, max, size, weight = 800) {
  let s = size;
  do g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > max && --s > 10);
}

/** Mahsulot qadoqidagi yorliq: rangli fon, oq tasma, belgi va nomi */
function labelTex(id) {
  const it = FOODS[id];
  const d = PROD[id];
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = d.bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = lum(d.bg) > 0.75 ? '#c62828' : 'rgba(255,255,255,.92)';
    g.fillRect(0, 36, w, 58);
    g.textBaseline = 'middle';
    g.font = `44px ${EMOJI}`;
    g.fillText(it.emoji, 8, 66);
    g.fillStyle = lum(d.bg) > 0.75 ? '#ffffff' : '#1b1b1e';
    fitText(g, it.name.toUpperCase(), w - 70, 28);
    g.fillText(it.name.toUpperCase(), 62, 67);
    g.fillStyle = 'rgba(255,255,255,.8)';
    g.font = `800 15px ${FONT}`;
    g.fillText('SENSEY', 10, 18);
  });
}

/** Narx yorlig'i: big — javon tepasidagi sariq aksiya kartochkasi, aks holda tokcha qirrasidagi kichik yorliq */
function priceTex(id, big) {
  const it = FOODS[id];
  const unit = UNIT[id] || 'dona';
  return big
    ? canvasTex(512, 300, (g, w, h) => {
        g.fillStyle = '#ffd84a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c62828';
        g.fillRect(0, 0, w, 74);
        g.fillStyle = '#ffffff';
        g.textBaseline = 'middle';
        fitText(g, it.name.toUpperCase(), w - 120, 42);
        g.fillText(it.name.toUpperCase(), 24, 39);
        g.font = `54px ${EMOJI}`;
        g.fillText(it.emoji, w - 82, 40);
        g.fillStyle = '#c62828';
        g.font = `900 150px ${FONT}`;
        g.textAlign = 'center';
        g.fillText(`$${it.price}`, w / 2, 178);
        g.fillStyle = '#5a4300';
        g.font = `700 30px ${FONT}`;
        g.fillText(unit === 'dona' ? 'narxi · 1 dona' : `narxi · ${unit}`, w / 2, 270);
      })
    : canvasTex(256, 128, (g, w, h) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffd84a';
        g.fillRect(0, h - 26, w, 26);
        g.fillStyle = '#1b1b1e';
        g.textBaseline = 'middle';
        fitText(g, it.name, 150, 24, 700);
        g.fillText(it.name, 10, 26);
        g.fillStyle = '#c62828';
        g.font = `900 58px ${FONT}`;
        g.fillText(`$${it.price}`, 10, 72);
        g.font = `40px ${EMOJI}`;
        g.fillText(it.emoji, w - 60, 62);
        g.fillStyle = '#5a4300';
        g.font = `700 15px ${FONT}`;
        g.fillText(unit, 10, h - 13);
      });
}

/** Aravacha: xrom sim savat, qizil plastik tutqich va yon panellar, rezina g'ildiraklar (+z — oldi) */
function makeCart() {
  const g = new THREE.Group();
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 0.75, roughness: 0.32 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.55 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.9 });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const W = 0.56,
    y0 = 0.44,
    y1 = 0.95;
  const rodZ = new THREE.BoxGeometry(0.014, 0.014, LEN);
  const rodX = new THREE.BoxGeometry(W, 0.014, 0.014);
  const wire = new THREE.BoxGeometry(0.006, y1 - y0, 0.006);
  for (const s of [-1, 1]) {
    for (const y of [y0, (y0 + y1) / 2, y1]) add(rodZ, chrome, (s * W) / 2, y, 0);
    for (let i = 0; i <= 9; i++) add(wire, chrome, (s * W) / 2, (y0 + y1) / 2, -LEN / 2 + (i * LEN) / 9);
    // qizil yon panel (brend rangi)
    add(new THREE.BoxGeometry(0.012, 0.16, LEN * 0.7), red, (s * W) / 2 + s * 0.008, y1 - 0.12, 0.04);
    // tutqich ustunlari va oyoqlar
    add(new THREE.BoxGeometry(0.02, 0.2, 0.02), chrome, (s * W) / 2, y1 + 0.08, -LEN / 2 - 0.06, -0.5);
    add(new THREE.BoxGeometry(0.024, 0.42, 0.024), chrome, (s * W) / 2 - s * 0.04, 0.24, -LEN / 2 + 0.06, 0.12);
    add(new THREE.BoxGeometry(0.024, 0.42, 0.024), chrome, (s * W) / 2 - s * 0.04, 0.24, LEN / 2 - 0.06, -0.12);
  }
  for (const z of [-LEN / 2, LEN / 2]) for (const y of [y0, y1]) add(rodX, chrome, 0, y, z);
  for (let i = 1; i < 7; i++) add(new THREE.BoxGeometry(0.006, y1 - y0, 0.006), chrome, -W / 2 + (i * W) / 7, (y0 + y1) / 2, LEN / 2);
  for (let i = 1; i < 7; i++) add(new THREE.BoxGeometry(0.006, y1 - y0, 0.006), chrome, -W / 2 + (i * W) / 7, (y0 + y1) / 2, -LEN / 2);
  // savat tubi (to'r)
  for (let i = 0; i <= 8; i++) add(new THREE.BoxGeometry(W, 0.006, 0.006), chrome, 0, y0, -LEN / 2 + (i * LEN) / 8);
  add(new THREE.BoxGeometry(W - 0.02, 0.004, LEN - 0.02), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.35 }), 0, y0 + 0.002, 0);
  // qizil tutqich
  add(new THREE.CylinderGeometry(0.022, 0.022, W + 0.08, 12), red, 0, y1 + 0.16, -LEN / 2 - 0.13, 0, Math.PI / 2);
  // pastki tokcha va g'ildiraklar
  add(new THREE.BoxGeometry(W - 0.1, 0.012, LEN - 0.1), chrome, 0, 0.14, 0);
  const wheel = new THREE.CylinderGeometry(0.055, 0.055, 0.035, 14);
  for (const sx of [-0.22, 0.22]) for (const sz of [-0.33, 0.33]) add(wheel, rubber, sx, 0.055, sz, 0, Math.PI / 2);
  return g;
}

// aravacha ichidagi joylar (3×3 katak, ustma-ust taxlanadi)
const SLOTS = [];
for (const z of [-0.27, 0, 0.27]) for (const x of [-0.17, 0, 0.17]) SLOTS.push([x, z]);

export class Market {
  constructor(world) {
    this.world = world;
    this.cart = null; // { group, items: [{ id, mesh, slot, h }] }
    this.cartYaw = 0;
    this.stage = 'shop'; // shop | scan | pay
    this.busy = false;
    this.flights = [];
    this.scan = null;
    this.scanned = [];
    this.token = 0;
    this.hinted = false;
    this.warnT = 0;
    this.mats = new Map();
    this.labels = new Map();
    this._v = new THREE.Vector3();
    this._buildDisplays();
    this._buildTags();
  }

  // ─────────── ko'rinish: javondagi mahsulotlar va narx yorliqlari ───────────
  _colMat(c) {
    if (!this.mats.has(c)) this.mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.02, transparent: c === 0xcfe9f7, opacity: c === 0xcfe9f7 ? 0.7 : 1 }));
    return this.mats.get(c);
  }
  _labelMat(id) {
    if (!this.labels.has(id)) this.labels.set(id, new THREE.MeshStandardMaterial({ map: labelTex(id), roughness: 0.5 }));
    return this.labels.get(id);
  }
  _partMat(id, pt) {
    return pt.L ? this._labelMat(id) : this._colMat(pt.c);
  }

  /** Har bir bo'limni o'sha mahsulot bilan to'ldiradi (instanced: bo'lak boshiga bitta draw call) */
  _buildDisplays() {
    const holder = this.world.mall?.goods;
    if (!holder) return;
    const lists = new Map();
    const M4 = new THREE.Matrix4(),
      PM = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      QI = new THREE.Quaternion(),
      V = new THREE.Vector3(),
      PV = new THREE.Vector3(),
      PS = new THREE.Vector3(),
      S = new THREE.Vector3(1, 1, 1);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const z of MARKET.zones) {
      if (z.kind === 'bin') continue; // mevalar yashiklarda allaqachon bor (mall.js)
      const d = PROD[z.id];
      const fr = z.kind === 'freezer';
      const levels = fr ? MARKET.FLEVELS.map((y) => FY + y + 0.012) : MARKET.LEVELS.map((y) => FY + y);
      const depth = fr ? 0.66 : 0.4;
      const rows = Math.max(1, Math.min(3, Math.floor(depth / (d.d + 0.012))));
      const cols = Math.max(1, Math.floor((z.w - 0.06) / (d.w + 0.012)));
      const stack = d.h < 0.09 ? Math.max(1, Math.floor(0.3 / (d.h + 0.004))) : 1;
      Q.setFromAxisAngle(UP, z.nx > 0 ? Math.PI / 2 : -Math.PI / 2);
      const span = cols * (d.w + 0.012);
      for (const y of levels)
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            if (r === 0 && rnd() < 0.07) continue; // biri sotib olingan — bo'sh joy
            for (let k = 0; k < stack; k++) {
              V.set(z.x - z.nx * (0.012 + d.d / 2 + r * (d.d + 0.012)), y + k * (d.h + 0.004), z.z - span / 2 + (c + 0.5) * (d.w + 0.012));
              M4.compose(V, Q, S);
              d.parts.forEach((pt, i) => {
                const key = `${z.id}|${i}`;
                if (!lists.has(key)) lists.set(key, { pt, id: z.id, m: [] });
                PM.compose(PV.set(...pt.p), QI, PS.set(...pt.s));
                lists.get(key).m.push(M4.clone().multiply(PM));
              });
            }
          }
    }
    for (const { pt, id, m } of lists.values()) {
      const im = new THREE.InstancedMesh(GEO[pt.g], this._partMat(id, pt), m.length);
      m.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.receiveShadow = true;
      holder.add(im);
    }
  }

  _buildTags() {
    const holder = this.world.mall?.goods;
    if (!holder) return;
    const small = new THREE.PlaneGeometry(0.26, 0.13);
    const card = new THREE.PlaneGeometry(0.56, 0.33);
    const binCard = new THREE.PlaneGeometry(1.05, 0.46);
    const mat = (tex) => new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32, roughness: 0.8 });
    const put = (geo, m, x, y, z, ry) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      holder.add(mesh);
    };
    for (const z of MARKET.zones) {
      const big = mat(priceTex(z.id, true));
      if (z.kind === 'bin') {
        put(binCard, big, z.x, FY + 1.6, 11.115, Math.PI);
        continue;
      }
      const ry = z.nx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const sm = mat(priceTex(z.id, false));
      if (z.kind === 'freezer') {
        put(small, sm, z.x + 0.1, FY + MARKET.FLEVELS[2] - 0.06, z.z, ry);
        put(card, big, MARKET.freezerFront + 0.02, FY + 2.34, z.z, ry);
      } else {
        put(small, sm, z.x + z.nx * 0.04, FY + MARKET.LEVELS[2] - 0.055, z.z, ry);
        put(small, sm, z.x + z.nx * 0.04, FY + MARKET.LEVELS[1] - 0.055, z.z, ry);
        put(card, big, z.shelf + z.nx * 0.2, FY + 2.27, z.z, ry);
      }
    }
  }

  // ─────────── aravacha ───────────
  get pos() {
    return this.world.street.pos;
  }
  _local() {
    return MARKET.toLocal(this.pos.x, this.pos.z);
  }
  inMarket() {
    const [x, z] = this._local();
    const a = MARKET.area;
    return x > a.x1 && x < a.x2 && z > a.z1 && z < a.z2;
  }
  get count() {
    return this.cart ? this.cart.items.length : 0;
  }
  total() {
    return this.cart ? this.cart.items.reduce((s, it) => s + FOODS[it.id].price, 0) : 0;
  }

  takeCart() {
    if (this.cart) return;
    const group = makeCart();
    this.world.scene.add(group);
    this.cart = { group, items: [], heights: SLOTS.map(() => 0) };
    this.cartYaw = this.world.street.yaw + Math.PI;
    this._placeCart(1);
    // aravachani ko'rish uchun nigoh biroz pastga
    const st = this.world.street;
    if (st.pitch > -0.22) st.pitch = -0.3;
    this.world.hooks.onToast?.("🛒 Aravacha olindi. Javonga qarab E — mahsulotni solish, Q — oxirgisini qaytarish. Keyin kassaga boring");
    this._changed();
  }

  /** Aravachani joyiga qaytarish (ichidagilar javonga qaytadi) */
  drop(msg) {
    this.token++;
    for (const f of this.flights) f.mesh.removeFromParent();
    this.flights = [];
    if (this.scan) for (const it of this.scan.items) it.mesh.removeFromParent();
    this.scan = null;
    this.scanned = [];
    if (this.cart) this.cart.group.removeFromParent();
    this.cart = null;
    this.stage = 'shop';
    this.busy = false;
    if (msg) this.world.hooks.onToast?.(msg);
    this._changed();
  }

  _placeCart(k) {
    const g = this.cart.group;
    const st = this.world.street;
    this.cartYaw += angDiff(st.yaw + Math.PI, this.cartYaw) * k;
    const fx = Math.sin(this.cartYaw),
      fz = Math.cos(this.cartYaw);
    g.position.set(this.pos.x + fx * CART_D, FY, this.pos.z + fz * CART_D);
    g.rotation.y = this.cartYaw;
  }

  /** Aravacha shu nuqtada javon yoki devorga tegadimi */
  _cartHit(px, pz, yaw) {
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    const st = this.world.street;
    return st.blocked(px + fx * CART_D, pz + fz * CART_D, 0.24) || st.blocked(px + fx * (CART_D + LEN / 2), pz + fz * (CART_D + LEN / 2), 0.2);
  }

  /** street.js yurishda so'raydi: o'yinchi (x, z) ga o'ta oladimi */
  blocks(x, z) {
    if (!this.cart || this.busy) return false;
    const [lx] = MARKET.toLocal(x, z);
    // to'lanmagan mahsulot bilan do'kondan chiqib bo'lmaydi
    if (this.cart.items.length && lx > MARKET.area.x2 - 0.5) {
      if (performance.now() - this.warnT > 3500) {
        this.warnT = performance.now();
        this.world.hooks.onToast?.("💳 Aravachada to'lanmagan mahsulot bor — avval kassada to'lang (yoki Q bilan javonga qaytaring)");
      }
      return true;
    }
    const yaw = this.world.street.yaw;
    return this._cartHit(x, z, yaw) && !this._cartHit(this.pos.x, this.pos.z, yaw);
  }

  // ─────────── mahsulot tanlash ───────────
  /** O'yinchi qarab turgan mahsulot bo'limi */
  _target() {
    const [px, pz] = this._local();
    const yaw = this.world.street.yaw;
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    let best = null,
      bs = -Infinity;
    for (const z of MARKET.zones) {
      // bo'limning eng yaqin nuqtasi (javon bo'ylab)
      const qx = z.nx ? z.x : THREE.MathUtils.clamp(px, z.x - z.w / 2, z.x + z.w / 2);
      const qz = z.nx ? THREE.MathUtils.clamp(pz, z.z - z.w / 2, z.z + z.w / 2) : z.z;
      const dx = qx - px,
        dz = qz - pz;
      const d = Math.hypot(dx, dz);
      if (d > 2.1 || d < 0.05) continue;
      if ((px - qx) * z.nx + (pz - qz) * z.nz < 0.15) continue; // bo'limning orqa tomonida
      const cos = (dx * fx + dz * fz) / d;
      if (cos < 0.5) continue;
      const score = cos - d * 0.12;
      if (score > bs) {
        bs = score;
        best = z;
      }
    }
    return best;
  }

  _checkout() {
    const [px, pz] = this._local();
    for (const zc of MARKET.checkouts) if (px > -17.8 && px < -12.4 && Math.abs(pz - (zc - 0.95)) < 0.9) return zc;
    return null;
  }

  _nearCorral() {
    const [px, pz] = this._local();
    const c = MARKET.corral;
    return Math.hypot(px - c.x, pz - c.z) < 2.1;
  }

  _itemMesh(id) {
    const d = PROD[id];
    const g = new THREE.Group();
    for (const pt of d.parts) {
      const m = new THREE.Mesh(GEO[pt.g], this._partMat(id, pt));
      m.position.set(...pt.p);
      m.scale.set(...pt.s);
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }

  pick(zone) {
    if (!this.cart || this.busy) return;
    if (this.cart.items.length >= MAX_ITEMS) {
      this.world.hooks.onToast?.(`🛒 Aravacha to'ldi (${MAX_ITEMS} ta) — kassaga boring`);
      return;
    }
    const d = PROD[zone.id];
    const mesh = this._itemMesh(zone.id);
    const [wx, wz] = MARKET.toWorld(zone.x - zone.nx * 0.15, zone.z - zone.nz * 0.15);
    const from = new THREE.Vector3(wx, zone.kind === 'bin' ? FY + 0.95 : this.pos.y + 1.1, wz);
    mesh.position.copy(from);
    mesh.rotation.y = this.cartYaw + (Math.random() - 0.5) * 0.6;
    this.world.scene.add(mesh);
    // aravachadagi eng past katak
    const H = this.cart.heights;
    let si = 0;
    for (let i = 1; i < H.length; i++) if (H[i] < H[si] - 0.01) si = i;
    const [sx, sz] = SLOTS[si];
    const local = new THREE.Vector3(sx + (Math.random() - 0.5) * 0.04, 0.452 + H[si], sz + (Math.random() - 0.5) * 0.04);
    H[si] += d.h + 0.004;
    const item = { id: zone.id, mesh, slot: si, h: d.h + 0.004, zone };
    this.cart.items.push(item);
    this.flights.push({ mesh, from, local, t: 0, dur: 0.42, item, ry: (Math.random() - 0.5) * 0.5 });
    this._changed();
  }

  removeLast() {
    if (!this.cart || this.busy || !this.cart.items.length) return false;
    const it = this.cart.items.pop();
    this.cart.heights[it.slot] = Math.max(0, this.cart.heights[it.slot] - it.h);
    this.flights = this.flights.filter((f) => f.item !== it);
    const z = it.zone;
    const [wx, wz] = MARKET.toWorld(z.x - z.nx * 0.2, z.z - z.nz * 0.2);
    const from = new THREE.Vector3();
    it.mesh.getWorldPosition(from);
    this.world.scene.attach(it.mesh);
    this.flights.push({ mesh: it.mesh, from, to: new THREE.Vector3(wx, FY + 1.0, wz), t: 0, dur: 0.35, back: true });
    this.world.hooks.onToast?.(`↩ ${FOODS[it.id].emoji} ${FOODS[it.id].name} javonga qaytarildi`);
    this._changed();
    return true;
  }

  // ─────────── kassa ───────────
  _startCheckout(zc) {
    const st = this.world.street;
    this.stage = 'scan';
    this.busy = true;
    this.scanned = [];
    const lane = zc - 0.95;
    const [tx, tz] = MARKET.toWorld(-13.55, lane);
    const [cx, cz] = MARKET.toWorld(-15.35, lane);
    // uchib ketayotganlari darhol aravachadagi joyiga tushadi
    for (const f of this.flights.filter((q) => q.item)) {
      this.cart.group.add(f.mesh);
      f.mesh.position.copy(f.local);
      f.mesh.rotation.set(0, f.ry, 0);
    }
    this.flights = this.flights.filter((f) => !f.item);
    this.scan = {
      zc,
      t: 0,
      next: 0.9,
      queue: [...this.cart.items],
      items: [],
      from: { x: this.pos.x, z: this.pos.z, yaw: st.yaw, pitch: st.pitch },
      to: { x: tx, z: tz, yaw: Math.PI, pitch: -0.46 },
      cartTo: { x: cx, z: cz, yaw: Math.PI / 2 },
      cartFrom: { x: this.cart.group.position.x, z: this.cart.group.position.z, yaw: this.cartYaw },
      done: 0,
      wait: 0,
    };
    this.world.hooks.onToast?.('🧾 Kassir mahsulotlarni skanerlayapti…');
    this._changed();
  }

  _updateScan(dt) {
    const S = this.scan;
    const st = this.world.street;
    S.t += dt;
    // o'yinchi kassa oldiga, aravacha yon tomonga o'tadi
    if (S.t < 0.9) {
      const k = ease(Math.min(1, S.t / 0.8));
      st.pos.x = S.from.x + (S.to.x - S.from.x) * k;
      st.pos.z = S.from.z + (S.to.z - S.from.z) * k;
      st.yaw = S.from.yaw + angDiff(S.to.yaw, S.from.yaw) * k;
      st.pitch = S.from.pitch + (S.to.pitch - S.from.pitch) * k;
      const g = this.cart.group;
      g.position.x = S.cartFrom.x + (S.cartTo.x - S.cartFrom.x) * k;
      g.position.z = S.cartFrom.z + (S.cartTo.z - S.cartFrom.z) * k;
      g.rotation.y = this.cartYaw = S.cartFrom.yaw + angDiff(S.cartTo.yaw, S.cartFrom.yaw) * k;
    }
    // navbatdagi mahsulot aravachadan lentaga
    S.next -= dt;
    if (S.next <= 0 && S.queue.length) {
      S.next = 0.55;
      const it = S.queue.pop();
      const from = new THREE.Vector3();
      it.mesh.getWorldPosition(from);
      this.world.scene.attach(it.mesh);
      it.lane = { t: 0, from, z: S.zc - 0.05 + (Math.random() - 0.5) * 0.16, x: -14.1, scanned: false, ry: it.mesh.rotation.y };
      S.items.push(it);
    }
    const beltY = FY + 0.882;
    for (const it of S.items) {
      const L = it.lane;
      L.t += dt;
      if (L.t < 0.35) {
        // aravachadan lenta boshiga uchib tushadi
        const k = ease(L.t / 0.35);
        const [wx, wz] = MARKET.toWorld(L.x, L.z);
        it.mesh.position.set(L.from.x + (wx - L.from.x) * k, L.from.y + (beltY - L.from.y) * k + Math.sin(Math.PI * k) * 0.25, L.from.z + (wz - L.from.z) * k);
        it.mesh.rotation.y = L.ry + angDiff(0, L.ry) * k;
        continue;
      }
      // lenta bo'ylab skanerga, keyin qadoqlash joyiga
      if (L.x < -12.45) L.x = Math.min(-12.45, L.x + 0.95 * dt);
      else if (!L.bag) {
        L.bag = true;
        L.bx = -11.95 + (Math.random() - 0.5) * 0.4;
        L.bz = S.zc + (Math.random() - 0.5) * 0.4;
        L.bt = 0;
      }
      if (!L.scanned && L.x >= -13.0) {
        L.scanned = true;
        this.scanned.push(it.id);
        this.world.street.audio?.scanBeep();
        this._changed();
      }
      if (L.bag) {
        L.bt += dt;
        const k = ease(Math.min(1, L.bt / 0.4));
        const [ax, az] = MARKET.toWorld(L.x, L.z);
        const [bx, bz] = MARKET.toWorld(L.bx, L.bz);
        it.mesh.position.set(ax + (bx - ax) * k, beltY + 0.005 + Math.sin(Math.PI * k) * 0.08, az + (bz - az) * k);
        if (k >= 1 && !L.done) {
          L.done = true;
          S.done++;
        }
      } else {
        const [wx, wz] = MARKET.toWorld(L.x, L.z);
        it.mesh.position.set(wx, beltY, wz);
      }
    }
    // hammasi skanerlandi — chek va to'lov
    if (!S.queue.length && S.done >= S.items.length && S.items.length) {
      S.wait += dt;
      if (S.wait > 0.5 && this.stage === 'scan') this._pay();
    }
  }

  async _pay() {
    this.stage = 'pay';
    this._changed();
    const tok = this.token;
    const counts = {};
    for (const id of this.scanned) counts[id] = (counts[id] || 0) + 1;
    const items = Object.entries(counts).map(([id, qty]) => ({ id, qty }));
    let ok = false;
    try {
      ok = await (this.world.hooks.onMarketPay?.({ items, total: this.total() }) ?? false);
    } catch {
      ok = false;
    }
    if (tok !== this.token || !this.cart) return; // o'yinchi ko'chadan chiqib ketgan
    if (ok) {
      // xarid qadoqlandi — aravacha joyiga qaytadi
      this.world.street.audio?.chime();
      this.drop();
      return;
    }
    // to'lanmadi — mahsulotlar aravachaga qaytadi
    const S = this.scan;
    this.cart.heights = SLOTS.map(() => 0);
    for (const it of S.items) {
      const H = this.cart.heights;
      let si = 0;
      for (let i = 1; i < H.length; i++) if (H[i] < H[si] - 0.01) si = i;
      it.slot = si;
      this.cart.group.attach(it.mesh);
      it.mesh.position.set(SLOTS[si][0], 0.452 + H[si], SLOTS[si][1]);
      it.mesh.rotation.set(0, (Math.random() - 0.5) * 0.5, 0);
      H[si] += it.h;
      delete it.lane;
    }
    this.cart.items = [...S.items].reverse();
    this.scan = null;
    this.scanned = [];
    this.stage = 'shop';
    this.busy = false;
    this._changed();
  }

  // ─────────── street.js bilan aloqa ───────────
  prompt() {
    if (!this.world.street.active || this.world.street.driving || !this.inMarket()) return null;
    if (this.stage === 'scan') return '🧾 Kassir mahsulotlarni skanerlayapti…';
    if (this.stage === 'pay') return "💳 Chekni tekshirib to'lang";
    if (this.cart?.items.length && this._checkout() != null) return `E — 💳 Kassa: mahsulotlarni lentaga qo'yish (${this.cart.items.length} ta · $${this.total()})`;
    const z = this._target();
    if (z) {
      const it = FOODS[z.id];
      return this.cart ? `E — ${it.emoji} ${it.name} · $${it.price} → aravachaga` : `${it.emoji} ${it.name} · $${it.price} — avval kirish yonidan aravacha oling`;
    }
    if (this._nearCorral()) return this.cart ? (this.cart.items.length ? null : 'E — 🛒 aravachani joyiga qaytarish') : 'E — 🛒 aravacha olish';
    return this.cart ? null : '🛒 Xarid uchun kirish yonidagi aravachani oling';
  }

  /** E bosildi: supermarket ichida bo'lsa — true (boshqa amal bajarilmaydi) */
  interact() {
    if (!this.inMarket()) return false;
    if (this.busy) return true;
    if (this.cart?.items.length) {
      const zc = this._checkout();
      if (zc != null) {
        this._startCheckout(zc);
        return true;
      }
    }
    const z = this._target();
    if (z) {
      if (this.cart) this.pick(z);
      else this.world.hooks.onToast?.('🛒 Avval aravacha oling — ular kirish yonida turibdi');
      return true;
    }
    if (this._nearCorral()) {
      if (!this.cart) this.takeCart();
      else if (!this.cart.items.length) this.drop('🛒 Aravacha joyiga qaytarildi');
      return true;
    }
    return true;
  }

  state() {
    if (!this.cart && this.stage === 'shop') return null;
    const group = (ids) => {
      const m = new Map();
      for (const id of ids) m.set(id, (m.get(id) || 0) + 1);
      return [...m].map(([id, qty]) => ({ id, qty, name: FOODS[id].name, emoji: FOODS[id].emoji, price: FOODS[id].price }));
    };
    const ids = this.cart ? this.cart.items.map((i) => i.id) : [];
    return {
      cart: !!this.cart,
      stage: this.stage,
      count: ids.length,
      total: this.total(),
      items: group(ids),
      scanned: this.stage === 'shop' ? [] : this.scanned.map((id) => ({ id, name: FOODS[id].name, emoji: FOODS[id].emoji, price: FOODS[id].price })),
      scanTotal: this.scanned.reduce((s, id) => s + FOODS[id].price, 0),
    };
  }

  _changed() {
    this.world.street?.emit();
  }

  update(dt) {
    const st = this.world.street;
    if (!st?.active || st.driving) {
      if (this.cart) this.drop();
      return;
    }
    const inside = this.inMarket();
    if (inside && !this.hinted && !this.cart) {
      this.hinted = true;
      this.world.hooks.onToast?.('🛒 SENSEY MARKET: kirish yonidagi aravachani oling (E), javonlardan mahsulot tanlang va kassada to\'lang');
    }
    if (!this.cart) return;
    // bo'sh aravacha bilan do'kondan chiqildi — o'zi joyiga qaytadi
    if (!inside && !this.cart.items.length && !this.busy) return this.drop('🛒 Aravacha joyiga qaytarildi');
    if (this.scan) this._updateScan(dt);
    else this._placeCart(Math.min(1, dt * 9));
    // uchayotgan mahsulotlar
    for (const f of [...this.flights]) {
      f.t += dt;
      const k = ease(Math.min(1, f.t / f.dur));
      if (f.back) {
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(Math.PI * k) * 0.25;
        f.mesh.scale.setScalar(1 - k * 0.6);
        if (k >= 1) {
          f.mesh.removeFromParent();
          this.flights.splice(this.flights.indexOf(f), 1);
        }
        continue;
      }
      const to = this.cart.group.localToWorld(this._v.copy(f.local));
      f.mesh.position.lerpVectors(f.from, to, k);
      f.mesh.position.y += Math.sin(Math.PI * k) * 0.35;
      if (k >= 1) {
        this.cart.group.add(f.mesh);
        f.mesh.position.copy(f.local);
        f.mesh.rotation.set(0, f.ry, 0);
        this.flights.splice(this.flights.indexOf(f), 1);
        st.audio?.thud();
      }
    }
  }
}

