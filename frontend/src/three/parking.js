// Avtoturargohlar: sohil bo'yidagi do'kon va binolar oldida (City Mall, restoran, Sensey Oshxona, Sensey Tower)
// va qishloq plyaji yonida. Oq chiziqli joylar, g'ildirak to'xtatgichlar, "P" belgisi; ba'zi joylarda mashina turadi
// (traffic.setParked — o'yinchi ularga o'tirib haydashi ham mumkin). Uylar hovlisidagi turargoh — plot.js da.
import * as THREE from 'three';
import { BRIDGE, EDGE_S, FAR_SHORE, MALL, OSHXONA, RESTAURANT, TOWER } from './layout.js';
import { rng } from './textures.js';

const SW_H = 0.15; // sohil bo'yi maydoni (tosh plitka) balandligi
const BAY_W = 2.7; // bitta joy eni
const VX = BRIDGE.x;

// x1…x2 — turargoh, z1…z2 — joylar chuqurligi, nose — mashina tumshug'i (+1: +z tomonga), gaps — bo'sh qoldiriladigan joylar (eshik oldi)
const front = (B, gap) => ({ x1: B.x - B.w / 2, x2: B.x + B.w / 2, z1: EDGE_S + 0.95 /* yo'l chetidagi chiroq ustunlari z ≈ EDGE+0.6 da */, z2: EDGE_S + 5.75, y: SW_H, nose: 1, gaps: [[B.x - gap, B.x + gap]] });
export const LOTS = [
  { key: 'lot-mall', ...front(MALL, 5.5), fill: 0.55 },
  { key: 'lot-restaurant', ...front(RESTAURANT, 4.5), fill: 0.6 },
  { key: 'lot-oshxona', ...front(OSHXONA, 4), fill: 0.5 },
  { key: 'lot-tower', ...front(TOWER, 4), fill: 0.65 },
  // plyaj: ikki qator, o'rtasida o'tish yo'lagi (ko'prikdan tushadigan yo'lga ulanadi)
  { key: 'lot-beach-s', x1: VX - 82, x2: VX - 8, z1: FAR_SHORE + 44.8, z2: FAR_SHORE + 49.6, y: 0.03, nose: -1, gaps: [], fill: 0.45 },
  { key: 'lot-beach-n', x1: VX - 82, x2: VX - 6, z1: FAR_SHORE + 54.6, z2: FAR_SHORE + 59.4, y: 0.03, nose: 1, gaps: [], fill: 0.4 },
];

// joylar orasidagi o'tish yo'laklari (asfalt): plyaj turargohining o'rtasi — ko'prikdan tushadigan yo'lgacha
const APRONS = [{ x1: VX - 82, x2: VX - 5, z1: FAR_SHORE + 49.6, z2: FAR_SHORE + 54.6, y: 0.03 }];

/** Turargohdagi joylar markazlari */
function bays(L) {
  const n = Math.floor((L.x2 - L.x1) / BAY_W);
  const x0 = (L.x1 + L.x2) / 2 - (n * BAY_W) / 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = x0 + i * BAY_W,
      b = a + BAY_W;
    if (L.gaps.some(([g1, g2]) => b > g1 && a < g2)) continue;
    out.push({ x: a + BAY_W / 2, a, b });
  }
  return out;
}

let pMat = null;
function parkSign() {
  if (pMat) return pMat;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1d5fbf';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(7, 7, 114, 114);
  g.fillStyle = '#ffffff';
  g.font = '900 92px Manrope, "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  pMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 });
  pMat.userData.ownUV = true; // Builder dunyo UV'sini qo'ymasin
  return pMat;
}

/** Turargohlarni shahar Builder'iga chizadi */
export function buildParking(b) {
  for (const A of APRONS) {
    b.flat('asphalt', A.x2 - A.x1, A.z2 - A.z1, (A.x1 + A.x2) / 2, A.y + 0.003, (A.z1 + A.z2) / 2);
    // yo'nalish strelkalari o'rniga — o'rta chiziq (uzuq-uzuq)
    for (let x = A.x1 + 3; x < A.x2 - 3; x += 6) b.flat('roadLine', 2.4, 0.12, x, A.y + 0.007, (A.z1 + A.z2) / 2);
  }
  for (const L of LOTS) {
    const list = bays(L);
    if (!list.length) continue;
    const y = L.y;
    const zc = (L.z1 + L.z2) / 2,
      d = L.z2 - L.z1;
    // asfalt (eshik oldidagi bo'shliqlarda — yo'q)
    let run = null;
    const flush = () => {
      if (run) b.flat('asphalt', run.b - run.a, d, (run.a + run.b) / 2, y + 0.004, zc);
      run = null;
    };
    for (const q of list) {
      if (run && Math.abs(run.b - q.a) < 0.01) run.b = q.b;
      else {
        flush();
        run = { a: q.a, b: q.b };
      }
    }
    flush();
    // chiziqlar: joylar orasida va oldingi (yo'lak tomondagi) chegara
    const head = L.nose > 0 ? L.z2 : L.z1; // tumshuq tomoni
    const lineD = d - 0.3;
    const lz = zc + (L.nose > 0 ? 0.15 : -0.15);
    for (const q of list) {
      b.flat('roadLine', 0.12, lineD, q.a + 0.06, y + 0.008, lz);
      b.flat('roadLine', 0.12, lineD, q.b - 0.06, y + 0.008, lz);
      // g'ildirak to'xtatgich (beton)
      b.box('curb', 1.7, 0.1, 0.18, q.x, y + 0.05, head - L.nose * 0.55);
    }
    // aylana yo'lak tomonda: "P" belgisi (turargohning ikki chetida)
    const tail = L.nose > 0 ? L.z1 : L.z2;
    for (const x of [list[0].a - 0.6, list[list.length - 1].b + 0.6]) {
      b.cyl('metalBlack', 0.04, 0.04, 2.3, x, y + 1.15, tail + L.nose * 0.6, 8);
      for (const ry of [0, Math.PI]) b.add(new THREE.PlaneGeometry(0.62, 0.62), parkSign(), { x, y: y + 2.2, z: tail + L.nose * 0.6 + (ry ? 0.03 : -0.03), ry: ry + (L.nose > 0 ? Math.PI : 0) });
    }
  }
}

/** Turargohlarda turgan mashinalar: [{ key, list: [{ x, y, z, ry }] }] */
export function parkingCars() {
  const r = rng(5150);
  return LOTS.map((L) => ({
    key: L.key,
    list: bays(L)
      .filter(() => r() < L.fill)
      .map((q) => ({
        x: q.x + (r() - 0.5) * 0.25,
        y: L.y + 0.03,
        z: (L.z1 + L.z2) / 2 + L.nose * 0.15,
        ry: (L.nose > 0 ? 0 : Math.PI) + (r() < 0.2 ? Math.PI : 0) + (r() - 0.5) * 0.06,
      })),
  }));
}
