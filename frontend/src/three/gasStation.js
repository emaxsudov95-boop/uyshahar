// SENSEY OIL — sohil bo'yidagi yoqilg'i quyish shoxobchasi (AZS), avtomoykaning sharqida.
// Soyabon (kanop) ostida orolcha va ikkita benzin kolonkasi, yo'l chetida narxlar ustuni, orqada 24/7 do'koncha.
// Mashinani soyabon ostida to'xtatib E bosilsa — benzin quyish oynasi (street.js → hooks.onFuel).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant } from './materials.js';
import { AZS } from './layout.js';
import { FUEL_PRICE } from '../../../backend/game/rules.js';

const A = AZS;
const FY = 0.16; // sohil maydoni sathi
const CH = 5.2; // soyabon balandligi
const HW = A.w / 2,
  HD = A.d / 2;
const lx = (x) => A.x + x;
const lz = (z) => A.z + z;

/** Orolcha, ustunlar, narx ustuni va do'kon — to'siq (street.js) */
export const GAS_BOXES = [];
const block = (x1, x2, z1, z2) => GAS_BOXES.push({ x1: lx(x1), x2: lx(x2), z1: lz(z1), z2: lz(z2), gas: true });
block(-7.6, 7.6, -0.75, 0.75); // orolcha (ikkala kolonka va ustunlar shu yerda)
block(HW - 1.4, HW - 0.6, -HD - 0.9, -HD - 0.1); // narx ustuni
block(-4.5, 4.5, HD + 1.2, HD + 5.2); // 24/7 do'kon

function canvasMat(w, h, draw, emissive = 0.6) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive, roughness: 0.5 });
  m.userData.ownUV = true;
  return m;
}

const FONT = 'Manrope, "Segoe UI", Arial, sans-serif';
/** Soyabon chetidagi qizil lenta: "SENSEY OIL" */
const fasciaMat = () =>
  canvasMat(2048, 160, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#e2231a');
    grd.addColorStop(1, '#a8150f');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f';
    g.fillRect(0, h - 16, w, 16);
    g.fillStyle = '#fff';
    g.font = `800 96px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('⛽  SENSEY OIL', w / 2, h / 2 - 4);
  });

/** Yo'l chetidagi narxlar taxtasi */
const priceMat = () =>
  canvasMat(256, 512, (g, w, h) => {
    g.fillStyle = '#c81d15';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = `800 40px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('SENSEY', w / 2, 58);
    g.fillText('OIL', w / 2, 102);
    const rows = [
      ['AI-95', FUEL_PRICE.toFixed(2)],
      ['AI-92', (FUEL_PRICE * 0.9).toFixed(2)],
      ['DIZEL', (FUEL_PRICE * 0.95).toFixed(2)],
    ];
    rows.forEach(([a, b], i) => {
      const y = 150 + i * 112;
      g.fillStyle = '#16181c';
      g.fillRect(18, y, w - 36, 96);
      g.fillStyle = '#ffd23f';
      g.font = `700 28px ${FONT}`;
      g.fillText(a, w / 2, y + 34);
      g.fillStyle = '#7dff8a';
      g.font = `700 40px "Courier New", monospace`;
      g.fillText(`$${b}`, w / 2, y + 80);
    });
  }, 0.85);

/** Kolonka ekrani */
const pumpScreenMat = () =>
  canvasMat(256, 160, (g, w, h) => {
    g.fillStyle = '#0d1a12';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7dff8a';
    g.font = `700 34px "Courier New", monospace`;
    g.textAlign = 'right';
    g.fillText('0.00 L', w - 18, 56);
    g.fillText('$ 0.00', w - 18, 120);
  }, 0.9);

const shopSignMat = () =>
  canvasMat(1024, 160, (g, w, h) => {
    g.fillStyle = '#16181c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f';
    g.font = `800 84px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('24/7 MARKET', w / 2, h / 2 + 2);
  }, 0.8);

export class GasStation {
  constructor(world) {
    this.world = world;
    const b = new Builder();
    const white = matVariant('trimWhite', 0xf4f4f2, { roughness: 0.5 });
    const red = matVariant('trimWhite', 0xd8211a, { roughness: 0.45 });
    const grey = matVariant('concrete', 0x8d9096);
    const pumpBody = matVariant('trimWhite', 0xe9e9ea, { roughness: 0.35, metalness: 0.2 });
    const hose = matVariant('rubber', 0x111214);
    this.lightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 1.2, roughness: 0.3 });

    // beton maydon va orolcha
    b.flat(grey, A.w + 2, A.d + 2, A.x, FY + 0.012, A.z);
    b.boxB('curb', 15.2, 0.22, 1.5, A.x, FY, A.z);
    b.boxB(matVariant('roadLine', 0xffd23f), 15.4, 0.04, 0.12, A.x, FY + 0.22, A.z - 0.78);
    b.boxB(matVariant('roadLine', 0xffd23f), 15.4, 0.04, 0.12, A.x, FY + 0.22, A.z + 0.78);
    // ustunlar (orolcha uchlarida)
    for (const x of [-6.6, 6.6]) {
      b.boxB(white, 0.55, CH - 0.2, 0.55, lx(x), FY + 0.22, A.z);
      b.boxB(red, 0.6, 0.5, 0.6, lx(x), FY + 0.22, A.z);
    }
    // soyabon: oq tom, qizil lenta yon tomonlarda, ostida yorug' panellar
    b.box(white, A.w, 0.35, A.d, A.x, FY + CH + 0.45, A.z);
    b.box(white, A.w - 0.2, 0.06, A.d - 0.2, A.x, FY + CH + 0.25, A.z);
    for (const s of [-1, 1]) b.box(red, 0.08, 0.9, A.d, lx(s * HW), FY + CH + 0.45, A.z);
    for (const x of [-7, -2.4, 2.4, 7]) for (const z of [-3.6, 3.6]) b.box(this.lightMat, 2.6, 0.04, 0.9, lx(x), FY + CH + 0.21, lz(z));
    // kolonkalar (ikki tomonga qaragan)
    const screen = pumpScreenMat();
    for (const x of [-3, 3]) {
      b.boxB(pumpBody, 1.1, 1.85, 0.62, lx(x), FY + 0.22, A.z);
      b.boxB(red, 1.14, 0.32, 0.66, lx(x), FY + 2.07, A.z);
      b.boxB(matVariant('metalBlack', 0x222428), 1.14, 0.12, 0.66, lx(x), FY + 0.22, A.z);
      for (const s of [-1, 1]) {
        b.plane(screen, 0.62, 0.38, lx(x), FY + 1.55, lz(s * 0.315), { ry: s > 0 ? 0 : Math.PI });
        // shlang va pistolet
        b.cyl(hose, 0.025, 0.025, 1.1, lx(x + 0.42), FY + 1.2, lz(s * 0.36), 6);
        b.box(matVariant('metalBlack', 0x1a1b1e), 0.09, 0.22, 0.09, lx(x + 0.42), FY + 1.25, lz(s * 0.4));
        b.box(matVariant('trimWhite', 0x2bb24c), 0.12, 0.12, 0.05, lx(x - 0.3), FY + 1.1, lz(s * 0.32));
      }
    }
    // narxlar ustuni
    b.boxB(matVariant('metalBlack', 0x26282c), 0.3, 3.2, 0.3, lx(HW - 1), FY, lz(-HD - 0.5));
    b.box(red, 1.3, 2.6, 0.18, lx(HW - 1), FY + 4.4, lz(-HD - 0.5));
    // 24/7 do'kon
    b.boxB('stuccoWhite', 9, 3.4, 4, A.x, FY, lz(HD + 3.2));
    b.box('glassCityLit', 6.4, 2.2, 0.06, A.x - 0.6, FY + 1.4, lz(HD + 1.17));
    b.boxB('doorDark', 1.2, 2.3, 0.08, lx(3.4), FY, lz(HD + 1.18));
    b.box(shopSignMat(), 6, 0.9, 0.1, A.x, FY + 3.0, lz(HD + 1.12));
    b.box(red, 9.2, 0.25, 4.2, A.x, FY + 3.5, lz(HD + 3.2));
    this.group = b.build({ name: 'gas-station' });
    // narx taxtasi ikkala tomonda o'qilsin: Builder box UV — har yuzda to'liq rasm emas, shuning uchun alohida tekisliklar
    const pm = priceMat();
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.56), pm);
      p.position.set(lx(HW - 1), FY + 4.4, lz(-HD - 0.5 + s * 0.095));
      p.rotation.y = s > 0 ? 0 : Math.PI;
      this.group.add(p);
    }
    // lenta yozuvi: shimol (yo'l) va janub tomonida
    const fm = fasciaMat();
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(A.w, 0.9), fm);
      p.position.set(A.x, FY + CH + 0.45, lz(s * (HD + 0.01)));
      p.rotation.y = s > 0 ? 0 : Math.PI;
      this.group.add(p);
    }
    world.scene.add(this.group);
    this.boxes = GAS_BOXES;
  }

  /** Mashina soyabon ostida (kolonka yonida) turibdimi */
  inZone(x, z) {
    const dx = x - A.x,
      dz = z - A.z;
    return Math.abs(dx) < HW - 0.5 && Math.abs(dz) < HD + 0.5 && Math.abs(dz) > 0.9;
  }

  update(night = 0) {
    this.lightMat.emissiveIntensity = 0.6 + night * 1.8;
  }
}
