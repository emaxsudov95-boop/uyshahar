// QISHLOQ CHOYXONASI — ko'prikning qishloq tomonidagi uchida, ko'l bo'yida: tosh supa ustida tok ishkomi,
// tagida to'rtta so'ri (ko'rpacha, yostiq, xontaxtada choynak-piyola, non), choyxona uychasi va samovar,
// o'choqdagi qozon, kechasi yonadigan fonarlar. Hammasi bitta Builder'ga qo'shiladi (bir necha draw call).
import * as THREE from 'three';
import { TEAHOUSE } from './layout.js';
import { bench, canvasMat } from './city.js';
import { matVariant } from './materials.js';

export { TEAHOUSE };

const LANTERN = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb860, emissiveIntensity: 1.4, roughness: 0.6 });
LANTERN.userData.noCast = true;

/** box(x1, x2, z1, z2) — to'siq (ko'chada yurganda) */
export function buildTeahouse(b, trees, box) {
  const T = TEAHOUSE;
  const H = T.h; // supa balandligi
  const wood = matVariant('deckWood', 0x8a5a34);
  const dark = matVariant('walnut', 0x5a3820);
  const red = matVariant('trimWhite', 0xa3202a, { roughness: 0.9 });
  const leaf = matVariant('trimWhite', 0x4c8a2c, { roughness: 0.85 });
  const grape = matVariant('trimWhite', 0x5b2a6e, { roughness: 0.45 });
  const brass = matVariant('brass', 0xd0a040, { roughness: 0.3, metalness: 0.85 });
  const CUSH = [0xd94f3d, 0x2f6fb5, 0xe8b432, 0x3e9a5a, 0xb0407a];
  b.push(T.x, 0, T.z);

  // tosh supa va zinapoya (shimolda — qishloq yo'li tomonda)
  b.box('stoneSlabs', T.w, H, T.d, 0, H / 2, 0);
  b.box('fountainStone', T.w + 0.3, 0.12, T.d + 0.3, 0, H - 0.04, 0);
  b.box('stoneSlabs', 3, H / 2, 1, 0, H / 4, T.d / 2 + 0.5);

  // tok ishkomi: ustunlar, to'sinlar, panjara va barglar
  const top = H + 3.1;
  for (let x = -T.w / 2 + 1; x <= T.w / 2 - 1 + 0.01; x += (T.w - 2) / 4)
    for (const z of [-T.d / 2 + 0.8, T.d / 2 - 0.8]) {
      b.cyl(wood, 0.12, 0.14, top - H, x, (top + H) / 2, z, 8);
      box(T.x + x - 0.2, T.x + x + 0.2, T.z + z - 0.2, T.z + z + 0.2);
    }
  for (const z of [-T.d / 2 + 0.8, T.d / 2 - 0.8]) b.box(wood, T.w - 1.6, 0.18, 0.18, 0, top, z);
  for (let x = -T.w / 2 + 1; x <= T.w / 2 - 1 + 0.01; x += 1.1) b.box(dark, 0.08, 0.08, T.d - 1.2, x, top + 0.13, 0);
  const r = mulberry(77);
  for (let i = 0; i < 70; i++) {
    const x = (r() - 0.5) * (T.w - 1.4),
      z = (r() - 0.5) * (T.d - 1.4);
    b.sphere(leaf, 0.7 + r() * 0.5, x, top + 0.35 + r() * 0.2, z, { seg: 7, segY: 5, sy: 0.35 });
  }
  // osilib turgan uzum boshlari
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * (T.w - 2),
      z = (r() - 0.5) * (T.d - 2);
    for (let k = 0; k < 6; k++) b.sphere(grape, 0.07, x + ((k % 2) - 0.5) * 0.1, top - 0.15 - k * 0.07, z + (k % 3) * 0.05, { seg: 6, segY: 4 });
  }
  // fonarlar (kechasi yonadi)
  for (const x of [-7, 0, 7]) {
    b.box('metalRail', 0.02, 0.5, 0.02, x, top - 0.25, 0);
    b.sphere(LANTERN, 0.2, x, top - 0.6, 0, { seg: 10, segY: 8 });
  }

  // so'rilar: yog'och karavot, panjara, qizil ko'rpacha, yostiqlar, xontaxta, choynak va piyolalar, non
  const tapchan = (x, z, ry, k) => {
    b.push(x, H, z, ry);
    for (const sx of [-1.35, 1.35]) for (const sz of [-1.1, 1.1]) b.box(wood, 0.14, 0.55, 0.14, sx, 0.27, sz);
    b.box(wood, 2.9, 0.12, 2.4, 0, 0.55, 0);
    b.box(red, 2.7, 0.08, 2.2, 0, 0.65, 0);
    // panjara: orqa va yonlarda
    b.box(dark, 2.9, 0.08, 0.08, 0, 1.15, -1.16);
    for (const sx of [-1.41, 1.41]) b.box(dark, 0.08, 0.08, 2.4, sx, 1.15, 0);
    for (let q = -1.2; q <= 1.21; q += 0.4) b.box(dark, 0.05, 0.5, 0.05, q, 0.9, -1.16);
    for (const sx of [-1.41, 1.41]) for (let q = -0.9; q <= 0.91; q += 0.45) b.box(dark, 0.05, 0.5, 0.05, sx, 0.9, q);
    // yostiqlar
    for (let q = -1; q <= 1; q++) b.box(matVariant('trimWhite', CUSH[(k + q + 3) % CUSH.length], { roughness: 0.95 }), 0.7, 0.4, 0.22, q * 0.85, 0.88, -0.98);
    // xontaxta
    b.box(dark, 1.3, 0.06, 0.9, 0, 0.98, 0.15);
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.35, 0.35]) b.box(dark, 0.06, 0.28, 0.06, sx, 0.83, 0.15 + sz);
    // choynak, piyolalar, non
    b.sphere('trimWhite', 0.11, -0.2, 1.11, 0.1, { seg: 10, segY: 8 });
    b.cyl('trimWhite', 0.03, 0.02, 0.12, -0.08, 1.13, 0.1, 6);
    for (const [px, pz] of [[0.15, -0.1], [0.3, 0.25], [-0.35, 0.4]]) b.cyl(matVariant('trimWhite', 0x2f6fb5), 0.045, 0.03, 0.05, px, 1.04, pz, 8);
    b.cyl(matVariant('trimWhite', 0xc98a45, { roughness: 0.9 }), 0.17, 0.17, 0.04, 0.35, 1.03, -0.05, 14);
    b.pop();
    box(T.x + x - 1.5, T.x + x + 1.5, T.z + z - 1.3, T.z + z + 1.3);
  };
  tapchan(-7.5, -2.6, 0, 0);
  tapchan(-2.5, -2.6, 0, 1);
  tapchan(2.5, -2.6, 0, 2);
  tapchan(-7.5, 3.4, Math.PI, 3);
  tapchan(-2.5, 3.4, Math.PI, 4);

  // choyxona uychasi (sharqiy uchida): oq devor, yog'och ayvon, yozuv
  const hx = T.w / 2 - 3.4;
  b.box('stuccoWhite', 5, 3.2, 6, hx, H + 1.6, 1.5);
  b.box(matVariant('roofTiles', 0x7a4a2c), 5.6, 0.25, 6.6, hx, H + 3.32, 1.5);
  b.box('doorDark', 0.1, 2.1, 1.1, hx - 2.52, H + 1.05, 2.6);
  b.box('glassCityLit', 0.1, 1.0, 1.4, hx - 2.52, H + 1.9, 0.2);
  box(T.x + hx - 2.5, T.x + hx + 2.5, T.z + 1.5 - 3, T.z + 1.5 + 3);
  const sign = canvasMat(768, 128, (g, w, h) => {
    g.fillStyle = '#2b5a2f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8c27a';
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#fff3d6';
    g.font = '800 62px Manrope, "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('QISHLOQ CHOYXONASI', w / 2, h / 2 + 3, w - 40);
  }, 0.35);
  b.add(new THREE.PlaneGeometry(6.2, 1.03), sign, { x: 0, y: top + 0.9, z: T.d / 2 - 0.62, ownUV: true });
  b.box(dark, 6.4, 1.15, 0.08, 0, top + 0.9, T.d / 2 - 0.7);

  // samovar va o'choqdagi qozon (uycha oldida)
  const sx = hx - 3.2,
    sz = -3.6;
  b.box('stoneSlabs', 1.4, 0.8, 1.0, sx, H + 0.4, sz);
  b.cyl(brass, 0.32, 0.36, 0.7, sx, H + 1.15, sz, 16);
  b.sphere(brass, 0.3, sx, H + 1.5, sz, { seg: 14, segY: 10 });
  b.cyl(brass, 0.06, 0.06, 0.4, sx, H + 1.9, sz, 8);
  b.cyl('metalBlack', 0.13, 0.13, 0.16, sx, H + 2.15, sz, 10);
  box(T.x + sx - 0.75, T.x + sx + 0.75, T.z + sz - 0.55, T.z + sz + 0.55);
  b.box('stoneSlabs', 1.8, 0.75, 1.8, sx + 2.6, H + 0.37, sz);
  b.add(new THREE.SphereGeometry(0.75, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 'metalBlack', { x: sx + 2.6, y: H + 1.05, z: sz });
  b.cyl('walnut', 0.8, 0.8, 0.06, sx + 2.6, H + 1.08, sz, 16);
  box(T.x + sx + 1.7, T.x + sx + 3.5, T.z + sz - 0.9, T.z + sz + 0.9);

  b.pop();

  // atrofida daraxtlar va ko'lga qaragan skameykalar
  for (const [dx, dz] of [[-15, -6], [-15, 6], [15, -8], [16, 7], [-4, -12], [8, -12]]) trees.add(dz < -10 ? 'tall' : 'round', T.x + dx, T.z + dz, 0.95, 0);
  for (const dx of [-9, -3, 3]) bench(b, T.x + dx, 0, T.z - T.d / 2 - 4.5, Math.PI);
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
