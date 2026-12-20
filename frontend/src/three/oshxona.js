// SENSEY OSHXONA — sohil bo'yidagi milliy taomlar oshxonasi. O'yinchi shu yerda ishlaydi (smena):
//   1) mijoz kirib stolga o'tiradi → o'yinchi stolga borib buyurtma oladi (E);
//   2) orqa devor bo'ylab o'choqlar: qozonda osh, tandirda somsa, mangalda shashlik, plitada lag'mon,
//      qasqonda manti, samovarda choy — o'choq yonida E bosilsa pishira boshlaydi;
//   3) taom tayyor bo'lgach olinadi (E) va mijoz stoliga olib boriladi (E) → mijoz yeb, pul va choychaqa qoldiradi;
//   4) mijoz ketgach stol tozalanadi (E). Uzoq kutgan mijoz jahli chiqib ketib qoladi, somsa va shashlik kuyib qolishi mumkin.
// Smena bo'lmaganda oshxona o'zicha ishlaydi: qozon yonida oshpaz, mijozlar kirib-chiqib turadi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat, matVariant } from './materials.js';
import { OSHXONA } from './layout.js';
import { makePlayerAvatar, poseAvatar } from './carDoor.js';
import { attachTo, findBone, workPose } from './restaurant.js';
import { rng } from './textures.js';
import { OSH_MENU, jobReward } from '../../../backend/game/rules.js';

/** Devorlar, peshtaxta, o'choqlar va stollar — ko'chada yurganda to'siq (street.js) */
export const OSHXONA_BOXES = [];

const O = OSHXONA;
const HW = O.w / 2,
  HD = O.d / 2;
const FY = 0.18; // pol sathi
const H = 4.6; // ichki balandlik
const T = 0.3; // devor qalinligi
const DOOR_W = 2.4; // kirish eshigi (shimolda, o'rtada)
const WIN_X = 8; // "Olib ketish" oynasi (shimoliy fasadda) — ovqat yetkazish ishi shu yerdan boshlanadi
const CZ = 3.0; // zal va oshxona orasidagi peshtaxta o'qi
const GAP = 1.3; // peshtaxta o'rtasidagi o'tish joyi (yarim kengligi)
const SZ = 7.55; // o'choqlar qatori (orqa devor yonida)
const FZ = 6.35; // o'choq oldida o'yinchi turadigan chiziq
const TRASH = { x: 1.85, z: 3.8 }; // chiqindi qutisi (oshxonaga kirishda)

const lx = (x) => O.x + x;
const lz = (z) => O.z + z;
const block = (x1, x2, z1, z2) => OSHXONA_BOXES.push({ x1: lx(x1), x2: lx(x2), z1: lz(z1), z2: lz(z2), osh: true });
// ichkari chiroqlari: zalning ikki yarmi va oshxona (o'choqlar ustida)
const LIGHT_SPOTS = [new THREE.Vector3(lx(-6), FY + 3.3, lz(-3.3)), new THREE.Vector3(lx(6), FY + 3.3, lz(-3.3)), new THREE.Vector3(lx(0), FY + 3.4, lz(5.6))];
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// zal: 2 qator × 4 stol; har stolda 2 o'rin (shimol va janub tomonida). aisle — o'ringa olib boradigan yo'lak (z)
export const TABLES = [];
{
  let n = 1;
  for (const z of [-5.4, -1.2])
    for (const x of [-8.4, -4.2, 4.2, 8.4]) {
      const row1 = z < -3;
      TABLES.push({
        n: n++,
        x,
        z,
        seats: [
          { x, z: z - 0.78, yaw: 0, aisle: row1 ? -7.3 : -3.3 },
          { x, z: z + 0.78, yaw: Math.PI, aisle: row1 ? -3.3 : 1.05 },
        ],
        busy: null,
        dirty: false,
        plate: null,
        cleanAt: 0,
      });
    }
}

// o'choqlar: har biri bitta taom pishiradi (rules.js → OSH_MENU[].station)
const STATION_X = { qozon: -9.6, tandir: -6.2, mangal: -2.9, plita: 2.8, qasqon: 6.2, samovar: 9.6 };
// tayyor taom qo'yiladigan joy (o'choqqa nisbatan)
const PLATE_AT = {
  qozon: [1.2, 0.86, -0.3],
  tandir: [1.15, 0.86, -0.3],
  mangal: [1.05, 0.86, -0.3],
  plita: [-0.45, 0.94, -0.42],
  qasqon: [-0.45, 0.94, -0.42],
  samovar: [-0.4, 0.89, -0.4],
};

// ─────────────────────────── Teksturalar ───────────────────────────
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function signMat(w, h, draw, emissive = 0.6) {
  const t = canvasTex(w, h, draw);
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive, roughness: 0.5, metalness: 0.05 });
  m.userData.ownUV = true;
  return m;
}
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'Manrope, "Segoe UI", Arial, sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

/** Ko'k koshin (sakkiz qirrali yulduzli naqsh) — 1 tekstura ≈ 0.8 m */
function tilePattern(g, w) {
  g.fillStyle = '#1b4a92';
  g.fillRect(0, 0, w, w);
  const star = (cx, cy, r, fill) => {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const rr = i % 2 ? r * 0.56 : r;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = w * 0.014;
    g.strokeStyle = '#f3efe2';
    g.stroke();
  };
  star(w / 2, w / 2, w * 0.31, '#36aec4');
  for (const [x, y] of [
    [0, 0],
    [w, 0],
    [0, w],
    [w, w],
  ])
    star(x, y, w * 0.31, '#e8c26a');
  g.beginPath();
  g.arc(w / 2, w / 2, w * 0.085, 0, Math.PI * 2);
  g.fillStyle = '#f3efe2';
  g.fill();
}
function tileMat() {
  const t = canvasTex(256, 256, (g, w) => tilePattern(g, w));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.25, 1.25);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.04 });
}

/** "SENSEY OSHXONA" — ko'k fonda oltin harflar, ostida "MILLIY TAOMLAR" */
function nameBoard(g, w, h) {
  g.fillStyle = '#123a78';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8c26a';
  g.lineWidth = h * 0.04;
  g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
  g.fillStyle = '#f3d27a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(h * 0.42)}px ${SERIF}`;
  g.letterSpacing = `${Math.round(h * 0.05)}px`;
  g.fillText('SENSEY OSHXONA', w / 2, h * 0.43, w - h * 0.5);
  g.letterSpacing = `${Math.round(h * 0.08)}px`;
  g.font = `600 ${Math.round(h * 0.16)}px ${SANS}`;
  g.fillStyle = '#ffffff';
  g.fillText('MILLIY TAOMLAR', w / 2, h * 0.79, w - h * 0.5);
}

/** Devordagi menyu: taomlar va narxlari */
function menuBoard(g, w, h) {
  g.fillStyle = '#1f2a24';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b08a4a';
  g.lineWidth = 10;
  g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = '#f3d27a';
  g.textAlign = 'center';
  g.font = `700 54px ${SERIF}`;
  g.fillText('MENYU', w / 2, 70);
  const items = Object.values(OSH_MENU);
  const top = 110,
    step = (h - top - 20) / items.length;
  items.forEach((d, i) => {
    const y = top + step * (i + 0.6);
    g.textAlign = 'left';
    g.font = `40px ${EMOJI}`;
    g.fillText(d.emoji, 34, y + 4);
    g.fillStyle = '#efe9dc';
    g.font = `600 34px ${SANS}`;
    g.fillText(d.name, 100, y);
    g.textAlign = 'right';
    g.fillStyle = '#f3d27a';
    g.font = `700 34px ${SANS}`;
    g.fillText(`$${d.price}`, w - 34, y);
    g.fillStyle = 'rgba(239,233,220,0.25)';
    g.fillRect(100, y + 18, w - 134, 2);
    g.fillStyle = '#f3d27a';
  });
}

/** So'zana (devorga osiladigan kashta): qizil gullar, yashil barglar */
function suzani(g, w, h) {
  g.fillStyle = '#efe4cc';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8c1f22';
  g.lineWidth = 18;
  g.strokeRect(12, 12, w - 24, h - 24);
  g.strokeStyle = '#2f5d3a';
  g.lineWidth = 5;
  g.strokeRect(34, 34, w - 68, h - 68);
  const flower = (x, y, r) => {
    g.fillStyle = '#b3262b';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#efe4cc';
    g.beginPath();
    g.arc(x, y, r * 0.62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7a1418';
    g.beginPath();
    g.arc(x, y, r * 0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2f5d3a';
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35, r * 0.28, r * 0.12, a, 0, Math.PI * 2);
      g.fill();
    }
  };
  flower(w / 2, h / 2, h * 0.17);
  for (const [fx, fy] of [
    [0.2, 0.27],
    [0.8, 0.27],
    [0.2, 0.73],
    [0.8, 0.73],
  ])
    flower(w * fx, h * fy, h * 0.1);
}

/** Lagan (devordagi bezak tovoq): ko'k-oq naqsh */
function laganPattern(g, w) {
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 0, w, w);
  const c = w / 2;
  for (const [r, col] of [
    [0.49, '#1b4a92'],
    [0.44, '#f4efe4'],
    [0.36, '#2f7fb8'],
    [0.3, '#f4efe4'],
    [0.12, '#1b4a92'],
  ]) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(c, c, w * r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#1b4a92';
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    g.beginPath();
    g.ellipse(c + Math.cos(a) * w * 0.21, c + Math.sin(a) * w * 0.21, w * 0.07, w * 0.025, a, 0, Math.PI * 2);
    g.fill();
  }
}

/** Stol raqami kartochkasi */
function numberCard(g, w, h, n) {
  g.fillStyle = '#123a78';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8c26a';
  g.lineWidth = 8;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(h * 0.62)}px ${SANS}`;
  g.fillText(String(n), w / 2, h * 0.54);
}

// ─────────────────────────── Taomlar (tarelkada) ───────────────────────────
const FM = new Map();
const fm = (hex, rough = 0.7) => {
  let m = FM.get(hex);
  if (!m) FM.set(hex, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough })));
  return m;
};
const blueM = new THREE.MeshStandardMaterial({ color: 0x2c64b4, roughness: 0.32 }); // Rishton sopoli
const steelDish = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.8 });

/** Tayyor taom (tarelka bilan) — o'choq yonida, qo'lda va mijoz stolida */
export function dishMesh(id, burnt = false) {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, o = {}) => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    me.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    if (o.s) me.scale.set(...o.s);
    me.castShadow = true;
    g.add(me);
    return me;
  };
  const B = burnt ? fm(0x1c1916, 0.95) : null;
  const plate = (r = 0.15) => add(new THREE.CylinderGeometry(r, r * 0.82, 0.016, 22), mat('ceramic'), 0, 0.008, 0);
  if (id === 'choy') {
    add(new THREE.CylinderGeometry(0.15, 0.14, 0.012, 22), steelDish, 0, 0.006, 0); // patnis
    add(new THREE.SphereGeometry(0.07, 14, 10), blueM, -0.04, 0.072, 0, { s: [1, 0.85, 1] }); // choynak
    add(new THREE.CylinderGeometry(0.01, 0.016, 0.08, 6), blueM, 0.03, 0.085, 0, { rz: -0.9 });
    add(new THREE.CylinderGeometry(0.028, 0.03, 0.02, 10), blueM, -0.04, 0.135, 0);
    add(new THREE.CylinderGeometry(0.034, 0.024, 0.034, 12), blueM, 0.08, 0.03, 0.05); // piyola
    add(new THREE.CircleGeometry(0.03, 12), fm(0x9a6a1e, 0.2), 0.08, 0.046, 0.05, { rx: -Math.PI / 2 });
  } else if (id === 'osh') {
    add(new THREE.CylinderGeometry(0.17, 0.12, 0.02, 24), blueM, 0, 0.01, 0); // lagan
    add(new THREE.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), B || fm(0xd6a443), 0, 0.018, 0, { s: [1, 0.45, 1] });
    if (!burnt) {
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4,
          rr = 0.03 + (k % 3) * 0.025;
        add(new THREE.BoxGeometry(0.05, 0.014, 0.014), fm(0xd8742c), Math.cos(a) * rr, 0.07 - rr * 0.35, Math.sin(a) * rr, { ry: a });
      }
      for (const [x, z] of [
        [0.02, 0.01],
        [-0.03, -0.02],
      ])
        add(new THREE.BoxGeometry(0.04, 0.03, 0.035), fm(0x6e3518), x, 0.078, z);
    }
  } else if (id === 'somsa') {
    plate(0.14);
    for (const [x, z, a] of [
      [-0.05, 0.03, 0.3],
      [0.05, 0.03, -0.4],
      [0, -0.05, 1.2],
    ])
      add(new THREE.ConeGeometry(0.06, 0.045, 3), B || fm(0xc98a3a, 0.6), x, 0.038, z, { ry: a });
  } else if (id === 'lagmon') {
    add(new THREE.CylinderGeometry(0.12, 0.07, 0.07, 20), blueM, 0, 0.035, 0); // kosa
    add(new THREE.CircleGeometry(0.112, 20), B || fm(0xe0bf72), 0, 0.066, 0, { rx: -Math.PI / 2 });
    if (!burnt)
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9;
        add(new THREE.BoxGeometry(0.03, 0.012, 0.03), fm(k % 2 ? 0xb5452a : 0x6f9d3a), Math.cos(a) * 0.05, 0.072, Math.sin(a) * 0.05);
      }
  } else if (id === 'manti') {
    plate(0.15);
    for (const [x, z] of [
      [-0.05, -0.04],
      [0.05, -0.04],
      [-0.05, 0.05],
      [0.05, 0.05],
    ])
      add(new THREE.SphereGeometry(0.048, 12, 8), B || fm(0xefe6d2), x, 0.04, z, { s: [1, 0.72, 1] });
    add(new THREE.CylinderGeometry(0.03, 0.025, 0.025, 12), blueM, 0.1, 0.03, -0.09); // qatiq
  } else if (id === 'shashlik') {
    add(new THREE.CylinderGeometry(0.16, 0.14, 0.016, 22), mat('ceramic'), 0, 0.008, 0, { s: [1.25, 1, 0.8] });
    for (const z of [-0.04, 0.04]) {
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.36, 6), steelDish, 0, 0.04, z, { rz: Math.PI / 2 });
      for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.045, 0.04, 0.04), B || fm(0x6e3518, 0.6), -0.09 + k * 0.06, 0.04, z, { ry: k });
    }
    if (!burnt) for (const x of [-0.13, 0.13]) add(new THREE.TorusGeometry(0.02, 0.006, 6, 12), fm(0xf1ece0), x, 0.02, 0, { rx: Math.PI / 2 });
  }
  return g;
}

/** Ovqatlanib bo'lingan (iflos) tarelka */
function dirtyPlate() {
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.115, 0.016, 20), mat('ceramic'));
  p.position.y = 0.008;
  g.add(p);
  for (let k = 0; k < 6; k++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.008, 0.015), fm(k % 2 ? 0xd6a443 : 0x6e3518));
    c.position.set(Math.cos(k * 1.7) * 0.06, 0.02, Math.sin(k * 1.7) * 0.06);
    g.add(c);
  }
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.17, 4), steelDish);
  s.rotation.set(Math.PI / 2, 0, 0.6);
  s.position.set(0.02, 0.02, 0);
  g.add(s);
  return g;
}

// ─────────────────────────── Pufakchalar (buyurtma, pishish holati) ───────────────────────────
function makeBubble(size = 0.55) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(size, size, 1);
  s.renderOrder = 20;
  s.userData = { c, g: c.getContext('2d'), key: '' };
  s.visible = false;
  return s;
}
/** frac — halqa (0..1, null — yo'q), tone — halqa rangi */
function drawBubble(s, emoji, frac = null, tone = null, dim = false) {
  const q = frac == null ? -1 : Math.round(frac * 40);
  const key = `${emoji}|${q}|${tone}|${dim}`;
  if (s.userData.key === key) return;
  s.userData.key = key;
  const g = s.userData.g;
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = dim ? 'rgba(70,70,74,0.92)' : 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.arc(64, 58, 44, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(52, 96);
  g.lineTo(64, 122);
  g.lineTo(76, 96);
  g.fill();
  if (frac != null) {
    g.beginPath();
    g.arc(64, 58, 49, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, frac));
    g.strokeStyle = tone || (frac > 0.5 ? '#36b37e' : frac > 0.25 ? '#f0a020' : '#e5483a');
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.stroke();
  }
  g.font = `54px ${EMOJI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 64, 62);
  s.material.map.needsUpdate = true;
}

// ─────────────────────────── Bino ───────────────────────────
function wallBox(b, m, x1, x2, z1, z2, y1 = 0, y2 = H) {
  b.box(m, x2 - x1, y2 - y1, z2 - z1, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
}

/** Derazali devor (z bo'ylab, x1…x2): pastda sokol, o'rtada yog'och panjarali oyna, tepada devor */
function windowWall(b, x1, x2, z, wood, sill = 0.95, top = 2.95) {
  const w = x2 - x1,
    cx = (x1 + x2) / 2;
  b.box('stuccoCream', w, sill, T, cx, sill / 2, z);
  b.box('stuccoCream', w, H - top, T, cx, (top + H) / 2, z);
  b.box('glassInterior', w, top - sill, 0.03, cx, (sill + top) / 2, z);
  const n = Math.max(1, Math.round(w / 1.7));
  for (let i = 0; i <= n; i++) b.box(wood, 0.14, top - sill, T + 0.06, x1 + (w * i) / n, (sill + top) / 2, z);
  b.box(wood, w, 0.09, T + 0.14, cx, sill, z);
  b.box(wood, w, 0.09, T + 0.08, cx, top, z);
  // yog'och panjara (har ikki tomonida)
  for (let y = sill + 0.5; y < top - 0.15; y += 0.5) for (const s of [-1, 1]) b.box(wood, w, 0.03, 0.03, cx, y, z + s * 0.05);
}

function buildShell(b, S) {
  const wood = matVariant('doorWood', 0x6e4424);
  const tile = S.tile;
  const gold = matVariant('brass', 0xd4a64a, { roughness: 0.35 });
  // poydevor, pollar
  b.box('fountainStone', O.w + 0.8, FY, O.d + 0.8, 0, FY / 2, 0);
  b.flat(matVariant('floorTile', 0xc9ad8a), O.w, CZ + HD, 0, FY + 0.003, (CZ - HD) / 2);
  b.flat(matVariant('floorTile', 0x9b9fa2), O.w, HD - CZ, 0, FY + 0.003, (CZ + HD) / 2);
  // zal o'rtasida gilam
  b.flat(matVariant('rug', 0x8c1f22), 2.6, 7.5, 0, FY + 0.006, -3.3);

  // ── shimoliy fasad: eshik va derazalar ──
  const z0 = -HD;
  windowWall(b, -HW, -DOOR_W / 2 - 0.9, z0, wood);
  windowWall(b, DOOR_W / 2 + 0.9, HW, z0, wood);
  for (const s of [-1, 1]) b.box('stuccoCream', 0.9, H, T, s * (DOOR_W / 2 + 0.45), H / 2, z0);
  b.box('stuccoCream', DOOR_W, H - 3.0, T, 0, (3.0 + H) / 2, z0);
  block(-HW, -DOOR_W / 2, z0 - T / 2, z0 + T / 2);
  block(DOOR_W / 2, HW, z0 - T / 2, z0 + T / 2);
  // eshik romi va ichkariga ochilgan o'ymakor eshik tabaqalari
  for (const s of [-1, 1]) {
    b.box(wood, 0.16, 3.05, T + 0.12, s * (DOOR_W / 2 + 0.02), 1.525, z0);
    b.box(wood, 0.07, 2.9, 1.18, s * (DOOR_W / 2 - 0.05), FY + 1.45, z0 + 0.75);
    for (const y of [0.8, 1.6, 2.4]) b.box(gold, 0.012, 0.5, 0.5, s * (DOOR_W / 2 - 0.09), FY + y, z0 + 0.75);
  }
  b.box(wood, DOOR_W + 0.3, 0.16, T + 0.12, 0, 3.05, z0);

  // ── peshtoq (koshinli darvoza ravog'i) ──
  const PZ = z0 - 0.38,
    PH = H + 1.7;
  for (const s of [-1, 1]) {
    b.box(tile, 0.8, PH, 0.5, s * (DOOR_W / 2 + 0.55), PH / 2, PZ);
    b.box(gold, 0.84, 0.08, 0.54, s * (DOOR_W / 2 + 0.55), PH, PZ);
    // guldasta (kichik minorachalar)
    b.cyl(tile, 0.2, 0.22, 1.1, s * (DOOR_W / 2 + 0.55), PH + 0.55, PZ, 12);
    b.add(new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), S.dome, { x: s * (DOOR_W / 2 + 0.55), y: PH + 1.1, z: PZ });
    block(s > 0 ? DOOR_W / 2 + 0.15 : -DOOR_W / 2 - 0.95, s > 0 ? DOOR_W / 2 + 0.95 : -DOOR_W / 2 - 0.15, PZ - 0.25, z0);
  }
  b.box(tile, DOOR_W + 0.3, PH - 3.0, 0.42, 0, (3.0 + PH) / 2, PZ + 0.04);
  b.box(gold, DOOR_W + 1.9, 0.1, 0.56, 0, PH + 0.02, PZ);
  b.add(new THREE.PlaneGeometry(DOOR_W + 1.6, 0.86), S.name, { x: 0, y: 4.05, z: PZ - 0.2, ry: Math.PI });
  // ichkari tomonda ravoq (eshik ustidagi naqsh)
  b.add(new THREE.PlaneGeometry(DOOR_W, 1.2), tile, { x: 0, y: 3.75, z: z0 + T / 2 + 0.01 });

  // ── "Olib ketish" oynasi: tashqarida peshtaxta va yozuv ──
  b.box(wood, 2.3, 0.07, 0.55, WIN_X, 1.05, z0 - 0.42);
  for (const s of [-1, 1]) b.box(wood, 0.06, 0.25, 0.4, WIN_X + s * 1.0, 0.92, z0 - 0.32);
  b.add(new THREE.PlaneGeometry(2.3, 0.5), S.take, { x: WIN_X, y: 3.35, z: z0 - T / 2 - 0.02, ry: Math.PI });
  b.box(gold, 2.4, 0.05, 0.12, WIN_X, 3.08, z0 - 0.2);
  block(WIN_X - 1.2, WIN_X + 1.2, z0 - 0.75, z0);

  // ── janubiy, g'arbiy va sharqiy devorlar ──
  wallBox(b, 'stuccoCream', -HW, HW, HD - T / 2, HD + T / 2);
  wallBox(b, 'stuccoCream', -HW - T / 2, -HW + T / 2, -HD, HD);
  wallBox(b, 'stuccoCream', HW - T / 2, HW + T / 2, -HD, HD);
  block(-HW, HW, HD - T / 2, HD + T / 2);
  block(-HW - T / 2, -HW + T / 2, -HD, HD);
  block(HW - T / 2, HW + T / 2, -HD, HD);
  // tashqi devorlarda koshinli tasma va yuqorida oltin hoshiya
  for (const s of [-1, 1]) {
    b.box(tile, O.w + 0.7, 0.55, 0.06, 0, H + 0.62, s * (HD + 0.33));
    b.box(tile, 0.06, 0.55, O.d + 0.7, s * (HW + 0.33), H + 0.62, 0);
    b.box(tile, 0.06, 0.6, O.d * 0.98, s * (HW + T / 2 + 0.03), 0.3, 0);
  }
  b.box(tile, O.w * 0.98, 0.6, 0.06, 0, 0.3, HD + T / 2 + 0.03);
  for (const s of [-1, 1]) b.box(tile, HW - DOOR_W / 2 - 0.9, 0.6, 0.06, (s * (HW + DOOR_W / 2 + 0.9)) / 2, 0.3, -HD - T / 2 - 0.03);

  // ── tom, parapet va gumbaz ──
  b.box(matVariant('roofFlat', 0x8a8580), O.w + 0.6, 0.36, O.d + 0.6, 0, H + 0.18, 0);
  for (const s of [-1, 1]) {
    b.box('stuccoCream', O.w + 0.6, 0.6, 0.22, 0, H + 0.62, s * (HD + 0.19));
    b.box('stuccoCream', 0.22, 0.6, O.d + 0.6, s * (HW + 0.19), H + 0.62, 0);
  }
  b.box(gold, O.w + 0.74, 0.06, 0.08, 0, H + 0.95, -HD - 0.36);
  const dz = 1.6;
  b.cyl(tile, 2.05, 2.15, 1.1, 0, H + 0.36 + 0.55, dz, 32);
  b.cyl(gold, 2.1, 2.1, 0.08, 0, H + 1.5, dz, 32);
  b.add(new THREE.SphereGeometry(2.05, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), S.dome, { x: 0, y: H + 1.5, z: dz, sy: 1.3 });
  b.sphere(gold, 0.14, 0, H + 1.5 + 2.05 * 1.3 + 0.08, dz, { seg: 12, segY: 8 });
  b.cyl(gold, 0.015, 0.03, 0.7, 0, H + 1.5 + 2.05 * 1.3 + 0.45, dz, 6);

  // ── ichkari: ship va to'sinlar ──
  b.add(new THREE.PlaneGeometry(O.w, O.d), matVariant('ceiling', 0xefe6d6), { x: 0, y: H - 0.01, z: 0, rx: Math.PI / 2 });
  for (let x = -HW + 1; x < HW; x += 1.6) b.box('walnut', 0.14, 0.16, O.d - 0.3, x, H - 0.09, 0);
  // oshxona devorlari — kafel
  b.box('wallTile', O.w - T - 0.02, 2.2, 0.02, 0, FY + 1.1, HD - T / 2 - 0.012);
  for (const s of [-1, 1]) b.box('wallTile', 0.02, 2.2, HD - CZ - 0.1, s * (HW - T / 2 - 0.012), FY + 1.1, (HD + CZ) / 2);
}

function chair(b, x, z, yaw, seat) {
  b.push(x, FY, z, yaw);
  b.box(seat, 0.44, 0.07, 0.44, 0, 0.46, 0);
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) b.box('walnut', 0.04, 0.45, 0.04, sx, 0.225, sz);
  b.box('walnut', 0.44, 0.44, 0.05, 0, 0.74, -0.21, 0, { rx: -0.08 });
  b.pop();
}

function buildHall(b, S, r) {
  const seat = matVariant('fabricRust', 0x9a2a2a);
  const cloth = matVariant('fabricWhite', 0xf1ece0);
  for (const t of TABLES) {
    // dasturxonli stol, ustida non savatcha va choynak
    b.box(cloth, 1.3, 0.04, 0.85, t.x, FY + 0.76, t.z);
    b.box('walnut', 1.22, 0.05, 0.77, t.x, FY + 0.72, t.z);
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.32, 0.32]) b.box('walnut', 0.05, 0.7, 0.05, t.x + sx, FY + 0.35, t.z + sz);
    b.cyl('benchWood', 0.1, 0.08, 0.05, t.x - 0.38, FY + 0.81, t.z, 14);
    b.cyl(matVariant('soil', 0xc98a3a, { roughness: 0.7 }), 0.075, 0.075, 0.025, t.x - 0.38, FY + 0.85, t.z, 16);
    b.sphere(blueM, 0.06, t.x + 0.4, FY + 0.84, t.z + 0.1, { seg: 12, segY: 8 });
    b.cyl(blueM, 0.03, 0.025, 0.035, t.x + 0.4, FY + 0.8, t.z - 0.12, 10);
    // stol raqami
    b.box('walnut', 0.02, 0.18, 0.02, t.x + 0.05, FY + 0.87, t.z);
    b.add(new THREE.PlaneGeometry(0.16, 0.16), S.nums[t.n - 1], { x: t.x + 0.05, y: FY + 1.02, z: t.z - 0.012, ry: Math.PI });
    b.add(new THREE.PlaneGeometry(0.16, 0.16), S.nums[t.n - 1], { x: t.x + 0.05, y: FY + 1.02, z: t.z + 0.012 });
    for (const s of t.seats) chair(b, s.x, s.z, s.yaw, seat);
    // osma chiroq (mis fonar)
    b.cyl('metalBlack', 0.006, 0.006, H - 2.5, t.x, (H + 2.5) / 2, t.z, 4);
    b.cyl(matVariant('brass', 0xc08a3a, { roughness: 0.4 }), 0.12, 0.2, 0.28, t.x, 2.38, t.z, 8);
    b.sphere('lampShade', 0.08, t.x, 2.22, t.z, { seg: 10, segY: 6 });
    block(t.x - 0.68, t.x + 0.68, t.z - 0.45, t.z + 0.45);
  }
  // so'zanalar va laganlar (g'arbiy va sharqiy devorlarda)
  for (const s of [-1, 1]) {
    const x = s * (HW - T / 2 - 0.02);
    b.add(new THREE.PlaneGeometry(2.8, 2.0), S.suzani, { x, y: 2.45, z: -3.3, ry: -s * (Math.PI / 2) });
    for (const z of [-6.8, 0.2]) b.add(new THREE.CircleGeometry(0.42, 28), S.lagan, { x: x - s * 0.01, y: 2.55, z, ry: -s * (Math.PI / 2) });
  }
  // burchaklarda o'simliklar
  for (const [x, z] of [
    [-11.1, -7.7],
    [11.1, -7.7],
  ]) {
    b.cyl('potWhite', 0.3, 0.24, 0.6, x, FY + 0.3, z, 16);
    for (let k = 0; k < 7; k++) b.sphere('plantLeaves', 0.3, x + Math.cos(k * 2.1) * 0.2, FY + 0.9 + (k % 4) * 0.22, z + Math.sin(k * 2.1) * 0.2, { seg: 8, segY: 6 });
    block(x - 0.38, x + 0.38, z - 0.38, z + 0.38);
  }
  // ── peshtaxta (zal va oshxona orasida, o'rtasida o'tish joyi) ──
  for (const [x1, x2] of [
    [-HW + T / 2, -GAP],
    [GAP, HW - T / 2],
  ]) {
    const w = x2 - x1,
      cx = (x1 + x2) / 2;
    b.box('walnut', w, 1.0, 0.66, cx, FY + 0.5, CZ);
    b.box(S.tile, w, 0.62, 0.02, cx, FY + 0.45, CZ - 0.34);
    b.box('marble', w + 0.04, 0.05, 0.76, cx, FY + 1.025, CZ);
    block(x1, x2, CZ - 0.38, CZ + 0.38);
  }
  // menyu doskasi (peshtaxta tepasida, zalga qaragan)
  for (const s of [-1, 1]) b.cyl('metalBlack', 0.006, 0.006, 1.0, s * 1.5, H - 0.5, CZ, 4);
  b.box('walnut', 3.3, 1.66, 0.06, 0, 3.2, CZ + 0.04);
  b.add(new THREE.PlaneGeometry(3.1, 1.5), S.menu, { x: 0, y: 3.2, z: CZ, ry: Math.PI });
  // peshtaxtada choynaklar va non
  for (const x of [-9, -5.5, 4.5, 9.5]) {
    b.sphere(blueM, 0.08, x, FY + 1.12, CZ, { seg: 12, segY: 8 });
    b.cyl(blueM, 0.035, 0.035, 0.03, x, FY + 1.2, CZ, 10);
  }
}

function buildKitchen(b, S, r) {
  const steelM = matVariant('cabinetWhite', 0x9da1a5, { roughness: 0.5, metalness: 0.4, envMapIntensity: 0.3 });
  const top = matVariant('cabinetWhite', 0xb4b8bc, { roughness: 0.42, metalness: 0.5, envMapIntensity: 0.3 });
  const clay = matVariant('stuccoCream', 0xc89c6c);
  const X = STATION_X;
  // tayyor taom uchun yon stolcha (polda turadigan o'choqlar uchun)
  const side = (x) => {
    b.box(top, 0.62, 0.04, 0.62, x, FY + 0.84, SZ - 0.3);
    b.box(steelM, 0.56, 0.02, 0.56, x, FY + 0.3, SZ - 0.3);
    for (const sx of [-0.27, 0.27]) for (const sz of [-0.27, 0.27]) b.box(steelM, 0.035, 0.84, 0.035, x + sx, FY + 0.42, SZ - 0.3 + sz);
  };
  // ── qozon (osh) ──
  {
    const x = X.qozon;
    b.cyl('brick', 0.8, 0.85, 0.85, x, FY + 0.425, SZ, 24);
    b.cyl('fountainStone', 0.86, 0.86, 0.06, x, FY + 0.88, SZ, 24);
    b.add(new THREE.SphereGeometry(0.66, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 'metalBlack', { x, y: FY + 1.3, z: SZ });
    b.add(new THREE.TorusGeometry(0.66, 0.03, 6, 32), 'metalBlack', { x, y: FY + 1.3, z: SZ, rx: Math.PI / 2 });
    b.add(new THREE.CircleGeometry(0.63, 28), fm(0xd6a443), { x, y: FY + 1.24, z: SZ, rx: -Math.PI / 2 });
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2,
        rr = Math.sqrt(r()) * 0.5;
      b.box(k % 3 ? fm(0xd8742c) : fm(0x6e3518), 0.06, 0.03, 0.025, x + Math.cos(a) * rr, FY + 1.255, SZ + Math.sin(a) * rr, a);
    }
    b.box('metalBlack', 0.5, 0.32, 0.03, x, FY + 0.3, SZ - 0.84); // o'choq og'zi
    b.cyl(steelDish, 0.012, 0.012, 1.0, x + 0.42, FY + 1.55, SZ - 0.2, 6, { rz: 0.5 }); // kapgir
    side(x + PLATE_AT.qozon[0]);
  }
  // ── tandir (somsa) ──
  {
    const x = X.tandir;
    b.box('brick', 1.5, 0.55, 1.3, x, FY + 0.275, SZ + 0.05);
    b.add(new THREE.SphereGeometry(0.72, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), clay, { x, y: FY + 0.55, z: SZ + 0.05, sy: 1.05 });
    b.cyl(clay, 0.3, 0.34, 0.12, x, FY + 1.27, SZ + 0.05, 20);
    b.add(new THREE.CircleGeometry(0.27, 20), 'metalBlack', { x, y: FY + 1.335, z: SZ + 0.05, rx: -Math.PI / 2 });
    b.add(new THREE.CircleGeometry(0.2, 18), 'metalBlack', { x, y: FY + 0.85, z: SZ + 0.05 - 0.66, ry: Math.PI, rx: -0.5 });
    side(x + PLATE_AT.tandir[0]);
  }
  // ── mangal (shashlik) ──
  {
    const x = X.mangal;
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.15, 0.15]) b.box('metalBlack', 0.04, 0.8, 0.04, x + sx, FY + 0.4, SZ - 0.25 + sz);
    b.box('metalBlack', 1.25, 0.26, 0.42, x, FY + 0.93, SZ - 0.25);
    b.box(steelM, 1.3, 0.02, 0.12, x, FY + 1.07, SZ - 0.5); // shampur tirgagi
    b.cyl(steelM, 0.12, 0.14, 1.5, x, H - 0.75, SZ - 0.25, 12); // tutun quvuri
    b.box(steelM, 1.35, 0.3, 0.6, x, H - 1.55, SZ - 0.25);
    side(x + PLATE_AT.mangal[0]);
  }
  // ── yuvish joyi (o'rtada) ──
  b.box(steelM, 1.7, 0.9, 0.85, 0, FY + 0.45, SZ + 0.15);
  b.box(top, 1.75, 0.04, 0.9, 0, FY + 0.92, SZ + 0.15);
  b.box('metalBlack', 0.8, 0.02, 0.5, -0.3, FY + 0.935, SZ + 0.15);
  b.cyl(steelDish, 0.02, 0.02, 0.4, -0.3, FY + 1.15, SZ + 0.45, 8);
  for (let k = 0; k < 7; k++) b.cyl('ceramic', 0.12, 0.11, 0.015, 0.5, FY + 0.95 + k * 0.02, SZ + 0.15, 18);
  // ── plita (lag'mon) va qasqon (manti): po'lat stol, gorelkalar ──
  for (const id of ['plita', 'qasqon']) {
    const x = X[id];
    b.box(steelM, 1.6, 0.88, 1.1, x, FY + 0.44, SZ + 0.2);
    b.box(top, 1.65, 0.04, 1.15, x, FY + 0.9, SZ + 0.2);
    for (let k = 0; k < 3; k++) b.box('metalBlack', 0.42, 0.5, 0.02, x - 0.5 + k * 0.5, FY + 0.45, SZ - 0.36);
    b.cyl('metalBlack', 0.2, 0.2, 0.03, x + 0.3, FY + 0.935, SZ + 0.15, 18);
  }
  {
    const x = X.plita; // lag'mon qozonchasi va cho'zilgan xamir
    b.cyl(steelDish, 0.2, 0.18, 0.26, x + 0.3, FY + 1.08, SZ + 0.15, 20);
    b.add(new THREE.CircleGeometry(0.19, 18), fm(0xb5452a), { x: x + 0.3, y: FY + 1.2, z: SZ + 0.15, rx: -Math.PI / 2 });
    b.box('oak', 0.5, 0.03, 0.35, x - 0.3, FY + 0.935, SZ + 0.4);
    for (let k = 0; k < 6; k++) b.cyl(fm(0xefe3c0), 0.006, 0.006, 0.45, x - 0.3, FY + 0.96, SZ + 0.3 + k * 0.03, 5, { rz: Math.PI / 2 });
  }
  {
    const x = X.qasqon; // ko'p qavatli qasqon
    for (let k = 0; k < 3; k++) {
      b.cyl(steelDish, 0.24, 0.24, 0.16, x + 0.3, FY + 1.03 + k * 0.17, SZ + 0.15, 22);
      b.cyl('metalBlack', 0.245, 0.245, 0.012, x + 0.3, FY + 1.11 + k * 0.17, SZ + 0.15, 22);
    }
    b.add(new THREE.SphereGeometry(0.24, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), steelDish, { x: x + 0.3, y: FY + 1.45, z: SZ + 0.15, sy: 0.45 });
  }
  // ── samovar (choy) ──
  {
    const x = X.samovar;
    b.box('walnut', 1.4, 0.82, 0.95, x, FY + 0.41, SZ + 0.1);
    b.box('marble', 1.45, 0.04, 1.0, x, FY + 0.84, SZ + 0.1);
    const brassM = matVariant('brass', 0xc9953a, { roughness: 0.25, metalness: 0.9 });
    b.cyl(brassM, 0.12, 0.16, 0.1, x + 0.25, FY + 0.91, SZ + 0.2, 16);
    b.cyl(brassM, 0.2, 0.16, 0.5, x + 0.25, FY + 1.21, SZ + 0.2, 20);
    b.add(new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), brassM, { x: x + 0.25, y: FY + 1.46, z: SZ + 0.2, sy: 0.5 });
    b.cyl(blueM, 0.05, 0.07, 0.12, x + 0.25, FY + 1.6, SZ + 0.2, 12); // tepasidagi choynak
    b.box(brassM, 0.03, 0.03, 0.12, x + 0.25, FY + 1.02, SZ + 0.05);
    for (const [px, pz] of [
      [-0.4, 0.05],
      [-0.25, 0.25],
      [-0.5, 0.3],
    ])
      b.cyl(blueM, 0.034, 0.024, 0.034, x + px, FY + 0.88, SZ + pz, 12);
  }
  // o'choqlar qatori — to'siq
  block(-HW, HW, SZ - 0.62, HD);
  // chiqindi qutisi
  b.cyl(matVariant('metalBlack', 0x3b4a3b), 0.26, 0.22, 0.75, TRASH.x, FY + 0.375, TRASH.z, 16);
  b.cyl('metalBlack', 0.28, 0.28, 0.04, TRASH.x, FY + 0.77, TRASH.z, 16);
  block(TRASH.x - 0.3, TRASH.x + 0.3, TRASH.z - 0.3, TRASH.z + 0.3);
  // oshxona ustida chiroqlar
  for (const x of [-7.5, 0, 7.5]) b.box('led', 2.4, 0.02, 0.35, x, H - 0.03, 5.2);
}

// ─────────────────────────── Odamlar ───────────────────────────
const clothWhite = new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.92, side: THREE.DoubleSide });

/** Do'ppi (oq naqshli qora do'ppi) */
function doppi() {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0ede4, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.075, 4), black);
  body.rotation.y = Math.PI / 4;
  body.position.y = 0.04;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.112, 0.03, 4), black);
  top.rotation.y = Math.PI / 4;
  top.position.y = 0.092;
  g.add(body, top);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.004), white);
    p.position.set(Math.sin(a) * 0.082, 0.04, Math.cos(a) * 0.082);
    p.rotation.y = a;
    g.add(p);
  }
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

const DISH_W = { choy: 1, somsa: 1.2, lagmon: 1, manti: 1, osh: 1.35, shashlik: 1 };
const SHIFT_MENU_WAIT = 32; // buyurtma berishni kutish (s)
const SHIFT_FOOD_WAIT = 42; // taomni kutish (pishish vaqtiga qo'shiladi)

export class Oshxona {
  constructor(world) {
    this.world = world;
    const b = new Builder();
    const r = rng(4040);
    this.S = {
      tile: tileMat(),
      dome: new THREE.MeshStandardMaterial({ color: 0x2aa6bb, roughness: 0.3, metalness: 0.1 }),
      name: signMat(1536, 512, nameBoard, 0.55),
      take: signMat(768, 168, (g, w, h) => {
        g.fillStyle = '#123a78';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f3d27a';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `700 ${Math.round(h * 0.42)}px ${SANS}`;
        g.fillText('🛵 OLIB KETISH', w / 2, h / 2 + 4);
      }, 0.5),
      menu: signMat(768, 620, menuBoard, 0.35),
      suzani: (() => {
        const m = new THREE.MeshStandardMaterial({ map: canvasTex(512, 368, suzani), roughness: 0.95 });
        m.userData.ownUV = true;
        return m;
      })(),
      lagan: (() => {
        const m = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w) => laganPattern(g, w)), roughness: 0.3 });
        m.userData.ownUV = true;
        return m;
      })(),
      nums: TABLES.map((t) => {
        const m = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => numberCard(g, w, h, t.n)), roughness: 0.6 });
        m.userData.ownUV = true;
        return m;
      }),
    };
    b.push(O.x, 0, O.z);
    buildShell(b, this.S);
    buildHall(b, this.S, r);
    buildKitchen(b, this.S, r);
    b.pop();
    this.group = b.build({ name: 'oshxona' });
    this.group.traverse((o) => {
      if (o.isMesh && ['floorTile', 'ceiling', 'rug'].includes(o.material?.name)) o.castShadow = false;
    });
    this.boxes = OSHXONA_BOXES;
    this.center = new THREE.Vector3(O.x, 2, O.z);
    this.r = rng(777);
    this.time = 0;

    // ── o'choqlar: holati, olov, tayyor taom, pufakcha ──
    const fire = mat('fire');
    this.stations = Object.entries(STATION_X).map(([id, x]) => {
      const dish = Object.keys(OSH_MENU).find((k) => OSH_MENU[k].station === id);
      const st = { id, x, dish, state: 'idle', t: 0, plate: null, fx: [], bubble: makeBubble(0.5) };
      const pa = PLATE_AT[id];
      st.plateAt = new THREE.Vector3(lx(x + pa[0]), FY + pa[1], lz(SZ + pa[2]));
      st.bubble.position.set(lx(x), FY + 2.15, lz(SZ - 0.4));
      this.group.add(st.bubble);
      const add = (m) => {
        this.group.add(m);
        st.fx.push(m);
        m.visible = false;
        return m;
      };
      if (id === 'qozon')
        for (let k = 0; k < 3; k++) {
          const f = add(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), fire));
          f.position.set(lx(x - 0.13 + k * 0.13), FY + 0.24, lz(SZ - 0.8));
        }
      if (id === 'tandir') {
        const glow = add(new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), new THREE.MeshBasicMaterial({ color: 0xff6a1c, toneMapped: false })));
        glow.position.set(lx(x), FY + 0.852, lz(SZ + 0.05 - 0.665));
        glow.rotation.set(-0.5, Math.PI, 0);
        const top = add(new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false })));
        top.position.set(lx(x), FY + 1.338, lz(SZ + 0.05));
        top.rotation.x = -Math.PI / 2;
      }
      if (id === 'mangal') {
        st.coals = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.34), new THREE.MeshStandardMaterial({ color: 0x2a1a14, emissive: 0xff4a10, emissiveIntensity: 0, roughness: 0.9 }));
        st.coals.position.set(lx(x), FY + 1.05, lz(SZ - 0.25));
        this.group.add(st.coals);
        // mangal ustidagi shampurlar (faqat pishayotganda ko'rinadi)
        const sk = add(new THREE.Group());
        for (let k = 0; k < 5; k++) {
          const s = new THREE.Group();
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 6), steelDish);
          rod.rotation.x = Math.PI / 2;
          s.add(rod);
          for (let i = 0; i < 5; i++) {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.045), fm(0x7a3a18, 0.6));
            m.position.z = -0.14 + i * 0.065;
            m.rotation.z = i;
            s.add(m);
          }
          s.position.x = -0.44 + k * 0.22;
          sk.add(s);
        }
        sk.position.set(lx(x), FY + 1.1, lz(SZ - 0.25));
      }
      if (id === 'plita' || id === 'qasqon') {
        const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 20), new THREE.MeshBasicMaterial({ color: 0x4a8cff, toneMapped: false })));
        ring.position.set(lx(x + 0.3), FY + 0.96, lz(SZ + 0.15));
        ring.rotation.x = Math.PI / 2;
      }
      return st;
    });
    this.stationOf = Object.fromEntries(this.stations.map((s) => [s.dish, s]));
    this._buildSteam();

    this.customers = [];
    this.pool = [];
    this.cook = null;
    this.shift = null;
    this.carry = null;
    this.spawnT = 3;
    this.dirtyBubbles = TABLES.map((t) => {
      const s = makeBubble(0.42);
      s.position.set(lx(t.x), FY + 1.45, lz(t.z));
      this.group.add(s);
      return s;
    });
  }

  // ─────────── bug' (qozon, qasqon, samovar, plita) ───────────
  _buildSteam() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const N = 60;
    this.steamSrc = {
      qozon: [STATION_X.qozon, FY + 1.35, SZ, 0.45],
      plita: [STATION_X.plita + 0.3, FY + 1.25, SZ + 0.15, 0.14],
      qasqon: [STATION_X.qasqon + 0.3, FY + 1.55, SZ + 0.15, 0.16],
      samovar: [STATION_X.samovar + 0.25, FY + 1.7, SZ + 0.2, 0.06],
      tandir: [STATION_X.tandir, FY + 1.36, SZ + 0.05, 0.2],
      mangal: [STATION_X.mangal, FY + 1.12, SZ - 0.25, 0.5],
    };
    const geo = new THREE.BufferGeometry();
    this.steamPos = new Float32Array(N * 3);
    this.steamCol = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.steamPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.steamCol, 3));
    this.steamP = Array.from({ length: N }, (_, i) => ({ life: (i / N) * 3, max: 3, x: 0, y: -50, z: 0, vx: 0, vz: 0, on: false }));
    this.steam = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.5, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.steam.frustumCulled = false;
    this.group.add(this.steam);
  }

  _updateSteam(dt) {
    const r = this.r;
    const active = this.stations.filter((s) => s.state === 'cook' || (s.id === 'qozon' && !this.shift)).map((s) => this.steamSrc[s.id]);
    this.steamP.forEach((p, i) => {
      p.life += dt;
      if (p.life >= p.max) {
        p.life = 0;
        p.max = 1.8 + r() * 1.4;
        p.on = active.length > 0;
        if (p.on) {
          const s = active[i % active.length];
          const a = r() * Math.PI * 2,
            rr = r() * s[3];
          p.x = lx(s[0] + Math.cos(a) * rr);
          p.y = s[1];
          p.z = lz(s[2] + Math.sin(a) * rr);
          p.vx = (r() - 0.5) * 0.12;
          p.vz = (r() - 0.5) * 0.12;
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += (0.34 + p.life * 0.05) * dt;
      const a = p.on ? Math.sin((Math.PI * p.life) / p.max) * 0.13 : 0;
      this.steamPos.set([p.x, p.y, p.z], i * 3);
      this.steamCol.set([a, a, a], i * 3);
    });
    this.steam.geometry.attributes.position.needsUpdate = true;
    this.steam.geometry.attributes.color.needsUpdate = true;
  }

  // ─────────── odamlar: oshpaz (smena bo'lmaganda) va mijozlar ───────────
  spawn(people) {
    if (this.spawned || !people?.ready || !people.types.length) return;
    this.spawned = true;
    const n = people.types.length;
    const r = rng(9191);
    const mk = (i) => {
      const av = makePlayerAvatar(people, i % n);
      if (!av) return null;
      av.walk.setEffectiveWeight(0);
      av.idle?.setEffectiveWeight(1);
      if (av.idle) av.idle.time = r() * av.idle.getClip().duration;
      av.mixer.update(0);
      av.arms = {
        ru: findBone(av, /R_UpperArm$/),
        lu: findBone(av, /L_UpperArm$/),
        rf: findBone(av, /R_Forearm$/),
        lf: findBone(av, /L_Forearm$/),
      };
      this.group.add(av.obj);
      return av;
    };
    // oshpaz: do'ppi va oq fartukda, qozon yonida
    const av = mk(7);
    if (av) {
      attachTo(av, findBone(av, /Head$/), doppi(), new THREE.Vector3(0, 0.12, -0.01));
      attachTo(av, findBone(av, /Pelvis$/), new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.62), clothWhite), new THREE.Vector3(0, -0.2, 0.14));
      attachTo(av, findBone(av, /Spine2$/) || findBone(av, /Spine1$/), new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), clothWhite), new THREE.Vector3(0, -0.02, 0.15));
      av.obj.visible = true;
      this.cook = { av, x: STATION_X.qozon, z: FZ + 0.15, yaw: 0, phase: 0 };
      av.obj.position.set(lx(this.cook.x), FY, lz(this.cook.z));
      av.obj.rotation.y = 0;
    }
    for (const i of [0, 2, 3, 5, 6, 8, 9, 1]) {
      const a = mk(i);
      if (!a) continue;
      a.obj.visible = false;
      this.pool.push(a);
    }
  }

  _pickDish() {
    const keys = Object.keys(DISH_W);
    let x = this.r() * keys.reduce((s, k) => s + DISH_W[k], 0);
    for (const k of keys) if ((x -= DISH_W[k]) <= 0) return k;
    return 'osh';
  }

  _spawnCustomer() {
    const free = TABLES.filter((t) => !t.busy && !t.dirty);
    if (!free.length || !this.pool.length) return;
    const r = this.r;
    const t = free[Math.floor(r() * free.length)];
    const seat = t.seats[Math.floor(r() * 2)];
    const av = this.pool.splice(Math.floor(r() * this.pool.length), 1)[0];
    const sx = (r() - 0.5) * 2.4;
    const path = [
      [sx, -HD - 3.4],
      [0, -HD - 0.7],
      [0, seat.aisle],
      [seat.x, seat.aisle],
      [seat.x, seat.z],
    ];
    const c = { av, table: t, seat, state: 'in', x: path[0][0], z: path[0][1], yaw: 0, path, pi: 1, speed: 0, pace: 1 + r() * 0.25, k: 0, t: 0, pmax: 1, dish: null, wait: 0, bubble: makeBubble(0.5) };
    this.group.add(c.bubble);
    av.obj.visible = true;
    av.sitW = 0;
    t.busy = c;
    this.customers.push(c);
  }

  /** Yo'l bo'ylab yurish (mahalliy koordinatalarda); true — manzilga yetdi. O'yinchi yo'lda tursa — kutadi */
  _walk(c, dt, player) {
    if (!c.path || c.pi >= c.path.length) return true;
    const [tx, tz] = c.path[c.pi];
    const dx = tx - c.x,
      dz = tz - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      c.pi++;
      return c.pi >= c.path.length;
    }
    // o'yinchi yo'lda tursa — biroz kutadi, keyin baribir yonidan o'tib ketadi (abadiy tiqilib qolmasin)
    let blocked = false;
    if (player) {
      const px = player.x - O.x,
        pz = player.z - O.z;
      blocked = (px - c.x) * dx + (pz - c.z) * dz > 0 && Math.hypot(px - c.x, pz - c.z) < 0.85;
    }
    c.blockT = blocked ? (c.blockT || 0) + dt : 0;
    if (blocked && c.blockT < 2.5) {
      c.speed = Math.max(0, c.speed - dt * 4);
      c.wait += dt;
      return false;
    }
    c.speed = Math.min(c.pace, c.speed + dt * 2.5);
    const step = Math.min(d, c.speed * dt);
    if (d > 1e-4) {
      c.x += (dx / d) * step;
      c.z += (dz / d) * step;
      c.yaw += angDiff(Math.atan2(dx, dz), c.yaw) * Math.min(1, dt * 8);
    }
    if (d - step < 0.05) c.pi++;
    return c.pi >= c.path.length;
  }

  _order(c) {
    c.dish = this._pickDish();
    c.state = 'wait';
    c.t = c.pmax = this.shift ? OSH_MENU[c.dish].cook + SHIFT_FOOD_WAIT : 8 + this.r() * 6;
  }

  _platePos(c) {
    const s = c.seat;
    return new THREE.Vector3(lx(s.x), FY + 0.78, lz(s.z + (s.yaw === 0 ? 0.3 : -0.3)));
  }

  _serve(c, burnt = false) {
    const m = dishMesh(c.dish, burnt);
    m.position.copy(this._platePos(c));
    this.group.add(m);
    if (c.table.plate) this.group.remove(c.table.plate);
    c.table.plate = m;
    c.burnt = burnt;
    c.state = 'eat';
    c.t = this.shift ? 9 + this.r() * 4 : 12 + this.r() * 6;
  }

  _leave(c) {
    c.state = 'up';
    const s = c.seat;
    c.path = [
      [s.x, s.z],
      [s.x, s.aisle],
      [0, s.aisle],
      [0, -HD - 0.7],
      [(this.r() - 0.5) * 3, -HD - 3.6],
    ];
    c.pi = 1;
  }

  _angry(c) {
    this.shift && this.shift.lost++;
    this._toast(`😠 ${c.table.n}-stoldagi mijoz kutib-kutib ketib qoldi`);
    c.mood = '😠';
    this._leave(c);
  }

  _despawn(c) {
    c.av.obj.visible = false;
    c.av.sitW = 0;
    this.pool.push(c.av);
    this.group.remove(c.bubble);
    c.bubble.material.map.dispose();
    c.bubble.material.dispose();
    if (c.table.busy === c) c.table.busy = null;
    this.customers.splice(this.customers.indexOf(c), 1);
  }

  _clean(t) {
    t.dirty = false;
    if (t.plate) this.group.remove(t.plate);
    t.plate = null;
  }

  _toast(m) {
    this.world?.hooks?.onToast?.(m);
  }

  _setPlate(st, mesh) {
    if (st.plate) this.group.remove(st.plate);
    st.plate = mesh;
    if (mesh) {
      mesh.position.copy(st.plateAt);
      this.group.add(mesh);
    }
  }

  // ─────────── smena ───────────
  startShift() {
    if (this.shift) return;
    this.shift = { t: 0, served: 0, lost: 0, earned: 0 };
    this.spawnT = Math.min(this.spawnT, 2);
    for (const c of this.customers) {
      if (c.state === 'menu') c.t = c.pmax = SHIFT_MENU_WAIT;
      if (c.state === 'wait') c.t = c.pmax = OSH_MENU[c.dish].cook + SHIFT_FOOD_WAIT;
    }
    if (this.cook) this.cook.av.obj.visible = false;
    this._toast("👨‍🍳 Smena boshlandi! Mijozdan buyurtma oling (E), orqadagi o'choqda pishiring va stoliga olib boring");
  }

  stopShift() {
    const s = this.shift;
    if (!s) return;
    this.shift = null;
    this._dropCarry();
    for (const st of this.stations) {
      st.state = 'idle';
      st.t = 0;
      this._setPlate(st, null);
    }
    for (const c of this.customers) {
      if (c.state === 'menu') c.t = c.pmax = 3;
      if (c.state === 'wait') c.t = c.pmax = 5;
    }
    for (const t of TABLES) if (t.dirty) t.cleanAt = this.time + 4;
    if (this.cook) this.cook.av.obj.visible = true;
    if (!s.served && !s.lost) return this._toast('👨‍🍳 Smena tugadi');
    this._toast(`👨‍🍳 Smena tugadi: ${s.served} ta mijozga xizmat qildingiz${s.lost ? `, ${s.lost} tasi ketib qoldi` : ''} · taxminan $${s.earned.toLocaleString('en-US')}`);
  }

  _dropCarry() {
    if (this.carry?.mesh) this.world.scene.remove(this.carry.mesh);
    this.carry = null;
  }

  // ─────────── o'yinchi bilan aloqa ───────────
  inside(x, z) {
    return Math.abs(x - O.x) < HW - 0.05 && Math.abs(z - O.z) < HD - 0.05;
  }

  _local(pos) {
    return { x: pos.x - O.x, z: pos.z - O.z };
  }

  _nearStation(L) {
    if (L.z < CZ + 0.4) return null;
    let best = null,
      bd = 1.45;
    for (const st of this.stations) {
      const d = Math.hypot(L.x - st.x, L.z - FZ);
      if (d < bd) {
        bd = d;
        best = st;
      }
    }
    return best;
  }

  _nearTable(L) {
    if (L.z > CZ) return null;
    let best = null,
      bd = 1.75;
    for (const t of TABLES) {
      const d = Math.hypot(L.x - t.x, L.z - t.z);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  _nearTrash(L) {
    return Math.hypot(L.x - TRASH.x, L.z - TRASH.z) < 1.3;
  }

  /** Tashqaridagi «Olib ketish» oynasi oldida turibdimi (shimoliy fasad, WIN_X) */
  _atWindow(pos) {
    return Math.abs(pos.x - lx(WIN_X)) < 1.7 && pos.z < lz(-HD) && pos.z > lz(-HD - 2.8);
  }

  prompt(pos) {
    if (pos && this._atWindow(pos)) return "E — 🛵 «Olib ketish»: ovqat sotib olish 🍔";
    if (!pos || !this.inside(pos.x, pos.z)) return null;
    if (!this.shift) return "E — Sensey Oshxonada ishlash (smenani boshlash) 👨‍🍳";
    const L = this._local(pos);
    const st = this._nearStation(L);
    if (st) {
      const d = OSH_MENU[st.dish];
      if (st.state === 'idle') return this.carry ? "Qo'lingiz band — avval taomni mijozga bering" : `E — ${d.emoji} ${d.name} pishirish (${d.cook} s)`;
      if (st.state === 'cook') return `${d.emoji} ${d.name} pishyapti… ${Math.round((st.t / d.cook) * 100)}%`;
      if (this.carry) return `${d.emoji} ${d.name} tayyor — qo'lingiz bo'shagach oling`;
      return st.state === 'burnt' ? `E — kuygan ${d.name}ni olish (chiqindiga tashlang)` : `E — ${d.emoji} ${d.name}ni olish`;
    }
    if (this.carry && this._nearTrash(L)) return 'E — taomni chiqindiga tashlash';
    const t = this._nearTable(L);
    if (t) {
      const c = t.busy;
      if (c?.state === 'menu') return `E — ${t.n}-stol: buyurtma olish 📝`;
      if (c?.state === 'wait') {
        const d = OSH_MENU[c.dish];
        if (this.carry?.dish === c.dish) return `E — ${t.n}-stolga ${d.emoji} ${d.name} berish`;
        return `${t.n}-stol ${d.emoji} ${d.name} kutyapti`;
      }
      if (c?.state === 'eat') return `${t.n}-stol: mijoz ovqatlanyapti 😋`;
      if (t.dirty) return `E — ${t.n}-stolni tozalash 🧽`;
    }
    return null;
  }

  /** E bosilganda; true — oshxonada biror amal bajarildi */
  interact(pos) {
    if (pos && this._atWindow(pos)) {
      // hayot simulyatori: tayyor ovqat sotib olib yeyish (menyu oynasi — main.js)
      this.world.releaseInput?.();
      this.world.hooks.onMeal?.();
      return true;
    }
    if (!pos || !this.inside(pos.x, pos.z)) return false;
    if (!this.shift) {
      this.world.street?.jobs.start('oshxona');
      return true;
    }
    const L = this._local(pos);
    const st = this._nearStation(L);
    if (st) {
      const d = OSH_MENU[st.dish];
      if (st.state === 'idle') {
        if (this.carry) return this._toast("Qo'lingiz band — avval taomni mijozga bering yoki chiqindiga tashlang"), true;
        st.state = 'cook';
        st.t = 0;
        return true;
      }
      if ((st.state === 'ready' || st.state === 'burnt') && !this.carry) {
        const burnt = st.state === 'burnt';
        this._setPlate(st, null);
        st.state = 'idle';
        st.t = 0;
        const mesh = dishMesh(st.dish, burnt);
        mesh.traverse((o) => (o.castShadow = false));
        this.world.scene.add(mesh);
        this.carry = { dish: st.dish, burnt, mesh };
        const waiting = this.customers.filter((c) => c.state === 'wait' && c.dish === st.dish).map((c) => `${c.table.n}-stol`);
        this._toast(`${d.emoji} ${d.name} qo'lingizda${waiting.length ? ` — ${waiting.join(', ')} kutyapti` : ''}`);
      }
      return true;
    }
    if (this.carry && this._nearTrash(L)) {
      this._dropCarry();
      this._toast('🗑 Taom chiqindiga tashlandi');
      return true;
    }
    const t = this._nearTable(L);
    if (!t) return false;
    const c = t.busy;
    if (c?.state === 'menu') {
      this._order(c);
      const d = OSH_MENU[c.dish];
      this._toast(`📝 ${t.n}-stol: ${d.emoji} ${d.name} — ${d.station === 'qozon' ? 'qozonda' : d.station === 'tandir' ? 'tandirda' : d.station === 'mangal' ? 'mangalda' : d.station === 'plita' ? 'plitada' : d.station === 'qasqon' ? 'qasqonda' : 'samovarda'} pishiring`);
      return true;
    }
    if (c?.state === 'wait') {
      const d = OSH_MENU[c.dish];
      if (!this.carry) return this._toast(`${t.n}-stol ${d.emoji} ${d.name} kutyapti — oshxonada pishiring`), true;
      if (this.carry.dish !== c.dish) return this._toast(`Bu stol ${d.emoji} ${d.name} buyurtma qilgan, sizda — ${OSH_MENU[this.carry.dish].name}`), true;
      const patience = Math.max(0, c.t / c.pmax);
      const burnt = this.carry.burnt;
      this._dropCarry();
      this._serve(c, burnt);
      this.shift.served++;
      this.shift.earned += jobReward('oshxona', { dish: c.dish, patience, burnt });
      c.mood = burnt ? '😖' : patience > 0.6 ? '😍' : patience > 0.3 ? '🙂' : '😐';
      this.world.hooks?.onJobDone?.('oshxona', { dish: c.dish, patience: Math.round(patience * 100) / 100, burnt, table: t.n });
      return true;
    }
    // mijoz o'rnidan turib chiqib ketayotgan bo'lsa ham stolni tozalash mumkin
    if (t.dirty && (!c || c.state === 'up' || c.state === 'out')) {
      this._clean(t);
      this._toast(`🧽 ${t.n}-stol tozalandi`);
      return true;
    }
    return false;
  }

  /** Smena holati (interfeys uchun) */
  state() {
    const s = this.shift;
    if (!s) return null;
    return {
      time: s.t,
      served: s.served,
      lost: s.lost,
      earned: s.earned,
      carry: this.carry ? { ...OSH_MENU[this.carry.dish], burnt: this.carry.burnt } : null,
      orders: this.customers
        .filter((c) => c.state === 'menu' || c.state === 'wait' || c.state === 'eat')
        .map((c) =>
          c.state === 'menu'
            ? { n: c.table.n, stage: 'menu', emoji: '📋', name: 'buyurtma bermoqchi', frac: c.t / c.pmax }
            : { n: c.table.n, stage: c.state, emoji: OSH_MENU[c.dish].emoji, name: OSH_MENU[c.dish].name, frac: c.state === 'eat' ? null : c.t / c.pmax }
        )
        .sort((a, b) => (a.frac ?? 9) - (b.frac ?? 9)),
      stations: this.stations
        .filter((st) => st.state !== 'idle')
        .map((st) => ({ ...OSH_MENU[st.dish], state: st.state, frac: st.state === 'cook' ? st.t / OSH_MENU[st.dish].cook : null })),
      dirty: TABLES.filter((t) => t.dirty).map((t) => t.n),
    };
  }

  /** O'yinchi ichkarida bo'lsa — interyer yorug'ligi: chiroq joylari va kuchi (tunda kuchliroq) */
  lights(pos, night = 0) {
    if (!pos || !this.inside(pos.x, pos.z)) return null;
    return { spots: LIGHT_SPOTS, power: 1.4 + night * 2.4, ambient: 0.2 + night * 0.5 };
  }

  /** O'yinchi (x0,z0) dan (x,z) ga o'tsa, oshxonadagi odamga urilib qoladimi */
  hit(x, z, x0, z0, r = 0.45) {
    for (const c of this.customers) {
      const k = smooth(c.k);
      const cx = lx(c.x - Math.sin(c.yaw) * 0.06 * k),
        cz = lz(c.z - Math.cos(c.yaw) * 0.06 * k);
      const d = Math.hypot(x - cx, z - cz);
      if (d < r && d < Math.hypot(x0 - cx, z0 - cz)) return true;
    }
    if (this.cook && !this.shift) {
      const d = Math.hypot(x - lx(this.cook.x), z - lz(this.cook.z));
      if (d < r && d < Math.hypot(x0 - lx(this.cook.x), z0 - lz(this.cook.z))) return true;
    }
    return false;
  }

  // ─────────── har kadr ───────────
  update(dt, camera, player, night = 0) {
    this.time += dt;
    const cam = camera.position;
    const dist = cam.distanceTo(this.center);
    this.S.name.emissiveIntensity = 0.5 + night * 1.5;
    this.S.take.emissiveIntensity = 0.45 + night * 1.2;
    const far = dist > 140 && !this.shift;
    if (this.cook) this.cook.av.obj.visible = !far && !this.shift;
    if (far) {
      for (const c of this.customers) c.av.obj.visible = c.bubble.visible = false;
      return;
    }
    const r = this.r;
    const sh = this.shift;
    if (sh) sh.t += dt;

    // ── o'choqlar ──
    for (const st of this.stations) {
      const d = OSH_MENU[st.dish];
      if (st.state === 'cook') {
        st.t += dt;
        if (st.t >= d.cook) {
          st.state = 'ready';
          st.t = 0;
          this._setPlate(st, dishMesh(st.dish));
          const waiting = this.customers.filter((c) => c.state === 'wait' && c.dish === st.dish).map((c) => `${c.table.n}-stol`);
          this._toast(`✅ ${d.emoji} ${d.name} tayyor!${waiting.length ? ` Olib boring: ${waiting.join(', ')}` : ''}`);
        }
      } else if (st.state === 'ready' && d.burn) {
        st.t += dt;
        if (st.t >= d.burn) {
          st.state = 'burnt';
          this._setPlate(st, dishMesh(st.dish, true));
          this._toast(`🔥 ${d.name} kuyib qoldi! Uni chiqindiga tashlab, qaytadan pishiring`);
        }
      }
      // pufakcha: pishish jarayoni / tayyor / kuyish yaqin
      const b = st.bubble;
      b.visible = !!sh && st.state !== 'idle';
      if (b.visible) {
        if (st.state === 'cook') drawBubble(b, d.emoji, st.t / d.cook, '#4a8cff');
        else if (st.state === 'ready') drawBubble(b, d.emoji, d.burn ? 1 - st.t / d.burn : 1, d.burn && st.t > d.burn * 0.5 ? '#e5483a' : '#36b37e');
        else drawBubble(b, '🔥', null, null, true);
        b.position.y = FY + 2.15 + (st.state === 'ready' ? Math.sin(this.time * 5) * 0.04 : 0);
      }
      // olov va cho'g'
      const on = st.state === 'cook' || (st.id === 'qozon' && !sh);
      for (const m of st.fx) m.visible = on;
      if (st.coals) st.coals.material.emissiveIntensity = on ? 0.9 + Math.sin(this.time * 7) * 0.25 : 0.05;
    }
    for (const [i, f] of (this.stationOf.osh?.fx || []).entries()) {
      const t = this.time * 9 + i * 2.1;
      f.scale.set(1 + Math.sin(t * 1.3) * 0.15, 0.8 + Math.sin(t) * 0.25 + Math.sin(t * 2.7) * 0.12, 1);
    }

    // ── mijozlar ──
    this.spawnT -= dt;
    const max = sh ? Math.min(5, 2 + Math.floor(sh.t / 75)) : 3;
    if (this.spawnT <= 0 && this.spawned) {
      if (this.customers.length < max) this._spawnCustomer();
      this.spawnT = sh ? 8 + r() * 6 : 14 + r() * 10;
    }
    const lp = player ? { x: player.x, z: player.z } : null;
    for (const c of [...this.customers]) {
      switch (c.state) {
        case 'in':
          if (this._walk(c, dt, lp)) {
            c.state = 'sit';
            c.speed = 0;
          }
          break;
        case 'sit':
          c.yaw += angDiff(c.seat.yaw, c.yaw) * Math.min(1, dt * 8);
          c.k = Math.min(1, c.k + dt / 0.8);
          if (c.k >= 1) {
            c.state = 'menu';
            c.t = c.pmax = sh ? SHIFT_MENU_WAIT : 3 + r() * 4;
          }
          break;
        case 'menu':
          c.t -= dt;
          if (c.t <= 0) sh ? this._angry(c) : this._order(c);
          break;
        case 'wait':
          c.t -= dt;
          if (c.t <= 0) sh ? this._angry(c) : this._serve(c);
          break;
        case 'eat':
          c.t -= dt;
          if (c.t <= 0) {
            if (c.table.plate) this.group.remove(c.table.plate);
            const p = dirtyPlate();
            p.position.copy(this._platePos(c));
            this.group.add(p);
            c.table.plate = p;
            c.table.dirty = true;
            c.table.cleanAt = this.time + (sh ? 1e9 : 6);
            c.mood = c.burnt ? '😖' : '😋';
            this._leave(c);
          }
          break;
        case 'up':
          c.k = Math.max(0, c.k - dt / 0.7);
          if (c.k <= 0) c.state = 'out';
          break;
        case 'out':
          if (this._walk(c, dt, lp)) {
            this._despawn(c);
            continue;
          }
          break;
      }
      const k = smooth(c.k);
      const av = c.av;
      av.sitW = k;
      av.obj.position.set(lx(c.x - Math.sin(c.yaw) * 0.06 * k), FY - 0.34 * k, lz(c.z - Math.cos(c.yaw) * 0.06 * k));
      av.obj.rotation.y = c.yaw;
      av.obj.visible = this.view.person(av.obj.position.x, FY, av.obj.position.z, 80);
      if (av.obj.visible) poseAvatar(av, dt, c.state === 'in' || c.state === 'out' ? c.speed : 0);
      if (av.obj.visible && c.state === 'eat') workPose(av, 'plate', this.time * 1.5 + c.pace * 9, 1);
      // pufakcha
      const b = c.bubble;
      const show = c.state === 'menu' || c.state === 'wait' || (c.state === 'eat' && !!sh) || ((c.state === 'up' || c.state === 'out') && c.mood && c.pi < 3);
      b.visible = show && dist < 80;
      if (b.visible) {
        if (c.state === 'menu') drawBubble(b, '📋', sh ? c.t / c.pmax : null);
        else if (c.state === 'wait') drawBubble(b, OSH_MENU[c.dish].emoji, sh ? c.t / c.pmax : null);
        else if (c.state === 'eat') drawBubble(b, c.mood || '😋');
        else drawBubble(b, c.mood);
        b.position.set(av.obj.position.x, FY + (c.state === 'out' ? 2.1 : 1.6 + 0.3 * (1 - k)), av.obj.position.z);
      }
    }
    // stollar: smenada iflos stol belgisi; smena bo'lmaganda — o'zi tozalanadi
    TABLES.forEach((t, i) => {
      if (!sh && t.dirty && this.time > t.cleanAt) this._clean(t);
      const b = this.dirtyBubbles[i];
      b.visible = !!sh && t.dirty && !t.busy;
      if (b.visible) drawBubble(b, '🧽');
    });

    // ── oshpaz (smena bo'lmaganda qozonda osh damlaydi) ──
    if (this.cook && !sh && (this.cook.av.obj.visible = this.view.person(lx(this.cook.x), FY, lz(this.cook.z), 80))) {
      poseAvatar(this.cook.av, dt, 0);
      workPose(this.cook.av, 'stir', this.time, 1);
    }

    // ── qo'ldagi taom: kamera oldida, pastda o'ngda ──
    const m = this.carry?.mesh;
    if (m) {
      const st = this.world.street;
      m.visible = st.active && !st.driving;
      _f.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
      m.position.copy(camera.position).addScaledVector(_f, 0.55).addScaledVector(_r, 0.2);
      m.position.y -= 0.34;
      m.rotation.set(0, Math.atan2(-_f.x, -_f.z), 0);
    }
    if (dist < 120) this._updateSteam(dt);
  }
}

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
