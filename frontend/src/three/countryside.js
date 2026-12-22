// Qishloq atrofi: tepaliklar (offroad hudud), tuproq offroad yo'li, botqoqlar (qamish, nilufar, qurigan daraxtlar,
// kechasi — yaltiroq qo'ng'izlar), fermalar (devor, ombor, pichan) va hayvonlar: sigir, ot, qo'y, echki, tovuq, o'rdak.
// Hayvonlar yaylovda o'tlaydi, sayr qiladi, odam yoki mashina yaqinlashsa — qochadi.
import * as THREE from 'three';
import { groundLit } from './groundLight.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Builder } from './builder.js';
import { buildTeahouse } from './teahouse.js';
import { matVariant } from './materials.js';
import { rng, tex } from './textures.js';
import { OFFROAD, PASTURES, SWAMPS, SWAMP_LEVEL, TRAIL_SPUR, groundY, swampDepth, terrainH, trailPoints } from './layout.js';

/** Ferma devorlari va omborlar (ko'chada yurganda to'siq) */
export const COUNTRY_BOXES = [];

const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const angDiff = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ─────────── offroad yo'li: nuqtalar va masofa so'rovi (to'r bo'yicha tez) ───────────
const TRAIL = trailPoints(2);
const CELL = 16;
const trailGrid = new Map();
{
  const segs = [];
  for (let i = 0; i < TRAIL.length; i++) segs.push([TRAIL[i], TRAIL[(i + 1) % TRAIL.length]]);
  segs.push([TRAIL_SPUR[0], TRAIL_SPUR[1]]);
  for (const s of segs) {
    const x1 = Math.min(s[0][0], s[1][0]),
      x2 = Math.max(s[0][0], s[1][0]),
      z1 = Math.min(s[0][1], s[1][1]),
      z2 = Math.max(s[0][1], s[1][1]);
    for (let cx = Math.floor(x1 / CELL); cx <= Math.floor(x2 / CELL); cx++)
      for (let cz = Math.floor(z1 / CELL); cz <= Math.floor(z2 / CELL); cz++) {
        const k = cx * 100003 + cz;
        if (!trailGrid.has(k)) trailGrid.set(k, []);
        trailGrid.get(k).push(s);
      }
  }
}
/** Nuqtadan offroad yo'lgacha masofa (uzoq bo'lsa — Infinity) */
export function trailDist(x, z) {
  let best = Infinity;
  const cx = Math.floor(x / CELL),
    cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const list = trailGrid.get((cx + i) * 100003 + cz + j);
      if (!list) continue;
      for (const [a, b] of list) {
        const vx = b[0] - a[0],
          vz = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1)));
        const d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
        if (d < best) best = d;
      }
    }
  return best;
}
export const TRAIL_PATH = TRAIL;

const inPasture = (x, z, pad = 0) => PASTURES.some((p) => x > p.x1 - pad && x < p.x2 + pad && z > p.z1 - pad && z < p.z2 + pad);

// ─────────── tepaliklar (yer yuzasi) ───────────
function buildTerrain() {
  const O = OFFROAD;
  const W = O.x2 - O.x1,
    D = O.z2 - O.z1;
  const nx = Math.round(W / 2.5),
    nz = Math.round(D / 2.5);
  const g = new THREE.PlaneGeometry(W, D, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((O.x1 + O.x2) / 2, 0, (O.z1 + O.z2) / 2);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    pos.setY(i, terrainH(x, z) + 0.02);
    uv.setXY(i, x, -z); // 1 birlik = 1 metr (o'tloq teksturasi shahar yeriga mos)
  }
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const C = (h) => new THREE.Color(h);
  const meadow = C(0xb7c9a2),
    lush = C(0x8eae76),
    rock = C(0xa59578),
    mud = C(0x5b4f3c),
    wet = C(0x7f9662),
    worn = C(0xa8a07c);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      h = pos.getY(i) - 0.02;
    const e = Math.min(x - O.x1, O.x2 - x, z - O.z1, O.z2 - z);
    c.copy(meadow).lerp(lush, smooth(h / 7) * 0.85);
    // tik qiyaliklar — tosh-tuproq
    const ny = nor.getY(i);
    c.lerp(rock, smooth((0.93 - ny) / 0.1) * 0.75);
    // botqoq atrofi — loy va nam o'tlar
    if (h < 0.6) c.lerp(wet, smooth((0.6 - h) / 0.45));
    if (h < 0.05) c.lerp(mud, smooth((0.05 - h) / 0.25));
    // yo'l atrofi — toptalgan o't
    const td = trailDist(x, z);
    if (td < 7) c.lerp(worn, (1 - smooth((td - 3) / 4)) * 0.8);
    // yengil tasodifiy dog'lar
    const n = Math.sin(x * 0.31 + z * 0.17) * Math.sin(x * 0.07 - z * 0.13);
    c.multiplyScalar(0.94 + n * 0.08);
    // chegarada — shahar yeri rangiga
    c.lerp(meadow, 1 - smooth(e / 30));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = groundLit(new THREE.MeshStandardMaterial({ map: tex('grass', 9), vertexColors: true, roughness: 1 }), 1, 0, 1);
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

// ─────────── tuproq yo'l (g'ildirak izlari bilan) ───────────
function trailMaterial() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const g = cv.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#86704f';
  g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + r() * 70;
    g.fillStyle = `rgba(${v + 20},${v},${v - 30},${0.25 + r() * 0.35})`;
    g.fillRect(r() * 256, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  // g'ildirak izlari (ikki juft)
  for (const cx of [70, 186]) {
    const grd = g.createLinearGradient(cx - 22, 0, cx + 22, 0);
    grd.addColorStop(0, 'rgba(60,46,30,0)');
    grd.addColorStop(0.5, 'rgba(60,46,30,0.55)');
    grd.addColorStop(1, 'rgba(60,46,30,0)');
    g.fillStyle = grd;
    g.fillRect(cx - 22, 0, 44, 512);
  }
  // chetlari o'tga qo'shilib ketadi
  const edge = g.createLinearGradient(0, 0, 256, 0);
  edge.addColorStop(0, 'rgba(140,160,110,0.85)');
  edge.addColorStop(0.12, 'rgba(140,160,110,0)');
  edge.addColorStop(0.88, 'rgba(140,160,110,0)');
  edge.addColorStop(1, 'rgba(140,160,110,0.85)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 256, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return groundLit(new THREE.MeshStandardMaterial({ map: t, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 1, 0.35, 0.6);
}

/** Egri chiziq bo'ylab tasma (yer sathiga moslab): pts — [[x,z]...], closed — yopiq halqa */
function ribbon(pts, width, closed, lift = 0.12) {
  const offs = [-0.5, -0.25, 0, 0.25, 0.5];
  const P = [],
    U = [],
    idx = [];
  let v = 0;
  const n = pts.length;
  const rows = closed ? n + 1 : n;
  for (let i = 0; i < rows; i++) {
    const p = pts[i % n];
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)],
      b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0],
      tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    if (i > 0) v += Math.hypot(p[0] - pts[(i - 1) % n][0], p[1] - pts[(i - 1) % n][1]);
    for (const o of offs) {
      const x = p[0] - tz * o * width,
        z = p[1] + tx * o * width;
      P.push(x, groundY(x, z) + lift, z);
      U.push(o + 0.5, v / 9);
    }
  }
  const k = offs.length;
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < k - 1; j++) {
      const a = i * k + j,
        b = a + 1,
        c = a + k,
        d = c + 1;
      idx.push(a, b, c, b, d, c); // yuqoriga qaragan tomoni oldi
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildTrail() {
  const m = trailMaterial();
  const spur = [];
  const [a, b] = TRAIL_SPUR;
  for (let k = 0; k <= 20; k++) spur.push([a[0] + ((b[0] - a[0]) * k) / 20, a[1] + ((b[1] - a[1]) * k) / 20]);
  const g = mergeGeometries([ribbon(TRAIL, 6.5, true), ribbon(spur, 6.5, false)]);
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'trail';
  mesh.receiveShadow = true;
  return mesh;
}

// ─────────── botqoqlar ───────────
function bladeCluster() {
  const geos = [];
  const r = rng(5);
  const green = new THREE.Color(0x5f7d3a),
    tip = new THREE.Color(0xb3ae66),
    c = new THREE.Color();
  for (let i = 0; i < 7; i++) {
    const h = 1.1 + r() * 0.9;
    let g = new THREE.PlaneGeometry(0.07, h, 1, 3);
    g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) + h / 2;
      p.setX(k, p.getX(k) * (1 - y / h) + Math.pow(y / h, 2) * 0.25); // uchi ingichka va egilgan
      p.setY(k, y);
      c.copy(green).lerp(tip, Math.min(1, y / 2));
      col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.rotateY(r() * Math.PI * 2);
    g.translate((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
    geos.push(g);
  }
  // qamish boshchalari (jigarrang "sigaretalar")
  for (let i = 0; i < 2; i++) geos.push(part(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), 0x5a3b22, (r() - 0.5) * 0.3, 1.55 + r() * 0.3, (r() - 0.5) * 0.3));
  return merge(geos);
}

function buildSwamps(group, b) {
  const r = rng(404);
  // loyqa botqoq suvi: to'q yashil-jigarrang, osmonni xira aks ettiradi
  const water = new THREE.MeshStandardMaterial({
    color: 0x26301c,
    roughness: 0.22,
    metalness: 0,
    normalMap: tex('waterNormals', 5),
    normalScale: new THREE.Vector2(0.18, 0.18),
    transparent: true,
    opacity: 0.93,
    envMapIntensity: 0.28,
  });
  const reedPos = [],
    padPos = [],
    flies = [];
  for (const s of SWAMPS) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(s.r * 1.6, 56), water);
    m.rotation.x = -Math.PI / 2;
    m.position.set(s.x, SWAMP_LEVEL, s.z);
    m.receiveShadow = true;
    m.name = 'swamp';
    group.add(m);
    // qamishlar qirg'oq bo'ylab (yo'lni to'smaydi)
    for (let i = 0; i < 520 && reedPos.length < 2400; i++) {
      const a = r() * Math.PI * 2,
        d = s.r * (0.7 + r() * 1.0);
      const x = s.x + Math.cos(a) * d,
        z = s.z + Math.sin(a) * d;
      const h = terrainH(x, z);
      if (h < SWAMP_LEVEL - 0.3 || h > SWAMP_LEVEL + 0.45 || trailDist(x, z) < 4.2) continue;
      reedPos.push([x, h, z, 0.75 + r() * 0.6, r() * Math.PI * 2]);
    }
    // nilufar barglari suv ustida
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2,
        d = s.r * Math.sqrt(r()) * 1.05;
      const x = s.x + Math.cos(a) * d,
        z = s.z + Math.sin(a) * d;
      if (terrainH(x, z) > SWAMP_LEVEL - 0.22 || trailDist(x, z) < 4) continue;
      padPos.push([x, z, 0.35 + r() * 0.45, r() * Math.PI * 2]);
    }
    // qurigan daraxtlar suv ichida
    for (let k = 0; k < 3; k++) {
      const a = r() * Math.PI * 2,
        d = s.r * (0.25 + r() * 0.5);
      const x = s.x + Math.cos(a) * d,
        z = s.z + Math.sin(a) * d;
      if (trailDist(x, z) < 6) continue;
      deadTree(b, x, terrainH(x, z), z, r);
    }
    // kechasi uchadigan qo'ng'izlar
    for (let k = 0; k < 45; k++) {
      const a = r() * Math.PI * 2,
        d = s.r * Math.sqrt(r()) * 1.3;
      flies.push({ x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, y: 0.4 + r() * 1.8, p: r() * 10, s: 0.4 + r() * 0.8 });
    }
  }
  // qamishlar — bitta InstancedMesh
  const reedGeo = bladeCluster();
  const reeds = new THREE.InstancedMesh(reedGeo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), reedPos.length);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    sc = new THREE.Vector3(),
    pv = new THREE.Vector3();
  reedPos.forEach(([x, y, z, s, a], i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a);
    m4.compose(pv.set(x, Math.min(y, SWAMP_LEVEL + 0.4) - 0.05, z), q, sc.set(s, s, s));
    reeds.setMatrixAt(i, m4);
  });
  reeds.castShadow = true;
  reeds.name = 'reeds';
  group.add(reeds);
  // nilufarlar (kesigi bor dumaloq barg)
  const padGeo = new THREE.CircleGeometry(1, 14, 0.35, Math.PI * 2 - 0.7);
  padGeo.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: 0.55 }), padPos.length);
  padPos.forEach(([x, z, s, a], i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a);
    m4.compose(pv.set(x, SWAMP_LEVEL + 0.012, z), q, sc.set(s, 1, s));
    pads.setMatrixAt(i, m4);
  });
  pads.name = 'lilypads';
  group.add(pads);
  // qo'ng'izlar (kechasi yonadi)
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flies.length * 3), 3));
  const fm = new THREE.PointsMaterial({ color: 0xd9ff7a, size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pts = new THREE.Points(fg, fm);
  pts.frustumCulled = false;
  pts.name = 'fireflies';
  group.add(pts);
  return { water, flies, fliesGeo: fg, fliesMat: fm };
}

function deadTree(b, x, y, z, r) {
  const bark = matVariant('trunk', 0x5d5246);
  const h = 4 + r() * 3;
  b.cyl(bark, 0.12, 0.26, h, x, y + h / 2 - 0.3, z, 7, { rz: (r() - 0.5) * 0.25 });
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2,
      yy = y + h * (0.45 + r() * 0.45),
      L = 1 + r() * 1.6;
    b.cyl(bark, 0.03, 0.08, L, x + Math.cos(a) * L * 0.4, yy + 0.3, z + Math.sin(a) * L * 0.4, 5, { rx: Math.sin(a) * 0.9, rz: -Math.cos(a) * 0.9 });
  }
}

// ─────────── fermalar: devor, ombor, pichan, oxur ───────────
function seg(b, key, w, h, a, c, extra = 0.3) {
  const dx = c.x - a.x,
    dz = c.z - a.z,
    dy = c.y - a.y;
  const hl = Math.hypot(dx, dz);
  b.box(key, w, h, Math.hypot(hl, dy) + extra, (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, Math.atan2(dx, dz), { rx: -Math.atan2(dy, hl), order: 'YXZ' });
}

function fence(b, x1, z1, x2, z2, gapAt = null) {
  const wood = matVariant('deckWood', 0x8c6d4b);
  const post = matVariant('trunk', 0x5e4a36);
  const L = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.round(L / 3));
  const P = (k) => {
    const x = x1 + ((x2 - x1) * k) / n,
      z = z1 + ((z2 - z1) * k) / n;
    return new THREE.Vector3(x, groundY(x, z), z);
  };
  for (let k = 0; k <= n; k++) {
    const p = P(k);
    b.box(post, 0.14, 1.3, 0.14, p.x, p.y + 0.6, p.z);
  }
  for (let k = 0; k < n; k++) {
    const a = P(k),
      c = P(k + 1);
    const mid = (k + 0.5) / n;
    if (gapAt !== null && Math.abs(mid - gapAt) * L < 2.6) continue; // darvoza
    for (const y of [0.55, 1.0]) seg(b, wood, 0.06, 0.12, a.clone().setY(a.y + y), c.clone().setY(c.y + y), 0.1);
  }
  // to'siq qutilari (darvoza o'rni bo'sh)
  const box = (ax, az, bx, bz) => COUNTRY_BOXES.push({ x1: Math.min(ax, bx) - 0.25, x2: Math.max(ax, bx) + 0.25, z1: Math.min(az, bz) - 0.25, z2: Math.max(az, bz) + 0.25 });
  if (gapAt === null) box(x1, z1, x2, z2);
  else {
    const g1 = gapAt - 2.6 / L,
      g2 = gapAt + 2.6 / L;
    box(x1, z1, x1 + (x2 - x1) * g1, z1 + (z2 - z1) * g1);
    box(x1 + (x2 - x1) * g2, z1 + (z2 - z1) * g2, x2, z2);
  }
}

function barn(b, x, z, ry) {
  const red = matVariant('woodClad', 0x9a3328);
  const trim = 'trimWhite';
  const roof = matVariant('roofSlate', 0x4a4d52);
  const y = groundY(x, z);
  const W = 10,
    D = 8,
    H = 4.2;
  b.push(x, y, z, ry);
  b.box(red, W, H, D, 0, H / 2, 0);
  b.box('concreteDark', W + 0.3, 0.4, D + 0.3, 0, 0.2, 0);
  // tom (ikki qiya) va peshtoq
  const pitch = 0.62,
    half = W / 2 + 0.5,
    sl = half / Math.cos(pitch);
  for (const s of [-1, 1]) b.box(roof, sl, 0.18, D + 0.8, (s * half) / 2, H + Math.tan(pitch) * half * 0.5, 0, 0, { rz: -s * pitch });
  const tri = new THREE.Shape();
  tri.moveTo(-W / 2, 0);
  tri.lineTo(W / 2, 0);
  tri.lineTo(0, Math.tan(pitch) * (W / 2));
  tri.closePath();
  for (const s of [-1, 1]) b.add(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), red, { x: 0, y: H, z: s * (D / 2) - (s > 0 ? 0.2 : 0) });
  // katta eshik (oq "X" bilan)
  const dz = D / 2 + 0.06;
  b.box('doorDark', 3.6, 3.2, 0.08, 0, 1.6, dz);
  for (const [w, h, xx, yy, rz] of [
    [3.8, 0.16, 0, 3.2, 0],
    [3.8, 0.16, 0, 0.08, 0],
    [0.16, 3.2, -1.82, 1.6, 0],
    [0.16, 3.2, 1.82, 1.6, 0],
    [0.16, 4.6, 0, 1.6, 0.86],
    [0.16, 4.6, 0, 1.6, -0.86],
  ])
    b.box(trim, w, h, 0.06, xx, yy, dz + 0.05, 0, { rz });
  // burchak oq ustunlar va yuqori derazacha
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(trim, 0.18, H, 0.18, sx * (W / 2 - 0.05), H / 2, sz * (D / 2 - 0.05));
  b.box('glassCity', 1.2, 0.9, 0.06, 0, H + 1.2, dz + 0.02);
  b.box(trim, 1.4, 0.1, 0.08, 0, H + 0.7, dz + 0.04);
  b.pop();
  const c = Math.abs(Math.cos(ry)),
    s = Math.abs(Math.sin(ry));
  const hx = (W * c + D * s) / 2 + 0.4,
    hz = (W * s + D * c) / 2 + 0.4;
  COUNTRY_BOXES.push({ x1: x - hx, x2: x + hx, z1: z - hz, z2: z + hz });
}

function hay(b, x, z, ry, r) {
  const straw = matVariant('sand', 0xd5b35e);
  const y = groundY(x, z);
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 1.35;
    b.cyl(straw, 0.62, 0.62, 1.2, x + Math.cos(ry) * ox, y + 0.62, z - Math.sin(ry) * ox, 14, { rx: Math.PI / 2, ry: ry + (r() - 0.5) * 0.2, order: 'YXZ' });
  }
  b.cyl(straw, 0.62, 0.62, 1.2, x, y + 1.78, z, 14, { rx: Math.PI / 2, ry, order: 'YXZ' });
}

function trough(b, x, z, ry) {
  const y = groundY(x, z);
  b.push(x, y, z, ry);
  b.box(matVariant('deckWood', 0x7a5a3c), 2.6, 0.55, 0.8, 0, 0.3, 0);
  b.box('poolWater', 2.4, 0.04, 0.6, 0, 0.5, 0);
  b.pop();
}

function coop(b, x, z, ry) {
  const y = groundY(x, z);
  b.push(x, y, z, ry);
  b.box(matVariant('woodClad', 0xc9a06a), 2.4, 1.4, 1.8, 0, 1.0, 0);
  for (const s of [-1, 1]) b.box(matVariant('roofSlate', 0x6b3a2a), 1.5, 0.08, 2.1, s * 0.62, 1.95, 0, 0, { rz: -s * 0.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('trunk', 0.1, 0.3, 0.1, sx * 1.1, 0.15, sz * 0.8);
  b.box('doorDark', 0.45, 0.5, 0.04, 0.5, 0.75, 0.92);
  b.box(matVariant('deckWood', 0x8c6d4b), 0.45, 0.05, 1.0, 0.5, 0.3, 1.3, 0, { rx: 0.5 });
  b.pop();
  COUNTRY_BOXES.push({ x1: x - 1.5, x2: x + 1.5, z1: z - 1.5, z2: z + 1.5 });
}

function buildFarms(b) {
  const r = rng(91);
  const out = [];
  for (const p of PASTURES) {
    const gate = p.gate;
    fence(b, p.x1, p.z1, p.x2, p.z1, gate === 'n' ? 0.5 : null);
    fence(b, p.x2, p.z1, p.x2, p.z2, gate === 'e' ? 0.5 : null);
    fence(b, p.x2, p.z2, p.x1, p.z2, gate === 's' ? 0.5 : null);
    fence(b, p.x1, p.z2, p.x1, p.z1, gate === 'w' ? 0.5 : null);
    // ombor — yaylov ichida, darvozaga qarab
    const cx = (p.x1 + p.x2) / 2,
      cz = (p.z1 + p.z2) / 2;
    let bx = cx,
      bz = cz,
      ry = 0;
    if (p.barn === 'e') [bx, ry] = [p.x2 - 6, -Math.PI / 2];
    if (p.barn === 'w') [bx, ry] = [p.x1 + 6, Math.PI / 2];
    if (p.barn === 'n') [bz, ry] = [p.z1 + 6, 0];
    if (p.barn === 's') [bz, ry] = [p.z2 - 6, Math.PI];
    barn(b, bx, bz, ry);
    // pichan, oxur
    const fx = Math.sin(ry),
      fz = Math.cos(ry); // omborning old tomoni
    const sx = Math.cos(ry),
      sz = -Math.sin(ry);
    const hayAt = { x: bx + fx * 8 + sx * 8, z: bz + fz * 8 + sz * 8 };
    const trAt = { x: bx + fx * 9 - sx * 6, z: bz + fz * 9 - sz * 6 };
    hay(b, hayAt.x, hayAt.z, ry, r);
    trough(b, trAt.x, trAt.z, ry);
    COUNTRY_BOXES.push({ x1: hayAt.x - 2.4, x2: hayAt.x + 2.4, z1: hayAt.z - 2.4, z2: hayAt.z + 2.4 });
    COUNTRY_BOXES.push({ x1: trAt.x - 1.4, x2: trAt.x + 1.4, z1: trAt.z - 1.4, z2: trAt.z + 1.4 });
    let coopAt = null;
    if (p.id === 'cows' || p.id === 'sheep') {
      coopAt = { x: bx + fx * 6 - sx * 13, z: bz + fz * 6 - sz * 13 };
      coop(b, coopAt.x, coopAt.z, ry);
    }
    out.push({ p, barn: { x: bx, z: bz, ry }, coop: coopAt, blocks: [{ x: bx, z: bz, r: 7.5 }, { ...hayAt, r: 2.8 }, { ...trAt, r: 1.8 }] });
  }
  return out;
}

// ─────────── hayvonlar ───────────
const tmpC = new THREE.Color();
function part(geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  tmpC.setHex(hex);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([tmpC.r, tmpC.g, tmpC.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = 0.12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
const blob = (r) => new THREE.IcosahedronGeometry(r, 1);
// silliq shakllar: cho'zilgan shar, kapsula, toraygan oyoq
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 11).scale(sx, sy, sz);
const caps = (r, l, sx = 1, sy = 1) => new THREE.CapsuleGeometry(r, l, 6, 14).rotateX(Math.PI / 2).scale(sx, sy, 1);
const cone = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 12);
const merge = (parts) => {
  const m = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  m.computeBoundingSphere();
  return m;
};

/** Har bir tur: tana, bosh (bo'yin ilmog'idan), oyoq (son ilmog'idan pastga) geometriyasi va xulqi */
function species() {
  // oq rang to'liq 1.0 emas (aks holda quyoshda "yonib" ketadi)
  const W = 0xd6d1c6,
    K = 0x1e1c1a,
    PINK = 0xc98f82,
    HOOF = 0x2a2420;
  const leg = (w, h, col, hoof = HOOF) => merge([part(box(w, h, w), col, 0, -h / 2), part(box(w * 1.08, 0.08, w * 1.08), hoof, 0, -h + 0.04)]);
  return {
    cow: {
      body: merge([
        part(caps(0.41, 0.95, 0.98, 1), W, 0, 1.1, 0),
        part(ball(0.4, 0.95, 1.02, 0.8), W, 0, 1.16, 0.56),
        part(ball(0.4, 0.98, 0.98, 0.85), W, 0, 1.14, -0.55),
        part(ball(0.3, 1.36, 0.85, 1), K, 0, 1.24, 0.22),
        part(ball(0.26, 1.52, 0.9, 0.85), K, 0, 1.02, -0.5),
        part(ball(0.19, 1, 0.7, 1.1), PINK, 0, 0.72, -0.4),
        part(box(0.05, 0.62, 0.05), W, 0, 1.08, -0.87, 0.18),
        part(box(0.09, 0.16, 0.09), K, 0, 0.74, -0.93),
      ]),
      head: merge([
        part(caps(0.21, 0.36, 0.95, 1.12), W, 0, 0.03, 0.2),
        part(ball(0.205, 0.92, 1, 1.15), W, 0, 0.07, 0.56),
        part(ball(0.15, 1, 0.95, 1.35), W, 0, -0.01, 0.74),
        part(ball(0.13, 1.18, 0.86, 0.75), PINK, 0, -0.05, 0.9),
        part(box(0.2, 0.06, 0.11), W, -0.26, 0.15, 0.51),
        part(box(0.2, 0.06, 0.11), W, 0.26, 0.15, 0.51),
        part(box(0.05, 0.15, 0.05), 0xe8dcc0, -0.13, 0.3, 0.55),
        part(box(0.05, 0.15, 0.05), 0xe8dcc0, 0.13, 0.3, 0.55),
        part(box(0.02, 0.05, 0.05), K, -0.185, 0.11, 0.71),
        part(box(0.02, 0.05, 0.05), K, 0.185, 0.11, 0.71),
      ]),
      neck: [0, 1.2, 0.72],
      leg: merge([part(cone(0.115, 0.075, 0.42), W, 0, -0.2), part(cone(0.07, 0.058, 0.34), W, 0, -0.52), part(cone(0.07, 0.085, 0.09), HOOF, 0, -0.72)]),
      hips: [[-0.26, 0.78, 0.62], [0.26, 0.78, 0.62], [-0.26, 0.78, -0.6], [0.26, 0.78, -0.6]],
      colors: [0xffffff, 0xffffff, 0x8a5a3a, 0x4a3426, 0xc9a46c],
      walk: 0.85, run: 3.4, stride: 1.4, graze: 1.2, fear: 5, r: 1.0, scale: [0.95, 1.1], call: 'moo',
    },
    horse: {
      body: merge([
        part(caps(0.315, 0.72, 0.92, 1.06), W, 0, 1.27, -0.02),
        part(ball(0.33, 0.88, 1.08, 0.95), W, 0, 1.27, 0.5),
        part(ball(0.36, 0.92, 0.98, 1.02), W, 0, 1.32, -0.52),
        part(ball(0.24, 0.62, 0.7, 1.2), W, 0, 1.5, 0.36),
        part(new THREE.CapsuleGeometry(0.06, 0.66, 5, 10).scale(1, 1, 1.3), K, 0, 1.06, -0.93, 0.16),
      ]),
      head: merge([
        part(cone(0.125, 0.225, 0.85).scale(0.82, 1, 1.15), W, 0, 0.34, 0.18, 0.62),
        part(box(0.05, 0.86, 0.15), K, 0, 0.42, 0.02, 0.62),
        part(ball(0.145, 0.8, 0.95, 1), W, 0, 0.68, 0.44),
        part(new THREE.CapsuleGeometry(0.098, 0.34, 6, 14).scale(0.88, 1, 1.05), W, 0, 0.56, 0.64, 2.15),
        part(ball(0.092, 0.92, 0.85, 1), 0x3a2e28, 0, 0.42, 0.84),
        part(new THREE.ConeGeometry(0.04, 0.15, 8), W, -0.07, 0.87, 0.37),
        part(new THREE.ConeGeometry(0.04, 0.15, 8), W, 0.07, 0.87, 0.37),
        part(ball(0.022), 0x0a0807, -0.108, 0.68, 0.54),
        part(ball(0.022), 0x0a0807, 0.108, 0.68, 0.54),
      ]),
      neck: [0, 1.42, 0.66],
      leg: merge([part(cone(0.1, 0.062, 0.55), W, 0, -0.27), part(cone(0.058, 0.044, 0.42), W, 0, -0.72), part(ball(0.064), W, 0, -0.53), part(cone(0.055, 0.076, 0.1), 0x1b1a19, 0, -0.95)]),
      hips: [[-0.17, 1.0, 0.58], [0.17, 1.0, 0.58], [-0.17, 1.0, -0.58], [0.17, 1.0, -0.58]],
      colors: [0x8b4a2b, 0x5a3420, 0x2a2523, 0xd8d4cc, 0xc9a05e, 0x6e4a33],
      walk: 1.3, run: 6.5, stride: 1.9, graze: 1.45, fear: 6, r: 1.0, scale: [0.95, 1.08], gallop: true, call: 'neigh',
    },
    sheep: {
      body: merge([
        part(blob(0.36), 0xd3cdbf, 0, 0.7, 0),
        part(blob(0.32), 0xd3cdbf, 0, 0.7, 0.26),
        part(blob(0.32), 0xd3cdbf, 0, 0.72, -0.26),
        part(blob(0.27), 0xcbc5b6, -0.2, 0.66, 0.02),
        part(blob(0.27), 0xcbc5b6, 0.2, 0.66, 0.02),
        part(blob(0.24), 0xd8d2c6, 0, 0.93, 0.05),
        part(box(0.1, 0.14, 0.1), 0xd3cdbf, 0, 0.72, -0.55),
      ]),
      head: merge([
        part(rbox(0.2, 0.24, 0.34, 0.06), 0x2e2a27, 0, -0.03, 0.22),
        part(blob(0.13), 0xd3cdbf, 0, 0.1, 0.1),
        part(box(0.16, 0.05, 0.08), 0x2e2a27, -0.14, 0.04, 0.12, 0, 0, 0.4),
        part(box(0.16, 0.05, 0.08), 0x2e2a27, 0.14, 0.04, 0.12, 0, 0, -0.4),
      ]),
      neck: [0, 0.74, 0.44],
      leg: leg(0.07, 0.44, 0x2e2a27, 0x1b1a19),
      hips: [[-0.15, 0.44, 0.24], [0.15, 0.44, 0.24], [-0.15, 0.44, -0.24], [0.15, 0.44, -0.24]],
      colors: [0xffffff, 0xffffff, 0xffffff, 0xf2e8d2, 0x4a4542],
      walk: 0.7, run: 3.2, stride: 0.75, graze: 1.3, fear: 5, r: 0.55, scale: [0.9, 1.1], plainLegs: true, call: 'baa',
    },
    goat: {
      body: merge([
        part(rbox(0.36, 0.42, 0.85, 0.1), W, 0, 0.74, 0),
        part(box(0.06, 0.16, 0.06), W, 0, 0.98, -0.45, -0.6),
      ]),
      head: merge([
        part(box(0.18, 0.36, 0.2), W, 0, 0.12, 0.06, 0.4),
        part(box(0.17, 0.2, 0.32), W, 0, 0.3, 0.22, 0.5),
        part(box(0.05, 0.22, 0.05), 0x6b6158, -0.06, 0.48, 0.1, -0.6),
        part(box(0.05, 0.22, 0.05), 0x6b6158, 0.06, 0.48, 0.1, -0.6),
        part(box(0.05, 0.14, 0.05), 0xd8d0c0, 0, 0.08, 0.34),
        part(box(0.14, 0.04, 0.07), W, -0.12, 0.36, 0.14, 0, 0, 0.5),
        part(box(0.14, 0.04, 0.07), W, 0.12, 0.36, 0.14, 0, 0, -0.5),
      ]),
      neck: [0, 0.84, 0.4],
      leg: leg(0.07, 0.52, W, 0x2a2420),
      hips: [[-0.13, 0.53, 0.32], [0.13, 0.53, 0.32], [-0.13, 0.53, -0.32], [0.13, 0.53, -0.32]],
      colors: [0xffffff, 0xd8c3a0, 0x8a6a4a, 0x3a3330, 0xbfa58a],
      walk: 0.9, run: 3.8, stride: 0.8, graze: 1.65, fear: 5, r: 0.55, scale: [0.9, 1.1], call: 'baa',
    },
    chicken: {
      body: merge([
        part(box(0.2, 0.2, 0.3), W, 0, 0.27, 0),
        part(box(0.16, 0.18, 0.1), W, 0, 0.36, -0.17, -0.5),
        part(box(0.04, 0.12, 0.2), 0xe6e0d0, -0.11, 0.28, -0.01),
        part(box(0.04, 0.12, 0.2), 0xe6e0d0, 0.11, 0.28, -0.01),
      ]),
      head: merge([
        part(box(0.1, 0.13, 0.1), W, 0, 0.04, 0.02),
        part(box(0.03, 0.06, 0.08), 0xd8302a, 0, 0.13, 0.02),
        part(box(0.03, 0.05, 0.03), 0xd8302a, 0, -0.03, 0.07),
        part(box(0.04, 0.03, 0.06), 0xe8a030, 0, 0.03, 0.09),
      ]),
      neck: [0, 0.36, 0.13],
      leg: merge([part(box(0.025, 0.17, 0.025), 0xe8a030, 0, -0.085), part(box(0.06, 0.015, 0.08), 0xe8a030, 0, -0.17, 0.02)]),
      hips: [[-0.05, 0.17, 0], [0.05, 0.17, 0]],
      colors: [0xffffff, 0xffffff, 0xb5652e, 0x8a4a22, 0x2a2624, 0xe8d2a0],
      walk: 0.55, run: 2.6, stride: 0.22, graze: 1.1, fear: 3.5, r: 0.25, scale: [0.9, 1.1], plainLegs: true, peck: true, call: 'cluck',
    },
    duck: {
      body: merge([
        part(box(0.24, 0.16, 0.42), 0x8a6a4a, 0, 0.06, 0),
        part(box(0.2, 0.08, 0.2), 0x6a4e36, 0, 0.12, -0.2, -0.4),
        part(box(0.06, 0.1, 0.3), 0x5a5048, -0.12, 0.09, -0.02),
        part(box(0.06, 0.1, 0.3), 0x5a5048, 0.12, 0.09, -0.02),
      ]),
      head: merge([
        part(box(0.08, 0.2, 0.08), 0x2f6a3a, 0, 0.08, 0.0),
        part(box(0.11, 0.11, 0.13), 0x2f6a3a, 0, 0.19, 0.03),
        part(box(0.06, 0.03, 0.1), 0xe0b030, 0, 0.17, 0.13),
        part(box(0.1, 0.02, 0.03), 0xf2f2f0, 0, 0.1, 0.0),
      ]),
      neck: [0, 0.1, 0.18],
      leg: null,
      hips: [],
      colors: [0xffffff, 0xffffff, 0xd8c8b0],
      walk: 0.45, run: 1.6, stride: 0.3, graze: 0.7, fear: 6, r: 0.3, scale: [0.95, 1.05], swim: true, call: 'quack',
    },
  };
}

class Animals {
  constructor(group, farms) {
    this.list = [];
    this.sp = species();
    const r = rng(2027);
    const area = (p, pad = 2.5) => ({ x1: p.x1 + pad, x2: p.x2 - pad, z1: p.z1 + pad, z2: p.z2 - pad });
    const add = (kind, n, ar) => {
      const sp = this.sp[kind];
      for (let i = 0; i < n; i++) {
        let x, z;
        for (let k = 0; k < 20; k++) {
          if (ar.circle) {
            const a = r() * Math.PI * 2,
              d = Math.sqrt(r()) * ar.r;
            x = ar.x + Math.cos(a) * d;
            z = ar.z + Math.sin(a) * d;
          } else {
            x = ar.x1 + r() * (ar.x2 - ar.x1);
            z = ar.z1 + r() * (ar.z2 - ar.z1);
          }
          if (this._free(x, z, ar)) break;
        }
        const s = sp.scale[0] + r() * (sp.scale[1] - sp.scale[0]);
        this.list.push({
          kind, sp, ar, x, z, ry: r() * Math.PI * 2, speed: 0, state: 'graze', t: r() * 6, tx: x, tz: z,
          phase: r() * 10, head: 0, headYaw: 0, s, r: sp.r * s, color: sp.colors[Math.floor(r() * sp.colors.length)], seed: r() * 100,
        });
      }
    };
    this.areas = [];
    for (const f of farms) {
      const ar = area(f.p);
      // ombor, pichan va oxur atrofiga kirmaydi
      ar.blocks = [...f.blocks];
      if (f.coop) ar.blocks.push({ x: f.coop.x, z: f.coop.z, r: 2 });
      const n = { cows: ['cow', 10], horses: ['horse', 8], sheep: ['sheep', 18], goats: ['goat', 10] }[f.p.id];
      if (n) add(n[0], n[1], ar);
      if (f.coop) {
        const c = { x1: Math.max(ar.x1, f.coop.x - 9), x2: Math.min(ar.x2, f.coop.x + 9), z1: Math.max(ar.z1, f.coop.z - 9), z2: Math.min(ar.z2, f.coop.z + 9), blocks: ar.blocks };
        add('chicken', f.p.id === 'cows' ? 12 : 7, c);
      }
    }
    for (const s of SWAMPS) add('duck', 5, { circle: true, x: s.x, z: s.z, r: s.r * 0.75, swim: true, blocks: [] });

    // ── InstancedMesh: har tur uchun tana, bosh va oyoqlar ──
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    this.meshes = {};
    for (const [kind, sp] of Object.entries(this.sp)) {
      const n = this.list.filter((a) => a.kind === kind).length;
      if (!n) continue;
      const mk = (geo, count) => {
        const im = new THREE.InstancedMesh(geo, material, count);
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.add(im);
        return im;
      };
      const M = { body: mk(sp.body, n), head: mk(sp.head, n), legs: sp.leg ? mk(sp.leg, n * sp.hips.length) : null };
      this.meshes[kind] = M;
      let i = 0;
      for (const a of this.list)
        if (a.kind === kind) {
          a.i = i++;
          const c = new THREE.Color(a.color);
          M.body.setColorAt(a.i, c);
          M.head.setColorAt(a.i, c);
          if (M.legs) for (let k = 0; k < sp.hips.length; k++) M.legs.setColorAt(a.i * sp.hips.length + k, sp.plainLegs ? new THREE.Color(1, 1, 1) : c);
        }
    }
    this._m = new THREE.Matrix4();
    this._b = new THREE.Matrix4();
    this._t = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this.calls = [];
    for (const a of this.list) this._write(a, 0);
    this._flush();
  }

  _free(x, z, ar) {
    for (const b of ar.blocks || []) if (Math.hypot(x - b.x, z - b.z) < b.r) return false;
    return true;
  }

  _clamp(a) {
    const ar = a.ar;
    if (ar.circle) {
      const dx = a.x - ar.x,
        dz = a.z - ar.z,
        d = Math.hypot(dx, dz);
      if (d > ar.r) {
        a.x = ar.x + (dx / d) * ar.r;
        a.z = ar.z + (dz / d) * ar.r;
      }
      // o'rdaklar faqat suvda suzadi
      if (ar.swim && terrainH(a.x, a.z) > SWAMP_LEVEL - 0.08) {
        a.x += (ar.x - a.x) * 0.05;
        a.z += (ar.z - a.z) * 0.05;
      }
    } else {
      a.x = Math.min(ar.x2, Math.max(ar.x1, a.x));
      a.z = Math.min(ar.z2, Math.max(ar.z1, a.z));
    }
    for (const b of ar.blocks || []) {
      const dx = a.x - b.x,
        dz = a.z - b.z,
        d = Math.hypot(dx, dz) || 1;
      if (d < b.r) {
        a.x = b.x + (dx / d) * b.r;
        a.z = b.z + (dz / d) * b.r;
      }
    }
  }

  _target(a, far) {
    const ar = a.ar;
    for (let k = 0; k < 10; k++) {
      let x, z;
      if (ar.circle) {
        const ang = Math.random() * Math.PI * 2,
          d = Math.sqrt(Math.random()) * ar.r;
        x = ar.x + Math.cos(ang) * d;
        z = ar.z + Math.sin(ang) * d;
      } else {
        const R = far ? 30 : 12;
        x = Math.min(ar.x2, Math.max(ar.x1, a.x + (Math.random() - 0.5) * 2 * R));
        z = Math.min(ar.z2, Math.max(ar.z1, a.z + (Math.random() - 0.5) * 2 * R));
      }
      if (this._free(x, z, ar) && (!ar.swim || terrainH(x, z) < SWAMP_LEVEL - 0.12)) {
        a.tx = x;
        a.tz = z;
        return;
      }
    }
    a.tx = a.x;
    a.tz = a.z;
  }

  /** Piyoda o'yinchi hayvon ichidan o'tib ketmasin (uzoqlashishga har doim ruxsat) */
  hit(x, z, x0 = x, z0 = z, r = 0.35) {
    for (const a of this.list) {
      const d = (a.r + r) * 0.8;
      if (Math.abs(a.x - x) > d || Math.abs(a.z - z) > d) continue;
      const dn = Math.hypot(a.x - x, a.z - z);
      if (dn < d && dn < Math.hypot(a.x - x0, a.z - z0)) return true;
    }
    return false;
  }

  /** Mashina hayvonga tegsa: hayvon chetga sakraydi va qochadi; zarba kuchi (0 — tegmadi) */
  bump(x, z, r, speed) {
    let hit = 0;
    for (const a of this.list) {
      const dx = a.x - x,
        dz = a.z - z;
      const d = Math.hypot(dx, dz);
      if (d > r + a.r) continue;
      const k = (r + a.r - d) / (d || 1);
      a.x += dx * k;
      a.z += dz * k;
      this._clamp(a);
      a.state = 'flee';
      a.t = 3;
      a.tx = a.x + (dx / (d || 1)) * 15;
      a.tz = a.z + (dz / (d || 1)) * 15;
      if (a.kind !== 'chicken' && a.kind !== 'duck') hit = Math.max(hit, Math.abs(speed) * (a.kind === 'cow' || a.kind === 'horse' ? 0.6 : 0.25));
    }
    return hit;
  }

  /** Eng yaqin hayvon (ovoz uchun) */
  nearest(x, z, max = 45) {
    let best = null,
      bd = max;
    for (const a of this.list) {
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best ? { a: best, d: bd } : null;
  }

  update(dt, cam, player, time) {
    const near = (a) => (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2 < 300 * 300;
    // uzoqdagi (bir necha piksellik) hayvonlar umuman chizilmaydi
    for (const [kind, M] of Object.entries(this.meshes)) {
      const on = this.list.some((a) => a.kind === kind && near(a));
      for (const im of [M.body, M.head, M.legs]) if (im) im.visible = on;
    }
    for (const a of this.list) {
      if (!near(a)) continue;
      const sp = a.sp;
      a.t -= dt;
      // qo'rqish: piyoda odam yaqinlashsa yoki mashina tez kelsa
      if (player) {
        const dx = a.x - player.x,
          dz = a.z - player.z;
        const d = Math.hypot(dx, dz);
        const fr = player.car ? (Math.abs(player.speed) > 2 ? 16 : 6) : sp.fear;
        if (d < fr && (a.state !== 'flee' || a.t < 0.6)) {
          a.state = 'flee';
          a.t = 1.8 + Math.random() * 1.5;
          a.tx = a.x + (dx / (d || 1)) * 14 + (Math.random() - 0.5) * 6;
          a.tz = a.z + (dz / (d || 1)) * 14 + (Math.random() - 0.5) * 6;
        }
      }
      if (a.t <= 0) {
        const k = Math.random();
        if (k < 0.45) {
          a.state = 'walk';
          this._target(a, k < 0.12);
          a.t = 6 + Math.random() * 8;
        } else if (k < 0.85) {
          a.state = 'graze';
          a.t = 4 + Math.random() * 9;
        } else {
          a.state = 'idle';
          a.t = 2 + Math.random() * 4;
        }
      }
      let want = 0;
      if (a.state === 'walk' || a.state === 'flee') {
        const dx = a.tx - a.x,
          dz = a.tz - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.6) {
          if (a.state === 'walk') {
            a.state = 'graze';
            a.t = 3 + Math.random() * 6;
          }
        } else {
          const diff = angDiff(Math.atan2(dx, dz) - a.ry);
          const turn = (a.state === 'flee' ? 4.5 : 1.8) * dt;
          a.ry += Math.max(-turn, Math.min(turn, diff));
          want = (a.state === 'flee' ? sp.run : sp.walk) * Math.max(0, Math.cos(diff));
        }
      }
      a.speed += (want - a.speed) * Math.min(1, dt * (want > a.speed ? 2.5 : 4));
      a.x += Math.sin(a.ry) * a.speed * dt;
      a.z += Math.cos(a.ry) * a.speed * dt;
      // bir-biriga kirib ketmasin
      for (const b of this.list) {
        if (b === a || b.ar !== a.ar) continue;
        const dx = a.x - b.x,
          dz = a.z - b.z;
        const md = a.r + b.r;
        if (Math.abs(dx) > md || Math.abs(dz) > md) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < md) {
          const k = ((md - d) / d) * 0.5;
          a.x += dx * k;
          a.z += dz * k;
        }
      }
      this._clamp(a);
      a.phase += ((a.speed * dt) / sp.stride) * Math.PI * 2;
      // bosh: o'tlaganda pastga, turganda atrofga qaraydi, tovuq — don cho'qiydi
      let hp = 0,
        hy = 0;
      if (a.state === 'graze') {
        hp = sp.peck ? (Math.sin(time * 9 + a.seed) > 0.3 ? sp.graze : 0.2) : sp.graze + Math.sin(time * 1.3 + a.seed) * 0.06;
        hy = Math.sin(time * 0.7 + a.seed) * 0.15;
      } else if (a.state === 'idle') {
        hp = -0.1;
        hy = Math.sin(time * 0.5 + a.seed) * 0.6;
      } else hp = Math.sin(a.phase * 2) * 0.05 - (a.state === 'flee' ? 0.15 : 0);
      a.head += (hp - a.head) * Math.min(1, dt * 5);
      a.headYaw += (hy - a.headYaw) * Math.min(1, dt * 3);
      this._write(a, time);
    }
    this._flush();
  }

  _write(a, time) {
    const sp = a.sp;
    const M = this.meshes[a.kind];
    const B = this._b,
      T = this._t;
    const run = a.state === 'flee' && a.speed > sp.walk * 1.5;
    let y;
    if (a.ar.swim) y = SWAMP_LEVEL - 0.05 + Math.sin(time * 2 + a.seed) * 0.012;
    else y = groundY(a.x, a.z) + Math.abs(Math.sin(a.phase)) * (run ? 0.06 : 0.02) * a.s;
    this._e.set(run && sp.gallop ? Math.sin(a.phase) * 0.06 : 0, a.ry, 0, 'YXZ');
    this._q.setFromEuler(this._e);
    B.compose(this._v.set(a.x, y, a.z), this._q, this._s.set(a.s, a.s, a.s));
    M.body.setMatrixAt(a.i, B);
    // bosh
    T.makeTranslation(sp.neck[0], sp.neck[1], sp.neck[2]);
    this._e.set(a.head, a.headYaw, 0, 'YXZ');
    this._m.makeRotationFromEuler(this._e);
    T.multiply(this._m).premultiply(B);
    M.head.setMatrixAt(a.i, T);
    // oyoqlar: yurganda diagonal juftlar, chopganda (ot) — chopqillab
    if (M.legs) {
      const n = sp.hips.length;
      const amp = Math.min(0.55, 0.1 + a.speed * 0.25);
      for (let k = 0; k < n; k++) {
        const h = sp.hips[k];
        let ph = a.phase;
        if (n === 2) ph += k * Math.PI;
        else if (run && sp.gallop) ph += k < 2 ? 0 : Math.PI * 0.7;
        else ph += k === 0 || k === 3 ? 0 : Math.PI;
        const sw = a.speed > 0.05 ? Math.sin(ph) * amp : 0;
        T.makeTranslation(h[0], h[1], h[2]);
        this._m.makeRotationX(sw);
        T.multiply(this._m).premultiply(B);
        M.legs.setMatrixAt(a.i * n + k, T);
      }
    }
  }

  _flush() {
    for (const M of Object.values(this.meshes))
      for (const im of [M.body, M.head, M.legs]) {
        if (!im) continue;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
  }
}

// ─────────── yig'ish ───────────
/** Botqoqda mashina g'ildiraklari ostidan sachragan suv va loy tomchilari */
class Splash {
  constructor(group) {
    const N = 320;
    this.p = Array.from({ length: N }, () => ({ life: 1, max: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, mud: 0 }));
    this.pos = new Float32Array(N * 3).fill(-50);
    this.col = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.7)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    this.mat = new THREE.PointsMaterial({ size: 0.34, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, opacity: 0.85 });
    this.pts = new THREE.Points(geo, this.mat);
    this.pts.frustumCulled = false;
    this.pts.name = 'splash';
    group.add(this.pts);
    this.i = 0;
    this.acc = 0;
    this.alive = 0;
  }

  update(dt, player) {
    // chiqarish: mashina botqoqda va harakatlanayapti
    if (player?.car && Math.abs(player.speed) > 1.2 && swampDepth(player.x, player.z) > 0.08) {
      const v = Math.abs(player.speed);
      this.acc += dt * Math.min(260, 30 + v * 20);
      while (this.acc >= 1) {
        this.acc -= 1;
        const q = this.p[this.i];
        this.i = (this.i + 1) % this.p.length;
        const a = Math.random() * Math.PI * 2;
        const rr = 0.9 + Math.random() * 0.9;
        q.x = player.x + Math.cos(a) * rr;
        q.z = player.z + Math.sin(a) * rr;
        q.y = SWAMP_LEVEL + 0.05;
        const out = 0.8 + Math.random() * (1 + v * 0.15);
        q.vx = Math.cos(a) * out;
        q.vz = Math.sin(a) * out;
        q.vy = 1.6 + Math.random() * (1.5 + v * 0.18);
        q.life = 0;
        q.max = 0.6 + Math.random() * 0.6;
        q.mud = Math.random() < 0.45 ? 1 : 0;
        this.alive = 2;
      }
    }
    if (this.alive <= 0) return;
    this.alive -= dt;
    this.p.forEach((q, i) => {
      if (q.life < q.max) {
        q.life += dt;
        q.vy -= 9.8 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        if (q.y < SWAMP_LEVEL) q.life = q.max;
      }
      const dead = q.life >= q.max;
      this.pos[i * 3] = q.x;
      this.pos[i * 3 + 1] = dead ? -50 : q.y;
      this.pos[i * 3 + 2] = q.z;
      // loy — jigarrang, suv — xira yashil-kulrang
      const [r, g, b] = q.mud ? [0.4, 0.3, 0.19] : [0.68, 0.72, 0.66];
      this.col[i * 3] = r;
      this.col[i * 3 + 1] = g;
      this.col[i * 3 + 2] = b;
    });
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
  }
}

export function buildCountryside(trees) {
  COUNTRY_BOXES.length = 0;
  const group = new THREE.Group();
  group.name = 'countryside';
  group.add(buildTerrain());
  group.add(buildTrail());
  const b = new Builder();
  const sw = buildSwamps(group, b);
  const farms = buildFarms(b);
  buildTeahouse(b, trees, (x1, x2, z1, z2) => COUNTRY_BOXES.push({ x1, x2, z1, z2 }));
  // tepaliklardagi o'rmon va butalar (yo'l, botqoq va yaylovlardan tashqari)
  const r = rng(808);
  const O = OFFROAD;
  for (let i = 0; i < 1500; i++) {
    const x = O.x1 + 6 + r() * (O.x2 - O.x1 - 12),
      z = O.z1 + 6 + r() * (O.z2 - O.z1 - 12);
    const h = terrainH(x, z);
    if (h < 0.35 || trailDist(x, z) < 7 || inPasture(x, z, 5)) continue;
    // o'rmon tepaliklarda zichroq
    if (r() > 0.25 + smooth(h / 6) * 0.6) continue;
    const k = r();
    trees.add(k < 0.18 ? 'bush' : k < 0.55 ? 'tall' : 'round', x, z, 0.8 + r() * 0.55, h - 0.1);
  }
  const statics = b.build({ name: 'farms' });
  group.add(statics);
  const animals = new Animals(group, farms);
  const splash = new Splash(group);
  return {
    group,
    animals,
    update(dt, t, cam, player, night) {
      sw.water.normalMap.offset.set(t * 0.004, t * 0.003);
      animals.update(dt, cam, player, t);
      splash.update(dt, player);
      // qo'ng'izlar: kechasi botqoq ustida yaltiraydi
      sw.fliesMat.opacity = Math.max(0, night - 0.35) * 1.4;
      if (sw.fliesMat.opacity > 0.01) {
        const p = sw.fliesGeo.attributes.position;
        sw.flies.forEach((f, i) => {
          const a = t * f.s + f.p;
          p.setXYZ(i, f.x + Math.sin(a) * 1.6, SWAMP_LEVEL + f.y + Math.sin(a * 1.7) * 0.4, f.z + Math.cos(a * 0.8) * 1.6);
        });
        p.needsUpdate = true;
      }
    },
  };
}
